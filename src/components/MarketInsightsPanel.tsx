import React, { useEffect, useState } from 'react';
import type { AppMode, MarketInsightsReport, StudentData } from '../types';
import { api, ApiError } from '../services/api';
import { sanitizeExternalUrl } from '../utils/readiness';
import { FormattedText } from './VoiceControls';
import {
  AlertTriangle,
  Briefcase,
  Clock,
  Compass,
  ExternalLink,
  Globe2,
  Loader2,
  RefreshCw,
  SearchCheck,
  Target,
  TrendingUp,
} from 'lucide-react';

interface MarketInsightsPanelProps {
  student: StudentData;
  onUpdateStudent: (updater: (prev: StudentData) => StudentData) => void;
  onNavigate: (mode: AppMode) => void;
  onNotify: (msg: string) => void;
}

function SectionIcon({ sectionKey }: { sectionKey: 'trends' | 'growth' | 'timelines' }) {
  if (sectionKey === 'trends') return <TrendingUp className="h-4 w-4 text-teal-700" aria-hidden="true" />;
  if (sectionKey === 'growth') return <Briefcase className="h-4 w-4 text-teal-700" aria-hidden="true" />;
  return <Clock className="h-4 w-4 text-teal-700" aria-hidden="true" />;
}

export const MarketInsightsPanel: React.FC<MarketInsightsPanelProps> = ({
  student,
  onUpdateStudent,
  onNavigate,
  onNotify,
}) => {
  const activeGoal = student.role.trim();
  const [targetGoal, setTargetGoal] = useState(activeGoal || student.explorer?.paths?.[0]?.title || '');
  const [location, setLocation] = useState(student.explorer_profile.location || '');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<{ message: string; guidance?: string } | null>(null);

  useEffect(() => {
    if (activeGoal) {
      setTargetGoal(activeGoal);
    }
  }, [activeGoal]);

  useEffect(() => {
    setLocation(student.explorer_profile.location || '');
  }, [student.uid, student.explorer_profile.location]);

  const savedReport: MarketInsightsReport | null =
    student.market_insights &&
    student.market_insights.goal.trim().toLowerCase() === targetGoal.trim().toLowerCase()
      ? student.market_insights
      : null;

  const fetchInsights = async (forceFresh = false) => {
    const cleanGoal = targetGoal.trim();
    if (!cleanGoal) {
      setError({ message: 'Set an active career goal first to pull Market Insights.' });
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await api.fetchMarketInsights({
        uid: student.uid,
        goal: cleanGoal,
        location: location.trim(),
        qualification: student.explorer_profile.qualification || '',
        forceFresh,
      });
      const report: MarketInsightsReport = {
        goal: cleanGoal,
        location: location.trim() || 'Global / general',
        rawText: res.rawText,
        sections: res.sections,
        sources: res.sources,
        date: res.date,
        model: res.model,
        cached: res.cached,
      };
      onUpdateStudent((prev) => ({
        ...prev,
        market_insights: report,
      }));
      onNotify(
        res.cached
          ? `Loaded recent Google Search Market Insights for "${cleanGoal}".`
          : `Pulled live Google Search Market Insights for "${cleanGoal}".`
      );
    } catch (err) {
      if (err instanceof ApiError) {
        setError({ message: err.message, guidance: err.guidance });
      } else {
        setError({ message: 'Could not fetch Market Insights right now. Please try again.' });
      }
    } finally {
      setLoading(false);
    }
  };

  const goalOptions = Array.from(
    new Set(
      [activeGoal, ...(student.explorer?.paths || []).map((p) => p.title)].filter((v) => v && v.trim().length > 0)
    )
  );

  return (
    <section aria-label="Market Insights" className="space-y-5">
      {/* Control Card */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="max-w-2xl">
            <div className="inline-flex items-center gap-1.5 text-xs font-medium text-teal-700">
              <Globe2 className="h-3.5 w-3.5" aria-hidden="true" />
              Live Google Search Grounding
            </div>
            <h2 className="mt-1 text-lg font-semibold text-slate-900">
              Market Insights{targetGoal ? ` — ${targetGoal}` : ''}
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-slate-600">
              Pull current industry trends, entry-level job growth signals, and realistic preparation timelines grounded
              in live Google Search sources for your active goal.
            </p>
          </div>

          {savedReport && (
            <div className="text-right text-[11px] text-slate-500">
              <div>Checked {savedReport.date}</div>
              <div>{savedReport.sources.length} search source{savedReport.sources.length === 1 ? '' : 's'}</div>
            </div>
          )}
        </div>

        {/* Goal & Region Controls */}
        <div className="mt-4 grid gap-3 border-t border-slate-100 pt-4 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
          <div>
            <label htmlFor="mi-goal" className="block text-xs font-medium text-slate-700">
              Goal to research
            </label>
            {goalOptions.length > 1 ? (
              <select
                id="mi-goal"
                value={targetGoal}
                onChange={(e) => setTargetGoal(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-teal-600 focus:outline-none"
              >
                {goalOptions.map((g) => (
                  <option key={g} value={g}>
                    {g === activeGoal ? `${g} (Active goal)` : g}
                  </option>
                ))}
              </select>
            ) : (
              <input
                id="mi-goal"
                type="text"
                value={targetGoal}
                onChange={(e) => setTargetGoal(e.target.value)}
                placeholder="e.g., Junior Data Analyst, SSC CGL, Frontend Developer"
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-teal-600 focus:outline-none"
              />
            )}
          </div>

          <div>
            <label htmlFor="mi-location" className="block text-xs font-medium text-slate-700">
              Market region (optional)
            </label>
            <input
              id="mi-location"
              type="text"
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              placeholder="e.g., India, Pune, United States, Global"
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-teal-600 focus:outline-none"
            />
          </div>

          <button
            type="button"
            disabled={loading || !targetGoal.trim()}
            onClick={() => fetchInsights(Boolean(savedReport))}
            className="inline-flex h-[38px] shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-lg bg-teal-700 px-4 text-xs font-medium text-white transition-colors hover:bg-teal-800 disabled:opacity-60"
          >
            {loading ? (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            ) : savedReport ? (
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <SearchCheck className="h-4 w-4" aria-hidden="true" />
            )}
            {loading ? 'Searching Google…' : savedReport ? 'Refresh insights' : 'Fetch live Market Insights'}
          </button>
        </div>

        {!activeGoal && (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-amber-200 bg-amber-50/70 px-4 py-3 text-xs text-amber-900">
            <span>
              You have not locked in an active career goal yet. Type any role above to research it, or set a goal in AI
              Coach.
            </span>
            <button
              type="button"
              onClick={() => onNavigate('coach')}
              className="inline-flex items-center gap-1 font-medium text-teal-800 hover:underline"
            >
              <Target className="h-3.5 w-3.5" aria-hidden="true" />
              Set active goal in Coach
            </button>
          </div>
        )}
      </div>

      {/* Error state */}
      {error && (
        <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3.5 text-sm text-rose-800">
          <div className="font-medium">{error.message}</div>
          {error.guidance && <div className="mt-1 text-xs text-rose-700">{error.guidance}</div>}
        </div>
      )}

      {/* Loading skeleton */}
      {loading && (
        <div className="grid gap-4 lg:grid-cols-3" aria-live="polite">
          {['Current Industry Trends', 'Entry-Level Job Growth', 'Average Preparation Timelines'].map((label) => (
            <div key={label} className="rounded-xl border border-slate-200 bg-white p-5">
              <div className="text-xs font-semibold text-slate-500">{label}</div>
              <div className="mt-3 space-y-2.5">
                <div className="h-3 w-4/5 animate-pulse rounded bg-slate-100" />
                <div className="h-3 w-full animate-pulse rounded bg-slate-100" />
                <div className="h-3 w-3/4 animate-pulse rounded bg-slate-100" />
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Ready-to-fetch state (before first live Google Search pull) */}
      {!loading && !savedReport && (
        <div className="grid gap-4 md:grid-cols-3">
          {[
            {
              icon: TrendingUp,
              title: 'Current Industry Trends',
              body: `Checks current tools, workflow shifts, and screening expectations employers highlight for ${
                targetGoal || 'your active goal'
              }.`,
            },
            {
              icon: Briefcase,
              title: 'Entry-Level Job Growth',
              body: 'Looks up verified hiring outlook and entry-level demand signals from public labour reports and industry trackers.',
            },
            {
              icon: Clock,
              title: 'Average Preparation Timelines',
              body: 'Summarises realistic beginner vs. intermediate prep windows, key milestones, and recruitment or exam cycles.',
            },
          ].map((card) => {
            const Icon = card.icon;
            return (
              <div key={card.title} className="rounded-xl border border-dashed border-slate-300 bg-white p-5">
                <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                  <Icon className="h-4 w-4 text-teal-700" aria-hidden="true" />
                  {card.title}
                </div>
                <p className="mt-2 text-xs leading-relaxed text-slate-600">{card.body}</p>
              </div>
            );
          })}
        </div>
      )}

      {/* Live Grounded Market Insights Result */}
      {!loading && savedReport && (
        <div className="space-y-5">
          <div className="grid gap-4 lg:grid-cols-3">
            {savedReport.sections.map((section) => (
              <article
                key={section.key}
                className="flex flex-col rounded-xl border border-slate-200 bg-white p-5"
              >
                <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-teal-200 bg-teal-50/60">
                    <SectionIcon sectionKey={section.key} />
                  </div>
                  <h3 className="text-sm font-semibold text-slate-900">{section.title}</h3>
                </div>

                <div className="mt-3.5 flex-1 space-y-2.5 text-xs leading-relaxed text-slate-700">
                  {section.summary && <FormattedText text={section.summary} className="text-xs" />}
                  {section.bullets.length > 0 && (
                    <ul className="space-y-2 pt-1">
                      {section.bullets.map((item, idx) => (
                        <li key={idx} className="flex items-start gap-2">
                          <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-teal-600" aria-hidden="true" />
                          <FormattedText text={item} className="text-xs" />
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </article>
            ))}
          </div>

          {/* Grounded Sources Box */}
          <div className="rounded-xl border border-slate-200 bg-white p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-slate-900">Verified Google Search Sources</h3>
              <span className="text-[11px] text-slate-500">
                Region: {savedReport.location} · Grounded {savedReport.date}
              </span>
            </div>

            {savedReport.sources.length > 0 ? (
              <ul className="mt-3 grid gap-2 sm:grid-cols-2">
                {savedReport.sources.map((src, idx) => {
                  const safeUrl = sanitizeExternalUrl(src.url);
                  if (!safeUrl) return null;
                  return (
                    <li key={idx}>
                      <a
                        href={safeUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-teal-800 transition-colors hover:border-teal-300 hover:bg-teal-50/50"
                      >
                        <span className="truncate">{src.title}</span>
                        <ExternalLink className="h-3.5 w-3.5 shrink-0 text-teal-700" aria-hidden="true" />
                      </a>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className="mt-2 text-xs text-slate-500">
                No direct web links were returned for this query. Cross-check figures directly on official labour
                bureaus, exam notifications, or employer career pages.
              </p>
            )}

            <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3.5">
              <div className="flex items-start gap-2 text-[11px] text-slate-500">
                <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600" aria-hidden="true" />
                <span>
                  Market hiring cycles and preparation timelines vary by region and background—verify figures from the
                  linked primary sources above.
                </span>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('skillcheck')}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-50"
              >
                <Compass className="h-3.5 w-3.5 text-teal-700" aria-hidden="true" />
                Verify my readiness now
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
};
