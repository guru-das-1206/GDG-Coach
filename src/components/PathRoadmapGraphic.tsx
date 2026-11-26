import React, { useEffect, useState } from 'react';
import type { AppMode, ExploredPath, StudentData } from '../types';
import { buildVisualRoadmapPhases } from '../utils/pathRoadmap';
import { sanitizeExternalUrl } from '../utils/readiness';
import { FormattedText } from './VoiceControls';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ExternalLink,
  GitCompareArrows,
  Loader2,
  MessageSquareHeart,
  SearchCheck,
  ShieldCheck,
  Target,
} from 'lucide-react';

interface PathRoadmapGraphicProps {
  path: ExploredPath;
  student: StudentData;
  isPinnedForCompare: boolean;
  verifying: boolean;
  switchingGoal: boolean;
  onToggleCompare: (id: string) => void;
  onVerifyPath: (path: ExploredPath) => void;
  onSelectGoal: (title: string) => void;
  onAskCounsellor: (path: ExploredPath) => void;
  onNavigate: (mode: AppMode) => void;
}

export function PathRoadmapGraphic({
  path,
  student,
  isPinnedForCompare,
  verifying,
  switchingGoal,
  onToggleCompare,
  onVerifyPath,
  onSelectGoal,
  onAskCounsellor,
  onNavigate,
}: PathRoadmapGraphicProps) {
  const phases = buildVisualRoadmapPhases(path, student);
  const defaultPhaseIdx = Math.max(
    0,
    phases.findIndex((p) => p.status === 'current')
  );
  const [activePhaseIdx, setActivePhaseIdx] = useState<number>(defaultPhaseIdx);

  useEffect(() => {
    const nextIdx = phases.findIndex((p) => p.status === 'current');
    setActivePhaseIdx(nextIdx >= 0 ? nextIdx : 0);
  }, [path.id]);

  const activePhase = phases[activePhaseIdx] || phases[0];
  const isCurrentGoal = student.role.trim().toLowerCase() === path.title.trim().toLowerCase();

  // SVG horizontal journey coordinates
  const W = 760;
  const H = 148;
  const nodeXs = [95, 285, 475, 665];
  const trackY = 66;
  const progressEndX = nodeXs[0] + ((nodeXs[3] - nodeXs[0]) * Math.max(5, Math.min(100, path.readiness))) / 100;

  return (
    <section
      aria-label={`Visual roadmap for ${path.title}`}
      data-testid="visual-roadmap-graphic"
      className="overflow-hidden rounded-xl border border-teal-200 bg-white p-5 sm:p-6"
    >
      {/* Header row */}
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-100 pb-4">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
            <span className="font-medium capitalize text-teal-800">{path.category}</span>
            <span>·</span>
            <span>Interactive Visual Roadmap</span>
            {isCurrentGoal && (
              <>
                <span>·</span>
                <span className="font-semibold text-emerald-700">Active Goal</span>
              </>
            )}
          </div>
          <h2 className="mt-1 text-xl font-semibold tracking-tight text-slate-900">{path.title}</h2>
          <p className="mt-1 max-w-2xl text-sm text-slate-600">{path.why_fit}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => onToggleCompare(path.id)}
            className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border px-3 py-2 text-xs font-medium transition-colors ${
              isPinnedForCompare
                ? 'border-teal-700 bg-teal-50 text-teal-800'
                : 'border-slate-300 bg-white text-slate-800 hover:bg-slate-50'
            }`}
          >
            <GitCompareArrows className="h-3.5 w-3.5" aria-hidden="true" />
            {isPinnedForCompare ? 'Pinned to compare' : 'Compare this path'}
          </button>

          <button
            type="button"
            onClick={() => onVerifyPath(path)}
            disabled={verifying}
            className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-800 hover:bg-slate-50 disabled:opacity-60"
          >
            {verifying ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <SearchCheck className="h-3.5 w-3.5 text-teal-700" />}
            {path.checked ? 'Re-verify via Google Search' : 'Verify via Google Search'}
          </button>

          <button
            type="button"
            onClick={() => onSelectGoal(path.title)}
            disabled={switchingGoal}
            className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg bg-teal-700 px-3.5 py-2 text-xs font-medium text-white hover:bg-teal-800 disabled:opacity-60"
          >
            {switchingGoal ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Target className="h-3.5 w-3.5" />}
            {isCurrentGoal ? 'Rebuild roadmap' : 'Make this my goal'}
          </button>
        </div>
      </div>

      {/* Visual SVG Milestone Journey Graphic */}
      <div className="mt-5 min-w-0 overflow-hidden rounded-xl border border-slate-200 bg-slate-50/70 p-4">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="font-medium text-slate-700">
            4-Phase Progression Graphic — click any milestone node to inspect steps
          </span>
          <span className="font-mono-num text-slate-600">
            Current fit: <strong className="text-teal-800">{path.readiness}%</strong> → Target milestone:{' '}
            <strong className="text-slate-900">90%</strong>
          </span>
        </div>

        <div className="overflow-x-auto">
          <svg
            viewBox={`0 0 ${W} ${H}`}
            className="h-auto min-w-[620px] w-full"
            role="img"
            aria-label={`4-phase visual roadmap graphic for ${path.title} at ${path.readiness}% readiness`}
          >
            {/* Base track */}
            <line
              x1={nodeXs[0]}
              y1={trackY}
              x2={nodeXs[3]}
              y2={trackY}
              stroke="#CBD5E1"
              strokeWidth="6"
              strokeLinecap="round"
            />
            {/* Current readiness progress overlay */}
            <line
              x1={nodeXs[0]}
              y1={trackY}
              x2={progressEndX}
              y2={trackY}
              stroke="#0D9488"
              strokeWidth="6"
              strokeLinecap="round"
            />

            {/* "You are here" marker */}
            <g transform={`translate(${progressEndX}, ${trackY - 30})`}>
              <rect x="-42" y="-12" width="84" height="20" rx="4" fill="#0F172A" />
              <text
                x="0"
                y="1.5"
                textAnchor="middle"
                fill="#FFFFFF"
                fontSize="10"
                fontWeight="600"
                fontFamily="IBM Plex Mono, monospace"
              >
                Now {path.readiness}%
              </text>
              <polygon points="-4,8 4,8 0,14" fill="#0F172A" />
            </g>

            {/* Phase nodes */}
            {phases.map((phase, idx) => {
              const cx = nodeXs[idx];
              const selected = idx === activePhaseIdx;
              const isDone = phase.status === 'completed';
              const isCurrent = phase.status === 'current';

              const fill = isDone ? '#0F766E' : selected ? '#0D9488' : '#FFFFFF';
              const stroke = isDone || isCurrent || selected ? '#0F766E' : '#94A3B8';
              const textFill = isDone || selected ? '#FFFFFF' : '#334155';

              return (
                <g
                  key={phase.id}
                  onClick={() => setActivePhaseIdx(idx)}
                  className="cursor-pointer"
                  role="button"
                  tabIndex={0}
                  aria-label={`Phase ${phase.phaseNumber}: ${phase.title}`}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      setActivePhaseIdx(idx);
                    }
                  }}
                >
                  {selected && (
                    <circle
                      cx={cx}
                      cy={trackY}
                      r="25"
                      fill="none"
                      stroke="#0D9488"
                      strokeWidth="2"
                      strokeDasharray="4 3"
                    />
                  )}
                  <circle cx={cx} cy={trackY} r="19" fill={fill} stroke={stroke} strokeWidth="2.5" />
                  <text
                    x={cx}
                    y={trackY + 4}
                    textAnchor="middle"
                    fill={textFill}
                    fontSize="12"
                    fontWeight="700"
                    fontFamily="IBM Plex Mono, monospace"
                  >
                    {isDone ? '✓' : `0${phase.phaseNumber}`}
                  </text>
                  <text
                    x={cx}
                    y={trackY + 38}
                    textAnchor="middle"
                    fill={selected ? '#0F172A' : '#334155'}
                    fontSize="12"
                    fontWeight={selected ? '700' : '600'}
                  >
                    {phase.title}
                  </text>
                  <text
                    x={cx}
                    y={trackY + 54}
                    textAnchor="middle"
                    fill="#64748B"
                    fontSize="10.5"
                    fontFamily="IBM Plex Mono, monospace"
                  >
                    {phase.timeframe.length > 20 ? phase.timeframe.slice(0, 19) + '…' : phase.timeframe} · {phase.targetReadiness}%
                  </text>
                </g>
              );
            })}
          </svg>
        </div>

        {/* Accessible phase selector bar */}
        <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
          {phases.map((phase, idx) => {
            const selected = idx === activePhaseIdx;
            return (
              <button
                key={phase.id}
                type="button"
                onClick={() => setActivePhaseIdx(idx)}
                className={`rounded-lg border px-3 py-2 text-left transition-colors ${
                  selected
                    ? 'border-teal-700 bg-white text-slate-900 shadow-xs'
                    : 'border-slate-200 bg-white/60 text-slate-600 hover:bg-white'
                }`}
              >
                <div className="flex items-center justify-between text-[11px]">
                  <span className="font-mono-num font-semibold text-teal-800">Phase {phase.phaseNumber}</span>
                  <span className="capitalize text-slate-400">{phase.status}</span>
                </div>
                <div className="mt-0.5 truncate text-xs font-semibold text-slate-900">{phase.title}</div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Selected Phase Action Detail + Path Guardrails */}
      <div className="mt-5 grid gap-5 lg:grid-cols-12">
        <div className="rounded-lg border border-slate-200 bg-white p-4 lg:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="text-[11px] font-medium text-teal-700">
                Phase {activePhase.phaseNumber} · {activePhase.timeframe} · Target {activePhase.targetReadiness}% readiness
              </div>
              <h3 className="mt-0.5 text-base font-semibold text-slate-900">{activePhase.title}</h3>
            </div>
            <button
              type="button"
              onClick={() => onNavigate(activePhase.ctaMode)}
              className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-teal-700 px-3 py-1.5 text-xs font-medium text-teal-800 hover:bg-teal-50"
            >
              {activePhase.ctaLabel}
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
          <p className="mt-2 text-xs leading-relaxed text-slate-600">{activePhase.summary}</p>

          <ul className="mt-3 space-y-2">
            {activePhase.actions.map((step, i) => (
              <li key={i} className="flex items-start gap-2 text-xs leading-relaxed text-slate-700">
                <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-teal-700" aria-hidden="true" />
                <span>{step}</span>
              </li>
            ))}
          </ul>
        </div>

        {/* Right: Cost, Timeline, Risk & Backup Safety Net */}
        <div className="space-y-3 rounded-lg border border-slate-200 bg-slate-50/70 p-4 text-xs lg:col-span-5">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <div className="text-[11px] font-medium text-slate-500">Estimated cost</div>
              <div className="mt-0.5 font-medium text-slate-900">{path.cost}</div>
            </div>
            <div>
              <div className="text-[11px] font-medium text-slate-500">Rough timeline</div>
              <div className="mt-0.5 font-medium text-slate-900">{path.timeline}</div>
            </div>
          </div>

          <div className="border-t border-slate-200 pt-2.5">
            <div className="flex items-center gap-1.5 font-medium text-amber-800">
              <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              Key risk to plan around
            </div>
            <p className="mt-1 text-slate-700">{path.risks}</p>
          </div>

          <div className="border-t border-slate-200 pt-2.5">
            <div className="flex items-center gap-1.5 font-medium text-teal-800">
              <ShieldCheck className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              Parallel backup safety net
            </div>
            <p className="mt-1 text-slate-700">{path.backup}</p>
          </div>

          <div className="flex items-center justify-between border-t border-slate-200 pt-2.5">
            <span className="text-[11px] text-slate-500">Want a human sanity check?</span>
            <button
              type="button"
              onClick={() => onAskCounsellor(path)}
              className="inline-flex items-center gap-1 text-xs font-medium text-teal-700 hover:text-teal-800"
            >
              <MessageSquareHeart className="h-3.5 w-3.5" aria-hidden="true" />
              Ask counsellor
            </button>
          </div>
        </div>
      </div>

      {/* Live Google Search Fact-Check Result if verified */}
      {path.checked && (
        <div className="mt-4 rounded-lg border border-emerald-200 bg-emerald-50/50 p-4 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2 font-semibold text-emerald-900">
            <span>Google Search Fact-Check (Verified {path.checked.date})</span>
            <span className="font-mono-num text-[11px] font-normal text-emerald-700">
              {path.checked.sources.length} official source{path.checked.sources.length === 1 ? '' : 's'}
            </span>
          </div>
          <div className="mt-2 text-slate-800">
            <FormattedText text={path.checked.text} />
          </div>
          {path.checked.sources.length > 0 && (
            <div className="mt-2.5 flex flex-wrap gap-3 border-t border-emerald-200/70 pt-2">
              {path.checked.sources.map((src, i) => {
                const safe = sanitizeExternalUrl(src.url);
                if (!safe) return null;
                return (
                  <a
                    key={i}
                    href={safe}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 font-medium text-teal-800 underline decoration-teal-300 underline-offset-2 hover:text-teal-950"
                  >
                    {src.title}
                    <ExternalLink className="h-3 w-3" aria-hidden="true" />
                  </a>
                );
              })}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
