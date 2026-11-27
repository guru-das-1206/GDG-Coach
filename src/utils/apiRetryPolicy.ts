export type ApiRateLimitPhase = 'idle' | 'retrying' | 'exhausted';
export type ApiRateLimitScope = 'ai' | 'api';

export interface ApiRateLimitState {
  phase: ApiRateLimitPhase;
  scope: ApiRateLimitScope;
  message: string;
  guidance: string;
  attempt: number;
  maxRetries: number;
  nextRetryDelayMs?: number;
  retryAfterSeconds?: number;
  endpoint?: string;
  reachedAt?: string;
}

export interface RetryableErrorShape {
  status: number;
  code?: string;
  isDailyQuota?: boolean;
  retryAfterSeconds?: number;
}

export interface RetryClassification {
  retry: boolean;
  retryAfterSeconds?: number;
  isPermanentRateLimit: boolean;
}

export const SESSION_RATE_LIMIT_STORAGE_KEY = 'madam_shama_api_rate_limit_session_v1';

export const IDLE_RATE_LIMIT_STATE: ApiRateLimitState = {
  phase: 'idle',
  scope: 'ai',
  message: '',
  guidance: '',
  attempt: 0,
  maxRetries: 0,
};

/**
 * Parses an HTTP `Retry-After` header value (integer seconds or HTTP-date) into positive seconds.
 */
export function parseRetryAfterHeader(headerValue: string | null | undefined, nowMs = Date.now()): number | undefined {
  if (!headerValue) return undefined;
  const trimmed = headerValue.trim();
  if (!trimmed) return undefined;

  if (/^\d+(\.\d+)?$/.test(trimmed)) {
    const parsed = Math.ceil(Number(trimmed));
    return Number.isFinite(parsed) && parsed > 0 ? parsed : undefined;
  }

  const parsedDate = Date.parse(trimmed);
  if (!Number.isNaN(parsedDate)) {
    const deltaSec = Math.ceil((parsedDate - nowMs) / 1000);
    return deltaSec > 0 ? deltaSec : undefined;
  }

  return undefined;
}

/**
 * Determines whether an API error should be retried with exponential backoff, or whether
 * the rate limit has been permanently reached for the current session.
 */
export function classifyApiRetryDecision(
  err: RetryableErrorShape,
  attempt: number,
  maxRetries: number,
  maxRetryHintSec = 10
): RetryClassification {
  const safeMaxRetries = Math.max(0, Math.floor(maxRetries));

  if (err.status === 429) {
    const isPermanentSignal =
      Boolean(err.isDailyQuota) ||
      err.code === 'quota_daily' ||
      err.code === 'session_rate_limit' ||
      (typeof err.retryAfterSeconds === 'number' && err.retryAfterSeconds > 60);

    if (isPermanentSignal) {
      return {
        retry: false,
        retryAfterSeconds: err.retryAfterSeconds,
        isPermanentRateLimit: true,
      };
    }

    if (attempt >= safeMaxRetries) {
      return {
        retry: false,
        retryAfterSeconds: err.retryAfterSeconds,
        isPermanentRateLimit: true,
      };
    }

    const boundedHint =
      typeof err.retryAfterSeconds === 'number' && err.retryAfterSeconds > 0
        ? Math.min(maxRetryHintSec, err.retryAfterSeconds)
        : undefined;

    return {
      retry: true,
      retryAfterSeconds: boundedHint,
      isPermanentRateLimit: false,
    };
  }

  // Transient gateway / availability / network blips can safely back off and retry
  const isTransientServerError =
    err.status === 502 ||
    err.status === 504 ||
    (err.status === 503 && err.code !== 'missing_key');

  if (isTransientServerError && attempt < safeMaxRetries) {
    return {
      retry: true,
      isPermanentRateLimit: false,
    };
  }

  return {
    retry: false,
    isPermanentRateLimit: false,
  };
}

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export interface SessionRateLimitTrackerOptions {
  storage?: StorageLike | null;
  storageKey?: string;
  nowFn?: () => number;
}

export interface SessionRateLimitTracker {
  getState(): ApiRateLimitState;
  isExhaustedFor(url: string): boolean;
  markRetrying(info: {
    endpoint: string;
    scope: ApiRateLimitScope;
    attempt: number;
    maxRetries: number;
    delayMs: number;
    retryAfterSeconds?: number;
  }): void;
  markRecovered(): void;
  markExhausted(info: {
    endpoint: string;
    scope: ApiRateLimitScope;
    message?: string;
    guidance?: string;
    retryAfterSeconds?: number;
  }): ApiRateLimitState;
  reset(): void;
  subscribe(listener: (state: ApiRateLimitState) => void): () => void;
}

function getDefaultSessionStorage(): StorageLike | null {
  try {
    if (typeof window !== 'undefined' && window.sessionStorage) {
      return window.sessionStorage;
    }
  } catch {
    // Ignore storage access errors in private or sandboxed contexts
  }
  return null;
}

