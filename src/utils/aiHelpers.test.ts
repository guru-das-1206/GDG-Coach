import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createTtlCache,
  extractJsonArray,
  formatFriendlyGeminiError,
  getModelFailoverAction,
  normalizeAnswerLetter,
  normalizeCacheKey,
  sanitizeMcqItems,
  selectAvailableModels,
  STABLE_AUDIO_MODELS,
  STABLE_VOICE_MODELS,
} from './aiHelpers';

test('extractJsonArray handles top-level arrays and wrapped objects', () => {
  assert.deepEqual(extractJsonArray([{ id: 1 }], ['paths']), [{ id: 1 }]);
  assert.deepEqual(extractJsonArray({ paths: [{ title: 'GATE CSE' }] }, ['paths']), [{ title: 'GATE CSE' }]);
  assert.deepEqual(extractJsonArray({ Questions: [{ question: 'Q1' }] }, ['questions']), [{ question: 'Q1' }]);
  assert.deepEqual(extractJsonArray({ items: [1, 2, 3] }, ['paths']), [1, 2, 3]);
  assert.deepEqual(extractJsonArray(null, ['paths']), []);
  assert.deepEqual(extractJsonArray({ foo: 'bar' }, ['paths']), []);
});

test('normalizeAnswerLetter resolves letter formats and option text matches', () => {
  const opts = ['A) Stack', 'B) Queue', 'C) Binary Tree', 'D) Hash Map'];
  assert.equal(normalizeAnswerLetter('B', opts), 'B');
  assert.equal(normalizeAnswerLetter('c)', opts), 'C');
  assert.equal(normalizeAnswerLetter('Option D', opts), 'D');
  assert.equal(normalizeAnswerLetter('Answer: a.', opts), 'A');
  assert.equal(normalizeAnswerLetter('Binary Tree', opts), 'C');
  assert.equal(normalizeAnswerLetter('', opts), null);
});

test('sanitizeMcqItems normalizes valid MCQs, preserves short questions, and drops broken ones', () => {
  const raw = [
    {
      type: 'mcq',
      topic: 'SQL Joins',
      question: 'Which SQL join returns all rows from the left table and matched rows from the right?',
      options: ['INNER JOIN', 'LEFT JOIN', 'CROSS JOIN', 'SELF JOIN'],
      answer: 'Option B',
      explanation: 'LEFT JOIN keeps all left rows.',
    },
    {
      type: 'short',
      topic: 'SQL Joins',
      question: 'Explain the difference between WHERE and HAVING clauses in SQL.',
      model_answer: 'WHERE filters rows before grouping; HAVING filters aggregated groups.',
      marks: 2,
    },
    {
      type: 'mcq',
      question: 'Broken item with only 2 options',
      options: ['A) Yes', 'B) No'],
      answer: 'A',
    },
    {
      type: 'mcq',
      question: 'Broken item with duplicate options',
      options: ['A) Same', 'B) Same', 'C) Other', 'D) Another'],
      answer: 'A',
    },
  ];

  const { verified, dropped } = sanitizeMcqItems(raw);
  assert.equal(verified.length, 2);
  assert.equal(dropped, 2);
  assert.equal(verified[0].answer, 'B');
  assert.deepEqual(verified[0].options, ['A) INNER JOIN', 'B) LEFT JOIN', 'C) CROSS JOIN', 'D) SELF JOIN']);
  assert.equal(verified[1].type, 'short');
  assert.equal(verified[1].marks, 2);
});

test('formatFriendlyGeminiError hides raw JSON 429 blobs and extracts retry seconds', () => {
  const raw429 = JSON.stringify({
    error: {
      code: 429,
      message: 'You exceeded your current quota, please check your plan and billing details. Please retry in 38.2s.',
      status: 'RESOURCE_EXHAUSTED',
    },
  });

  const info = formatFriendlyGeminiError(new Error(raw429));
  assert.equal(info.status, 429);
  assert.equal(info.code, 'quota_429');
  assert.equal(info.retryAfterSeconds, 39);
  assert.ok(!info.message.includes('{"error"'), 'Message should not expose raw JSON');
  assert.ok(info.message.includes('39 seconds'));
  assert.ok(info.guidance.includes('free-tier'));
  assert.ok(!info.guidance.toLowerCase().includes('billing tier'));
});

