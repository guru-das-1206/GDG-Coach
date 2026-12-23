import type {
  ExploredPath,
  ExplorerProfileInput,
  FlashcardDeck,
  GroundingSource,
  HelpRequest,
  HybridInferencePreference,
  InferenceOrigin,
  MarketInsightSection,
  MockQuestion,
  PathAuditEntry,
  QuizQuestion,
  ReportedQuestion,
  RoadmapData,
  SkillAssessment,
  SkillCheckQuestion,
  StudentData,
} from '../types';

import { createRequestQueue, runWithExponentialBackoff } from '../utils/geminiQueue';
import {
  classifyApiRetryDecision,
  createSessionRateLimitTracker,
  parseRetryAfterHeader,
  type ApiRateLimitScope,
  type ApiRateLimitState,
} from '../utils/apiRetryPolicy';
import { getLocalAiCache, setLocalAiCache } from '../utils/localFirstStore';
import type { CoachRuntimeVars } from '../utils/coachPrompt';

function resolveSafeApiBase(raw: string | undefined): string {
  const trimmed = (raw || '').trim();
  if (!trimmed || /\s/.test(trimmed)) return '';
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return '';
    return parsed.origin + parsed.pathname.replace(/\/+$/, '');
  } catch {
    return '';
  }
}

const API_BASE = resolveSafeApiBase(
  (import.meta as unknown as { env?: Record<string, string | undefined> }).env?.VITE_API_BASE_URL
);

interface ApiRetryRuntimeConfig {
  aiMaxRetries: number;
  aiBaseDelayMs: number;
  aiMaxDelayMs: number;
  standardMaxRetries: number;
  standardBaseDelayMs: number;
  standardMaxDelayMs: number;
  jitterRatio: number;
  useFirebaseAiLogic: boolean;
  sleepFn?: (ms: number) => Promise<void>;
  randomFn?: () => number;
}

const DEFAULT_RETRY_RUNTIME: ApiRetryRuntimeConfig = {
  aiMaxRetries: 3,
  aiBaseDelayMs: 1200,
  aiMaxDelayMs: 10_000,
  standardMaxRetries: 3,
  standardBaseDelayMs: 700,
  standardMaxDelayMs: 6000,
  jitterRatio: 0.2,
  // Browser sessions run AI through Firebase AI Logic (firebase/ai) first;
  // Node test harnesses default to mockable fetch unless explicitly enabled.
  useFirebaseAiLogic: typeof window !== 'undefined',
};

let retryRuntime: ApiRetryRuntimeConfig = { ...DEFAULT_RETRY_RUNTIME };

// Lazy dynamic import of Firebase AI Logic keeps Node unit tests clean without loading browser Firebase app init
type FirebaseAiLogicModule = typeof import('./firebaseAiLogic');
let firebaseAiModulePromise: Promise<FirebaseAiLogicModule> | null = null;
function loadFirebaseAiLogic(): Promise<FirebaseAiLogicModule> {
  if (!firebaseAiModulePromise) {
    firebaseAiModulePromise = import('./firebaseAiLogic');
  }
  return firebaseAiModulePromise;
}

// Client-side paced queue for Gemini / Firebase AI Logic calls so rapid clicks never trigger burst 429s
let clientAiQueue = createRequestQueue({
  concurrency: 1,
  minIntervalMs: 900,
  maxQueueSize: 20,
});

const sessionRateLimitTracker = createSessionRateLimitTracker();

export function getApiRateLimitStatus(): ApiRateLimitState {
  return sessionRateLimitTracker.getState();
}

export function subscribeApiRateLimitStatus(listener: (state: ApiRateLimitState) => void): () => void {
  return sessionRateLimitTracker.subscribe(listener);
}

export function resetSessionRateLimit(): void {
  sessionRateLimitTracker.reset();
}

/**
 * Allows deterministic unit tests to override retry timing / queue spacing without waiting real seconds.
 */
