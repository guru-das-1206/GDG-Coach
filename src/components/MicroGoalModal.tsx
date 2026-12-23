import React, { useEffect, useState } from 'react';
import type { DailyMicroGoal, StudentData } from '../types';
import { buildMicroGoalSuggestions, getTodayIsoDate, MICRO_GOAL_MAX_LENGTH } from '../utils/microGoal';
import { getFirstName } from '../utils/studentIdentity';
import { CheckCircle2, Clock, Edit3, Flame, Sparkles, Target, X } from 'lucide-react';

interface MicroGoalModalProps {
  open: boolean;
  student: StudentData;
  initialGoal?: DailyMicroGoal | null;
  onSave: (text: string, minutes: number) => void;
  onSkip: () => void;
  onClose: () => void;
}

const MINUTE_CHOICES = [5, 10, 15, 30] as const;

export function MicroGoalModal({ open, student, initialGoal, onSave, onSkip, onClose }: MicroGoalModalProps) {
  const [text, setText] = useState(initialGoal?.text || '');
  const [minutes, setMinutes] = useState<number>(initialGoal?.minutes || 15);
  const [error, setError] = useState('');

  const suggestions = buildMicroGoalSuggestions(student);

  useEffect(() => {
    if (open) {
      setText(initialGoal?.text || '');
      setMinutes(initialGoal?.minutes || 15);
      setError('');
    }
  }, [open, initialGoal]);

  if (!open) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = text.replace(/\s+/g, ' ').trim();
    if (cleaned.length < 3) {
      setError('Enter one short target for today (or tap a suggestion below).');
      return;
    }
    onSave(cleaned.slice(0, MICRO_GOAL_MAX_LENGTH), minutes);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="micro-goal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4"
    >
      <div className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-6 shadow-xl">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-teal-50 text-teal-700">
              <Target className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <div className="text-[11px] font-medium text-teal-700">Daily Micro-Goal</div>
              <h2 id="micro-goal-title" className="text-lg font-semibold tracking-tight text-slate-900">
                What is one small win for today?
              </h2>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close daily micro-goal popup"
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <p className="mt-2.5 text-sm text-slate-600">
          {getFirstName(student.displayName) ? `Hi ${getFirstName(student.displayName)} — p` : 'P'}ick a single achievable target you can finish in one sitting. Completing
          small daily goals builds momentum faster than overwhelming plans.
        </p>

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          <div>
            <label htmlFor="micro-goal-input" className="block text-xs font-medium text-slate-700">
              Your target for today
            </label>
            <input
              id="micro-goal-input"
              type="text"
              maxLength={MICRO_GOAL_MAX_LENGTH}
              value={text}
              onChange={(e) => {
                setText(e.target.value);
                if (error) setError('');
              }}
              placeholder="e.g. Finish one 5-question Rapid Quiz on SQL Joins"
              className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:outline-none"
              autoFocus
            />
            <div className="mt-1 flex items-center justify-between text-[11px] text-slate-400">
              <span>{error ? <span className="text-rose-600">{error}</span> : 'Keep it concrete and finishable today.'}</span>
              <span className="font-mono-num">
                {text.length}/{MICRO_GOAL_MAX_LENGTH}
              </span>
            </div>
          </div>

          {/* Time box selector */}
          <div>
            <div className="text-xs font-medium text-slate-700">Estimated time</div>
            <div className="mt-1.5 flex flex-wrap gap-2">
              {MINUTE_CHOICES.map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setMinutes(m)}
                  className={`inline-flex items-center gap-1 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
                    minutes === m
                      ? 'border-teal-700 bg-teal-50 text-teal-800'
                      : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                  {m} min
                </button>
              ))}
            </div>
          </div>

          {/* Tailored 1-click suggestions */}
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
            <div className="flex items-center gap-1.5 text-[11px] font-medium text-slate-500">
              <Sparkles className="h-3.5 w-3.5 text-teal-700" aria-hidden="true" />
              Quick ideas based on your current plan
            </div>
            <div className="mt-2 space-y-1.5">
              {suggestions.map((s) => (
                <button
                  key={s.text}
                  type="button"
                  onClick={() => {
                    setText(s.text);
                    setMinutes(s.minutes);
                    setError('');
                  }}
                  className="flex w-full items-start justify-between gap-2.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-left text-xs text-slate-700 transition-colors hover:border-teal-300 hover:bg-teal-50/40"
                >
                  <span className="min-w-0 flex-1 font-medium leading-snug text-slate-800">{s.text}</span>
                  <span className="font-mono-num shrink-0 pt-0.5 text-[11px] text-slate-500">{s.minutes}m</span>
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <button
              type="button"
              onClick={onSkip}
              className="rounded-lg px-3 py-2 text-xs font-medium text-slate-500 hover:bg-slate-100 hover:text-slate-800"
            >
              Skip for today
            </button>
            <button
              type="submit"
              className="inline-flex items-center gap-2 rounded-lg bg-teal-700 px-4 py-2.5 text-xs font-semibold text-white hover:bg-teal-800"
            >
              <Target className="h-3.5 w-3.5" aria-hidden="true" />
              Lock in today&apos;s micro-goal
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

interface MicroGoalBarProps {
  student: StudentData;
  onToggleComplete: () => void;
  onOpenEdit: () => void;
}

export function DailyMicroGoalBar({ student, onToggleComplete, onOpenEdit }: MicroGoalBarProps) {
  const today = getTodayIsoDate();
  const goal = student.daily_micro_goal;
  const isToday = Boolean(goal && goal.date === today && !goal.skipped && goal.text.trim().length > 0);
  const completedCount = Number(student.micro_goals_completed || 0);

  if (!isToday || !goal) {
    return (
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-dashed border-slate-300 bg-white px-4 py-3">
        <div className="flex items-center gap-2.5 text-xs text-slate-600">
          <Target className="h-4 w-4 shrink-0 text-teal-700" aria-hidden="true" />
          <span>No daily micro-goal set yet for today. Pick one 10-minute target to keep your momentum going.</span>
        </div>
        <button
          type="button"
          onClick={onOpenEdit}
          className="rounded-lg border border-teal-700 bg-teal-50 px-3 py-1.5 text-xs font-medium text-teal-800 hover:bg-teal-100"
        >
          Set today&apos;s micro-goal
        </button>
      </div>
    );
  }

  return (
    <div
      data-testid="daily-micro-goal-bar"
      className={`mb-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border px-4 py-3 transition-colors ${
        goal.completed
          ? 'border-emerald-200 bg-emerald-50/70'
          : 'border-slate-200 bg-white'
      }`}
    >
      <div className="flex min-w-0 flex-1 items-center gap-3">
        <button
          type="button"
          onClick={onToggleComplete}
          aria-pressed={goal.completed}
          className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border transition-colors ${
            goal.completed
              ? 'border-emerald-600 bg-emerald-600 text-white'
              : 'border-slate-300 bg-white text-transparent hover:border-teal-600'
          }`}
          aria-label={goal.completed ? 'Micro-goal completed' : 'Mark daily micro-goal complete'}
        >
          <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
        </button>
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2 text-[11px] font-medium">
            <span className={goal.completed ? 'text-emerald-800' : 'text-teal-700'}>
              {goal.completed ? 'Today’s Micro-Goal Completed' : 'Today’s Micro-Goal'}
            </span>
            <span className="font-mono-num text-slate-400">· {goal.minutes} min</span>
            {completedCount > 0 && (
              <span className="inline-flex items-center gap-1 text-amber-700">
                <Flame className="h-3 w-3" aria-hidden="true" />
                {completedCount} completed
              </span>
            )}
          </div>
          <p
            className={`truncate text-sm font-medium ${
              goal.completed ? 'text-emerald-950 line-through decoration-emerald-400' : 'text-slate-900'
            }`}
          >
            {goal.text}
          </p>
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-2">
        {!goal.completed && (
          <button
            type="button"
            onClick={onToggleComplete}
            className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-3 py-1.5 text-xs font-medium text-white hover:bg-teal-800"
          >
            <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
            Mark done
          </button>
        )}
        <button
          type="button"
          onClick={onOpenEdit}
          aria-label="Edit today's micro-goal"
          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50 hover:text-slate-900"
        >
          <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
          Edit
        </button>
      </div>
    </div>
  );
}
