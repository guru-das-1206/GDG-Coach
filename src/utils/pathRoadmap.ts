import type { AppMode, ExploredPath, ReadinessTrendPoint, StudentData } from '../types';
import { computeEvidenceReadiness, computeReadinessScore, recentAverage } from './readiness';
import { sanitizeMicroGoal } from './microGoal';

export interface VisualRoadmapPhase {
  id: string;
  phaseNumber: 1 | 2 | 3 | 4;
  title: string;
  timeframe: string;
  status: 'completed' | 'current' | 'upcoming';
  targetReadiness: number;
  summary: string;
  actions: string[];
  ctaLabel: string;
  ctaMode: AppMode;
}

export interface ReadinessTrendSummary {
  points: ReadinessTrendPoint[];
  latestScore: number;
  delta: number;
  trendLabel: 'Improving' | 'Steady' | 'Needs focus';
  verifiedOverall: number | null;
  claimedEstimate: number | null;
  signalCount: number;
}

export interface ComparableGoalItem {
  id: string;
  kind: 'explored_path' | 'active_goal' | 'past_goal';
  title: string;
  category: string;
  readiness: number;
  readinessNote: string;
  eligibility: string;
  cost: string;
  costTier: 'Low' | 'Moderate' | 'Varies';
  timeline: string;
  gaps: string[];
  risks: string;
  backup: string;
  firstStep: string;
  verifyWhere: string;
  isActiveGoal: boolean;
  factCheckedDate: string | null;
  sourceCount: number;
}

/**
 * Deterministically builds a 4-phase visual roadmap for any explored career/exam path,
 * calibrated to the student's current path readiness and active workspace state.
 */
export function buildVisualRoadmapPhases(path: ExploredPath, student: StudentData): VisualRoadmapPhase[] {
  const readiness = Math.max(0, Math.min(100, Math.round(path.readiness || 0)));
  const isGoalActive =
    student.role.trim().toLowerCase() === path.title.trim().toLowerCase() && student.role.trim().length > 0;
  const hasVerifiedCheck = Boolean(path.checked?.date);
  const gapList = path.gaps.length > 0 ? path.gaps : ['Core role fundamentals', 'Official exam/role screening practice'];

  const phase1Status: VisualRoadmapPhase['status'] =
    hasVerifiedCheck || (isGoalActive && readiness >= 40) ? 'completed' : 'current';
  const phase2Status: VisualRoadmapPhase['status'] =
    readiness >= 70 ? 'completed' : phase1Status === 'completed' ? 'current' : 'upcoming';
  const phase3Status: VisualRoadmapPhase['status'] =
    readiness >= 85 ? 'completed' : phase2Status === 'completed' ? 'current' : 'upcoming';
  const phase4Status: VisualRoadmapPhase['status'] = phase3Status === 'completed' ? 'current' : 'upcoming';

  const lift1 = Math.min(100, Math.max(readiness, Math.min(55, readiness + 8)));
  const lift2 = Math.min(100, Math.max(lift1 + 10, Math.min(75, readiness + 18)));
  const lift3 = Math.min(100, Math.max(lift2 + 8, 85));

  return [
    {
      id: `${path.id}-p1`,
      phaseNumber: 1,
      title: 'Verify & Start',
      timeframe: 'This month',
      status: phase1Status,
      targetReadiness: lift1,
      summary: path.first_step || 'Confirm official eligibility and register on the verified portal.',
      actions: [
        path.first_step || 'Complete your initial path orientation step.',
        `Verify official rules at: ${path.verify_where || 'official exam or employer portal'}`,
        hasVerifiedCheck
          ? `Fact-checked on ${path.checked?.date}`
          : 'Run live Google Search fact-check to confirm current dates & rules',
      ],
      ctaLabel: 'Run Skills Check',
      ctaMode: 'skillcheck',
    },
    {
      id: `${path.id}-p2`,
      phaseNumber: 2,
      title: 'Close Skill Gaps',
      timeframe: 'Weeks 2–4',
      status: phase2Status,
      targetReadiness: lift2,
      summary: `Bridge ${gapList.length} priority gap${gapList.length === 1 ? '' : 's'} with focused drills and structured study.`,
      actions: [
        ...gapList.slice(0, 3).map((g) => `Strengthen: ${g}`),
        'Use Rapid Quiz and Syllabus & Papers to convert weak units into steady accuracy',
      ],
      ctaLabel: 'Open Skill Builder',
      ctaMode: 'skills',
    },
    {
      id: `${path.id}-p3`,
      phaseNumber: 3,
      title: 'Simulate & Prove',
      timeframe: 'Mid-track',
      status: phase3Status,
      targetReadiness: lift3,
      summary: 'Build verifiable evidence through timed papers, mock interviews, and portfolio proof.',
      actions: [
        'Complete 2+ Timed Mock Papers under real exam/screening pressure',
        'Run a Voice Interview session to sharpen clear, structured explanations',
        'Complete a hands-on Skill Builder mini-project with 2-question viva',
      ],
      ctaLabel: 'Take Mock Paper',
      ctaMode: 'mock',
    },
    {
      id: `${path.id}-p4`,
      phaseNumber: 4,
      title: 'Apply & Safeguard',
      timeframe: path.timeline || 'Target timeline',
      status: phase4Status,
      targetReadiness: 90,
      summary: `Target window: ${path.timeline || 'Varies by cycle'}. Keep a parallel fallback ready.`,
      actions: [
        `Eligibility check: ${path.eligibility}`,
        `Key risk to manage: ${path.risks}`,
        `Parallel backup option: ${path.backup}`,
      ],
      ctaLabel: 'View Study Plan',
      ctaMode: 'plan',
    },
  ];
}

