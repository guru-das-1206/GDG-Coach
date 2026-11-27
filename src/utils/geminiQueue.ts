export interface BackoffOptions {
  baseDelayMs?: number;
  maxDelayMs?: number;
  jitterRatio?: number;
  retryAfterSeconds?: number;
  randomFn?: () => number;
}

/**
 * Computes exponential backoff delay (base * 2^attempt) with bounded jitter.
 * Respects server retryAfterSeconds hints when present and bounded.
 */
export function computeExponentialBackoffMs(attempt: number, opts: BackoffOptions = {}): number {
  const baseDelayMs = Math.max(100, opts.baseDelayMs ?? 1200);
  const maxDelayMs = Math.max(baseDelayMs, opts.maxDelayMs ?? 15_000);
  const jitterRatio = Math.max(0, Math.min(0.5, opts.jitterRatio ?? 0.2));
  const randomFn = opts.randomFn ?? Math.random;

  const safeAttempt = Math.max(0, Math.floor(attempt));
  const expDelay = Math.min(maxDelayMs, baseDelayMs * Math.pow(2, safeAttempt));
  const hintMs =
    typeof opts.retryAfterSeconds === 'number' && Number.isFinite(opts.retryAfterSeconds) && opts.retryAfterSeconds > 0
      ? Math.min(maxDelayMs, Math.ceil(opts.retryAfterSeconds * 1000))
      : 0;

  const target = Math.max(expDelay, hintMs);
  if (jitterRatio === 0) return Math.round(target);

  const jitterSpan = target * jitterRatio;
  const jitter = (randomFn() * 2 - 1) * jitterSpan;
  return Math.max(100, Math.min(maxDelayMs, Math.round(target + jitter)));
}

export interface RetryBackoffOptions<TError = unknown> {
  maxRetries?: number;
  baseDelayMs?: number;
  maxDelayMs?: number;
  jitterRatio?: number;
  shouldRetry: (err: TError, attempt: number) => { retry: boolean; retryAfterSeconds?: number };
  onRetry?: (err: TError, attempt: number, delayMs: number) => void;
  sleepFn?: (ms: number) => Promise<void>;
  randomFn?: () => number;
}

const defaultSleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/**
 * Executes an async operation with exponential backoff retries for transient errors (e.g., 429 RPM / 503).
 */
export async function runWithExponentialBackoff<T>(
  fn: (attempt: number) => Promise<T>,
  opts: RetryBackoffOptions
): Promise<T> {
  const maxRetries = Math.max(0, Math.floor(opts.maxRetries ?? 2));
  const sleepFn = opts.sleepFn ?? defaultSleep;

  let lastErr: unknown;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return await fn(attempt);
    } catch (err) {
      lastErr = err;
      if (attempt >= maxRetries) break;
      const decision = opts.shouldRetry(err, attempt);
      if (!decision.retry) break;
      const delayMs = computeExponentialBackoffMs(attempt, {
        baseDelayMs: opts.baseDelayMs,
        maxDelayMs: opts.maxDelayMs,
        jitterRatio: opts.jitterRatio,
        retryAfterSeconds: decision.retryAfterSeconds,
        randomFn: opts.randomFn,
      });
      opts.onRetry?.(err, attempt, delayMs);
      await sleepFn(delayMs);
    }
  }
  throw lastErr;
}

export interface RequestQueueOptions {
  concurrency?: number;
  minIntervalMs?: number;
  maxQueueSize?: number;
  nowFn?: () => number;
  sleepFn?: (ms: number) => Promise<void>;
}

export interface RequestQueue {
  enqueue<T>(task: () => Promise<T>): Promise<T>;
  coalesce<T>(key: string, task: () => Promise<T>): Promise<T>;
  stats(): { pending: number; active: number; inFlightKeys: number };
}

/**
 * Paced async request queue with configurable concurrency, minimum inter-request spacing,
 * and in-flight deduplication to prevent burst traffic from triggering free-tier 429 rate limits.
 */
export function createRequestQueue(opts: RequestQueueOptions = {}): RequestQueue {
  const concurrency = Math.max(1, Math.floor(opts.concurrency ?? 1));
  const minIntervalMs = Math.max(0, Math.floor(opts.minIntervalMs ?? 1000));
  const maxQueueSize = Math.max(1, Math.floor(opts.maxQueueSize ?? 40));
  const nowFn = opts.nowFn ?? Date.now;
  const sleepFn = opts.sleepFn ?? defaultSleep;

  type QueueEntry = {
    run: () => Promise<void>;
  };

  const pending: QueueEntry[] = [];
  const inFlightByKey = new Map<string, Promise<unknown>>();
  let active = 0;
  let lastDispatchAt = 0;
  let spacingLock: Promise<void> = Promise.resolve();

  const waitSpacingSlot = async (): Promise<void> => {
    if (minIntervalMs <= 0) return;
    let release!: () => void;
    const prev = spacingLock;
    spacingLock = new Promise<void>((resolve) => {
      release = resolve;
    });
    await prev;
    try {
      const elapsed = nowFn() - lastDispatchAt;
      if (lastDispatchAt > 0 && elapsed < minIntervalMs) {
        await sleepFn(minIntervalMs - elapsed);
      }
      lastDispatchAt = nowFn();
    } finally {
      release();
    }
  };

  const pump = () => {
    while (active < concurrency && pending.length > 0) {
      const next = pending.shift();
      if (!next) break;
      active++;
      void next.run().finally(() => {
        active--;
        pump();
      });
    }
  };

  const enqueue = <T>(task: () => Promise<T>): Promise<T> => {
    if (pending.length >= maxQueueSize) {
      return Promise.reject(
        Object.assign(new Error('AI request queue is temporarily full. Please wait a few seconds and retry.'), {
          status: 429,
          code: 'quota_429',
        })
      );
    }

    return new Promise<T>((resolve, reject) => {
      pending.push({
        run: async () => {
          try {
            await waitSpacingSlot();
            const result = await task();
            resolve(result);
          } catch (err) {
            reject(err);
          }
        },
      });
      pump();
    });
  };

  const coalesce = <T>(key: string, task: () => Promise<T>): Promise<T> => {
    const existing = inFlightByKey.get(key) as Promise<T> | undefined;
    if (existing) return existing;

    const promise = enqueue(task).finally(() => {
      if (inFlightByKey.get(key) === promise) {
        inFlightByKey.delete(key);
      }
    });
    inFlightByKey.set(key, promise);
    return promise;
  };

  return {
    enqueue,
    coalesce,
    stats: () => ({
      pending: pending.length,
      active,
      inFlightKeys: inFlightByKey.size,
    }),
  };
}
