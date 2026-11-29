import React, { useEffect, useRef, useState } from 'react';
import type { AppMode, HybridInferencePreference, StudentData } from '../types';
import { api, ApiError } from '../services/api';
import { MODE_GUIDE } from '../data/seedData';
import { COACH_SUBJECT_STARTERS } from '../data/zeroQuotaHub';
import { buildFallbackRoadmapData } from '../utils/skillGapRoadmap';
import {
  detectOnDeviceModelStatus,
  getHybridPreference,
  setHybridPreference,
  subscribeHybridPreference,
  type OnDeviceAvailability,
} from '../utils/hybridPreference';
import { getNextMission, getWeakTopics, recentAverage, sanitizeExternalUrl } from '../utils/readiness';
import { FormattedText, ReadAloudButton, speakBrowserText, VoiceMicButton } from './VoiceControls';
import { ArrowRight, ExternalLink, Globe, GraduationCap, Loader2, Send, Square } from 'lucide-react';

const MADAM_SHAMA_IMG = '/src/assets/images/madam_shama_portrait_1795615325937.jpg';

interface CoachViewProps {
  student: StudentData;
  onUpdateStudent: (updater: (prev: StudentData) => StudentData) => void;
  onNavigate: (mode: AppMode) => void;
  onLoadDemo: () => void;
  onLoadHighSchoolDemo: () => void;
  replyLanguage: string;
  readAloud: boolean;
}

