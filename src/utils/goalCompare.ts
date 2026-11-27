import type { ExploredPath, StudentData } from '../types';
import { buildComparableGoals, type ComparableGoalItem } from './pathRoadmap';
import { buildSkillGapRoadmap, parseCurrentSkills } from './skillGapRoadmap';
import { STARTER_PATH_BLUEPRINTS } from '../data/zeroQuotaHub';

export interface RequiredSkillItem {
  name: string;
  status: 'Covered' | 'Strengthen' | 'Missing';
  estimatedHours: string;
  isShared: boolean;
}

export interface TimelineMilestone {
  phase: string;
  windowLabel: string;
  focus: string;
}

export interface TimelineProjection {
  rawLabel: string;
  shortLabel: string;
  minMonths: number;
  maxMonths: number;
  midpointMonths: number;
  paceNote: string;
  milestones: TimelineMilestone[];
}

export interface ComparedGoalProfile {
  item: ComparableGoalItem;
  readinessSourceLabel: string;
  requiredSkills: RequiredSkillItem[];
  coveredCount: number;
  strengthenCount: number;
  missingCount: number;
  timeline: TimelineProjection;
}

export interface SideBySideGoalComparison {
  goalA: ComparedGoalProfile;
  goalB: ComparedGoalProfile;
  readinessDelta: number; // goalA.readiness - goalB.readiness
  higherReadiness: 'A' | 'B' | 'tie';
  fasterTimeline: 'A' | 'B' | 'tie';
  timelineBarPercentA: number;
  timelineBarPercentB: number;
  sharedSkills: string[];
  uniqueSkillsA: string[];
  uniqueSkillsB: string[];
}

const COMPARE_STOP_WORDS = new Set([
  'and', 'the', 'for', 'with', 'core', 'basic', 'basics', 'skills', 'skill',
  'fundamentals', 'foundation', 'practical', 'hands', 'mini', 'project', 'prep',
]);

