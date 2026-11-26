import React, { useEffect, useState } from 'react';
import type { AppMode, MockQuestion, QuizQuestion, StudentData, SyllabusSubject } from '../types';
import { api, ApiError, fileToPayload } from '../services/api';
import {
  computePaperMinutes,
  formatRelativeReaction,
  getWeakTopics,
  pickNextSyllabusScope,
  recentAverage,
  sanitizeExternalUrl,
  validateMcq,
} from '../utils/readiness';
import { FormattedText, VoiceMicButton } from './VoiceControls';
import {
  BookOpen,
  CheckCircle2,
  Clock,
  ExternalLink,
  Flag,
  Loader2,
  Play,
  Search,
  ShieldAlert,
  Trash2,
  Upload,
} from 'lucide-react';

interface CommonViewProps {
  student: StudentData;
  onUpdateStudent: (updater: (prev: StudentData) => StudentData) => void;
  onNavigate: (mode: AppMode) => void;
  onNotify: (msg: string) => void;
}

function GoalRequired({ title, onNavigate }: { title: string; onNavigate: (mode: AppMode) => void }) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-6">
      <h1 className="text-xl font-semibold text-slate-900">{title}</h1>
      <p className="mt-2 text-sm text-slate-600">
        Choose a goal in <strong>Coach</strong> or <strong>Path Explorer</strong> first so Madam Shama can tailor your practice.
      </p>
      <div className="mt-4 flex gap-3">
        <button
          type="button"
          onClick={() => onNavigate('explorer')}
          className="rounded-lg bg-teal-700 px-4 py-2 text-sm font-medium text-white hover:bg-teal-800"
        >
          Open Path Explorer
        </button>
        <button
          type="button"
          onClick={() => onNavigate('coach')}
          className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-800 hover:bg-slate-50"
        >
          Open Coach
        </button>
      </div>
    </div>
  );
}

