import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CAMPUS_PRACTICE_TRACKS,
  gradeShortAnswerLocally,
  selectCampusPracticeTrack,
} from './campusPracticeBank.ts';
import { sanitizeProfileForFirestore } from '../utils/pathRoadmap.ts';
import { createDemoStudent } from './seedData.ts';

test('CAMPUS_PRACTICE_TRACKS all contain valid 5-MCQ quizzes and 10-question mock papers', () => {
  assert.ok(CAMPUS_PRACTICE_TRACKS.length >= 4);
  for (const track of CAMPUS_PRACTICE_TRACKS) {
    assert.equal(track.quizQuestions.length, 5, `track ${track.id} quiz count`);
    for (const q of track.quizQuestions) {
      assert.equal(q.options.length, 4);
      assert.match(q.answer, /^[ABCD]$/);
    }
    assert.equal(track.mockQuestions.length, 10, `track ${track.id} mock count`);
    const mcqs = track.mockQuestions.filter((q) => q.type === 'mcq');
    const shorts = track.mockQuestions.filter((q) => q.type === 'short');
    assert.equal(mcqs.length, 7);
    assert.equal(shorts.length, 3);
    for (const m of mcqs) {
      assert.equal(m.options?.length, 4);
      assert.match(String(m.answer), /^[ABCD]$/);
    }
    for (const s of shorts) {
      assert.ok((s.model_answer || '').length > 20);
    }
  }
});

test('selectCampusPracticeTrack routes roles to matching offline tracks', () => {
  assert.equal(selectCampusPracticeTrack('Junior Data Analyst', ['SQL']).id, 'data-analytics');
  assert.equal(selectCampusPracticeTrack('B.Tech CSE Software Developer', ['Java', 'DSA']).id, 'cse-java-dsa');
  assert.equal(selectCampusPracticeTrack('AI Engineer', ['Python', 'LLM']).id, 'ai-python-builder');
  assert.equal(selectCampusPracticeTrack('SSC CGL Government Exam').id, 'aptitude-govt-placements');
});

test('gradeShortAnswerLocally awards fair marks based on key concepts', () => {
  const model = 'WHERE filters individual rows before GROUP BY while HAVING filters grouped aggregate results after GROUP BY.';
  const strong = gradeShortAnswerLocally(
    'WHERE filters individual rows before GROUP BY, whereas HAVING filters grouped aggregate rows after GROUP BY.',
    model,
    2
  );
  assert.equal(strong.awarded, 2);

  const brief = gradeShortAnswerLocally('same thing', model, 2);
  assert.equal(brief.awarded, 0);

  const partial = gradeShortAnswerLocally('WHERE is used before grouping rows in SQL queries.', model, 2);
  assert.ok(partial.awarded >= 1 && partial.awarded <= 2);
});

test('sanitizeProfileForFirestore strips invalid types and satisfies compact Firestore schema rules', () => {
  const demo = createDemoStudent('test_uid_123');
  const dirty = {
    ...demo,
    displayName: '   ',
    quiz_scores: [80, Number.NaN, Infinity, 92] as number[],
    done: 'not-a-map' as unknown as Record<string, boolean>,
    messages: [null as unknown as (typeof demo.messages)[number], demo.messages[0]],
    active_exam: { id: 1, qs: [], endTimeMs: 0, minutes: 10, subject: null, dropped: 0 },
  };

  const clean = sanitizeProfileForFirestore('WssWxbK00MPplb5P6kypp7SmyAE2', dirty);
  const ws = clean.workspace as Record<string, unknown>;
  assert.equal(clean.uid, 'WssWxbK00MPplb5P6kypp7SmyAE2');
  assert.equal(clean.displayName, 'Student');
  assert.deepEqual(ws.quiz_scores, [80, 92]);
  assert.deepEqual(ws.done, {});
  assert.equal((ws.messages as unknown[]).length, 1);
  assert.equal('active_exam' in clean, false);
  assert.equal('active_exam' in ws, false);
});
