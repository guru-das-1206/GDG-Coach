import test from 'node:test';
import assert from 'node:assert/strict';
import { createDemoStudent, createBlankStudent } from '../data/seedData';
import {
  buildComparableGoals,
  buildReadinessTrendSeries,
  buildVisualRoadmapPhases,
  classifyCostTier,
  hydrateProfileFromFirestore,
  sanitizeProfileForFirestore,
} from './pathRoadmap';

test('buildVisualRoadmapPhases produces 4 structured phases tailored to selected path', () => {
  const demo = createDemoStudent('test_uid');
  const firstPath = demo.explorer!.paths[0];
  const phases = buildVisualRoadmapPhases(firstPath, demo);

  assert.equal(phases.length, 4);
  assert.equal(phases[0].phaseNumber, 1);
  assert.equal(phases[3].phaseNumber, 4);
  assert.ok(phases[0].summary.includes(firstPath.first_step));
  assert.ok(phases[1].actions.some((a) => a.includes(firstPath.gaps[0])));
  assert.ok(phases[3].actions.some((a) => a.includes(firstPath.backup)));
  assert.ok(phases[0].targetReadiness <= phases[1].targetReadiness);
  assert.ok(phases[1].targetReadiness <= phases[2].targetReadiness);
});

test('buildReadinessTrendSeries computes delta and trend direction accurately', () => {
  const demo = createDemoStudent('test_uid');
  demo.readiness_history = [
    { date: '2026-11-01', score: 38, verifiedScore: 35, label: 'Start' },
    { date: '2026-11-10', score: 49, verifiedScore: 47, label: 'Quiz 2' },
    { date: '2026-11-20', score: 61, verifiedScore: 57, label: 'Mock 2' },
  ];

  const trend = buildReadinessTrendSeries(demo);
  assert.equal(trend.points.length, 3);
  assert.equal(trend.latestScore, 61);
  assert.equal(trend.delta, 23);
  assert.equal(trend.trendLabel, 'Improving');
  assert.equal(trend.claimedEstimate, 68);
});

test('buildReadinessTrendSeries falls back gracefully for a blank student', () => {
  const blank = createBlankStudent('blank_uid');
  const trend = buildReadinessTrendSeries(blank);
  assert.ok(trend.points.length >= 1);
  assert.equal(trend.delta, 0);
  assert.equal(trend.trendLabel, 'Steady');
});

test('buildComparableGoals compares selected paths and includes past goals', () => {
  const demo = createDemoStudent('test_uid');
  demo.past_goals = [
    {
      goal: 'Banking PO',
      until: '2026-10-15',
      mock_scores: [52, 58],
      quiz_scores: [60],
      interview_scores: [],
      projects: 0,
      level: 'Improving',
    },
  ];

  const compared = buildComparableGoals(demo, ['demo-p1', 'demo-p2', 'past-goal-0']);
  assert.equal(compared.length, 3);
  assert.equal(compared[0].id, 'demo-p1');
  assert.equal(compared[1].id, 'demo-p2');
  assert.equal(compared[2].kind, 'past_goal');
  assert.equal(compared[2].title, 'Banking PO');
  assert.equal(classifyCostTier('Free registration on government portal'), 'Low');
  assert.equal(classifyCostTier('Moderate upfront exam fee'), 'Moderate');
});

test('sanitizeProfileForFirestore enforces compact envelope, max lengths, and bounded lists', () => {
  const demo = createDemoStudent('uid_123');
  demo.displayName = 'A'.repeat(200);
  demo.compared_path_ids = ['p1', 'p2', 'p3', 'p4', 'p5', 'p6'];
  demo.topics = Array.from({ length: 60 }, (_, i) => `Topic ${i}`);
  demo.unlocked_badges = ['streak-7', 'mocks-5', 'streak-7'];

  const clean = sanitizeProfileForFirestore('uid_123', demo);
  const ws = clean.workspace as Record<string, unknown>;
  assert.equal(Object.keys(clean).length, 10);
  assert.equal(String(clean.displayName).length, 100);
  assert.deepEqual(clean.unlocked_badges, ['streak-7', 'mocks-5']);
  assert.equal((ws.compared_path_ids as string[]).length, 4);
  assert.equal((ws.topics as string[]).length, 40);
  assert.equal(clean.uid, 'uid_123');
});

test('active_exam survives sanitizeProfileForFirestore and hydrateProfileFromFirestore without vanishing', () => {
  const demo = createDemoStudent('uid_exam');
  demo.active_exam = {
    id: 987654,
    qs: [
      {
        type: 'mcq',
        topic: 'Physics Mechanics',
        question: 'What is SI unit of force?',
        options: ['A) Joule', 'B) Newton', 'C) Watt', 'D) Pascal'],
        answer: 'B',
        marks: 1,
      },
    ],
    endTimeMs: 9999999999999,
    minutes: 15,
    subject: 'Physics',
    dropped: 0,
  };

  const sanitized = sanitizeProfileForFirestore('uid_exam', demo);
  const hydrated = hydrateProfileFromFirestore('uid_exam', sanitized);

  assert.ok(hydrated.active_exam, 'active_exam must be restored after Firestore round-trip');
  assert.equal(hydrated.active_exam?.id, 987654);
  assert.equal(hydrated.active_exam?.qs.length, 1);
  assert.equal(hydrated.active_exam?.subject, 'Physics');
});
