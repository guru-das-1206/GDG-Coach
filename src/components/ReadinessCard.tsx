import React from 'react';
import type { AppMode, StudentData } from '../types';
import { computeEvidenceReadiness, getNextMission, getWeakTopics } from '../utils/readiness';
import { ArrowRight, ShieldCheck, AlertCircle } from 'lucide-react';

interface ReadinessCardProps {
  student: StudentData;
  onNavigate: (mode: AppMode) => void;
  compact?: boolean;
}

export function ReadinessCard({ student, onNavigate, compact = false }: ReadinessCardProps) {
  const report = computeEvidenceReadiness(student);
  const weakTopics = getWeakTopics(student);
  const mission = getNextMission(student);

  if (report.overall === null) {
    return (
      <section className="rounded-xl border border-slate-200 bg-white p-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="max-w-2xl">
            <h3 className="text-base font-semibold text-slate-900">Evidence-Based Readiness Report</h3>
            {report.claimed !== null ? (
              <p className="mt-1.5 text-sm leading-relaxed text-slate-600">
                Based on your own description, your estimated readiness is{' '}
                <span className="font-mono-num font-semibold text-slate-900">{report.claimed}%</span>{' '}
                (unverified). Complete a Skills Check, Rapid Quiz, or Mock Paper so Madam Shama can measure verified readiness.
              </p>
            ) : (
              <p className="mt-1.5 text-sm leading-relaxed text-slate-600">
                No verified evidence yet. Share your skills or pick a path, then run a Skills Check to get an honest baseline.
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={() => onNavigate('skillcheck')}
            className="inline-flex shrink-0 items-center gap-2 whitespace-nowrap rounded-lg bg-teal-700 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-teal-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700"
          >
            Run Skills Check
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </section>
    );
  }

  const weakest = [...report.components].sort((a, b) => a.percent - b.percent)[0];
  const confidenceLabel =
    report.confidence === 'high'
      ? 'High confidence'
      : report.confidence === 'medium'
        ? 'Medium confidence'
        : 'Low confidence';

  return (
    <section className="rounded-xl border border-slate-200 bg-white p-5">
      <div className="flex flex-wrap items-baseline justify-between gap-4 border-b border-slate-100 pb-4">
        <div>
          <div className="flex items-center gap-2 text-xs text-slate-500">
            <span>Evidence-Based Readiness</span>
            <span aria-hidden="true">·</span>
            <span>{confidenceLabel}</span>
            <span aria-hidden="true">·</span>
            <span>{report.components.length} verified signal{report.components.length === 1 ? '' : 's'}</span>
          </div>
          <div className="mt-1 flex items-baseline gap-3">
            <span className="font-mono-num text-3xl font-semibold tracking-tight text-slate-900">
              {report.overall}%
            </span>
            {report.claimed !== null && (
              <span className="text-sm text-slate-600">
                vs. <span className="font-mono-num font-medium text-slate-800">{report.claimed}%</span> claimed estimate
                {report.gapFromClaimed !== null && report.gapFromClaimed < -10 && (
                  <span className="ml-1.5 text-amber-700">(results lower than claim — focus on gaps)</span>
                )}
                {report.gapFromClaimed !== null && report.gapFromClaimed > 10 && (
                  <span className="ml-1.5 text-emerald-700">(performing above self-estimate)</span>
                )}
              </span>
            )}
          </div>
        </div>
        <button
          type="button"
          onClick={() => onNavigate(mission.targetMode)}
          className="inline-flex shrink-0 items-center gap-2 whitespace-nowrap rounded-lg bg-teal-700 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-teal-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700"
        >
          {mission.cta}
          <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      {!compact && (
        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {report.components.map((comp) => (
            <div key={comp.label} className="space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium text-slate-700">{comp.label}</span>
                <span className="font-mono-num font-semibold text-slate-900">{comp.percent}%</span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
                <div
                  className={`h-full rounded-full transition-all ${
                    comp.percent >= 70 ? 'bg-teal-600' : comp.percent >= 45 ? 'bg-amber-500' : 'bg-rose-500'
                  }`}
                  style={{ width: `${Math.max(4, Math.min(100, comp.percent))}%` }}
                />
              </div>
              <p className="text-[11px] text-slate-500">Weight {comp.weight}%</p>
            </div>
          ))}
        </div>
      )}

      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3 text-xs text-slate-600">
        <div className="flex items-center gap-2">
          {weakest && weakest.percent < 65 ? (
            <AlertCircle className="h-4 w-4 shrink-0 text-amber-600" aria-hidden="true" />
          ) : (
            <ShieldCheck className="h-4 w-4 shrink-0 text-teal-700" aria-hidden="true" />
          )}
          <span>
            <strong className="font-medium text-slate-800">Biggest gap:</strong> {weakest ? weakest.label : 'None flagged'}
            {weakTopics.length > 0 ? ` · Weak topics: ${weakTopics.slice(0, 3).join(', ')}` : ''}
          </span>
        </div>
        <span className="text-slate-500">Guide to preparation only — not a job or exam guarantee.</span>
      </div>
    </section>
  );
}
