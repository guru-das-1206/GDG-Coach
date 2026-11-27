export interface AiErrorInfo {
  status: number;
  code: 'missing_key' | 'denied_403' | 'not_found_404' | 'quota_429' | 'invalid_key' | 'upstream';
  message: string;
  guidance: string;
  retryAfterSeconds?: number;
  isDailyQuota?: boolean;
}

/**
 * Extracts an array from model JSON output whether the model returned a
 * top-level array `[...]` or wrapped it in an object like `{ questions: [...] }`.
 */
export function extractJsonArray(data: unknown, candidateKeys: string[]): unknown[] {
  if (Array.isArray(data)) return data;
  if (!data || typeof data !== 'object') return [];

  const obj = data as Record<string, unknown>;
  const lowerMap = new Map<string, unknown>();
  for (const [k, v] of Object.entries(obj)) {
    lowerMap.set(k.toLowerCase(), v);
  }

  for (const key of candidateKeys) {
    const val = lowerMap.get(key.toLowerCase());
    if (Array.isArray(val)) return val;
  }

  for (const val of Object.values(obj)) {
    if (Array.isArray(val)) return val;
  }
  return [];
}

const VALID_LETTERS = ['A', 'B', 'C', 'D'] as const;
export type OptionLetter = (typeof VALID_LETTERS)[number];

export function normalizeOptionText(raw: string, index: number): string {
  const letter = VALID_LETTERS[index] ?? 'A';
  const cleaned = String(raw || '').replace(/\s+/g, ' ').trim();
  if (!cleaned) return '';
  if (/^[A-Da-d]\s*[).:\-]\s+/.test(cleaned)) {
    const body = cleaned.replace(/^[A-Da-d]\s*[).:\-]\s+/, '').trim();
    return `${letter}) ${body}`;
  }
  return `${letter}) ${cleaned}`;
}

export function normalizeAnswerLetter(rawAnswer: unknown, normalizedOptions: string[]): OptionLetter | null {
  const str = String(rawAnswer ?? '').trim();
  if (!str) return null;

  // Direct letter or prefixed format: "A", "A)", "Option B", "Answer: C"
  const directMatch = str.match(/^(?:(?:option|answer)\s*[:\-]?\s*)?([A-Da-d])(?:\b|[).:\-])/i);
  if (directMatch) {
    return directMatch[1].toUpperCase() as OptionLetter;
  }

  // Exact or substring match against one of the option bodies
  const lower = str.toLowerCase();
  for (let i = 0; i < Math.min(4, normalizedOptions.length); i++) {
    const body = normalizedOptions[i].replace(/^[A-D]\)\s*/, '').trim().toLowerCase();
    if (body && (body === lower || lower.includes(body) || body.includes(lower))) {
      return VALID_LETTERS[i];
    }
  }

  return null;
}

export interface RawQuestionItem {
  type?: string;
  topic?: string;
  area?: string;
  difficulty?: string;
  question?: string;
  options?: unknown;
  answer?: unknown;
  explanation?: string;
  model_answer?: string;
  marks?: unknown;
  [key: string]: unknown;
}

/**
 * Deterministic, zero-cost server-side validation and normalization for MCQs
 * and short-answer exam questions. Replaces redundant second-pass LLM calls so
 * free-tier quota lasts twice as long.
 */
export function sanitizeMcqItems(rawList: unknown[]): {
  verified: RawQuestionItem[];
  dropped: number;
} {
  const verified: RawQuestionItem[] = [];
  let dropped = 0;

  for (const item of rawList) {
    if (!item || typeof item !== 'object') {
      dropped++;
      continue;
    }
    const q = item as RawQuestionItem;
    const questionText = String(q.question ?? '').replace(/\s+/g, ' ').trim();
    if (questionText.length < 6) {
      dropped++;
      continue;
    }

    const rawType = String(q.type ?? '').toLowerCase().trim();
    const isShort = rawType === 'short' || (!Array.isArray(q.options) && typeof q.model_answer === 'string');

    if (isShort) {
      verified.push({
        ...q,
        type: 'short',
        topic: String(q.topic || q.area || 'General').trim().slice(0, 120),
        question: questionText.slice(0, 600),
        model_answer: String(q.model_answer || 'Provide a clear, accurate explanation covering the key concept.').trim().slice(0, 800),
        marks: Math.max(1, Math.min(10, Math.round(Number(q.marks) || 2))),
      });
      continue;
    }

    const rawOptions = Array.isArray(q.options) ? q.options.map((o) => String(o ?? '').trim()).filter(Boolean) : [];
    if (rawOptions.length < 4) {
      dropped++;
      continue;
    }

    const normalizedOptions = rawOptions.slice(0, 4).map((opt, idx) => normalizeOptionText(opt, idx));
    const bodies = normalizedOptions.map((o) => o.replace(/^[A-D]\)\s*/, '').trim().toLowerCase());
    if (bodies.some((b) => !b) || new Set(bodies).size < 4) {
      dropped++;
      continue;
    }

    const answerLetter = normalizeAnswerLetter(q.answer, normalizedOptions);
    if (!answerLetter) {
      dropped++;
      continue;
    }

    verified.push({
      ...q,
      type: rawType === 'mcq' || q.type ? 'mcq' : undefined,
      topic: q.topic ? String(q.topic).trim().slice(0, 120) : undefined,
      area: q.area ? String(q.area).trim().slice(0, 120) : undefined,
      difficulty: q.difficulty ? String(q.difficulty).toLowerCase().trim() : undefined,
      question: questionText.slice(0, 600),
      options: normalizedOptions,
      answer: answerLetter,
      explanation: String(q.explanation || `Option ${answerLetter} is the correct choice.`).trim().slice(0, 500),
      marks: q.marks !== undefined ? Math.max(1, Math.min(5, Math.round(Number(q.marks) || 1))) : undefined,
    });
  }

  return { verified, dropped };
}

