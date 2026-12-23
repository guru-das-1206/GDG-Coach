import type { AppMode, StudentData } from '../types';
import { OPEN_PATHS_CATALOG } from '../data/openPathsCatalog';
import { buildFullHonestAnalysis } from './readinessDivision';
import { getFirstName, formatCleanGoalTagline } from './studentIdentity';
import { computeReadinessScore, getStreakDays, getWeakTopics, recentAverage } from './readiness';

export type CoachAnswerStyle = 'direct' | 'step_by_step' | 'quiz_me' | 'action_plan';

export interface CoachRuntimeVars {
  USER_NAME: string;
  READINESS_PCT: number;
  LEVEL: string;
  STREAK: number;
  WEAK_TOPIC: string;
  ROUTING_MODE: string;
}

export function buildCoachRuntimeVars(
  student: StudentData,
  options: { overrideName?: string; routingMode?: string } = {}
): CoachRuntimeVars {
  const effectiveName = (options.overrideName || student.displayName || '').trim();
  const firstName = getFirstName(effectiveName);
  const readiness = computeReadinessScore(student);
  const diagnostic = buildFullHonestAnalysis(student, OPEN_PATHS_CATALOG);
  const weakTopics = getWeakTopics(student);
  const streak = getStreakDays(student.activity);

  return {
    USER_NAME: firstName || 'Student',
    READINESS_PCT: readiness.total,
    LEVEL: diagnostic.division.meta.label,
    STREAK: streak,
    WEAK_TOPIC: weakTopics[0] || diagnostic.weaknesses[0]?.topic || 'None recorded yet',
    ROUTING_MODE: options.routingMode || 'Cloud · Firebase AI Logic',
  };
}

export const COACH_ANSWER_STYLE_OPTIONS: Array<{
  id: CoachAnswerStyle;
  label: string;
  hint: string;
  instruction: string;
}> = [
  {
    id: 'direct',
    label: 'Direct',
    hint: 'Short, pointed answer first',
    instruction:
      'Give the crisp, direct answer in the first 1–2 sentences, then 2–4 concise bullet points with key facts or examples, and finish with 1 concrete recommended next step.',
  },
  {
    id: 'step_by_step',
    label: 'Step-by-step',
    hint: 'Patient breakdown from basics',
    instruction:
      'Break the concept down step by step from first principles using plain language, a simple analogy or worked example, common mistake to avoid, and 1 quick self-check prompt at the end.',
  },
  {
    id: 'quiz_me',
    label: 'Quiz me',
    hint: 'Active recall practice',
    instruction:
      'Test the student with 1–2 focused active-recall questions tailored to their level and question. Do NOT reveal the answers yet — encourage them to reply with their attempt and give a brief hint.',
  },
  {
    id: 'action_plan',
    label: 'Study plan',
    hint: 'Prioritized roadmap & actions',
    instruction:
      'Give a realistic, prioritized mini-plan for today and this week (time-boxed in 15–45 min chunks so it feels achievable, not overwhelming). Clearly mark what to do FIRST and what to skip for now.',
  },
];

export function getAnswerStyleInstruction(style: CoachAnswerStyle | undefined): string {
  return (
    COACH_ANSWER_STYLE_OPTIONS.find((opt) => opt.id === style)?.instruction ||
    COACH_ANSWER_STYLE_OPTIONS[0].instruction
  );
}

/**
 * Extracts up to 3 relevant short snippets from the student's uploaded Library notes
 * using lightweight lexical overlap so Madam Shama grounds answers in their own material.
 */