export function CoachView({
  student,
  onUpdateStudent,
  onNavigate,
  onLoadDemo,
  onLoadHighSchoolDemo,
  replyLanguage,
  readAloud,
}: CoachViewProps) {
  const [input, setInput] = useState('');
  const [useSearch, setUseSearch] = useState(false);
  const [sending, setSending] = useState(false);
  const [streamingText, setStreamingText] = useState('');
  const [hybridMode, setHybridMode] = useState<HybridInferencePreference>(() => getHybridPreference());
  const [onDeviceStatus, setOnDeviceStatus] = useState<OnDeviceAvailability>('unavailable');
  const [showModeGuide, setShowModeGuide] = useState(false);
  const [error, setError] = useState<{ message: string; guidance?: string } | null>(null);
  const streamAbortRef = useRef<AbortController | null>(null);
  const threadEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const unsub = subscribeHybridPreference(setHybridMode);
    void detectOnDeviceModelStatus().then(setOnDeviceStatus);
    return unsub;
  }, []);

  useEffect(() => {
    threadEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [student.messages.length, streamingText]);

  useEffect(() => {
    return () => {
      streamAbortRef.current?.abort();
    };
  }, []);

  const mission = getNextMission(student);

  const buildContext = (u: StudentData) => {
    const syllabusSummary =
      u.syllabi.length > 0
        ? u.syllabi
            .map((s) => `${s.subject} [${s.units.map((x) => x.unit).join(', ')}]`)
            .join('; ')
        : 'none uploaded yet';
    return (
      `Stage/Qualification: ${u.explorer_profile?.qualification || 'not specified'}. ` +
      `Goal: ${u.role || 'not decided yet'}. ` +
      `Skills & background: ${u.skills || 'not provided yet'}. ` +
      `Loaded syllabus subjects (${u.syllabi.length}): ${syllabusSummary}. ` +
      `Weak topics: ${getWeakTopics(u).join(', ') || 'none yet'}. ` +
      `Quiz avg: ${Math.round(recentAverage(u.quiz_scores))}%, Mock avg: ${Math.round(
        recentAverage(u.mock_scores)
      )}%, Interview avg: ${recentAverage(u.interview_scores).toFixed(1)}/10.`
    );
  };

  const handleStopStreaming = () => {
    streamAbortRef.current?.abort();
  };

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    const text = input.trim();
    if (!text || sending) return;

    setInput('');
    setError(null);
    setStreamingText('');
    const userMsg = { id: `u-${Date.now()}`, role: 'user' as const, content: text };

    onUpdateStudent((prev) => ({
      ...prev,
      messages: [...prev.messages, userMsg],
    }));

    setSending(true);
    let latestStreamed = '';
    try {
      const today = new Date().toISOString().slice(0, 10);

      // Step 1 (Local-first, 0 AI quota): Capture goal and prompt for background/skills instantaneously
      if (student.step === 'ask_role') {
        const cleanedRole = text.replace(/[\r\n<>]+/g, ' ').trim().slice(0, 120);
        const replyText =
          `Wonderful — let us work together toward **${cleanedRole}**.\n\n` +
          `Before I build your prioritized Skill-Gap Roadmap, tell me three quick things:\n` +
          `1. **Where you are now** (your class/grade, degree, or current stream)\n` +
          `2. **Your current skills or strongest subjects** (with an honest level — beginner, intermediate, or strong)\n` +
          `3. **What worries you most** or which chapter feels hardest right now`;
        const assistantMsg = { id: `a-${Date.now()}`, role: 'assistant' as const, content: replyText };
        onUpdateStudent((prev) => ({
          ...prev,
          role: cleanedRole,
          step: 'ask_skills',
          messages: [...prev.messages, assistantMsg],
          activity: prev.activity.includes(today) ? prev.activity : [...prev.activity, today],
        }));
        if (readAloud) speakBrowserText(replyText);
        return;
      }

      // Step 2 (Local-first, 0 AI quota): Build prioritized Skill-Gap Roadmap & 4-week study plan locally without spending free-tier quota
      if (student.step === 'ask_skills') {
        const rd = buildFallbackRoadmapData(student.role, text, null);
        const summaryLines = [
          rd.summary || `Your 4-week study plan for **${student.role}** is ready.`,
          'Open **Path Explorer** to inspect your prioritized **Skill-Gap Roadmap**, verify your baseline in **Skills Check**, or ask me any subject doubt right here.',
          'Your roadmap is saved under **Study Plan**, and from now on I will suggest your weakest topic for quizzes and timed mock papers.',
        ].join('\n\n');

        const assistantMsg = { id: `a-${Date.now()}`, role: 'assistant' as const, content: summaryLines };
        onUpdateStudent((prev) => ({
          ...prev,
          skills: text,
          roadmap_data: rd,
          topics: rd.topics?.length ? rd.topics : prev.topics,
          exam_duration: Number(rd.exam_duration_minutes) || 60,
          assessment: null,
          step: 'coach_mode',
          messages: [...prev.messages, assistantMsg],
          activity: prev.activity.includes(today) ? prev.activity : [...prev.activity, today],
        }));
        if (readAloud) speakBrowserText(summaryLines);
        return;
      }

      // Normal Coach conversation: Live token streaming via Firebase AI Logic generateContentStream()
      const controller = new AbortController();
      streamAbortRef.current = controller;

      const res = await api.coachReplyStream(
        {
          uid: student.uid,
          message: text,
          history: [...student.messages, userMsg].slice(-8),
          context: buildContext(student),
          useSearch,
          replyLanguage,
          inferenceMode: hybridMode,
        },
        (accumulated) => {
          latestStreamed = accumulated;
          setStreamingText(accumulated);
        },
        controller.signal
      );

      const finalContent = (res.text || latestStreamed).trim();
      if (finalContent) {
        const assistantMsg = {
          id: `a-${Date.now()}`,
          role: 'assistant' as const,
          content: finalContent,
          sources: res.sources,
          inferenceSource: res.inferenceSource,
        };
        onUpdateStudent((prev) => ({
          ...prev,
          messages: [...prev.messages, assistantMsg],
          activity: prev.activity.includes(today) ? prev.activity : [...prev.activity, today],
        }));
        if (readAloud) speakBrowserText(finalContent);
      }
    } catch (err) {
      if (latestStreamed.trim()) {
        const partialMsg = {
          id: `a-${Date.now()}`,
          role: 'assistant' as const,
          content: latestStreamed.trim(),
        };
        onUpdateStudent((prev) => ({
          ...prev,
          messages: [...prev.messages, partialMsg],
        }));
      } else if (err instanceof ApiError) {
        setError({ message: err.message, guidance: err.guidance });
      } else {
        setError({ message: 'Could not reach Madam Shama right now. Please try again.' });
      }
    } finally {
      streamAbortRef.current = null;
      setStreamingText('');
      setSending(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Editorial Coach Intro */}
      <section className="grid items-stretch gap-6 rounded-xl border border-slate-200 bg-white p-6 lg:grid-cols-[1fr_auto]">
        <div className="flex flex-col justify-between gap-4">
          <div className="flex items-start gap-4">
            <img
              src={MADAM_SHAMA_IMG}
              alt="Madam Shama, Career and Exam Coach"
              referrerPolicy="no-referrer"
              className="h-16 w-16 shrink-0 rounded-xl object-cover"
            />
            <div>
              <h1 className="text-xl font-semibold tracking-tight text-slate-900">Madam Shama — Career &amp; Exam Coach</h1>
              <p className="mt-1 max-w-2xl text-sm leading-relaxed text-slate-600">
                {student.role
                  ? `Active goal: ${student.role}${student.syllabi.length > 0 ? ` · ${student.syllabi.length} syllabus subject(s) loaded` : ''}. Ask subject doubts, revise weak chapters, or jump into Today’s Mission.`
                  : 'Built for High School juniors (Grades 9–12), college students, and exam aspirants. Tell me your class, subject doubt, or career goal below.'}
              </p>
            </div>
          </div>

          {/* Today's Mission Strip */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 bg-slate-50 px-4 py-3">
            <div className="text-sm text-slate-700">
              <span className="font-semibold text-slate-900">Today’s mission: </span>
              {mission.text}
            </div>
            <button
              type="button"
              onClick={() => onNavigate(mission.targetMode)}
              className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg bg-teal-700 px-3.5 py-2 text-xs font-medium text-white hover:bg-teal-800"
            >
              {mission.cta}
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>

        <div className="flex flex-row flex-wrap items-start gap-2 lg:flex-col lg:justify-between">
          <button
            type="button"
            onClick={() => setShowModeGuide((v) => !v)}
            className="whitespace-nowrap rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-800 hover:bg-slate-50"
          >
            {showModeGuide ? 'Hide how modes help' : 'How every mode helps students'}
          </button>
          <button
            type="button"
            onClick={onLoadHighSchoolDemo}
            className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-teal-200 bg-teal-50 px-3.5 py-2 text-xs font-medium text-teal-800 hover:bg-teal-100"
          >
            <GraduationCap className="h-3.5 w-3.5" aria-hidden="true" />
            High School Starter (Grades 9–12)
          </button>
          {!student.role && (
            <button
              type="button"
              onClick={onLoadDemo}
              className="whitespace-nowrap rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-800 hover:bg-slate-50"
            >
              Load college demo profile
            </button>
          )}
        </div>
      </section>

      {/* High School & Multi-Subject Quick Coach Starters (0 AI quota to browse & prefill) */}
      <section className="rounded-xl border border-slate-200 bg-white p-5">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">
              Subject Coach &amp; High School Doubt Starters
            </h2>
            <p className="mt-0.5 text-xs text-slate-600">
              Click any subject or loaded syllabus unit to prefill a coaching question for Madam Shama — works for High School (Grades 9–12) and college learners alike.
            </p>
          </div>
          {student.syllabi.length > 0 && (
            <span className="text-xs font-medium text-teal-700">
              Coach tracks all {student.syllabi.length} uploaded subject(s)
            </span>
          )}
        </div>

        <div className="mt-3 grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
          {student.syllabi.slice(0, 3).map((subj) => (
            <button
              key={`syl-${subj.subject}`}
              type="button"
              onClick={() =>
                setInput(
                  `Coach me on ${subj.subject} from my uploaded syllabus (${subj.units.map((u) => u.unit).join(', ')}). What should I master first and can you test me with 1 question?`
                )
              }
              className="rounded-lg border border-teal-200 bg-teal-50/40 p-3 text-left transition-colors hover:border-teal-600 hover:bg-teal-50"
            >
              <div className="text-xs font-semibold text-teal-900">
                Your Syllabus · {subj.subject}
              </div>
              <div className="mt-0.5 truncate text-[11px] text-slate-600">
                {subj.units.map((u) => u.unit).join(' · ') || 'Ask a syllabus question'}
              </div>
            </button>
          ))}
          {COACH_SUBJECT_STARTERS.map((starter) => (
            <button
              key={starter.subject}
              type="button"
              onClick={() => setInput(starter.prompt)}
              className="rounded-lg border border-slate-200 bg-slate-50/70 p-3 text-left transition-colors hover:border-teal-600 hover:bg-teal-50/30"
            >
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="font-semibold text-slate-900">{starter.subject}</span>
                <span className="text-[11px] text-slate-500">{starter.stage}</span>
              </div>
              <div className="mt-0.5 line-clamp-2 text-[11px] text-slate-600">{starter.prompt}</div>
            </button>
          ))}
        </div>
      </section>

      {/* Collapsible How Every Mode Helps Students Guide */}
      {showModeGuide && (
        <section className="rounded-xl border border-slate-200 bg-white p-6">
          <div className="mb-4">
            <h2 className="text-base font-semibold text-slate-900">How Every Mode Builds a Stronger Student Future</h2>
            <p className="mt-1 text-xs text-slate-600">
              Every tool connects in one loop: Discover paths → Verify readiness honestly → Plan weekly work → Practise under real pressure → Build portfolio proof → Escalate to human counsellors.
            </p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-xs font-medium text-slate-500">
                  <th className="py-2 pr-4">Stage</th>
                  <th className="py-2 pr-4">Mode</th>
                  <th className="py-2 pr-4">What it does</th>
                  <th className="py-2 pr-4">How it helps the student</th>
                  <th className="py-2 text-right">Open</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {MODE_GUIDE.map((item) => (
                  <tr key={item.mode} className="align-top">
                    <td className="py-3 pr-4 text-xs font-medium text-slate-500">{item.stage}</td>
                    <td className="py-3 pr-4 font-medium text-slate-900 whitespace-nowrap">{item.name}</td>
                    <td className="py-3 pr-4 text-xs leading-relaxed text-slate-600">{item.whatItDoes}</td>
                    <td className="py-3 pr-4 text-xs leading-relaxed text-slate-700">{item.howItHelpsStudents}</td>
                    <td className="py-3 text-right">
                      <button
                        type="button"
                        onClick={() => onNavigate(item.mode)}
                        className="whitespace-nowrap text-xs font-medium text-teal-700 hover:underline"
                      >
                        Open
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Conversation Thread */}
      <section className="rounded-xl border border-slate-200 bg-white">
        <div className="max-h-[480px] space-y-4 overflow-y-auto p-6">
          {student.messages.map((m) => (
            <div key={m.id} className={`flex gap-3 ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}>
              {m.role === 'assistant' && (
                <img
                  src={MADAM_SHAMA_IMG}
                  alt="Madam Shama"
                  referrerPolicy="no-referrer"
                  className="mt-0.5 h-8 w-8 shrink-0 rounded-full object-cover"
                />
              )}
              <div
                className={`max-w-2xl rounded-xl px-4 py-3 ${
                  m.role === 'user'
                    ? 'bg-slate-900 text-white'
                    : 'border border-slate-200 bg-slate-50 text-slate-800'
                }`}
              >
                {m.role === 'user' ? (
                  <p className="text-sm leading-relaxed">{m.content}</p>
                ) : (
                  <>
                    <FormattedText text={m.content} />
                    {m.sources && m.sources.length > 0 && (
                      <div className="mt-3 border-t border-slate-200 pt-2 text-xs">
                        <div className="font-medium text-slate-600">Sources from Google Search:</div>
                        <ul className="mt-1 space-y-1">
                          {m.sources.map((src, i) => {
                            const safe = sanitizeExternalUrl(src.url);
                            if (!safe) return null;
                            return (
                              <li key={i}>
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
                      </div>
                    )}
                    <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                      <span className="text-[11px] text-slate-500">
                        {m.inferenceSource === 'on_device'
                          ? 'On-device · Gemini Nano'
                          : m.inferenceSource === 'in_cloud'
                            ? 'Cloud · Firebase AI Logic'
                            : ''}
                      </span>
                      <ReadAloudButton text={m.content} />
                    </div>
                  </>
                )}
              </div>
            </div>
          ))}
          {sending && streamingText && (
            <div className="flex justify-start gap-3">
              <img
                src={MADAM_SHAMA_IMG}
                alt="Madam Shama"
                referrerPolicy="no-referrer"
                className="mt-0.5 h-8 w-8 shrink-0 rounded-full object-cover"
              />
              <div className="max-w-2xl rounded-xl border border-teal-200 bg-teal-50/40 px-4 py-3 text-slate-800">
                <FormattedText text={streamingText} />
                <div className="mt-2 flex items-center gap-1.5 text-[11px] text-teal-800">
                  <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />
                  Streaming live via Firebase AI Logic...
                </div>
              </div>
            </div>
          )}
          {sending && !streamingText && (
            <div className="flex items-center gap-2 text-xs text-slate-500">
              <Loader2 className="h-4 w-4 animate-spin text-teal-700" aria-hidden="true" />
              Madam Shama is thinking...
            </div>
          )}
          <div ref={threadEndRef} />
        </div>

        {error && (
          <div role="alert" className="mx-6 mb-4 rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-900">
            <p className="font-medium">{error.message}</p>
            {error.guidance && <p className="mt-0.5 text-rose-800">{error.guidance}</p>}
          </div>
        )}

        <form onSubmit={handleSend} className="border-t border-slate-200 p-4">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-3">
            <div className="flex flex-wrap items-center gap-3">
              <div
                className="inline-flex items-center gap-1 rounded-lg bg-slate-100 p-0.5 text-xs"
                role="group"
                aria-label="Hybrid AI inference mode"
              >
                {(
                  [
                    { id: 'prefer_on_device', label: 'Hybrid' },
                    { id: 'only_on_device', label: 'On-device' },
                    { id: 'only_in_cloud', label: 'Cloud' },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setHybridPreference(opt.id)}
                    className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                      hybridMode === opt.id ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
              <span className="text-xs text-slate-500">
                {onDeviceStatus === 'available'
                  ? 'Chrome Gemini Nano ready'
                  : onDeviceStatus === 'downloadable' || onDeviceStatus === 'downloading'
                    ? 'Gemini Nano downloadable · cloud fallback ready'
                    : 'Cloud fallback ready via Firebase AI Logic'}
              </span>
            </div>
            <VoiceMicButton
              label="Voice input"
              onTranscript={(t) => setInput((prev) => `${prev} ${t}`.trim())}
            />
          </div>
          <div className="pb-2.5">
            <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-slate-600">
              <input
                type="checkbox"
                checked={useSearch}
                onChange={(e) => setUseSearch(e.target.checked)}
                className="accent-teal-700"
              />
              <Globe className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
              Use Google Search for latest exam dates and official info (routes to cloud)
            </label>
          </div>
          <div className="flex gap-2">
            <label htmlFor="coach-chat-input" className="sr-only">
              Message Madam Shama
            </label>
            <input
              id="coach-chat-input"
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={
                student.step === 'ask_role'
                  ? 'Type your goal, exam, or course of study...'
                  : student.step === 'ask_skills'
                    ? 'Share where you study/work, your skills, and your worries...'
                    : 'Ask Madam Shama a question or request study guidance...'
              }
              className="flex-1 rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:outline-none"
            />
            {sending ? (
              <button
                type="button"
                onClick={handleStopStreaming}
                className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-slate-800 hover:bg-slate-50"
              >
                <Square className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
                Stop
              </button>
            ) : (
              <button
                type="submit"
                disabled={!input.trim()}
                className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg bg-teal-700 px-4 py-2.5 text-sm font-medium text-white hover:bg-teal-800 disabled:opacity-60"
              >
                <Send className="h-4 w-4" aria-hidden="true" />
                Send
              </button>
            )}
          </div>
        </form>
      </section>
    </div>
  );
}