function normalizeSkillTokens(text: string): Set<string> {
  return new Set(
    String(text || '')
      .toLowerCase()
      .replace(/[^a-z0-9+#\s]/g, ' ')
      .split(/\s+/)
      .filter((t) => t.length >= 2 && !COMPARE_STOP_WORDS.has(t))
  );
}

function skillsOverlap(a: string, b: string): boolean {
  const normA = a.toLowerCase().trim();
  const normB = b.toLowerCase().trim();
  if (!normA || !normB) return false;
  if (normA === normB || normA.includes(normB) || normB.includes(normA)) return true;

  const tokA = normalizeSkillTokens(a);
  const tokB = normalizeSkillTokens(b);
  if (tokA.size === 0 || tokB.size === 0) return false;

  let matches = 0;
  for (const t of tokA) {
    if (tokB.has(t)) matches++;
  }
  const minSize = Math.min(tokA.size, tokB.size);
  return matches >= Math.max(1, Math.ceil(minSize * 0.5));
}

function getPaceMultiplier(timeAvailable?: string): { mult: number; note: string } {
  const lower = String(timeAvailable || '').toLowerCase();
  if (lower.includes('full-time') && (lower.includes('3-6') || lower.includes('3–6'))) {
    return { mult: 0.8, note: 'Full-time focus (~25–30 hrs/wk)' };
  }
  if (lower.includes('full-time')) {
    return { mult: 0.85, note: 'Full-time study pace (~25+ hrs/wk)' };
  }
  if (lower.includes('income within 1-2')) {
    return { mult: 0.75, note: 'Intensive sprint pace (~25–35 hrs/wk)' };
  }
  return { mult: 1.0, note: 'Part-time pace (~10–14 hrs/wk alongside study/work)' };
}

function formatMonthRange(minM: number, maxM: number): string {
  const lo = Math.max(0.5, Math.round(minM * 2) / 2);
  const hi = Math.max(lo, Math.round(maxM * 2) / 2);
  if (hi < 1.5) {
    const loWeeks = Math.max(2, Math.round(lo * 4));
    const hiWeeks = Math.max(loWeeks, Math.round(hi * 4));
    return loWeeks === hiWeeks ? `~${loWeeks} weeks` : `${loWeeks}–${hiWeeks} weeks`;
  }
  const loStr = Number.isInteger(lo) ? String(lo) : lo.toFixed(1);
  const hiStr = Number.isInteger(hi) ? String(hi) : hi.toFixed(1);
  return loStr === hiStr ? `~${loStr} months` : `${loStr}–${hiStr} months`;
}

/**
 * Parses rough timeline text (e.g. "2–4 months", "6–12 months", "4 weeks", "1–2 years")
 * into a structured month projection and 4 milestone windows calibrated to readiness & study pace.
 */
export function parseTimelineProjection(
  timelineText: string,
  readiness: number,
  timeAvailable?: string,
  firstStep?: string,
  topGap?: string
): TimelineProjection {
  const raw = String(timelineText || '').trim();
  const lower = raw.toLowerCase();
  const pace = getPaceMultiplier(timeAvailable);

  let minMonths = 0;
  let maxMonths = 0;

  const yearRange = lower.match(/(\d+(?:\.\d+)?)\s*(?:-|–|to)\s*(\d+(?:\.\d+)?)\s*[\s-]*year/);
  const singleYear = lower.match(/(\d+(?:\.\d+)?)[\s+-]*year/);
  const monthRange = lower.match(/(\d+(?:\.\d+)?)\s*(?:-|–|to)\s*(\d+(?:\.\d+)?)\s*[\s-]*month/);
  const singleMonth = lower.match(/(\d+(?:\.\d+)?)[\s+-]*month/);
  const weekRange = lower.match(/(\d+(?:\.\d+)?)\s*(?:-|–|to)\s*(\d+(?:\.\d+)?)\s*[\s-]*week/);
  const singleWeek = lower.match(/(\d+(?:\.\d+)?)[\s+-]*week/);

  if (yearRange) {
    minMonths = Number(yearRange[1]) * 12;
    maxMonths = Number(yearRange[2]) * 12;
  } else if (singleYear) {
    const y = Number(singleYear[1]) * 12;
    minMonths = Math.max(6, y * 0.85);
    maxMonths = y * 1.15;
  } else if (monthRange) {
    minMonths = Number(monthRange[1]);
    maxMonths = Number(monthRange[2]);
  } else if (singleMonth) {
    const m = Number(singleMonth[1]);
    minMonths = Math.max(1, m * 0.8);
    maxMonths = Math.max(minMonths, m * 1.2);
  } else if (weekRange) {
    minMonths = Number(weekRange[1]) / 4;
    maxMonths = Number(weekRange[2]) / 4;
  } else if (singleWeek) {
    const w = Number(singleWeek[1]) / 4;
    minMonths = Math.max(0.5, w * 0.85);
    maxMonths = Math.max(minMonths, w * 1.15);
  } else {
    // Derive an honest rough estimate from readiness when no numeric duration is provided
    const clamped = Math.max(0, Math.min(100, readiness));
    if (clamped >= 75) {
      minMonths = 1.5;
      maxMonths = 3;
    } else if (clamped >= 50) {
      minMonths = 3;
      maxMonths = 6;
    } else {
      minMonths = 6;
      maxMonths = 10;
    }
  }

  minMonths = Math.max(0.5, Math.round(minMonths * pace.mult * 10) / 10);
  maxMonths = Math.max(minMonths, Math.round(maxMonths * pace.mult * 10) / 10);
  const midpointMonths = Math.round(((minMonths + maxMonths) / 2) * 10) / 10;

  const p1End = Math.max(0.5, Math.round(midpointMonths * 0.25 * 2) / 2);
  const p2End = Math.max(p1End + 0.5, Math.round(midpointMonths * 0.6 * 2) / 2);
  const p3End = Math.max(p2End + 0.5, Math.round(midpointMonths * 0.85 * 2) / 2);

  const milestones: TimelineMilestone[] = [
    {
      phase: '1. Verify & Base',
      windowLabel: formatMonthRange(0.5, p1End),
      focus: firstStep || 'Confirm official eligibility, syllabus, and baseline diagnostic.',
    },
    {
      phase: '2. Build Core Skills',
      windowLabel: formatMonthRange(p1End, p2End),
      focus: topGap ? `Close priority gap: ${topGap} + structured drills.` : 'Close missing core skills with weekly practice.',
    },
    {
      phase: '3. Proof & Mocks',
      windowLabel: formatMonthRange(p2End, p3End),
      focus: 'Complete timed mock papers, voice interview runs, and a verifiable project.',
    },
    {
      phase: '4. Apply / Sit Exam',
      windowLabel: formatMonthRange(p3End, maxMonths),
      focus: 'Submit applications or sit target screening while keeping backup route open.',
    },
  ];

  const shortLabel = formatMonthRange(minMonths, maxMonths);

  return {
    rawLabel: raw && !/^tracked until/i.test(raw) ? raw : shortLabel,
    shortLabel,
    minMonths,
    maxMonths,
    midpointMonths,
    paceNote: pace.note,
    milestones,
  };
}

/**
 * Returns all selectable career goal options for the Path Explorer Compare workbench:
 * explored paths, active goal, past goals, plus instant curated starter goals when the user
 * has fewer than 2 paths so Compare is always immediately usable.
 */
export function getSelectableCompareGoals(
  student: StudentData,
  customGoals: ComparableGoalItem[] = []
): ComparableGoalItem[] {
  const allPaths = student.explorer?.paths || [];
  const baseIds = [
    'active-goal',
    ...allPaths.map((p) => p.id),
    ...(student.past_goals || []).map((_, idx) => `past-goal-${idx}`),
  ];
  const existing = buildComparableGoals(student, baseIds, 24);
  const seenTitles = new Set(existing.map((c) => c.title.toLowerCase().trim()));
  const result: ComparableGoalItem[] = [...existing];

  for (const custom of customGoals) {
    const key = custom.title.toLowerCase().trim();
    if (key && !seenTitles.has(key)) {
      seenTitles.add(key);
      result.push(custom);
    }
  }

  // Ensure users always have at least 4 realistic goals to compare even before running Path Explorer
  if (result.length < 4) {
    for (const bp of STARTER_PATH_BLUEPRINTS) {
      for (const path of bp.paths) {
        const key = path.title.toLowerCase().trim();
        if (!seenTitles.has(key)) {
          seenTitles.add(key);
          result.push({
            id: `catalog-${path.id}`,
            kind: 'explored_path',
            title: path.title,
            category: path.category,
            readiness: Math.max(0, Math.min(100, Math.round(path.readiness || 0))),
            readinessNote: path.readiness_note,
            eligibility: path.eligibility,
            cost: path.cost,
            costTier: path.cost.toLowerCase().includes('low') || path.cost.toLowerCase().includes('free') ? 'Low' : 'Moderate',
            timeline: path.timeline,
            gaps: path.gaps || [],
            risks: path.risks,
            backup: path.backup,
            firstStep: path.first_step,
            verifyWhere: path.verify_where,
            isActiveGoal: student.role.trim().toLowerCase() === key,
            factCheckedDate: null,
            sourceCount: 0,
          });
        }
        if (result.length >= 6) break;
      }
      if (result.length >= 6) break;
    }
  }

  return result;
}

/**
 * Builds a ComparableGoalItem for any custom career goal typed by the user,
 * using deterministic skill overlap analysis so readiness, skills, and timeline are grounded and honest.
 */
export function createCustomComparableGoal(title: string, student: StudentData): ComparableGoalItem {
  const cleanTitle = title.trim().slice(0, 120);
  const skillsContext =
    [student.skills, student.explorer_profile.skills, student.explorer_profile.interests]
      .filter(Boolean)
      .join(', ') || '';

  const roadmap = buildSkillGapRoadmap(cleanTitle, skillsContext, null);
  const total = Math.max(1, roadmap.prioritizedTopics.length);
  const covered = roadmap.prioritizedTopics.filter((t) => t.status === 'Covered').length;
  const strengthen = roadmap.prioritizedTopics.filter((t) => t.status === 'Strengthen').length;
  const estimatedReadiness = Math.max(20, Math.min(85, Math.round(((covered + strengthen * 0.5) / total) * 75 + 20)));
  const missingNames = roadmap.prioritizedTopics
    .filter((t) => t.status !== 'Covered')
    .map((t) => t.topic)
    .slice(0, 4);

  return {
    id: `custom-${cleanTitle.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || Date.now()}`,
    kind: 'explored_path',
    title: cleanTitle,
    category: 'custom career goal',
    readiness: estimatedReadiness,
    readinessNote:
      parseCurrentSkills(skillsContext).length > 0
        ? `Estimated from overlap with your current skills (${covered}/${total} core skills covered). Verify live facts via Google Search.`
        : 'Baseline estimate — add your current skills or run Google Search comparison for sharper calibration.',
    eligibility: 'Check official degree, certification, or screening eligibility via Google Search.',
    cost: 'Varies by course or exam route',
    costTier: 'Varies',
    timeline: estimatedReadiness >= 65 ? '2–4 months' : estimatedReadiness >= 45 ? '4–7 months' : '6–10 months',
    gaps: missingNames,
    risks: 'Verify current hiring demand, role prerequisites, and exam timelines officially.',
    backup: student.role || 'Keep a higher-readiness route in parallel.',
    firstStep: `Run a Google Search check for "${cleanTitle}" requirements and map Week 1 core skill drills.`,
    verifyWhere: 'Official exam body, accredited university, or employer career portals',
    isActiveGoal: student.role.trim().toLowerCase() === cleanTitle.toLowerCase(),
    factCheckedDate: null,
    sourceCount: 0,
  };
}

function buildGoalProfile(
  item: ComparableGoalItem,
  student: StudentData,
  matchedPath: ExploredPath | null
): Omit<ComparedGoalProfile, 'requiredSkills'> & { rawSkills: Array<{ name: string; status: 'Covered' | 'Strengthen' | 'Missing'; estimatedHours: string }> } {
  const skillsContext =
    [student.skills, student.explorer_profile.skills].filter(Boolean).join(', ') || '';
  const syntheticPath: ExploredPath | null = matchedPath || {
    id: item.id,
    title: item.title,
    category: 'private jobs',
    why_fit: item.readinessNote,
    eligibility: item.eligibility,
    cost: item.cost,
    timeline: item.timeline,
    risks: item.risks,
    backup: item.backup,
    first_step: item.firstStep,
    verify_where: item.verifyWhere,
    readiness: item.readiness,
    readiness_note: item.readinessNote,
    gaps: item.gaps,
  };

  const roadmap = buildSkillGapRoadmap(item.title, skillsContext, syntheticPath);
  const dedupedSkills: Array<{ name: string; status: 'Covered' | 'Strengthen' | 'Missing'; estimatedHours: string }> = [];
  for (const t of roadmap.prioritizedTopics) {
    if (dedupedSkills.some((existing) => skillsOverlap(existing.name, t.topic))) continue;
    dedupedSkills.push({
      name: t.topic,
      status: t.status,
      estimatedHours: t.estimatedHours,
    });
    if (dedupedSkills.length >= 5) break;
  }
  const rawSkills = dedupedSkills;

  const coveredCount = rawSkills.filter((s) => s.status === 'Covered').length;
  const strengthenCount = rawSkills.filter((s) => s.status === 'Strengthen').length;
  const missingCount = rawSkills.filter((s) => s.status === 'Missing').length;

  const timeline = parseTimelineProjection(
    item.timeline,
    item.readiness,
    student.explorer_profile.timeAvailable,
    item.firstStep,
    rawSkills.find((s) => s.status === 'Missing')?.name || item.gaps[0]
  );

  const readinessSourceLabel = item.category === 'custom career goal'
    ? 'Estimated from skill overlap'
    : item.isActiveGoal
      ? 'Active workspace readiness'
      : item.kind === 'past_goal'
        ? 'Archived goal readiness'
        : 'Path Explorer readiness';

  return {
    item,
    readinessSourceLabel,
    rawSkills,
    coveredCount,
    strengthenCount,
    missingCount,
    timeline,
  };
}

/**
 * Produces a complete side-by-side comparison between two selected career goals:
 * readiness scores & delta, required skills (covered/strengthen/missing + shared overlap),
 * and rough timeline projections with proportional visual bar widths.
 */
export function buildSideBySideComparison(
  student: StudentData,
  goalA: ComparableGoalItem,
  goalB: ComparableGoalItem
): SideBySideGoalComparison {
  const paths = student.explorer?.paths || [];
  const pathA = paths.find((p) => p.id === goalA.id || p.title.toLowerCase() === goalA.title.toLowerCase()) || null;
  const pathB = paths.find((p) => p.id === goalB.id || p.title.toLowerCase() === goalB.title.toLowerCase()) || null;

  const profA = buildGoalProfile(goalA, student, pathA);
  const profB = buildGoalProfile(goalB, student, pathB);

  const sharedSkills: string[] = [];
  const sharedSeen = new Set<string>();

  const skillsA: RequiredSkillItem[] = profA.rawSkills.map((skA) => {
    const isShared = profB.rawSkills.some((skB) => skillsOverlap(skA.name, skB.name));
    if (isShared) {
      const key = skA.name.toLowerCase();
      if (!sharedSeen.has(key)) {
        sharedSeen.add(key);
        sharedSkills.push(skA.name);
      }
    }
    return { ...skA, isShared };
  });

  const skillsB: RequiredSkillItem[] = profB.rawSkills.map((skB) => {
    const isShared = profA.rawSkills.some((skA) => skillsOverlap(skB.name, skA.name));
    return { ...skB, isShared };
  });

  const uniqueSkillsA = skillsA.filter((s) => !s.isShared).map((s) => s.name);
  const uniqueSkillsB = skillsB.filter((s) => !s.isShared).map((s) => s.name);

  const readinessDelta = goalA.readiness - goalB.readiness;
  const higherReadiness: 'A' | 'B' | 'tie' =
    readinessDelta >= 3 ? 'A' : readinessDelta <= -3 ? 'B' : 'tie';

  const midA = profA.timeline.midpointMonths;
  const midB = profB.timeline.midpointMonths;
  const fasterTimeline: 'A' | 'B' | 'tie' =
    midA + 0.4 < midB ? 'A' : midB + 0.4 < midA ? 'B' : 'tie';

  const maxMid = Math.max(1, midA, midB);
  const timelineBarPercentA = Math.max(16, Math.min(100, Math.round((midA / maxMid) * 100)));
  const timelineBarPercentB = Math.max(16, Math.min(100, Math.round((midB / maxMid) * 100)));

  return {
    goalA: {
      item: profA.item,
      readinessSourceLabel: profA.readinessSourceLabel,
      requiredSkills: skillsA,
      coveredCount: profA.coveredCount,
      strengthenCount: profA.strengthenCount,
      missingCount: profA.missingCount,
      timeline: profA.timeline,
    },
    goalB: {
      item: profB.item,
      readinessSourceLabel: profB.readinessSourceLabel,
      requiredSkills: skillsB,
      coveredCount: profB.coveredCount,
      strengthenCount: profB.strengthenCount,
      missingCount: profB.missingCount,
      timeline: profB.timeline,
    },
    readinessDelta,
    higherReadiness,
    fasterTimeline,
    timelineBarPercentA,
    timelineBarPercentB,
    sharedSkills,
    uniqueSkillsA,
    uniqueSkillsB,
  };
}