export function findRelevantLibrarySnippets(
  student: Pick<StudentData, 'library'>,
  question: string,
  maxSnippets = 2
): string[] {
  const docs = Array.isArray(student.library) ? student.library : [];
  if (docs.length === 0 || !question.trim()) return [];

  const stopWords = new Set([
    'what', 'when', 'where', 'which', 'about', 'there', 'their', 'these', 'those',
    'could', 'would', 'should', 'please', 'explain', 'help', 'with', 'from', 'that',
    'this', 'into', 'your', 'have', 'does', 'will', 'how', 'why', 'for', 'and', 'the',
  ]);
  const queryTerms = Array.from(
    new Set(
      question
        .toLowerCase()
        .replace(/[^a-z0-9\s]/g, ' ')
        .split(/\s+/)
        .filter((w) => w.length >= 3 && !stopWords.has(w))
    )
  );
  if (queryTerms.length === 0) return [];

  const scored = docs
    .map((doc) => {
      const hay = `${doc.name} ${doc.text}`.toLowerCase();
      let score = 0;
      for (const term of queryTerms) {
        if (hay.includes(term)) score += 1;
      }
      return { doc, score };
    })
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, maxSnippets);

  return scored.map(({ doc }) => `${doc.name}: ${String(doc.text || '').replace(/\s+/g, ' ').trim().slice(0, 260)}`);
}

/**
 * Builds a rich, personalized student context snapshot (including real name, weak topics,
 * active week focus, syllabus subjects, and relevant uploaded notes) for the AI coach.
 */
export function buildPersonalizedCoachContext(
  student: StudentData,
  options: { overrideName?: string; question?: string; routingMode?: string } = {}
): string {
  const effectiveName = (options.overrideName || student.displayName || '').trim();
  const firstName = getFirstName(effectiveName);
  const weakTopics = getWeakTopics(student);
  const vars = buildCoachRuntimeVars(student, {
    overrideName: effectiveName,
    routingMode: options.routingMode,
  });
  const cleanTagline = formatCleanGoalTagline(student.role, student.explorer_profile?.qualification);

  const syllabusSummary =
    student.syllabi.length > 0
      ? student.syllabi
          .slice(0, 5)
          .map((s) => `${s.subject} [${s.units.slice(0, 4).map((x) => x.unit).join(', ')}]`)
          .join('; ')
      : 'none loaded yet';

  const currentWeek =
    student.roadmap_data?.roadmap?.find((w) =>
      w.tasks.some((_, i) => !student.done?.[`w${w.week}-${i}`])
    ) || student.roadmap_data?.roadmap?.[0];

  const quizAvg = student.quiz_scores.length > 0 ? `${Math.round(recentAverage(student.quiz_scores))}%` : 'no quizzes yet';
  const mockAvg = student.mock_scores.length > 0 ? `${Math.round(recentAverage(student.mock_scores))}%` : 'no mocks yet';
  const intAvg =
    student.interview_scores.length > 0
      ? `${recentAverage(student.interview_scores).toFixed(1)}/10`
      : 'no interviews yet';

  const relevantNotes = options.question ? findRelevantLibrarySnippets(student, options.question, 2) : [];
  const diagnostic = buildFullHonestAnalysis(student, OPEN_PATHS_CATALOG);
  const strengthList = diagnostic.strengths.slice(0, 4).map((s) => s.topic).join(', ') || 'none verified yet';
  const readyList = diagnostic.readyToGo.slice(0, 4).map((s) => s.topic).join(', ') || 'none verified yet';
  const gapSolutions =
    diagnostic.weaknesses.length > 0
      ? diagnostic.weaknesses
          .slice(0, 3)
          .map((w) => `${w.topic}${w.score !== undefined ? ` (${w.score}%)` : ''}`)
          .join(', ')
      : 'none recorded yet';

  const parts = [
    'Persona: You are ALWAYS "Madam Shama", a warm, honest Indian career and exam coach. Never adopt the student\'s name as your own persona name.',
    `SYSTEM CONTEXT VARIABLES: USER_NAME=${vars.USER_NAME} | READINESS_PCT=${vars.READINESS_PCT}% | LEVEL=${vars.LEVEL} | STREAK=${vars.STREAK}d | WEAK_TOPIC=${vars.WEAK_TOPIC} | ROUTING_MODE=${vars.ROUTING_MODE}`,
    firstName
      ? `Student name: ${effectiveName} (address them warmly by first name "${firstName}" — never use any other name).`
      : 'Student name: not provided (do not guess or invent a name).',
    `Readiness Division: ${diagnostic.division.meta.label} (${diagnostic.division.source}). ${diagnostic.division.meta.coachToneInstruction}`,
    `Stage/Qualification: ${student.explorer_profile?.qualification || 'not specified'}.`,
    `Active goal: ${cleanTagline || student.role || 'still exploring'}.`,
    `Skills & background: ${student.skills || student.explorer_profile?.skills || 'not shared yet'}.`,
    `Loaded syllabus (${student.syllabi.length}): ${syllabusSummary}.`,
    `Strengths: ${strengthList}.`,
    `Ready-to-go topics (>=75%): ${readyList}.`,
    `Weak topics to prioritize: ${Array.from(new Set([...weakTopics, ...diagnostic.weaknesses.map((w) => w.topic)])).slice(0, 5).join(', ') || gapSolutions}.`,
    diagnostic.easierPath
      ? `Path fit check across all open paths: best-fit currently is "${diagnostic.easierPath.path.title}" (${diagnostic.easierPath.fitScore}% fit)${
          diagnostic.easierPath.isCurrentTargetHarder
            ? ` — realistically easier right now than their current target "${diagnostic.easierPath.currentTargetPath?.title}". Mention this honestly if career/exam choices come up.`
            : '.'
        }`
      : '',
    currentWeek ? `Current study plan focus: Week ${currentWeek.week} — ${currentWeek.focus}.` : '',
    student.daily_micro_goal?.text && !student.daily_micro_goal.skipped
      ? `Today's micro-goal: ${student.daily_micro_goal.text} (${student.daily_micro_goal.completed ? 'completed' : 'in progress'}).`
      : '',
    `Performance: Quiz ${quizAvg}, Mock ${mockAvg}, Interview ${intAvg}.`,
    `Mentoring rule: Be supportive, strong, and completely honest — never sugar-coat gaps, never guarantee exam ranks or jobs, and suggest concrete solutions + backup paths when helpful.`,
    relevantNotes.length > 0 ? `Relevant notes from student's Library:\n- ${relevantNotes.join('\n- ')}` : '',
  ].filter(Boolean);

  return parts.join('\n');
}