export function configureApiRetryRuntime(
  overrides: Partial<ApiRetryRuntimeConfig> & { aiMinIntervalMs?: number } = {}
): void {
  const { aiMinIntervalMs, ...rest } = overrides;
  retryRuntime = { ...DEFAULT_RETRY_RUNTIME, ...rest };
  clientAiQueue = createRequestQueue({
    concurrency: 1,
    minIntervalMs: aiMinIntervalMs ?? 900,
    maxQueueSize: 20,
    sleepFn: retryRuntime.sleepFn,
  });
}

export class ApiError extends Error {
  status: number;
  code?: string;
  guidance?: string;
  retryAfterSeconds?: number;
  isDailyQuota?: boolean;
  isSessionLimitReached?: boolean;
  attempts?: number;

  constructor(
    message: string,
    status: number,
    code?: string,
    guidance?: string,
    retryAfterSeconds?: number,
    isDailyQuota?: boolean,
    isSessionLimitReached?: boolean,
    attempts?: number
  ) {
    super(message);
    this.status = status;
    this.code = code;
    this.guidance = guidance;
    this.retryAfterSeconds = retryAfterSeconds;
    this.isDailyQuota = isDailyQuota;
    this.isSessionLimitReached = isSessionLimitReached;
    this.attempts = attempts;
  }
}

function toApiErrorFromFirebaseAi(err: unknown): ApiError & { isFirebaseNotEnabled?: boolean } {
  if (err instanceof ApiError) return err;
  if (err && typeof err === 'object' && 'status' in err && 'message' in err) {
    const info = err as {
      status?: number;
      code?: string;
      message?: string;
      guidance?: string;
      retryAfterSeconds?: number;
      isDailyQuota?: boolean;
      isFirebaseNotEnabled?: boolean;
    };
    const apiErr = new ApiError(
      String(info.message || 'Firebase AI Logic request failed.'),
      Number(info.status) || 502,
      info.code,
      info.guidance,
      info.retryAfterSeconds,
      Boolean(info.isDailyQuota)
    ) as ApiError & { isFirebaseNotEnabled?: boolean };
    apiErr.isFirebaseNotEnabled = Boolean(info.isFirebaseNotEnabled);
    return apiErr;
  }
  const msg = err instanceof Error ? err.message : String(err ?? 'Firebase AI Logic request failed.');
  return new ApiError(msg, 502, 'upstream', 'Please try again in a moment.');
}

async function rawApiFetch<T>(url: string, options: RequestInit = {}, timeoutMs = 45_000): Promise<T> {
  const fullUrl = API_BASE && url.startsWith('/') ? `${API_BASE}${url}` : url;
  const controller = new AbortController();
  const timer = globalThis.setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(fullUrl, {
      ...options,
      signal: options.signal ?? controller.signal,
      headers: {
        'Content-Type': 'application/json',
        ...(options.headers || {}),
      },
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const headerRetryAfter = parseRetryAfterHeader(res.headers?.get?.('Retry-After'));
      const bodyRetryAfter =
        typeof data?.retryAfterSeconds === 'number' && Number.isFinite(data.retryAfterSeconds) && data.retryAfterSeconds > 0
          ? data.retryAfterSeconds
          : undefined;
      const retryAfterSeconds = bodyRetryAfter ?? headerRetryAfter;

      throw new ApiError(
        data?.error || `Request failed (${res.status})`,
        res.status,
        data?.code,
        data?.guidance,
        retryAfterSeconds,
        Boolean(data?.isDailyQuota)
      );
    }
    return data as T;
  } catch (err) {
    if (err instanceof ApiError) throw err;
    if (err instanceof Error && err.name === 'AbortError') {
      throw new ApiError(
        'The request timed out before finishing.',
        504,
        'timeout',
        'Please retry or use browser Speech-to-Text for instant voice input.'
      );
    }
    throw new ApiError(
      'Could not reach the server right now.',
      503,
      'network',
      'Check your connection and try again.'
    );
  } finally {
    globalThis.clearTimeout(timer);
  }
}

