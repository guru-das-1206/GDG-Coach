import React, { useMemo, useState } from 'react';
import type { AppMode, StudentData } from '../types';
import { evaluateBadges, type EvaluatedBadge } from '../utils/badges';
import { computeReadinessScore, getLevelForScore, getStreakDays } from '../utils/readiness';
import {
  ArrowRight,
  Award,
  CheckCircle2,
  Compass,
  FileCheck2,
  Flame,
  Lock,
  Mic,
  ShieldCheck,
  Target,
  Wrench,
  Zap,
} from 'lucide-react';

interface AchievementBadgesPanelProps {
  student: StudentData;
  onNavigate: (mode: AppMode) => void;
}

function BadgeIcon({ iconKey, unlocked }: { iconKey: EvaluatedBadge['iconKey']; unlocked: boolean }) {
  const cls = `h-4 w-4 ${unlocked ? 'text-teal-700' : 'text-slate-400'}`;
  switch (iconKey) {
    case 'flame':
      return <Flame className={unlocked ? 'h-4 w-4 text-amber-600' : cls} aria-hidden="true" />;
    case 'file-check':
      return <FileCheck2 className={cls} aria-hidden="true" />;
    case 'shield-check':
      return <ShieldCheck className={cls} aria-hidden="true" />;
    case 'compass':
      return <Compass className={cls} aria-hidden="true" />;
    case 'target':
      return <Target className={cls} aria-hidden="true" />;
    case 'zap':
      return <Zap className={unlocked ? 'h-4 w-4 text-amber-600' : cls} aria-hidden="true" />;
    case 'mic':
      return <Mic className={cls} aria-hidden="true" />;
    case 'wrench':
      return <Wrench className={cls} aria-hidden="true" />;
  }
}