/**
 * Produces chronological readiness score trends for Path Explorer's summary panel,
 * merging explicit readiness_history with fallback derived points from recent assessments.
 */
export function buildReadinessTrendSeries(student: StudentData): ReadinessTrendSummary {
  const evidence = computeEvidenceReadiness(student);
  const currentOverall = computeReadinessScore(student).total;

  let points: ReadinessTrendPoint[] = Array.isArray(student.readiness_history)
    ? student.readiness_history
        .filter((p) => p && typeof p.score === 'number' && typeof p.date === 'string')
        .map((p) => ({
          date: p.date,
          score: Math.max(0, Math.min(100, Math.round(p.score))),
          verifiedScore:
            typeof p.verifiedScore === 'number' ? Math.max(0, Math.min(100, Math.round(p.verifiedScore))) : null,
          label: p.label || p.date,
        }))
    : [];

  if (points.length === 0) {
    const derived: ReadinessTrendPoint[] = [];
    const checkList = student.skill_checks || [];
    checkList.forEach((sc, i) => {
      derived.push({
        date: sc.date,
        score: Math.round(sc.overall),
        verifiedScore: Math.round(sc.overall),
        label: `Skills Check ${i + 1}`,
      });
    });

    (student.mock_scores || []).slice(-3).forEach((m, i) => {
      derived.push({
        date: student.last_visit || new Date().toISOString().slice(0, 10),
        score: Math.round(m),
        verifiedScore: Math.round(m),
        label: `Mock #${i + 1}`,
      });
    });

    if (derived.length === 0 && (student.quiz_scores?.length || 0) > 0) {
      student.quiz_scores.slice(-4).forEach((q, i) => {
        derived.push({
          date: student.last_visit || new Date().toISOString().slice(0, 10),
          score: Math.round(q),
          verifiedScore: Math.round(q),
          label: `Quiz #${i + 1}`,
        });
      });
    }

    const today = new Date().toISOString().slice(0, 10);
    if (derived.length === 0 || derived[derived.length - 1].score !== currentOverall) {
      derived.push({
        date: today,
        score: currentOverall,
        verifiedScore: evidence.overall,
        label: 'Current',
      });
    }
    points = derived;
  }

  const bounded = points.slice(-8);
  const firstScore = bounded[0]?.score ?? currentOverall;
  const latestScore = bounded[bounded.length - 1]?.score ?? currentOverall;
  const delta = latestScore - firstScore;
  const trendLabel: ReadinessTrendSummary['trendLabel'] =
    delta >= 4 ? 'Improving' : delta <= -4 ? 'Needs focus' : 'Steady';

  return {
    points: bounded,
    latestScore,
    delta,
    trendLabel,
    verifiedOverall: evidence.overall,
    claimedEstimate: evidence.claimed,
    signalCount: evidence.components.length,
  };
}