async function runQueuedWithBackoff<T>(
  endpointLabel: string,
  isAiRoute: boolean,
  operation: () => Promise<T>,
  signal?: AbortSignal
): Promise<T> {
  const scope: ApiRateLimitScope = isAiRoute ? 'ai' : 'api';

  // Fail fast if this scope's rate limit has already been permanently reached for the session
  if (sessionRateLimitTracker.isExhaustedFor(endpointLabel)) {
    const state = sessionRateLimitTracker.getState();
    throw new ApiError(
      state.message || 'Rate limit has been permanently reached for this session.',
      429,
      'session_rate_limit',
      state.guidance,
      state.retryAfterSeconds,
      true,
      true,
      0
    );
  }

  const maxRetries = isAiRoute ? retryRuntime.aiMaxRetries : retryRuntime.standardMaxRetries;
  const baseDelayMs = isAiRoute ? retryRuntime.aiBaseDelayMs : retryRuntime.standardBaseDelayMs;
  const maxDelayMs = isAiRoute ? retryRuntime.aiMaxDelayMs : retryRuntime.standardMaxDelayMs;

  let attemptsMade = 0;

  const executeWithBackoff = () => {
    if (sessionRateLimitTracker.isExhaustedFor(endpointLabel)) {
      const state = sessionRateLimitTracker.getState();
      return Promise.reject(
        new ApiError(
          state.message || 'Rate limit has been permanently reached for this session.',
          429,
          'session_rate_limit',
          state.guidance,
          state.retryAfterSeconds,
          true,
          true,
          0
        )
      );
    }

    return runWithExponentialBackoff(
      () => {
        attemptsMade++;
        return operation();
      },
      {
        maxRetries,
        baseDelayMs,
        maxDelayMs,
        jitterRatio: retryRuntime.jitterRatio,
        sleepFn: retryRuntime.sleepFn,
        randomFn: retryRuntime.randomFn,
        shouldRetry: (err, attempt) => {
          if (signal?.aborted) return { retry: false };
          if (!(err instanceof ApiError)) return { retry: false };
          const decision = classifyApiRetryDecision(err, attempt, maxRetries);
          return { retry: decision.retry, retryAfterSeconds: decision.retryAfterSeconds };
        },
        onRetry: (err, attempt, delayMs) => {
          if (err instanceof ApiError && err.status === 429) {
            sessionRateLimitTracker.markRetrying({
              endpoint: endpointLabel,
              scope,
              attempt: attempt + 1,
              maxRetries,
              delayMs,
              retryAfterSeconds: err.retryAfterSeconds,
            });
          }
        },
      }
    );
  };

  try {
    const result = isAiRoute ? await clientAiQueue.enqueue(executeWithBackoff) : await executeWithBackoff();
    sessionRateLimitTracker.markRecovered();
    return result;
  } catch (err) {
    if (err instanceof ApiError && err.status === 429) {
      const permanentMessage =
        err.isDailyQuota || err.code === 'quota_daily'
          ? err.message || 'Your AI rate limit has been permanently reached for this session.'
          : scope === 'ai'
            ? `AI rate limit reached permanently for this session after ${attemptsMade} attempt${attemptsMade === 1 ? '' : 's'}.`
            : `API rate limit reached permanently for this session after ${attemptsMade} attempt${attemptsMade === 1 ? '' : 's'}.`;

      const permanentGuidance =
        err.guidance ||
        'Your offline-ready Study Plan, Skill-Gap Roadmap, and local practice tools continue to work without AI quota. You can retry later or start a new session once quota resets.';

      const exhausted = sessionRateLimitTracker.markExhausted({
        endpoint: endpointLabel,
        scope,
        message: permanentMessage,
        guidance: permanentGuidance,
        retryAfterSeconds: err.retryAfterSeconds,
      });

      throw new ApiError(
        exhausted.message,
        429,
        'session_rate_limit',
        exhausted.guidance,
        exhausted.retryAfterSeconds,
        true,
        true,
        attemptsMade
      );
    }

    sessionRateLimitTracker.markRecovered();
    throw err;
  }
}

async function apiFetch<T>(url: string, options: RequestInit = {}, timeoutMs = 45_000): Promise<T> {
  const isAiRoute = url.startsWith('/api/ai/');
  return runQueuedWithBackoff(url, isAiRoute, () => rawApiFetch<T>(url, options, timeoutMs), options.signal ?? undefined);
}