test('createTtlCache stores, hits, evicts LRU, and normalizes keys', () => {
  const cache = createTtlCache<string>(2, 60_000);
  const k1 = normalizeCacheKey(['GATE CSE ', ' India']);
  const k2 = normalizeCacheKey(['SSC CGL', 'India']);
  const k3 = normalizeCacheKey(['Data Analyst', 'India']);

  assert.equal(k1, 'gate cse||india');
  cache.set(k1, 'v1');
  cache.set(k2, 'v2');
  assert.equal(cache.get(k1), 'v1'); // refreshes k1
  cache.set(k3, 'v3'); // evicts k2
  assert.equal(cache.size(), 2);
  assert.equal(cache.get(k2), undefined);
  assert.equal(cache.get(k1), 'v1');
  assert.equal(cache.get(k3), 'v3');
});

test('STABLE_AUDIO_MODELS and STABLE_VOICE_MODELS prioritize active non-preview models', () => {
  assert.deepEqual([...STABLE_AUDIO_MODELS], ['gemini-3.1-flash-lite', 'gemini-4-hydrogen']);
  assert.deepEqual([...STABLE_VOICE_MODELS], ['gemini-3.1-flash-lite', 'gemini-4-hydrogen']);
  assert.ok(!STABLE_AUDIO_MODELS.includes('gemini-3.5-transcribe' as never));
});

test('getModelFailoverAction retries alternate stable model on 404/403/429 and aborts only on invalid_key', () => {
  const act404 = getModelFailoverAction({ status: 404, code: 'not_found_404', message: 'Not found', guidance: '' });
  assert.equal(act404.abortAll, false);
  assert.equal(act404.retryNext, true);
  assert.equal(act404.cooldownMs, 30 * 60 * 1000);

  const act403 = getModelFailoverAction({ status: 403, code: 'denied_403', message: 'Denied', guidance: '' });
  assert.equal(act403.abortAll, false);
  assert.equal(act403.retryNext, true);
  assert.equal(act403.cooldownMs, 30 * 60 * 1000);

  const act429 = getModelFailoverAction({
    status: 429,
    code: 'quota_429',
    message: 'Quota',
    guidance: '',
    retryAfterSeconds: 40,
  });
  assert.equal(act429.abortAll, false);
  assert.equal(act429.retryNext, true);
  assert.equal(act429.cooldownMs, 40 * 1000);

  const actBadKey = getModelFailoverAction({ status: 400, code: 'invalid_key', message: 'Bad key', guidance: '' });
  assert.equal(actBadKey.abortAll, true);
  assert.equal(actBadKey.retryNext, false);

  const dailyInfo = formatFriendlyGeminiError(
    new Error('429 RESOURCE_EXHAUSTED: GenerateRequestsPerDayPerProjectPerModel-FreeTier limit: 0')
  );
  assert.equal(dailyInfo.status, 429);
  assert.equal(dailyInfo.isDailyQuota, true);
  assert.ok(dailyInfo.message.toLowerCase().includes('daily'));
  const actDaily = getModelFailoverAction(dailyInfo);
  assert.equal(actDaily.retryNext, true);
  assert.equal(actDaily.delayMs, 0);
  assert.equal(actDaily.cooldownMs, 10 * 60 * 1000);
});

test('selectAvailableModels skips cooled-down models and falls back if all are cooled down', () => {
  const now = 1_000_000;
  const cooldowns = new Map<string, number>([['gemini-3.1-flash-lite', now + 60_000]]);
  assert.deepEqual(selectAvailableModels(STABLE_AUDIO_MODELS, cooldowns, now), ['gemini-4-hydrogen']);

  cooldowns.set('gemini-4-hydrogen', now + 60_000);
  assert.deepEqual(selectAvailableModels(STABLE_AUDIO_MODELS, cooldowns, now), [
    'gemini-3.1-flash-lite',
    'gemini-4-hydrogen',
  ]);
});
