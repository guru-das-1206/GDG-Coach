import test from 'node:test';
import assert from 'node:assert/strict';
import {
  COACH_SUBJECT_STARTERS,
  createHighSchoolStarterStudent,
  OFFLINE_INTERVIEW_DECKS,
  OFFLINE_SKILL_PROJECTS,
  OFFLINE_SKILLS_CHECKS,
  STARTER_MULTI_SUBJECT_SYLLABI,
  STARTER_PATH_BLUEPRINTS,
  WORKED_DOUBT_EXAMPLES,
} from './zeroQuotaHub';
import { pickNextSyllabusScope } from '../utils/readiness';

test('zeroQuotaHub ships rich multi-option offline content for every mode', () => {
  assert.ok(OFFLINE_SKILLS_CHECKS.length >= 3);
  for (const deck of OFFLINE_SKILLS_CHECKS) {
    assert.ok(deck.questions.length >= 8, `Skills check ${deck.id} should have >= 8 questions`);
  }
  assert.ok(OFFLINE_INTERVIEW_DECKS.length >= 3);
  assert.ok(WORKED_DOUBT_EXAMPLES.length >= 6);
  assert.ok(OFFLINE_SKILL_PROJECTS.length >= 4);
  assert.ok(STARTER_MULTI_SUBJECT_SYLLABI.length >= 3);
  assert.ok(STARTER_PATH_BLUEPRINTS.length >= 3);
  assert.ok(COACH_SUBJECT_STARTERS.length >= 5);
});

test('High School starter student loads multi-subject syllabus and rotates subjects cleanly', () => {
  const hs = createHighSchoolStarterStudent('hs_test_1');
  assert.equal(hs.syllabi.length, 3);
  assert.deepEqual(
    hs.syllabi.map((s) => s.subject),
    ['Physics', 'Chemistry', 'Mathematics']
  );

  // Physics already has 1 paper; Chemistry and Mathematics have 0 -> coach picks least-practised next
  const next = pickNextSyllabusScope(hs.syllabi, hs.subject_papers, hs.topic_stats);
  assert.ok(next.label === 'Chemistry' || next.label === 'Mathematics');
  assert.equal(next.subjects.length, 1);

  // After all 3 subjects tried once (total = 3? wait: 1+1+0 -> 2 papers -> next is 3rd subject; after 1+1+1 = 3 papers -> at 2%3===2 after 1+1+1? Let's test 2+2+1 = 5 -> 5%3 === 2 => All subjects)
  const combined = pickNextSyllabusScope(hs.syllabi, { Physics: 2, Chemistry: 2, Mathematics: 1 }, hs.topic_stats);
  assert.equal(combined.label, 'All subjects (full paper)');
  assert.equal(combined.subjects.length, 3);
});
