import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeResponseTimingSummary,
  formatInterviewClock,
  formatPacingNote,
  getTimerProgressPct,
  getTimerUrgency,
} from './interviewTimer';

test('formatInterviewClock formats countdown and overtime cleanly', () => {
  assert.equal(formatInterviewClock(90), '01:30');
  assert.equal(formatInterviewClock(9), '00:09');
  assert.equal(formatInterviewClock(0), '00:00');
  assert.equal(formatInterviewClock(-12), '+00:12');
  assert.equal(formatInterviewClock(-75), '+01:15');
});

test('getTimerUrgency distinguishes thinking, calm, warning, urgent, overtime, and untimed', () => {
  assert.equal(getTimerUrgency(60, 0, 'answering'), 'untimed');
  assert.equal(getTimerUrgency(12, 90, 'thinking'), 'thinking');
  assert.equal(getTimerUrgency(70, 90, 'answering'), 'calm');
  assert.equal(getTimerUrgency(20, 90, 'answering'), 'warning');
  assert.equal(getTimerUrgency(10, 90, 'answering'), 'urgent');
  assert.equal(getTimerUrgency(-3, 90, 'answering'), 'overtime');
});

test('getTimerProgressPct clamps strictly within 0..100', () => {
  assert.equal(getTimerProgressPct(45, 90), 50);
  assert.equal(getTimerProgressPct(120, 90), 100);
  assert.equal(getTimerProgressPct(-5, 90), 0);
  assert.equal(getTimerProgressPct(30, 0), 0);
});

test('formatPacingNote reports on-time and overtime feedback accurately', () => {
  assert.equal(formatPacingNote(65, 90), '01:05 / 01:30 · On time');
  assert.equal(formatPacingNote(107, 90), '01:47 / 01:30 · 17s over');
  assert.equal(formatPacingNote(42, 0), 'Took 00:42');
});

test('computeResponseTimingSummary calculates avg, min, max, and on-time rate', () => {
  const empty = computeResponseTimingSummary([]);
  assert.equal(empty.totalAnswers, 0);
  assert.equal(empty.onTimePct, null);

  const summary = computeResponseTimingSummary([
    { elapsedSeconds: 60, limitSeconds: 90 },
    { elapsedSeconds: 105, limitSeconds: 90 },
    { elapsedSeconds: 75, limitSeconds: 90 },
  ]);
  assert.equal(summary.totalAnswers, 3);
  assert.equal(summary.avgSeconds, 80);
  assert.equal(summary.fastestSeconds, 60);
  assert.equal(summary.slowestSeconds, 105);
  assert.equal(summary.timedAnswers, 3);
  assert.equal(summary.onTimeCount, 2);
  assert.equal(summary.onTimePct, 67);
});
