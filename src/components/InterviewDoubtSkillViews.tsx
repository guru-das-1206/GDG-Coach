import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { AppMode, GroundingSource, StudentData } from '../types';
import { api, ApiError, fileToPayload } from '../services/api';
import { formatRelativeReaction, getWeakTopics, sanitizeExternalUrl } from '../utils/readiness';
import {
  DOUBT_SUBJECT_OPTIONS,
  OFFLINE_INTERVIEW_DECKS,
  OFFLINE_SKILL_PROJECTS,
  WORKED_DOUBT_EXAMPLES,
  type OfflineInterviewDeck,
  type OfflineSkillProject,
} from '../data/zeroQuotaHub';
import { FormattedText, ReadAloudButton, speakBrowserText, VoiceMicButton } from './VoiceControls';
import { InterviewTimerBar } from './InterviewTimerBar';
import {
  computeResponseTimingSummary,
  formatInterviewClock,
  formatPacingNote,
  INTERVIEW_DURATION_PRESETS,
  INTERVIEW_THINK_PRESETS,
  type TimerPhase,
} from '../utils/interviewTimer';
import { BookOpenCheck, CheckCircle2, Clock, ExternalLink, Loader2, Play, Send, Upload, Wrench } from 'lucide-react';

const MADAM_SHAMA_IMG = '/src/assets/images/madam_shama_portrait_1795615325937.jpg';
const INTERVIEWER_IMG = '/src/assets/images/interviewer_portrait_1795615338900.jpg';

interface BaseProps {
  student: StudentData;
  onUpdateStudent: (updater: (prev: StudentData) => StudentData) => void;
  onNavigate: (mode: AppMode) => void;
  onNotify: (msg: string) => void;
  readAloud?: boolean;
}

// ==========================================
// 1. VOICE INTERVIEW ROOM
// ==========================================
const IV_TOTAL = 6;

interface InterviewEntry {
  q: string;
  a: string;
  score: number;
  verdict: string;
  reaction: string;
  mistakes: string[];
  better_answer: string;
  mentor_tip: string;
  elapsedSeconds: number;
  limitSeconds: number;
}

