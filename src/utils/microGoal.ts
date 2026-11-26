import type { DailyMicroGoal, StudentData } from '../types';
import { getWeakTopics } from './readiness';

export const MICRO_GOAL_MAX_LENGTH = 140;

export function getTodayIsoDate(now = new Date()): string {
  return now.toISOString().slice(0, 10);
}

/**
 * Returns true if the student should be prompted with the Daily Micro-Goal popup
 * upon entering their workspace today.
 */
export function shouldShowMicroGoalPopup(student: StudentData | null, today = getTodayIsoDate()): boolean {
  if (!student || !student.notice_ok) return false;
  const current = student.daily_micro_goal;
  if (!current || current.date !== today) return true;
  if (current.skipped) return false;
  if (current.text && current.text.trim().length > 0) return false;
  return true;
}

/**
 * Sanitizes and bounds a DailyMicroGoal object before persisting to Firestore or local storage.
 */
export function sanitizeMicroGoal(goal: DailyMicroGoal | null | undefined): DailyMicroGoal | null {
  if (!goal || typeof goal !== 'object') return null;
  const date = typeof goal.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(goal.date) ? goal.date : getTodayIsoDate();
  const text = String(goal.text ?? '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, MICRO_GOAL_MAX_LENGTH);
  const minutes = Math.max(5, Math.min(120, Math.round(Number(goal.minutes) || 15)));
  const skipped = Boolean(goal.skipped);
  const completed = !skipped && Boolean(goal.completed);
  const completedAt =
    completed && typeof goal.completedAt === 'string' && goal.completedAt.length <= 40 ? goal.completedAt : undefined;

  if (!skipped && !text) return null;

  return {
    date,
    text,
    minutes,
    completed,
    ...(completedAt ? { completedAt } : {}),
    ...(skipped ? { skipped: true } : {}),
  };
}

/**
 * Generates 3 concise, realistic micro-goal ideas tailored to the student's
 * weakest topic, target role, or exploration stage.
 */
export function buildMicroGoalSuggestions(student: StudentData): Array<{ text: string; minutes: number }> {
  const weak = getWeakTopics(student);
  const role = (student.role || '').trim();
  const suggestions: Array<{ text: string; minutes: number }> = [];

  if (weak.length > 0) {
    suggestions.push({
      text: `Complete one 5-question Rapid Quiz on ${weak[0]}`.slice(0, MICRO_GOAL_MAX_LENGTH),
      minutes: 10,
    });
  } else if (role) {
    suggestions.push({
      text: `Take one 5-question Rapid Quiz for ${role}`.slice(0, MICRO_GOAL_MAX_LENGTH),
      minutes: 10,
    });
  } else {
    suggestions.push({
      text: 'Explore 3 realistic career routes in Path Explorer',
      minutes: 10,
    });
  }

  if (role) {
    suggestions.push({
      text: `Practise 2 spoken answers in Voice Interview for ${role}`.slice(0, MICRO_GOAL_MAX_LENGTH),
      minutes: 15,
    });
  } else {
    suggestions.push({
      text: 'Complete the 10-question Skills Check diagnostic',
      minutes: 15,
    });
  }

  if (student.topics && student.topics.length > 0) {
    const focusTopic = weak[1] || student.topics[0];
    suggestions.push({
      text: `Revise key concepts in ${focusTopic} and ask 1 doubt`.slice(0, MICRO_GOAL_MAX_LENGTH),
      minutes: 15,
    });
  } else {
    suggestions.push({
      text: 'Verify official dates or syllabus for 1 target exam',
      minutes: 10,
    });
  }

  return suggestions.slice(0, 3);
}
