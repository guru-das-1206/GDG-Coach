import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeEvidenceReadiness,
  computePaperMinutes,
  computeReadinessScore,
  generateStudyPlanIcs,
  getLevelForScore,
  getStreakDays,
  getWeakTopics,
  pickNextSyllabusScope,
  sanitizeExternalUrl,
  validateMcq,
} from './readiness';
import type { SyllabusSubject } from '../types';

test('computeEvidenceReadiness returns null overall when only unverified claims exist', () => {
  const report = computeEvidenceReadiness({
    skill_checks: [],
    mock_scores: [],
    quiz_scores: [],
    interview_scores: [],
    skill_projects_completed: 0,
    assessment: {
      claimed_readiness: 72,
      summary: 'Claimed intermediate SQL and Excel',
      requirements: [],
      prep_weeks: '6-8',
      missing_areas: [],
      date: '2026-11-25',
    },
  });
  assert.equal(report.overall, null);
  assert.equal(report.claimed, 72);
  assert.equal(report.confidence, 'low');
  assert.equal(report.gapFromClaimed, null);
});

test('computeEvidenceReadiness weights verified signals and flags gap from claimed readiness', () => {
  const report = computeEvidenceReadiness({
    skill_checks: [{ date: '2026-11-25', overall: 50, areas: { SQL: 50 } }],
    mock_scores: [60, 70, 80], // avg 70
    quiz_scores: [80],
    interview_scores: [7], // 70%
    skill_projects_completed: 2, // 50%
    assessment: {
      claimed_readiness: 80,
      summary: '',
      requirements: [],
      prep_weeks: '4',
      missing_areas: [],
      date: '2026-11-25',
    },
  });
  // (50*35 + 70*25 + 80*15 + 70*15 + 50*10) / 100 = (1750 + 1750 + 1200 + 1050 + 500) / 100 = 62.5 -> 63
  assert.equal(report.overall, 63);
  assert.equal(report.confidence, 'high');
  assert.equal(report.gapFromClaimed, -17);
});

test('getLevelForScore maps readiness thresholds accurately', () => {
  assert.equal(getLevelForScore(0), 'Beginner');
  assert.equal(getLevelForScore(24), 'Beginner');
  assert.equal(getLevelForScore(25), 'Learner');
  assert.equal(getLevelForScore(55), 'Improving');
  assert.equal(getLevelForScore(70), 'Strong');
  assert.equal(getLevelForScore(85), 'Placement-ready');
});

test('computeReadinessScore caps total at 100 and penalizes high-priority gaps', () => {
  const score = computeReadinessScore({
    roadmap_data: {
      summary: 'Test',
      exam_duration_minutes: 60,
      topics: ['SQL'],
      gaps: [{ skill: 'SQL', why: 'Core', priority: 'High' }],
      roadmap: [],
      careers: [],
    },
    quiz_scores: [100],
    mock_scores: [100],
    interview_scores: [10],
    skill_projects_completed: 5,
  });
  // Knowledge: 30 - 8 = 22, Quizzes: 20, Mock: 20, Interviews: 20, Projects: 10 => 92
  assert.equal(score.total, 92);
});

test('validateMcq normalizes option labels and rejects duplicate or invalid answers', () => {
  const good = validateMcq({
    topic: 'SQL',
    question: 'Which clause filters grouped rows?',
    options: ['WHERE', 'HAVING', 'ORDER BY', 'LIMIT'],
    answer: 'HAVING',
    explanation: 'HAVING filters after GROUP BY.',
  });
  assert.ok(good);
  assert.equal(good.answer, 'B');
  assert.deepEqual(good.options, ['A) WHERE', 'B) HAVING', 'C) ORDER BY', 'D) LIMIT']);

  const dup = validateMcq({
    question: 'Duplicate options test',
    options: ['A) Yes', 'B) yes'],
    answer: 'A',
  });
  assert.equal(dup, null);

  const outOfRange = validateMcq({
    question: 'Invalid letter',
    options: ['One', 'Two'],
    answer: 'D',
  });
  assert.equal(outOfRange, null);
});

test('computePaperMinutes enforces 10-minute minimum and 1.5m MCQ / 5m short timing', () => {
  assert.equal(computePaperMinutes([{ type: 'mcq' }, { type: 'mcq' }]), 10);
  assert.equal(
    computePaperMinutes([
      { type: 'mcq' },
      { type: 'mcq' },
      { type: 'mcq' },
      { type: 'mcq' },
      { type: 'short' },
      { type: 'short' },
    ]),
    16
  );
});

test('pickNextSyllabusScope rotates least-practised, weakest accuracy, then full paper', () => {
  const subs: SyllabusSubject[] = [
    { subject: 'Paper 1', exam: 'Test', units: [{ unit: 'Algebra', topics: [] }], books: '', sources: [], status: 'verified', note: '' },
    { subject: 'Paper 2', exam: 'Test', units: [{ unit: 'Statistics', topics: [] }], books: '', sources: [], status: 'verified', note: '' },
  ];
  const r1 = pickNextSyllabusScope(subs, { 'Paper 1': 1, 'Paper 2': 0 }, {});
  assert.equal(r1.label, 'Paper 2');

  const r2 = pickNextSyllabusScope(subs, { 'Paper 1': 1, 'Paper 2': 1 }, {});
  assert.equal(r2.label, 'All subjects (full paper)');

  const r3 = pickNextSyllabusScope(subs, { 'Paper 1': 2, 'Paper 2': 2 }, { Algebra: [4, 5], Statistics: [1, 5] });
  assert.equal(r3.label, 'Paper 2');
});

test('getWeakTopics sorts lowest accuracy below 70% first', () => {
  const weak = getWeakTopics({
    topic_stats: {
      Excel: [4, 5], // 80%
      SQL: [2, 5], // 40%
      Statistics: [1, 5], // 20%
    },
  });
  assert.deepEqual(weak, ['Statistics', 'SQL']);
});

test('getStreakDays counts consecutive days including yesterday grace', () => {
  assert.equal(getStreakDays(['2026-11-23', '2026-11-24', '2026-11-25'], '2026-11-25'), 3);
  assert.equal(getStreakDays(['2026-11-23', '2026-11-24'], '2026-11-25'), 2);
  assert.equal(getStreakDays(['2026-11-20'], '2026-11-25'), 0);
});

test('sanitizeExternalUrl allows http/https and rejects javascript/data protocols', () => {
  assert.equal(sanitizeExternalUrl('https://upsc.gov.in/exams'), 'https://upsc.gov.in/exams');
  assert.equal(sanitizeExternalUrl('javascript:alert(1)'), null);
  assert.equal(sanitizeExternalUrl('data:text/html,hi'), null);
});

test('generateStudyPlanIcs produces valid VCALENDAR with escaped punctuation', () => {
  const ics = generateStudyPlanIcs(
    {
      summary: 'Plan',
      exam_duration_minutes: 60,
      topics: [],
      gaps: [],
      careers: [],
      roadmap: [{ week: 1, focus: 'SQL, Joins; Basics', tasks: ['Practice INNER JOIN', 'Write 5 queries'] }],
    },
    'student-1',
    new Date('2026-12-01T00:00:00Z')
  );
  assert.ok(ics.includes('BEGIN:VCALENDAR'));
  assert.ok(ics.includes('SUMMARY:Week 1: SQL\\, Joins\\; Basics'));
  assert.ok(ics.includes('DTSTART;VALUE=DATE:20261201'));
  assert.ok(ics.includes('END:VCALENDAR'));
});