export const AchievementBadgesPanel: React.FC<AchievementBadgesPanelProps> = ({ student, onNavigate }) => {
  const [filter, setFilter] = useState<'all' | 'unlocked' | 'locked'>('all');

  const evaluation = useMemo(() => evaluateBadges(student), [student]);
  const readiness = useMemo(() => computeReadinessScore(student).total, [student]);
  const levelName = getLevelForScore(readiness);
  const streak = getStreakDays(student.activity);

  const initials = (student.displayName || 'ST')
    .trim()
    .split(/\s+/)
    .map((part) => part[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  const visibleBadges = useMemo(() => {
    const list =
      filter === 'unlocked'
        ? evaluation.badges.filter((b) => b.unlocked)
        : filter === 'locked'
        ? evaluation.badges.filter((b) => !b.unlocked)
        : evaluation.badges;
    // Show unlocked badges first in 'all' view
    return [...list].sort((a, b) => Number(b.unlocked) - Number(a.unlocked) || b.progressPct - a.progressPct);
  }, [evaluation.badges, filter]);

  const completionPct = Math.round((evaluation.unlockedCount / Math.max(1, evaluation.totalCount)) * 100);

  return (
    <section
      aria-label="Student profile and achievement badges"
      className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6"
    >
      {/* Student Profile Summary Strip */}
      <div className="flex flex-col gap-4 border-b border-slate-200 pb-5 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3.5">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-teal-700 text-sm font-semibold text-white">
            {initials || 'ST'}
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="truncate text-base font-semibold text-slate-900">
                {student.displayName || 'Student'}
              </h2>
              <span className="text-xs font-medium text-teal-700">{levelName}</span>
            </div>
            <p className="mt-0.5 truncate text-xs text-slate-500">
              {student.role ? `Target goal: ${student.role}` : 'No target goal selected yet'} ·{' '}
              <span className="font-mono-num">{streak}d</span> study streak
            </p>
          </div>
        </div>

        <div className="flex flex-col items-start gap-1.5 sm:items-end">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-900">
            <Award className="h-4 w-4 text-teal-700" aria-hidden="true" />
            <span className="font-mono-num">
              {evaluation.unlockedCount} / {evaluation.totalCount}
            </span>
            <span>badges unlocked</span>
          </div>
          <div className="h-1.5 w-44 overflow-hidden rounded-full bg-slate-100">
            <div
              className="h-full rounded-full bg-teal-700 transition-all duration-300"
              style={{ width: `${completionPct}%` }}
            />
          </div>
        </div>
      </div>

      {/* Filter Header */}
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-semibold text-slate-900">Achievement Badges</h3>
          <p className="text-xs text-slate-500">
            Milestones unlock automatically as you build study streaks, finish mock papers, and verify key skills.
          </p>
        </div>

        <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-xs">
          {(
            [
              ['all', `All (${evaluation.totalCount})`],
              ['unlocked', `Unlocked (${evaluation.unlockedCount})`],
              ['locked', `In progress (${evaluation.totalCount - evaluation.unlockedCount})`],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setFilter(id)}
              className={`rounded-md px-2.5 py-1 font-medium transition-colors ${
                filter === id ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Badges Grid */}
      {visibleBadges.length === 0 ? (
        <div className="mt-5 rounded-lg border border-slate-200 bg-slate-50 px-4 py-6 text-center text-xs text-slate-600">
          {filter === 'unlocked'
            ? 'No badges unlocked yet—finish a Rapid Quiz, set a career goal, or keep a daily study streak to earn your first badge.'
            : 'Every milestone badge is unlocked! Outstanding consistency.'}
        </div>
      ) : (
        <div className="mt-4 grid grid-cols-1 gap-3.5 sm:grid-cols-2">
          {visibleBadges.map((badge) => (
            <div
              key={badge.id}
              className={`flex flex-col justify-between rounded-xl border p-4 transition-colors ${
                badge.unlocked
                  ? 'border-teal-200 bg-teal-50/35'
                  : 'border-slate-200 bg-white'
              }`}
            >
              <div>
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <div
                      className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border ${
                        badge.unlocked
                          ? 'border-teal-200 bg-white'
                          : 'border-slate-200 bg-slate-50'
                      }`}
                    >
                      <BadgeIcon iconKey={badge.iconKey} unlocked={badge.unlocked} />
                    </div>
                    <div className="min-w-0">
                      <div className="text-[11px] font-medium text-slate-500">{badge.category}</div>
                      <h4 className="text-sm font-semibold text-slate-900">{badge.title}</h4>
                    </div>
                  </div>

                  {badge.unlocked ? (
                    <span className="inline-flex shrink-0 items-center gap-1 text-[11px] font-semibold text-teal-800">
                      <CheckCircle2 className="h-3.5 w-3.5 text-teal-700" aria-hidden="true" />
                      Unlocked
                    </span>
                  ) : (
                    <span className="inline-flex shrink-0 items-center gap-1 text-[11px] font-medium text-slate-400">
                      <Lock className="h-3 w-3" aria-hidden="true" />
                      Locked
                    </span>
                  )}
                </div>

                <p className="mt-2.5 text-xs leading-relaxed text-slate-600">{badge.description}</p>
              </div>

              <div className="mt-3.5 border-t border-slate-200/70 pt-3">
                {badge.unlocked ? (
                  <div className="flex items-center justify-between text-[11px] text-teal-800">
                    <span className="font-mono-num font-medium">
                      {badge.current} / {badge.target} {badge.unit}
                    </span>
                    <span className="text-slate-500">
                      {badge.unlockedAt ? `Earned ${badge.unlockedAt}` : 'Milestone reached'}
                    </span>
                  </div>
                ) : (
                  <div className="space-y-2">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="font-mono-num font-medium text-slate-700">
                        {badge.current} / {badge.target} {badge.unit}
                      </span>
                      <span className="font-mono-num text-slate-500">{badge.progressPct}%</span>
                    </div>
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                      <div
                        className="h-full rounded-full bg-slate-400 transition-all duration-300"
                        style={{ width: `${Math.max(4, badge.progressPct)}%` }}
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() => onNavigate(badge.actionMode)}
                      className="inline-flex items-center gap-1 text-[11px] font-medium text-teal-700 hover:text-teal-800"
                    >
                      {badge.actionLabel}
                      <ArrowRight className="h-3 w-3" aria-hidden="true" />
                    </button>
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
};
