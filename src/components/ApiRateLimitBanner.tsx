import React, { useEffect, useState } from 'react';
import { AlertTriangle, Loader2, RefreshCw, X } from 'lucide-react';
import type { AppMode } from '../types';
import type { ApiRateLimitState } from '../utils/apiRetryPolicy';
import { getApiRateLimitStatus, resetSessionRateLimit, subscribeApiRateLimitStatus } from '../services/api';

interface ApiRateLimitBannerProps {
  onNavigate?: (mode: AppMode) => void;
}

export function ApiRateLimitBanner({ onNavigate }: ApiRateLimitBannerProps) {
  const [status, setStatus] = useState<ApiRateLimitState>(() => getApiRateLimitStatus());
  const [dismissedAt, setDismissedAt] = useState<string | null>(null);

  useEffect(() => {
    return subscribeApiRateLimitStatus((next) => {
      setStatus(next);
      if (next.phase === 'idle') {
        setDismissedAt(null);
      }
    });
  }, []);

  if (status.phase === 'idle') return null;

  if (status.phase === 'retrying') {
    return (
      <div className="sticky top-14 z-20 mx-auto w-full max-w-5xl px-4 pt-3 sm:px-6 lg:px-8">
        <div
          role="status"
          aria-live="polite"
          data-testid="api-rate-limit-retrying"
          className="flex items-center justify-between gap-3 rounded-lg border border-amber-200 bg-amber-50/95 px-4 py-2.5 text-xs text-amber-900 shadow-sm backdrop-blur"
        >
          <div className="flex items-center gap-2.5">
            <Loader2 className="h-4 w-4 shrink-0 animate-spin text-amber-700" aria-hidden="true" />
            <div>
              <span className="font-semibold">{status.message}</span>
              {status.guidance && <span className="ml-1.5 text-amber-800">{status.guidance}</span>}
            </div>
          </div>
        </div>
      </div>
    );
  }

  // Permanently reached for the session
  if (status.reachedAt && dismissedAt === status.reachedAt) {
    return null;
  }

  return (
    <div className="sticky top-14 z-20 mx-auto w-full max-w-5xl px-4 pt-3 sm:px-6 lg:px-8">
      <div
        role="alert"
        aria-live="assertive"
        data-testid="api-rate-limit-exhausted"
        className="rounded-xl border border-rose-200 bg-rose-50/95 px-4 py-3.5 text-xs text-rose-950 shadow-sm backdrop-blur"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-700" aria-hidden="true" />
            <div className="space-y-1">
              <div className="font-semibold text-rose-900">Session rate limit reached</div>
              <p className="leading-relaxed text-rose-900/90">{status.message}</p>
              <p className="leading-relaxed text-rose-800/90">{status.guidance}</p>
              <div className="flex flex-wrap items-center gap-2 pt-1.5">
                <button
                  type="button"
                  onClick={() => {
                    resetSessionRateLimit();
                    setDismissedAt(null);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-rose-300 bg-white px-3 py-1.5 text-xs font-medium text-rose-900 hover:bg-rose-100/60"
                >
                  <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                  Try again now
                </button>
                {onNavigate && (
                  <>
                    <button
                      type="button"
                      onClick={() => onNavigate('plan')}
                      className="rounded-lg bg-teal-700 px-3 py-1.5 text-xs font-medium text-white hover:bg-teal-800"
                    >
                      Open offline Study Plan
                    </button>
                    <button
                      type="button"
                      onClick={() => onNavigate('quiz')}
                      className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-50"
                    >
                      Offline Rapid Quiz
                    </button>
                  </>
                )}
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setDismissedAt(status.reachedAt || 'dismissed')}
            className="rounded-md p-1 text-rose-600 hover:bg-rose-100 hover:text-rose-900"
            aria-label="Dismiss rate limit notice"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );
}
