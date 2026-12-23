import React, { useEffect, useMemo, useRef, useState } from 'react';
import type { AppMode, CoachAnswerStyle, HybridInferencePreference, StudentData } from '../types';
import { api, ApiError } from '../services/api';
import { MODE_GUIDE } from '../data/seedData';
import { buildFallbackRoadmapData } from '../utils/skillGapRoadmap';
import {
  buildCoachRuntimeVars,
  buildContextualStarters,
  buildPersonalizedCoachContext,
  COACH_ANSWER_STYLE_OPTIONS,
  parseCoachFollowUps,
  suggestCoachAction,
} from '../utils/coachPrompt';
import {
  formatCleanGoalTagline,
  getFirstName,
  isDirectStudentQuestion,
  resolveSignedInDisplayName,
} from '../utils/studentIdentity';
import {
  detectOnDeviceModelStatus,
  getHybridPreference,
  setHybridPreference,
  subscribeHybridPreference,
  type OnDeviceAvailability,
} from '../utils/hybridPreference';
import { computeReadinessScore, getNextMission, sanitizeExternalUrl } from '../utils/readiness';
import { detectSensitivePersonalData } from '../utils/privacyCompliance';
import { HonestDiagnosticPanel } from './HonestDiagnosticPanel';
import { FormattedText, ReadAloudButton, speakBrowserText, VoiceMicButton } from './VoiceControls';
import {
  ArrowRight,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  ExternalLink,
  Globe,
  GraduationCap,
  Loader2,
  RotateCcw,
  Send,
  Square,
} from 'lucide-react';

const MADAM_SHAMA_IMG = '/src/assets/images/madam_shama_portrait_1795615325937.jpg';

interface CoachViewProps {
  student: StudentData;
  googleDisplayName?: string;
  onUpdateStudent: (updater: (prev: StudentData) => StudentData) => void;
  onNavigate: (mode: AppMode) => void;
  onLoadDemo: () => void;
  onLoadHighSchoolDemo: () => void;
  replyLanguage: string;
  readAloud: boolean;
}