export function classifyCostTier(costText: string): 'Low' | 'Moderate' | 'Varies' {
  const lower = (costText || '').toLowerCase();
  if (lower.includes('free') || lower.includes('very low') || lower.includes('low')) return 'Low';
  if (lower.includes('moderate') || lower.includes('medium')) return 'Moderate';
  return 'Varies';
}

/**
 * Normalizes explored paths, the student's active goal, and archived past goals into a
 * single side-by-side comparison structure (up to 4 items).
 */
export function buildComparableGoals(
  student: StudentData,
  selectedIds: string[],
  maxItems = 4
): ComparableGoalItem[] {
  const allCandidates: ComparableGoalItem[] = [];
  const activeRoleNorm = student.role.trim().toLowerCase();

  for (const p of student.explorer?.paths || []) {
    allCandidates.push({
      id: p.id,
      kind: 'explored_path',
      title: p.title,
      category: p.category,
      readiness: Math.max(0, Math.min(100, Math.round(p.readiness || 0))),
      readinessNote: p.readiness_note,
      eligibility: p.eligibility,
      cost: p.cost,
      costTier: classifyCostTier(p.cost),
      timeline: p.timeline,
      gaps: p.gaps || [],
      risks: p.risks,
      backup: p.backup,
      firstStep: p.first_step,
      verifyWhere: p.verify_where,
      isActiveGoal: activeRoleNorm.length > 0 && p.title.trim().toLowerCase() === activeRoleNorm,
      factCheckedDate: p.checked?.date || null,
      sourceCount: p.checked?.sources?.length || 0,
    });
  }

  // Include active goal as a comparable option if not already matched verbatim by an explored path
  if (student.role.trim()) {
    const alreadyInPaths = allCandidates.some((c) => c.isActiveGoal);
    if (!alreadyInPaths) {
      const score = computeReadinessScore(student).total;
      const evidence = computeEvidenceReadiness(student);
      allCandidates.unshift({
        id: 'active-goal',
        kind: 'active_goal',
        title: student.role,
        category: 'active goal',
        readiness: evidence.overall ?? score,
        readinessNote:
          evidence.overall !== null
            ? `Verified across ${evidence.components.length} practice signal(s).`
            : 'Based on current roadmap progress; complete Skills Check to verify.',
        eligibility: 'Check official exam or employer requirements via Google Search.',
        cost: 'Depends on chosen study resources',
        costTier: 'Varies',
        timeline: student.assessment?.prep_weeks ? `${student.assessment.prep_weeks} weeks estimated` : '4-week active roadmap',
        gaps: (student.roadmap_data?.gaps || []).map((g) => g.skill).slice(0, 4),
        risks: 'Verify latest dates and screening format officially.',
        backup: 'Keep 1–2 alternative Path Explorer routes bookmarked.',
        firstStep: student.roadmap_data?.roadmap?.[0]?.tasks?.[0] || 'Continue Week 1 Study Plan tasks.',
        verifyWhere: 'Official exam body or employer careers page',
        isActiveGoal: true,
        factCheckedDate: null,
        sourceCount: 0,
      });
    }
  }

  // Include past goals so students can compare where they stood before switching
  (student.past_goals || []).forEach((pg, idx) => {
    const mockAvg = recentAverage(pg.mock_scores || []);
    const quizAvg = recentAverage(pg.quiz_scores || []);
    const readiness = Math.round(mockAvg > 0 && quizAvg > 0 ? (mockAvg + quizAvg) / 2 : mockAvg || quizAvg || 35);
    allCandidates.push({
      id: `past-goal-${idx}`,
      kind: 'past_goal',
      title: pg.goal,
      category: `past goal (until ${pg.until})`,
      readiness,
      readinessNote: `Archived with ${pg.mock_scores.length} mock(s), ${pg.quiz_scores.length} quiz(zes), ${pg.projects} project(s).`,
      eligibility: 'Previously tracked goal — verify current eligibility officially.',
      cost: 'Varies',
      costTier: 'Varies',
      timeline: `Tracked until ${pg.until}`,
      gaps: [],
      risks: 'Goal was previously archived.',
      backup: 'Current active goal',
      firstStep: 'Review archived scores before deciding whether to return.',
      verifyWhere: 'Official portal',
      isActiveGoal: false,
      factCheckedDate: null,
      sourceCount: 0,
    });
  });

  if (selectedIds.length === 0) {
    return allCandidates.slice(0, Math.min(3, maxItems));
  }

  const byId = new Map(allCandidates.map((item) => [item.id, item]));
  const picked = selectedIds
    .map((id) => byId.get(id))
    .filter((item): item is ComparableGoalItem => Boolean(item))
    .slice(0, maxItems);

  return picked.length > 0 ? picked : allCandidates.slice(0, Math.min(3, maxItems));
}

