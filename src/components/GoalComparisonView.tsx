import React, { useState } from 'react';
import type { GoalComparisonBrief, StudentData } from '../types';
import { api, ApiError } from '../services/api';
import { buildComparableGoals, type ComparableGoalItem } from '../utils/pathRoadmap';
import { sanitizeExternalUrl } from '../utils/readiness';
import { FormattedText } from './VoiceControls';
import {
  CheckCircle2,
  ExternalLink,
  GitCompareArrows,
  Globe,
  Loader2,
  Target,
} from 'lucide-react';

interface GoalComparisonViewProps {
  student: StudentData;
  comparedIds: string[];
  onToggleCompare: (id: string) => void;
  onSelectGoal: (title: string) => Promise<void>;
  onSelectPathRoadmap: (id: string) => void;
}

export function GoalComparisonView({
  student,
  comparedIds,
  onToggleCompare,
  onSelectGoal,
  onSelectPathRoadmap,
}: GoalComparisonViewProps) {
  const [aiBrief, setAiBrief] = useState<GoalComparisonBrief | null>(null);
  const [comparingAi, setComparingAi] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [switchingTitle, setSwitchingTitle] = useState<string | null>(null);

  const allPaths = student.explorer?.paths || [];
  const allOptions = buildComparableGoals(
    student,
    ['active-goal', ...allPaths.map((p) => p.id), ...(student.past_goals || []).map((_, idx) => `past-goal-${idx}`)],
    20
  );
  const comparedItems: ComparableGoalItem[] = buildComparableGoals(student, comparedIds, 4);

  const handleRunSearchComparison = async () => {
    if (comparedItems.length < 2) return;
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
        goals: comparedItems.map((c) => ({
          title: c.title,
          category: c.category,
          readiness: c.readiness,
        })),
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

  // Visual bar chart height calculation
  const maxReadiness = 100;

  return (
    <section aria-label="Goal and Path Comparison" className="space-y-6">
      {/* Selector header */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="flex items-center gap-1.5 text-xs font-medium text-teal-800">
              <GitCompareArrows className="h-3.5 w-3.5" aria-hidden="true" />
              Side-by-Side Decision Workbench
            </div>
            <h2 className="mt-1 text-lg font-semibold text-slate-900">Compare Goals &amp; Career Paths</h2>
            <p className="mt-1 max-w-2xl text-xs text-slate-600">
              Select 2 to 4 goals (explored routes, your active goal, or archived past goals) to compare readiness,
              cost, timeline, risks, and verified facts via Google Search.
            </p>
          </div>

          <button
            type="button"
            onClick={handleRunSearchComparison}
            disabled={comparingAi || comparedItems.length < 2}
            className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg bg-teal-700 px-4 py-2 text-xs font-medium text-white hover:bg-teal-800 disabled:opacity-50"
          >
            {comparingAi ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Globe className="h-3.5 w-3.5" />}
            Compare live facts via Google Search
          </button>
        </div>

        {/* Selectable goal chips (hairline buttons, zero pill clutter) */}
        <div className="mt-4">
          <div className="mb-2 text-[11px] font-medium text-slate-500">
            Choose up to 4 goals to compare ({comparedItems.length}/4 active):
          </div>
          <div className="flex flex-wrap gap-2">
            {allOptions.map((opt) => {
              const selected = comparedItems.some((c) => c.id === opt.id);
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onToggleCompare(opt.id)}
                  aria-pressed={selected}
                  className={`inline-flex items-center gap-2 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
                    selected
                      ? 'border-teal-700 bg-teal-50 text-teal-900'
                      : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50'
                  }`}
                >
                  <span>{opt.title}</span>
                  <span className="font-mono-num text-[11px] text-slate-500">{opt.readiness}%</span>
                  {opt.kind === 'past_goal' && (
                    <span className="text-[10px] text-amber-700">Past</span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Live Google Search Grounded Comparison Result */}
      {aiError && (
        <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-800">{aiError}</div>
      )}

      {aiBrief && (
        <div className="rounded-xl border border-teal-200 bg-white p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
            <div>
              <div className="text-xs font-semibold text-teal-800">
                Google Search Grounded Goal Comparison
              </div>
              <div className="text-[11px] text-slate-500">
                Checked {aiBrief.date} via {aiBrief.model} · Verify final dates on official portals
              </div>
            </div>
            <span className="font-mono-num text-xs text-slate-500">
              {aiBrief.sources.length} source{aiBrief.sources.length === 1 ? '' : 's'}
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

      {/* Visual SVG Readiness Comparison Chart */}
      {comparedItems.length >= 2 && (
        <div className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">Readiness &amp; Gap Visual Comparison</h3>
              <p className="text-xs text-slate-500">
                Higher readiness means shorter runway; keep a lower-risk backup alongside ambitious goals.
              </p>
            </div>
            <span className="font-mono-num text-xs text-slate-500">Scale: 0–100%</span>
          </div>

          <div className="mt-4 space-y-3">
            {comparedItems.map((item) => (
              <div key={item.id} className="space-y-1">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-2 font-medium text-slate-900">
                    <span>{item.title}</span>
                    {item.isActiveGoal && (
                      <span className="text-[11px] font-semibold text-emerald-700">Active goal</span>
                    )}
                  </div>
                  <div className="font-mono-num flex items-center gap-3 text-slate-600">
                    <span>{item.gaps.length} gap{item.gaps.length === 1 ? '' : 's'}</span>
                    <span>Cost: {item.costTier}</span>
                    <strong className="text-slate-900">{item.readiness}%</strong>
                  </div>
                </div>
                <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
                  <div
                    className={`h-full rounded-full ${
                      item.readiness >= 70
                        ? 'bg-emerald-600'
                        : item.readiness >= 45
                          ? 'bg-teal-700'
                          : 'bg-amber-600'
                    }`}
                    style={{ width: `${Math.max(4, Math.min(maxReadiness, item.readiness))}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Side-by-Side Comparison Matrix Table */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[680px] border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50">
                <th className="w-36 px-4 py-3 font-semibold text-slate-600">Criterion</th>
                {comparedItems.map((item) => (
                  <th key={item.id} className="min-w-[200px] border-l border-slate-200 px-4 py-3 align-top">
                    <div className="text-[11px] font-medium capitalize text-teal-800">{item.category}</div>
                    <div className="mt-0.5 text-sm font-semibold text-slate-900">{item.title}</div>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {item.kind === 'explored_path' && (
                        <button
                          type="button"
                          onClick={() => onSelectPathRoadmap(item.id)}
                          className="rounded border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50"
                        >
                          Visual roadmap
                        </button>
                      )}
                      {!item.isActiveGoal && (
                        <button
                          type="button"
                          onClick={() => handleSetGoal(item.title)}
                          disabled={switchingTitle === item.title}
                          className="inline-flex items-center gap-1 rounded bg-teal-700 px-2.5 py-1 text-[11px] font-medium text-white hover:bg-teal-800 disabled:opacity-60"
                        >
                          {switchingTitle === item.title ? (
                            <Loader2 className="h-3 w-3 animate-spin" />
                          ) : (
                            <Target className="h-3 w-3" />
                          )}
                          Make goal
                        </button>
                      )}
                    </div>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              <tr>
                <td className="bg-slate-50/50 px-4 py-3 font-medium text-slate-600">Readiness</td>
                {comparedItems.map((item) => (
                  <td key={item.id} className="border-l border-slate-200 px-4 py-3 align-top">
                    <div className="font-mono-num text-sm font-semibold text-slate-900">{item.readiness}%</div>
                    <p className="mt-1 text-slate-600">{item.readinessNote}</p>
                  </td>
                ))}
              </tr>
              <tr>
                <td className="bg-slate-50/50 px-4 py-3 font-medium text-slate-600">Eligibility</td>
                {comparedItems.map((item) => (
                  <td key={item.id} className="border-l border-slate-200 px-4 py-3 align-top text-slate-700">
                    {item.eligibility}
                  </td>
                ))}
              </tr>
              <tr>
                <td className="bg-slate-50/50 px-4 py-3 font-medium text-slate-600">Cost &amp; Timeline</td>
                {comparedItems.map((item) => (
                  <td key={item.id} className="border-l border-slate-200 px-4 py-3 align-top text-slate-700">
                    <div>
                      <strong className="font-medium text-slate-900">Cost:</strong> {item.cost}
                    </div>
                    <div className="mt-1">
                      <strong className="font-medium text-slate-900">Timeline:</strong> {item.timeline}
                    </div>
                  </td>
                ))}
              </tr>
              <tr>
                <td className="bg-slate-50/50 px-4 py-3 font-medium text-slate-600">Priority Gaps</td>
                {comparedItems.map((item) => (
                  <td key={item.id} className="border-l border-slate-200 px-4 py-3 align-top text-slate-700">
                    {item.gaps.length > 0 ? (
                      <ul className="space-y-1">
                        {item.gaps.map((g, idx) => (
                          <li key={idx}>· {g}</li>
                        ))}
                      </ul>
                    ) : (
                      <span className="text-slate-400">Run Skills Check to map gaps</span>
                    )}
                  </td>
                ))}
              </tr>
              <tr>
                <td className="bg-slate-50/50 px-4 py-3 font-medium text-slate-600">Risks &amp; Backup</td>
                {comparedItems.map((item) => (
                  <td key={item.id} className="border-l border-slate-200 px-4 py-3 align-top text-slate-700">
                    <div>
                      <strong className="font-medium text-amber-800">Risk:</strong> {item.risks}
                    </div>
                    <div className="mt-1">
                      <strong className="font-medium text-teal-800">Backup:</strong> {item.backup}
                    </div>
                  </td>
                ))}
              </tr>
              <tr>
                <td className="bg-slate-50/50 px-4 py-3 font-medium text-slate-600">First Step (This Month)</td>
                {comparedItems.map((item) => (
                  <td key={item.id} className="border-l border-slate-200 px-4 py-3 align-top text-slate-700">
                    {item.firstStep}
                  </td>
                ))}
              </tr>
              <tr>
                <td className="bg-slate-50/50 px-4 py-3 font-medium text-slate-600">Verification</td>
                {comparedItems.map((item) => (
                  <td key={item.id} className="border-l border-slate-200 px-4 py-3 align-top text-slate-700">
                    {item.factCheckedDate ? (
                      <span className="inline-flex items-center gap-1 font-medium text-emerald-700">
                        <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                        Verified {item.factCheckedDate} ({item.sourceCount} source{item.sourceCount === 1 ? '' : 's'})
                      </span>
                    ) : (
                      <span className="text-slate-500">Verify at: {item.verifyWhere}</span>
                    )}
                  </td>
                ))}
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
}
