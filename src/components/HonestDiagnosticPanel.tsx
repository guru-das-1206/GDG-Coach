import React, { useMemo, useState } from 'react';
import type { AppMode, ExploredPath, StudentData } from '../types';
import { OPEN_PATHS_CATALOG } from '../data/openPathsCatalog';
import {
  buildFullHonestAnalysis,
  READINESS_DIVISIONS,
  type ReadinessDivision,
} from '../utils/readinessDivision';
import { FormattedText } from './VoiceControls';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Compass,
  ShieldCheck,
  Target,
} from 'lucide-react';

interface HonestDiagnosticPanelProps {
  student: StudentData;
  onChangeDivision: (division: ReadinessDivision | null) => void;
  onNavigate: (mode: AppMode) => void;
  onSelectEasierPath?: (path: ExploredPath) => void;
  defaultExpanded?: boolean;
  compact?: boolean;
}

export function HonestDiagnosticPanel({
  student,
  onChangeDivision,
  onNavigate,
  onSelectEasierPath,
  defaultExpanded = false,
  compact = false,
}: HonestDiagnosticPanelProps) {
  const [expanded, setExpanded] = useState(defaultExpanded);

  const analysis = useMemo(
    () => buildFullHonestAnalysis(student, OPEN_PATHS_CATALOG),
    [student]
  );

  const activeDiv = analysis.division;

  return (
    <section
      aria-label="Readiness division and honest diagnostic analysis"
      className="rounded-xl border border-slate-200 bg-white"
    >
      {/* Top Bar: 3-Division Switcher + Expand Toggle */}
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-5">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
          <span className="text-xs font-semibold text-slate-800">Level</span>
          <div
            role="group"
            aria-label="Student readiness division"
            className="inline-flex flex-wrap rounded-lg border border-slate-200 bg-slate-100 p-0.5"
          >
            {READINESS_DIVISIONS.map((div) => {
              const selected = activeDiv.id === div.id;
              return (
                <button
                  key={div.id}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => onChangeDivision(div.id)}
                  className={`whitespace-nowrap rounded-md px-3 py-1 text-xs font-medium transition-colors ${
                    selected
                      ? div.id === 'exam_ready'
                        ? 'bg-emerald-700 text-white shadow-xs'
                        : div.id === 'intermediate'
                          ? 'bg-teal-700 text-white shadow-xs'
                          : 'bg-slate-900 text-white shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {div.shortLabel}
                </button>
              );
            })}
          </div>
          {activeDiv.source === 'manual' && (
            <button
              type="button"
              onClick={() => onChangeDivision(null)}
              className="text-[11px] font-medium text-teal-700 hover:underline"
            >
              Reset to auto ({READINESS_DIVISIONS.find((d) => d.id === activeDiv.autoDetectedId)?.shortLabel})
            </button>
          )}
          {!compact && (
            <span className="text-xs text-slate-500">
              {activeDiv.meta.tagline}
            </span>
          )}
        </div>

        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          aria-expanded={expanded}
          className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-800 transition-colors hover:bg-slate-100"
        >
          {expanded ? 'Hide honest analysis' : 'Honest strengths, gaps & easier path'}
          {expanded ? (
            <ChevronUp className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
          ) : (
            <ChevronDown className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
          )}
        </button>
      </div>

      {/* Expanded Full Honest Mentor Analysis */}
      {expanded && (
        <div className="space-y-5 border-t border-slate-100 p-4 sm:p-5">
          {/* Strong, Supportive, Honest Mentor Note */}
          <div className="rounded-lg border border-teal-200/80 bg-teal-50/50 p-4">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="text-sm font-semibold text-slate-900">
                Madam Shama’s honest assessment — {activeDiv.meta.label}
              </h2>
              {analysis.signalsUsed.length > 0 && (
                <span className="text-[11px] text-slate-600">
                  Analyzed: {analysis.signalsUsed.join(' · ')}
                </span>
              )}
            </div>
            <p className="mt-1.5 text-xs text-slate-600">{activeDiv.reason}</p>
            <div className="mt-2.5 border-t border-teal-200/60 pt-2.5 text-sm leading-relaxed text-slate-800">
              <FormattedText text={analysis.honestMentorNote} className="text-sm" />
            </div>
            <p className="mt-2 text-xs font-medium text-teal-900">
              Daily focus: {activeDiv.meta.dailyStrategy}
            </p>
          </div>

          {/* 3-Column Breakdown: Strengths / Weaknesses & Solutions / Ready-to-Go */}
          <div className="grid gap-4 lg:grid-cols-3">
            {/* Strengths */}
            <div className="rounded-lg border border-slate-200 bg-slate-50/40 p-4">
              <div className="flex items-center gap-2 text-xs font-semibold text-slate-900">
                <ShieldCheck className="h-4 w-4 text-teal-700" aria-hidden="true" />
                Strengths ({analysis.strengths.length})
              </div>
              {analysis.strengths.length === 0 ? (
                <p className="mt-2 text-xs leading-relaxed text-slate-500">
                  No verified strengths logged yet. Complete a quick Skills Check or Rapid Quiz to prove your strongest topics.
                </p>
              ) : (
                <ul className="mt-2.5 space-y-2">
                  {analysis.strengths.map((item) => (
                    <li key={item.topic} className="text-xs">
                      <div className="flex items-baseline justify-between gap-2">
                        <span className="font-medium text-slate-900">{item.topic}</span>
                        {item.score !== undefined && (
                          <span className="font-mono-num shrink-0 font-semibold text-teal-800">{item.score}%</span>
                        )}
                      </div>
                      <p className="text-[11px] text-slate-500">{item.evidence}</p>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            {/* Weaknesses + Solutions */}
            <div className="rounded-lg border border-amber-200 bg-amber-50/30 p-4">
              <div className="flex items-center gap-2 text-xs font-semibold text-slate-900">
                <AlertTriangle className="h-4 w-4 text-amber-700" aria-hidden="true" />
                Weaknesses &amp; solutions ({analysis.weaknesses.length})
              </div>
              {analysis.weaknesses.length === 0 ? (
                <p className="mt-2 text-xs leading-relaxed text-slate-600">
                  No low-scoring topics recorded yet. Take a Timed Mock Paper or tell Madam Shama where you feel stuck in chat.
                </p>
              ) : (
                <ul className="mt-2.5 space-y-3">
                  {analysis.weaknesses.slice(0, 4).map((item) => (
                    <li key={item.topic} className="space-y-1 border-b border-amber-100 pb-2.5 last:border-b-0 last:pb-0">
                      <div className="flex items-baseline justify-between gap-2 text-xs">
                        <span className="font-medium text-slate-900">{item.topic}</span>
                        {item.score !== undefined && (
                          <span className="font-mono-num shrink-0 font-semibold text-amber-800">{item.score}%</span>
                        )}
                      </div>
                      <p className="text-[11px] leading-relaxed text-slate-700">{item.solution}</p>
                      <button
                        type="button"
                        onClick={() => onNavigate(item.targetMode)}
                        className="inline-flex items-center gap-1 text-[11px] font-medium text-teal-800 hover:underline"
                      >
                        {item.actionLabel}
                        <ArrowRight className="h-3 w-3" aria-hidden="true" />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            {/* Ready-to-Go Topics */}
            <div className="rounded-lg border border-emerald-200 bg-emerald-50/30 p-4">
              <div className="flex items-center gap-2 text-xs font-semibold text-slate-900">
                <CheckCircle2 className="h-4 w-4 text-emerald-700" aria-hidden="true" />
                Ready-to-go topics ({analysis.readyToGo.length})
              </div>
              {analysis.readyToGo.length === 0 ? (
                <p className="mt-2 text-xs leading-relaxed text-slate-600">
                  Topics earn “Ready-to-go” status once verified at 75% or higher in quizzes, mocks, or Skills Check.
                </p>
              ) : (
                <ul className="mt-2.5 space-y-2">
                  {analysis.readyToGo.map((item) => (
                    <li key={item.topic} className="text-xs">
                      <div className="flex items-baseline justify-between gap-2">
                        <span className="font-medium text-slate-900">{item.topic}</span>
                        {item.score !== undefined && (
                          <span className="font-mono-num shrink-0 font-semibold text-emerald-800">{item.score}%</span>
                        )}
                      </div>
                      <p className="text-[11px] text-slate-600">{item.evidence}</p>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>

          {/* Easier / Best-Fit Path Analysis */}
          {analysis.easierPath && (
            <div className="flex flex-wrap items-start justify-between gap-4 rounded-lg border border-slate-200 bg-slate-50/60 p-4">
              <div className="min-w-0 max-w-3xl space-y-1">
                <div className="flex items-center gap-2 text-xs font-semibold text-slate-900">
                  <Compass className="h-4 w-4 text-teal-700" aria-hidden="true" />
                  {analysis.easierPath.isCurrentTargetHarder
                    ? 'Honest path check: an easier parallel route fits you better right now'
                    : 'Best-fit path match across all open options'}
                </div>
                <p className="text-sm font-semibold text-teal-900">
                  {analysis.easierPath.path.title}
                  <span className="ml-2 font-mono-num text-xs font-normal text-slate-600">
                    ({analysis.easierPath.fitScore}% current fit · {analysis.easierPath.path.category})
                  </span>
                </p>
                <p className="text-xs leading-relaxed text-slate-600">{analysis.easierPath.reason}</p>
              </div>

              <div className="flex flex-wrap gap-2">
                {onSelectEasierPath && (
                  <button
                    type="button"
                    onClick={() => onSelectEasierPath(analysis.easierPath!.path)}
                    className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg bg-teal-700 px-3.5 py-2 text-xs font-medium text-white hover:bg-teal-800"
                  >
                    <Target className="h-3.5 w-3.5" aria-hidden="true" />
                    Inspect this path
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => onNavigate('explorer')}
                  className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-800 hover:bg-slate-50"
                >
                  Browse all {OPEN_PATHS_CATALOG.length}+ paths
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
