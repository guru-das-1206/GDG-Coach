import React, { useEffect, useMemo, useState } from 'react';
import type { GoalComparisonBrief, StudentData } from '../types';
import { api, ApiError } from '../services/api';
import type { ComparableGoalItem } from '../utils/pathRoadmap';
import {
  buildSideBySideComparison,
  createCustomComparableGoal,
  getSelectableCompareGoals,
  type ComparedGoalProfile,
} from '../utils/goalCompare';
import { sanitizeExternalUrl } from '../utils/readiness';
import { FormattedText } from './VoiceControls';
import {
  ArrowLeftRight,
  CalendarClock,
  CheckCircle2,
  ExternalLink,
  GitCompareArrows,
  Globe,
  Layers,
  Loader2,
  Plus,
  Target,
} from 'lucide-react';

interface GoalComparisonViewProps {
  student: StudentData;
  comparedIds: string[];
  onToggleCompare: (id: string) => void;
  onSetComparedPair?: (idA: string, idB: string) => void;
  onSelectGoal: (title: string) => Promise<void>;
  onSelectPathRoadmap: (id: string) => void;
}

export function GoalComparisonView({
  student,
  comparedIds,
  onSetComparedPair,
  onSelectGoal,
  onSelectPathRoadmap,
}: GoalComparisonViewProps) {
  const [customGoals, setCustomGoals] = useState<ComparableGoalItem[]>([]);
  const [customInput, setCustomInput] = useState('');
  const [customTargetSlot, setCustomTargetSlot] = useState<'A' | 'B'>('B');
  const [showCustomForm, setShowCustomForm] = useState(false);

  const [aiBrief, setAiBrief] = useState<GoalComparisonBrief | null>(null);
  const [comparingAi, setComparingAi] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [switchingTitle, setSwitchingTitle] = useState<string | null>(null);

  const allOptions = useMemo(
    () => getSelectableCompareGoals(student, customGoals),
    [student, customGoals]
  );

  // Resolve initial two distinct goals from pinned comparedIds or first two options
  const resolveDefaultPair = (): [string, string] => {
    const validPinned = comparedIds.filter((id) => allOptions.some((o) => o.id === id));
    const first = validPinned[0] || allOptions[0]?.id || '';
    const second =
      validPinned.find((id) => id !== first) ||
      allOptions.find((o) => o.id !== first)?.id ||
      first;
    return [first, second];
  };

  const [goalAId, setGoalAId] = useState<string>(() => resolveDefaultPair()[0]);
  const [goalBId, setGoalBId] = useState<string>(() => resolveDefaultPair()[1]);

  // Keep selections valid when student profile or explored paths change
  useEffect(() => {
    if (allOptions.length === 0) return;
    const hasA = allOptions.some((o) => o.id === goalAId);
    const hasB = allOptions.some((o) => o.id === goalBId);
    if (!hasA || !hasB || (allOptions.length >= 2 && goalAId === goalBId)) {
      const [nextA, nextB] = resolveDefaultPair();
      setGoalAId(nextA);
      setGoalBId(nextB);
    }
  }, [allOptions, comparedIds.join('|')]);

  const goalAOption = allOptions.find((o) => o.id === goalAId) || allOptions[0] || null;
  const goalBOption =
    allOptions.find((o) => o.id === goalBId && o.id !== goalAOption?.id) ||
    allOptions.find((o) => o.id !== goalAOption?.id) ||
    null;

  const comparison = useMemo(() => {
    if (!goalAOption || !goalBOption) return null;
    return buildSideBySideComparison(student, goalAOption, goalBOption);
  }, [student, goalAOption, goalBOption]);

  const handleChangeA = (nextId: string) => {
    setAiBrief(null);
    setAiError(null);
    if (nextId === goalBId && goalAOption) {
      setGoalBId(goalAOption.id);
      setGoalAId(nextId);
      onSetComparedPair?.(nextId, goalAOption.id);
      return;
    }
    setGoalAId(nextId);
    if (goalBOption) onSetComparedPair?.(nextId, goalBOption.id);
  };

  const handleChangeB = (nextId: string) => {
    setAiBrief(null);
    setAiError(null);
    if (nextId === goalAId && goalBOption) {
      setGoalAId(goalBOption.id);
      setGoalBId(nextId);
      onSetComparedPair?.(goalBOption.id, nextId);
      return;
    }
    setGoalBId(nextId);
    if (goalAOption) onSetComparedPair?.(goalAOption.id, nextId);
  };

  const handleSwapGoals = () => {
    if (!goalAOption || !goalBOption) return;
    setGoalAId(goalBOption.id);
    setGoalBId(goalAOption.id);
    onSetComparedPair?.(goalBOption.id, goalAOption.id);
  };

  const handleAddCustomGoal = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = customInput.trim();
    if (!cleaned) return;
    const existing = allOptions.find((o) => o.title.toLowerCase() === cleaned.toLowerCase());
    const targetItem = existing || createCustomComparableGoal(cleaned, student);
    if (!existing) {
      setCustomGoals((prev) => [...prev, targetItem]);
    }
    setAiBrief(null);
    setAiError(null);
    if (customTargetSlot === 'A') {
      setGoalAId(targetItem.id);
      if (goalBId === targetItem.id && goalAOption && goalAOption.id !== targetItem.id) {
        setGoalBId(goalAOption.id);
      }
    } else {
      setGoalBId(targetItem.id);
      if (goalAId === targetItem.id && goalBOption && goalBOption.id !== targetItem.id) {
        setGoalAId(goalBOption.id);
      }
    }
    setCustomInput('');
    setShowCustomForm(false);
  };

  const handleRunSearchComparison = async () => {
    if (!comparison) return;
    setComparingAi(true);
    setAiError(null);
    try {
      const profileSummary = `Qualification: ${student.explorer_profile.qualification || 'Not specified'}. Location: ${
        student.explorer_profile.location || 'General'
      }. Budget: ${student.explorer_profile.budget}. Time: ${student.explorer_profile.timeAvailable}. Skills: ${
        student.skills || student.explorer_profile.skills || 'Not specified'
      }. Constraints: ${student.explorer_profile.constraints || 'None'}.`;

      const res = await api.compareGoals({
        uid: student.uid,
        goals: [
          {
            title: comparison.goalA.item.title,
            category: comparison.goalA.item.category,
            readiness: comparison.goalA.item.readiness,
            timeline: comparison.goalA.timeline.rawLabel,
            requiredSkills: comparison.goalA.requiredSkills.map((s) => s.name),
          },
          {
            title: comparison.goalB.item.title,
            category: comparison.goalB.item.category,
            readiness: comparison.goalB.item.readiness,
            timeline: comparison.goalB.timeline.rawLabel,
            requiredSkills: comparison.goalB.requiredSkills.map((s) => s.name),
          },
        ],
        profileSummary,
      });
      setAiBrief(res);
    } catch (err) {
      setAiError(err instanceof ApiError ? err.message : 'Could not run live Google Search comparison right now.');
    } finally {
      setComparingAi(false);
    }
  };

  const handleSetGoal = async (title: string) => {
    setSwitchingTitle(title);
    try {
      await onSelectGoal(title);
    } finally {
      setSwitchingTitle(null);
    }
  };

  const renderSideColumn = (
    profile: ComparedGoalProfile,
    slotLabel: 'Goal A' | 'Goal B',
    timelineBarPercent: number,
    isReadinessLeader: boolean,
    isFasterTimeline: boolean
  ) => {
    const { item, requiredSkills, coveredCount, strengthenCount, missingCount, timeline } = profile;
    const isExploredCard = student.explorer?.paths.some((p) => p.id === item.id);

    return (
      <article
        data-testid={`compare-card-${slotLabel === 'Goal A' ? 'a' : 'b'}`}
        className="flex flex-col rounded-xl border border-slate-200 bg-white p-5 sm:p-6"
      >
        {/* Column Header */}
        <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2 text-[11px] font-medium">
              <span className="font-semibold uppercase tracking-wide text-teal-800">{slotLabel}</span>
              <span className="text-slate-300">·</span>
              <span className="capitalize text-slate-500">{item.category}</span>
              {item.isActiveGoal && (
                <span className="rounded bg-emerald-50 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-800">
                  Active goal
                </span>
              )}
            </div>
            <h3 className="mt-1 text-lg font-semibold tracking-tight text-slate-900">{item.title}</h3>
          </div>
          <div className="flex shrink-0 flex-wrap gap-1.5">
            {isExploredCard && (
              <button
                type="button"
                onClick={() => onSelectPathRoadmap(item.id)}
                className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-[11px] font-medium text-slate-700 hover:bg-slate-50"
              >
                Roadmap
              </button>
            )}
            {!item.isActiveGoal && (
              <button
                type="button"
                onClick={() => handleSetGoal(item.title)}
                disabled={switchingTitle === item.title}
                className="inline-flex items-center gap-1 rounded-lg bg-teal-700 px-3 py-1.5 text-[11px] font-medium text-white hover:bg-teal-800 disabled:opacity-60"
              >
                {switchingTitle === item.title ? (
                  <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />
                ) : (
                  <Target className="h-3 w-3" aria-hidden="true" />
                )}
                Make goal
              </button>
            )}
          </div>
        </div>

        {/* 1. Readiness Score Section */}
        <div className="border-b border-slate-100 py-4">
          <div className="flex items-baseline justify-between gap-2">
            <div>
              <div className="text-xs font-semibold text-slate-800">Readiness Score</div>
              <div className="text-[11px] text-slate-500">{profile.readinessSourceLabel}</div>
            </div>
            <div className="text-right">
              <span className="font-mono-num text-2xl font-semibold text-slate-900">{item.readiness}%</span>
              {isReadinessLeader && (
                <div className="text-[11px] font-medium text-emerald-700">Higher readiness</div>
              )}
            </div>
          </div>
          <div className="mt-2.5 h-2 w-full overflow-hidden rounded-full bg-slate-100">
            <div
              className={`h-full rounded-full transition-all duration-300 ${
                item.readiness >= 65 ? 'bg-emerald-600' : item.readiness >= 45 ? 'bg-teal-700' : 'bg-amber-500'
              }`}
              style={{ width: `${Math.max(5, Math.min(100, item.readiness))}%` }}
            />
          </div>
          <p className="mt-2 text-xs leading-relaxed text-slate-600">{item.readinessNote}</p>
        </div>

        {/* 2. Required Skills Section */}
        <div className="border-b border-slate-100 py-4">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h4 className="text-xs font-semibold text-slate-800">
              Required Skills ({requiredSkills.length})
            </h4>
            <div className="font-mono-num text-[11px] text-slate-600">
              <span className="text-emerald-700">{coveredCount} covered</span>
              <span className="mx-1 text-slate-300">·</span>
              <span className="text-amber-700">{strengthenCount} strengthen</span>
              <span className="mx-1 text-slate-300">·</span>
              <span className="text-rose-700">{missingCount} to learn</span>
            </div>
          </div>

          <ul className="mt-3 space-y-2">
            {requiredSkills.map((sk, idx) => (
              <li
                key={idx}
                className="flex items-start justify-between gap-2 rounded-lg border border-slate-100 bg-slate-50/70 px-3 py-2 text-xs"
              >
                <div className="min-w-0">
                  <div className="font-medium text-slate-800">{sk.name}</div>
                  <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[11px] text-slate-500">
                    <span>Est. {sk.estimatedHours}</span>
                    {sk.isShared && (
                      <span className="font-medium text-teal-700">· Transferable across both goals</span>
                    )}
                  </div>
                </div>
                <span
                  className={`shrink-0 rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                    sk.status === 'Covered'
                      ? 'bg-emerald-50 text-emerald-800'
                      : sk.status === 'Strengthen'
                        ? 'bg-amber-50 text-amber-800'
                        : 'bg-rose-50 text-rose-800'
                  }`}
                >
                  {sk.status}
                </span>
              </li>
            ))}
          </ul>
        </div>

        {/* 3. Rough Timeline Projection Section */}
        <div className="border-b border-slate-100 py-4">
          <div className="flex items-baseline justify-between gap-2">
            <div>
              <h4 className="text-xs font-semibold text-slate-800">Rough Timeline Projection</h4>
              <div className="text-[11px] text-slate-500">{timeline.paceNote}</div>
            </div>
            <div className="text-right">
              <div className="font-mono-num whitespace-nowrap text-sm font-semibold text-slate-900">
                {timeline.shortLabel}
              </div>
              {isFasterTimeline && (
                <div className="text-[11px] font-medium text-teal-700">Shorter runway</div>
              )}
            </div>
          </div>
          {timeline.rawLabel !== timeline.shortLabel && (
            <p className="mt-1 text-[11px] text-slate-500">{timeline.rawLabel}</p>
          )}

          {/* Proportional visual timeline bar */}
          <div className="mt-2.5">
            <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
              <div
                className={`h-full rounded-full transition-all duration-300 ${
                  isFasterTimeline ? 'bg-teal-700' : 'bg-slate-500'
                }`}
                style={{ width: `${timelineBarPercent}%` }}
              />
            </div>
            <div className="mt-1 flex justify-between text-[10px] text-slate-500">
              <span>Today</span>
              <span className="font-mono-num">
                Est. midpoint: ~{timeline.midpointMonths} mo
              </span>
            </div>
          </div>

          {/* 4-Phase Projected Milestones */}
          <ol className="mt-3 space-y-2 border-l-2 border-slate-200 pl-3">
            {timeline.milestones.map((m, idx) => (
              <li key={idx} className="text-xs">
                <div className="flex items-baseline justify-between gap-2">
                  <span className="font-semibold text-slate-800">{m.phase}</span>
                  <span className="font-mono-num shrink-0 text-[11px] text-teal-800">{m.windowLabel}</span>
                </div>
                <p className="mt-0.5 text-[11px] leading-relaxed text-slate-600">{m.focus}</p>
              </li>
            ))}
          </ol>
        </div>

        {/* 4. Practical Decision Details */}
        <dl className="mt-4 space-y-2 text-xs">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <dt className="font-semibold text-slate-800">Rough Cost</dt>
              <dd className="mt-0.5 text-slate-600">{item.cost}</dd>
            </div>
            <div>
              <dt className="font-semibold text-slate-800">Eligibility</dt>
              <dd className="mt-0.5 text-slate-600">{item.eligibility}</dd>
            </div>
          </div>
          <div>
            <dt className="font-semibold text-amber-800">Key Risk</dt>
            <dd className="mt-0.5 text-slate-600">{item.risks}</dd>
          </div>
          <div>
            <dt className="font-semibold text-teal-800">Parallel Backup</dt>
            <dd className="mt-0.5 text-slate-600">{item.backup}</dd>
          </div>
          <div className="pt-1 text-[11px] text-slate-500">
            {item.factCheckedDate ? (
              <span className="inline-flex items-center gap-1 font-medium text-emerald-700">
                <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                Fact-checked {item.factCheckedDate} ({item.sourceCount} source{item.sourceCount === 1 ? '' : 's'})
              </span>
            ) : (
              <span>Verify officially at: {item.verifyWhere}</span>
            )}
          </div>
        </dl>
      </article>
    );
  };

  return (
    <section aria-label="Side-by-Side Career Goal Comparison" className="space-y-6">
      {/* Head-to-Head Dual Goal Selector */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="flex items-center gap-1.5 text-xs font-medium text-teal-800">
              <GitCompareArrows className="h-3.5 w-3.5" aria-hidden="true" />
              Side-by-Side Career Decision Workbench
            </div>
            <h2 className="mt-1 text-lg font-semibold text-slate-900">Compare Two Career Goals</h2>
            <p className="mt-1 max-w-2xl text-xs text-slate-600">
              Pick any two career goals below to compare readiness scores, required skills (covered vs. missing), and
              rough timeline projections side by side — then verify up-to-date facts with Google Search.
            </p>
          </div>

          <button
            type="button"
            onClick={handleRunSearchComparison}
            disabled={comparingAi || !comparison}
            className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg bg-teal-700 px-4 py-2 text-xs font-medium text-white hover:bg-teal-800 disabled:opacity-50"
          >
            {comparingAi ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Globe className="h-3.5 w-3.5" />}
            {comparingAi ? 'Searching live data…' : 'Verify via Google Search'}
          </button>
        </div>

        {/* Dual Dropdown Picker + Swap + Add Custom Goal */}
        <div className="mt-5 grid items-end gap-3 md:grid-cols-[1fr_auto_1fr]">
          <div>
            <label htmlFor="compare-goal-a" className="block text-xs font-semibold text-slate-700">
              Goal A (First career goal)
            </label>
            <select
              id="compare-goal-a"
              value={goalAOption?.id || ''}
              onChange={(e) => handleChangeA(e.target.value)}
              className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-900 focus:border-teal-600 focus:outline-none"
            >
              {allOptions.map((opt) => (
                <option key={opt.id} value={opt.id}>
                  {opt.title} ({opt.readiness}% readiness)
                </option>
              ))}
            </select>
          </div>

          <button
            type="button"
            onClick={handleSwapGoals}
            aria-label="Swap Goal A and Goal B"
            title="Swap Goal A and Goal B"
            className="inline-flex h-10 items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-slate-50 px-3 text-xs font-medium text-slate-700 hover:bg-slate-100"
          >
            <ArrowLeftRight className="h-4 w-4 text-teal-700" aria-hidden="true" />
            <span className="md:hidden">Swap goals</span>
          </button>

          <div>
            <label htmlFor="compare-goal-b" className="block text-xs font-semibold text-slate-700">
              Goal B (Second career goal)
            </label>
            <select
              id="compare-goal-b"
              value={goalBOption?.id || ''}
              onChange={(e) => handleChangeB(e.target.value)}
              className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-900 focus:border-teal-600 focus:outline-none"
            >
              {allOptions.map((opt) => (
                <option key={opt.id} value={opt.id} disabled={opt.id === goalAOption?.id}>
                  {opt.title} ({opt.readiness}% readiness)
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Add Custom Career Goal toggle & form */}
        <div className="mt-4 border-t border-slate-100 pt-3.5">
          {!showCustomForm ? (
            <button
              type="button"
              onClick={() => setShowCustomForm(true)}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-teal-700 hover:text-teal-900"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              Compare a custom career goal not listed above
            </button>
          ) : (
            <form onSubmit={handleAddCustomGoal} className="flex flex-wrap items-end gap-2.5">
              <div className="min-w-[220px] flex-1">
                <label htmlFor="custom-compare-goal" className="block text-[11px] font-medium text-slate-600">
                  Custom career goal or exam title
                </label>
                <input
                  id="custom-compare-goal"
                  type="text"
                  value={customInput}
                  onChange={(e) => setCustomInput(e.target.value)}
                  placeholder="e.g., Product Manager, Cloud Engineer, GATE CS, UX Designer"
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-900 focus:border-teal-600 focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="custom-compare-slot" className="block text-[11px] font-medium text-slate-600">
                  Place in
                </label>
                <select
                  id="custom-compare-slot"
                  value={customTargetSlot}
                  onChange={(e) => setCustomTargetSlot(e.target.value as 'A' | 'B')}
                  className="mt-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-teal-600 focus:outline-none"
                >
                  <option value="A">Goal A</option>
                  <option value="B">Goal B</option>
                </select>
              </div>
              <button
                type="submit"
                disabled={!customInput.trim()}
                className="rounded-lg bg-teal-700 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-teal-800 disabled:opacity-50"
              >
                Add &amp; Compare
              </button>
              <button
                type="button"
                onClick={() => setShowCustomForm(false)}
                className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50"
              >
                Cancel
              </button>
            </form>
          )}
        </div>
      </div>

      {/* Live Google Search Grounded Comparison Result */}
      {aiError && (
        <div role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-800">
          {aiError}
        </div>
      )}

      {aiBrief && (
        <div
          data-testid="compare-search-grounded-result"
          className="rounded-xl border border-teal-200 bg-white p-5 sm:p-6"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
            <div>
              <div className="flex items-center gap-1.5 text-xs font-semibold text-teal-800">
                <Globe className="h-3.5 w-3.5" aria-hidden="true" />
                Google Search Grounded Comparison
              </div>
              <div className="text-[11px] text-slate-500">
                Verified {aiBrief.date} via {aiBrief.model} · Confirm final deadlines on official portals
              </div>
            </div>
            <span className="font-mono-num text-xs text-slate-500">
              {aiBrief.sources.length} web source{aiBrief.sources.length === 1 ? '' : 's'}
            </span>
          </div>

          <div className="mt-3 text-sm leading-relaxed text-slate-800">
            <FormattedText text={aiBrief.summary} />
          </div>

          {aiBrief.sources.length > 0 && (
            <div className="mt-4 flex flex-wrap gap-3 border-t border-slate-100 pt-3 text-xs">
              {aiBrief.sources.map((s, idx) => {
                const safe = sanitizeExternalUrl(s.url);
                if (!safe) return null;
                return (
                  <a
                    key={idx}
                    href={safe}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 font-medium text-teal-800 underline decoration-teal-300 underline-offset-2 hover:text-teal-950"
                  >
                    {s.title}
                    <ExternalLink className="h-3 w-3" aria-hidden="true" />
                  </a>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Decision Snapshot KPI Strip */}
      {comparison && (
        <>
          <div className="grid gap-3 md:grid-cols-3">
            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <div className="flex items-center gap-1.5 text-[11px] font-medium text-slate-500">
                <Target className="h-3.5 w-3.5 text-teal-700" aria-hidden="true" />
                Readiness Advantage
              </div>
              <div className="mt-1 text-sm font-semibold text-slate-900">
                {comparison.higherReadiness === 'tie'
                  ? 'Nearly tied readiness'
                  : comparison.higherReadiness === 'A'
                    ? comparison.goalA.item.title
                    : comparison.goalB.item.title}
              </div>
              <div className="font-mono-num mt-0.5 text-xs text-teal-700">
                {comparison.higherReadiness === 'tie'
                  ? `${comparison.goalA.item.readiness}% vs ${comparison.goalB.item.readiness}%`
                  : `+${Math.abs(comparison.readinessDelta)}% higher readiness`}
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <div className="flex items-center gap-1.5 text-[11px] font-medium text-slate-500">
                <CalendarClock className="h-3.5 w-3.5 text-teal-700" aria-hidden="true" />
                Shorter Projected Runway
              </div>
              <div className="mt-1 text-sm font-semibold text-slate-900">
                {comparison.fasterTimeline === 'tie'
                  ? 'Similar timeline range'
                  : comparison.fasterTimeline === 'A'
                    ? comparison.goalA.item.title
                    : comparison.goalB.item.title}
              </div>
              <div className="font-mono-num mt-0.5 text-xs text-slate-600">
                {comparison.goalA.timeline.shortLabel} vs {comparison.goalB.timeline.shortLabel}
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <div className="flex items-center gap-1.5 text-[11px] font-medium text-slate-500">
                <Layers className="h-3.5 w-3.5 text-teal-700" aria-hidden="true" />
                Transferable Skill Overlap
              </div>
              <div className="mt-1 text-sm font-semibold text-slate-900">
                {comparison.sharedSkills.length > 0
                  ? `${comparison.sharedSkills.length} shared skill area${comparison.sharedSkills.length === 1 ? '' : 's'}`
                  : 'Distinct skill tracks'}
              </div>
              <div className="mt-0.5 truncate text-xs text-slate-600">
                {comparison.sharedSkills.length > 0
                  ? comparison.sharedSkills.slice(0, 2).join(' · ')
                  : 'Switching later requires dedicated upskilling'}
              </div>
            </div>
          </div>

          {/* Side-by-Side 2-Column Comparison Cards */}
          <div className="grid gap-5 lg:grid-cols-2">
            {renderSideColumn(
              comparison.goalA,
              'Goal A',
              comparison.timelineBarPercentA,
              comparison.higherReadiness === 'A',
              comparison.fasterTimeline === 'A'
            )}
            {renderSideColumn(
              comparison.goalB,
              'Goal B',
              comparison.timelineBarPercentB,
              comparison.higherReadiness === 'B',
              comparison.fasterTimeline === 'B'
            )}
          </div>
        </>
      )}
    </section>
  );
}
