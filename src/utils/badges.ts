import type { AppMode, StudentData } from '../types';
import { getStreakDays } from './readiness';

export type BadgeCategory = 'Consistency' | 'Exam Mastery' | 'Verified Skills' | 'Momentum';

export interface BadgeDefinition {
  id: string;
  title: string;
  shortLabel: string;
  description: string;
  category: BadgeCategory;
  target: number;
  unit: string;
  actionMode: AppMode;
  actionLabel: string;
  iconKey: 'flame' | 'file-check' | 'shield-check' | 'compass' | 'target' | 'zap' | 'mic' | 'wrench';
}

export interface EvaluatedBadge extends BadgeDefinition {
  current: number;
  progressPct: number;
  unlocked: boolean;
  unlockedAt: string | null;
}

export interface BadgeEvaluationResult {
  badges: EvaluatedBadge[];
  unlockedIds: string[];
  unlockDates: Record<string, string>;
  newlyUnlocked: EvaluatedBadge[];
  unlockedCount: number;
  totalCount: number;
}

export const ACHIEVEMENT_BADGES: BadgeDefinition[] = [
  {
    id: 'streak-7',
    title: '7-Day Study Streak',
    shortLabel: '7-Day Streak',
    description: 'Study consistently for 7 consecutive days without breaking momentum.',
    category: 'Consistency',
    target: 7,
    unit: 'days',
    actionMode: 'quiz',
    actionLabel: 'Take Rapid Quiz',
    iconKey: 'flame',
  },
  {
    id: 'mocks-5',
    title: '5 Mock Papers Completed',
    shortLabel: '5 Mock Papers',
    description: 'Complete 5 timed mock exam papers to build real exam stamina.',
    category: 'Exam Mastery',
    target: 5,
    unit: 'papers',
    actionMode: 'mock',
    actionLabel: 'Open Mock Paper',
    iconKey: 'file-check',
  },
  {
    id: 'skills-3',
    title: '3 Key Skills Verified',
    shortLabel: '3 Skills Verified',
    description: 'Score 60% or higher across 3 distinct skill areas in Skills Check diagnostics.',
    category: 'Verified Skills',
    target: 3,
    unit: 'skills',
    actionMode: 'skillcheck',
    actionLabel: 'Run Skills Check',
    iconKey: 'shield-check',
  },
  {
    id: 'first-path',
    title: 'Path Explorer Pioneer',
    shortLabel: 'Path Mapped',
    description: 'Set a clear target career goal or map tailored routes in Path Explorer.',
    category: 'Momentum',
    target: 1,
    unit: 'goal',
    actionMode: 'explorer',
    actionLabel: 'Open Path Explorer',
    iconKey: 'compass',
  },
  {
    id: 'micro-goals-5',
    title: '5 Daily Micro-Goals',
    shortLabel: '5 Micro-Goals',
    description: 'Lock in and finish 5 focused daily micro-goals.',
    category: 'Consistency',
    target: 5,
    unit: 'micro-goals',
    actionMode: 'coach',
    actionLabel: 'Open AI Coach',
    iconKey: 'target',
  },
  {
    id: 'quiz-ace',
    title: 'Rapid Quiz Ace',
    shortLabel: '80%+ Quiz',
    description: 'Achieve 80% or higher accuracy on a 5-question Rapid Quiz.',
    category: 'Exam Mastery',
    target: 80,
    unit: '% best',
    actionMode: 'quiz',
    actionLabel: 'Start Rapid Quiz',
    iconKey: 'zap',
  },
  {
    id: 'interview-3',
    title: 'Interview Ready',
    shortLabel: '3 Interviews',
    description: 'Complete 3 graded Voice Interview practice rounds with mentor feedback.',
    category: 'Verified Skills',
    target: 3,
    unit: 'rounds',
    actionMode: 'interview',
    actionLabel: 'Open Voice Interview',
    iconKey: 'mic',
  },
  {
    id: 'portfolio-2',
    title: 'Portfolio Builder',
    shortLabel: '2 Projects',
    description: 'Complete 2 hands-on Skill Builder mini-projects with viva checks.',
    category: 'Momentum',
    target: 2,
    unit: 'projects',
    actionMode: 'skills',
    actionLabel: 'Open Skill Builder',
    iconKey: 'wrench',
  },
];

