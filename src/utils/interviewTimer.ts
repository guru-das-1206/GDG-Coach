export interface InterviewTimerPreset {
  seconds: number;
  label: string;
  hint: string;
}

export const INTERVIEW_DURATION_PRESETS: InterviewTimerPreset[] = [
  { seconds: 0, label: 'Untimed', hint: 'No countdown' },
  { seconds: 60, label: '1 min', hint: 'Crisp HR / pitch' },
  { seconds: 90, label: '1m 30s', hint: 'Standard answer' },
  { seconds: 120, label: '2 min', hint: 'Behavioral STAR' },
  { seconds: 180, label: '3 min', hint: 'Deep technical' },
];

export const INTERVIEW_THINK_PRESETS: Array<{ seconds: number; label: string }> = [
  { seconds: 0, label: 'None' },
  { seconds: 15, label: '15s' },
  { seconds: 30, label: '30s' },
];

export type TimerPhase = 'thinking' | 'answering';

export type TimerUrgency = 'untimed' | 'thinking' | 'calm' | 'warning' | 'urgent' | 'overtime';

export interface TimingRecord {
  elapsedSeconds: number;
  limitSeconds: number;
}

export interface TimingSummary {
  totalAnswers: number;
  avgSeconds: number;
  fastestSeconds: number;
  slowestSeconds: number;
  timedAnswers: number;
  onTimeCount: number;
  onTimePct: number | null;
}

/**
 * Formats seconds as MM:SS, prefixing "+" when counting overtime (negative remaining seconds).
 */
export function formatInterviewClock(seconds: number): string {
  const safe = Number.isFinite(seconds) ? Math.trunc(seconds) : 0;
  const isNegative = safe < 0;
  const abs = Math.abs(safe);
  const mins = Math.floor(abs / 60);
  const secs = abs % 60;
  const base = `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  return isNegative ? `+${base}` : base;
}

/**
 * Determines calm visual urgency for the per-question timer bar.
 */
export function getTimerUrgency(
  remainingSeconds: number,
  limitSeconds: number,
  phase: TimerPhase
): TimerUrgency {
  if (limitSeconds <= 0) return 'untimed';
  if (phase === 'thinking') return 'thinking';
  if (remainingSeconds < 0) return 'overtime';
  if (remainingSeconds <= 10) return 'urgent';
  if (remainingSeconds <= Math.max(20, Math.round(limitSeconds * 0.25))) return 'warning';
  return 'calm';
}

/**
 * Computes progress bar fill percentage (100% full at start -> 0% when time expires).
 */
export function getTimerProgressPct(remainingSeconds: number, limitSeconds: number): number {
  if (limitSeconds <= 0) return 0;
  if (remainingSeconds <= 0) return 0;
  return Math.max(0, Math.min(100, Math.round((remainingSeconds / limitSeconds) * 100)));
}

/**
 * Formats a concise pacing label for an individual answered question.
 */
export function formatPacingNote(elapsedSeconds: number, limitSeconds: number): string {
  const elapsed = Math.max(0, Math.round(elapsedSeconds));
  const elapsedText = formatInterviewClock(elapsed);
  if (limitSeconds <= 0) {
    return `Took ${elapsedText}`;
  }
  const limitText = formatInterviewClock(limitSeconds);
  const delta = elapsed - limitSeconds;
  if (delta <= 0) {
    return `${elapsedText} / ${limitText} · On time`;
  }
  return `${elapsedText} / ${limitText} · ${delta}s over`;
}

/**
 * Aggregates pacing stats across a completed interview round.
 */
export function computeResponseTimingSummary(records: TimingRecord[]): TimingSummary {
  if (!Array.isArray(records) || records.length === 0) {
    return {
      totalAnswers: 0,
      avgSeconds: 0,
      fastestSeconds: 0,
      slowestSeconds: 0,
      timedAnswers: 0,
      onTimeCount: 0,
      onTimePct: null,
    };
  }
  const elapsedList = records.map((r) => Math.max(0, Math.round(r.elapsedSeconds || 0)));
  const total = elapsedList.reduce((s, n) => s + n, 0);
  const timed = records.filter((r) => r.limitSeconds > 0);
  const onTimeCount = timed.filter((r) => r.elapsedSeconds <= r.limitSeconds).length;

  return {
    totalAnswers: records.length,
    avgSeconds: Math.round(total / records.length),
    fastestSeconds: Math.min(...elapsedList),
    slowestSeconds: Math.max(...elapsedList),
    timedAnswers: timed.length,
    onTimeCount,
    onTimePct: timed.length > 0 ? Math.round((onTimeCount / timed.length) * 100) : null,
  };
}
