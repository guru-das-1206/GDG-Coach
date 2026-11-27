import test from 'node:test';
import assert from 'node:assert/strict';
import {
  api,
  ApiError,
  configureApiRetryRuntime,
  getApiRateLimitStatus,
  resetSessionRateLimit,
  subscribeApiRateLimitStatus,
} from './api';

type FetchMock = typeof globalThis.fetch;

function makeJsonResponse(
  status: number,
  body: unknown,
  headers: Record<string, string> = {}
): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', ...headers },
  });
}

test('all non-AI API calls retry with exponential backoff on intermittent 429 and recover gracefully', async () => {
  const originalFetch = globalThis.fetch;
  const delays: number[] = [];
  const phases: string[] = [];

  resetSessionRateLimit();
  configureApiRetryRuntime({
    standardMaxRetries: 3,
    standardBaseDelayMs: 500,
    standardMaxDelayMs: 4000,
    jitterRatio: 0,
    aiMinIntervalMs: 0,
    sleepFn: async (ms) => {
      delays.push(ms);
    },
  });

  const unsub = subscribeApiRateLimitStatus((s) => phases.push(s.phase));
  let calls = 0;

  globalThis.fetch = (async () => {
    calls++;
    if (calls === 1) {
      return makeJsonResponse(429, { error: 'Too many requests' }, { 'Retry-After': '2' });
    }
    if (calls === 2) {
      return makeJsonResponse(429, { error: 'Still busy' });
    }
    return makeJsonResponse(200, { ok: true, request: { id: 'req-1' } });
  }) as FetchMock;

  try {
    const res = await api.sendHelpRequest({
      uid: 'u1',
      studentName: 'Ananya',
      category: 'counsellor',
      message: 'Need review',
    });
    assert.equal(res.ok, true);
    assert.equal(calls, 3);
    // Attempt 0 respected Retry-After: 2s (2000ms), attempt 1 used 500 * 2^1 = 1000ms
    assert.deepEqual(delays, [2000, 1000]);
    assert.equal(getApiRateLimitStatus().phase, 'idle');
    assert.deepEqual(phases, ['idle', 'retrying', 'retrying', 'idle']);
  } finally {
    unsub();
    globalThis.fetch = originalFetch;
    resetSessionRateLimit();
    configureApiRetryRuntime();
  }
});

test('AI API calls retry intermittent 429s with exponential backoff and succeed once recovered', async () => {
  const originalFetch = globalThis.fetch;
  const delays: number[] = [];

  resetSessionRateLimit();
  configureApiRetryRuntime({
    aiMaxRetries: 3,
    aiBaseDelayMs: 1000,
    aiMaxDelayMs: 8000,
    jitterRatio: 0,
    aiMinIntervalMs: 0,
    sleepFn: async (ms) => {
      delays.push(ms);
    },
  });

  let calls = 0;
  globalThis.fetch = (async () => {
    calls++;
    if (calls <= 2) {
      return makeJsonResponse(429, { error: 'Per-minute limit hit', isDailyQuota: false });
    }
    return makeJsonResponse(200, { text: 'Recovered answer', model: 'gemini-test', sources: [] });
  }) as FetchMock;

  try {
    const reply = await api.coachReply({
      uid: 'u1',
      message: 'Hello',
      history: [],
      context: '',
      useSearch: false,
      replyLanguage: 'English',
    });
    assert.equal(reply.text, 'Recovered answer');
    assert.equal(calls, 3);
    assert.deepEqual(delays, [1000, 2000]);
    assert.equal(getApiRateLimitStatus().phase, 'idle');
  } finally {
    globalThis.fetch = originalFetch;
    resetSessionRateLimit();
    configureApiRetryRuntime();
  }
});

