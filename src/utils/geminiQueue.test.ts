import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeExponentialBackoffMs,
  createRequestQueue,
  runWithExponentialBackoff,
} from './geminiQueue';

test('computeExponentialBackoffMs doubles per attempt, respects retryAfterSeconds, and caps at maxDelayMs', () => {
  assert.equal(computeExponentialBackoffMs(0, { baseDelayMs: 1000, maxDelayMs: 10_000, jitterRatio: 0 }), 1000);
  assert.equal(computeExponentialBackoffMs(1, { baseDelayMs: 1000, maxDelayMs: 10_000, jitterRatio: 0 }), 2000);
  assert.equal(computeExponentialBackoffMs(2, { baseDelayMs: 1000, maxDelayMs: 10_000, jitterRatio: 0 }), 4000);
  assert.equal(computeExponentialBackoffMs(5, { baseDelayMs: 1000, maxDelayMs: 10_000, jitterRatio: 0 }), 10_000);
  assert.equal(
    computeExponentialBackoffMs(0, { baseDelayMs: 1000, maxDelayMs: 10_000, jitterRatio: 0, retryAfterSeconds: 6 }),
    6000
  );
});

test('runWithExponentialBackoff retries transient 429s and succeeds when a later attempt passes', async () => {
  const delays: number[] = [];
  let calls = 0;

  const result = await runWithExponentialBackoff(
    async () => {
      calls++;
      if (calls < 3) throw { status: 429, retryable: true };
      return 'ok';
    },
    {
      maxRetries: 3,
      baseDelayMs: 500,
      maxDelayMs: 5000,
      jitterRatio: 0,
      shouldRetry: (err) => ({ retry: Boolean((err as { retryable?: boolean })?.retryable) }),
      onRetry: (_err, _attempt, delayMs) => delays.push(delayMs),
      sleepFn: async () => {},
    }
  );

  assert.equal(result, 'ok');
  assert.equal(calls, 3);
  assert.deepEqual(delays, [500, 1000]);
});

test('runWithExponentialBackoff aborts immediately on non-retryable errors', async () => {
  let calls = 0;
  await assert.rejects(
    runWithExponentialBackoff(
      async () => {
        calls++;
        throw { status: 400, retryable: false };
      },
      {
        maxRetries: 3,
        shouldRetry: (err) => ({ retry: Boolean((err as { retryable?: boolean })?.retryable) }),
        sleepFn: async () => {},
      }
    )
  );
  assert.equal(calls, 1);
});

test('createRequestQueue enforces concurrency=1, paces dispatches, and coalesces identical in-flight keys', async () => {
  let now = 1000;
  const sleeps: number[] = [];
  const queue = createRequestQueue({
    concurrency: 1,
    minIntervalMs: 500,
    nowFn: () => now,
    sleepFn: async (ms) => {
      sleeps.push(ms);
      now += ms;
    },
  });

  let active = 0;
  let peakActive = 0;
  const makeTask = (val: string) => async () => {
    active++;
    peakActive = Math.max(peakActive, active);
    await Promise.resolve();
    active--;
    return val;
  };

  const [a, b, c] = await Promise.all([
    queue.enqueue(makeTask('first')),
    queue.enqueue(makeTask('second')),
    queue.enqueue(makeTask('third')),
  ]);

  assert.deepEqual([a, b, c], ['first', 'second', 'third']);
  assert.equal(peakActive, 1);
  assert.deepEqual(sleeps, [500, 500]);

  let coalescedRuns = 0;
  const sharedTask = async () => {
    coalescedRuns++;
    await Promise.resolve();
    return 'shared-result';
  };
  const [r1, r2] = await Promise.all([
    queue.coalesce('roadmap:data-analyst', sharedTask),
    queue.coalesce('roadmap:data-analyst', sharedTask),
  ]);
  assert.equal(r1, 'shared-result');
  assert.equal(r2, 'shared-result');
  assert.equal(coalescedRuns, 1);
});
