import test from 'node:test';
import assert from 'node:assert/strict';
import { createBlankStudent, createDemoStudent } from '../data/seedData';
import {
  buildMicroGoalSuggestions,
  MICRO_GOAL_MAX_LENGTH,
  sanitizeMicroGoal,
  shouldShowMicroGoalPopup,
} from './microGoal';

test('shouldShowMicroGoalPopup triggers once per day after notice acceptance', () => {
  const today = '2026-11-25';
  const blank = createBlankStudent('stu_1');
  assert.equal(shouldShowMicroGoalPopup(blank, today), false, 'Should stay hidden before notice_ok');

  blank.notice_ok = true;
  assert.equal(shouldShowMicroGoalPopup(blank, today), true, 'Should show when no goal set today');

  blank.daily_micro_goal = {
    date: '2026-11-24',
    text: 'Yesterday goal',
    minutes: 15,
    completed: true,
  };
  assert.equal(shouldShowMicroGoalPopup(blank, today), true, 'Should show again on a new day');

  blank.daily_micro_goal = {
    date: today,
    text: 'Complete 1 Rapid Quiz',
    minutes: 10,
    completed: false,
  };
  assert.equal(shouldShowMicroGoalPopup(blank, today), false, 'Should hide once set today');

  blank.daily_micro_goal = {
    date: today,
    text: '',
    minutes: 15,
    completed: false,
    skipped: true,
  };
  assert.equal(shouldShowMicroGoalPopup(blank, today), false, 'Should hide if skipped today');
});

test('sanitizeMicroGoal bounds text length, minutes, and flags cleanly', () => {
  const longText = 'A'.repeat(250);
  const cleaned = sanitizeMicroGoal({
    date: '2026-11-25',
    text: `   ${longText}   `,
    minutes: 999,
    completed: true,
    completedAt: '2026-11-25T10:00:00.000Z',
  });
  assert.ok(cleaned);
  assert.equal(cleaned.text.length, MICRO_GOAL_MAX_LENGTH);
  assert.equal(cleaned.minutes, 120);
  assert.equal(cleaned.completed, true);
  assert.equal(cleaned.completedAt, '2026-11-25T10:00:00.000Z');

  assert.equal(sanitizeMicroGoal({ date: '2026-11-25', text: '   ', minutes: 10, completed: false }), null);

  const skipped = sanitizeMicroGoal({ date: '2026-11-25', text: '', minutes: 10, completed: true, skipped: true });
  assert.ok(skipped);
  assert.equal(skipped.skipped, true);
  assert.equal(skipped.completed, false);
});

test('buildMicroGoalSuggestions tailors suggestions to weak topics and active goal', () => {
  const demo = createDemoStudent('stu_demo');
  const suggestions = buildMicroGoalSuggestions(demo);
  assert.equal(suggestions.length, 3);
  assert.ok(suggestions[0].text.toLowerCase().includes('sql') || suggestions[0].text.toLowerCase().includes('quiz'));
  assert.ok(suggestions.every((s) => s.text.length <= MICRO_GOAL_MAX_LENGTH && s.minutes >= 5));
});
