import test from 'node:test';
import assert from 'node:assert/strict';
import {
  classifyApiRetryDecision,
  createSessionRateLimitTracker,
  parseRetryAfterHeader,
  type StorageLike,
} from './apiRetryPolicy';

function createMemoryStorage(): StorageLike {
  const map = new Map<string, string>();
  return {
    getItem: (k) => (map.has(k) ? map.get(k)! : null),
    setItem: (k, v) => {
      map.set(k, v);
    },
    removeItem: (k) => {
      map.delete(k);
    },
  };
}

test('parseRetryAfterHeader parses numeric seconds and HTTP dates safely', () => {
  assert.equal(parseRetryAfterHeader('5'), 5);
  assert.equal(parseRetryAfterHeader('2.2'), 3);
  assert.equal(parseRetryAfterHeader('0'), undefined);
  assert.equal(parseRetryAfterHeader('-10'), undefined);
  assert.equal(parseRetryAfterHeader(''), undefined);
  assert.equal(parseRetryAfterHeader(null), undefined);

  const now = Date.UTC(2026, 10, 26, 12, 0, 0);
  const futureDate = new Date(now + 7_000).toUTCString();
  assert.equal(parseRetryAfterHeader(futureDate, now), 7);

  const pastDate = new Date(now - 5_000).toUTCString();
  assert.equal(parseRetryAfterHeader(pastDate, now), undefined);
});

test('classifyApiRetryDecision distinguishes intermittent 429, permanent quota, transient 5xx, and 4xx', () => {
  // Intermittent 429 with retries left
  assert.deepEqual(classifyApiRetryDecision({ status: 429, retryAfterSeconds: 4 }, 0, 3), {
    retry: true,
    retryAfterSeconds: 4,
    isPermanentRateLimit: false,
  });

  // 429 with retries exhausted -> permanent rate limit
  assert.deepEqual(classifyApiRetryDecision({ status: 429 }, 3, 3), {
    retry: false,
    retryAfterSeconds: undefined,
    isPermanentRateLimit: true,
  });

  // Daily quota 429 -> immediately permanent without retrying
  assert.deepEqual(classifyApiRetryDecision({ status: 429, isDailyQuota: true }, 0, 3), {
    retry: false,
    retryAfterSeconds: undefined,
    isPermanentRateLimit: true,
  });

  // Long Retry-After (>60s) -> treated as permanent for session
  assert.deepEqual(classifyApiRetryDecision({ status: 429, retryAfterSeconds: 300 }, 0, 3), {
    retry: false,
    retryAfterSeconds: 300,
    isPermanentRateLimit: true,
  });

  // Transient 503 / 502 / 504 retries but missing_key does not
  assert.equal(classifyApiRetryDecision({ status: 503, code: 'network' }, 0, 3).retry, true);
  assert.equal(classifyApiRetryDecision({ status: 502 }, 1, 3).retry, true);
  assert.equal(classifyApiRetryDecision({ status: 503, code: 'missing_key' }, 0, 3).retry, false);

  // Client 4xx never retries
  assert.deepEqual(classifyApiRetryDecision({ status: 400 }, 0, 3), {
    retry: false,
    isPermanentRateLimit: false,
  });
  assert.deepEqual(classifyApiRetryDecision({ status: 401 }, 0, 3), {
    retry: false,
    isPermanentRateLimit: false,
  });
});

test('createSessionRateLimitTracker notifies subscribers, isolates scopes, persists in sessionStorage, and resets', () => {
  const storage = createMemoryStorage();
  const seenPhases: string[] = [];

  const tracker = createSessionRateLimitTracker({ storage, nowFn: () => 1_700_000_000_000 });
  const unsub = tracker.subscribe((s) => seenPhases.push(s.phase));

  assert.equal(tracker.getState().phase, 'idle');
  assert.equal(tracker.isExhaustedFor('/api/ai/coach'), false);

  tracker.markRetrying({
    endpoint: '/api/ai/coach',
    scope: 'ai',
    attempt: 1,
    maxRetries: 3,
    delayMs: 1200,
  });
  assert.equal(tracker.getState().phase, 'retrying');

  tracker.markRecovered();
  assert.equal(tracker.getState().phase, 'idle');

  // Permanent AI exhaustion blocks /api/ai/* but keeps /api/profile/* working
  tracker.markExhausted({
    endpoint: '/api/ai/coach',
    scope: 'ai',
    message: 'Daily AI limit reached.',
  });
  assert.equal(tracker.isExhaustedFor('/api/ai/coach'), true);
  assert.equal(tracker.isExhaustedFor('/api/ai/mock-paper'), true);
  assert.equal(tracker.isExhaustedFor('/api/profile/u1'), false);

  // Persists across reload within same browser session
  const reloadedTracker = createSessionRateLimitTracker({ storage });
  assert.equal(reloadedTracker.getState().phase, 'exhausted');
  assert.equal(reloadedTracker.isExhaustedFor('/api/ai/quiz'), true);

  // Reset clears both memory and session storage
  reloadedTracker.reset();
  assert.equal(reloadedTracker.getState().phase, 'idle');
  assert.equal(reloadedTracker.isExhaustedFor('/api/ai/quiz'), false);

  unsub();
  assert.deepEqual(seenPhases, ['idle', 'retrying', 'idle', 'exhausted']);
});
