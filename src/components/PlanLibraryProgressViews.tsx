import React, { useState } from 'react';
import type { AppMode, QuizQuestion, StudentData } from '../types';
import { api, ApiError, fileToPayload } from '../services/api';
import {
  computeReadinessScore,
  generateStudyPlanIcs,
  getLevelForScore,
  getStreakDays,
  recentAverage,
  validateMcq,
} from '../utils/readiness';
import { ReadinessCard } from './ReadinessCard';
import { AchievementBadgesPanel } from './AchievementBadgesPanel';
import { FormattedText } from './VoiceControls';
import { downloadProgressReportPdf } from '../utils/progressReportPdf';
import { Calendar, Download, Loader2, Trash2, Upload } from 'lucide-react';

interface BaseProps {
  student: StudentData;
  onUpdateStudent: (updater: (prev: StudentData) => StudentData) => void;
  onNavigate: (mode: AppMode) => void;
  onNotify: (msg: string) => void;
}

// ==========================================
// 1. STUDY PLAN
// ==========================================
export function StudyPlanView({ student, onUpdateStudent, onNavigate }: BaseProps) {
  const rd = student.roadmap_data;
  if (!rd) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white p-6">
        <h1 className="text-xl font-semibold text-slate-900">Your Study Plan</h1>
        <p className="mt-2 text-sm text-slate-600">
          Set your goal in <strong>Coach</strong> or pick a path in <strong>Path Explorer</strong> to generate a personalised
          4-week plan.
        </p>
        <button
          type="button"
          onClick={() => onNavigate('explorer')}
          className="mt-4 rounded-lg bg-teal-700 px-4 py-2 text-sm font-medium text-white hover:bg-teal-800"
        >
          Open Path Explorer
        </button>
      </div>
    );
  }

  let totalTasks = 0;
  let completedTasks = 0;
  for (const w of rd.roadmap || []) {
    (w.tasks || []).forEach((_, idx) => {
      totalTasks += 1;
      if (student.done[`w${w.week}-${idx}`]) completedTasks += 1;
    });
  }
  const pct = totalTasks > 0 ? Math.round((100 * completedTasks) / totalTasks) : 0;

  const downloadIcs = () => {
    const ics = generateStudyPlanIcs(rd, student.uid);
    const blob = new Blob([ics], { type: 'text/calendar;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'madam_shama_study_plan.ics';
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 pb-5">
        <div>
          <div className="text-xs text-slate-500">4-week roadmap · {student.role}</div>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-slate-900">Your Study Plan</h1>
          <p className="mt-1 max-w-2xl text-sm text-slate-600">{rd.summary}</p>
        </div>
        <button
          type="button"
          onClick={downloadIcs}
          className="inline-flex shrink-0 items-center gap-2 whitespace-nowrap rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-800 hover:bg-slate-50"
        >
          <Calendar className="h-4 w-4 text-teal-700" aria-hidden="true" />
          Download Google Calendar (.ics)
        </button>
      </header>

      {/* Progress summary */}
      <section className="rounded-xl border border-slate-200 bg-white p-5">
        <div className="flex items-center justify-between text-xs text-slate-600">
          <span className="font-medium text-slate-800">Checklist completion</span>
          <span className="font-mono-num font-semibold text-slate-900">
            {completedTasks}/{totalTasks} tasks ({pct}%)
          </span>
        </div>
        <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-100">
          <div className="h-full rounded-full bg-teal-600 transition-all" style={{ width: `${pct}%` }} />
        </div>
      </section>

      {/* Priority Gaps */}
      {rd.gaps && rd.gaps.length > 0 && (
        <section className="rounded-xl border border-slate-200 bg-white p-5">
          <h2 className="text-sm font-semibold text-slate-900">Priority skill gaps</h2>
          <ul className="mt-3 divide-y divide-slate-100 text-sm">
            {rd.gaps.map((g, idx) => (
              <li key={idx} className="flex flex-wrap items-baseline justify-between gap-2 py-2.5">
                <div>
                  <span className="font-medium text-slate-900">{g.skill}</span>
                  <span className="ml-2 text-xs text-slate-600">— {g.why}</span>
                </div>
                <span
                  className={`text-xs font-semibold ${
                    g.priority === 'High' ? 'text-rose-700' : g.priority === 'Medium' ? 'text-amber-700' : 'text-slate-500'
                  }`}
                >
                  {g.priority} priority
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* Weekly Tasks */}
      <div className="grid gap-4 md:grid-cols-2">
        {(rd.roadmap || []).map((w) => (
          <section key={w.week} className="rounded-xl border border-slate-200 bg-white p-5">
            <div className="text-xs font-medium text-slate-500">Week {w.week}</div>
            <h3 className="mt-0.5 text-base font-semibold text-slate-900">{w.focus}</h3>
            <ul className="mt-3 space-y-2.5">
              {(w.tasks || []).map((task, idx) => {
                const key = `w${w.week}-${idx}`;
                const checked = Boolean(student.done[key]);
                return (
                  <li key={key}>
                    <label className="flex cursor-pointer items-start gap-2.5 text-sm text-slate-700">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={(e) => {
                          const today = new Date().toISOString().slice(0, 10);
                          onUpdateStudent((s) => ({
                            ...s,
                            done: { ...s.done, [key]: e.target.checked },
                            activity: s.activity.includes(today) ? s.activity : [...s.activity, today],
                          }));
                        }}
                        className="mt-1 accent-teal-700"
                      />
                      <span className={checked ? 'text-slate-400 line-through' : ''}>{task}</span>
                    </label>
                  </li>
                );
              })}
            </ul>
          </section>
        ))}
      </div>
    </div>
  );
}

// ==========================================
// 2. MY LIBRARY
// ==========================================
export function LibraryView({
  student,
  onUpdateStudent,
  onNavigate,
  onNotify,
  onLaunchQuiz,
}: BaseProps & { onLaunchQuiz: (qs: QuizQuestion[]) => void }) {
  const [selectedId, setSelectedId] = useState<string>(student.library[0]?.id || '');
  const [action, setAction] = useState<'summarise' | 'ask' | 'quiz'>('summarise');
  const [question, setQuestion] = useState('');
  const [loading, setLoading] = useState(false);
  const [output, setOutput] = useState('');
  const [error, setError] = useState<{ message: string; guidance?: string } | null>(null);

  const selectedDoc = student.library.find((d) => d.id === selectedId) || student.library[0] || null;

  const handleUpload = async (file: File) => {
    setLoading(true);
    setError(null);
    try {
      const payload = await fileToPayload(file);
      const res = await api.libraryAction({
        uid: student.uid,
        action: 'extract',
        file: { base64: payload.base64, mimeType: payload.mimeType },
      });
      const text = (res.text || '').trim();
      if (text.length < 15) {
        setError({ message: `Could not extract readable text from ${file.name}.` });
        return;
      }
      const newDoc = {
        id: `doc-${Date.now()}`,
        name: file.name,
        text,
        added: new Date().toISOString().slice(0, 10),
      };
      onUpdateStudent((s) => ({ ...s, library: [newDoc, ...s.library].slice(0, 20) }));
      setSelectedId(newDoc.id);
      onNotify(`Saved "${file.name}" to your library.`);
    } catch (err) {
      setError(err instanceof ApiError ? { message: err.message, guidance: err.guidance } : { message: 'Could not read file.' });
    } finally {
      setLoading(false);
    }
  };

  const runAction = async () => {
    if (!selectedDoc) return;
    if (action === 'ask' && !question.trim()) {
      setError({ message: 'Type a question about your notes first.' });
      return;
    }
    setLoading(true);
    setError(null);
    setOutput('');
    try {
      const res = await api.libraryAction({
        uid: student.uid,
        action,
        question: question.trim(),
        text: selectedDoc.text,
      });
      if (action === 'quiz') {
        const valid = (res.questions || []).map((q) => validateMcq(q)).filter((q): q is QuizQuestion => Boolean(q));
        if (valid.length >= 3) {
          onLaunchQuiz(valid);
          onNotify('Quiz ready — opening Rapid Quiz.');
          onNavigate('quiz');
        } else {
          setError({ message: 'Could not create enough verified questions from those notes.' });
        }
      } else {
        setOutput(res.output || '');
      }
    } catch (err) {
      setError(err instanceof ApiError ? { message: err.message, guidance: err.guidance } : { message: 'Could not process library document.' });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      <header className="border-b border-slate-200 pb-5">
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900">My Library</h1>
        <p className="mt-1 text-sm text-slate-600">
          Upload study notes, PDFs, or images to summarise them, ask source-only questions, or generate a 5-MCQ active recall
          quiz.
        </p>
      </header>

      {error && (
        <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-900">
          <p className="font-medium">{error.message}</p>
          {error.guidance && <p className="mt-1">{error.guidance}</p>}
        </div>
      )}

      <section className="grid gap-6 lg:grid-cols-[300px_1fr]">
        <div className="space-y-4 rounded-xl border border-slate-200 bg-white p-5">
          <label className="flex cursor-pointer items-center justify-center gap-2 rounded-lg border border-dashed border-slate-300 bg-slate-50 px-3 py-4 text-xs font-medium text-slate-700 hover:bg-slate-100">
            <Upload className="h-4 w-4 text-teal-700" aria-hidden="true" />
            Upload notes (PDF / Image / TXT)
            <input
              type="file"
              accept=".pdf,.png,.jpg,.jpeg,.txt"
              className="sr-only"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) handleUpload(f);
              }}
            />
          </label>

          <div className="space-y-1.5">
            <div className="text-xs font-medium text-slate-500">Saved notes ({student.library.length})</div>
            {student.library.length === 0 ? (
              <p className="text-xs text-slate-500">No notes saved yet.</p>
            ) : (
              student.library.map((doc) => (
                <div
                  key={doc.id}
                  className={`flex items-center justify-between gap-2 rounded-lg border px-3 py-2 text-xs ${
                    selectedDoc?.id === doc.id ? 'border-teal-600 bg-teal-50/50 text-teal-950' : 'border-slate-200 text-slate-700'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => setSelectedId(doc.id)}
                    className="truncate text-left font-medium"
                  >
                    {doc.name}
                  </button>
                  <button
                    type="button"
                    aria-label={`Delete ${doc.name}`}
                    onClick={() =>
                      onUpdateStudent((s) => ({ ...s, library: s.library.filter((d) => d.id !== doc.id) }))
                    }
                    className="shrink-0 text-slate-400 hover:text-rose-700"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              ))
            )}
          </div>
        </div>

        <div className="space-y-4 rounded-xl border border-slate-200 bg-white p-6">
          {!selectedDoc ? (
            <p className="text-sm text-slate-500">Select or upload a note on the left to start working with it.</p>
          ) : (
            <>
              <div>
                <div className="text-xs text-slate-500">Added {selectedDoc.added}</div>
                <h2 className="text-base font-semibold text-slate-900">{selectedDoc.name}</h2>
              </div>

              <div className="flex flex-wrap gap-1 rounded-lg bg-slate-100 p-1">
                {(
                  [
                    ['summarise', 'Summarise notes'],
                    ['ask', 'Ask a question'],
                    ['quiz', 'Quiz me from this'],
                  ] as const
                ).map(([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setAction(id)}
                    className={`rounded-md px-3 py-1.5 text-xs font-medium ${
                      action === id ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              {action === 'ask' && (
                <input
                  type="text"
                  value={question}
                  onChange={(e) => setQuestion(e.target.value)}
                  placeholder="Ask a question answered strictly from this document..."
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-teal-600 focus:outline-none"
                />
              )}

              <button
                type="button"
                disabled={loading}
                onClick={runAction}
                className="inline-flex items-center gap-2 rounded-lg bg-teal-700 px-4 py-2 text-sm font-medium text-white hover:bg-teal-800 disabled:opacity-60"
              >
                {loading && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
                {loading ? 'Working...' : 'Run'}
              </button>

              {output && (
                <div className="border-t border-slate-100 pt-4">
                  <FormattedText text={output} />
                </div>
              )}
            </>
          )}
        </div>
      </section>
    </div>
  );
}

// ==========================================
// 3. MY PROGRESS & ANALYTICS
// ==========================================
function TrendChart({ title, values, maxVal, unit }: { title: string; values: number[]; maxVal: number; unit: string }) {
  const latest = values.length > 0 ? values[values.length - 1] : null;
  const w = 260;
  const h = 88;
  const pad = 10;

  const points = values.map((v, i) => {
    const x = values.length === 1 ? w / 2 : pad + (i / (values.length - 1)) * (w - pad * 2);
    const y = h - pad - (Math.min(maxVal, Math.max(0, v)) / maxVal) * (h - pad * 2);
    return { x, y, v };
  });

  const pathD = points.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ');

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-5">
      <div className="flex items-baseline justify-between gap-2">
        <h3 className="text-xs font-medium text-slate-500">{title}</h3>
        <span className="font-mono-num text-lg font-semibold text-slate-900">
          {latest !== null ? `${latest}${unit}` : '—'}
        </span>
      </div>
      {values.length === 0 ? (
        <p className="mt-6 text-xs text-slate-400">No attempts logged yet.</p>
      ) : (
        <svg viewBox={`0 0 ${w} ${h}`} className="mt-3 h-24 w-full" role="img" aria-label={`${title} trend`}>
          <line x1={pad} y1={h - pad} x2={w - pad} y2={h - pad} stroke="#e2e8f0" strokeWidth="1" />
          <line x1={pad} y1={pad} x2={w - pad} y2={pad} stroke="#f1f5f9" strokeWidth="1" />
          {points.length > 1 && <path d={pathD} fill="none" stroke="#0f766e" strokeWidth="2" strokeLinecap="round" />}
          {points.map((p, i) => (
            <circle key={i} cx={p.x} cy={p.y} r="3.5" fill="#0f766e" />
          ))}
        </svg>
      )}
    </div>
  );
}

export function ProgressView({ student, onNavigate, onNotify }: BaseProps) {
  const score = computeReadinessScore(student);
  const streak = getStreakDays(student.activity);
  const topicEntries = Object.entries(student.topic_stats || {})
    .filter(([, [, n]]) => n >= 1)
    .map(([topic, [c, n]]) => ({ topic, correct: c, total: n, pct: Math.round((100 * c) / n) }))
    .sort((a, b) => a.pct - b.pct);

  const sevenDaysAgo = new Date(Date.now() - 6 * 86400000).toISOString().slice(0, 10);
  const activeLast7 = student.activity.filter((d) => d >= sevenDaysAgo).length;

  const handleDownloadPdf = () => {
    try {
      const { filename } = downloadProgressReportPdf(student);
      onNotify(`Downloaded PDF Progress Report (${filename}).`);
    } catch {
      onNotify('Could not generate the PDF progress report right now. Please try again.');
    }
  };

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 pb-5">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Profile, Badges &amp; Progress</h1>
          <p className="mt-1 text-sm text-slate-600">
            Track unlockable milestone badges, verified skill checks, mock exam trends, and daily consistency.
          </p>
          <div className="mt-2 text-xs text-slate-600">
            <strong className="font-mono-num text-slate-900">{getLevelForScore(score.total)}</strong> ·{' '}
            <span className="font-mono-num">{streak}</span>-day streak · Practised{' '}
            <span className="font-mono-num">{activeLast7}/7</span> recent days
          </div>
        </div>
        <button
          type="button"
          onClick={handleDownloadPdf}
          className="inline-flex shrink-0 items-center gap-2 whitespace-nowrap rounded-lg bg-teal-700 px-4 py-2.5 text-xs font-medium text-white transition-colors hover:bg-teal-800"
        >
          <Download className="h-4 w-4" aria-hidden="true" />
          Download Progress Report
        </button>
      </header>

      <AchievementBadgesPanel student={student} onNavigate={onNavigate} />

      <ReadinessCard student={student} onNavigate={onNavigate} />

      <div className="grid gap-4 md:grid-cols-3">
        <TrendChart title="Voice interviews" values={student.interview_scores} maxVal={10} unit="/10" />
        <TrendChart title="Rapid quizzes" values={student.quiz_scores} maxVal={100} unit="%" />
        <TrendChart title="Timed mock papers" values={student.mock_scores} maxVal={100} unit="%" />
      </div>

      {/* Topic Accuracy */}
      <section className="rounded-xl border border-slate-200 bg-white p-6">
        <h2 className="text-base font-semibold text-slate-900">Topic accuracy breakdown</h2>
        {topicEntries.length === 0 ? (
          <p className="mt-2 text-sm text-slate-500">Take a Skills Check, Rapid Quiz, or Mock Paper to see topic accuracy.</p>
        ) : (
          <div className="mt-4 space-y-3">
            {topicEntries.map((item) => (
              <div key={item.topic} className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-slate-800">
                    {item.topic}
                    {item.pct < 70 && <span className="ml-2 text-amber-700">Focus topic</span>}
                  </span>
                  <span className="font-mono-num text-slate-600">
                    {item.pct}% ({item.correct}/{item.total})
                  </span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
                  <div
                    className={`h-full rounded-full ${item.pct >= 70 ? 'bg-teal-600' : item.pct >= 45 ? 'bg-amber-500' : 'bg-rose-500'}`}
                    style={{ width: `${Math.max(4, item.pct)}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Past Goals Archive */}
      {student.past_goals.length > 0 && (
        <section className="rounded-xl border border-slate-200 bg-white p-6">
          <h2 className="text-base font-semibold text-slate-900">Archived past goals</h2>
          <div className="mt-3 divide-y divide-slate-100 text-sm">
            {[...student.past_goals].reverse().map((pg, i) => (
              <div key={i} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                <div>
                  <strong className="font-medium text-slate-900">{pg.goal}</strong>
                  <span className="ml-2 text-xs text-slate-500">until {pg.until}</span>
                </div>
                <span className="font-mono-num text-xs text-slate-600">
                  {pg.mock_scores.length} mocks (avg {Math.round(recentAverage(pg.mock_scores))}%) · {pg.quiz_scores.length} quizzes · {pg.projects} projects
                </span>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