export function CoachView({
  student,
  googleDisplayName = '',
  onUpdateStudent,
  onNavigate,
  onLoadDemo,
  onLoadHighSchoolDemo,
  replyLanguage,
  readAloud,
}: CoachViewProps) {
  const [input, setInput] = useState('');
  const [answerStyle, setAnswerStyle] = useState<CoachAnswerStyle>('direct');
  const [useSearch, setUseSearch] = useState(false);
  const [sending, setSending] = useState(false);
  const [streamingText, setStreamingText] = useState('');
  const [hybridMode, setHybridMode] = useState<HybridInferencePreference>(() => getHybridPreference());
  const [onDeviceStatus, setOnDeviceStatus] = useState<OnDeviceAvailability>('unavailable');
  const [showTools, setShowTools] = useState(false);
  const [showMoreStarters, setShowMoreStarters] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [lastFailedPrompt, setLastFailedPrompt] = useState<string | null>(null);
  const [error, setError] = useState<{ message: string; guidance?: string } | null>(null);
  const streamAbortRef = useRef<AbortController | null>(null);
  const threadEndRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const unsub = subscribeHybridPreference(setHybridMode);
    void detectOnDeviceModelStatus().then((status) => {
      setOnDeviceStatus(status);
      if (status !== 'available' && getHybridPreference() === 'only_on_device') {
        setHybridPreference('prefer_on_device');
      }
    });
    return unsub;
  }, []);

  useEffect(() => {
    if (student.messages.length > 1 || streamingText) {
      threadEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
    }
  }, [student.messages.length, streamingText]);

  useEffect(() => {
    return () => {
      streamAbortRef.current?.abort();
    };
  }, []);

  const effectiveDisplayName = useMemo(
    () => (googleDisplayName ? resolveSignedInDisplayName(student.displayName, googleDisplayName) : student.displayName),
    [student.displayName, googleDisplayName]
  );
  const firstName = getFirstName(effectiveDisplayName);
  const cleanGoalTagline = useMemo(
    () => formatCleanGoalTagline(student.role, student.explorer_profile?.qualification),
    [student.role, student.explorer_profile?.qualification]
  );
  const readinessTotal = computeReadinessScore(student).total;
  const mission = getNextMission(student);
  const starters = useMemo(() => buildContextualStarters(student), [student]);
  const streamingClean = useMemo(() => parseCoachFollowUps(streamingText).body, [streamingText]);
  const piiWarnings = useMemo(() => detectSensitivePersonalData(input), [input]);
  const effectiveInferenceMode: HybridInferencePreference =
    onDeviceStatus !== 'available' && hybridMode === 'only_on_device' ? 'only_in_cloud' : hybridMode;
  const activeStyleMeta = useMemo(
    () => COACH_ANSWER_STYLE_OPTIONS.find((s) => s.id === answerStyle) || COACH_ANSWER_STYLE_OPTIONS[0],
    [answerStyle]
  );

  const handleStopStreaming = () => {
    streamAbortRef.current?.abort();
  };

  const handleCopy = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      window.setTimeout(() => setCopiedId((cur) => (cur === id ? null : cur)), 1800);
    } catch {
      // Clipboard unavailable in restricted context
    }
  };

  const submitMessage = async (rawText: string, styleOverride?: CoachAnswerStyle, skipUserAppend = false) => {
    const text = rawText.trim();
    if (!text || sending) return;

    const chosenStyle = styleOverride ?? answerStyle;
    if (styleOverride) setAnswerStyle(styleOverride);
    setInput('');
    setError(null);
    setLastFailedPrompt(null);
    setStreamingText('');

    const userMsg = { id: `u-${Date.now()}`, role: 'user' as const, content: text };
    const nextHistory = skipUserAppend ? student.messages.slice(-8) : [...student.messages, userMsg].slice(-8);

    if (!skipUserAppend) {
      onUpdateStudent((prev) => ({
        ...prev,
        messages: [...prev.messages, userMsg],
      }));
    }

    setSending(true);
    let latestStreamed = '';
    try {
      const today = new Date().toISOString().slice(0, 10);

      // Step 1 (Local-first, 0 AI quota): Only treat as a goal if it looks like a goal, NOT a real student question
      if (student.step === 'ask_role' && !isDirectStudentQuestion(text)) {
        const sanitizedRaw = text.replace(/[\r\n<>]+/g, ' ').trim().slice(0, 120);
        const cleanedRole = formatCleanGoalTagline(sanitizedRaw, student.explorer_profile?.qualification) || sanitizedRaw;
        const nameGreeting = firstName ? `, ${firstName}` : '';
        const replyText =
          `Great choice${nameGreeting} — let us focus on **${cleanedRole}**.\n\n` +
          `Tell me 3 quick things so I can tailor every answer to you:\n` +
          `- **Current stage:** your class, degree, or stream\n` +
          `- **Current level:** strongest subjects or skills right now\n` +
          `- **Biggest hurdle:** the chapter or exam part that feels hardest`;
        const assistantMsg = {
          id: `a-${Date.now()}`,
          role: 'assistant' as const,
          content: replyText,
          followUps: [
            'Build me a 1-week starter plan',
            `Quiz me on ${cleanedRole} basics`,
            'Compare realistic backup options',
          ],
          recommendedAction: { label: 'Explore paths', mode: 'explorer' as AppMode },
        };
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

      // Step 2 (Local-first, 0 AI quota): Only build roadmap if the student is sharing background, not asking a direct doubt
      if (student.step === 'ask_skills' && !isDirectStudentQuestion(text)) {
        const rd = buildFallbackRoadmapData(student.role, text, null);
        const summaryLines = [
          rd.summary || `Your 4-week study plan for **${student.role}** is ready.`,
          'Next, verify your baseline in **Skills Check** or ask me any specific doubt right here using **Direct** or **Step-by-step** mode.',
        ].join('\n\n');

        const assistantMsg = {
          id: `a-${Date.now()}`,
          role: 'assistant' as const,
          content: summaryLines,
          followUps: [
            'What should I study first today?',
            'Quiz me on my weakest topic',
            'Break down Week 1 into daily steps',
          ],
          recommendedAction: { label: 'Open Skills Check', mode: 'skillcheck' as AppMode },
        };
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

      // Live token streaming via Firebase AI Logic Hybrid Inference (with automatic fallback)
      const controller = new AbortController();
      streamAbortRef.current = controller;

      const routingLabel =
        effectiveInferenceMode === 'only_on_device' && onDeviceStatus === 'available'
          ? 'On-device · Gemini Nano'
          : effectiveInferenceMode === 'prefer_on_device' && onDeviceStatus === 'available'
            ? 'Hybrid · Gemini Nano + Firebase AI Logic'
            : 'Cloud · Firebase AI Logic';

      const contextVars = buildCoachRuntimeVars(student, {
        overrideName: effectiveDisplayName,
        routingMode: routingLabel,
      });

      const context = buildPersonalizedCoachContext(student, {
        overrideName: effectiveDisplayName,
        question: text,
        routingMode: routingLabel,
      });

      const res = await api.coachReplyStream(
        {
          uid: student.uid,
          message: text,
          history: nextHistory,
          context,
          useSearch,
          replyLanguage,
          inferenceMode: effectiveInferenceMode,
          studentName: effectiveDisplayName,
          answerStyle: chosenStyle,
          contextVars,
        },
        (accumulated) => {
          latestStreamed = accumulated;
          setStreamingText(accumulated);
        },
        controller.signal
      );

      const rawFinal = (res.text || latestStreamed).trim();
      if (rawFinal) {
        const parsed = parseCoachFollowUps(rawFinal);
        const body = parsed.body || rawFinal;
        const recommendedAction = suggestCoachAction(text, body, Boolean(student.role));
        const assistantMsg = {
          id: `a-${Date.now()}`,
          role: 'assistant' as const,
          content: body,
          sources: res.sources,
          inferenceSource: res.inferenceSource,
          followUps: parsed.followUps.length > 0 ? parsed.followUps : undefined,
          recommendedAction,
        };
        onUpdateStudent((prev) => ({
          ...prev,
          messages: [...prev.messages, assistantMsg],
          activity: prev.activity.includes(today) ? prev.activity : [...prev.activity, today],
        }));
        if (readAloud) speakBrowserText(body);
      }
    } catch (err) {
      if (latestStreamed.trim()) {
        const parsed = parseCoachFollowUps(latestStreamed);
        const partialMsg = {
          id: `a-${Date.now()}`,
          role: 'assistant' as const,
          content: parsed.body || latestStreamed.trim(),
        };
        onUpdateStudent((prev) => ({
          ...prev,
          messages: [...prev.messages, partialMsg],
        }));
      } else {
        setLastFailedPrompt(text);
        if (err instanceof ApiError) {
          setError({ message: err.message, guidance: err.guidance });
        } else {
          setError({
            message: 'Could not reach Madam Shama right now.',
            guidance: 'Your question is saved — click Retry or try switching between Hybrid and Cloud mode.',
          });
        }
      }
    } finally {
      streamAbortRef.current = null;
      setStreamingText('');
      setSending(false);
    }
  };

  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void submitMessage(input);
  };

  const lastAssistantId = useMemo(() => {
    for (let i = student.messages.length - 1; i >= 0; i--) {
      if (student.messages[i].role === 'assistant') return student.messages[i].id;
    }
    return null;
  }, [student.messages]);

  const showStarterRow = student.messages.length <= 2 || showMoreStarters;

  return (
    <div className="space-y-4">
      {/* Calm, Personal Header */}
      <section className="flex flex-col gap-3 border-b border-slate-200 pb-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3.5">
          <img
            src={MADAM_SHAMA_IMG}
            alt="Madam Shama, Career and Exam Coach"
            referrerPolicy="no-referrer"
            className="h-12 w-12 shrink-0 rounded-full object-cover ring-1 ring-slate-200"
          />
          <div className="min-w-0">
            <h1 className="truncate text-lg font-semibold tracking-tight text-slate-900 sm:text-xl">
              {firstName ? `Hi, ${firstName}` : 'Madam Shama'}
            </h1>
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-600">
              <span>{cleanGoalTagline || 'Ask any doubt or share your exam goal'}</span>
              {student.syllabi.length > 0 && (
                <>
                  <span aria-hidden="true" className="text-slate-300">·</span>
                  <span>{student.syllabi.length} syllabus subject(s)</span>
                </>
              )}
              {student.role && (
                <>
                  <span aria-hidden="true" className="text-slate-300">·</span>
                  <span className="font-mono-num">{readinessTotal}% ready</span>
                </>
              )}
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={() => onNavigate(mission.targetMode)}
          className="inline-flex min-h-[40px] shrink-0 items-center justify-center gap-1.5 self-start whitespace-nowrap rounded-lg bg-teal-700 px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-teal-800 sm:self-auto"
        >
          {mission.cta}
          <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      </section>

      {/* 3 Readiness Divisions (Beginner / Intermediate / Exam Ready) + Honest Analysis */}
      <HonestDiagnosticPanel
        student={student}
        compact
        onChangeDivision={(div) =>
          onUpdateStudent((prev) => ({ ...prev, readiness_division: div }))
        }
        onNavigate={onNavigate}
        onSelectEasierPath={(path) => {
          onUpdateStudent((prev) => {
            const existing = prev.explorer?.paths || [];
            const alreadyIn = existing.some((p) => p.title.toLowerCase() === path.title.toLowerCase());
            const nextPaths = alreadyIn ? existing : [path, ...existing];
            return {
              ...prev,
              explorer: {
                paths: nextPaths,
                date: prev.explorer?.date || new Date().toISOString().slice(0, 10),
              },
              selected_path_id: alreadyIn
                ? existing.find((p) => p.title.toLowerCase() === path.title.toLowerCase())?.id
                : path.id,
            };
          });
          onNavigate('explorer');
        }}
      />

      {/* Main Conversation Workspace (Above the Fold) */}
      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        {/* Quiet Next-Step Cue */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 bg-slate-50/70 px-4 py-2.5 text-xs text-slate-600 sm:px-5">
          <span className="min-w-0 flex-1 leading-snug">
            <strong className="font-medium text-slate-900">Next step:</strong> {mission.text}
          </span>
          <button
            type="button"
            onClick={() => setShowMoreStarters((v) => !v)}
            className="shrink-0 whitespace-nowrap font-medium text-teal-700 hover:underline"
          >
            {showStarterRow && student.messages.length > 2 ? 'Hide prompts' : 'Suggested prompts'}
          </button>
        </div>

        {/* Message Stream */}
        <div className="max-h-[460px] min-h-[260px] space-y-5 overflow-y-auto px-4 py-5 sm:px-6">
          {student.messages.map((m) => {
            const isLatestAssistant = m.role === 'assistant' && m.id === lastAssistantId;
            return (
              <div key={m.id} className={`flex gap-3 ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                {m.role === 'assistant' && (
                  <img
                    src={MADAM_SHAMA_IMG}
                    alt="Madam Shama"
                    referrerPolicy="no-referrer"
                    className="mt-0.5 h-8 w-8 shrink-0 rounded-full object-cover"
                  />
                )}
                <div className={m.role === 'user' ? 'max-w-[82%] sm:max-w-xl' : 'min-w-0 max-w-[90%] sm:max-w-2xl flex-1'}>
                  <div
                    className={
                      m.role === 'user'
                        ? 'rounded-2xl rounded-tr-sm bg-slate-900 px-4 py-2.5 text-sm leading-relaxed text-white'
                        : 'text-slate-800'
                    }
                  >
                    {m.role === 'user' ? (
                      <p className="whitespace-pre-wrap">{m.content}</p>
                    ) : (
                      <>
                        <FormattedText text={m.content} />
                        {m.sources && m.sources.length > 0 && (
                          <div className="mt-3 border-t border-slate-100 pt-2 text-xs">
                            <div className="font-medium text-slate-600">Official & web sources:</div>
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
                                      <ExternalLink className="h-3 w-3 shrink-0" aria-hidden="true" />
                                    </a>
                                  </li>
                                );
                              })}
                            </ul>
                          </div>
                        )}
                      </>
                    )}
                  </div>

                  {/* Quiet Assistant Footer Actions */}
                  {m.role === 'assistant' && (
                    <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs text-slate-500">
                      <ReadAloudButton text={m.content} />
                      <button
                        type="button"
                        onClick={() => void handleCopy(m.id, m.content)}
                        aria-label="Copy answer"
                        className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-800"
                      >
                        {copiedId === m.id ? (
                          <>
                            <Check className="h-3.5 w-3.5 text-teal-700" aria-hidden="true" />
                            Copied
                          </>
                        ) : (
                          <>
                            <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                            Copy
                          </>
                        )}
                      </button>
                      {m.recommendedAction && (
                        <button
                          type="button"
                          onClick={() => onNavigate(m.recommendedAction!.mode)}
                          className="inline-flex items-center gap-1 font-medium text-teal-700 hover:underline"
                        >
                          {m.recommendedAction.label}
                          <ArrowRight className="h-3 w-3" aria-hidden="true" />
                        </button>
                      )}
                      {m.inferenceSource && (
                        <span className="ml-auto text-[11px] text-slate-400">
                          {m.inferenceSource === 'on_device'
                            ? 'On-device · Gemini Nano'
                            : m.inferenceSource === 'server_api'
                              ? 'Cloud · Gemini API'
                              : 'Cloud · Firebase AI Logic'}
                        </span>
                      )}
                    </div>
                  )}

                  {/* Clickable Follow-Up Recommendations under latest response */}
                  {isLatestAssistant && m.followUps && m.followUps.length > 0 && !sending && (
                    <div className="mt-3 flex flex-wrap gap-2">
                      {m.followUps.map((fq, i) => (
                        <button
                          key={i}
                          type="button"
                          onClick={() => void submitMessage(fq)}
                          className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-left text-xs font-medium text-slate-700 transition-colors hover:border-teal-600 hover:bg-teal-50/50 hover:text-teal-900"
                        >
                          {fq}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            );
          })}

          {sending && streamingClean && (
            <div className="flex justify-start gap-3">
              <img
                src={MADAM_SHAMA_IMG}
                alt="Madam Shama"
                referrerPolicy="no-referrer"
                className="mt-0.5 h-8 w-8 shrink-0 rounded-full object-cover"
              />
              <div className="min-w-0 max-w-2xl flex-1 text-slate-800">
                <FormattedText text={streamingClean} />
                <div className="mt-2 inline-flex items-center gap-1.5 text-xs text-teal-700">
                  <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />
                  Writing reply…
                </div>
              </div>
            </div>
          )}

          {sending && !streamingClean && (
            <div className="flex items-center gap-2.5 pl-11 text-xs text-slate-500">
              <Loader2 className="h-4 w-4 animate-spin text-teal-700" aria-hidden="true" />
              Preparing a clear answer{firstName ? ` for ${firstName}` : ''}…
            </div>
          )}
          <div ref={threadEndRef} />
        </div>

        {/* Tailored Quick Starters (Max 4 — reduces decision fatigue) */}
        {showStarterRow && !sending && (
          <div className="border-t border-slate-100 bg-slate-50/40 px-4 py-3 sm:px-6">
            <div className="grid gap-2 sm:grid-cols-2">
              {starters.map((starter) => (
                <button
                  key={starter.label}
                  type="button"
                  onClick={() => {
                    setAnswerStyle(starter.style);
                    setInput(starter.prompt);
                    inputRef.current?.focus();
                  }}
                  className="rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-left transition-colors hover:border-teal-600 hover:bg-teal-50/40"
                >
                  <div className="text-xs font-semibold leading-snug text-slate-900">{starter.label}</div>
                  <div className="mt-0.5 text-[11px] leading-snug text-slate-500">{starter.prompt}</div>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Friendly Error with 1-Click Retry */}
        {error && (
          <div
            role="alert"
            className="mx-4 mb-3 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-900 sm:mx-6"
          >
            <div className="min-w-0">
              <p className="font-medium">{error.message}</p>
              {error.guidance && <p className="mt-0.5 text-rose-800">{error.guidance}</p>}
            </div>
            {lastFailedPrompt && (
              <button
                type="button"
                onClick={() => void submitMessage(lastFailedPrompt, undefined, true)}
                className="inline-flex shrink-0 items-center gap-1 rounded-md border border-rose-300 bg-white px-2.5 py-1.5 font-medium text-rose-800 hover:bg-rose-100"
              >
                <RotateCcw className="h-3 w-3" aria-hidden="true" />
                Retry
              </button>
            )}
          </div>
        )}

        {/* Composer */}
        <form onSubmit={handleFormSubmit} className="border-t border-slate-200 p-4 sm:px-6">
          {/* Answer Style + Hybrid Inference Row */}
          <div className="flex flex-wrap items-center justify-between gap-2.5 pb-3">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[11px] font-medium text-slate-500">Style</span>
              <div
                className="inline-flex items-center gap-0.5 rounded-lg bg-slate-100 p-0.5"
                role="group"
                aria-label="Coach answer style"
              >
                {COACH_ANSWER_STYLE_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    aria-pressed={answerStyle === opt.id}
                    title={opt.hint}
                    onClick={() => setAnswerStyle(opt.id)}
                    className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                      answerStyle === opt.id
                        ? 'bg-white text-slate-900 shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-center gap-2">
              <VoiceMicButton
                label="Speak"
                onTranscript={(t) => setInput((prev) => `${prev} ${t}`.trim())}
              />
            </div>
          </div>

          {/* Input Bar */}
          <div className="flex gap-2">
            <label htmlFor="coach-chat-input" className="sr-only">
              Ask Madam Shama
            </label>
            <input
              ref={inputRef}
              id="coach-chat-input"
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={
                answerStyle === 'quiz_me'
                  ? 'Topic to quiz you on…'
                  : answerStyle === 'step_by_step'
                    ? 'Tough concept or numerical…'
                    : answerStyle === 'action_plan'
                      ? 'Exam date or daily study time…'
                      : 'Ask a doubt or career goal…'
              }
              className="min-h-[44px] flex-1 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20"
            />
            {sending ? (
              <button
                type="button"
                onClick={handleStopStreaming}
                className="inline-flex min-h-[44px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-slate-800 hover:bg-slate-50"
              >
                <Square className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
                Stop
              </button>
            ) : (
              <button
                type="submit"
                disabled={!input.trim()}
                className="inline-flex min-h-[44px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg bg-teal-700 px-4 py-2.5 text-sm font-medium text-white hover:bg-teal-800 disabled:opacity-50"
              >
                <Send className="h-4 w-4" aria-hidden="true" />
                Ask
              </button>
            )}
          </div>

          {/* Real-time DPDP Sensitive Personal Data Safety Warning */}
          {piiWarnings.length > 0 && (
            <div
              role="alert"
              className="mt-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] text-amber-950"
            >
              <strong>Privacy check:</strong> This message appears to contain a{' '}
              <strong>{piiWarnings.map((w) => w.label).join(', ')}</strong>. Please remove personal IDs, phone numbers,
              or bank details before sending to AI.
            </div>
          )}

          {/* Quiet Secondary Preferences Row */}
          <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
            <label className="inline-flex cursor-pointer items-center gap-1.5 hover:text-slate-700">
              <input
                type="checkbox"
                checked={useSearch}
                onChange={(e) => setUseSearch(e.target.checked)}
                className="accent-teal-700"
              />
              <Globe className="h-3 w-3" aria-hidden="true" />
              Check official web sources (Google Search)
            </label>

            <div className="flex flex-wrap items-center gap-2">
              <span title={activeStyleMeta.hint}>{activeStyleMeta.hint}</span>
              <span aria-hidden="true" className="text-slate-300">·</span>
              <div
                className="inline-flex items-center gap-0.5"
                role="group"
                aria-label="Hybrid AI inference mode"
              >
                {(
                  [
                    { id: 'prefer_on_device', label: 'Hybrid' },
                    { id: 'only_on_device', label: 'On-device' },
                    { id: 'only_in_cloud', label: 'Cloud' },
                  ] as const
                ).map((opt) => {
                  const isOnDeviceUnavailable = opt.id === 'only_on_device' && onDeviceStatus !== 'available';
                  const isActive =
                    isOnDeviceUnavailable
                      ? false
                      : opt.id === 'only_in_cloud' && onDeviceStatus !== 'available' && hybridMode === 'only_on_device'
                        ? true
                        : hybridMode === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      disabled={isOnDeviceUnavailable}
                      aria-pressed={isActive}
                      title={
                        isOnDeviceUnavailable
                          ? 'On-device not available on this device — using Cloud fallback.'
                          : onDeviceStatus === 'available'
                            ? 'Chrome Gemini Nano ready'
                            : 'Uses Cloud fallback when Gemini Nano is unavailable'
                      }
                      onClick={() => {
                        if (!isOnDeviceUnavailable) setHybridPreference(opt.id);
                      }}
                      className={`rounded px-1.5 py-0.5 text-[11px] transition-colors ${
                        isOnDeviceUnavailable
                          ? 'cursor-not-allowed text-slate-300 line-through decoration-slate-300/80'
                          : isActive
                            ? 'font-semibold text-teal-800 underline decoration-teal-600/50 underline-offset-2'
                            : 'text-slate-500 hover:text-slate-800'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {onDeviceStatus !== 'available' && (
            <p className="mt-1.5 text-[11px] text-slate-400">
              On-device not available on this device — using Cloud fallback.
            </p>
          )}
        </form>
      </section>

      {/* Quiet Collapsible Guide & Starter Templates (Keeps Workspace Uncluttered) */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-1 text-xs text-slate-600">
        <button
          type="button"
          onClick={() => setShowTools((v) => !v)}
          aria-expanded={showTools}
          className="inline-flex items-center gap-1 font-medium text-slate-600 hover:text-slate-900"
        >
          {showTools ? <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" /> : <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />}
          {showTools ? 'Hide study guide & templates' : 'Study guide & sample starters'}
        </button>

        {!student.role && (
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={onLoadHighSchoolDemo}
              className="inline-flex items-center gap-1 font-medium text-teal-700 hover:underline"
            >
              <GraduationCap className="h-3.5 w-3.5" aria-hidden="true" />
              Try High School starter
            </button>
            <button
              type="button"
              onClick={onLoadDemo}
              className="font-medium text-slate-600 hover:text-slate-900 hover:underline"
            >
              Try college sample
            </button>
          </div>
        )}
      </div>

      {showTools && (
        <section className="space-y-4 rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">How every tool works together</h2>
              <p className="mt-0.5 text-xs text-slate-600">
                Discover paths, verify your baseline, practise under exam timing, and ask human counsellors anytime.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={onLoadHighSchoolDemo}
                className="inline-flex items-center gap-1.5 rounded-lg border border-teal-200 bg-teal-50 px-3 py-1.5 text-xs font-medium text-teal-800 hover:bg-teal-100"
              >
                <GraduationCap className="h-3.5 w-3.5" aria-hidden="true" />
                Load High School syllabus
              </button>
              <button
                type="button"
                onClick={onLoadDemo}
                className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-50"
              >
                Load college sample
              </button>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-xs font-medium text-slate-500">
                  <th className="py-2 pr-4">Stage</th>
                  <th className="py-2 pr-4">Mode</th>
                  <th className="py-2 pr-4">How it helps</th>
                  <th className="py-2 text-right">Open</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {MODE_GUIDE.map((item) => (
                  <tr key={item.mode} className="align-top">
                    <td className="py-2.5 pr-4 text-xs text-slate-500">{item.stage}</td>
                    <td className="whitespace-nowrap py-2.5 pr-4 font-medium text-slate-900">{item.name}</td>
                    <td className="py-2.5 pr-4 text-xs leading-relaxed text-slate-600">{item.howItHelpsStudents}</td>
                    <td className="py-2.5 text-right">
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
    </div>
  );
}
