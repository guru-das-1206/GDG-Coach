import React, { useState } from 'react';
import type { AppMode, GroundingSource, StudentData } from '../types';
import { api, ApiError, fileToPayload } from '../services/api';
import { formatRelativeReaction, getWeakTopics, sanitizeExternalUrl } from '../utils/readiness';
import { FormattedText, ReadAloudButton, speakBrowserText, VoiceMicButton } from './VoiceControls';
import { CheckCircle2, ExternalLink, HelpCircle, Loader2, Play, Send, Upload, Wrench } from 'lucide-react';

const MADAM_SHAMA_IMG = '/src/assets/images/madam_shama_portrait_1795615325937.jpg';
const INTERVIEWER_IMG = '/src/assets/images/interviewer_portrait_1795615338900.jpg';

interface CommonProps {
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

interface InterviewLogEntry {
  q: string;
  a: string;
  score: number;
  verdict: string;
  reaction: string;
  mistakes: string[];
  better_answer: string;
  mentor_tip: string;
}

export function VoiceInterviewView({ student, onUpdateStudent, onNavigate, onNotify, readAloud }: CommonProps) {
  const [loading, setLoading] = useState(false);
  const [answer, setAnswer] = useState('');
  const [error, setError] = useState<{ message: string; guidance?: string } | null>(null);
  const [session, setSession] = useState<{
    question: string;
    log: InterviewLogEntry[];
    strikes: number;
    weakTotal: number;
    paused: { lesson: string; example: string; retry_question: string } | null;
    report: string | null;
    reactionNote: string;
  } | null>(null);

  if (!student.role) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white p-6">
        <h1 className="text-xl font-semibold text-slate-900">Voice Interview Room</h1>
        <p className="mt-2 text-sm text-slate-600">Set your target role in Coach or Path Explorer first to begin mock interviews.</p>
        <button type="button" onClick={() => onNavigate('explorer')} className="mt-4 rounded-lg bg-teal-700 px-4 py-2 text-sm font-medium text-white">
          Open Path Explorer
        </button>
      </div>
    );
  }

  const startInterview = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.interviewStart({ uid: student.uid, role: student.role });
      setSession({
        question: res.question,
        log: [],
        strikes: 0,
        weakTotal: 0,
        paused: null,
        report: null,
        reactionNote: '',
      });
      if (readAloud) speakBrowserText(res.question);
    } catch (err) {
      setError(err instanceof ApiError ? { message: err.message, guidance: err.guidance } : { message: 'Could not enter interview room.' });
    } finally {
      setLoading(false);
    }
  };

  const conclude = async (log: InterviewLogEntry[], stopped: boolean) => {
    if (log.length === 0) {
      setSession((s) => (s ? { ...s, report: 'No answers recorded yet.' } : null));
      return;
    }
    const avg10 = log.reduce((sum, x) => sum + x.score, 0) / log.length;
    const runPct = Math.round(avg10 * 10);
    const prevRun = student.interview_runs.length ? student.interview_runs[student.interview_runs.length - 1] : null;
    const reactionNote = formatRelativeReaction('interview', runPct, prevRun);

    let report = `Average score: ${avg10.toFixed(1)}/10 across ${log.length} questions.`;
    try {
      const res = await api.interviewReport({ uid: student.uid, role: student.role, log, stopped });
      if (res.report) report = res.report;
    } catch {
      // keep numeric fallback
    }

    onUpdateStudent((prev) => ({
      ...prev,
      interview_runs: [...prev.interview_runs, runPct].slice(-20),
    }));

    setSession((s) => (s ? { ...s, report, reactionNote, paused: null } : null));
    onNotify(`Interview finished · Avg ${avg10.toFixed(1)}/10`);
  };

  const submitAnswer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!session || !answer.trim() || loading) return;
    const submitted = answer.trim();
    setAnswer('');
    setLoading(true);
    setError(null);

    const round = session.log.length % 2 === 0 ? 'HR / behavioural' : 'subject / technical';
    const nextRound = round.startsWith('HR') ? 'subject / technical' : 'HR / behavioural';
    const wouldPause = session.strikes >= 1;

    try {
      const res = await api.interviewTurn({
        uid: student.uid,
        role: student.role,
        round,
        nextRound,
        question: session.question,
        answer: submitted,
        needLesson: wouldPause,
      });

      const ev = res.evaluation;
      const sc = Math.max(0, Math.min(10, Number(ev.score) || 0));
      const entry: InterviewLogEntry = {
        q: session.question,
        a: submitted,
        score: sc,
        verdict: ev.verdict || 'okay',
        reaction: ev.reaction || '',
        mistakes: Array.isArray(ev.mistakes) ? ev.mistakes : [],
        better_answer: ev.better_answer || '',
        mentor_tip: ev.mentor_tip || '',
      };

      const nextLog = [...session.log, entry];
      const weak = sc < 4;
      const nextStrikes = weak ? session.strikes + 1 : 0;
      const nextWeakTotal = session.weakTotal + (weak ? 1 : 0);
      const nextQ = ev.next_question || 'Tell me about a difficult problem you solved methodically.';
      const today = new Date().toISOString().slice(0, 10);

      onUpdateStudent((prev) => ({
        ...prev,
        interview_scores: [...prev.interview_scores, sc].slice(-100),
        activity: prev.activity.includes(today) ? prev.activity : [...prev.activity, today],
      }));

      if (nextWeakTotal >= 4) {
        setSession({ ...session, log: nextLog, strikes: nextStrikes, weakTotal: nextWeakTotal });
        await conclude(nextLog, true);
      } else if (nextLog.length >= IV_TOTAL) {
        setSession({ ...session, log: nextLog, strikes: nextStrikes, weakTotal: nextWeakTotal });
        await conclude(nextLog, false);
      } else if (nextStrikes >= 2 && res.lesson) {
        setSession({
          ...session,
          log: nextLog,
          question: nextQ,
          strikes: nextStrikes,
          weakTotal: nextWeakTotal,
          paused: res.lesson,
        });
      } else {
        setSession({
          ...session,
          log: nextLog,
          question: nextQ,
          strikes: nextStrikes,
          weakTotal: nextWeakTotal,
          paused: null,
        });
        if (readAloud) speakBrowserText(nextQ);
      }
    } catch (err) {
      setError(err instanceof ApiError ? { message: err.message, guidance: err.guidance } : { message: 'Could not review answer.' });
    } finally {
      setLoading(false);
    }
  };

  const lastTurn = session?.log[session.log.length - 1];

  return (
    <div className="space-y-6">
      <header className="border-b border-slate-200 pb-5">
        <div className="text-xs text-slate-500">Target role: {student.role}</div>
        <h1 className="mt-1 text-2xl font-semibold tracking-tight text-slate-900">Voice Interview Room</h1>
        <p className="mt-1 text-sm text-slate-600">
          A strict interviewer asks {IV_TOTAL} alternating HR and technical questions while Madam Shama sits beside you, coaching mistakes after every turn and pausing to teach if two answers fall short.
        </p>
      </header>

      {/* Dual-Panel Visual Room */}
      <section className="grid gap-4 sm:grid-cols-2">
        <div className="flex items-center gap-4 rounded-xl border border-slate-200 bg-white p-4">
          <img
            src={INTERVIEWER_IMG}
            alt="Strict Hiring Interviewer"
            referrerPolicy="no-referrer"
            className="h-16 w-16 shrink-0 rounded-xl object-cover"
          />
          <div>
            <div className="text-sm font-semibold text-slate-900">Strict Interviewer</div>
            <p className="text-xs text-slate-500">Formal hiring panel · Honest 0–10 scoring</p>
          </div>
        </div>
        <div className="flex items-center gap-4 rounded-xl border border-slate-200 bg-white p-4">
          <img
            src={MADAM_SHAMA_IMG}
            alt="Madam Shama Mentor"
            referrerPolicy="no-referrer"
            className="h-16 w-16 shrink-0 rounded-xl object-cover"
          />
          <div>
            <div className="text-sm font-semibold text-slate-900">Madam Shama (Mentor beside you)</div>
            <p className="text-xs text-slate-500">Explains mistakes &amp; pauses for mini-lessons</p>
          </div>
        </div>
      </section>

      {error && (
        <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-900">
          <p className="font-medium">{error.message}</p>
          {error.guidance && <p className="mt-1">{error.guidance}</p>}
        </div>
      )}

      {!session && (
        <section className="rounded-xl border border-slate-200 bg-white p-6">
          <p className="text-sm text-slate-600">
            Speak using your browser microphone or type your answers. Ready when you are.
          </p>
          <button
            type="button"
            disabled={loading}
            onClick={startInterview}
            className="mt-4 inline-flex items-center gap-2 rounded-lg bg-teal-700 px-5 py-2.5 text-sm font-medium text-white hover:bg-teal-800 disabled:opacity-60"
          >
            {loading ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <Play className="h-4 w-4" aria-hidden="true" />}
            Enter interview room
          </button>
        </section>
      )}

      {session && session.report && (
        <section className="space-y-4 rounded-xl border border-slate-200 bg-white p-6">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <h2 className="text-base font-semibold text-slate-900">Closing Interview Report</h2>
            <button type="button" onClick={() => setSession(null)} className="rounded-lg bg-teal-700 px-4 py-2 text-xs font-medium text-white">
              Start new interview
            </button>
          </div>
          {session.reactionNote && <p className="text-sm font-medium text-teal-800">{session.reactionNote}</p>}
          <FormattedText text={session.report} />
        </section>
      )}

      {session && !session.report && session.paused && (
        <section className="space-y-4 rounded-xl border border-amber-200 bg-amber-50/60 p-6">
          <h2 className="text-base font-semibold text-slate-900">Interview paused — quick concept coaching</h2>
          <FormattedText text={session.paused.lesson} />
          {session.paused.example && (
            <p className="text-sm text-slate-700">
              <strong className="text-slate-900">Example:</strong> {session.paused.example}
            </p>
          )}
          <button
            type="button"
            onClick={() =>
              setSession((s) =>
                s ? { ...s, question: s.paused?.retry_question || s.question, paused: null, strikes: 0 } : null
              )
            }
            className="rounded-lg bg-teal-700 px-4 py-2 text-sm font-medium text-white hover:bg-teal-800"
          >
            I understand — resume with a focused retry question
          </button>
        </section>
      )}

      {session && !session.report && !session.paused && (
        <div className="space-y-5">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>
              Question {session.log.length + 1} of {IV_TOTAL}
            </span>
            <button
              type="button"
              onClick={() => conclude(session.log, false)}
              className="font-medium text-slate-600 hover:text-slate-900"
            >
              End interview early
            </button>
          </div>

          {lastTurn && (
            <div className="grid gap-4 md:grid-cols-2">
              <div className="rounded-xl border border-slate-200 bg-white p-4">
                <div className="flex items-center justify-between text-xs text-slate-500">
                  <span className="font-semibold text-slate-800">Interviewer Verdict</span>
                  <span className="font-mono-num font-semibold text-slate-900">
                    {lastTurn.score}/10 · {lastTurn.verdict}
                  </span>
                </div>
                <p className="mt-2 text-sm text-slate-700">{lastTurn.reaction}</p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                <div className="text-xs font-semibold text-teal-800">Madam Shama’s Coaching Note</div>
                {lastTurn.mistakes.length > 0 && (
                  <ul className="mt-1.5 list-disc pl-4 text-xs text-slate-700">
                    {lastTurn.mistakes.map((m, i) => (
                      <li key={i}>{m}</li>
                    ))}
                  </ul>
                )}
                <p className="mt-2 text-xs text-slate-700">
                  <strong className="text-slate-900">Stronger framing:</strong> {lastTurn.better_answer}
                </p>
                <p className="mt-1 text-xs text-teal-800">{lastTurn.mentor_tip}</p>
              </div>
            </div>
          )}

          <section className="rounded-xl border border-slate-200 bg-white p-6">
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="text-xs font-medium text-slate-500">Interviewer asks</div>
                <p className="mt-1.5 text-base font-medium text-slate-900">{session.question}</p>
              </div>
              <ReadAloudButton text={session.question} />
            </div>

            <form onSubmit={submitAnswer} className="mt-5 space-y-3">
              <textarea
                rows={4}
                value={answer}
                onChange={(e) => setAnswer(e.target.value)}
                placeholder="Type your response or tap Speak to answer aloud..."
                className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:border-teal-600 focus:outline-none"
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
export function DoubtSolverView({ student, onUpdateStudent }: CommonProps) {
  const [question, setQuestion] = useState('');
  const [helpLevel, setHelpLevel] = useState<'Hint only' | 'Step-by-step' | 'Full solution'>('Step-by-step');
  const [file, setFile] = useState<File | null>(null);
  const [loading, setLoading] = useState(false);
  const [answer, setAnswer] = useState('');
  const [error, setError] = useState<{ message: string; guidance?: string } | null>(null);

  const handleSolve = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!question.trim() && !file) {
      setError({ message: 'Type a question or attach an image/PDF first.' });
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const payloadFile = file ? await fileToPayload(file) : undefined;
      const res = await api.solveDoubt({
        uid: student.uid,
        role: student.role || 'general study',
        question: question.trim(),
        helpLevel,
        file: payloadFile ? { base64: payloadFile.base64, mimeType: payloadFile.mimeType } : undefined,
      });
      setAnswer(res.answer);
      const today = new Date().toISOString().slice(0, 10);
      onUpdateStudent((prev) => ({
        ...prev,
        activity: prev.activity.includes(today) ? prev.activity : [...prev.activity, today],
      }));
    } catch (err) {
      setError(err instanceof ApiError ? { message: err.message, guidance: err.guidance } : { message: 'Could not solve doubt.' });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      <header className="border-b border-slate-200 pb-5">
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Doubt Solver</h1>
        <p className="mt-1 text-sm text-slate-600">
          Stuck on a concept or textbook problem? Choose whether you want a gentle hint, step-by-step scaffolding, or a full worked solution.
        </p>
      </header>

      <form onSubmit={handleSolve} className="space-y-4 rounded-xl border border-slate-200 bg-white p-6">
        <textarea
          rows={4}
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          placeholder="Paste or explain your question here..."
          className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:border-teal-600 focus:outline-none"
        />
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3">
            <VoiceMicButton label="Dictate doubt" onTranscript={(t) => setQuestion((p) => `${p} ${t}`.trim())} />
            <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50">
              <Upload className="h-3.5 w-3.5" aria-hidden="true" />
              {file ? file.name : 'Attach photo / PDF'}
              <input
                type="file"
                accept=".png,.jpg,.jpeg,.pdf,.txt"
                className="sr-only"
                onChange={(e) => setFile(e.target.files?.[0] || null)}
              />
            </label>
          </div>
          <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1">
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
          <p role="alert" className="text-sm font-medium text-rose-700">
            {error.message} {error.guidance || ''}
          </p>
        )}

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={loading}
            className="inline-flex items-center gap-2 rounded-lg bg-teal-700 px-5 py-2 text-sm font-medium text-white hover:bg-teal-800 disabled:opacity-60"
          >
            {loading ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <HelpCircle className="h-4 w-4" aria-hidden="true" />}
            Ask Madam Shama
          </button>
        </div>
      </form>

      {answer && (
        <section className="rounded-xl border border-slate-200 bg-white p-6">
          <div className="mb-3 flex items-center justify-between border-b border-slate-100 pb-2">
            <span className="text-xs font-semibold text-teal-800">Madam Shama ({helpLevel})</span>
            <ReadAloudButton text={answer} />
          </div>
          <FormattedText text={answer} />
        </section>
      )}
    </div>
  );
}

