import test from 'node:test';
import assert from 'node:assert/strict';
import { createBlankStudent } from '../data/seedData';
import { createHighSchoolStarterStudent } from '../data/zeroQuotaHub';
import { OPEN_PATHS_CATALOG } from '../data/openPathsCatalog';
import {
  buildFullHonestAnalysis,
  classifyReadinessDivision,
  scorePathFitForStudent,
} from './readinessDivision';

test('classifyReadinessDivision places blank students in beginner automatically', () => {
  const s = createBlankStudent('u1', 'Asha');
  const res = classifyReadinessDivision(s);
  assert.equal(res.activeId, 'beginner');
  assert.equal(res.source, 'auto');
});

test('classifyReadinessDivision detects exam_ready from high verified scores and mock stamina', () => {
  const s = createBlankStudent('u2', 'Vikram');
  s.role = 'SSC CGL';
  s.quiz_scores = [82, 86, 90];
  s.mock_scores = [78, 84];
  s.interview_scores = [8.0];
  s.skill_checks = [{ date: '2026-12-01', overall: 82, areas: { Quant: 84, Reasoning: 80 } }];
  const res = classifyReadinessDivision(s);
  assert.equal(res.activeId, 'exam_ready');
  assert.equal(res.source, 'auto');
});

test('classifyReadinessDivision detects exam_ready from last-moment exam chat cues', () => {
  const s = createBlankStudent('u3', 'Meera');
  s.syllabi = [{ subject: 'Physics', exam: 'Boards', units: [], books: '', sources: [], status: 'auto', note: '' }];
  s.messages = [
    { id: 'm1', role: 'user', content: 'My exam is tomorrow! I need last minute final revision help.' },
  ];
  const res = classifyReadinessDivision(s);
  assert.equal(res.activeId, 'exam_ready');
});

test('classifyReadinessDivision honors manual override while preserving honest autoDetectedId', () => {
  const s = createBlankStudent('u4', 'Arjun');
  s.readiness_division = 'exam_ready';
  const res = classifyReadinessDivision(s);
  assert.equal(res.activeId, 'exam_ready');
  assert.equal(res.source, 'manual');
  assert.equal(res.autoDetectedId, 'beginner');
  assert.match(res.reason, /Beginner/i);
});

test('buildFullHonestAnalysis separates strengths, weaknesses, ready-to-go topics, and solutions', () => {
  const s = createHighSchoolStarterStudent('u5', 'Priya');
  s.messages.push({
    id: 'u-msg-1',
    role: 'user',
    content: 'I am struggling with Trigonometry identities right now.',
  });
  const analysis = buildFullHonestAnalysis(s, OPEN_PATHS_CATALOG);
  assert.equal(analysis.division.id, 'intermediate');
  assert.ok(analysis.readyToGo.some((t) => t.topic === 'Algebra & Functions'));
  assert.ok(analysis.weaknesses.some((w) => w.topic === 'Physics Mechanics' || w.topic.includes('Kinematics')));
  assert.ok(analysis.weaknesses.some((w) => w.topic.toLowerCase().includes('trigonometry')));
  assert.ok(analysis.weaknesses.every((w) => w.solution.length > 15 && w.targetMode));
  assert.ok(analysis.easierPath !== null);
  assert.ok(analysis.signalsUsed.length >= 3);
});

test('scorePathFitForStudent penalizes high-cost paths when budget is None/Low', () => {
  const s = createBlankStudent('u6', 'Riya');
  s.explorer_profile.budget = 'None';
  s.explorer_profile.timeAvailable = 'Need income within 1-2 months';

  const freeShort = OPEN_PATHS_CATALOG.find((p) => p.id === 'cat-app-nats')!;
  const expensiveLong = OPEN_PATHS_CATALOG.find((p) => p.id === 'cat-abroad-ug')!;

  assert.ok(scorePathFitForStudent(freeShort, s) > scorePathFitForStudent(expensiveLong, s));
});
