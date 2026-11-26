import type {
  AppMode,
  MockQuestion,
  QuizQuestion,
  RoadmapData,
  StudentData,
  SyllabusSubject,
} from '../types';

export const LEVELS = [
  'Beginner',
  'Learner',
  'Improving',
  'Strong',
  'Placement-ready',
] as const;

export const LEVEL_THRESHOLDS = [0, 25, 45, 65, 85] as const;

export const MOTIVATION_LINES = [
  'Small steps every day beat big steps once a month. Keep going.',
  'Mistakes are how your brain builds mastery. Every wrong answer today strengthens tomorrow.',
  'Showing up consistently puts you ahead of most candidates.',
  'Interviewers hire people who demonstrate steady improvement.',
  'Measure yourself against last week rather than against strangers.',
  'Difficult concepts feel heavy until they click. Stay methodical.',
];

export function recentAverage(values: number[], windowSize = 3): number {
  if (!values || values.length === 0) return 0;
  const slice = values.slice(-windowSize);
  return slice.reduce((acc, v) => acc + v, 0) / slice.length;
}

export function getLevelForScore(score: number): string {
  let idx = 0;
  for (let i = 0; i < LEVEL_THRESHOLDS.length; i++) {
    if (score >= LEVEL_THRESHOLDS[i]) idx = i;
  }
  return LEVELS[idx];
}

export function getWeakTopics(user: Pick<StudentData, 'topic_stats'>): string[] {
  const entries = Object.entries(user.topic_stats || {})
    .filter(([, [, total]]) => total >= 1)
    .map(([topic, [correct, total]]) => ({ topic, accuracy: correct / total }))
    .filter((item) => item.accuracy < 0.7)
    .sort((a, b) => a.accuracy - b.accuracy);
  return entries.map((item) => item.topic);
}

export function getStreakDays(activityDates: string[], todayIso?: string): number {
  const days = new Set(activityDates || []);
  const base = todayIso ? new Date(`${todayIso}T00:00:00Z`) : new Date();
  const toIso = (d: Date) => d.toISOString().slice(0, 10);

  const cursor = new Date(Date.UTC(base.getUTCFullYear(), base.getUTCMonth(), base.getUTCDate()));
  if (!days.has(toIso(cursor))) {
    cursor.setUTCDate(cursor.getUTCDate() - 1);
  }
  let count = 0;
  while (days.has(toIso(cursor))) {
    count += 1;
    cursor.setUTCDate(cursor.getUTCDate() - 1);
  }
  return count;
}

export interface ReadinessPart {
  label: string;
  earned: number;
  max: number;
}

export function computeReadinessScore(
  user: Pick<
    StudentData,
    'roadmap_data' | 'quiz_scores' | 'mock_scores' | 'interview_scores' | 'skill_projects_completed'
  >
): { total: number; parts: ReadinessPart[] } {
  const gaps = user.roadmap_data?.gaps || [];
  const highGaps = gaps.filter((g) => g.priority === 'High').length;
  const parts: ReadinessPart[] = [
    {
      label: 'Knowledge foundation',
      earned: user.roadmap_data ? Math.max(0, 30 - highGaps * 8) : 0,
      max: 30,
    },
    {
      label: 'Rapid quizzes',
      earned: Math.round((recentAverage(user.quiz_scores) / 100) * 20),
      max: 20,
    },
    {
      label: 'Timed mock papers',
      earned: Math.round((recentAverage(user.mock_scores) / 100) * 20),
      max: 20,
    },
    {
      label: 'Voice interviews',
      earned: Math.round((recentAverage(user.interview_scores) / 10) * 20),
      max: 20,
    },
    {
      label: 'Verified projects',
      earned: Math.min(10, (user.skill_projects_completed || 0) * 2),
      max: 10,
    },
  ];
  const total = Math.min(100, parts.reduce((sum, p) => sum + p.earned, 0));
  return { total, parts };
}

export interface EvidenceComponent {
  label: string;
  percent: number;
  weight: number;
}

export interface EvidenceReadinessReport {
  overall: number | null;
  components: EvidenceComponent[];
  claimed: number | null;
  confidence: 'low' | 'medium' | 'high';
  gapFromClaimed: number | null;
}