/**
 * Strips undefined values and enforces firebase-blueprint.json volumetric bounds
 * before writing a compact, low-expression student profile envelope to Firestore.
 */
export function sanitizeProfileForFirestore(uid: string, student: StudentData): Record<string, unknown> {
  const clampStr = (val: string | null | undefined, max: number): string =>
    typeof val === 'string' ? val.slice(0, max) : '';

  const isPlainObj = (val: unknown): val is Record<string, unknown> =>
    Boolean(val && typeof val === 'object' && !Array.isArray(val));

  const cleanMapList = (arr: unknown, max: number): Record<string, unknown>[] =>
    Array.isArray(arr) ? arr.filter(isPlainObj).slice(-max) : [];

  const validSteps = new Set(['ask_role', 'choose_path', 'ask_skills', 'coach_mode']);
  const step = validSteps.has(student.step) ? student.step : 'coach_mode';

  const unlockedBadges = Array.isArray(student.unlocked_badges)
    ? Array.from(new Set(student.unlocked_badges.filter((x) => typeof x === 'string' && x.trim().length > 0)))
        .map((x) => x.trim().slice(0, 64))
        .slice(0, 30)
    : [];

  const badgeUnlockDates: Record<string, string> = {};
  if (isPlainObj(student.badge_unlock_dates)) {
    for (const [k, v] of Object.entries(student.badge_unlock_dates).slice(0, 30)) {
      if (typeof v === 'string') {
        badgeUnlockDates[k.slice(0, 64)] = v.slice(0, 32);
      }
    }
  }

  const workspace: Record<string, unknown> = {
    skills: clampStr(student.skills, 4000),
    situation: clampStr(student.situation, 2000),
    exam_duration: Math.max(5, Math.min(360, Math.round(Number(student.exam_duration) || 60))),
    skill_projects_completed: Math.max(0, Math.min(500, Math.round(Number(student.skill_projects_completed) || 0))),
    readiness_division:
      student.readiness_division === 'beginner' ||
      student.readiness_division === 'intermediate' ||
      student.readiness_division === 'exam_ready'
        ? student.readiness_division
        : null,
    consent: isPlainObj(student.consent) ? student.consent : null,
    selected_path_id: student.selected_path_id ? clampStr(student.selected_path_id, 128) : null,
    compared_path_ids: Array.isArray(student.compared_path_ids)
      ? student.compared_path_ids.filter((x) => typeof x === 'string').slice(0, 4)
      : [],
    readiness_history: cleanMapList(student.readiness_history, 60),
    topics: Array.isArray(student.topics) ? student.topics.filter((x) => typeof x === 'string').slice(0, 40) : [],
    interview_scores: Array.isArray(student.interview_scores)
      ? student.interview_scores.filter((n) => typeof n === 'number' && Number.isFinite(n)).slice(-100)
      : [],
    interview_runs: Array.isArray(student.interview_runs)
      ? student.interview_runs.filter((n) => typeof n === 'number' && Number.isFinite(n)).slice(-100)
      : [],
    quiz_scores: Array.isArray(student.quiz_scores)
      ? student.quiz_scores.filter((n) => typeof n === 'number' && Number.isFinite(n)).slice(-100)
      : [],
    mock_scores: Array.isArray(student.mock_scores)
      ? student.mock_scores.filter((n) => typeof n === 'number' && Number.isFinite(n)).slice(-100)
      : [],
    activity: Array.isArray(student.activity)
      ? student.activity.filter((x) => typeof x === 'string').slice(-400)
      : [],
    done: isPlainObj(student.done) ? student.done : {},
    topic_stats: isPlainObj(student.topic_stats) ? student.topic_stats : {},
    subject_papers: isPlainObj(student.subject_papers) ? student.subject_papers : {},
    passes: isPlainObj(student.passes) ? student.passes : { week: '', used: 0 },
    roadmap_data: isPlainObj(student.roadmap_data) ? student.roadmap_data : null,
    assessment: isPlainObj(student.assessment) ? student.assessment : null,
    skill_checks: cleanMapList(student.skill_checks, 30),
    explorer_profile: isPlainObj(student.explorer_profile) ? student.explorer_profile : {},
    explorer: isPlainObj(student.explorer) ? student.explorer : null,
    market_insights: isPlainObj(student.market_insights) ? student.market_insights : null,
    flashcard_decks: cleanMapList(student.flashcard_decks, 20),
    past_goals: cleanMapList(student.past_goals, 25),
    syllabi: cleanMapList(student.syllabi, 20),
    library: cleanMapList(student.library, 25),
    messages: cleanMapList(student.messages, 120),
    daily_micro_goal: sanitizeMicroGoal(student.daily_micro_goal),
    badge_unlock_dates: badgeUnlockDates,
    active_exam:
      student.active_exam &&
      typeof student.active_exam === 'object' &&
      Array.isArray(student.active_exam.qs) &&
      student.active_exam.qs.length > 0
        ? {
            id: Number(student.active_exam.id) || Date.now(),
            qs: student.active_exam.qs.slice(0, 30),
            endTimeMs: Number(student.active_exam.endTimeMs) || Date.now() + 15 * 60_000,
            minutes: Math.max(5, Math.min(360, Math.round(Number(student.active_exam.minutes) || 15))),
            subject:
              typeof student.active_exam.subject === 'string'
                ? student.active_exam.subject.slice(0, 140)
                : null,
            dropped: Math.max(0, Math.round(Number(student.active_exam.dropped) || 0)),
          }
        : undefined,
  };

  const cleanObj: Record<string, unknown> = {
    uid: uid.slice(0, 128),
    displayName: clampStr(student.displayName || 'Student', 100).trim() || 'Student',
    notice_ok: Boolean(student.notice_ok),
    step,
    role: clampStr(student.role, 160),
    level_name: student.level_name ? clampStr(student.level_name, 60) : null,
    last_visit: student.last_visit ? clampStr(student.last_visit, 32) : null,
    micro_goals_completed: Math.max(0, Math.min(10000, Math.round(Number(student.micro_goals_completed) || 0))),
    unlocked_badges: unlockedBadges,
    workspace,
  };

  // Strip nested undefined values safely for Firestore
  return JSON.parse(JSON.stringify(cleanObj)) as Record<string, unknown>;
}

