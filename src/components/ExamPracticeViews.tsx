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
  CAMPUS_PRACTICE_TRACKS,
  gradeShortAnswerLocally,
  selectCampusPracticeTrack,
} from '../data/campusPracticeBank';
import { STARTER_MULTI_SUBJECT_SYLLABI, type MultiSubjectStarterSyllabus } from '../data/zeroQuotaHub';
import { BookOpenCheck, CheckCircle2, Clock, ExternalLink, Flag, Layers, Loader2, Search, ShieldAlert, Trash2, Upload } from 'lucide-react';

interface BaseProps {
  student: StudentData;
  onUpdateStudent: (updater: (prev: StudentData) => StudentData) => void;
  onNavigate: (mode: AppMode) => void;
  onNotify: (msg: string) => void;
}

function GoalRequiredNotice({ title, onNavigate }: { title: string; onNavigate: (mode: AppMode) => void }) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-6">
      <h1 className="text-xl font-semibold text-slate-900">{title}</h1>
      <p className="mt-2 text-sm text-slate-600">
        Please set your goal in <strong>Coach</strong> or pick a route in <strong>Path Explorer</strong> first.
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
          Go to Coach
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
  externalQuiz,
  onClearExternalQuiz,
}: BaseProps & { externalQuiz: QuizQuestion[] | null; onClearExternalQuiz: () => void }) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<{ message: string; guidance?: string } | null>(null);
  const defaultTrack = selectCampusPracticeTrack(student.role, student.topics, student.skills);
  const [selectedTrackId, setSelectedTrackId] = useState<string>(defaultTrack.id);
  const [quiz, setQuiz] = useState<{
    topic: string;
    sourceLabel?: string;
    qs: QuizQuestion[];
    dropped: number;
    picks: Record<number, string>;
    result?: { pct: number; reaction: string; details: Array<{ q: QuizQuestion; picked: string; ok: boolean }> };
  } | null>(null);

  useEffect(() => {
    if (externalQuiz && externalQuiz.length > 0) {
      setQuiz({ topic: 'From My Library', sourceLabel: 'From My Library', qs: externalQuiz, dropped: 0, picks: {} });
      onClearExternalQuiz();
    }
  }, [externalQuiz, onClearExternalQuiz]);

  const weak = getWeakTopics(student);
  const allUnits = student.syllabi.flatMap((s) => s.units.map((u) => u.unit));
  const pool = allUnits.length > 0 ? allUnits : student.topics.length > 0 ? student.topics : ['Core fundamentals'];
  const nextTopic = weak[0] || pool[student.quiz_scores.length % pool.length];
  const avgScore = recentAverage(student.quiz_scores);
  const diff = student.quiz_scores.length === 0 || avgScore < 50 ? 'easy to medium' : avgScore < 80 ? 'medium' : 'hard';
  const activeTrack = CAMPUS_PRACTICE_TRACKS.find((t) => t.id === selectedTrackId) || defaultTrack;

  const startOfflineQuiz = (trackId?: string) => {
    const track = CAMPUS_PRACTICE_TRACKS.find((t) => t.id === (trackId || selectedTrackId)) || activeTrack;
    setError(null);
    setQuiz({
      topic: track.label,
      sourceLabel: 'Offline Campus Bank · 0 AI quota',
      qs: track.quizQuestions,
      dropped: 0,
      picks: {},
    });
    onNotify(`Started offline campus quiz: ${track.label} (0 AI quota used).`);
  };

  const startQuiz = async (forceFresh = false) => {
    if (!student.role) {
      setError({
        message: 'Set a goal in Coach or Path Explorer to generate an AI-personalized quiz.',
        guidance: 'Or start an Offline Campus Quiz right below (0 AI quota).',
      });
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await api.generateQuiz({
        uid: student.uid,
        role: student.role,
        topic: nextTopic,
        difficulty: diff,
        forceFresh,
      });
      const valid = (res.questions || []).map((q) => validateMcq(q)).filter((q): q is QuizQuestion => Boolean(q));
      if (valid.length < 3) {
        setError({
          message: 'Could not generate enough verified questions. Please try again.',
          guidance: 'Or practise immediately with an Offline Campus Quiz (0 AI quota).',
        });
        return;
      }
      setQuiz({
        topic: nextTopic,
        sourceLabel: res.cached ? 'Shared Campus AI Bank · 0 new AI quota' : 'AI-generated',
        qs: valid,
        dropped: res.dropped || 0,
        picks: {},
      });
    } catch (err) {
      setError(
        err instanceof ApiError
          ? { message: err.message, guidance: err.guidance }
          : { message: 'Could not prepare quiz.' }
      );
    } finally {
      setLoading(false);
    }
  };

  const submitQuiz = (e: React.FormEvent) => {
    e.preventDefault();
    if (!quiz) return;
    const details = quiz.qs.map((q, idx) => {
      const picked = quiz.picks[idx] || '';
      const ok = Boolean(picked) && picked.trim().toUpperCase().slice(0, 1) === q.answer.trim().toUpperCase().slice(0, 1);
      return { q, picked, ok };
    });
    const pct = Math.round((100 * details.filter((d) => d.ok).length) / details.length);
    const prev = student.quiz_scores.length > 0 ? student.quiz_scores[student.quiz_scores.length - 1] : null;
    const reaction = formatRelativeReaction('quiz', pct, prev);
    const today = new Date().toISOString().slice(0, 10);

    onUpdateStudent((s) => {
      const nextStats = { ...s.topic_stats };
      for (const d of details) {
        const key = quiz.topic !== 'From My Library' ? d.q.topic || quiz.topic : d.q.topic || 'General';
        const cur = nextStats[key] || [0, 0];
        nextStats[key] = [cur[0] + (d.ok ? 1 : 0), cur[1] + 1];
      }
      return {
        ...s,
        quiz_scores: [...s.quiz_scores, pct].slice(-100),
        topic_stats: nextStats,
        activity: s.activity.includes(today) ? s.activity : [...s.activity, today],
      };
    });
    setQuiz({ ...quiz, result: { pct, reaction, details } });
    onNotify(`Rapid Quiz scored ${pct}%.`);
  };

  const reportQ = async (q: QuizQuestion) => {
    try {
      await api.reportQuestion({
        uid: student.uid,
        kind: 'quiz',
        role: student.role || activeTrack.label,
        question: q.question,
        options: q.options,
        answer: q.answer,
      });
      onNotify('Question reported to mentors for review.');
    } catch {
      onNotify('Could not send report.');
    }
  };

  return (
    <div className="space-y-6">
      <header className="border-b border-slate-200 pb-5">
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Rapid Quiz</h1>
        <p className="mt-1 text-sm text-slate-600">
          Short 5-question adaptive drills chosen by Madam Shama — plus instant Offline Campus Practice Quizzes that use zero AI quota.
        </p>
      </header>

      {error && (
        <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-900">
          <p className="font-medium">{error.message}</p>
          {error.guidance && <p className="mt-1 text-rose-800">{error.guidance}</p>}
          <div className="mt-3">
            <button
              type="button"
              onClick={() => startOfflineQuiz()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-rose-300 bg-white px-3.5 py-1.5 text-xs font-medium text-rose-900 hover:bg-rose-100"
            >
              <BookOpenCheck className="h-3.5 w-3.5 text-teal-700" aria-hidden="true" />
              Start Offline Campus Quiz instead (0 AI quota)
            </button>
          </div>
        </div>
      )}

      {!quiz && (
        <div className="space-y-5">
          <section className="rounded-xl border border-slate-200 bg-white p-6">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <div>
                <div className="text-xs font-medium text-teal-800">Always available · 5 tracks · 0 AI quota</div>
                <h2 className="mt-0.5 text-base font-semibold text-slate-900">
                  Instant Zero-Quota Practice Quizzes (High School &amp; Campus Tracks)
                </h2>
                <p className="mt-1 text-xs text-slate-600">
                  Pick any track below to launch a verified 5-question drill immediately — no Gemini quota required, and every score updates your readiness.
                </p>
              </div>
            </div>
            <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {CAMPUS_PRACTICE_TRACKS.map((track) => (
                <button
                  key={track.id}
                  type="button"
                  onClick={() => {
                    setSelectedTrackId(track.id);
                    startOfflineQuiz(track.id);
                  }}
                  className="flex flex-col justify-between rounded-lg border border-slate-200 bg-slate-50/70 p-4 text-left transition-colors hover:border-teal-600 hover:bg-teal-50/40"
                >
                  <div>
                    <div className="text-[11px] font-medium text-slate-500">
                      {track.quizQuestions.length} MCQs · 0 AI quota
                    </div>
                    <div className="mt-1 text-sm font-semibold text-slate-900">{track.label}</div>
                    <div className="mt-1 text-[11px] text-slate-600">
                      {Array.from(new Set(track.quizQuestions.map((q) => q.topic))).slice(0, 3).join(' · ')}
                    </div>
                  </div>
                  <span className="mt-3 inline-flex items-center gap-1 text-xs font-medium text-teal-700">
                    <BookOpenCheck className="h-3.5 w-3.5" aria-hidden="true" />
                    Start quiz now →
                  </span>
                </button>
              ))}
            </div>
          </section>

          <section className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-200 bg-white p-6">
            <div className="max-w-2xl">
              <div className="text-xs text-slate-500">
                {student.role ? `Coach AI selection · ${diff} level` : 'Requires an active goal'}
              </div>
              <h2 className="mt-1 text-base font-semibold text-slate-900">
                {student.role ? `AI Adaptive Quiz: ${nextTopic}` : 'Personalized AI Quiz'}
              </h2>
              <p className="mt-1 text-xs text-slate-600">
                {student.role
                  ? `Selected because it is ${weak[0] === nextTopic ? 'currently your weakest topic' : 'the next core unit in your plan'}. Shared across your campus cohort to conserve free-tier quota.`
                  : 'Set your target goal in Coach or Path Explorer first to generate goal-specific AI quizzes.'}
              </p>
            </div>
            <div>
              {student.role ? (
                <button
                  type="button"
                  disabled={loading}
                  onClick={() => startQuiz(false)}
                  className="inline-flex shrink-0 items-center gap-2 whitespace-nowrap rounded-lg bg-teal-700 px-5 py-2.5 text-sm font-medium text-white hover:bg-teal-800 disabled:opacity-60"
                >
                  {loading && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
                  {loading ? 'Preparing verified questions...' : 'Start 5-question AI quiz'}
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => onNavigate('explorer')}
                  className="whitespace-nowrap rounded-lg bg-teal-700 px-4 py-2 text-sm font-medium text-white hover:bg-teal-800"
                >
                  Set goal in Path Explorer
                </button>
              )}
            </div>
          </section>
        </div>
      )}

      {quiz && !quiz.result && (
        <form onSubmit={submitQuiz} className="space-y-6 rounded-xl border border-slate-200 bg-white p-6">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3 text-xs text-slate-500">
            <span className="font-medium text-slate-800">Topic: {quiz.topic}</span>
            <div className="flex flex-wrap items-center gap-3">
              {quiz.sourceLabel && <span className="text-teal-700">{quiz.sourceLabel}</span>}
              {quiz.dropped > 0 && <span>Removed {quiz.dropped} unconfirmed question(s)</span>}
            </div>
          </div>
          {quiz.qs.map((q, idx) => (
            <fieldset key={idx} className="space-y-2 border-b border-slate-100 pb-5 last:border-b-0">
              <legend className="text-sm font-medium text-slate-900">
                <span className="font-mono-num mr-2 text-xs text-slate-500">Q{idx + 1}.</span>
                {q.question}
              </legend>
              <div className="space-y-1.5 pl-1">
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
            <button
              type="button"
              onClick={() => setQuiz(null)}
              className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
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
              <div className="text-xs text-slate-500">Quiz score</div>
              <div className="font-mono-num text-3xl font-semibold text-slate-900">{quiz.result.pct}%</div>
            </div>
            <button
              type="button"
              onClick={() => setQuiz(null)}
              className="rounded-lg bg-teal-700 px-4 py-2 text-sm font-medium text-white hover:bg-teal-800"
            >
              Next quiz
            </button>
          </div>
          {quiz.result.reaction && <p className="text-sm text-teal-800">{quiz.result.reaction}</p>}
          <div className="space-y-3">
            {quiz.result.details.map((d, idx) => (
              <details key={idx} className="rounded-lg border border-slate-200 p-3.5 text-sm" open={!d.ok}>
                <summary className="flex cursor-pointer items-center gap-2 font-medium text-slate-900">
                  {d.ok ? (
                    <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" aria-hidden="true" />
                  ) : (
                    <ShieldAlert className="h-4 w-4 shrink-0 text-rose-600" aria-hidden="true" />
                  )}
                  {d.q.question}
                </summary>
                <div className="mt-2.5 space-y-1 border-t border-slate-100 pt-2.5 text-xs text-slate-600">
                  <p>Your answer: {d.picked || 'Not answered'}</p>
                  <p>
                    Correct: <strong className="text-slate-900">{d.q.answer}</strong>
                  </p>
                  <p>{d.q.explanation}</p>
                  <button
                    type="button"
                    onClick={() => reportQ(d.q)}
                    className="mt-1 inline-flex items-center gap-1 text-slate-500 hover:text-rose-700"
                  >
                    <Flag className="h-3.5 w-3.5" aria-hidden="true" />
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

export function MockPaperView({ student, onUpdateStudent, onNavigate, onNotify }: BaseProps) {
  const [loading, setLoading] = useState(false);
  const [grading, setGrading] = useState(false);
  const [error, setError] = useState<{ message: string; guidance?: string } | null>(null);
  const defaultTrack = selectCampusPracticeTrack(student.role, student.topics, student.skills);
  const [selectedTrackId, setSelectedTrackId] = useState<string>(defaultTrack.id);
  const [subjectChoice, setSubjectChoice] = useState<string>('__auto');
  const [answers, setAnswers] = useState<Record<number, string>>({});
  const [remainingSec, setRemainingSec] = useState<number>(0);
  const [completed, setCompleted] = useState<{
    subject: string | null;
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
  const activeTrack = CAMPUS_PRACTICE_TRACKS.find((t) => t.id === selectedTrackId) || defaultTrack;

  useEffect(() => {
    if (!activeExam) return;
    const tick = () => setRemainingSec(Math.max(0, Math.floor((activeExam.endTimeMs - Date.now()) / 1000)));
    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, [activeExam]);

  const autoScope = pickNextSyllabusScope(student.syllabi, student.subject_papers, student.topic_stats);
  const scope = (() => {
    if (student.syllabi.length <= 1 || subjectChoice === '__auto') return autoScope;
    if (subjectChoice === '__all') {
      return { label: 'All subjects (full paper)', subjects: student.syllabi };
    }
    const chosen = student.syllabi.find((s) => s.subject === subjectChoice);
    return chosen ? { label: chosen.subject, subjects: [chosen] } : autoScope;
  })();
  const avgMock = recentAverage(student.mock_scores);
  const baseCount = student.mock_scores.length === 0 || avgMock < 50 ? 8 : avgMock < 75 ? 12 : 15;
  const qCount = scope.label?.startsWith('All') ? baseCount + 4 : baseCount;
  const diff = student.mock_scores.length === 0 || avgMock < 50 ? 'easy to medium' : avgMock < 75 ? 'medium' : 'hard';
  const weak = getWeakTopics(student).slice(0, 2);

  const startOfflinePaper = (trackId?: string) => {
    const track = CAMPUS_PRACTICE_TRACKS.find((t) => t.id === (trackId || selectedTrackId)) || activeTrack;
    setError(null);
    setCompleted(null);
    setAnswers({});
    const mins = computePaperMinutes(track.mockQuestions);
    const now = Date.now();
    onUpdateStudent((s) => ({
      ...s,
      active_exam: {
        id: now,
        qs: track.mockQuestions,
        endTimeMs: now + mins * 60_000,
        minutes: mins,
        subject: `Offline Campus: ${track.label}`,
        dropped: 0,
      },
    }));
    onNotify(`Started offline timed question paper: ${track.label} (0 AI quota used).`);
  };

  const startMock = async (forceFresh = false) => {
    if (!student.role) {
      setError({
        message: 'Set a goal in Coach or Path Explorer to generate an AI-personalized exam paper.',
        guidance: 'Or start a full 10-question Offline Campus Question Paper right below (0 AI quota).',
      });
      return;
    }
    setLoading(true);
    setError(null);
    setCompleted(null);
    setAnswers({});
    try {
      const scopeText =
        scope.subjects.length > 0
          ? 'ONLY this syllabus: ' +
            scope.subjects
              .map((s) => `[${s.subject}] ` + s.units.map((u) => `${u.unit} (${u.topics.join(', ')})`).join('; '))
              .join(' | ')
          : student.topics.join(', ') || student.role;

      const res = await api.generateMockPaper({
        uid: student.uid,
        role: student.role,
        count: qCount,
        difficulty: diff,
        scopeText,
        weakTopics: weak,
        forceFresh,
      });

      const good: MockQuestion[] = [];
      for (const raw of res.questions || []) {
        if (!raw || !raw.question) continue;
        const type = raw.type === 'short' || !raw.options ? 'short' : 'mcq';
        if (type === 'mcq') {
          const valid = validateMcq(raw);
          if (!valid) continue;
          good.push({ ...valid, type: 'mcq', marks: Number(raw.marks) || 1, topic: raw.topic || 'General' });
        } else {
          good.push({
            type: 'short',
            topic: raw.topic || 'General',
            question: raw.question,
            model_answer: raw.model_answer || '',
            marks: Number(raw.marks) || 2,
          });
        }
      }
      if (good.length < 3) {
        setError({
          message: 'Could not prepare a full paper right now. Please try again.',
          guidance: 'Or launch an Offline Campus Question Paper immediately (0 AI quota).',
        });
        return;
      }
      const mins = computePaperMinutes(good);
      const now = Date.now();
      onUpdateStudent((s) => ({
        ...s,
        active_exam: {
          id: now,
          qs: good,
          endTimeMs: now + mins * 60_000,
          minutes: mins,
          subject: res.cached
            ? `${scope.label || student.role} (Shared Campus Bank)`
            : scope.label,
          dropped: res.dropped || 0,
        },
      }));
    } catch (err) {
      setError(
        err instanceof ApiError
          ? { message: err.message, guidance: err.guidance }
          : { message: 'Could not start mock paper.' }
      );
    } finally {
      setLoading(false);
    }
  };

  const submitMock = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeExam) return;
    setGrading(true);
    setError(null);

    const now = Date.now();
    const counted = now <= activeExam.endTimeMs + GRACE_MS;
    const late = now > activeExam.endTimeMs;
    const isOfflinePaper = Boolean(activeExam.subject?.startsWith('Offline Campus:'));

    const rows = activeExam.qs.map((q, idx) => {
      const a = (answers[idx] || '').trim();
      const max = Number(q.marks) || 1;
      if (q.type === 'mcq') {
        const ok = Boolean(a) && a.toUpperCase().slice(0, 1) === String(q.answer || '').toUpperCase().slice(0, 1);
        return { q, a, got: ok ? max : 0, max, fb: ok ? 'Correct.' : `Correct answer: ${q.answer}` };
      }
      return { q, a, got: 0, max, fb: a ? 'Pending grading' : 'No written answer provided.' };
    });

    const shorts = rows
      .map((r, idx) => ({ idx, r }))
      .filter(({ r }) => r.q.type === 'short' && r.a.length > 0)
      .map(({ idx, r }) => ({
        id: idx,
        question: r.q.question,
        model_answer: r.q.model_answer || '',
        student_answer: r.a,
        max_marks: r.max,
      }));

    const applyLocalRubricGrading = (reason: string) => {
      for (const sItem of shorts) {
        const local = gradeShortAnswerLocally(sItem.student_answer, sItem.model_answer, sItem.max_marks);
        if (rows[sItem.id]) {
          rows[sItem.id].got = local.awarded;
          rows[sItem.id].fb = local.feedback;
        }
      }
      const weakSet = Array.from(
        new Set(rows.filter((r) => r.got < 0.6 * r.max).map((r) => r.q.topic || 'General'))
      ).slice(0, 3);
      return [
        `- **Grading mode**: ${reason}`,
        `- **Priority review topics**: ${weakSet.length > 0 ? weakSet.join(', ') : 'Strong performance across all tested topics.'}`,
        '- **Next step**: Expand each written question below to compare your wording directly with the model answer, then drill your weakest topic in Rapid Quiz.',
      ].join('\n');
    };

    let analysis = 'Your paper has been marked below.';
    if (isOfflinePaper || shorts.length === 0) {
      analysis = applyLocalRubricGrading(
        isOfflinePaper
          ? 'Scored locally (0 AI quota used). MCQs are graded deterministically and written answers use a keyword rubric — compare carefully with the model answers below.'
          : 'Scored locally (0 AI quota used). All multiple-choice answers were verified deterministically against the answer key.'
      );
    } else {
      try {
        const preGot = rows.reduce((s, r) => s + r.got, 0);
        const maxTotal = rows.reduce((s, r) => s + r.max, 0);
        const roughPct = maxTotal ? Math.round((100 * preGot) / maxTotal) : 0;
        const res = await api.gradeMock({
          uid: student.uid,
          role: student.role,
          shorts,
          summary: rows.map((r) => `${r.q.topic}: ${r.got}/${r.max}`).join('; '),
          pct: roughPct,
        });
        for (const g of res.grades || []) {
          if (rows[g.id]) {
            rows[g.id].got = Math.min(rows[g.id].max, Math.max(0, Number(g.awarded) || 0));
            rows[g.id].fb = g.feedback || rows[g.id].fb;
          }
        }
        if (res.analysis) analysis = res.analysis;
      } catch {
        analysis = applyLocalRubricGrading(
          'Free-tier AI grading is currently cooling down, so written answers were scored transparently with the local keyword rubric instead of losing your attempt.'
        );
      }
    }

    const got = rows.reduce((s, r) => s + r.got, 0);
    const max = rows.reduce((s, r) => s + r.max, 0);
    const pct = max ? Math.round((100 * got) / max) : 0;

    // Weekly free pass check if submitted late
    const weekKey = `${new Date().getUTCFullYear()}-W${Math.ceil(new Date().getUTCDate() / 7)}`;
    let waived = false;
    const prev = student.mock_scores.length > 0 ? student.mock_scores[student.mock_scores.length - 1] : null;
    const today = new Date().toISOString().slice(0, 10);

    onUpdateStudent((s) => {
      let nextPasses = { ...s.passes };
      if (!counted) {
        if (nextPasses.week !== weekKey) nextPasses = { week: weekKey, used: 0 };
        if (nextPasses.used < 1) {
          nextPasses.used += 1;
          waived = true;
        }
      }
      const nextStats = { ...s.topic_stats };
      if (counted) {
        for (const r of rows) {
          const cur = nextStats[r.q.topic || 'General'] || [0, 0];
          nextStats[r.q.topic || 'General'] = [cur[0] + (r.got >= 0.6 * r.max ? 1 : 0), cur[1] + 1];
        }
      }
      const nextSubjectPapers = { ...s.subject_papers };
      if (counted && activeExam.subject) {
        const k = activeExam.subject.startsWith('All') ? '__mixed' : activeExam.subject;
        nextSubjectPapers[k] = (nextSubjectPapers[k] || 0) + 1;
      }
      return {
        ...s,
        active_exam: null,
        passes: nextPasses,
        topic_stats: nextStats,
        subject_papers: nextSubjectPapers,
        mock_scores: waived ? s.mock_scores : [...s.mock_scores, counted ? pct : 0].slice(-100),
        activity: s.activity.includes(today) ? s.activity : [...s.activity, today],
      };
    });

    const reaction = waived
      ? 'Used your weekly free pass for a late submission so it was not recorded as 0.'
      : formatRelativeReaction('mock paper', counted ? pct : 0, prev);

    setCompleted({ subject: activeExam.subject, got, max, pct, counted, waived, late, analysis, reaction, rows });
    setGrading(false);
    onNotify(`Mock paper complete: ${pct}%.`);
  };

  const minsLeft = Math.floor(remainingSec / 60);
  const secsLeft = remainingSec % 60;

  return (
    <div className="space-y-6">
      <header className="border-b border-slate-200 pb-5">
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Timed Mock Paper</h1>
        <p className="mt-1 text-sm text-slate-600">
          Coach-timed practice papers mixing 70% verified MCQs and 30% short written responses — plus instant Offline Campus Question Papers (0 AI quota).
        </p>
      </header>

      {error && (
        <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-900">
          <p className="font-medium">{error.message}</p>
          {error.guidance && <p className="mt-1 text-rose-800">{error.guidance}</p>}
          <div className="mt-3">
            <button
              type="button"
              onClick={() => startOfflinePaper()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-rose-300 bg-white px-3.5 py-1.5 text-xs font-medium text-rose-900 hover:bg-rose-100"
            >
              <BookOpenCheck className="h-3.5 w-3.5 text-teal-700" aria-hidden="true" />
              Start Offline Campus Question Paper instead (0 AI quota)
            </button>
          </div>
        </div>
      )}

      {!activeExam && !completed && (
        <div className="space-y-5">
          {/* Browsable 5-Track Zero-Quota Question Papers */}
          <section className="rounded-xl border border-slate-200 bg-white p-6">
            <div className="text-xs font-medium text-teal-800">Always available · 5 full timed papers · 0 AI quota</div>
            <h2 className="mt-0.5 text-base font-semibold text-slate-900">
              Instant Offline Timed Question Papers (High School &amp; Campus Tracks)
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-slate-600">
              Every track below is a full 10-question timed exam (7 verified MCQs + 3 written questions with model answers) that runs immediately with zero Gemini API calls.
            </p>
            <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {CAMPUS_PRACTICE_TRACKS.map((track) => (
                <button
                  key={track.id}
                  type="button"
                  onClick={() => {
                    setSelectedTrackId(track.id);
                    startOfflinePaper(track.id);
                  }}
                  className="flex flex-col justify-between rounded-lg border border-slate-200 bg-slate-50/70 p-4 text-left transition-colors hover:border-teal-600 hover:bg-teal-50/40"
                >
                  <div>
                    <div className="text-[11px] font-medium text-slate-500">
                      10 questions (7 MCQ + 3 written) · 0 AI quota
                    </div>
                    <div className="mt-1 text-sm font-semibold text-slate-900">{track.label}</div>
                    <div className="mt-1 text-[11px] text-slate-600">
                      {Array.from(new Set(track.mockQuestions.map((q) => q.topic))).slice(0, 3).join(' · ')}
                    </div>
                  </div>
                  <span className="mt-3 inline-flex items-center gap-1 text-xs font-medium text-teal-700">
                    <BookOpenCheck className="h-3.5 w-3.5" aria-hidden="true" />
                    Start timed paper →
                  </span>
                </button>
              ))}
            </div>
          </section>

          {/* AI-Personalized Timed Paper with Multi-Subject Selector */}
          <section className="rounded-xl border border-slate-200 bg-white p-6">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="max-w-2xl">
                <div className="text-xs text-slate-500">
                  {student.role
                    ? `Coach AI paper · ${qCount} questions · ${diff} level${scope.label ? ` · ${scope.label}` : ''}`
                    : 'Requires an active goal'}
                </div>
                <h2 className="mt-1 text-base font-semibold text-slate-900">AI-Personalized Timed Paper</h2>
                <p className="mt-1 text-xs leading-relaxed text-slate-600">
                  Madam Shama sets the timer automatically (1.5 min per MCQ, 5 min per written answer) and reuses cached papers for identical tracks to conserve free-tier quota.
                  {weak.length > 0 ? ` Extra weight on: ${weak.join(', ')}.` : ''}
                </p>

                {student.syllabi.length > 1 && (
                  <label className="mt-3 block max-w-md text-xs font-medium text-slate-700">
                    Multi-subject exam focus ({student.syllabi.length} subjects loaded)
                    <select
                      value={subjectChoice}
                      onChange={(e) => setSubjectChoice(e.target.value)}
                      className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-teal-600 focus:outline-none"
                    >
                      <option value="__auto">Coach auto-rotation ({autoScope.label})</option>
                      {student.syllabi.map((s) => (
                        <option key={s.subject} value={s.subject}>
                          Single subject: {s.subject} ({student.subject_papers[s.subject] || 0} papers done)
                        </option>
                      ))}
                      <option value="__all">All {student.syllabi.length} subjects combined (full paper)</option>
                    </select>
                  </label>
                )}
              </div>

              <div className="flex shrink-0 items-center">
                {student.role ? (
                  <button
                    type="button"
                    disabled={loading}
                    onClick={() => startMock(false)}
                    className="inline-flex items-center gap-2 whitespace-nowrap rounded-lg bg-teal-700 px-5 py-2.5 text-sm font-medium text-white hover:bg-teal-800 disabled:opacity-60"
                  >
                    {loading && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
                    {loading ? 'Setting paper & verifying keys...' : 'Start AI timed exam'}
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => onNavigate('explorer')}
                    className="whitespace-nowrap rounded-lg bg-teal-700 px-4 py-2 text-sm font-medium text-white hover:bg-teal-800"
                  >
                    Set goal in Path Explorer
                  </button>
                )}
              </div>
            </div>
          </section>
        </div>
      )}

      {activeExam && (
        <form onSubmit={submitMock} className="space-y-6 rounded-xl border border-slate-200 bg-white p-6">
          <div className="sticky top-0 z-10 flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-white/95 py-3 backdrop-blur-xs">
            <div className="text-xs text-slate-600">
              <strong className="text-slate-900">{activeExam.qs.length} questions</strong> · {activeExam.minutes} min total
              {activeExam.subject ? ` · ${activeExam.subject}` : ''}
            </div>
            <div
              className={`font-mono-num inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-sm font-semibold ${
                remainingSec <= 60 ? 'border-rose-300 bg-rose-50 text-rose-800' : 'border-slate-200 bg-slate-50 text-slate-900'
              }`}
            >
              <Clock className="h-4 w-4" aria-hidden="true" />
              {remainingSec > 0 ? `${minsLeft}m ${String(secsLeft).padStart(2, '0')}s left` : 'Time up — submit now'}
            </div>
          </div>

          {activeExam.qs.map((q, idx) => (
            <div key={idx} className="space-y-2.5 border-b border-slate-100 pb-5 last:border-b-0">
              <div className="text-sm font-medium text-slate-900">
                <span className="font-mono-num mr-2 text-xs text-slate-500">
                  Q{idx + 1} ({q.marks} {q.marks === 1 ? 'mark' : 'marks'}) · {q.topic}
                </span>
                <div className="mt-1">{q.question}</div>
              </div>
              {q.type === 'mcq' && q.options ? (
                <div className="space-y-1.5 pl-1">
                  {q.options.map((opt) => (
                    <label key={opt} className="flex cursor-pointer items-start gap-2.5 rounded-lg p-2 text-sm text-slate-700 hover:bg-slate-50">
                      <input
                        type="radio"
                        name={`mock-q-${idx}`}
                        value={opt}
                        checked={answers[idx] === opt}
                        onChange={() => setAnswers({ ...answers, [idx]: opt })}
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
                    onChange={(e) => setAnswers({ ...answers, [idx]: e.target.value })}
                    placeholder="Write a concise, well-structured answer..."
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-teal-600 focus:outline-none"
                  />
                  <VoiceMicButton
                    label="Dictate answer"
                    onTranscript={(t) => setAnswers((prev) => ({ ...prev, [idx]: `${prev[idx] || ''} ${t}`.trim() }))}
                  />
                </div>
              )}
            </div>
          ))}

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={grading}
              className="inline-flex items-center gap-2 rounded-lg bg-teal-700 px-5 py-2.5 text-sm font-medium text-white hover:bg-teal-800 disabled:opacity-60"
            >
              {grading && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
              {grading ? 'Marking paper...' : 'Submit paper'}
            </button>
          </div>
        </form>
      )}

      {completed && (
        <section className="space-y-5 rounded-xl border border-slate-200 bg-white p-6">
          <div className="flex flex-wrap items-baseline justify-between gap-4 border-b border-slate-100 pb-4">
            <div>
              <div className="text-xs text-slate-500">{completed.subject || 'Mock paper result'}</div>
              <div className="font-mono-num text-3xl font-semibold text-slate-900">
                {completed.got}/{completed.max} ({completed.pct}%)
              </div>
            </div>
            <button
              type="button"
              onClick={() => setCompleted(null)}
              className="rounded-lg bg-teal-700 px-4 py-2 text-sm font-medium text-white hover:bg-teal-800"
            >
              Prepare next paper
            </button>
          </div>
          {completed.reaction && <p className="text-sm text-teal-800">{completed.reaction}</p>}
          <div className="rounded-lg bg-slate-50 p-4">
            <FormattedText text={completed.analysis} />
          </div>
          <div className="space-y-2.5">
            {completed.rows.map((r, idx) => (
              <details key={idx} className="rounded-lg border border-slate-200 p-3 text-sm">
                <summary className="flex cursor-pointer items-center justify-between gap-2 font-medium text-slate-900">
                  <span>
                    Q{idx + 1}: {r.q.question.slice(0, 90)}
                  </span>
                  <span className="font-mono-num text-xs text-slate-600">
                    {r.got}/{r.max}
                  </span>
                </summary>
                <div className="mt-2 space-y-1 border-t border-slate-100 pt-2 text-xs text-slate-600">
                  <p>Your answer: {r.a || 'Not answered'}</p>
                  <p>{r.fb}</p>
                  {r.q.type === 'short' && r.q.model_answer && (
                    <p className="rounded bg-slate-50 p-2 text-slate-700">
                      <strong className="text-slate-900">Model answer:</strong> {r.q.model_answer}
                    </p>
                  )}
                  <button
                    type="button"
                    onClick={() =>
                      api
                        .reportQuestion({
                          uid: student.uid,
                          kind: 'mock',
                          role: student.role,
                          question: r.q.question,
                          options: r.q.options || [],
                          answer: r.q.answer || r.q.model_answer || '',
                        })
                        .then(() => onNotify('Reported to mentors.'))
                    }
                    className="inline-flex items-center gap-1 text-slate-500 hover:text-rose-700"
                  >
                    <Flag className="h-3.5 w-3.5" aria-hidden="true" />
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
// 3. SYLLABUS & SUBJECTS
// ==========================================
export function SyllabusView({ student, onUpdateStudent, onNavigate, onNotify }: BaseProps) {
  const [pastedText, setPastedText] = useState('');
  const [uploading, setUploading] = useState(false);
  const [searching, setSearching] = useState(false);
  const [error, setError] = useState<{ message: string; guidance?: string } | null>(null);

  const handleLoadStarterSyllabus = (pack: MultiSubjectStarterSyllabus) => {
    setError(null);
    onUpdateStudent((s) => {
      const next = [...s.syllabi];
      for (const sj of pack.subjects) {
        const idx = next.findIndex((x) => x.subject.toLowerCase() === sj.subject.toLowerCase());
        if (idx >= 0) next[idx] = sj;
        else next.push(sj);
      }
      return {
        ...s,
        role: s.role || pack.exam,
        step: s.role ? s.step : 'coach_mode',
        syllabi: next.slice(0, 10),
      };
    });
    onNotify(`Loaded ${pack.subjects.length} subjects (${pack.label}) at 0 AI quota.`);
  };

  const addSubjects = (
    examName: string,
    subjects: Array<{ subject: string; units: Array<{ unit: string; topics: string[] }> }>,
    status: SyllabusSubject['status'],
    note: string,
    books: string,
    sources: Array<{ title: string; url: string }>
  ) => {
    onUpdateStudent((s) => {
      const next = [...s.syllabi];
      for (const sj of subjects.slice(0, 8)) {
        const entry: SyllabusSubject = {
          subject: sj.subject,
          exam: examName,
          units: sj.units || [],
          books,
          sources,
          status,
          note,
        };
        const idx = next.findIndex((x) => x.subject.toLowerCase() === sj.subject.toLowerCase());
        if (idx >= 0) next[idx] = entry;
        else next.push(entry);
      }
      return { ...s, syllabi: next.slice(0, 10) };
    });
  };

  const handleFileOrTextUpload = async (file?: File) => {
    if (!file && !pastedText.trim()) {
      setError({ message: 'Upload a syllabus file (PDF, image, or TXT) or paste syllabus text first.' });
      return;
    }
    setUploading(true);
    setError(null);
    try {
      const payload = file ? await fileToPayload(file) : undefined;
      const res = await api.uploadSyllabus({
        uid: student.uid,
        role: student.role,
        textContent: pastedText.trim() || undefined,
        file: payload ? { base64: payload.base64, mimeType: payload.mimeType } : undefined,
      });
      if (res.verdict?.verdict === 'mismatch') {
        setError({
          message: `Syllabus rejected for ${student.role}: ${res.verdict.reason}`,
          guidance: 'Upload a syllabus matching your active goal, or switch your goal in Path Explorer first.',
        });
        return;
      }
      const subjects = res.parsed?.subjects || [];
      if (subjects.length === 0) {
        setError({ message: 'Could not extract subjects or units from that syllabus.' });
        return;
      }
      const statusMap: Record<string, SyllabusSubject['status']> = {
        match: 'verified',
        partial: 'partial',
        unknown: 'unverified',
      };
      addSubjects(
        res.parsed?.exam || student.role,
        subjects,
        statusMap[res.verdict?.verdict || 'unknown'] || 'unverified',
        res.verdict?.reason || 'Uploaded syllabus added.',
        res.verdict?.books || '',
        res.sources || []
      );
      setPastedText('');
      onNotify(`Added ${subjects.length} syllabus subject(s).`);
    } catch (err) {
      setError(err instanceof ApiError ? { message: err.message, guidance: err.guidance } : { message: 'Could not process syllabus.' });
    } finally {
      setUploading(false);
    }
  };

  const handleFindOfficial = async () => {
    setSearching(true);
    setError(null);
    try {
      const res = await api.fetchOfficialSyllabus({ uid: student.uid, role: student.role });
      const subjects = res.parsed?.subjects || [];
      if (subjects.length === 0) {
        setError({ message: 'Could not confirm an official syllabus via search. Please upload or paste yours below.' });
        return;
      }
      addSubjects(
        res.parsed?.exam || student.role,
        subjects,
        'auto',
        'Found via Google Search — verify against your official exam notification.',
        '',
        res.sources || []
      );
      onNotify(`Loaded ${subjects.length} official syllabus subject(s).`);
    } catch (err) {
      setError(err instanceof ApiError ? { message: err.message, guidance: err.guidance } : { message: 'Could not search official syllabus.' });
    } finally {
      setSearching(false);
    }
  };

  const nextScope = pickNextSyllabusScope(student.syllabi, student.subject_papers, student.topic_stats);

  return (
    <div className="space-y-6">
      <header className="border-b border-slate-200 pb-5">
        <div className="text-xs text-slate-500">
          {student.role ? `Active goal: ${student.role}` : 'Load a starter multi-subject syllabus below or set your goal in Coach'}
        </div>
        <h1 className="mt-1 text-2xl font-semibold tracking-tight text-slate-900">Syllabus &amp; Multi-Subject Papers</h1>
        <p className="mt-1 text-sm text-slate-600">
          Upload one combined PDF or separate syllabi for multiple subjects of the same exam, fetch official outlines via Google Search, or load a ready-made multi-subject starter pack at 0 AI quota.
        </p>
      </header>

      {/* Clear Multi-Subject Behavior Callout */}
      <section className="rounded-xl border border-slate-200 bg-slate-50/80 p-5">
        <div className="flex items-start gap-3">
          <Layers className="mt-0.5 h-4 w-4 shrink-0 text-teal-700" aria-hidden="true" />
          <div className="text-xs leading-relaxed text-slate-700">
            <strong className="text-slate-900">What Madam Shama does when you upload more than one subject for an exam:</strong>{' '}
            (1) Each subject is parsed and stored separately (up to 10 subjects) without overwriting your earlier uploads.{' '}
            (2) In <strong>Timed Mock Paper</strong>, she automatically rotates to your least-practised subject (breaking ties by your weakest topic accuracy) and schedules a combined <em>All subjects (full paper)</em> every 3rd paper once all subjects have been attempted — or you can manually pick any single subject.{' '}
            (3) <strong>AI Coach</strong> and <strong>Rapid Quiz</strong> automatically read every loaded subject and its units to guide revision.
          </div>
        </div>
      </section>

      {/* Instant 1-Click Multi-Subject Starter Syllabi (0 AI quota) */}
      <section className="rounded-xl border border-slate-200 bg-white p-5">
        <div className="text-xs font-medium text-teal-800">Always available · 0 AI quota</div>
        <h2 className="mt-0.5 text-sm font-semibold text-slate-900">1-Click Multi-Subject Starter Syllabi</h2>
        <div className="mt-3 grid gap-3 md:grid-cols-3">
          {STARTER_MULTI_SUBJECT_SYLLABI.map((pack) => (
            <button
              key={pack.id}
              type="button"
              onClick={() => handleLoadStarterSyllabus(pack)}
              className="flex flex-col justify-between rounded-lg border border-slate-200 bg-slate-50/70 p-3.5 text-left transition-colors hover:border-teal-600 hover:bg-teal-50/40"
            >
              <div>
                <div className="text-[11px] font-medium text-slate-500">
                  {pack.audience} · {pack.subjects.length} subjects
                </div>
                <div className="mt-1 text-sm font-semibold text-slate-900">{pack.label}</div>
                <div className="mt-1 text-[11px] text-slate-600">
                  {pack.subjects.map((s) => s.subject).join(' · ')}
                </div>
              </div>
              <span className="mt-2.5 text-xs font-medium text-teal-700">Load all {pack.subjects.length} subjects →</span>
            </button>
          ))}
        </div>
      </section>

      {error && (
        <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-900">
          <p className="font-medium">{error.message}</p>
          {error.guidance && <p className="mt-1 text-rose-800">{error.guidance}</p>}
        </div>
      )}

      <section className="grid gap-6 rounded-xl border border-slate-200 bg-white p-6 lg:grid-cols-2">
        <div className="space-y-3">
          <h2 className="text-sm font-semibold text-slate-900">Upload or paste your syllabus</h2>
          <label className="flex cursor-pointer items-center justify-center gap-2 rounded-lg border border-dashed border-slate-300 bg-slate-50 px-4 py-4 text-xs font-medium text-slate-700 hover:bg-slate-100">
            <Upload className="h-4 w-4 text-teal-700" aria-hidden="true" />
            Choose PDF, PNG, JPEG, or TXT (max 5 MB)
            <input
              type="file"
              accept=".pdf,.png,.jpg,.jpeg,.txt"
              className="sr-only"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) handleFileOrTextUpload(f);
              }}
            />
          </label>
          <textarea
            rows={3}
            value={pastedText}
            onChange={(e) => setPastedText(e.target.value)}
            placeholder="Or paste syllabus units and topics directly here..."
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-teal-600 focus:outline-none"
          />
          <button
            type="button"
            disabled={uploading || !pastedText.trim()}
            onClick={() => handleFileOrTextUpload()}
            className="inline-flex items-center gap-2 rounded-lg bg-teal-700 px-4 py-2 text-xs font-medium text-white hover:bg-teal-800 disabled:opacity-60"
          >
            {uploading && <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />}
            Parse &amp; verify pasted syllabus
          </button>
        </div>

        <div className="flex flex-col justify-between space-y-4 border-t border-slate-100 pt-4 lg:border-t-0 lg:border-l lg:pt-0 lg:pl-6">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">Find the official syllabus via Google Search</h2>
            <p className="mt-1 text-xs leading-relaxed text-slate-600">
              Madam Shama searches for the official subjects and units for <strong>{student.role}</strong> and attaches source
              links so you can double-check against your exam board.
            </p>
          </div>
          <button
            type="button"
            disabled={searching}
            onClick={handleFindOfficial}
            className="inline-flex w-fit items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-xs font-medium text-slate-800 hover:bg-slate-50 disabled:opacity-60"
          >
            {searching ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" /> : <Search className="h-3.5 w-3.5 text-teal-700" aria-hidden="true" />}
            {searching ? 'Searching official syllabus...' : 'Search official syllabus'}
          </button>
        </div>
      </section>

      {student.syllabi.length > 0 && (
        <section className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="text-sm text-slate-700">
              <strong className="text-slate-900">{student.syllabi.length} subject(s) loaded</strong> · Next scheduled mock paper:{' '}
              <strong className="text-teal-800">{nextScope.label}</strong>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('mock')}
              className="rounded-lg bg-teal-700 px-4 py-2 text-xs font-medium text-white hover:bg-teal-800"
            >
              Take next mock paper
            </button>
          </div>

          <div className="space-y-3">
            {student.syllabi.map((s, idx) => (
              <article key={s.subject} className="rounded-xl border border-slate-200 bg-white p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="text-xs text-slate-500">
                      {s.exam} · Status: {s.status}
                    </div>
                    <h3 className="mt-0.5 text-base font-semibold text-slate-900">{s.subject}</h3>
                    {s.note && <p className="mt-1 text-xs text-slate-600">{s.note}</p>}
                  </div>
                  <button
                    type="button"
                    aria-label={`Remove ${s.subject}`}
                    onClick={() =>
                      onUpdateStudent((u) => ({ ...u, syllabi: u.syllabi.filter((_, i) => i !== idx) }))
                    }
                    className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs text-slate-500 hover:bg-rose-50 hover:text-rose-700"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    Remove
                  </button>
                </div>

                <ul className="mt-3 space-y-1.5 border-t border-slate-100 pt-3 text-sm text-slate-700">
                  {s.units.map((u, uIdx) => (
                    <li key={uIdx}>
                      <strong className="font-medium text-slate-900">{u.unit}</strong>
                      {u.topics.length > 0 ? `: ${u.topics.join(', ')}` : ''}
                    </li>
                  ))}
                </ul>

                {s.books && (
                  <div className="mt-3 border-t border-slate-100 pt-3 text-xs text-slate-600">
                    <strong className="text-slate-800">Recommended resources:</strong> {s.books}
                  </div>
                )}

                {s.sources.length > 0 && (
                  <div className="mt-2 flex flex-wrap gap-3 text-xs">
                    {s.sources.map((src, sIdx) => {
                      const safe = sanitizeExternalUrl(src.url);
                      if (!safe) return null;
                      return (
                        <a
                          key={sIdx}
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
              </article>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