// ==========================================
// 1. RAPID QUIZ
// ==========================================
export function RapidQuizView({
  student,
  onUpdateStudent,
  onNavigate,
  onNotify,
  prefilledQuiz,
  onConsumePrefilled,
}: CommonViewProps & {
  prefilledQuiz: QuizQuestion[] | null;
  onConsumePrefilled: () => void;
}) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<{ message: string; guidance?: string } | null>(null);
  const [quiz, setQuiz] = useState<{
    topic: string;
    questions: QuizQuestion[];
    dropped: number;
    picks: Record<number, string>;
    result?: { pct: number; reaction: string; details: Array<{ q: QuizQuestion; picked: string; ok: boolean }> };
  } | null>(null);

  useEffect(() => {
    if (prefilledQuiz && prefilledQuiz.length > 0) {
      setQuiz({ topic: 'Library Notes', questions: prefilledQuiz, dropped: 0, picks: {} });
      onConsumePrefilled();
    }
  }, [prefilledQuiz, onConsumePrefilled]);

  if (!student.role) return <GoalRequired title="Rapid Quiz" onNavigate={onNavigate} />;

  const weak = getWeakTopics(student);
  const allUnits = student.syllabi.flatMap((s) => s.units.map((u) => u.unit));
  const topicPool = allUnits.length > 0 ? allUnits : student.topics.length > 0 ? student.topics : ['Core fundamentals'];
  const nextTopic = weak[0] || topicPool[student.quiz_scores.length % topicPool.length];
  const avgScore = recentAverage(student.quiz_scores);
  const nextDiff = student.quiz_scores.length === 0 || avgScore < 50 ? 'easy to medium' : avgScore < 80 ? 'medium' : 'hard';

  const startQuiz = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.generateQuiz({
        uid: student.uid,
        role: student.role,
        topic: nextTopic,
        difficulty: nextDiff,
      });
      const valid = (res.questions || [])
        .map((q) => validateMcq(q))
        .filter((q): q is QuizQuestion => Boolean(q));
      if (valid.length < 3) {
        setError({ message: 'Could not generate a clean 5-question quiz. Please try again.' });
        return;
      }
      setQuiz({ topic: nextTopic, questions: valid, dropped: res.dropped || 0, picks: {} });
    } catch (err) {
      setError(err instanceof ApiError ? { message: err.message, guidance: err.guidance } : { message: 'Could not start quiz.' });
    } finally {
      setLoading(false);
    }
  };

  const submitQuiz = (e: React.FormEvent) => {
    e.preventDefault();
    if (!quiz) return;
    const details = quiz.questions.map((q, idx) => {
      const picked = quiz.picks[idx] || '';
      const ok = Boolean(picked) && picked.trim().toUpperCase().slice(0, 1) === q.answer.trim().toUpperCase().slice(0, 1);
      return { q, picked, ok };
    });
    const pct = Math.round((100 * details.filter((d) => d.ok).length) / details.length);
    const prev = student.quiz_scores.length ? student.quiz_scores[student.quiz_scores.length - 1] : null;
    const reaction = formatRelativeReaction('quiz', pct, prev);
    const today = new Date().toISOString().slice(0, 10);

    onUpdateStudent((s) => {
      const stats = { ...s.topic_stats };
      for (const d of details) {
        const key = quiz.topic !== 'Library Notes' ? quiz.topic : d.q.topic || 'General';
        const cur = stats[key] || [0, 0];
        stats[key] = [cur[0] + (d.ok ? 1 : 0), cur[1] + 1];
      }
      return {
        ...s,
        quiz_scores: [...s.quiz_scores, pct].slice(-100),
        topic_stats: stats,
        activity: s.activity.includes(today) ? s.activity : [...s.activity, today],
      };
    });

    setQuiz({ ...quiz, result: { pct, reaction, details } });
    onNotify(`Rapid Quiz complete: ${pct}%`);
  };

  const report = async (q: QuizQuestion) => {
    await api
      .reportQuestion({
        uid: student.uid,
        kind: 'quiz',
        role: student.role,
        question: q.question,
        options: q.options,
        answer: q.answer,
      })
      .then(() => onNotify('Reported to mentors for review.'))
      .catch(() => onNotify('Could not send report.'));
  };

  return (
    <div className="space-y-6">
      <header className="border-b border-slate-200 pb-5">
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Rapid Quiz</h1>
        <p className="mt-1 text-sm text-slate-600">
          Short 5-question drills chosen automatically by Madam Shama to strengthen your weakest topic first.
        </p>
      </header>

      {error && (
        <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-900">
          <p className="font-medium">{error.message}</p>
          {error.guidance && <p className="mt-1">{error.guidance}</p>}
        </div>
      )}

      {!quiz && (
        <section className="rounded-xl border border-slate-200 bg-white p-6">
          <p className="text-sm text-slate-700">
            Madam Shama selected <strong className="text-slate-900">{nextTopic}</strong> ({nextDiff} level) because it is{' '}
            {weak[0] === nextTopic ? 'your lowest-accuracy topic right now' : 'the next unit in your plan'}.
          </p>
          <button
            type="button"
            disabled={loading}
            onClick={startQuiz}
            className="mt-4 inline-flex items-center gap-2 rounded-lg bg-teal-700 px-5 py-2.5 text-sm font-medium text-white hover:bg-teal-800 disabled:opacity-60"
          >
            {loading ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <Play className="h-4 w-4" aria-hidden="true" />}
            {loading ? 'Preparing & cross-checking questions...' : 'Start 5-question quiz'}
          </button>
        </section>
      )}

      {quiz && !quiz.result && (
        <form onSubmit={submitQuiz} className="space-y-5 rounded-xl border border-slate-200 bg-white p-6">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Topic: {quiz.topic}</span>
            <span>{quiz.questions.length} questions</span>
          </div>
          {quiz.questions.map((q, idx) => (
            <fieldset key={idx} className="space-y-2 border-b border-slate-100 pb-5 last:border-b-0">
              <legend className="text-sm font-medium text-slate-900">
                Q{idx + 1}. {q.question}
              </legend>
              <div className="space-y-1.5">
                {q.options.map((opt) => (
                  <label key={opt} className="flex cursor-pointer items-start gap-2.5 rounded-lg p-2 text-sm text-slate-700 hover:bg-slate-50">
                    <input
                      type="radio"
                      name={`rq-${idx}`}
                      value={opt}
                      checked={quiz.picks[idx] === opt}
                      onChange={() => setQuiz({ ...quiz, picks: { ...quiz.picks, [idx]: opt } })}
                      className="mt-0.5 accent-teal-700"
                    />
                    <span>{opt}</span>
                  </label>
                ))}
              </div>
            </fieldset>
          ))}
          <div className="flex justify-end gap-3">
            <button type="button" onClick={() => setQuiz(null)} className="rounded-lg border border-slate-300 px-4 py-2 text-sm text-slate-700">
              Cancel
            </button>
            <button type="submit" className="rounded-lg bg-teal-700 px-5 py-2 text-sm font-medium text-white hover:bg-teal-800">
              Submit quiz
            </button>
          </div>
        </form>
      )}

      {quiz?.result && (
        <section className="space-y-5 rounded-xl border border-slate-200 bg-white p-6">
          <div className="flex flex-wrap items-baseline justify-between gap-4 border-b border-slate-100 pb-4">
            <div>
              <div className="text-xs text-slate-500">Quiz score ({quiz.topic})</div>
              <div className="font-mono-num text-3xl font-semibold text-slate-900">{quiz.result.pct}%</div>
              {quiz.result.reaction && <p className="mt-1 text-sm text-teal-800">{quiz.result.reaction}</p>}
            </div>
            <button
              type="button"
              onClick={() => setQuiz(null)}
              className="rounded-lg bg-teal-700 px-4 py-2 text-sm font-medium text-white hover:bg-teal-800"
            >
              Next quiz
            </button>
          </div>
          <div className="space-y-3">
            {quiz.result.details.map((d, idx) => (
              <details key={idx} className="rounded-lg border border-slate-200 p-3 text-sm" open={!d.ok}>
                <summary className="flex cursor-pointer items-center gap-2 font-medium text-slate-900">
                  {d.ok ? (
                    <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" aria-hidden="true" />
                  ) : (
                    <ShieldAlert className="h-4 w-4 shrink-0 text-rose-600" aria-hidden="true" />
                  )}
                  {d.q.question}
                </summary>
                <div className="mt-2 space-y-1 border-t border-slate-100 pt-2 text-xs text-slate-600">
                  <p>Your answer: {d.picked || 'Not answered'}</p>
                  <p>
                    Correct: <strong className="text-slate-900">{d.q.answer}</strong>
                  </p>
                  <p>{d.q.explanation}</p>
                  <button
                    type="button"
                    onClick={() => report(d.q)}
                    className="mt-1.5 inline-flex items-center gap-1 text-slate-500 hover:text-rose-700"
                  >
                    <Flag className="h-3 w-3" aria-hidden="true" />
                    Report question
                  </button>
                </div>
              </details>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

// ==========================================
// 2. TIMED MOCK PAPER
// ==========================================
const GRACE_MS = 60_000;

function currentIsoWeek(): string {
  const now = new Date();
  const oneJan = new Date(now.getFullYear(), 0, 1);
  const week = Math.ceil(((now.getTime() - oneJan.getTime()) / 86400000 + oneJan.getDay() + 1) / 7);
  return `${now.getFullYear()}-W${week}`;
}

export function MockPaperView({ student, onUpdateStudent, onNavigate, onNotify }: CommonViewProps) {
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<{ message: string; guidance?: string } | null>(null);
  const [answers, setAnswers] = useState<Record<number, string>>({});
  const [secondsLeft, setSecondsLeft] = useState(0);
  const [finished, setFinished] = useState<{
    got: number;
    max: number;
    pct: number;
    counted: boolean;
    waived: boolean;
    late: boolean;
    analysis: string;
    reaction: string;
    rows: Array<{ q: MockQuestion; a: string; got: number; max: number; fb: string }>;
  } | null>(null);

  const activeExam = student.active_exam;

  useEffect(() => {
    if (!activeExam) return;
    const tick = () => setSecondsLeft(Math.max(0, Math.floor((activeExam.endTimeMs - Date.now()) / 1000)));
    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, [activeExam]);

  if (!student.role) return <GoalRequired title="Timed Mock Paper" onNavigate={onNavigate} />;

  const scope = pickNextSyllabusScope(student.syllabi, student.subject_papers, student.topic_stats);
  const avgMock = recentAverage(student.mock_scores);
  const baseCount = student.mock_scores.length === 0 || avgMock < 50 ? 8 : avgMock < 75 ? 10 : 12;
  const questionCount = scope.label?.startsWith('All') ? baseCount + 3 : baseCount;
  const difficulty = student.mock_scores.length === 0 || avgMock < 50 ? 'easy to medium' : avgMock < 75 ? 'medium' : 'hard';
  const weak = getWeakTopics(student).slice(0, 2);

  const startExam = async () => {
    setLoading(true);
    setError(null);
    setFinished(null);
    try {
      const scopeText =
        scope.subjects.length > 0
          ? scope.subjects
              .map((s) => `[${s.subject}] ${s.units.map((u) => `${u.unit} (${u.topics.join(', ')})`).join('; ')}`)
              .join(' | ')
          : student.topics.join(', ') || student.role;

      const res = await api.generateMockPaper({
        uid: student.uid,
        role: student.role,
        count: questionCount,
        difficulty,
        scopeText,
        weakTopics: weak,
      });

      const valid: MockQuestion[] = [];
      for (const raw of res.questions || []) {
        if (!raw || !raw.question) continue;
        const type = raw.type === 'short' ? 'short' : raw.options ? 'mcq' : 'short';
        if (type === 'mcq') {
          const v = validateMcq(raw);
          if (v) valid.push({ ...v, type: 'mcq', marks: Number(raw.marks) || 1 });
        } else {
          valid.push({
            type: 'short',
            topic: raw.topic || 'General',
            question: raw.question,
            model_answer: raw.model_answer || '',
            marks: Number(raw.marks) || 2,
          });
        }
      }

      if (valid.length < 3) {
        setError({ message: 'Could not generate a valid mock paper right now. Please try again.' });
        return;
      }

      const minutes = computePaperMinutes(valid);
      const endTimeMs = Date.now() + minutes * 60_000;
      setAnswers({});
      onUpdateStudent((prev) => ({
        ...prev,
        active_exam: { id: Date.now(), qs: valid, endTimeMs, minutes, subject: scope.label, dropped: res.dropped || 0 },
      }));
    } catch (err) {
      setError(err instanceof ApiError ? { message: err.message, guidance: err.guidance } : { message: 'Could not start mock paper.' });
    } finally {
      setLoading(false);
    }
  };

  const submitExam = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeExam) return;
    setSubmitting(true);
    setError(null);

    const now = Date.now();
    const late = now > activeExam.endTimeMs;
    const counted = now <= activeExam.endTimeMs + GRACE_MS;

    const rows: Array<{ q: MockQuestion; a: string; got: number; max: number; fb: string }> = [];
    const shorts: Array<{ id: number; question: string; model_answer: string; student_answer: string; max_marks: number }> = [];

    activeExam.qs.forEach((q, idx) => {
      const ans = (answers[idx] || '').trim();
      const mx = Number(q.marks) || 1;
      if (q.type === 'mcq') {
        const ok = Boolean(ans) && ans.toUpperCase().slice(0, 1) === String(q.answer || '').toUpperCase().slice(0, 1);
        rows.push({ q, a: ans, got: ok ? mx : 0, max: mx, fb: ok ? 'Correct.' : `Correct answer: ${q.answer}` });
      } else {
        rows.push({ q, a: ans, got: 0, max: mx, fb: ans ? '' : 'No answer provided.' });
        if (ans) {
          shorts.push({ id: idx, question: q.question, model_answer: q.model_answer || '', student_answer: ans, max_marks: mx });
        }
      }
    });

    let analysis = 'Review your question-by-question marks below.';
    try {
      const prelimGot = rows.reduce((s, r) => s + r.got, 0);
      const maxTotal = rows.reduce((s, r) => s + r.max, 0);
      const summaryDraft = rows.map((r) => `${r.q.topic}: ${r.got}/${r.max}`).join('; ');
      const res = await api.gradeMock({
        uid: student.uid,
        role: student.role,
        shorts,
        summary: summaryDraft,
        pct: maxTotal > 0 ? Math.round((100 * prelimGot) / maxTotal) : 0,
      });
      for (const g of res.grades || []) {
        const row = rows[g.id];
        if (row) {
          row.got = Math.max(0, Math.min(row.max, Number(g.awarded) || 0));
          row.fb = g.feedback || row.fb;
        }
      }
      if (res.analysis) analysis = res.analysis;
    } catch {
      // keep MCQ grading even if short-answer grading fails
    }

    const got = rows.reduce((s, r) => s + r.got, 0);
    const max = rows.reduce((s, r) => s + r.max, 0);
    const pct = max > 0 ? Math.round((100 * got) / max) : 0;

    const wk = currentIsoWeek();
    const canFreePass = !counted && (student.passes.week !== wk || student.passes.used < 1);
    const waived = !counted && canFreePass;
    const recordedScore = counted ? pct : 0;
    const prevScore = student.mock_scores.length ? student.mock_scores[student.mock_scores.length - 1] : null;
    const reaction = waived
      ? 'Used your one weekly free pass for a late submission, so this attempt was not recorded as 0.'
      : formatRelativeReaction('mock paper', recordedScore, prevScore);

    const today = new Date().toISOString().slice(0, 10);
    onUpdateStudent((prev) => {
      const stats = { ...prev.topic_stats };
      if (counted) {
        for (const r of rows) {
          const cur = stats[r.q.topic || 'General'] || [0, 0];
          stats[r.q.topic || 'General'] = [cur[0] + (r.got >= 0.6 * r.max ? 1 : 0), cur[1] + 1];
        }
      }
      const nextPasses = waived ? { week: wk, used: prev.passes.week === wk ? prev.passes.used + 1 : 1 } : prev.passes;
      const nextSubPapers = { ...prev.subject_papers };
      if (counted && activeExam.subject) {
        const key = activeExam.subject.startsWith('All') ? '__mixed' : activeExam.subject;
        nextSubPapers[key] = (nextSubPapers[key] || 0) + 1;
      }
      return {
        ...prev,
        active_exam: null,
        passes: nextPasses,
        topic_stats: stats,
        subject_papers: nextSubPapers,
        mock_scores: waived ? prev.mock_scores : [...prev.mock_scores, recordedScore].slice(-100),
        activity: prev.activity.includes(today) ? prev.activity : [...prev.activity, today],
      };
    });

    setFinished({ got, max, pct, counted, waived, late, analysis, reaction, rows });
    setSubmitting(false);
    onNotify(`Mock paper marked: ${pct}%`);
  };

  const mins = Math.floor(secondsLeft / 60);
  const secs = secondsLeft % 60;

  return (
    <div className="space-y-6">
      <header className="border-b border-slate-200 pb-5">
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Timed Mock Paper</h1>
        <p className="mt-1 text-sm text-slate-600">
          Coach-timed practice exam combining multiple-choice and written questions. One weekly free pass protects against dropped connections.
        </p>
      </header>

      {error && (
        <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-900">
          <p className="font-medium">{error.message}</p>
          {error.guidance && <p className="mt-1">{error.guidance}</p>}
        </div>
      )}

      {!activeExam && !finished && (
        <section className="rounded-xl border border-slate-200 bg-white p-6">
          <h2 className="text-base font-semibold text-slate-900">Paper set by Madam Shama</h2>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-slate-600">
            <strong>{questionCount} questions</strong> ({difficulty} level · ~70% MCQ, ~30% written)
            {scope.label ? ` · Scope: ${scope.label}` : ''}
            {weak.length > 0 ? ` · Extra weight on ${weak.join(', ')}` : ''}. Time is calculated automatically and cannot be altered once started.
          </p>
          <button
            type="button"
            disabled={loading}
            onClick={startExam}
            className="mt-5 inline-flex items-center gap-2 rounded-lg bg-teal-700 px-5 py-2.5 text-sm font-medium text-white hover:bg-teal-800 disabled:opacity-60"
          >
            {loading ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <Play className="h-4 w-4" aria-hidden="true" />}
            {loading ? 'Setting & verifying paper...' : 'Start timed exam'}
          </button>
        </section>
      )}

      {activeExam && (
        <form onSubmit={submitExam} className="space-y-6 rounded-xl border border-slate-200 bg-white p-6">
          <div className="sticky top-0 z-10 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 bg-slate-900 px-4 py-3 text-white">
            <div className="text-xs text-slate-300">
              {activeExam.qs.length} questions · {activeExam.minutes} min limit
              {activeExam.subject ? ` · ${activeExam.subject}` : ''}
            </div>
            <div className="font-mono-num flex items-center gap-2 text-lg font-semibold">
              <Clock className="h-4 w-4 text-teal-400" aria-hidden="true" />
              {secondsLeft > 0 ? `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')} left` : 'TIME UP — SUBMIT NOW'}
            </div>
          </div>

          {activeExam.qs.map((q, idx) => (
            <fieldset key={idx} className="space-y-2.5 border-b border-slate-100 pb-5 last:border-b-0">
              <legend className="text-sm font-medium text-slate-900">
                <span className="font-mono-num mr-2 text-xs text-slate-500">
                  Q{idx + 1} ({q.marks} {q.marks === 1 ? 'mark' : 'marks'}) · {q.topic}
                </span>
                <div className="mt-1">{q.question}</div>
              </legend>
              {q.type === 'mcq' && q.options ? (
                <div className="space-y-1.5">
                  {q.options.map((opt) => (
                    <label key={opt} className="flex cursor-pointer items-start gap-2.5 rounded-lg p-2 text-sm text-slate-700 hover:bg-slate-50">
                      <input
                        type="radio"
                        name={`mock-q-${idx}`}
                        value={opt}
                        checked={answers[idx] === opt}
                        onChange={() => setAnswers((prev) => ({ ...prev, [idx]: opt }))}
                        className="mt-0.5 accent-teal-700"
                      />
                      <span>{opt}</span>
                    </label>
                  ))}
                </div>
              ) : (
                <div className="space-y-2">
                  <textarea
                    rows={3}
                    value={answers[idx] || ''}
                    onChange={(e) => setAnswers((prev) => ({ ...prev, [idx]: e.target.value }))}
                    placeholder="Write your answer clearly..."
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-teal-600 focus:outline-none"
                  />
                  <VoiceMicButton
                    label="Dictate answer"
                    onTranscript={(t) => setAnswers((prev) => ({ ...prev, [idx]: `${prev[idx] || ''} ${t}`.trim() }))}
                  />
                </div>
              )}
            </fieldset>
          ))}

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-2 rounded-lg bg-teal-700 px-5 py-2.5 text-sm font-medium text-white hover:bg-teal-800 disabled:opacity-60"
            >
              {submitting && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
              {submitting ? 'Marking your paper...' : 'Submit exam paper'}
            </button>
          </div>
        </form>
      )}

      {finished && (
        <section className="space-y-5 rounded-xl border border-slate-200 bg-white p-6">
          <div className="flex flex-wrap items-baseline justify-between gap-4 border-b border-slate-100 pb-4">
            <div>
              <div className="text-xs text-slate-500">Paper score</div>
              <div className="font-mono-num text-3xl font-semibold text-slate-900">
                {finished.got.toFixed(1)}/{finished.max} ({finished.pct}%)
              </div>
              {finished.reaction && <p className="mt-1 text-sm text-teal-800">{finished.reaction}</p>}
            </div>
            <button
              type="button"
              onClick={() => setFinished(null)}
              className="rounded-lg bg-teal-700 px-4 py-2 text-sm font-medium text-white hover:bg-teal-800"
            >
              Prepare next paper
            </button>
          </div>
          <div className="rounded-lg bg-slate-50 p-4">
            <FormattedText text={finished.analysis} />
          </div>
          <div className="space-y-3">
            {finished.rows.map((r, idx) => (
              <details key={idx} className="rounded-lg border border-slate-200 p-3 text-sm">
                <summary className="flex cursor-pointer justify-between gap-2 font-medium text-slate-900">
                  <span>
                    Q{idx + 1}. {r.q.question.slice(0, 90)}
                  </span>
                  <span className="font-mono-num shrink-0 text-xs text-slate-600">
                    {r.got}/{r.max}
                  </span>
                </summary>
                <div className="mt-2 space-y-1 border-t border-slate-100 pt-2 text-xs text-slate-600">
                  <p>Your answer: {r.a || 'Not answered'}</p>
                  <p>{r.fb}</p>
                </div>
              </details>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

// ==========================================
// 3. SYLLABUS & SUBJECTS
// ==========================================
export function SyllabusView({ student, onUpdateStudent, onNavigate, onNotify }: CommonViewProps) {
  const [pasted, setPasted] = useState('');
  const [loadingOfficial, setLoadingOfficial] = useState(false);
  const [loadingUpload, setLoadingUpload] = useState(false);
  const [error, setError] = useState<{ message: string; guidance?: string } | null>(null);

  if (!student.role) return <GoalRequired title="Syllabus & Subjects" onNavigate={onNavigate} />;

  const addParsedSubjects = (
    examName: string,
    subjects: Array<{ subject: string; units: Array<{ unit: string; topics: string[] }> }>,
    status: SyllabusSubject['status'],
    note: string,
    books: string,
    sources: Array<{ title: string; url: string }>
  ) => {
    onUpdateStudent((prev) => {
      const next = [...prev.syllabi];
      for (const sj of subjects.slice(0, 8)) {
        if (!sj.subject || !Array.isArray(sj.units) || sj.units.length === 0) continue;
        const entry: SyllabusSubject = {
          subject: sj.subject,
          exam: examName || prev.role,
          units: sj.units,
          books,
          sources,
          status,
          note,
        };
        const idx = next.findIndex((x) => x.subject.toLowerCase() === sj.subject.toLowerCase());
        if (idx >= 0) next[idx] = entry;
        else next.push(entry);
      }
      return { ...prev, syllabi: next.slice(0, 10) };
    });
  };

  const handleFetchOfficial = async () => {
    setLoadingOfficial(true);
    setError(null);
    try {
      const res = await api.fetchOfficialSyllabus({ uid: student.uid, role: student.role });
      const subs = res.parsed?.subjects || [];
      if (subs.length === 0) {
        setError({ message: 'Could not extract a structured syllabus from search results. Try pasting or uploading your official syllabus.' });
        return;
      }
      addParsedSubjects(
        res.parsed?.exam || student.role,
        subs,
        'auto',
        'Found via Google Search. Always confirm against your official exam notification.',
        'Check official reference materials linked below.',
        res.sources || []
      );
      onNotify(`Loaded ${subs.length} subject(s) from official search.`);
    } catch (err) {
      setError(err instanceof ApiError ? { message: err.message, guidance: err.guidance } : { message: 'Could not search syllabus.' });
    } finally {
      setLoadingOfficial(false);
    }
  };

  const handleUploadOrParse = async (file?: File) => {
    if (!file && !pasted.trim()) {
      setError({ message: 'Paste syllabus text or choose a PDF, image, or text file first.' });
      return;
    }
    setLoadingUpload(true);
    setError(null);
    try {
      const payloadFile = file ? await fileToPayload(file) : undefined;
      const res = await api.uploadSyllabus({
        uid: student.uid,
        role: student.role,
        textContent: pasted.trim() || undefined,
        file: payloadFile ? { base64: payloadFile.base64, mimeType: payloadFile.mimeType } : undefined,
      });
      if (res.verdict?.verdict === 'mismatch') {
        setError({
          message: `Syllabus rejected for ${student.role}: ${res.verdict.reason || 'Does not appear to match your active goal.'}`,
        });
        return;
      }
      const subs = res.parsed?.subjects || [];
      if (subs.length === 0) {
        setError({ message: 'Could not find syllabus units in that input.' });
        return;
      }
      const status: SyllabusSubject['status'] =
        res.verdict?.verdict === 'match' ? 'verified' : res.verdict?.verdict === 'partial' ? 'partial' : 'unverified';
      addParsedSubjects(
        res.parsed?.exam || student.role,
        subs,
        status,
        res.verdict?.reason || 'Added from your upload.',
        res.verdict?.books || '',
        res.sources || []
      );
      setPasted('');
      onNotify(`Added ${subs.length} subject(s) (${status}).`);
    } catch (err) {
      setError(err instanceof ApiError ? { message: err.message, guidance: err.guidance } : { message: 'Could not read syllabus.' });
    } finally {
      setLoadingUpload(false);
    }
  };

  const nextScope = pickNextSyllabusScope(student.syllabi, student.subject_papers, student.topic_stats);

  return (
    <div className="space-y-6">
      <header className="border-b border-slate-200 pb-5">
        <div className="text-xs text-slate-500">Active goal: {student.role}</div>
        <h1 className="mt-1 text-2xl font-semibold tracking-tight text-slate-900">Syllabus &amp; Subjects</h1>
        <p className="mt-1 text-sm text-slate-600">
          Upload your official syllabus (PDF, image, or text) or ask Madam Shama to look it up via Google Search. Mock papers and quizzes will align strictly to these units.
        </p>
      </header>

      {error && (
        <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-900">
          <p className="font-medium">{error.message}</p>
          {error.guidance && <p className="mt-1">{error.guidance}</p>}
        </div>
      )}

      <section className="grid gap-5 lg:grid-cols-2">
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <h2 className="text-base font-semibold text-slate-900">Upload or paste syllabus</h2>
          <p className="mt-1 text-xs text-slate-500">Madam Shama checks your syllabus against official information for your goal.</p>
          <textarea
            rows={4}
            value={pasted}
            onChange={(e) => setPasted(e.target.value)}
            placeholder="Paste syllabus units and topics here..."
            className="mt-3 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-teal-600 focus:outline-none"
          />
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
            <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50">
              <Upload className="h-3.5 w-3.5" aria-hidden="true" />
              Upload PDF / Image / TXT
              <input
                type="file"
                accept=".pdf,.png,.jpg,.jpeg,.txt"
                className="sr-only"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) handleUploadOrParse(f);
                  e.target.value = '';
                }}
              />
            </label>
            <button
              type="button"
              disabled={loadingUpload || !pasted.trim()}
              onClick={() => handleUploadOrParse()}
              className="inline-flex items-center gap-2 rounded-lg bg-teal-700 px-4 py-2 text-xs font-medium text-white hover:bg-teal-800 disabled:opacity-60"
            >
              {loadingUpload && <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />}
              Read &amp; verify text
            </button>
          </div>
        </div>

        <div className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5">
          <div>
            <h2 className="text-base font-semibold text-slate-900">Find official syllabus via Google Search</h2>
            <p className="mt-1 text-xs leading-relaxed text-slate-600">
              Madam Shama searches official portals for <strong>{student.role}</strong>, structures the subjects and units, and attaches source links for you to double-check.
            </p>
          </div>
          <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4">
            {nextScope.label && (
              <span className="text-xs text-slate-600">
                Next scheduled paper: <strong className="text-slate-900">{nextScope.label}</strong>
              </span>
            )}
            <button
              type="button"
              disabled={loadingOfficial}
              onClick={handleFetchOfficial}
              className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-800 hover:bg-slate-50 disabled:opacity-60"
            >
              {loadingOfficial ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" /> : <Search className="h-3.5 w-3.5 text-teal-700" aria-hidden="true" />}
              Search official syllabus
            </button>
          </div>
        </div>
      </section>

      {student.syllabi.length > 0 && (
        <section className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-slate-900">Loaded subjects ({student.syllabi.length})</h2>
            <button
              type="button"
              onClick={() => onNavigate('mock')}
              className="rounded-lg bg-teal-700 px-4 py-2 text-xs font-medium text-white hover:bg-teal-800"
            >
              Take next mock paper
            </button>
          </div>

          {student.syllabi.map((sub, idx) => (
            <article key={sub.subject} className="rounded-xl border border-slate-200 bg-white p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2 text-xs text-slate-500">
                    <BookOpen className="h-3.5 w-3.5 text-teal-700" aria-hidden="true" />
                    <span>{sub.exam}</span>
                    <span aria-hidden="true">·</span>
                    <span className="capitalize">{sub.status}</span>
                  </div>
                  <h3 className="mt-1 text-base font-semibold text-slate-900">{sub.subject}</h3>
                  {sub.note && <p className="mt-0.5 text-xs text-slate-600">{sub.note}</p>}
                </div>
                <button
                  type="button"
                  aria-label={`Remove ${sub.subject}`}
                  onClick={() =>
                    onUpdateStudent((prev) => ({
                      ...prev,
                      syllabi: prev.syllabi.filter((_, i) => i !== idx),
                    }))
                  }
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs text-slate-600 hover:border-rose-200 hover:text-rose-700"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  Remove
                </button>
              </div>

              <ul className="mt-4 grid gap-2 border-t border-slate-100 pt-4 sm:grid-cols-2">
                {sub.units.map((u, uIdx) => (
                  <li key={uIdx} className="text-xs text-slate-700">
                    <strong className="font-semibold text-slate-900">{u.unit}</strong>
                    {u.topics.length > 0 && <span className="text-slate-600">: {u.topics.join(', ')}</span>}
                  </li>
                ))}
              </ul>

              {sub.books && (
                <div className="mt-4 border-t border-slate-100 pt-3 text-xs text-slate-600">
                  <strong className="font-semibold text-slate-800">Recommended resources:</strong> {sub.books}
                </div>
              )}

              {sub.sources.length > 0 && (
                <ul className="mt-2 flex flex-wrap gap-3 text-xs">
                  {sub.sources.map((src, sIdx) => {
                    const safe = sanitizeExternalUrl(src.url);
                    if (!safe) return null;
                    return (
                      <li key={sIdx}>
                        <a
                          href={safe}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-teal-700 hover:underline"
                        >
                          {src.title}
                          <ExternalLink className="h-3 w-3" aria-hidden="true" />
                        </a>
                      </li>
                    );
                  })}
                </ul>
              )}
            </article>
          ))}
        </section>
      )}
    </div>
  );
}