/**
 * Hydrates a StudentData object from either the compact workspace-envelope Firestore
 * schema or a legacy flat Firestore document.
 */
export function hydrateProfileFromFirestore(uid: string, raw: Record<string, unknown>): StudentData {
  const ws =
    raw.workspace && typeof raw.workspace === 'object' && !Array.isArray(raw.workspace)
      ? (raw.workspace as Record<string, unknown>)
      : raw;

  return {
    ...(ws as unknown as StudentData),
    uid,
    displayName: typeof raw.displayName === 'string' && raw.displayName.trim() ? raw.displayName : 'Student',
    notice_ok: Boolean(raw.notice_ok),
    step: (raw.step as StudentData['step']) || 'ask_role',
    role: typeof raw.role === 'string' ? raw.role : '',
    level_name: typeof raw.level_name === 'string' ? raw.level_name : null,
    last_visit: typeof raw.last_visit === 'string' ? raw.last_visit : null,
    micro_goals_completed: Math.max(0, Math.round(Number(raw.micro_goals_completed) || 0)),
    unlocked_badges: Array.isArray(raw.unlocked_badges)
      ? raw.unlocked_badges.filter((x): x is string => typeof x === 'string')
      : [],
    badge_unlock_dates:
      ws.badge_unlock_dates && typeof ws.badge_unlock_dates === 'object' && !Array.isArray(ws.badge_unlock_dates)
        ? (ws.badge_unlock_dates as Record<string, string>)
        : {},
    active_exam:
      ws.active_exam &&
      typeof ws.active_exam === 'object' &&
      !Array.isArray(ws.active_exam) &&
      Array.isArray((ws.active_exam as { qs?: unknown[] }).qs) &&
      ((ws.active_exam as { qs: unknown[] }).qs.length > 0)
        ? (ws.active_exam as StudentData['active_exam'])
        : null,
  };
}