function loadPersistedExhaustedState(storage: StorageLike | null, storageKey: string): ApiRateLimitState | null {
  if (!storage) return null;
  try {
    const raw = storage.getItem(storageKey);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<ApiRateLimitState>;
    if (parsed && parsed.phase === 'exhausted' && (parsed.scope === 'ai' || parsed.scope === 'api')) {
      return {
        phase: 'exhausted',
        scope: parsed.scope,
        message:
          typeof parsed.message === 'string' && parsed.message
            ? parsed.message
            : 'Rate limit reached for this session.',
        guidance:
          typeof parsed.guidance === 'string' && parsed.guidance
            ? parsed.guidance
            : 'Local study tools remain available, or try again once quota resets.',
        attempt: Number(parsed.attempt || 0),
        maxRetries: Number(parsed.maxRetries || 0),
        retryAfterSeconds: typeof parsed.retryAfterSeconds === 'number' ? parsed.retryAfterSeconds : undefined,
        endpoint: typeof parsed.endpoint === 'string' ? parsed.endpoint : undefined,
        reachedAt: typeof parsed.reachedAt === 'string' ? parsed.reachedAt : undefined,
      };
    }
  } catch {
    // Ignore corrupt storage entries
  }
  return null;
}

/**
 * Tracks transient exponential-backoff retry status and permanent session rate-limit exhaustion
 * across all API service calls, persisting permanent exhaustion for the duration of the browser session.
 */
export function createSessionRateLimitTracker(opts: SessionRateLimitTrackerOptions = {}): SessionRateLimitTracker {
  const storage = opts.storage === undefined ? getDefaultSessionStorage() : opts.storage;
  const storageKey = opts.storageKey ?? SESSION_RATE_LIMIT_STORAGE_KEY;
  const nowFn = opts.nowFn ?? Date.now;

  let state: ApiRateLimitState = loadPersistedExhaustedState(storage, storageKey) ?? { ...IDLE_RATE_LIMIT_STATE };
  const listeners = new Set<(next: ApiRateLimitState) => void>();

  const emit = () => {
    const snapshot = { ...state };
    for (const listener of listeners) {
      try {
        listener(snapshot);
      } catch {
        // Isolate subscriber errors
      }
    }
  };

  const persistExhausted = (next: ApiRateLimitState) => {
    if (!storage) return;
    try {
      storage.setItem(storageKey, JSON.stringify(next));
    } catch {
      // Ignore storage quota errors
    }
  };

  const clearPersisted = () => {
    if (!storage) return;
    try {
      storage.removeItem(storageKey);
    } catch {
      // Ignore storage errors
    }
  };

  return {
    getState: () => ({ ...state }),

    isExhaustedFor: (url: string) => {
      if (state.phase !== 'exhausted') return false;
      if (state.scope === 'api') return true;
      return url.startsWith('/api/ai/');
    },

    markRetrying: ({ endpoint, scope, attempt, maxRetries, delayMs, retryAfterSeconds }) => {
      if (state.phase === 'exhausted') return;
      state = {
        phase: 'retrying',
        scope,
        endpoint,
        attempt,
        maxRetries,
        nextRetryDelayMs: delayMs,
        retryAfterSeconds,
        message: `Temporary rate limit hit — retrying automatically (attempt ${attempt} of ${maxRetries})…`,
        guidance: `Waiting ${Math.max(1, Math.round(delayMs / 1000))}s before the next attempt.`,
      };
      emit();
    },

    markRecovered: () => {
      if (state.phase !== 'retrying') return;
      state = { ...IDLE_RATE_LIMIT_STATE };
      emit();
    },

    markExhausted: ({ endpoint, scope, message, guidance, retryAfterSeconds }) => {
      const next: ApiRateLimitState = {
        phase: 'exhausted',
        scope,
        endpoint,
        attempt: state.attempt,
        maxRetries: state.maxRetries,
        retryAfterSeconds,
        reachedAt: new Date(nowFn()).toISOString(),
        message:
          message ||
          (scope === 'ai'
            ? 'AI rate limit has been permanently reached for this session.'
            : 'API rate limit has been permanently reached for this session.'),
        guidance:
          guidance ||
          'Offline-ready Study Plan, Skill-Gap Roadmap, and local practice tools continue to work without AI quota. You can retry later or start a fresh session once quota resets.',
      };
      state = next;
      persistExhausted(next);
      emit();
      return { ...state };
    },

    reset: () => {
      state = { ...IDLE_RATE_LIMIT_STATE };
      clearPersisted();
      emit();
    },

    subscribe: (listener) => {
      listeners.add(listener);
      listener({ ...state });
      return () => {
        listeners.delete(listener);
      };
    },
  };
}
