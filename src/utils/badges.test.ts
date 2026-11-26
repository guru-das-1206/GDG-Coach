import test from 'node:test';
import assert from 'node:assert/strict';
import { countTotalMockPapers, countVerifiedSkillAreas, evaluateBadges } from './badges';
import { createBlankStudent } from '../data/seedData';

test('unlocks 7-day streak badge when student studies 7 consecutive days', () => {
  const student = createBlankStudent('u_streak');
  student.activity = [
    '2026-11-19',
    '2026-11-20',
    '2026-11-21',
    '2026-11-22',
    '2026-11-23',
    '2026-11-24',
    '2026-11-25',
  ];
  const res = evaluateBadges(student, '2026-11-25');
  const streakBadge = res.badges.find((b) => b.id === 'streak-7');
  assert.ok(streakBadge);
  assert.equal(streakBadge.unlocked, true);
  assert.equal(streakBadge.current, 7);
  assert.equal(streakBadge.progressPct, 100);
});

test('unlocks 5 mock papers badge across active and archived past goals', () => {
  const student = createBlankStudent('u_mocks');
  student.mock_scores = [62, 70, 78];
  student.past_goals = [
    {
      goal: 'IBPS PO',
      until: '2026-10-01',
      mock_scores: [55, 64],
      quiz_scores: [],
      interview_scores: [],
      projects: 0,
      level: 'Learner',
    },
  ];
  assert.equal(countTotalMockPapers(student), 5);
  const res = evaluateBadges(student, '2026-11-25');
  const mockBadge = res.badges.find((b) => b.id === 'mocks-5');
  assert.ok(mockBadge);
  assert.equal(mockBadge.unlocked, true);
  assert.equal(mockBadge.current, 5);
});

test('unlocks 3 verified skills badge only when 3 distinct areas score >= 60%', () => {
  const student = createBlankStudent('u_skills');
  student.skill_checks = [
    {
      date: '2026-11-20',
      overall: 55,
      areas: {
        Excel: 85,
        SQL: 45,
        Statistics: 60,
      },
    },
  ];
  assert.equal(countVerifiedSkillAreas(student), 2);
  let res = evaluateBadges(student, '2026-11-25');
  assert.equal(res.badges.find((b) => b.id === 'skills-3')?.unlocked, false);

  student.skill_checks.push({
    date: '2026-11-25',
    overall: 72,
    areas: {
      SQL: 75,
      Excel: 88, // duplicate area should not double-count
    },
  });
  assert.equal(countVerifiedSkillAreas(student), 3);
  res = evaluateBadges(student, '2026-11-25');
  assert.equal(res.badges.find((b) => b.id === 'skills-3')?.unlocked, true);
});

test('preserves previously unlocked badges permanently and detects newly unlocked diffs', () => {
  const student = createBlankStudent('u_persist');
  student.unlocked_badges = ['streak-7'];
  student.badge_unlock_dates = { 'streak-7': '2026-11-10' };
  student.activity = ['2026-11-25']; // current streak is only 1 day now
  student.quiz_scores = [85]; // newly earned quiz-ace!

  const res = evaluateBadges(student, '2026-11-25');
  const streakBadge = res.badges.find((b) => b.id === 'streak-7');
  assert.equal(streakBadge?.unlocked, true);
  assert.equal(streakBadge?.unlockedAt, '2026-11-10');

  const newlyIds = res.newlyUnlocked.map((b) => b.id);
  assert.ok(newlyIds.includes('quiz-ace'));
  assert.ok(!newlyIds.includes('streak-7'));
});