export const FOLLOW_UPS_MARKER = '[[FOLLOW_UPS]]';

/**
 * Splits a coach response into clean prose body and up to 3 clickable follow-up prompts.
 * Safely hides any trailing partial `[[FOLLOW_UPS]]` marker while streaming so users never see raw delimiters.
 */
export function parseCoachFollowUps(rawText: string): { body: string; followUps: string[] } {
  const text = String(rawText || '');
  const markerIdx = text.indexOf(FOLLOW_UPS_MARKER);
  if (markerIdx !== -1) {
    const body = text.slice(0, markerIdx).trim();
    const tail = text.slice(markerIdx + FOLLOW_UPS_MARKER.length).trim();
    const followUps = tail
      .split(/\r?\n/)
      .map((line) => line.replace(/^[-*•\d.)\s]+/, '').replace(/\*\*/g, '').replace(/^["']|["']$/g, '').trim())
      .filter((line) => line.length >= 6 && line.length <= 120)
      .slice(0, 3);
    return { body, followUps };
  }

  // Strip partial delimiter prefix if a stream chunk ends mid-token (e.g. "[[FOLL")
  const partialIdx = text.search(/\[\[(?:F(?:O(?:L(?:L(?:O(?:W(?:_(?:U(?:P(?:S(?:\])?)?)?)?)?)?)?)?)?)?)?$/);
  const body = (partialIdx !== -1 ? text.slice(0, partialIdx) : text).trim();
  return { body, followUps: [] };
}

/**
 * Recommends a single contextual next tool in the app based on the student's question and response.
 */
export function suggestCoachAction(
  question: string,
  answer: string,
  hasRole: boolean
): { label: string; mode: AppMode } | undefined {
  const combined = `${question} ${answer}`.toLowerCase();
  if (/\b(flashcard|notes|summarize|summarise|revision card|memorize|memorise)\b/.test(combined)) {
    return { label: 'Make flashcards', mode: 'notes' };
  }
  if (/\b(mock paper|timed test|full test|exam simulation|time management)\b/.test(combined)) {
    return { label: 'Start timed mock', mode: 'mock' };
  }
  if (/\b(quiz|mcq|test me|practice question|active recall)\b/.test(combined)) {
    return { label: 'Take rapid quiz', mode: 'quiz' };
  }
  if (/\b(interview|viva|hr question|tell me about yourself)\b/.test(combined)) {
    return { label: 'Practise interview', mode: 'interview' };
  }
  if (/\b(numerical|equation|proof|step-by-step|solve|derive|stuck on)\b/.test(combined)) {
    return { label: 'Open Doubt Solver', mode: 'doubt' };
  }
  if (/\b(career|stream|college|scholarship|which option|confused about future|salary)\b/.test(combined) || !hasRole) {
    return { label: 'Explore paths', mode: 'explorer' };
  }
  if (/\b(schedule|timetable|weekly plan|study plan|routine)\b/.test(combined)) {
    return { label: 'Open Study Plan', mode: 'plan' };
  }
  return undefined;
}

/**
 * Returns up to 4 calm, high-value starter questions tailored to the student's actual state
 * (weak topic, uploaded syllabus, or stage) to reduce blank-page anxiety and choice overload.
 */
export function buildContextualStarters(
  student: StudentData
): Array<{ label: string; prompt: string; style: CoachAnswerStyle }> {
  const starters: Array<{ label: string; prompt: string; style: CoachAnswerStyle }> = [];
  const weakTopics = getWeakTopics(student);

  if (weakTopics.length > 0) {
    starters.push({
      label: `Fix weak topic: ${weakTopics[0]}`,
      prompt: `My weakest topic right now is ${weakTopics[0]}. Explain the core idea simply and give me 1 practice question.`,
      style: 'step_by_step',
    });
  }

  if (student.syllabi.length > 0) {
    const subj = student.syllabi[0];
    const firstUnit = subj.units[0]?.unit || 'the first chapter';
    starters.push({
      label: `Revise ${subj.subject}`,
      prompt: `Coach me on ${subj.subject} (${firstUnit}). What matters most for exams and what should I study first today?`,
      style: 'direct',
    });
  }

  if (student.role) {
    const cleanGoal = formatCleanGoalTagline(student.role, student.explorer_profile?.qualification) || student.role;
    const shortGoal = cleanGoal.length > 34 ? `${cleanGoal.slice(0, 31).trimEnd()}…` : cleanGoal;
    starters.push({
      label: `Next step for ${shortGoal}`,
      prompt: `Given my current progress toward ${cleanGoal}, what are the top 3 concrete actions I should complete this week?`,
      style: 'action_plan',
    });
    starters.push({
      label: 'Test my memory with a quick quiz',
      prompt: `Quiz me on the most important foundational concept for ${cleanGoal} right now.`,
      style: 'quiz_me',
    });
  } else {
    starters.push({
      label: 'Help me pick a study or career goal',
      prompt: 'I am not sure which career or exam goal fits me best. Ask me 3 quick questions to narrow down strong options.',
      style: 'direct',
    });
    starters.push({
      label: 'Explain a tough topic step by step',
      prompt: 'Can you explain a concept I am stuck on step by step using a simple example?',
      style: 'step_by_step',
    });
    starters.push({
      label: 'Build a realistic 1-week study plan',
      prompt: 'Help me create a stress-free 7-day study routine for 45–60 minutes a day.',
      style: 'action_plan',
    });
  }

  if (starters.length < 4) {
    starters.push({
      label: 'Quiz me to check understanding',
      prompt: 'Ask me 2 quick questions to check my understanding before I move to the next topic.',
      style: 'quiz_me',
    });
  }

  return starters.slice(0, 4);
}