test('permanent daily quota 429 trips session exhaustion immediately, notifies user, fails fast on next AI call, yet keeps profile API working', async () => {
  const originalFetch = globalThis.fetch;
  const delays: number[] = [];

  resetSessionRateLimit();
  configureApiRetryRuntime({
    aiMaxRetries: 3,
    aiBaseDelayMs: 1000,
    aiMaxDelayMs: 8000,
    jitterRatio: 0,
    aiMinIntervalMs: 0,
    sleepFn: async (ms) => {
      delays.push(ms);
    },
  });

  let aiCalls = 0;
  let profileCalls = 0;

  globalThis.fetch = (async (input: RequestInfo | URL) => {
    const url = String(input);
    if (url.startsWith('/api/ai/')) {
      aiCalls++;
      return makeJsonResponse(429, {
        error: 'Daily free-tier AI quota exhausted.',
        code: 'quota_daily',
        isDailyQuota: true,
        guidance: 'Use offline practice tools until daily quota resets.',
      });
    }
    profileCalls++;
    return makeJsonResponse(200, { profile: null });
  }) as FetchMock;

  try {
    // First AI call fails immediately (no retries) and latches session exhaustion
    await assert.rejects(
      () =>
        api.coachReply({
          uid: 'u1',
          message: 'Hi',
          history: [],
          context: '',
          useSearch: false,
          replyLanguage: 'English',
        }),
      (err: unknown) => {
        assert.ok(err instanceof ApiError);
        assert.equal(err.status, 429);
        assert.equal(err.code, 'session_rate_limit');
        assert.equal(err.isSessionLimitReached, true);
        return true;
      }
    );

    assert.equal(aiCalls, 1);
    assert.deepEqual(delays, []);
    assert.equal(getApiRateLimitStatus().phase, 'exhausted');

    // Second AI call fails fast with ZERO extra fetch calls
    await assert.rejects(
      () =>
        api.generateQuiz({
          uid: 'u1',
          role: 'Data Analyst',
          topic: 'SQL',
          difficulty: 'Easy',
        }),
      (err: unknown) => {
        assert.ok(err instanceof ApiError);
        assert.equal(err.isSessionLimitReached, true);
        assert.equal(err.attempts, 0);
        return true;
      }
    );
    assert.equal(aiCalls, 1);

    // Non-AI workspace profile call continues working normally
    const prof = await api.loadProfile('u1');
    assert.equal(prof.profile, null);
    assert.equal(profileCalls, 1);

    // Resetting session rate limit allows retrying later
    resetSessionRateLimit();
    assert.equal(getApiRateLimitStatus().phase, 'idle');
  } finally {
    globalThis.fetch = originalFetch;
    resetSessionRateLimit();
    configureApiRetryRuntime();
  }
});

test('persistent 429 exhausting all exponential backoff retries marks session rate limit permanently reached', async () => {
  const originalFetch = globalThis.fetch;
  const delays: number[] = [];

  resetSessionRateLimit();
  configureApiRetryRuntime({
    aiMaxRetries: 2,
    aiBaseDelayMs: 600,
    aiMaxDelayMs: 5000,
    jitterRatio: 0,
    aiMinIntervalMs: 0,
    sleepFn: async (ms) => {
      delays.push(ms);
    },
  });

  let calls = 0;
  globalThis.fetch = (async () => {
    calls++;
    return makeJsonResponse(429, { error: 'Rate limit exceeded', isDailyQuota: false });
  }) as FetchMock;

  try {
    await assert.rejects(
      () =>
        api.interviewStart({
          uid: 'u1',
          role: 'Junior Data Analyst',
        }),
      (err: unknown) => {
        assert.ok(err instanceof ApiError);
        assert.equal(err.status, 429);
        assert.equal(err.isSessionLimitReached, true);
        assert.equal(err.attempts, 3); // 1 initial + 2 retries
        assert.match(err.message, /permanently for this session/i);
        return true;
      }
    );

    assert.equal(calls, 3);
    assert.deepEqual(delays, [600, 1200]);
    assert.equal(getApiRateLimitStatus().phase, 'exhausted');
  } finally {
    globalThis.fetch = originalFetch;
    resetSessionRateLimit();
    configureApiRetryRuntime();
  }
});

test('non-retryable 401 errors fail immediately on attempt 1 without tripping session rate limit', async () => {
  const originalFetch = globalThis.fetch;
  resetSessionRateLimit();
  configureApiRetryRuntime({
    standardMaxRetries: 3,
    jitterRatio: 0,
    sleepFn: async () => {},
  });

  let calls = 0;
  globalThis.fetch = (async () => {
    calls++;
    return makeJsonResponse(401, { error: 'Invalid passcode' });
  }) as FetchMock;

  try {
    await assert.rejects(
      () => api.mentorLogin('wrong-passcode'),
      (err: unknown) => {
        assert.ok(err instanceof ApiError);
        assert.equal(err.status, 401);
        assert.equal(err.isSessionLimitReached, undefined);
        return true;
      }
    );
    assert.equal(calls, 1);
    assert.equal(getApiRateLimitStatus().phase, 'idle');
  } finally {
    globalThis.fetch = originalFetch;
    resetSessionRateLimit();
    configureApiRetryRuntime();
  }
});