/**
 * Primary Firebase AI Logic (firebase/ai) runner for all AI endpoints.
 * Runs Firebase AI Logic first in browser sessions with full queue + exponential backoff;
 * if Firebase AI Logic has not yet been activated in Firebase Console, transparently attempts
 * the Express /api/ai/* safety fallback and otherwise surfaces exact Firebase Console steps.
 */
async function aiCall<T>(
  endpointPath: string,
  firebaseRunner: (mod: FirebaseAiLogicModule) => Promise<T>,
  serverFallbackPayload?: Record<string, unknown>,
  serverFallbackMethod: 'GET' | 'POST' = 'POST'
): Promise<T> {
  if (!retryRuntime.useFirebaseAiLogic) {
    return apiFetch<T>(
      endpointPath,
      serverFallbackMethod === 'POST'
        ? { method: 'POST', body: JSON.stringify(serverFallbackPayload ?? {}) }
        : { method: 'GET' }
    );
  }

  return runQueuedWithBackoff(endpointPath, true, async () => {
    try {
      const mod = await loadFirebaseAiLogic();
      return await firebaseRunner(mod);
    } catch (rawErr) {
      const fbErr = toApiErrorFromFirebaseAi(rawErr);
      if (fbErr.isFirebaseNotEnabled) {
        // Attempt backend safety fallback only when Firebase AI Logic is not yet enabled on the Firebase project
        try {
          return await rawApiFetch<T>(
            endpointPath,
            serverFallbackMethod === 'POST'
              ? { method: 'POST', body: JSON.stringify(serverFallbackPayload ?? {}) }
              : { method: 'GET' }
          );
        } catch {
          throw fbErr;
        }
      }
      throw fbErr;
    }
  });
}

async function cachedAiFetch<T>(
  namespace: string,
  cacheParts: Array<string | number | boolean | undefined | null>,
  fetcher: () => Promise<T>,
  opts: { forceFresh?: boolean; ttlMs?: number } = {}
): Promise<T> {
  if (!opts.forceFresh) {
    const localHit = getLocalAiCache<T>(namespace, cacheParts);
    if (localHit !== null) {
      return localHit;
    }
  }
  const fresh = await fetcher();
  setLocalAiCache(namespace, cacheParts, fresh, opts.ttlMs ?? 12 * 60 * 60 * 1000);
  return fresh;
}

export async function fileToPayload(file: File): Promise<{ base64: string; mimeType: string; name: string }> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || '');
      const base64 = result.includes(',') ? result.split(',')[1] : result;
      resolve({
        base64,
        mimeType: file.type || (file.name.endsWith('.txt') ? 'text/plain' : 'application/octet-stream'),
        name: file.name,
      });
    };
    reader.onerror = () => reject(new Error('Could not read file.'));
    reader.readAsDataURL(file);
  });
}