function extractRetrySeconds(raw: string): number | undefined {
  const match = raw.match(/(?:retry\s+in\s+|retryDelay["']?\s*[:=]\s*["']?)(\d+(?:\.\d+)?)s/i);
  if (!match) return undefined;
  const secs = Math.ceil(Number(match[1]));
  return Number.isFinite(secs) && secs > 0 && secs <= 300 ? secs : undefined;
}

function extractReadableMessage(raw: string): string {
  const trimmed = raw.trim();
  if (trimmed.startsWith('{') || trimmed.includes('{"error"')) {
    try {
      const jsonStart = trimmed.indexOf('{');
      const parsed = JSON.parse(trimmed.slice(jsonStart)) as { error?: { message?: string }; message?: string };
      const inner = parsed?.error?.message || parsed?.message;
      if (typeof inner === 'string' && inner.trim()) {
        return inner.trim().split('\n')[0].slice(0, 200);
      }
    } catch {
      // Fall through to clean text extraction
    }
  }
  return trimmed.replace(/\s+/g, ' ').slice(0, 200);
}

/**
 * Classifies Gemini API errors into clean, human-readable messages suitable for
 * a free-tier student deployment (never dumps raw JSON payloads into UI alerts).
 */
export function formatFriendlyGeminiError(err: unknown): AiErrorInfo {
  const raw = err instanceof Error ? err.message : String(err ?? '');

  if (/API_KEY_INVALID|API key not valid/i.test(raw)) {
    return {
      status: 400,
      code: 'invalid_key',
      message: 'The server Gemini API key is not valid.',
      guidance: 'Check GEMINI_API_KEY in Settings > Secrets and restart the server.',
    };
  }

  if (/\b403\b|PERMISSION_DENIED|denied access/i.test(raw)) {
    return {
      status: 403,
      code: 'denied_403',
      message: 'Gemini API access was denied (403).',
      guidance: 'Verify that GEMINI_API_KEY in Settings > Secrets is active for the Generative Language API.',
    };
  }

  if (/\b404\b|NOT_FOUND|no longer available/i.test(raw)) {
    return {
      status: 404,
      code: 'not_found_404',
      message: 'A requested Gemini model was not found (404).',
      guidance: 'Madam Shama uses active free-tier models (gemini-3.1-flash-lite and gemini-4-hydrogen). Please retry.',
    };
  }

  if (/\b429\b|RESOURCE_EXHAUSTED|quota|rate[- ]limit/i.test(raw)) {
    const retryAfterSeconds = extractRetrySeconds(raw);
    const isDailyQuota = /per\s*day|PerDay|daily|GenerateRequestsPerDay|limit:\s*0\b/i.test(raw);
    if (isDailyQuota) {
      return {
        status: 429,
        code: 'quota_429',
        message: 'Daily free-tier AI quota is exhausted for this key right now.',
        guidance:
          'Daily free-tier limits reset the next day (midnight Pacific Time) rather than after 60 seconds. Use all built-in offline practice banks, starter paths, and worked examples at 0 AI quota, or select a billing-enabled key in Settings > Secrets for higher limits.',
        retryAfterSeconds,
        isDailyQuota: true,
      };
    }
    const waitHint = retryAfterSeconds
      ? `Please wait about ${retryAfterSeconds} seconds and try again.`
      : 'Please wait 30–60 seconds and try again.';
    return {
      status: 429,
      code: 'quota_429',
      message: `Free-tier AI rate limit reached right now. ${waitHint}`,
      guidance:
        'Madam Shama queues and backs off requests automatically for free-tier usage. During busy sessions, use any built-in offline mode (0 AI quota) or select a billing-enabled key in Settings > Secrets.',
      retryAfterSeconds,
      isDailyQuota: false,
    };
  }

  if (/\b503\b|UNAVAILABLE|overloaded/i.test(raw)) {
    return {
      status: 503,
      code: 'upstream',
      message: 'The AI service is momentarily busy.',
      guidance: 'Please wait a few seconds and try again.',
    };
  }

  const clean = extractReadableMessage(raw);
  const looksTechnical = /\{|\}|stack|ECONN|fetch failed|Unexpected token/i.test(clean);
  return {
    status: 502,
    code: 'upstream',
    message: !clean || looksTechnical ? 'Madam Shama could not complete that request right now.' : clean,
    guidance: 'Please wait a moment and try again.',
  };
}

export interface TtlCache<T> {
  get(key: string): T | undefined;
  set(key: string, value: T): void;
  size(): number;
  clear(): void;
}

/**
 * Bounded in-memory TTL cache for sharing repeated grounded/campus queries
 * (e.g., official exam syllabi or path verifications) across students at zero cost.
 */
export function createTtlCache<T>(maxEntries = 120, ttlMs = 30 * 60 * 1000): TtlCache<T> {
  const store = new Map<string, { value: T; expiresAt: number }>();

  return {
    get(key: string): T | undefined {
      const entry = store.get(key);
      if (!entry) return undefined;
      if (Date.now() > entry.expiresAt) {
        store.delete(key);
        return undefined;
      }
      // Refresh LRU order
      store.delete(key);
      store.set(key, entry);
      return entry.value;
    },
    set(key: string, value: T): void {
      if (store.has(key)) store.delete(key);
      while (store.size >= maxEntries) {
        const oldestKey = store.keys().next().value;
        if (oldestKey === undefined) break;
        store.delete(oldestKey);
      }
      store.set(key, { value, expiresAt: Date.now() + ttlMs });
    },
    size(): number {
      return store.size;
    },
    clear(): void {
      store.clear();
    },
  };
}

export function normalizeCacheKey(parts: Array<string | number | undefined | null>): string {
  return parts
    .map((p) => String(p ?? '').toLowerCase().replace(/\s+/g, ' ').trim())
    .join('||');
}

/**
 * Stable, zero-cost multimodal Gemini variants verified active for both
 * speech-to-text audio transcription and voice interaction turns.
 * Avoids preview/gated endpoints (e.g. gemini-3.5-transcribe) that trigger 404/403.
 */
export const STABLE_AUDIO_MODELS = ['gemini-3.1-flash-lite', 'gemini-4-hydrogen'] as const;
export const STABLE_VOICE_MODELS = ['gemini-3.1-flash-lite', 'gemini-4-hydrogen'] as const;

export function selectAvailableModels(
  candidates: readonly string[],
  cooldowns: Map<string, number>,
  now = Date.now()
): string[] {
  const ready = candidates.filter((m) => (cooldowns.get(m) ?? 0) <= now);
  return ready.length > 0 ? ready : [...candidates];
}

export interface ModelFailoverDecision {
  abortAll: boolean;
  cooldownMs: number;
  retryNext: boolean;
  delayMs: number;
}

/**
 * Decides how to react when a specific Gemini model variant returns an error.
 * Only an invalid API key aborts immediately; 404 (not found), 403 (per-model
 * access restriction), 400 (unsupported modality), 429 (quota), and 503 (busy)
 * put the failing variant on cooldown and seamlessly fail over to the next
 * stable model variant.
 */
export function getModelFailoverAction(info: AiErrorInfo): ModelFailoverDecision {
  if (info.code === 'invalid_key' || info.code === 'missing_key') {
    return { abortAll: true, cooldownMs: 0, retryNext: false, delayMs: 0 };
  }
  if (info.code === 'not_found_404' || info.code === 'denied_403' || info.status === 400) {
    return { abortAll: false, cooldownMs: 30 * 60 * 1000, retryNext: true, delayMs: 0 };
  }
  if (info.status === 429) {
    if (info.isDailyQuota) {
      // Put this specific model on a 10-minute cooldown and fail over immediately to the alternate model's separate quota bucket
      return { abortAll: false, cooldownMs: 10 * 60 * 1000, retryNext: true, delayMs: 0 };
    }
    const cooldownSec = Math.min(60, Math.max(15, info.retryAfterSeconds ?? 25));
    return { abortAll: false, cooldownMs: cooldownSec * 1000, retryNext: true, delayMs: 400 };
  }
  if (info.status === 503) {
    return { abortAll: false, cooldownMs: 0, retryNext: true, delayMs: 400 };
  }
  return { abortAll: false, cooldownMs: 0, retryNext: true, delayMs: 250 };
}

