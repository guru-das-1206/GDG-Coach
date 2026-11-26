import React from 'react';
import type { AppMode, ExploredPath, StudentData } from '../types';
import { buildSkillGapRoadmap } from '../utils/skillGapRoadmap';
import { ArrowRight, CalendarDays, CheckCircle2, Target, Zap } from 'lucide-react';

interface SkillGapRoadmapPanelProps {
  student: StudentData;
  matchedPath?: ExploredPath | null;
  justSelectedGoal?: boolean;
  onNavigate: (mode: AppMode) => void;
}

export function SkillGapRoadmapPanel({
  student,
  matchedPath,
  justSelectedGoal = false,
  onNavigate,
}: SkillGapRoadmapPanelProps) {
  if (!student.role) return null;

  const currentSkillsText =
    student.skills ||
    student.explorer_profile?.skills ||
    student.explorer_profile?.interests ||
    '';

  const gapRoadmap = buildSkillGapRoadmap(
    student.role,
    currentSkillsText,
    matchedPath || null,
    student.roadmap_data
  );

  return (
    <section
      aria-label="Skill-Gap Roadmap"
      className={`rounded-xl border bg-white p-6 ${
        justSelectedGoal ? 'border-teal-600 ring-2 ring-teal-700/15' : 'border-slate-200'
      }`}
    >
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-100 pb-4">
        <div className="max-w-2xl">
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
            <span className="font-semibold text-teal-800">Auto-suggested Skill-Gap Roadmap</span>
            <span>·</span>
            <span>
              {gapRoadmap.source === 'ai_enriched'
                ? 'AI-enriched & prioritized'
                : 'Instant skill-gap analysis · 0 AI quota'}
            </span>
          </div>
          <h2 className="mt-1 text-lg font-semibold tracking-tight text-slate-900">
            Priority Study Topics for {gapRoadmap.goalTitle}
          </h2>
          <p className="mt-1 text-sm text-slate-600">{gapRoadmap.summary}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => onNavigate('plan')}
            className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg bg-teal-700 px-3.5 py-2 text-xs font-medium text-white hover:bg-teal-800"
          >
            <CalendarDays className="h-3.5 w-3.5" aria-hidden="true" />
            Open 4-Week Study Plan
          </button>
          <button
            type="button"
            onClick={() => onNavigate('skillcheck')}
            className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-800 hover:bg-slate-50"
          >
            <Target className="h-3.5 w-3.5 text-teal-700" aria-hidden="true" />
            Verify in Skills Check
          </button>
        </div>
      </div>

      {/* Current skills vs. critical missing skills strip */}
      <div className="mt-4 grid gap-4 md:grid-cols-2">
        <div className="rounded-lg border border-slate-200 bg-slate-50 p-3.5">
          <div className="text-xs font-semibold text-slate-800">Current skills factored in</div>
          <p className="mt-1 text-xs leading-relaxed text-slate-600">
            {gapRoadmap.currentSkillsDetected.length > 0
              ? gapRoadmap.currentSkillsDetected.join(' · ')
              : 'No skills entered yet — showing full core foundation roadmap. Update your skills below to personalize further.'}
          </p>
        </div>

        <div className="rounded-lg border border-rose-200 bg-rose-50/50 p-3.5">
          <div className="text-xs font-semibold text-rose-900">
            Most important missing skills ({gapRoadmap.missingCriticalSkills.length})
          </div>
          <p className="mt-1 text-xs leading-relaxed text-rose-800">
            {gapRoadmap.missingCriticalSkills.length > 0
              ? gapRoadmap.missingCriticalSkills.join(' · ')
              : 'No unaddressed critical gaps detected — focus on timed mock speed and diagnostic verification.'}
          </p>
        </div>
      </div>

      {/* Prioritized Study Queue */}
      <div className="mt-5 overflow-x-auto">
        <table className="w-full border-collapse text-left text-sm">
          <thead>
            <tr className="border-b border-slate-200 text-xs font-medium text-slate-500">
              <th className="py-2 pr-3">Order</th>
              <th className="py-2 pr-4">Topic to Study</th>
              <th className="py-2 pr-4">Gap Status</th>
              <th className="py-2 pr-4">Target</th>
              <th className="py-2">Why it matters</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {gapRoadmap.prioritizedTopics.map((item) => {
              const statusTone =
                item.status === 'Missing'
                  ? item.priority === 'Critical'
                    ? 'text-rose-700 font-semibold'
                    : 'text-amber-700 font-semibold'
                  : item.status === 'Strengthen'
                    ? 'text-amber-700 font-medium'
                    : 'text-emerald-700 font-medium';
              const statusLabel =
                item.status === 'Missing'
                  ? `${item.priority} · Missing`
                  : item.status === 'Strengthen'
                    ? `${item.priority} · Strengthen`
                    : 'Covered · Verify';

              return (
                <tr key={item.topic} className="align-top">
                  <td className="font-mono-num py-3 pr-3 text-xs font-semibold text-slate-500">
                    #{item.rank}
                  </td>
                  <td className="py-3 pr-4">
                    <div className="font-medium text-slate-900">{item.topic}</div>
                    <div className="mt-0.5 text-[11px] text-slate-500">{item.estimatedHours}</div>
                  </td>
                  <td className={`py-3 pr-4 whitespace-nowrap text-xs ${statusTone}`}>
                    {item.status === 'Covered' && (
                      <CheckCircle2 className="mr-1 inline h-3.5 w-3.5 align-text-bottom" aria-hidden="true" />
                    )}
                    {statusLabel}
                  </td>
                  <td className="font-mono-num py-3 pr-4 whitespace-nowrap text-xs text-slate-600">
                    Week {item.weekTarget}
                  </td>
                  <td className="py-3 text-xs leading-relaxed text-slate-600">{item.reason}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4 text-xs text-slate-600">
        <span>
          Synced automatically with your Study Plan, Rapid Quiz, and Skills Check focus areas.
        </span>
        <button
          type="button"
          onClick={() => onNavigate('quiz')}
          className="inline-flex items-center gap-1 font-medium text-teal-700 hover:underline"
        >
          <Zap className="h-3.5 w-3.5" aria-hidden="true" />
          Drill #1 priority topic in Rapid Quiz
          <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      </div>
    </section>
  );
}
