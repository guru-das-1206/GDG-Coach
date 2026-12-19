import React, { useState } from 'react';
import type { AppMode, ExploredPath, StudentData } from '../types';
import { buildReadinessTrendSeries } from '../utils/pathRoadmap';
import { ArrowRight, ArrowUpRight, GitCompareArrows, TrendingUp } from 'lucide-react';

interface PathExplorerSummaryProps {
  student: StudentData;
  paths: ExploredPath[];
  selectedPathId: string | null;
  comparedIds: string[];
  onSelectPath: (id: string) => void;
  onOpenCompare: () => void;
  onNavigate: (mode: AppMode) => void;
}

export function PathExplorerSummary({
  student,
  paths,
  selectedPathId,
  comparedIds,
  onSelectPath,
  onOpenCompare,
  onNavigate,
}: PathExplorerSummaryProps) {
  const trend = buildReadinessTrendSeries(student);
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const sortedPaths = [...paths].sort((a, b) => b.readiness - a.readiness);
  const verifiedCount = paths.filter((p) => Boolean(p.checked?.date)).length;

  // Chart geometry
  const W = 440;
  const H = 152;
  const padL = 34;
  const padR = 18;
  const padT = 18;
  const padB = 28;
  const innerW = W - padL - padR;
  const innerH = H - padT - padB;

  const pts = trend.points.map((p, idx) => {
    const x =
      trend.points.length === 1
        ? padL + innerW / 2
        : padL + (idx / (trend.points.length - 1)) * innerW;
    const y = padT + innerH - (Math.max(0, Math.min(100, p.score)) / 100) * innerH;
    return { ...p, x, y };
  });

  const linePath = pts.map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ');
  const areaPath =
    pts.length > 1
      ? `${linePath} L ${pts[pts.length - 1].x.toFixed(1)} ${(padT + innerH).toFixed(1)} L ${pts[0].x.toFixed(1)} ${(padT + innerH).toFixed(1)} Z`
      : '';

  const claimedY =
    trend.claimedEstimate !== null
      ? padT + innerH - (Math.max(0, Math.min(100, trend.claimedEstimate)) / 100) * innerH
      : null;

  const activePoint = hoveredIdx !== null ? pts[hoveredIdx] : pts[pts.length - 1];

  return (
    <section
      aria-label="Path Explorer Readiness Summary"
      className="overflow-hidden rounded-xl border border-slate-200 bg-white p-5 sm:p-6"
    >
      {/* Top KPI strip */}
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-100 pb-4">
        <div>
          <div className="text-xs font-medium text-slate-500">
            Explorer Summary · Readiness Trends &amp; Route Fit
          </div>
          <div className="mt-1 flex flex-wrap items-baseline gap-x-4 gap-y-1">
            <span className="font-mono-num text-2xl font-semibold tracking-tight text-slate-900">
              {trend.verifiedOverall !== null ? `${trend.verifiedOverall}%` : `${trend.latestScore}%`}
            </span>
            <span className="text-xs text-slate-600">
              {trend.verifiedOverall !== null
                ? `verified readiness (${trend.signalCount} signals)`
                : 'overall readiness score'}
            </span>
            <span
              className={`font-mono-num inline-flex items-center gap-1 text-xs font-medium ${
                trend.delta > 0
                  ? 'text-emerald-700'
                  : trend.delta < 0
                    ? 'text-rose-700'
                    : 'text-slate-500'
              }`}
            >
              <TrendingUp className="h-3.5 w-3.5" aria-hidden="true" />
              {trend.delta > 0 ? `+${trend.delta}%` : `${trend.delta}%`} ({trend.trendLabel})
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onOpenCompare}
            className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-800 hover:bg-slate-50"
          >
            <GitCompareArrows className="h-3.5 w-3.5 text-teal-700" aria-hidden="true" />
            Compare goals ({comparedIds.length || Math.min(3, paths.length)})
          </button>
          <button
            type="button"
            onClick={() => onNavigate('skillcheck')}
            className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg bg-teal-700 px-3.5 py-2 text-xs font-medium text-white hover:bg-teal-800"
          >
            Verify with Skills Check
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Main 2-column summary: Readiness Trend SVG + Path Readiness Landscape */}
      <div className="mt-5 grid gap-6 lg:grid-cols-12">
        {/* Left: Readiness Score Trend Chart */}
        <div className="min-w-0 lg:col-span-6">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">Readiness score trend</h2>
              <p className="text-xs text-slate-500">
                Active goal: <strong className="font-medium text-slate-800">{student.role || 'Not selected yet'}</strong>
              </p>
            </div>
            {activePoint && (
              <div className="text-right">
                <div className="font-mono-num text-xs font-semibold text-teal-800">
                  {activePoint.score}% · {activePoint.label}
                </div>
                <div className="text-[11px] text-slate-400">{activePoint.date}</div>
              </div>
            )}
          </div>

          <div className="mt-3 rounded-lg border border-slate-200 bg-slate-50/70 p-3">
            <svg
              viewBox={`0 0 ${W} ${H}`}
              className="h-40 w-full overflow-visible"
              role="img"
              aria-label={`Readiness score trend across ${pts.length} checkpoints, currently ${trend.latestScore}%`}
            >
              <defs>
                <linearGradient id="readinessAreaFill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#0D9488" stopOpacity="0.18" />
                  <stop offset="100%" stopColor="#0D9488" stopOpacity="0.01" />
                </linearGradient>
              </defs>

              {/* Horizontal gridlines */}
              {[0, 25, 50, 75, 100].map((tick) => {
                const y = padT + innerH - (tick / 100) * innerH;
                return (
                  <g key={tick}>
                    <line x1={padL} y1={y} x2={W - padR} y2={y} stroke="#E2E8F0" strokeWidth="1" />
                    <text
                      x={padL - 8}
                      y={y + 3.5}
                      textAnchor="end"
                      fill="#94A3B8"
                      fontSize="10"
                      fontFamily="IBM Plex Mono, monospace"
                    >
                      {tick}
                    </text>
                  </g>
                );
              })}

              {/* Claimed readiness dashed reference line */}
              {claimedY !== null && (
                <g>
                  <line
                    x1={padL}
                    y1={claimedY}
                    x2={W - padR}
                    y2={claimedY}
                    stroke="#D97706"
                    strokeWidth="1.25"
                    strokeDasharray="4 4"
                  />
                  <text
                    x={W - padR}
                    y={claimedY - 5}
                    textAnchor="end"
                    fill="#B45309"
                    fontSize="9.5"
                    fontFamily="IBM Plex Mono, monospace"
                  >
                    Claimed {trend.claimedEstimate}%
                  </text>
                </g>
              )}

              {/* Area + Trend line */}
              {areaPath && <path d={areaPath} fill="url(#readinessAreaFill)" />}
              {pts.length > 1 && (
                <path
                  d={linePath}
                  fill="none"
                  stroke="#0F766E"
                  strokeWidth="2.25"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              )}

              {/* Interactive data points */}
              {pts.map((p, idx) => {
                const isLast = idx === pts.length - 1;
                const isHovered = hoveredIdx === idx;
                return (
                  <g
                    key={`${p.date}-${idx}`}
                    onMouseEnter={() => setHoveredIdx(idx)}
                    onMouseLeave={() => setHoveredIdx(null)}
                    className="cursor-pointer"
                  >
                    <circle
                      cx={p.x}
                      cy={p.y}
                      r={isHovered || isLast ? 5 : 3.5}
                      fill={isHovered || isLast ? '#0F766E' : '#FFFFFF'}
                      stroke="#0F766E"
                      strokeWidth="2"
                    />
                    <text
                      x={p.x}
                      y={H - 6}
                      textAnchor="middle"
                      fill={isHovered || isLast ? '#0F172A' : '#64748B'}
                      fontSize="9.5"
                      fontWeight={isLast ? '600' : '400'}
                    >
                      {p.label.length > 11 ? p.label.slice(0, 10) + '…' : p.label}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>

          <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
            <span>
              {trend.claimedEstimate !== null && trend.verifiedOverall !== null
                ? `Gap vs claim: ${trend.verifiedOverall - trend.claimedEstimate >= 0 ? '+' : ''}${trend.verifiedOverall - trend.claimedEstimate}%`
                : 'Complete quizzes, mocks, or Skills Check to log verified points.'}
            </span>
            <span className="font-mono-num">
              {verifiedCount}/{paths.length} paths Search-verified
            </span>
          </div>
        </div>

        {/* Right: Path Readiness Landscape (clickable selector into visual roadmap) */}
        <div className="min-w-0 lg:col-span-6">
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <h2 className="text-sm font-semibold text-slate-900">Path readiness overview</h2>
              <p className="text-xs text-slate-500">
                Select any route to inspect its interactive 4-phase visual roadmap below.
              </p>
            </div>
            <span className="font-mono-num shrink-0 whitespace-nowrap text-xs text-slate-500">
              {paths.length} routes
            </span>
          </div>

          {sortedPaths.length === 0 ? (
            <div className="mt-3 rounded-lg border border-dashed border-slate-200 bg-slate-50 p-5 text-xs text-slate-500">
              Complete the intake form below to map routes across all 7 career categories.
            </div>
          ) : (
            <div className="mt-3 max-h-[320px] space-y-2 overflow-y-auto pr-1">
              {sortedPaths.map((p) => {
                const isSelected = p.id === selectedPathId;
                const isPinned = comparedIds.includes(p.id);
                const barTone =
                  p.readiness >= 70
                    ? 'bg-emerald-600'
                    : p.readiness >= 45
                      ? 'bg-teal-700'
                      : 'bg-amber-600';

                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => onSelectPath(p.id)}
                    className={`group flex w-full flex-col gap-1.5 rounded-lg border px-3 py-2 text-left transition-colors ${
                      isSelected
                        ? 'border-teal-700 bg-teal-50/60'
                        : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex min-w-0 items-center gap-2">
                        <span className="truncate text-xs font-medium text-slate-900">{p.title}</span>
                        {isSelected && (
                          <span className="shrink-0 text-[10px] font-semibold text-teal-800">
                            Viewing roadmap
                          </span>
                        )}
                        {!isSelected && isPinned && (
                          <span className="shrink-0 text-[10px] font-medium text-slate-500">
                            In compare
                          </span>
                        )}
                      </div>
                      <span className="font-mono-num inline-flex shrink-0 items-center gap-1 text-xs font-semibold text-slate-800">
                        {p.readiness}%
                        <ArrowUpRight className="h-3 w-3 text-slate-400 group-hover:text-teal-700" aria-hidden="true" />
                      </span>
                    </div>
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                      <div
                        className={`h-full rounded-full transition-all duration-300 ${barTone}`}
                        style={{ width: `${Math.max(4, Math.min(100, p.readiness))}%` }}
                      />
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