// ==========================================
// 3. HANDS-ON SKILL BUILDER (WITH VIVA)
// ==========================================
export function SkillBuilderView({ student, onUpdateStudent, onNavigate, onNotify }: CommonProps) {
  const [loading, setLoading] = useState(false);
  const [customSkill, setCustomSkill] = useState('');
  const [error, setError] = useState<{ message: string; guidance?: string } | null>(null);
  const [project, setProject] = useState<{
    skill: string;
    practiceOnly: boolean;
    title: string;
    why: string;
    tools: Array<{ name: string; how_to_use: string }>;
    steps: string[];
    deliverable: string;
    research: string;
    sources: GroundingSource[];
    checkedSteps: Record<number, boolean>;
    stage: 'build' | 'viva' | 'done';
    submission: string;
    proofFile?: { base64: string; mimeType: string; name: string };
    vivaQuestions: string[];
    vivaAnswers: Record<number, string>;
    review?: { passed: boolean; feedback: string };
  } | null>(null);

  if (!student.role) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white p-6">
        <h1 className="text-xl font-semibold text-slate-900">Hands-on Skill Builder</h1>
        <p className="mt-2 text-sm text-slate-600">Set your goal first so Madam Shama can assign a targeted mini-project.</p>
        <button type="button" onClick={() => onNavigate('explorer')} className="mt-4 rounded-lg bg-teal-700 px-4 py-2 text-sm font-medium text-white">
          Open Path Explorer
        </button>
      </div>
    );
  }

  const gapSkills = (student.roadmap_data?.gaps || []).map((g) => g.skill);
  const pool = Array.from(new Set([...gapSkills, ...getWeakTopics(student), ...student.topics]));
  const coachSkill = pool.length > 0 ? pool[student.skill_projects_completed % pool.length] : student.role;

  const startProject = async (skill: string, practiceOnly: boolean) => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.buildSkillProject({ uid: student.uid, role: student.role, skill });
      if (!res.project || !Array.isArray(res.project.steps)) {
        setError({ message: 'Could not design project right now.' });
        return;
      }
      setProject({
        skill,
        practiceOnly,
        title: res.project.title || skill,
        why: res.project.why || '',
        tools: res.project.tools || [],
        steps: res.project.steps,
        deliverable: res.project.deliverable || '',
        research: res.research || '',
        sources: res.sources || [],
        checkedSteps: {},
        stage: 'build',
        submission: '',
        vivaQuestions: [],
        vivaAnswers: {},
      });
    } catch (err) {
      setError(err instanceof ApiError ? { message: err.message, guidance: err.guidance } : { message: 'Could not create project.' });
    } finally {
      setLoading(false);
    }
  };

  const submitForViva = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!project) return;
    if (project.submission.trim().length < 25 && !project.proofFile) {
      setError({ message: 'Please describe what you built (at least a few sentences) or upload proof.' });
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await api.generateSkillViva({
        uid: student.uid,
        projectTitle: project.title,
        steps: project.steps,
        submission: project.submission,
        file: project.proofFile ? { base64: project.proofFile.base64, mimeType: project.proofFile.mimeType } : undefined,
      });
      setProject({ ...project, vivaQuestions: res.questions || [], stage: 'viva' });
    } catch (err) {
      setError(err instanceof ApiError ? { message: err.message, guidance: err.guidance } : { message: 'Could not prepare viva questions.' });
    } finally {
      setLoading(false);
    }
  };

  const submitViva = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!project) return;
    setLoading(true);
    setError(null);
    try {
      const pairs: Array<[string, string]> = project.vivaQuestions.map((q, i) => [q, project.vivaAnswers[i] || '']);
      const res = await api.reviewSkillWork({
        uid: student.uid,
        projectTitle: project.title,
        steps: project.steps,
        deliverable: project.deliverable,
        submission: project.submission,
        vivaPairs: pairs,
        file: project.proofFile ? { base64: project.proofFile.base64, mimeType: project.proofFile.mimeType } : undefined,
      });
      const passed = Boolean(res.review?.passed);
      if (passed && !project.practiceOnly) {
        const today = new Date().toISOString().slice(0, 10);
        onUpdateStudent((prev) => ({
          ...prev,
          skill_projects_completed: prev.skill_projects_completed + 1,
          activity: prev.activity.includes(today) ? prev.activity : [...prev.activity, today],
        }));
      }
      setProject({ ...project, review: res.review, stage: 'done' });
      onNotify(passed ? 'Project verified and added to your readiness score.' : 'Review feedback ready — improve and resubmit.');
    } catch (err) {
      setError(err instanceof ApiError ? { message: err.message, guidance: err.guidance } : { message: 'Could not review project.' });
    } finally {
      setLoading(false);
    }
  };

  const allStepsTicked = project ? project.steps.every((_, i) => Boolean(project.checkedSteps[i])) : false;

  return (
    <div className="space-y-6">
      <header className="border-b border-slate-200 pb-5">
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Hands-on Skill Builder</h1>
        <p className="mt-1 text-sm text-slate-600">
          Madam Shama finds real free tools and tutorials via Google Search, sets a 3-step portfolio mini-project, and verifies genuine understanding with a 2-question viva.
        </p>
      </header>

      {error && (
        <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-900">
          <p className="font-medium">{error.message}</p>
          {error.guidance && <p className="mt-1">{error.guidance}</p>}
        </div>
      )}

      <section className="rounded-xl border border-slate-200 bg-white p-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="text-xs text-slate-500">Coach-selected skill for readiness credit</div>
            <h2 className="mt-0.5 text-lg font-semibold text-slate-900">{coachSkill}</h2>
          </div>
          <button
            type="button"
            disabled={loading}
            onClick={() => startProject(coachSkill, false)}
            className="inline-flex items-center gap-2 rounded-lg bg-teal-700 px-4 py-2.5 text-sm font-medium text-white hover:bg-teal-800 disabled:opacity-60"
          >
            {loading ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <Wrench className="h-4 w-4" aria-hidden="true" />}
            Assign my project
          </button>
        </div>

        <div className="mt-4 flex flex-wrap gap-2 border-t border-slate-100 pt-4">
          <input
            type="text"
            value={customSkill}
            onChange={(e) => setCustomSkill(e.target.value)}
            placeholder="Or practise a different skill (practice only, no readiness points)..."
            className="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-900"
          />
          <button
            type="button"
            disabled={loading || !customSkill.trim()}
            onClick={() => startProject(customSkill.trim(), true)}
            className="rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-60"
          >
            Create practice project
          </button>
        </div>
      </section>

      {project && (
        <section className="space-y-5 rounded-xl border border-slate-200 bg-white p-6">
          <div>
            <div className="text-xs text-slate-500">
              {project.skill} {project.practiceOnly ? '· Practice only' : '· Counts toward Verified Projects'}
            </div>
            <h3 className="mt-1 text-lg font-semibold text-slate-900">{project.title}</h3>
            <p className="mt-1 text-sm text-slate-600">{project.why}</p>
          </div>

          {project.tools.length > 0 && (
            <div className="border-t border-slate-100 pt-4">
              <h4 className="text-xs font-semibold text-slate-800">Tools you will use</h4>
              <ul className="mt-2 space-y-1 text-xs text-slate-700">
                {project.tools.map((t, i) => (
                  <li key={i}>
                    <strong className="text-slate-900">{t.name}:</strong> {t.how_to_use}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {project.sources.length > 0 && (
            <div className="border-t border-slate-100 pt-4">
              <h4 className="text-xs font-semibold text-slate-800">Resources found via Google Search</h4>
              <ul className="mt-2 flex flex-wrap gap-3 text-xs">
                {project.sources.map((src, i) => {
                  const safe = sanitizeExternalUrl(src.url);
                  if (!safe) return null;
                  return (
                    <li key={i}>
                      <a href={safe} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-teal-700 hover:underline">
                        {src.title}
                        <ExternalLink className="h-3 w-3" aria-hidden="true" />
                      </a>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}

          <div className="border-t border-slate-100 pt-4">
            <h4 className="text-xs font-semibold text-slate-800">Project steps (check each as you complete it)</h4>
            <div className="mt-2 space-y-2">
              {project.steps.map((st, idx) => (
                <label key={idx} className="flex cursor-pointer items-start gap-2.5 text-sm text-slate-700">
                  <input
                    type="checkbox"
                    checked={Boolean(project.checkedSteps[idx])}
                    onChange={(e) =>
                      setProject({
                        ...project,
                        checkedSteps: { ...project.checkedSteps, [idx]: e.target.checked },
                      })
                    }
                    className="mt-1 accent-teal-700"
                  />
                  <span>{st}</span>
                </label>
              ))}
            </div>
            <p className="mt-3 text-xs text-slate-600">
              <strong className="text-slate-800">Deliverable:</strong> {project.deliverable}
            </p>
          </div>

          {project.stage === 'build' && (
            <form onSubmit={submitForViva} className="space-y-3 border-t border-slate-100 pt-4">
              <textarea
                rows={4}
                value={project.submission}
                onChange={(e) => setProject({ ...project, submission: e.target.value })}
                placeholder="Describe what you built, key findings, or paste queries/code..."
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
              />
              <div className="flex flex-wrap items-center justify-between gap-3">
                <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50">
                  <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                  {project.proofFile ? project.proofFile.name : 'Attach screenshot / PDF proof (optional)'}
                  <input
                    type="file"
                    accept=".png,.jpg,.jpeg,.pdf,.txt"
                    className="sr-only"
                    onChange={async (e) => {
                      const f = e.target.files?.[0];
                      if (f) {
                        const payload = await fileToPayload(f);
                        setProject((p) => (p ? { ...p, proofFile: payload } : null));
                      }
                    }}
                  />
                </label>
                <button
                  type="submit"
                  disabled={loading || !allStepsTicked}
                  className="inline-flex items-center gap-2 rounded-lg bg-teal-700 px-4 py-2 text-sm font-medium text-white hover:bg-teal-800 disabled:opacity-50"
                >
                  {loading && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
                  Submit work for 2-question viva
                </button>
              </div>
            </form>
          )}

          {project.stage === 'viva' && (
            <form onSubmit={submitViva} className="space-y-4 border-t border-slate-100 pt-4">
              <h4 className="text-sm font-semibold text-slate-900">Quick Viva Verification</h4>
              <p className="text-xs text-slate-600">Answer in your own words to confirm you built and understood this project.</p>
              {project.vivaQuestions.map((vq, idx) => (
                <div key={idx}>
                  <label className="block text-xs font-medium text-slate-800">
                    {idx + 1}. {vq}
                  </label>
                  <textarea
                    rows={2}
                    value={project.vivaAnswers[idx] || ''}
                    onChange={(e) =>
                      setProject({
                        ...project,
                        vivaAnswers: { ...project.vivaAnswers, [idx]: e.target.value },
                      })
                    }
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
                  />
                </div>
              ))}
              <button
                type="submit"
                disabled={loading}
                className="inline-flex items-center gap-2 rounded-lg bg-teal-700 px-4 py-2 text-sm font-medium text-white hover:bg-teal-800"
              >
                {loading && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
                Submit viva answers
              </button>
            </form>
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
                {project.review.passed ? 'Project Verified' : 'Needs Revision'}
              </div>
              <p className="mt-1">{project.review.feedback}</p>
            </div>
          )}
        </section>
      )}
    </div>
  );
}
