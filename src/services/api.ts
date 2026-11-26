import type {
  ExploredPath,
  ExplorerProfileInput,
  GroundingSource,
  HelpRequest,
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

export class ApiError extends Error {
  status: number;
  code?: string;
  guidance?: string;

  constructor(message: string, status: number, code?: string, guidance?: string) {
    super(message);
    this.status = status;
    this.code = code;
    this.guidance = guidance;
  }
}

async function apiFetch<T>(url: string, options: RequestInit = {}, timeoutMs = 45_000): Promise<T> {
  const controller = new AbortController();
  const timer = typeof window !== 'undefined' ? window.setTimeout(() => controller.abort(), timeoutMs) : null;
  try {
    const res = await fetch(url, {
      ...options,
      signal: options.signal ?? controller.signal,
      headers: {
        'Content-Type': 'application/json',
        ...(options.headers || {}),
      },
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new ApiError(
        data?.error || `Request failed (${res.status})`,
        res.status,
        data?.code,
        data?.guidance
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
    if (timer !== null) window.clearTimeout(timer);
  }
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

  // AI endpoints
  checkAiHealth: () =>
    apiFetch<{ ok: boolean; models: string[]; results: Array<{ model: string; status: string; detail: string }> }>('/api/ai/health'),

  coachReply: (payload: {
    uid: string;
    message: string;
    history: Array<{ role: string; content: string }>;
    context: string;
    useSearch: boolean;
    replyLanguage: string;
  }) => apiFetch<{ text: string; model: string; sources: GroundingSource[] }>('/api/ai/coach', { method: 'POST', body: JSON.stringify(payload) }),

  explorePaths: (payload: { uid: string; studentName: string; profile: ExplorerProfileInput }) =>
    apiFetch<{ paths: ExploredPath[]; model: string; date: string }>('/api/ai/explore-paths', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  verifyPath: (payload: { uid: string; title: string; location: string }) =>
    apiFetch<{ text: string; sources: GroundingSource[]; date: string; model: string }>('/api/ai/verify-path', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  compareGoals: (payload: {
    uid: string;
    goals: Array<{ title: string; category: string; readiness: number }>;
    profileSummary: string;
  }) =>
    apiFetch<{ summary: string; sources: GroundingSource[]; date: string; model: string }>('/api/ai/compare-goals', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  fetchMarketInsights: (payload: {
    uid: string;
    goal: string;
    location?: string;
    qualification?: string;
    forceFresh?: boolean;
  }) =>
    apiFetch<{
      rawText: string;
      sections: MarketInsightSection[];
      sources: GroundingSource[];
      date: string;
      model: string;
      cached?: boolean;
    }>('/api/ai/market-insights', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  transcribeAudio: (payload: { uid?: string; audioBase64: string; mimeType: string; language?: string }) =>
    apiFetch<{ transcript: string; model: string }>('/api/ai/transcribe', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  buildRoadmap: (payload: { uid: string; role: string; skills: string }) =>
    apiFetch<{ roadmap: RoadmapData; model: string }>('/api/ai/roadmap', { method: 'POST', body: JSON.stringify(payload) }),

  assessSkills: (payload: { uid: string; role: string; skills: string }) =>
    apiFetch<{ assessment: SkillAssessment; model: string; date: string }>('/api/ai/assess-skills', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  generateSkillsCheck: (payload: { uid: string; role: string; skills: string; areas: string[]; forceFresh?: boolean }) =>
    apiFetch<{ questions: SkillCheckQuestion[]; dropped: number; model: string; cached?: boolean }>('/api/ai/skills-check-generate', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  analyzeSkillsCheck: (payload: {
    uid: string;
    role: string;
    context: string;
    claimedReadiness: number | null;
    overall: number;
    rows: Array<{ area: string; verified_percent: number; claim_status: string }>;
  }) => apiFetch<{ analysis: string; model: string }>('/api/ai/skills-check-analyze', { method: 'POST', body: JSON.stringify(payload) }),

  generateQuiz: (payload: { uid: string; role: string; topic: string; difficulty: string; forceFresh?: boolean }) =>
    apiFetch<{ questions: QuizQuestion[]; dropped: number; model: string; cached?: boolean }>('/api/ai/quiz', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  generateMockPaper: (payload: {
    uid: string;
    role: string;
    count: number;
    difficulty: string;
    scopeText: string;
    weakTopics: string[];
    forceFresh?: boolean;
  }) => apiFetch<{ questions: MockQuestion[]; dropped: number; model: string; cached?: boolean }>('/api/ai/mock-paper', {
    method: 'POST',
    body: JSON.stringify(payload),
  }),

  gradeMock: (payload: {
    uid: string;
    role: string;
    shorts: Array<{ id: number; question: string; model_answer: string; student_answer: string; max_marks: number }>;
    summary: string;
    pct: number;
  }) =>
    apiFetch<{ grades: Array<{ id: number; awarded: number; feedback: string }>; analysis: string }>('/api/ai/grade-mock', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  interviewStart: (payload: { uid: string; role: string }) =>
    apiFetch<{ question: string; model: string }>('/api/ai/interview-start', { method: 'POST', body: JSON.stringify(payload) }),

  interviewTurn: (payload: {
    uid: string;
    role: string;
    round: string;
    nextRound: string;
    question: string;
    answer: string;
    needLesson: boolean;
  }) =>
    apiFetch<{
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
    }>('/api/ai/interview-turn', { method: 'POST', body: JSON.stringify(payload) }),

  interviewReport: (payload: { uid: string; role: string; log: unknown[]; stopped: boolean }) =>
    apiFetch<{ report: string }>('/api/ai/interview-report', { method: 'POST', body: JSON.stringify(payload) }),

  solveDoubt: (payload: {
    uid: string;
    role: string;
    question: string;
    helpLevel: string;
    file?: { base64: string; mimeType: string };
  }) => apiFetch<{ answer: string; model: string }>('/api/ai/doubt', { method: 'POST', body: JSON.stringify(payload) }),

  buildSkillProject: (payload: { uid: string; role: string; skill: string }) =>
    apiFetch<{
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
    }>('/api/ai/skill-project', { method: 'POST', body: JSON.stringify(payload) }),

  generateSkillViva: (payload: {
    uid: string;
    projectTitle: string;
    steps: string[];
    submission: string;
    file?: { base64: string; mimeType: string };
  }) => apiFetch<{ questions: string[] }>('/api/ai/skill-viva', { method: 'POST', body: JSON.stringify(payload) }),

  reviewSkillWork: (payload: {
    uid: string;
    projectTitle: string;
    steps: string[];
    deliverable: string;
    submission: string;
    vivaPairs: Array<[string, string]>;
    file?: { base64: string; mimeType: string };
  }) => apiFetch<{ review: { passed: boolean; feedback: string } }>('/api/ai/skill-review', { method: 'POST', body: JSON.stringify(payload) }),

  fetchOfficialSyllabus: (payload: { uid: string; role: string }) =>
    apiFetch<{
      parsed: { exam?: string; subjects?: Array<{ subject: string; units: Array<{ unit: string; topics: string[] }> }> };
      sources: GroundingSource[];
      rawText: string;
    }>('/api/ai/syllabus-official', { method: 'POST', body: JSON.stringify(payload) }),

  uploadSyllabus: (payload: {
    uid: string;
    role: string;
    textContent?: string;
    file?: { base64: string; mimeType: string };
  }) =>
    apiFetch<{
      parsed: { exam?: string; subjects?: Array<{ subject: string; units: Array<{ unit: string; topics: string[] }> }> };
      verdict: { verdict: 'match' | 'partial' | 'mismatch' | 'unknown'; reason: string; books?: string };
      sources: GroundingSource[];
    }>('/api/ai/syllabus-upload', { method: 'POST', body: JSON.stringify(payload) }),

  libraryAction: (payload: {
    uid: string;
    action: 'extract' | 'summarise' | 'ask' | 'quiz';
    question?: string;
    text?: string;
    file?: { base64: string; mimeType: string };
  }) =>
    apiFetch<{ text?: string; output?: string; questions?: QuizQuestion[]; dropped?: number }>('/api/ai/library-action', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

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