export function countVerifiedSkillAreas(student: Pick<StudentData, 'skill_checks'>): number {
  const verifiedAreas = new Set<string>();
  for (const check of student.skill_checks || []) {
    if (!check || !check.areas || typeof check.areas !== 'object') continue;
    for (const [area, score] of Object.entries(check.areas)) {
      if (typeof score === 'number' && score >= 60 && area.trim()) {
        verifiedAreas.add(area.trim().toLowerCase());
      }
    }
  }
  return verifiedAreas.size;
}

export function countTotalMockPapers(student: Pick<StudentData, 'mock_scores' | 'past_goals'>): number {
  const activeCount = Array.isArray(student.mock_scores) ? student.mock_scores.length : 0;
  const pastCount = (student.past_goals || []).reduce(
    (sum, pg) => sum + (Array.isArray(pg.mock_scores) ? pg.mock_scores.length : 0),
    0
  );
  return activeCount + pastCount;
}

function measureBadgeProgress(badgeId: string, student: StudentData, todayIso?: string): number {
  switch (badgeId) {
    case 'streak-7':
      return getStreakDays(student.activity || [], todayIso);
    case 'mocks-5':
      return countTotalMockPapers(student);
    case 'skills-3':
      return countVerifiedSkillAreas(student);
    case 'first-path':
      return student.role?.trim() || (student.explorer?.paths?.length || 0) > 0 ? 1 : 0;
    case 'micro-goals-5':
      return Math.max(0, Math.round(Number(student.micro_goals_completed) || 0));
    case 'quiz-ace': {
      const scores = (student.quiz_scores || []).filter((n) => typeof n === 'number' && Number.isFinite(n));
      return scores.length > 0 ? Math.round(Math.max(...scores)) : 0;
    }
    case 'interview-3':
      return Array.isArray(student.interview_scores) ? student.interview_scores.length : 0;
    case 'portfolio-2':
      return Math.max(0, Math.round(Number(student.skill_projects_completed) || 0));
    default:
      return 0;
  }
}

export function evaluateBadges(student: StudentData, todayIso?: string): BadgeEvaluationResult {
  const today = todayIso || new Date().toISOString().slice(0, 10);
  const persistedSet = new Set(
    Array.isArray(student.unlocked_badges)
      ? student.unlocked_badges.filter((id): id is string => typeof id === 'string' && id.length > 0)
      : []
  );
  const unlockDates = student.badge_unlock_dates || {};

  const badges: EvaluatedBadge[] = ACHIEVEMENT_BADGES.map((def) => {
    const rawCurrent = measureBadgeProgress(def.id, student, today);
    const metNow = rawCurrent >= def.target;
    const previouslyUnlocked = persistedSet.has(def.id);
    const unlocked = previouslyUnlocked || metNow;
    const effectiveCurrent = unlocked ? Math.max(rawCurrent, def.target) : rawCurrent;
    const progressPct = Math.min(100, Math.max(0, Math.round((effectiveCurrent / def.target) * 100)));

    return {
      ...def,
      current: effectiveCurrent,
      progressPct,
      unlocked,
      unlockedAt: unlocked ? unlockDates[def.id] || today : null,
    };
  });

  const unlockedIds = badges.filter((b) => b.unlocked).map((b) => b.id);
  const nextUnlockDates: Record<string, string> = {};
  for (const b of badges) {
    if (b.unlocked && b.unlockedAt) {
      nextUnlockDates[b.id] = b.unlockedAt;
    }
  }
  const newlyUnlocked = badges.filter((b) => b.unlocked && !persistedSet.has(b.id));

  return {
    badges,
    unlockedIds,
    unlockDates: nextUnlockDates,
    newlyUnlocked,
    unlockedCount: unlockedIds.length,
    totalCount: badges.length,
  };
}