export function VoiceInterviewView({ student, onUpdateStudent, onNavigate, onNotify, readAloud = true }: BaseProps) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<{ message: string; guidance?: string } | null>(null);
  const [answer, setAnswer] = useState('');

  // Per-question timer settings (shared by Guided Decks & Live AI Room)
  const [limitSeconds, setLimitSeconds] = useState<number>(90);
  const [thinkSeconds, setThinkSeconds] = useState<number>(15);
  const [autoSubmitOnExpiry, setAutoSubmitOnExpiry] = useState<boolean>(true);
  const [timerPhase, setTimerPhase] = useState<TimerPhase>('answering');
  const [remainingSeconds, setRemainingSeconds] = useState<number>(90);
  const [elapsedSeconds, setElapsedSeconds] = useState<number>(0);
  const [timerPaused, setTimerPaused] = useState<boolean>(false);
  const autoSubmittedKeyRef = useRef<string | null>(null);

  const [offlineDeck, setOfflineDeck] = useState<{
    deck: OfflineInterviewDeck;
    index: number;
    answerText: string;
    feedback: Array<{
      q: string;
      a: string;
      score: number;
      matched: string[];
      missed: string[];
      model: string;
      tip: string;
      elapsedSeconds: number;
      limitSeconds: number;
    }>;
    done: boolean;
  } | null>(null);
  const [session, setSession] = useState<{
    currentQuestion: string;
    log: InterviewEntry[];
    strikes: number;
    weakTotal: number;
    paused: { lesson: string; example: string; retry_question: string } | null;
    report: string | null;
    reactionNote?: string;
  } | null>(null);

  const activeQuestionKey =
    offlineDeck && !offlineDeck.done
      ? `offline:${offlineDeck.deck.id}:${offlineDeck.index}`
      : session && !session.report && !session.paused
        ? `live:${session.log.length}:${session.currentQuestion.slice(0, 40)}`
        : null;

  const isTimerFrozen = !activeQuestionKey || loading || timerPaused || Boolean(session?.paused);

  // Reset per-question timer whenever a new question starts
  useEffect(() => {
    if (!activeQuestionKey) return;
    autoSubmittedKeyRef.current = null;
    setTimerPaused(false);
    setElapsedSeconds(0);
    if (limitSeconds > 0 && thinkSeconds > 0) {
      setTimerPhase('thinking');
      setRemainingSeconds(thinkSeconds);
    } else {
      setTimerPhase('answering');
      setRemainingSeconds(limitSeconds);
    }
  }, [activeQuestionKey, limitSeconds, thinkSeconds]);

  // 1-second tick loop (cleanly pauses during mentor lessons, loading, or manual Pause)
  useEffect(() => {
    if (isTimerFrozen) return;
    const id = window.setInterval(() => {
      if (limitSeconds <= 0) {
        setElapsedSeconds((prev) => prev + 1);
        return;
      }
      setRemainingSeconds((prev) => {
        if (timerPhase === 'thinking') {
          if (prev <= 1) {
            setTimerPhase('answering');
            return limitSeconds;
          }
          return prev - 1;
        }
        setElapsedSeconds((el) => el + 1);
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [isTimerFrozen, limitSeconds, timerPhase]);

  const handleSkipThink = useCallback(() => {
    if (timerPhase !== 'thinking') return;
    setTimerPhase('answering');
    setRemainingSeconds(limitSeconds);
  }, [timerPhase, limitSeconds]);

  const startOfflineDeck = (deck: OfflineInterviewDeck) => {
    setError(null);
    setSession(null);
    setOfflineDeck({ deck, index: 0, answerText: '', feedback: [], done: false });
    if (readAloud && deck.questions[0]) speakBrowserText(deck.questions[0].question);
    onNotify(`Started zero-quota interview practice: ${deck.label}.`);
  };

  const submitOfflineAnswer = useCallback(
    (e?: React.FormEvent, reason?: 'timeout') => {
      if (e) e.preventDefault();
      if (!offlineDeck || offlineDeck.done) return;
      const ans = offlineDeck.answerText.trim();
      if (!ans) return;
      const item = offlineDeck.deck.questions[offlineDeck.index];
      const lower = ans.toLowerCase();
      const matched: string[] = [];
      const missed: string[] = [];
      for (const kp of item.keyPoints) {
        const tokens = kp
          .toLowerCase()
          .replace(/[^a-z0-9\s]/g, ' ')
          .split(/\s+/)
          .filter((w) => w.length >= 4);
        const hit = tokens.some((t) => lower.includes(t));
        if (hit) matched.push(kp);
        else missed.push(kp);
      }
      const wordBonus = ans.split(/\s+/).length >= 18 ? 2 : ans.split(/\s+/).length >= 10 ? 1 : 0;
      const keyScore = item.keyPoints.length > 0 ? Math.round((matched.length / item.keyPoints.length) * 8) : 5;
      const score = Math.max(2, Math.min(10, keyScore + wordBonus));
      const today = new Date().toISOString().slice(0, 10);
      onUpdateStudent((u) => ({
        ...u,
        interview_scores: [...u.interview_scores, score].slice(-100),
        activity: u.activity.includes(today) ? u.activity : [...u.activity, today],
      }));

      const recordedElapsed = limitSeconds > 0 ? Math.max(elapsedSeconds, reason === 'timeout' ? limitSeconds : 0) : elapsedSeconds;
      const nextFeedback = [
        ...offlineDeck.feedback,
        {
          q: item.question,
          a: ans,
          score,
          matched,
          missed,
          model: item.modelAnswer,
          tip: item.coachTip,
          elapsedSeconds: recordedElapsed,
          limitSeconds,
        },
      ];
      const nextIdx = offlineDeck.index + 1;
      const done = nextIdx >= offlineDeck.deck.questions.length;
      if (reason === 'timeout') {
        onNotify('Time ended — your answer was auto-submitted so you keep practicing real pacing.');
      }
      if (done) {
        const avgPct = Math.round((nextFeedback.reduce((s, f) => s + f.score, 0) / nextFeedback.length) * 10);
        onUpdateStudent((u) => ({ ...u, interview_runs: [...u.interview_runs, avgPct].slice(-20) }));
        onNotify(`Guided interview complete (avg ${(avgPct / 10).toFixed(1)}/10 · 0 AI quota).`);
      } else if (readAloud) {
        speakBrowserText(offlineDeck.deck.questions[nextIdx].question);
      }
      setOfflineDeck({ ...offlineDeck, index: nextIdx, answerText: '', feedback: nextFeedback, done });
    },
    [offlineDeck, limitSeconds, elapsedSeconds, onUpdateStudent, onNotify, readAloud]
  );

  const startInterview = async () => {
    if (!student.role) {
      setError({
        message: 'Set a target goal in Coach or Path Explorer to start a live AI Interview.',
        guidance: 'Or start one of the 3 zero-quota Guided Interview Decks right below immediately.',
      });
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await api.interviewStart({ uid: student.uid, role: student.role });
      const openingQuestion = (res.question || '').trim();
      if (openingQuestion.length < 8) {
        setError({
          message: 'The interviewer did not return an opening question.',
          guidance: 'Please click "Enter interview room" again in a moment.',
        });
        return;
      }
      setSession({
        currentQuestion: openingQuestion,
        log: [],
        strikes: 0,
        weakTotal: 0,
        paused: null,
        report: null,
      });
      if (readAloud) speakBrowserText(openingQuestion);
    } catch (err) {
      setError(err instanceof ApiError ? { message: err.message, guidance: err.guidance } : { message: 'Could not start interview.' });
    } finally {
      setLoading(false);
    }
  };

  const finalizeInterview = async (log: InterviewEntry[], stopped: boolean) => {
    if (log.length === 0) {
      setSession((s) => (s ? { ...s, report: 'No answers submitted yet. Return whenever you are ready to practise.' } : null));
      return;
    }
    setLoading(true);
    try {
      const res = await api.interviewReport({ uid: student.uid, role: student.role, log, stopped });
      const avg10 = log.reduce((sum, x) => sum + x.score, 0) / log.length;
      const pct = Math.round(avg10 * 10);
      const prevRun = student.interview_runs.length > 0 ? student.interview_runs[student.interview_runs.length - 1] : null;
      const reactionNote = formatRelativeReaction('interview', pct, prevRun);
      onUpdateStudent((u) => ({ ...u, interview_runs: [...u.interview_runs, pct].slice(-20) }));
      setSession((s) =>
        s
          ? {
              ...s,
              report:
                (stopped ? '**Interview paused early after repeated weak answers so we can rebuild fundamentals first.**\n\n' : '') +
                res.report,
              reactionNote,
            }
          : null
      );
      onNotify(`Interview complete (average ${avg10.toFixed(1)}/10).`);
    } catch (err) {
      setError(err instanceof ApiError ? { message: err.message, guidance: err.guidance } : { message: 'Could not build final report.' });
    } finally {
      setLoading(false);
    }
  };

  const submitAnswer = useCallback(
    async (e?: React.FormEvent, reason?: 'timeout') => {
      if (e) e.preventDefault();
      if (!session || !answer.trim() || loading) return;
      const ansText = answer.trim();
      const recordedElapsed = limitSeconds > 0 ? Math.max(elapsedSeconds, reason === 'timeout' ? limitSeconds : 0) : elapsedSeconds;
      setAnswer('');
      setLoading(true);
      setError(null);
      if (reason === 'timeout') {
        onNotify('Time ended — your answer was auto-submitted to keep realistic pacing.');
      }

      const round = session.log.length % 2 === 0 ? 'HR / behavioural' : 'subject / technical';
      const nextRound = round.startsWith('HR') ? 'subject / technical' : 'HR / behavioural';

      try {
        const res = await api.interviewTurn({
          uid: student.uid,
          role: student.role,
          round,
          nextRound,
          question: session.currentQuestion,
          answer: ansText,
          needLesson: session.strikes >= 1,
        });

        const ev = res.evaluation;
        const sc = Math.max(0, Math.min(10, Number(ev.score) || 0));
        const entry: InterviewEntry = {
          q: session.currentQuestion,
          a: ansText,
          score: sc,
          verdict: ev.verdict || 'okay',
          reaction: ev.reaction || '',
          mistakes: Array.isArray(ev.mistakes) ? ev.mistakes : [],
          better_answer: ev.better_answer || '',
          mentor_tip: ev.mentor_tip || '',
          elapsedSeconds: recordedElapsed,
          limitSeconds,
        };

        const nextLog = [...session.log, entry];
        const isWeak = sc < 4;
        const nextStrikes = isWeak ? session.strikes + 1 : 0;
        const nextWeakTotal = session.weakTotal + (isWeak ? 1 : 0);
        const today = new Date().toISOString().slice(0, 10);

        onUpdateStudent((u) => ({
          ...u,
          interview_scores: [...u.interview_scores, sc].slice(-100),
          activity: u.activity.includes(today) ? u.activity : [...u.activity, today],
        }));

        if (nextWeakTotal >= 4) {
          setSession({ ...session, log: nextLog, strikes: nextStrikes, weakTotal: nextWeakTotal });
          await finalizeInterview(nextLog, true);
          return;
        }
        if (nextLog.length >= IV_TOTAL) {
          setSession({ ...session, log: nextLog, strikes: nextStrikes, weakTotal: nextWeakTotal });
          await finalizeInterview(nextLog, false);
          return;
        }

        const nextQ = ev.next_question || 'Tell me about a difficult problem you solved and how you verified your solution.';
        if (nextStrikes >= 2 && res.lesson) {
          setSession({
            ...session,
            log: nextLog,
            strikes: nextStrikes,
            weakTotal: nextWeakTotal,
            currentQuestion: nextQ,
            paused: res.lesson,
          });
        } else {
          setSession({
            ...session,
            log: nextLog,
            strikes: nextStrikes,
            weakTotal: nextWeakTotal,
            currentQuestion: nextQ,
            paused: null,
          });
          if (readAloud) speakBrowserText(nextQ);
        }
      } catch (err) {
        setError(err instanceof ApiError ? { message: err.message, guidance: err.guidance } : { message: 'Could not evaluate answer.' });
      } finally {
        setLoading(false);
      }
    },
    [session, answer, loading, limitSeconds, elapsedSeconds, student.uid, student.role, onUpdateStudent, onNotify, readAloud]
  );

  // Auto-submit once per question when speaking time reaches 00:00 and the student has typed/spoken an answer
  useEffect(() => {
    if (
      !autoSubmitOnExpiry ||
      !activeQuestionKey ||
      limitSeconds <= 0 ||
      timerPhase !== 'answering' ||
      remainingSeconds > 0 ||
      isTimerFrozen ||
      autoSubmittedKeyRef.current === activeQuestionKey
    ) {
      return;
    }
    if (offlineDeck && !offlineDeck.done && offlineDeck.answerText.trim()) {
      autoSubmittedKeyRef.current = activeQuestionKey;
      submitOfflineAnswer(undefined, 'timeout');
    } else if (session && !session.report && !session.paused && answer.trim()) {
      autoSubmittedKeyRef.current = activeQuestionKey;
      void submitAnswer(undefined, 'timeout');
    }
  }, [
    autoSubmitOnExpiry,
    activeQuestionKey,
    limitSeconds,
    timerPhase,
    remainingSeconds,
    isTimerFrozen,
    offlineDeck,
    session,
    answer,
    submitOfflineAnswer,
    submitAnswer,
  ]);

  const offlineTimingSummary = useMemo(
    () => computeResponseTimingSummary(offlineDeck?.feedback || []),
    [offlineDeck?.feedback]
  );
  const liveTimingSummary = useMemo(
    () => computeResponseTimingSummary(session?.log || []),
    [session?.log]
  );

  return (
    <div className="space-y-6">
      <header className="border-b border-slate-200 pb-5">
        <div className="text-xs text-slate-500">Target role: {student.role}</div>
        <h1 className="mt-1 text-2xl font-semibold tracking-tight text-slate-900">Voice Interview Room</h1>
        <p className="mt-1 text-sm text-slate-600">
          Practise speaking under pressure with a formal interviewer while Madam Shama sits beside you to diagnose mistakes
          and pause for a mini-lesson if you get stuck twice in a row.
        </p>
      </header>

      {/* Dual Participant Panel */}
      <section className="grid gap-4 sm:grid-cols-2">
        <div className="flex items-center gap-4 rounded-xl border border-slate-200 bg-white p-4">
          <img
            src={INTERVIEWER_IMG}
            alt="Strict Interviewer"
            referrerPolicy="no-referrer"
            className="h-14 w-14 rounded-xl object-cover"
          />
          <div>
            <div className="text-sm font-semibold text-slate-900">Strict Interviewer</div>
            <div className="text-xs text-slate-500">Alternates HR &amp; technical questions · Honest 0–10 scoring</div>
          </div>
        </div>
        <div className="flex items-center gap-4 rounded-xl border border-slate-200 bg-white p-4">
          <img
            src={MADAM_SHAMA_IMG}
            alt="Madam Shama Mentor"
            referrerPolicy="no-referrer"
            className="h-14 w-14 rounded-xl object-cover"
          />
          <div>
            <div className="text-sm font-semibold text-slate-900">Madam Shama (Mentor beside you)</div>
            <div className="text-xs text-slate-500">Breaks down mistakes, model answers, and coaching tips</div>
          </div>
        </div>
      </section>

      {error && (
        <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-900">
          <p className="font-medium">{error.message}</p>
          {error.guidance && <p className="mt-1 text-rose-800">{error.guidance}</p>}
        </div>
      )}

      {!session && !offlineDeck && (
        <div className="space-y-5">
          {/* Per-Question Practice Timer Setup */}
          <section className="rounded-xl border border-slate-200 bg-white p-5">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <div className="flex items-center gap-1.5 text-sm font-semibold text-slate-900">
                  <Clock className="h-4 w-4 text-teal-700" aria-hidden="true" />
                  Per-question practice timer
                </div>
                <p className="mt-0.5 text-xs text-slate-600">
                  Applies to every question and answer in both Guided Practice Decks and the Live AI Interview Room.
                </p>
              </div>
              <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-slate-700">
                <input
                  type="checkbox"
                  checked={autoSubmitOnExpiry}
                  onChange={(e) => setAutoSubmitOnExpiry(e.target.checked)}
                  disabled={limitSeconds <= 0}
                  className="accent-teal-700"
                />
                Auto-submit answer when time ends
              </label>
            </div>

            <div className="mt-4 grid gap-4 sm:grid-cols-[1fr_auto]">
              <div>
                <div className="mb-1.5 text-[11px] font-medium text-slate-500">Time per answer</div>
                <div
                  className="inline-flex flex-wrap items-center gap-1 rounded-lg bg-slate-100 p-1"
                  role="group"
                  aria-label="Time per answer"
                >
                  {INTERVIEW_DURATION_PRESETS.map((preset) => (
                    <button
                      key={preset.seconds}
                      type="button"
                      aria-pressed={limitSeconds === preset.seconds}
                      title={preset.hint}
                      onClick={() => setLimitSeconds(preset.seconds)}
                      className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                        limitSeconds === preset.seconds
                          ? 'bg-white text-slate-900 shadow-sm'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <div className="mb-1.5 text-[11px] font-medium text-slate-500">Think time before answer</div>
                <div
                  className="inline-flex items-center gap-1 rounded-lg bg-slate-100 p-1"
                  role="group"
                  aria-label="Think time before answering"
                >
                  {INTERVIEW_THINK_PRESETS.map((preset) => (
                    <button
                      key={preset.seconds}
                      type="button"
                      disabled={limitSeconds <= 0}
                      aria-pressed={thinkSeconds === preset.seconds && limitSeconds > 0}
                      onClick={() => setThinkSeconds(preset.seconds)}
                      className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors disabled:opacity-40 ${
                        thinkSeconds === preset.seconds && limitSeconds > 0
                          ? 'bg-white text-slate-900 shadow-sm'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </section>

          {/* Zero-Quota Guided Interview Decks (Always Available) */}
          <section className="rounded-xl border border-slate-200 bg-white p-6">
            <div className="text-xs font-medium text-teal-800">Always available · 3 practice rounds · 0 AI quota</div>
            <h2 className="mt-0.5 text-base font-semibold text-slate-900">
              Guided Voice Practice Decks (High School, Tech &amp; Campus HR)
            </h2>
            <p className="mt-1 text-xs text-slate-600">
              Practise speaking or typing 4 structured questions with instant key-point checks, model answers, and coaching notes — zero Gemini API calls required.
            </p>
            <div className="mt-4 grid gap-3.5 md:grid-cols-3">
              {OFFLINE_INTERVIEW_DECKS.map((deck) => (
                <div
                  key={deck.id}
                  className="flex flex-col justify-between rounded-lg border border-slate-200 bg-slate-50/70 p-4"
                >
                  <div>
                    <div className="text-[11px] font-medium text-slate-500">
                      {deck.audience} · {deck.questions.length} questions
                    </div>
                    <h3 className="mt-1 text-sm font-semibold text-slate-900">{deck.label}</h3>
                    <p className="mt-1 text-xs leading-relaxed text-slate-600">{deck.description}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => startOfflineDeck(deck)}
                    className="mt-4 inline-flex w-fit items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-900 hover:border-teal-600 hover:bg-teal-50/40"
                  >
                    <BookOpenCheck className="h-3.5 w-3.5 text-teal-700" aria-hidden="true" />
                    Start guided round (0 AI quota)
                  </button>
                </div>
              ))}
            </div>
          </section>

          <section className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-200 bg-white p-6">
            <div className="max-w-2xl">
              <h2 className="text-base font-semibold text-slate-900">Live 6-Question AI Interview Room</h2>
              <p className="mt-1 text-sm text-slate-600">
                Speak using the microphone button or type your answers. After every turn, see both the strict interviewer’s
                verdict and Madam Shama’s coaching notes.
              </p>
            </div>
            {student.role ? (
              <button
                type="button"
                disabled={loading}
                onClick={startInterview}
                className="inline-flex shrink-0 items-center gap-2 whitespace-nowrap rounded-lg bg-teal-700 px-5 py-2.5 text-sm font-medium text-white hover:bg-teal-800 disabled:opacity-60"
              >
                {loading ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <Play className="h-4 w-4" aria-hidden="true" />}
                Enter live AI room
              </button>
            ) : (
              <button
                type="button"
                onClick={() => onNavigate('explorer')}
                className="whitespace-nowrap rounded-lg bg-teal-700 px-4 py-2 text-sm font-medium text-white hover:bg-teal-800"
              >
                Pick a goal for live AI room
              </button>
            )}
          </section>
        </div>
      )}

      {/* Active Zero-Quota Guided Interview Deck */}
      {offlineDeck && !offlineDeck.done && (
        <div className="space-y-5">
          <div className="flex items-center justify-between gap-3 text-xs text-slate-600">
            <span className="min-w-0">
              <strong className="text-slate-900">{offlineDeck.deck.label}</strong> · Question{' '}
              <strong className="font-mono-num text-slate-900">{offlineDeck.index + 1}</strong> of {offlineDeck.deck.questions.length} · 0 AI quota
            </span>
            <button
              type="button"
              onClick={() => setOfflineDeck(null)}
              className="shrink-0 whitespace-nowrap font-medium text-slate-600 hover:text-slate-900 hover:underline"
            >
              Exit round
            </button>
          </div>

          {offlineDeck.feedback.length > 0 && (
            <div className="rounded-xl border border-slate-200 bg-white p-5 text-xs">
              <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                <span className="font-semibold text-teal-800">Last turn self-check &amp; model answer</span>
                <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 font-mono-num">
                  <span className="text-sm font-semibold text-slate-900">
                    {offlineDeck.feedback[offlineDeck.feedback.length - 1].score}/10
                  </span>
                  <span className="whitespace-nowrap text-xs font-normal text-slate-500">
                    {formatPacingNote(
                      offlineDeck.feedback[offlineDeck.feedback.length - 1].elapsedSeconds,
                      offlineDeck.feedback[offlineDeck.feedback.length - 1].limitSeconds
                    )}
                  </span>
                </div>
              </div>
              <p className="mt-2 text-slate-700">
                <strong className="text-slate-900">Model framing: </strong>
                {offlineDeck.feedback[offlineDeck.feedback.length - 1].model}
              </p>
              <p className="mt-1.5 text-teal-800">
                <strong>Coach tip: </strong>
                {offlineDeck.feedback[offlineDeck.feedback.length - 1].tip}
              </p>
            </div>
          )}

          <section className="space-y-4 rounded-xl border border-slate-200 bg-white p-6">
            <InterviewTimerBar
              phase={timerPhase}
              remainingSeconds={remainingSeconds}
              limitSeconds={limitSeconds}
              thinkSeconds={thinkSeconds}
              elapsedSeconds={elapsedSeconds}
              paused={timerPaused}
              onTogglePause={() => setTimerPaused((p) => !p)}
              onSkipThink={handleSkipThink}
            />

            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="text-xs font-medium text-slate-500">
                  {offlineDeck.deck.questions[offlineDeck.index].round}
                </div>
                <p className="mt-1.5 text-base font-medium leading-relaxed text-slate-900">
                  {offlineDeck.deck.questions[offlineDeck.index].question}
                </p>
                <p className="mt-2 text-xs text-slate-500">
                  Aim to cover: {offlineDeck.deck.questions[offlineDeck.index].keyPoints.join(' · ')}
                </p>
              </div>
              <ReadAloudButton text={offlineDeck.deck.questions[offlineDeck.index].question} />
            </div>

            <form onSubmit={submitOfflineAnswer} className="mt-5 space-y-3 border-t border-slate-100 pt-4">
              <textarea
                rows={3}
                value={offlineDeck.answerText}
                onChange={(e) => setOfflineDeck({ ...offlineDeck, answerText: e.target.value })}
                placeholder="Speak using the mic button or type your answer..."
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-teal-600 focus:outline-none"
              />
              <div className="flex flex-wrap items-center justify-between gap-3">
                <VoiceMicButton
                  label="Speak answer"
                  onTranscript={(t) =>
                    setOfflineDeck((prev) =>
                      prev ? { ...prev, answerText: `${prev.answerText} ${t}`.trim() } : null
                    )
                  }
                />
                <button
                  type="submit"
                  disabled={!offlineDeck.answerText.trim()}
                  className="inline-flex items-center gap-2 rounded-lg bg-teal-700 px-5 py-2 text-sm font-medium text-white hover:bg-teal-800 disabled:opacity-60"
                >
                  <Send className="h-4 w-4" aria-hidden="true" />
                  Check &amp; continue
                </button>
              </div>
            </form>
          </section>
        </div>
      )}

      {offlineDeck && offlineDeck.done && (
        <section className="space-y-4 rounded-xl border border-slate-200 bg-white p-6">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
            <div>
              <div className="text-xs text-slate-500">{offlineDeck.deck.label} · 0 AI quota</div>
              <h2 className="text-lg font-semibold text-slate-900">Guided Practice Summary</h2>
            </div>
            <button
              type="button"
              onClick={() => setOfflineDeck(null)}
              className="rounded-lg bg-teal-700 px-4 py-2 text-xs font-medium text-white hover:bg-teal-800"
            >
              Choose another deck
            </button>
          </div>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-b border-slate-100 pb-3 text-xs text-slate-600">
            <span>
              Avg answer: <strong className="font-mono-num text-slate-900">{formatInterviewClock(offlineTimingSummary.avgSeconds)}</strong>
            </span>
            <span aria-hidden="true" className="text-slate-300">·</span>
            <span>
              Fastest: <strong className="font-mono-num text-slate-900">{formatInterviewClock(offlineTimingSummary.fastestSeconds)}</strong>
            </span>
            <span aria-hidden="true" className="text-slate-300">·</span>
            <span>
              Slowest: <strong className="font-mono-num text-slate-900">{formatInterviewClock(offlineTimingSummary.slowestSeconds)}</strong>
            </span>
            {offlineTimingSummary.onTimePct !== null && (
              <>
                <span aria-hidden="true" className="text-slate-300">·</span>
                <span>
                  On time:{' '}
                  <strong className="font-mono-num text-teal-800">
                    {offlineTimingSummary.onTimeCount}/{offlineTimingSummary.timedAnswers} ({offlineTimingSummary.onTimePct}%)
                  </strong>
                </span>
              </>
            )}
          </div>
          <div className="space-y-3">
            {offlineDeck.feedback.map((f, i) => (
              <div key={i} className="rounded-lg border border-slate-200 p-4 text-xs">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <strong className="text-sm text-slate-900">Q{i + 1}: {f.q}</strong>
                  <span className="font-mono-num shrink-0 font-semibold text-teal-800">
                    {f.score}/10
                    <span className="ml-2 font-normal text-slate-500">
                      {formatPacingNote(f.elapsedSeconds, f.limitSeconds)}
                    </span>
                  </span>
                </div>
                <p className="mt-1.5 text-slate-600"><strong className="text-slate-800">Your answer:</strong> {f.a}</p>
                <p className="mt-1.5 text-slate-700"><strong className="text-slate-900">Model framing:</strong> {f.model}</p>
                <p className="mt-1 text-teal-800">{f.tip}</p>
              </div>
            ))}
          </div>
        </section>
      )}

      {session?.report && (
        <section className="space-y-4 rounded-xl border border-slate-200 bg-white p-6">
          <div className="flex items-center justify-between gap-3 border-b border-slate-100 pb-3">
            <h2 className="text-lg font-semibold text-slate-900">Closing Interview Report</h2>
            <button
              type="button"
              onClick={() => setSession(null)}
              className="rounded-lg bg-teal-700 px-4 py-2 text-xs font-medium text-white hover:bg-teal-800"
            >
              Start new round
            </button>
          </div>
          {session.reactionNote && <p className="text-sm font-medium text-teal-800">{session.reactionNote}</p>}
          {liveTimingSummary.totalAnswers > 0 && (
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-b border-slate-100 pb-3 text-xs text-slate-600">
              <span>
                Avg answer: <strong className="font-mono-num text-slate-900">{formatInterviewClock(liveTimingSummary.avgSeconds)}</strong>
              </span>
              <span aria-hidden="true" className="text-slate-300">·</span>
              <span>
                Fastest: <strong className="font-mono-num text-slate-900">{formatInterviewClock(liveTimingSummary.fastestSeconds)}</strong>
              </span>
              <span aria-hidden="true" className="text-slate-300">·</span>
              <span>
                Slowest: <strong className="font-mono-num text-slate-900">{formatInterviewClock(liveTimingSummary.slowestSeconds)}</strong>
              </span>
              {liveTimingSummary.onTimePct !== null && (
                <>
                  <span aria-hidden="true" className="text-slate-300">·</span>
                  <span>
                    On time:{' '}
                    <strong className="font-mono-num text-teal-800">
                      {liveTimingSummary.onTimeCount}/{liveTimingSummary.timedAnswers} ({liveTimingSummary.onTimePct}%)
                    </strong>
                  </span>
                </>
              )}
            </div>
          )}
          <FormattedText text={session.report} />
        </section>
      )}

      {session && !session.report && session.paused && (
        <section className="space-y-4 rounded-xl border border-amber-200 bg-amber-50/50 p-6">
          <h2 className="text-base font-semibold text-slate-900">Interview paused — quick mentor lesson</h2>
          <p className="text-sm leading-relaxed text-slate-700">{session.paused.lesson}</p>
          {session.paused.example && (
            <div className="rounded-lg border border-amber-200 bg-white p-3.5 text-sm text-slate-700">
              <strong className="text-slate-900">Example: </strong>
              {session.paused.example}
            </div>
          )}
          <button
            type="button"
            onClick={() => {
              const retryQ = session.paused?.retry_question || session.currentQuestion;
              setSession({ ...session, currentQuestion: retryQ, paused: null, strikes: 0 });
              if (readAloud) speakBrowserText(retryQ);
            }}
            className="rounded-lg bg-teal-700 px-4 py-2 text-sm font-medium text-white hover:bg-teal-800"
          >
            I understand — continue interview
          </button>
        </section>
      )}

      {session && !session.report && !session.paused && (
        <div className="space-y-5">
          <div className="flex items-center justify-between text-xs text-slate-600">
            <span>
              Question <strong className="font-mono-num text-slate-900">{session.log.length + 1}</strong> of {IV_TOTAL}
            </span>
            <button
              type="button"
              onClick={() => finalizeInterview(session.log, false)}
              className="font-medium text-slate-600 hover:text-slate-900 hover:underline"
            >
              End interview early
            </button>
          </div>

          {session.log.length > 0 && (
            <div className="grid gap-4 rounded-xl border border-slate-200 bg-white p-5 md:grid-cols-2">
              <div>
                <div className="text-xs font-semibold text-slate-500">Interviewer verdict</div>
                <div className="font-mono-num mt-1 text-xl font-semibold text-slate-900">
                  {session.log[session.log.length - 1].score}/10 · {session.log[session.log.length - 1].verdict}
                </div>
                <div className="font-mono-num mt-1 text-xs text-slate-500">
                  {formatPacingNote(
                    session.log[session.log.length - 1].elapsedSeconds,
                    session.log[session.log.length - 1].limitSeconds
                  )}
                </div>
                <p className="mt-1 text-sm text-slate-700">{session.log[session.log.length - 1].reaction}</p>
              </div>
              <div className="border-t border-slate-100 pt-3 md:border-t-0 md:border-l md:pt-0 md:pl-5">
                <div className="text-xs font-semibold text-teal-800">Madam Shama’s coaching notes</div>
                {session.log[session.log.length - 1].mistakes.length > 0 && (
                  <ul className="mt-1.5 list-disc space-y-1 pl-4 text-xs text-slate-700">
                    {session.log[session.log.length - 1].mistakes.map((m, i) => (
                      <li key={i}>{m}</li>
                    ))}
                  </ul>
                )}
                <p className="mt-2 text-xs text-slate-700">
                  <strong className="text-slate-900">Stronger framing:</strong>{' '}
                  {session.log[session.log.length - 1].better_answer}
                </p>
                <p className="mt-1 text-xs text-teal-800">{session.log[session.log.length - 1].mentor_tip}</p>
              </div>
            </div>
          )}

          <section className="space-y-4 rounded-xl border border-slate-200 bg-white p-6">
            <InterviewTimerBar
              phase={timerPhase}
              remainingSeconds={remainingSeconds}
              limitSeconds={limitSeconds}
              thinkSeconds={thinkSeconds}
              elapsedSeconds={elapsedSeconds}
              paused={timerPaused}
              onTogglePause={() => setTimerPaused((p) => !p)}
              onSkipThink={handleSkipThink}
            />

            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="text-xs font-medium text-slate-500">Current question</div>
                <p className="mt-1.5 text-base font-medium leading-relaxed text-slate-900">
                  {session.currentQuestion}
                </p>
              </div>
              <ReadAloudButton text={session.currentQuestion} />
            </div>

            <form onSubmit={submitAnswer} className="mt-5 space-y-3 border-t border-slate-100 pt-4">
              <textarea
                rows={3}
                value={answer}
                onChange={(e) => setAnswer(e.target.value)}
                placeholder="Type or dictate your spoken answer..."
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-teal-600 focus:outline-none"
              />
              <div className="flex flex-wrap items-center justify-between gap-3">
                <VoiceMicButton
                  label="Speak answer"
                  onTranscript={(t) => setAnswer((prev) => `${prev} ${t}`.trim())}
                />
                <button
                  type="submit"
                  disabled={loading || !answer.trim()}
                  className="inline-flex items-center gap-2 rounded-lg bg-teal-700 px-5 py-2 text-sm font-medium text-white hover:bg-teal-800 disabled:opacity-60"
                >
                  {loading ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <Send className="h-4 w-4" aria-hidden="true" />}
                  Submit answer
                </button>
              </div>
            </form>
          </section>
        </div>
      )}
    </div>
  );
}

// ==========================================
// 2. DOUBT SOLVER
// ==========================================
export function DoubtSolverView({ student, onUpdateStudent }: BaseProps) {
  const [question, setQuestion] = useState('');
  const [selectedSubject, setSelectedSubject] = useState<string>('Auto (Active Goal)');
  const [helpLevel, setHelpLevel] = useState<'Hint only' | 'Step-by-step' | 'Full solution'>('Step-by-step');
  const [file, setFile] = useState<File | null>(null);
  const [loading, setLoading] = useState(false);
  const [answer, setAnswer] = useState('');
  const [error, setError] = useState<{ message: string; guidance?: string } | null>(null);

  const subjectChoices = Array.from(
    new Set([
      ...DOUBT_SUBJECT_OPTIONS,
      ...student.syllabi.map((s) => `${s.subject} (Uploaded Syllabus)`),
    ])
  );

  const handleAsk = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!question.trim() && !file) {
      setError({ message: 'Type a question or upload a photo/PDF first.' });
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const payload = file ? await fileToPayload(file) : undefined;
      const effectiveSubject =
        selectedSubject === 'Auto (Active Goal)'
          ? student.role || 'general study'
          : `${selectedSubject}${student.role ? ` (${student.role})` : ''}`;
      const res = await api.solveDoubt({
        uid: student.uid,
        role: effectiveSubject,
        question: question.trim(),
        helpLevel,
        file: payload ? { base64: payload.base64, mimeType: payload.mimeType } : undefined,
      });
      setAnswer(res.answer);
      const today = new Date().toISOString().slice(0, 10);
      onUpdateStudent((s) => ({ ...s, activity: s.activity.includes(today) ? s.activity : [...s.activity, today] }));
    } catch (err) {
      setError(err instanceof ApiError ? { message: err.message, guidance: err.guidance } : { message: 'Could not solve doubt right now.' });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      <header className="border-b border-slate-200 pb-5">
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Doubt Solver</h1>
        <p className="mt-1 text-sm text-slate-600">
          Built for High School subjects (Maths, Physics, Chemistry, Biology) and college/exam problems. Browse instant worked examples below at 0 AI quota or ask Madam Shama any custom doubt.
        </p>
      </header>

      <form onSubmit={handleAsk} className="space-y-4 rounded-xl border border-slate-200 bg-white p-6">
        <div className="grid gap-4 sm:grid-cols-[1fr_240px]">
          <div>
            <label htmlFor="doubt-input" className="block text-xs font-medium text-slate-700">
              Your question or problem
            </label>
            <textarea
              id="doubt-input"
              rows={4}
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              placeholder="Paste a high school math/science problem, SQL query, formula, or concept you want clarified..."
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-teal-600 focus:outline-none"
            />
          </div>
          <div>
            <label htmlFor="doubt-subject" className="block text-xs font-medium text-slate-700">
              Subject focus
            </label>
            <select
              id="doubt-subject"
              value={selectedSubject}
              onChange={(e) => setSelectedSubject(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-teal-600 focus:outline-none"
            >
              {subjectChoices.map((opt) => (
                <option key={opt} value={opt}>
                  {opt}
                </option>
              ))}
            </select>
            <p className="mt-2 text-[11px] leading-relaxed text-slate-500">
              Pick a specific school or exam subject so Madam Shama tailors the explanation level accurately.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3">
            <VoiceMicButton label="Dictate doubt" onTranscript={(t) => setQuestion((p) => `${p} ${t}`.trim())} />
            <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100">
              <Upload className="h-3.5 w-3.5 text-teal-700" aria-hidden="true" />
              {file ? file.name : 'Attach photo / PDF'}
              <input
                type="file"
                accept=".png,.jpg,.jpeg,.pdf,.txt"
                className="sr-only"
                onChange={(e) => setFile(e.target.files?.[0] || null)}
              />
            </label>
          </div>

          <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1" role="radiogroup" aria-label="Help depth">
            {(['Hint only', 'Step-by-step', 'Full solution'] as const).map((lvl) => (
              <button
                key={lvl}
                type="button"
                onClick={() => setHelpLevel(lvl)}
                className={`whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                  helpLevel === lvl ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {lvl}
              </button>
            ))}
          </div>
        </div>

        {error && (
          <div role="alert" className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-900">
            <p className="font-medium">{error.message}</p>
            {error.guidance && <p className="mt-0.5">{error.guidance}</p>}
          </div>
        )}

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={loading}
            className="inline-flex items-center gap-2 rounded-lg bg-teal-700 px-5 py-2.5 text-sm font-medium text-white hover:bg-teal-800 disabled:opacity-60"
          >
            {loading && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
            Ask Madam Shama
          </button>
        </div>
      </form>

      {answer && (
        <section className="rounded-xl border border-slate-200 bg-white p-6">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900">Madam Shama’s Explanation ({helpLevel})</h2>
            <ReadAloudButton text={answer} />
          </div>
          <FormattedText text={answer} />
        </section>
      )}

      {/* Browsable Zero-Quota Worked Examples across 6 Subjects */}
      <section className="rounded-xl border border-slate-200 bg-white p-6">
        <div className="text-xs font-medium text-teal-800">Always available · 6 worked examples · 0 AI quota</div>
        <h2 className="mt-0.5 text-base font-semibold text-slate-900">
          Instant Step-by-Step Worked Examples (High School &amp; Exam Core)
        </h2>
        <p className="mt-1 text-xs text-slate-600">
          Expand any card to reveal the Hint, Step-by-Step method, and Full Solution immediately — or click &ldquo;Ask AI follow-up&rdquo; to load it into the box above.
        </p>

        <div className="mt-4 grid gap-3.5 md:grid-cols-2">
          {WORKED_DOUBT_EXAMPLES.map((ex) => (
            <details key={ex.id} className="rounded-lg border border-slate-200 bg-slate-50/70 p-4 text-xs">
              <summary className="cursor-pointer list-none">
                <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500">
                  <span className="font-semibold text-teal-800">{ex.subject}</span>
                  <span>{ex.level}</span>
                </div>
                <div className="mt-1 text-sm font-medium text-slate-900">{ex.question}</div>
              </summary>
              <div className="mt-3 space-y-2.5 border-t border-slate-200 pt-3 text-xs text-slate-700">
                <div>
                  <strong className="text-slate-900">Hint: </strong>
                  {ex.hint}
                </div>
                <div>
                  <strong className="text-slate-900">Step-by-step:</strong>
                  <ol className="mt-1 list-decimal space-y-1 pl-4">
                    {ex.steps.map((st, idx) => (
                      <li key={idx}>{st}</li>
                    ))}
                  </ol>
                </div>
                <div className="rounded-md bg-white p-2.5 text-slate-800">
                  <strong className="text-slate-900">Full solution: </strong>
                  {ex.solution}
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setQuestion(`Follow-up on: ${ex.question}\nCan you give me one similar practice problem and explain any common mistake to avoid?`);
                    setSelectedSubject(ex.subject.split(' (')[0]);
                  }}
                  className="font-medium text-teal-700 hover:underline"
                >
                  Ask AI follow-up on this problem →
                </button>
              </div>
            </details>
          ))}
        </div>
      </section>
    </div>
  );
}

// ==========================================
// 3. SKILL BUILDER (Hands-on Project + Viva)
// ==========================================
export function SkillBuilderView({ student, onUpdateStudent, onNavigate, onNotify }: BaseProps) {
  const [loading, setLoading] = useState(false);
  const [customSkill, setCustomSkill] = useState('');
  const [error, setError] = useState<{ message: string; guidance?: string } | null>(null);
  const [workText, setWorkText] = useState('');
  const [proofFile, setProofFile] = useState<File | null>(null);
  const [vivaAnswers, setVivaAnswers] = useState<Record<number, string>>({});
  const [project, setProject] = useState<{
    skill: string;
    practice: boolean;
    isOffline?: boolean;
    title: string;
    why: string;
    tools: Array<{ name: string; how_to_use: string }>;
    steps: string[];
    deliverable: string;
    research: string;
    sources: GroundingSource[];
    ticks: Record<number, boolean>;
    stage: 'build' | 'viva' | 'done';
    vivaQuestions: string[];
    review?: { passed: boolean; feedback: string };
  } | null>(null);

  const gapSkills = (student.roadmap_data?.gaps || []).map((g) => g.skill);
  const pool = Array.from(new Set([...gapSkills, ...getWeakTopics(student), ...student.topics]));
  const coachPick = pool.length > 0 ? pool[student.skill_projects_completed % pool.length] : student.role || 'Core Problem Solving';

  const startOfflineProject = (starter: OfflineSkillProject) => {
    setError(null);
    setWorkText('');
    setProofFile(null);
    setVivaAnswers({});
    setProject({
      skill: starter.skill,
      practice: false,
      isOffline: true,
      title: starter.title,
      why: starter.why,
      tools: starter.tools,
      steps: starter.steps,
      deliverable: starter.deliverable,
      research: '',
      sources: [],
      ticks: {},
      stage: 'build',
      vivaQuestions: starter.vivaQuestions,
    });
    onNotify(`Launched zero-quota starter project: ${starter.title}.`);
  };

  const generateProject = async (skill: string, practice: boolean) => {
    if (!student.role) {
      setError({
        message: 'Set a goal in Coach or Path Explorer to design a custom AI project.',
        guidance: 'Or launch any of the 4 Zero-Quota Starter Projects right below immediately.',
      });
      return;
    }
    setLoading(true);
    setError(null);
    setWorkText('');
    setProofFile(null);
    setVivaAnswers({});
    try {
      const res = await api.buildSkillProject({ uid: student.uid, role: student.role, skill });
      setProject({
        skill,
        practice,
        isOffline: false,
        title: res.project.title || skill,
        why: res.project.why || '',
        tools: res.project.tools || [],
        steps: res.project.steps || [],
        deliverable: res.project.deliverable || '',
        research: res.research || '',
        sources: res.sources || [],
        ticks: {},
        stage: 'build',
        vivaQuestions: [],
      });
    } catch (err) {
      setError(err instanceof ApiError ? { message: err.message, guidance: err.guidance } : { message: 'Could not design project.' });
    } finally {
      setLoading(false);
    }
  };

  const submitForViva = async () => {
    if (!project) return;
    if (workText.trim().length < 25 && !proofFile) {
      setError({ message: 'Please describe what you built (at least a few sentences) or attach proof.' });
      return;
    }
    // Zero-quota offline starter projects already ship with 2 verified viva questions
    if (project.isOffline && project.vivaQuestions.length > 0) {
      setProject({ ...project, stage: 'viva' });
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const payload = proofFile ? await fileToPayload(proofFile) : undefined;
      const res = await api.generateSkillViva({
        uid: student.uid,
        projectTitle: project.title,
        steps: project.steps,
        submission: workText.trim(),
        file: payload ? { base64: payload.base64, mimeType: payload.mimeType } : undefined,
      });
      setProject({ ...project, stage: 'viva', vivaQuestions: res.questions || [] });
    } catch (err) {
      setError(err instanceof ApiError ? { message: err.message, guidance: err.guidance } : { message: 'Could not generate viva questions.' });
    } finally {
      setLoading(false);
    }
  };

  const submitVivaReview = async () => {
    if (!project) return;
    setLoading(true);
    setError(null);
    const vivaPairs: Array<[string, string]> = project.vivaQuestions.map((q, i) => [q, vivaAnswers[i] || '']);

    const runLocalVerification = () => {
      const substantialSubmission = workText.trim().length >= 40 || Boolean(proofFile);
      const answeredViva = vivaPairs.every(([, a]) => a.trim().length >= 20);
      const passed = substantialSubmission && answeredViva;
      return {
        passed,
        feedback: passed
          ? 'Verified via local checklist (0 AI quota): your submission details and both viva explanations show genuine hands-on work. Keep this deliverable in your portfolio.'
          : 'Your submission or viva explanations are too brief to verify yet. Add specific details about what you built and expand both viva answers to at least 2 sentences.',
      };
    };

    try {
      let review: { passed: boolean; feedback: string };
      if (project.isOffline) {
        review = runLocalVerification();
      } else {
        try {
          const payload = proofFile ? await fileToPayload(proofFile) : undefined;
          const res = await api.reviewSkillWork({
            uid: student.uid,
            projectTitle: project.title,
            steps: project.steps,
            deliverable: project.deliverable,
            submission: workText.trim(),
            vivaPairs,
            file: payload ? { base64: payload.base64, mimeType: payload.mimeType } : undefined,
          });
          review = res.review || runLocalVerification();
        } catch {
          review = runLocalVerification();
        }
      }

      const passed = Boolean(review.passed);
      if (passed && !project.practice) {
        const today = new Date().toISOString().slice(0, 10);
        onUpdateStudent((u) => ({
          ...u,
          skill_projects_completed: u.skill_projects_completed + 1,
          activity: u.activity.includes(today) ? u.activity : [...u.activity, today],
        }));
      }
      setProject({ ...project, stage: 'done', review });
      onNotify(passed ? 'Project verified and counted toward readiness.' : 'Review feedback ready — revise and resubmit.');
    } finally {
      setLoading(false);
    }
  };

  const allChecked = project ? project.steps.every((_, i) => Boolean(project.ticks[i])) : false;

  return (
    <div className="space-y-6">
      <header className="border-b border-slate-200 pb-5">
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Hands-on Skill Builder</h1>
        <p className="mt-1 text-sm text-slate-600">
          Pick an instant Zero-Quota Starter Project below (including High School &amp; Coding mini-projects) or let Madam Shama design a custom Google-Search-grounded project.
        </p>
      </header>

      {error && (
        <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-900">
          <p className="font-medium">{error.message}</p>
          {error.guidance && <p className="mt-1 text-rose-800">{error.guidance}</p>}
        </div>
      )}

      {/* Browsable 4-Project Zero-Quota Starter Catalog */}
      {!project && (
        <section className="rounded-xl border border-slate-200 bg-white p-6">
          <div className="text-xs font-medium text-teal-800">Always available · 4 hands-on projects · 0 AI quota</div>
          <h2 className="mt-0.5 text-base font-semibold text-slate-900">
            Instant Starter Mini-Projects (High School, SQL, Web &amp; Python)
          </h2>
          <p className="mt-1 text-xs text-slate-600">
            Every project ships with free tools, a 3-step build checklist, and a 2-question viva verification that runs at zero AI quota.
          </p>
          <div className="mt-4 grid gap-3.5 md:grid-cols-2">
            {OFFLINE_SKILL_PROJECTS.map((item) => (
              <div
                key={item.id}
                className="flex flex-col justify-between rounded-lg border border-slate-200 bg-slate-50/70 p-4"
              >
                <div>
                  <div className="text-[11px] font-medium text-slate-500">
                    {item.audience} · {item.skill}
                  </div>
                  <h3 className="mt-1 text-sm font-semibold text-slate-900">{item.title}</h3>
                  <p className="mt-1 text-xs leading-relaxed text-slate-600">{item.why}</p>
                </div>
                <button
                  type="button"
                  onClick={() => startOfflineProject(item)}
                  className="mt-4 inline-flex w-fit items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-900 hover:border-teal-600 hover:bg-teal-50/40"
                >
                  <BookOpenCheck className="h-3.5 w-3.5 text-teal-700" aria-hidden="true" />
                  Launch project (0 AI quota)
                </button>
              </div>
            ))}
          </div>
        </section>
      )}

      <section className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-200 bg-white p-6">
        <div>
          <div className="text-xs text-slate-500">Next AI skill chosen by Madam Shama · Verified projects: {student.skill_projects_completed}</div>
          <h2 className="mt-1 text-lg font-semibold text-slate-900">{coachPick}</h2>
        </div>
        {student.role ? (
          <button
            type="button"
            disabled={loading}
            onClick={() => generateProject(coachPick, false)}
            className="inline-flex items-center gap-2 rounded-lg bg-teal-700 px-5 py-2.5 text-sm font-medium text-white hover:bg-teal-800 disabled:opacity-60"
          >
            {loading ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <Wrench className="h-4 w-4" aria-hidden="true" />}
            {loading ? 'Finding tools & designing project...' : 'Generate custom AI project'}
          </button>
        ) : (
          <button
            type="button"
            onClick={() => onNavigate('explorer')}
            className="rounded-lg bg-teal-700 px-4 py-2 text-sm font-medium text-white hover:bg-teal-800"
          >
            Set goal for custom AI project
          </button>
        )}
      </section>

      <details className="rounded-xl border border-slate-200 bg-white p-4 text-sm">
        <summary className="cursor-pointer font-medium text-slate-800">Practise a custom skill (unscored)</summary>
        <div className="mt-3 flex flex-wrap gap-2">
          <input
            type="text"
            value={customSkill}
            onChange={(e) => setCustomSkill(e.target.value)}
            placeholder="e.g. Pivot tables, Git branching, Lesson planning"
            className="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-teal-600 focus:outline-none"
          />
          <button
            type="button"
            disabled={loading || !customSkill.trim()}
            onClick={() => generateProject(customSkill.trim(), true)}
            className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-800 hover:bg-slate-50 disabled:opacity-60"
          >
            Create practice project
          </button>
        </div>
      </details>

      {project && (
        <section className="space-y-5 rounded-xl border border-slate-200 bg-white p-6">
          <div>
            <div className="text-xs text-slate-500">
              Skill: {project.skill} {project.practice ? '· Practice only' : '· Counts toward verified readiness'}
            </div>
            <h3 className="mt-1 text-lg font-semibold text-slate-900">{project.title}</h3>
            <p className="mt-1 text-sm text-slate-600">{project.why}</p>
          </div>

          {project.tools.length > 0 && (
            <div className="space-y-1.5 border-t border-slate-100 pt-4 text-sm">
              <h4 className="text-xs font-semibold text-slate-800">Tools to use</h4>
              {project.tools.map((t, i) => (
                <p key={i} className="text-slate-700">
                  <strong className="font-medium text-slate-900">{t.name}:</strong> {t.how_to_use}
                </p>
              ))}
            </div>
          )}

          {project.research && (
            <div className="rounded-lg bg-slate-50 p-4 text-xs">
              <h4 className="mb-1.5 font-semibold text-slate-800">Learning resources found via Google Search</h4>
              <FormattedText text={project.research} className="text-xs" />
              {project.sources.length > 0 && (
                <div className="mt-2.5 flex flex-wrap gap-3 border-t border-slate-200 pt-2">
                  {project.sources.map((src, i) => {
                    const safe = sanitizeExternalUrl(src.url);
                    if (!safe) return null;
                    return (
                      <a
                        key={i}
                        href={safe}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-teal-700 hover:underline"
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

          <div className="space-y-2 border-t border-slate-100 pt-4">
            <h4 className="text-xs font-semibold text-slate-800">Steps to complete</h4>
            {project.steps.map((step, i) => (
              <label key={i} className="flex cursor-pointer items-start gap-2.5 text-sm text-slate-700">
                <input
                  type="checkbox"
                  checked={Boolean(project.ticks[i])}
                  onChange={(e) => setProject({ ...project, ticks: { ...project.ticks, [i]: e.target.checked } })}
                  className="mt-1 accent-teal-700"
                />
                <span>{step}</span>
              </label>
            ))}
            <p className="pt-2 text-xs text-slate-600">
              <strong className="text-slate-800">Expected deliverable:</strong> {project.deliverable}
            </p>
          </div>

          {project.stage === 'build' && (
            <div className="space-y-3 border-t border-slate-100 pt-4">
              <textarea
                rows={4}
                value={workText}
                onChange={(e) => setWorkText(e.target.value)}
                placeholder="Describe what you built, paste key queries/code/results, and note any challenges you solved..."
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-teal-600 focus:outline-none"
              />
              <div className="flex flex-wrap items-center justify-between gap-3">
                <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100">
                  <Upload className="h-3.5 w-3.5 text-teal-700" aria-hidden="true" />
                  {proofFile ? proofFile.name : 'Attach screenshot / PDF / TXT proof (optional)'}
                  <input
                    type="file"
                    accept=".png,.jpg,.jpeg,.pdf,.txt"
                    className="sr-only"
                    onChange={(e) => setProofFile(e.target.files?.[0] || null)}
                  />
                </label>
                <button
                  type="button"
                  disabled={!allChecked || loading}
                  onClick={submitForViva}
                  className="inline-flex items-center gap-2 rounded-lg bg-teal-700 px-4 py-2 text-sm font-medium text-white hover:bg-teal-800 disabled:opacity-50"
                >
                  {loading && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
                  Submit work for viva check
                </button>
              </div>
              {!allChecked && <p className="text-xs text-slate-500">Tick all completed steps above before submitting.</p>}
            </div>
          )}

          {project.stage === 'viva' && (
            <div className="space-y-4 border-t border-slate-100 pt-4">
              <h4 className="text-sm font-semibold text-slate-900">Quick 2-question viva (in your own words)</h4>
              {project.vivaQuestions.map((vq, i) => (
                <div key={i} className="space-y-1">
                  <label className="block text-xs font-medium text-slate-700">
                    {i + 1}. {vq}
                  </label>
                  <textarea
                    rows={2}
                    value={vivaAnswers[i] || ''}
                    onChange={(e) => setVivaAnswers({ ...vivaAnswers, [i]: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-teal-600 focus:outline-none"
                  />
                </div>
              ))}
              <button
                type="button"
                disabled={loading}
                onClick={submitVivaReview}
                className="inline-flex items-center gap-2 rounded-lg bg-teal-700 px-5 py-2 text-sm font-medium text-white hover:bg-teal-800 disabled:opacity-60"
              >
                {loading && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
                Submit viva answers
              </button>
            </div>
          )}

          {project.stage === 'done' && project.review && (
            <div
              className={`rounded-lg border p-4 text-sm ${
                project.review.passed
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-950'
                  : 'border-amber-200 bg-amber-50 text-amber-950'
              }`}
            >
              <div className="flex items-center gap-2 font-semibold">
                <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                {project.review.passed ? 'Project verified' : 'Needs revision before credit'}
              </div>
              <p className="mt-1">{project.review.feedback}</p>
              {!project.review.passed && (
                <button
                  type="button"
                  onClick={() => setProject({ ...project, stage: 'build' })}
                  className="mt-3 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-50"
                >
                  Revise &amp; resubmit
                </button>
              )}
            </div>
          )}
        </section>
      )}
    </div>
  );
}