export function computeEvidenceReadiness(
  user: Pick<
    StudentData,
    'skill_checks' | 'mock_scores' | 'quiz_scores' | 'interview_scores' | 'skill_projects_completed' | 'assessment'
  >
): EvidenceReadinessReport {
  const components: EvidenceComponent[] = [];
  const checks = user.skill_checks || [];
  if (checks.length > 0) {
    components.push({
      label: 'Verified skills (diagnostic test)',
      percent: Math.round(checks[checks.length - 1].overall),
      weight: 35,
    });
  }
  if ((user.mock_scores || []).length > 0) {
    components.push({
      label: 'Mock papers (last 3)',
      percent: Math.round(recentAverage(user.mock_scores)),
      weight: 25,
    });
  }
  if ((user.quiz_scores || []).length > 0) {
    components.push({
      label: 'Rapid quizzes (last 3)',
      percent: Math.round(recentAverage(user.quiz_scores)),
      weight: 15,
    });
  }
  if ((user.interview_scores || []).length > 0) {
    components.push({
      label: 'Voice interviews (last 3)',
      percent: Math.round(recentAverage(user.interview_scores) * 10),
      weight: 15,
    });
  }
  if ((user.skill_projects_completed || 0) > 0) {
    components.push({
      label: 'Hands-on projects',
      percent: Math.min(100, user.skill_projects_completed * 25),
      weight: 10,
    });
  }

  const totalWeight = components.reduce((sum, c) => sum + c.weight, 0);
  const overall =
    totalWeight > 0
      ? Math.round(components.reduce((sum, c) => sum + c.percent * c.weight, 0) / totalWeight)
      : null;

  const claimed = user.assessment ? user.assessment.claimed_readiness : null;
  const n = components.length;
  const confidence: 'low' | 'medium' | 'high' = n <= 1 ? 'low' : n <= 3 ? 'medium' : 'high';
  const gapFromClaimed = overall !== null && claimed !== null ? overall - claimed : null;

  return { overall, components, claimed, confidence, gapFromClaimed };
}

export function getNextMission(user: StudentData): { text: string; targetMode: AppMode; cta: string } {
  if (!user.role) {
    return {
      text: 'Explore career and exam options tailored to your qualification, budget, and constraints.',
      targetMode: 'explorer',
      cta: 'Open Path Explorer',
    };
  }
  if ((user.assessment || user.skills) && user.skill_checks.length === 0) {
    return {
      text: 'Verify your claimed skills with a 10-question diagnostic test so your readiness is evidence-backed.',
      targetMode: 'skillcheck',
      cta: 'Start Skills Check',
    };
  }
  const weak = getWeakTopics(user);
  if (weak.length > 0) {
    return {
      text: `Take a 5-question Rapid Quiz focused on "${weak[0]}", your lowest-accuracy topic.`,
      targetMode: 'quiz',
      cta: 'Start Rapid Quiz',
    };
  }
  if (user.syllabi.length === 0) {
    return {
      text: 'Upload your exam syllabus or search for the official syllabus so mock papers match your real exam.',
      targetMode: 'syllabus',
      cta: 'Add Syllabus',
    };
  }
  if (user.mock_scores.length === 0) {
    return {
      text: 'Sit a timed Mock Paper under realistic exam conditions.',
      targetMode: 'mock',
      cta: 'Start Mock Paper',
    };
  }
  if (user.interview_scores.length < 3) {
    return {
      text: 'Practise a structured Voice Interview round with live mentor coaching.',
      targetMode: 'interview',
      cta: 'Enter Interview Room',
    };
  }
  return {
    text: 'Complete a hands-on portfolio project in the Skill Builder to prove your ability.',
    targetMode: 'skills',
    cta: 'Open Skill Builder',
  };
}

export function validateMcq<T extends Partial<QuizQuestion> & { question?: unknown; options?: unknown; answer?: unknown }>(
  raw: T
): (T & { question: string; options: string[]; answer: string }) | null {
  if (!raw || typeof raw !== 'object') return null;
  if (typeof raw.question !== 'string' || !raw.question.trim()) return null;
  if (!Array.isArray(raw.options) || raw.options.length < 2 || raw.options.length > 6) return null;

  const stripPrefix = (s: unknown) =>
    String(s ?? '')
      .replace(/^\s*[A-Fa-f][).:]\s*/, '')
      .trim();

  const cleanedOpts = raw.options.map(stripPrefix);
  if (cleanedOpts.some((o) => !o)) return null;
  const uniqueLower = new Set(cleanedOpts.map((o) => o.toLowerCase()));
  if (uniqueLower.size < cleanedOpts.length) return null;

  const letters = 'ABCDEF';
  const ansStr = String(raw.answer ?? '').trim();
  const match = ansStr.match(/^([A-Fa-f])(?:[).:\s]|$)/);
  let idx = -1;
  if (match) {
    idx = letters.indexOf(match[1].toUpperCase());
  } else {
    const cleanAns = stripPrefix(ansStr).toLowerCase();
    idx = cleanedOpts.findIndex((o) => o.toLowerCase() === cleanAns);
  }
  if (idx < 0 || idx >= cleanedOpts.length) return null;

  return {
    ...raw,
    question: raw.question.trim(),
    options: cleanedOpts.map((o, i) => `${letters[i]}) ${o}`),
    answer: letters[idx],
  };
}