export const api = {
  loadProfile: (uid: string) => apiFetch<{ profile: StudentData | null }>(`/api/profile/${encodeURIComponent(uid)}`),
  saveProfile: (uid: string, profile: StudentData) =>
    apiFetch<{ ok: boolean }>(`/api/profile/${encodeURIComponent(uid)}`, {
      method: 'PUT',
      body: JSON.stringify({ profile }),
    }),
  deleteProfile: (uid: string) =>
    apiFetch<{ ok: boolean }>(`/api/profile/${encodeURIComponent(uid)}`, { method: 'DELETE' }),

  getMyHelpRequests: (uid: string) =>
    apiFetch<{ requests: HelpRequest[] }>(`/api/help-requests/${encodeURIComponent(uid)}`),
  sendHelpRequest: (payload: {
    uid: string;
    studentName: string;
    category: 'counsellor' | 'mentor' | 'path_review';
    pathTitle?: string;
    message: string;
  }) => apiFetch<{ ok: boolean; request: HelpRequest }>('/api/help-requests', { method: 'POST', body: JSON.stringify(payload) }),

  reportQuestion: (payload: {
    uid: string;
    kind: 'quiz' | 'mock' | 'skillcheck';
    role: string;
    question: string;
    options: string[];
    answer: string;
  }) => apiFetch<{ ok: boolean }>('/api/reports', { method: 'POST', body: JSON.stringify(payload) }),

  getPathAuditsForStudent: (uid: string) =>
    apiFetch<{ audits: PathAuditEntry[] }>(`/api/path-audits/${encodeURIComponent(uid)}`),

  // AI endpoints (powered by Firebase AI Logic `firebase/ai`)
  checkAiHealth: () =>
    aiCall<{ ok: boolean; models: string[]; results: Array<{ model: string; status: string; detail: string }> }>(
      '/api/ai/health',
      (m) => m.firebaseAiLogic.checkAiHealth(),
      undefined,
      'GET'
    ),

  coachReply: (payload: {
    uid: string;
    message: string;
    history: Array<{ role: string; content: string }>;
    context: string;
    useSearch: boolean;
    replyLanguage: string;
    inferenceMode?: HybridInferencePreference;
    studentName?: string;
    answerStyle?: 'direct' | 'step_by_step' | 'quiz_me' | 'action_plan';
    contextVars?: CoachRuntimeVars;
  }) =>
    aiCall<{ text: string; model: string; sources: GroundingSource[]; inferenceSource?: InferenceOrigin }>(
      '/api/ai/coach',
      (m) => m.firebaseAiLogic.coachReply(payload),
      payload
    ),

  /**
   * Real-time hybrid token streaming via Firebase AI Logic Hybrid Inference SDK (`generateContentStream()`).
   * Runs on-device with Chrome Gemini Nano when available and falls back to cloud seamlessly.
   */
  coachReplyStream: (
    payload: {
      uid: string;
      message: string;
      history: Array<{ role: string; content: string }>;
      context: string;
      useSearch: boolean;
      replyLanguage: string;
      inferenceMode?: HybridInferencePreference;
      studentName?: string;
      answerStyle?: 'direct' | 'step_by_step' | 'quiz_me' | 'action_plan';
      contextVars?: CoachRuntimeVars;
    },
    onChunk: (accumulatedText: string, delta: string) => void,
    signal?: AbortSignal
  ) => {
    if (!retryRuntime.useFirebaseAiLogic) {
      return apiFetch<{ text: string; model: string; sources: GroundingSource[]; inferenceSource?: InferenceOrigin }>(
        '/api/ai/coach',
        {
          method: 'POST',
          body: JSON.stringify(payload),
          signal,
        }
      ).then((res) => {
        if (res.text) onChunk(res.text, res.text);
        return { ...res, inferenceSource: res.inferenceSource ?? ('server_api' as InferenceOrigin) };
      });
    }

    return runQueuedWithBackoff(
      '/api/ai/coach',
      true,
      async () => {
        try {
          const mod = await loadFirebaseAiLogic();
          return await mod.firebaseAiLogic.coachReplyStream(payload, onChunk, signal);
        } catch (rawErr) {
          const fbErr = toApiErrorFromFirebaseAi(rawErr);
          if (fbErr.isFirebaseNotEnabled && !signal?.aborted) {
            try {
              const fallback = await rawApiFetch<{
                text: string;
                model: string;
                sources: GroundingSource[];
                inferenceSource?: InferenceOrigin;
              }>('/api/ai/coach', { method: 'POST', body: JSON.stringify(payload), signal });
              if (fallback.text) onChunk(fallback.text, fallback.text);
              return {
                ...fallback,
                inferenceSource: fallback.inferenceSource ?? ('server_api' as InferenceOrigin),
              };
            } catch {
              throw fbErr;
            }
          }
          throw fbErr;
        }
      },
      signal
    );
  },

  /**
   * Hybrid Notes & Flashcard Studio: short text notes run on-device first via Chrome Gemini Nano,
   * while long documents (>3,200 chars) and photo/PDF uploads route automatically to the cloud via Firebase AI Logic.
   */
  analyzeStudyNotes: (payload: {
    uid: string;
    role: string;
    subject: string;
    notesText?: string;
    file?: { base64: string; mimeType: string };
    inferenceMode?: HybridInferencePreference;
  }) =>
    aiCall<{ deck: FlashcardDeck; model: string; inferenceSource?: InferenceOrigin }>(
      '/api/ai/analyze-notes',
      (m) => m.firebaseAiLogic.analyzeStudyNotes(payload),
      payload
    ),

  explorePaths: (payload: { uid: string; studentName: string; profile: ExplorerProfileInput }) =>
    cachedAiFetch(
      'explore_paths',
      [
        payload.profile.qualification,
        payload.profile.interests,
        payload.profile.skills,
        payload.profile.location,
        payload.profile.budget,
      ],
      () =>
        aiCall<{ paths: ExploredPath[]; model: string; date: string }>(
          '/api/ai/explore-paths',
          (m) => m.firebaseAiLogic.explorePaths(payload),
          payload
        ),
      { ttlMs: 12 * 60 * 60 * 1000 }
    ),

  verifyPath: (payload: { uid: string; title: string; location: string }) =>
    cachedAiFetch(
      'verify_path',
      [payload.title, payload.location],
      () =>
        aiCall<{ text: string; sources: GroundingSource[]; date: string; model: string }>(
          '/api/ai/verify-path',
          (m) => m.firebaseAiLogic.verifyPath(payload),
          payload
        ),
      { ttlMs: 24 * 60 * 60 * 1000 }
    ),

  compareGoals: (payload: {
    uid: string;
    goals: Array<{
      title: string;
      category: string;
      readiness: number;
      timeline?: string;
      requiredSkills?: string[];
    }>;
    profileSummary: string;
  }) =>
    cachedAiFetch(
      'compare_goals',
      [payload.goals.map((g) => g.title).sort().join('|'), payload.profileSummary.slice(0, 120)],
      () =>
        aiCall<{ summary: string; sources: GroundingSource[]; date: string; model: string }>(
          '/api/ai/compare-goals',
          (m) => m.firebaseAiLogic.compareGoals(payload),
          payload
        ),
      { ttlMs: 12 * 60 * 60 * 1000 }
    ),

  fetchMarketInsights: (payload: {
    uid: string;
    goal: string;
    location?: string;
    qualification?: string;
    forceFresh?: boolean;
  }) =>
    cachedAiFetch(
      'market_insights',
      [payload.goal, payload.location, payload.qualification],
      () =>
        aiCall<{
          rawText: string;
          sections: MarketInsightSection[];
          sources: GroundingSource[];
          date: string;
          model: string;
          cached?: boolean;
        }>('/api/ai/market-insights', (m) => m.firebaseAiLogic.fetchMarketInsights(payload), payload),
      { forceFresh: payload.forceFresh, ttlMs: 24 * 60 * 60 * 1000 }
    ),

  transcribeAudio: (payload: { uid?: string; audioBase64: string; mimeType: string; language?: string }) =>
    aiCall<{ transcript: string; model: string }>(
      '/api/ai/transcribe',
      (m) => m.firebaseAiLogic.transcribeAudio(payload),
      payload
    ),

  buildRoadmap: (payload: { uid: string; role: string; skills: string }) =>
    cachedAiFetch(
      'roadmap',
      [payload.role, payload.skills.slice(0, 120)],
      () =>
        aiCall<{ roadmap: RoadmapData; model: string }>(
          '/api/ai/roadmap',
          (m) => m.firebaseAiLogic.buildRoadmap(payload),
          payload
        ),
      { ttlMs: 24 * 60 * 60 * 1000 }
    ),

  assessSkills: (payload: { uid: string; role: string; skills: string }) =>
    cachedAiFetch(
      'assess_skills',
      [payload.role, payload.skills.slice(0, 140)],
      () =>
        aiCall<{ assessment: SkillAssessment; model: string; date: string }>(
          '/api/ai/assess-skills',
          (m) => m.firebaseAiLogic.assessSkills(payload),
          payload
        ),
      { ttlMs: 24 * 60 * 60 * 1000 }
    ),

  generateSkillsCheck: (payload: { uid: string; role: string; skills: string; areas: string[]; forceFresh?: boolean }) =>
    aiCall<{ questions: SkillCheckQuestion[]; dropped: number; model: string; cached?: boolean }>(
      '/api/ai/skills-check-generate',
      (m) => m.firebaseAiLogic.generateSkillsCheck(payload),
      payload
    ),

  analyzeSkillsCheck: (payload: {
    uid: string;
    role: string;
    context: string;
    claimedReadiness: number | null;
    overall: number;
    rows: Array<{ area: string; verified_percent: number; claim_status: string }>;
  }) =>
    aiCall<{ analysis: string; model: string }>(
      '/api/ai/skills-check-analyze',
      (m) => m.firebaseAiLogic.analyzeSkillsCheck(payload),
      payload
    ),

  generateQuiz: (payload: { uid: string; role: string; topic: string; difficulty: string; forceFresh?: boolean }) =>
    aiCall<{ questions: QuizQuestion[]; dropped: number; model: string; cached?: boolean }>(
      '/api/ai/quiz',
      (m) => m.firebaseAiLogic.generateQuiz(payload),
      payload
    ),

  generateMockPaper: (payload: {
    uid: string;
    role: string;
    count: number;
    difficulty: string;
    scopeText: string;
    weakTopics: string[];
    forceFresh?: boolean;
  }) =>
    aiCall<{ questions: MockQuestion[]; dropped: number; model: string; cached?: boolean }>(
      '/api/ai/mock-paper',
      (m) => m.firebaseAiLogic.generateMockPaper(payload),
      payload
    ),

  gradeMock: (payload: {
    uid: string;
    role: string;
    shorts: Array<{ id: number; question: string; model_answer: string; student_answer: string; max_marks: number }>;
    summary: string;
    pct: number;
  }) =>
    aiCall<{ grades: Array<{ id: number; awarded: number; feedback: string }>; analysis: string }>(
      '/api/ai/grade-mock',
      (m) => m.firebaseAiLogic.gradeMock(payload),
      payload
    ),

  interviewStart: (payload: { uid: string; role: string }) =>
    aiCall<{ question: string; model: string }>(
      '/api/ai/interview-start',
      (m) => m.firebaseAiLogic.interviewStart(payload),
      payload
    ),

  interviewTurn: (payload: {
    uid: string;
    role: string;
    round: string;
    nextRound: string;
    question: string;
    answer: string;
    needLesson: boolean;
  }) =>
    aiCall<{
      evaluation: {
        score: number;
        verdict: string;
        reaction: string;
        mistakes: string[];
        better_answer: string;
        mentor_tip: string;
        next_question: string;
        weak_topic: string;
      };
      lesson: { lesson: string; example: string; retry_question: string } | null;
    }>('/api/ai/interview-turn', (m) => m.firebaseAiLogic.interviewTurn(payload), payload),

  interviewReport: (payload: { uid: string; role: string; log: unknown[]; stopped: boolean }) =>
    aiCall<{ report: string }>(
      '/api/ai/interview-report',
      (m) => m.firebaseAiLogic.interviewReport(payload),
      payload
    ),

  solveDoubt: (payload: {
    uid: string;
    role: string;
    question: string;
    helpLevel: string;
    file?: { base64: string; mimeType: string };
  }) =>
    aiCall<{ answer: string; model: string }>(
      '/api/ai/doubt',
      (m) => m.firebaseAiLogic.solveDoubt(payload),
      payload
    ),

  buildSkillProject: (payload: { uid: string; role: string; skill: string }) =>
    cachedAiFetch(
      'skill_project',
      [payload.role, payload.skill],
      () =>
        aiCall<{
          project: {
            title: string;
            why: string;
            tools: Array<{ name: string; how_to_use: string }>;
            steps: string[];
            deliverable: string;
            search_keywords: string[];
          };
          research: string;
          sources: GroundingSource[];
        }>('/api/ai/skill-project', (m) => m.firebaseAiLogic.buildSkillProject(payload), payload),
      { ttlMs: 24 * 60 * 60 * 1000 }
    ),

  generateSkillViva: (payload: {
    uid: string;
    projectTitle: string;
    steps: string[];
    submission: string;
    file?: { base64: string; mimeType: string };
  }) =>
    aiCall<{ questions: string[] }>(
      '/api/ai/skill-viva',
      (m) => m.firebaseAiLogic.generateSkillViva(payload),
      payload
    ),

  reviewSkillWork: (payload: {
    uid: string;
    projectTitle: string;
    steps: string[];
    deliverable: string;
    submission: string;
    vivaPairs: Array<[string, string]>;
    file?: { base64: string; mimeType: string };
  }) =>
    aiCall<{ review: { passed: boolean; feedback: string } }>(
      '/api/ai/skill-review',
      (m) => m.firebaseAiLogic.reviewSkillWork(payload),
      payload
    ),

  fetchOfficialSyllabus: (payload: { uid: string; role: string }) =>
    cachedAiFetch(
      'official_syllabus',
      [payload.role],
      () =>
        aiCall<{
          parsed: { exam?: string; subjects?: Array<{ subject: string; units: Array<{ unit: string; topics: string[] }> }> };
          sources: GroundingSource[];
          rawText: string;
        }>('/api/ai/syllabus-official', (m) => m.firebaseAiLogic.fetchOfficialSyllabus(payload), payload),
      { ttlMs: 24 * 60 * 60 * 1000 }
    ),

  uploadSyllabus: (payload: {
    uid: string;
    role: string;
    textContent?: string;
    file?: { base64: string; mimeType: string };
  }) =>
    aiCall<{
      parsed: { exam?: string; subjects?: Array<{ subject: string; units: Array<{ unit: string; topics: string[] }> }> };
      verdict: { verdict: 'match' | 'partial' | 'mismatch' | 'unknown'; reason: string; books?: string };
      sources: GroundingSource[];
    }>('/api/ai/syllabus-upload', (m) => m.firebaseAiLogic.uploadSyllabus(payload), payload),

  libraryAction: (payload: {
    uid: string;
    action: 'extract' | 'summarise' | 'ask' | 'quiz';
    question?: string;
    text?: string;
    file?: { base64: string; mimeType: string };
  }) =>
    aiCall<{ text?: string; output?: string; questions?: QuizQuestion[]; dropped?: number }>(
      '/api/ai/library-action',
      (m) => m.firebaseAiLogic.libraryAction(payload),
      payload
    ),

  // Mentor auth & dashboard (Bearer token held in React memory only)
  mentorStatus: () => apiFetch<{ configuredViaEnv: boolean; claimed: boolean }>('/api/mentor/status'),
  mentorClaim: (passcode: string) =>
    apiFetch<{ ok: boolean; token: string }>('/api/mentor/claim', { method: 'POST', body: JSON.stringify({ passcode }) }),
  mentorLogin: (passcode: string) =>
    apiFetch<{ ok: boolean; token: string }>('/api/mentor/login', { method: 'POST', body: JSON.stringify({ passcode }) }),
  mentorDashboard: (token: string) =>
    apiFetch<{
      students: Array<{
        uid: string;
        studentName: string;
        goal: string;
        level: string;
        daysAway: number | null;
        mockCount: number;
        mockAvg: number | null;
        quizAvg: number | null;
        needsAttention: boolean;
      }>;
      helpRequests: HelpRequest[];
      reports: ReportedQuestion[];
      pathAudits: PathAuditEntry[];
    }>('/api/mentor/dashboard', { headers: { Authorization: `Bearer ${token}` } }),
  mentorReplyHelp: (token: string, id: string, reply: string) =>
    apiFetch<{ ok: boolean }>('/api/mentor/reply-help', {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      body: JSON.stringify({ id, reply }),
    }),
  mentorReviewReport: (token: string, id: string, status: 'wrong' | 'fine') =>
    apiFetch<{ ok: boolean }>('/api/mentor/review-report', {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      body: JSON.stringify({ id, status }),
    }),
  mentorReviewPath: (token: string, id: string, counsellorNote: string) =>
    apiFetch<{ ok: boolean }>('/api/mentor/review-path', {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      body: JSON.stringify({ id, counsellorNote }),
    }),
};
