import React from 'react';
import {
  formatInterviewClock,
  getTimerProgressPct,
  getTimerUrgency,
  type TimerPhase,
} from '../utils/interviewTimer';
import { Clock, Pause, Play, SkipForward } from 'lucide-react';

interface InterviewTimerBarProps {
  phase: TimerPhase;
  remainingSeconds: number;
  limitSeconds: number;
  thinkSeconds: number;
  elapsedSeconds: number;
  paused: boolean;
  onTogglePause: () => void;
  onSkipThink: () => void;
}

export function InterviewTimerBar({
  phase,
  remainingSeconds,
  limitSeconds,
  thinkSeconds,
  elapsedSeconds,
  paused,
  onTogglePause,
  onSkipThink,
}: InterviewTimerBarProps) {
  const isUntimed = limitSeconds <= 0;
  const urgency = getTimerUrgency(remainingSeconds, limitSeconds, phase);
  const progressPct =
    phase === 'thinking'
      ? getTimerProgressPct(remainingSeconds, thinkSeconds)
      : getTimerProgressPct(remainingSeconds, limitSeconds);

  const clockValue = isUntimed ? formatInterviewClock(elapsedSeconds) : formatInterviewClock(remainingSeconds);

  const toneClasses =
    urgency === 'overtime' || urgency === 'urgent'
      ? 'border-rose-200 bg-rose-50/70 text-rose-900'
      : urgency === 'warning'
        ? 'border-amber-200 bg-amber-50/70 text-amber-900'
        : urgency === 'thinking'
          ? 'border-sky-200 bg-sky-50/60 text-sky-900'
          : 'border-slate-200 bg-slate-50/80 text-slate-900';

  const barFillClass =
    urgency === 'overtime' || urgency === 'urgent'
      ? 'bg-rose-600'
      : urgency === 'warning'
        ? 'bg-amber-500'
        : urgency === 'thinking'
          ? 'bg-sky-600'
          : 'bg-teal-700';

  const statusText = isUntimed
    ? 'Stopwatch (untimed practice)'
    : paused
      ? 'Paused'
      : phase === 'thinking'
        ? 'Think & structure your answer'
        : urgency === 'overtime'
          ? 'Time up — wrap up your answer'
          : urgency === 'urgent'
            ? 'Last seconds — summarize clearly'
            : urgency === 'warning'
              ? 'Start wrapping up'
              : 'Speaking / answer time';

  return (
    <div
      className={`rounded-lg border px-3.5 py-2.5 transition-colors ${toneClasses}`}
      role="region"
      aria-label="Question timer"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <Clock className="h-4 w-4 shrink-0 opacity-80" aria-hidden="true" />
          <span className="font-mono-num text-base font-semibold tracking-tight" data-testid="interview-timer-clock">
            {clockValue}
          </span>
          <span className="text-xs opacity-80" aria-live={urgency === 'urgent' || urgency === 'overtime' ? 'polite' : 'off'}>
            {statusText}
          </span>
        </div>

        <div className="flex items-center gap-2">
          {phase === 'thinking' && !isUntimed && (
            <button
              type="button"
              onClick={onSkipThink}
              className="inline-flex items-center gap-1 rounded-md border border-sky-300 bg-white px-2.5 py-1 text-xs font-medium text-sky-900 hover:bg-sky-100"
            >
              <SkipForward className="h-3 w-3" aria-hidden="true" />
              Answer now
            </button>
          )}
          <button
            type="button"
            onClick={onTogglePause}
            aria-label={paused ? 'Resume timer' : 'Pause timer'}
            className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-800 hover:bg-slate-100"
          >
            {paused ? (
              <>
                <Play className="h-3 w-3" aria-hidden="true" />
                Resume
              </>
            ) : (
              <>
                <Pause className="h-3 w-3" aria-hidden="true" />
                Pause
              </>
            )}
          </button>
        </div>
      </div>

      {!isUntimed && (
        <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-white/80">
          <div
            className={`h-full transition-all duration-300 ${barFillClass}`}
            style={{ width: `${urgency === 'overtime' ? 100 : progressPct}%` }}
          />
        </div>
      )}
    </div>
  );
}