export function computePaperMinutes(questions: Pick<MockQuestion, 'type'>[]): number {
  const raw = questions.reduce((sum, q) => sum + (q.type === 'mcq' ? 1.5 : 5), 0);
  return Math.max(10, Math.ceil(raw));
}

export function computeSubjectAccuracy(
  subject: SyllabusSubject,
  topicStats: Record<string, [number, number]>
): number {
  let correct = 0;
  let total = 0;
  for (const unit of subject.units) {
    const target = unit.unit.trim().toLowerCase();
    for (const [k, [c, n]] of Object.entries(topicStats || {})) {
      if (k.trim().toLowerCase() === target) {
        correct += c;
        total += n;
      }
    }
  }
  return total > 0 ? correct / total : 0.5;
}

export function pickNextSyllabusScope(
  syllabi: SyllabusSubject[],
  subjectPapers: Record<string, number>,
  topicStats: Record<string, [number, number]>
): { label: string | null; subjects: SyllabusSubject[] } {
  if (!syllabi || syllabi.length === 0) return { label: null, subjects: [] };
  if (syllabi.length === 1) return { label: syllabi[0].subject, subjects: syllabi };

  const allTried = syllabi.every((s) => (subjectPapers[s.subject] || 0) >= 1);
  const totalPapers = Object.values(subjectPapers).reduce((a, b) => a + b, 0);
  if (allTried && totalPapers % 3 === 2) {
    return { label: 'All subjects (full paper)', subjects: syllabi };
  }

  const sorted = [...syllabi].sort((a, b) => {
    const countDiff = (subjectPapers[a.subject] || 0) - (subjectPapers[b.subject] || 0);
    if (countDiff !== 0) return countDiff;
    return computeSubjectAccuracy(a, topicStats) - computeSubjectAccuracy(b, topicStats);
  });
  return { label: sorted[0].subject, subjects: [sorted[0]] };
}

export function sanitizeExternalUrl(url: string): string | null {
  try {
    const parsed = new URL(url.trim());
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

function escapeIcsText(s: string): string {
  return String(s)
    .replace(/\\/g, '\\\\')
    .replace(/,/g, '\\,')
    .replace(/;/g, '\\;')
    .replace(/\n/g, '\\n');
}

function formatIcsDate(d: Date): string {
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return `${y}${m}${day}`;
}

export function generateStudyPlanIcs(roadmap: RoadmapData, uid: string, startDate?: Date): string {
  const base = startDate ? new Date(startDate.getTime()) : new Date(Date.now() + 86400000);
  const stamp = new Date().toISOString().replace(/[-:]/g, '').slice(0, 15) + 'Z';
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Madam Shama//Study Plan//EN'];

  for (const wk of roadmap.roadmap || []) {
    const n = Number(wk.week) || 1;
    const d0 = new Date(Date.UTC(base.getUTCFullYear(), base.getUTCMonth(), base.getUTCDate() + 7 * (n - 1)));
    const d1 = new Date(Date.UTC(d0.getUTCFullYear(), d0.getUTCMonth(), d0.getUTCDate() + 7));
    lines.push(
      'BEGIN:VEVENT',
      `UID:shama-${uid}-w${n}-${formatIcsDate(d0)}@madamshama`,
      `DTSTAMP:${stamp}`,
      `DTSTART;VALUE=DATE:${formatIcsDate(d0)}`,
      `DTEND;VALUE=DATE:${formatIcsDate(d1)}`,
      `SUMMARY:${escapeIcsText(`Week ${n}: ${wk.focus || ''}`)}`,
      `DESCRIPTION:${escapeIcsText((wk.tasks || []).join('\n'))}`,
      'END:VEVENT'
    );
  }
  lines.push('END:VCALENDAR');
  return lines.join('\r\n');
}

export function formatRelativeReaction(kind: string, pct: number | null, prev: number | null): string {
  const parts: string[] = [];
  if (pct !== null && prev !== null) {
    const delta = Math.round(pct - prev);
    if (delta >= 5) {
      parts.push(`Up ${delta} points since your last ${kind}. Your focused practice is showing results.`);
    } else if (delta <= -5) {
      parts.push(`Down ${Math.abs(delta)} points from your last ${kind}. Dips are normal—we will close the gap topic by topic.`);
    } else {
      parts.push(`Consistent with your last ${kind}. Let us target one weak area next to lift your baseline.`);
    }
  }
  return parts.join(' ');
}
