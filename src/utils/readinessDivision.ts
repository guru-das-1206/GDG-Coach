import type { AppMode, ExploredPath, PathCategory, StudentData } from '../types';
import { computeEvidenceReadiness, getWeakTopics, recentAverage } from './readiness';

export type ReadinessDivision = 'beginner' | 'intermediate' | 'exam_ready';

export interface DivisionMeta {
  id: ReadinessDivision;
  label: string;
  shortLabel: string;
  tagline: string;
  coachToneInstruction: string;
  dailyStrategy: string;
}

export const READINESS_DIVISIONS: DivisionMeta[] = [
  {
    id: 'beginner',
    label: 'Beginner',
    shortLabel: 'Beginner',
    tagline: 'Building core foundations from scratch',
    coachToneInstruction:
      'Treat the student as a Beginner. Be warm, patient, and honest — do NOT overwhelm them with advanced exam shortcuts yet. Focus on core fundamentals, clear step-by-step explanations, small achievable wins (15–30 min chunks), and building steady daily consistency. Gently warn against chasing ultra-hard goals without base concepts.',
    dailyStrategy: 'Master 1 core concept + 5 easy practice questions daily before adding timed speed drills.',
  },
  {
    id: 'intermediate',
    label: 'Intermediate',
    shortLabel: 'Intermediate',
    tagline: 'Closing specific gaps & building accuracy',
    coachToneInstruction:
      'Treat the student as Intermediate. Be supportive, direct, and firm like a real senior mentor. Acknowledge what they already know, call out weak topics bluntly without sugar-coating, prescribe targeted timed practice to push accuracy above 75%, and advise honestly if a backup or easier parallel path reduces risk.',
    dailyStrategy: 'Spend 70% of study time on weak topics and error logs, and 30% on mixed timed quizzes.',
  },
  {
    id: 'exam_ready',
    label: 'Exam Last-Moment / Ready',
    shortLabel: 'Exam Ready',
    tagline: 'Final revision, speed & exam temperament',
    coachToneInstruction:
      'Treat the student as Exam Last-Moment / Ready. Be crisp, high-signal, strong, and honest — zero fluff. Focus strictly on high-yield revision, timed mock stamina, avoiding silly mistakes, rapid formula/key-point recall, and protecting calm under pressure. Firmly tell them to STOP starting brand-new bulky chapters right before the exam.',
    dailyStrategy: 'Run timed mocks & 10-minute formula/error-log recall; lock in ready-to-go topics and stop chasing low-yield new chapters.',
  },
];

export function getDivisionMeta(id: ReadinessDivision): DivisionMeta {
  return READINESS_DIVISIONS.find((d) => d.id === id) || READINESS_DIVISIONS[0];
}

export interface DiagnosticTopicItem {
  topic: string;
  evidence: string;
  score?: number;
}

export interface DiagnosticWeaknessItem extends DiagnosticTopicItem {
  severity: 'critical' | 'moderate';
  solution: string;
  actionLabel: string;
  targetMode: AppMode;
}

export interface EasierPathRecommendation {
  path: ExploredPath;
  fitScore: number;
  currentTargetPath: ExploredPath | null;
  currentTargetFit: number | null;
  isCurrentTargetHarder: boolean;
  scoreDelta: number;
  reason: string;
}

export interface FullHonestAnalysis {
  division: {
    id: ReadinessDivision;
    meta: DivisionMeta;
    source: 'auto' | 'manual';
    autoDetectedId: ReadinessDivision;
    reason: string;
    confidenceScore: number;
  };
  overallReadiness: number | null;
  strengths: DiagnosticTopicItem[];
  weaknesses: DiagnosticWeaknessItem[];
  readyToGo: DiagnosticTopicItem[];
  easierPath: EasierPathRecommendation | null;
  honestMentorNote: string;
  signalsUsed: string[];
}

function collectUserTextSignals(student: StudentData): string {
  const userMsgs = (student.messages || [])
    .filter((m) => m.role === 'user')
    .slice(-20)
    .map((m) => m.content)
    .join(' ');
  return [
    userMsgs,
    student.situation || '',
    student.skills || '',
    student.explorer_profile?.skills || '',
    student.explorer_profile?.interests || '',
    student.explorer_profile?.constraints || '',
    student.explorer_profile?.timeAvailable || '',
  ]
    .join(' ')
    .toLowerCase();
}

/**
 * Scores how realistically aligned / accessible a given career or exam path is
 * for this student right now based on their profile text, skills, budget, time,
 * verified readiness scores, and recorded weak/strong topics.
 */
export function scorePathFitForStudent(path: ExploredPath, student: StudentData): number {
  const base = Number.isFinite(path.readiness) ? Math.max(15, Math.min(92, Math.round(path.readiness))) : 50;
  let score = base;

  const studentText = [
    student.role || '',
    student.skills || '',
    student.situation || '',
    student.explorer_profile?.qualification || '',
    student.explorer_profile?.interests || '',
    student.explorer_profile?.skills || '',
    student.explorer_profile?.constraints || '',
    ...(student.messages || []).filter((m) => m.role === 'user').slice(-10).map((m) => m.content),
    ...(student.syllabi || []).map((s) => s.subject),
  ]
    .join(' ')
    .toLowerCase();

  const pathKeywords = `${path.title} ${path.why_fit} ${path.eligibility}`
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 4 && !['track', 'with', 'from', 'that', 'this', 'your', 'path', 'exam', 'jobs', 'verify', 'portal', 'official', 'typical', 'strong', 'skills', 'build'].includes(w));

  const uniqueKeywords = Array.from(new Set(pathKeywords));
  let overlap = 0;
  for (const kw of uniqueKeywords) {
    if (studentText.includes(kw)) overlap += 1;
  }
  score += Math.min(18, overlap * 3);

  // Penalize high-cost paths if budget is None/Low
  const budget = (student.explorer_profile?.budget || '').toLowerCase();
  const cost = (path.cost || '').toLowerCase();
  if ((budget.includes('none') || budget.includes('low')) && (cost.includes('high') || cost.includes('expensive'))) {
    score -= 14;
  }
  if ((budget.includes('none') || budget.includes('low')) && (cost.includes('free') || cost.includes('very low'))) {
    score += 7;
  }

  // Reward faster/practical paths if student needs income urgently or has tight time
  const timeAvail = (student.explorer_profile?.timeAvailable || '').toLowerCase();
  const timeline = (path.timeline || '').toLowerCase();
  if (timeAvail.includes('income') || timeAvail.includes('1-2') || timeAvail.includes('part-time')) {
    if (timeline.includes('1 to 2') || timeline.includes('1 to 3') || timeline.includes('2 to 4') || timeline.includes('3 to 5')) {
      score += 8;
    } else if (timeline.includes('2 to 4 years') || timeline.includes('18 to 30')) {
      score -= 10;
    }
  }

  // Penalize paths whose listed skill gaps collide with recorded weak topics
  const weakLower = getWeakTopics(student).map((w) => w.toLowerCase());
  const gapHits = (path.gaps || []).filter((g) => {
    const gl = g.toLowerCase();
    return weakLower.some((w) => gl.includes(w.slice(0, 5)) || w.includes(gl.slice(0, 5)));
  }).length;
  score -= gapHits * 5;

  // Lift or temper slightly using verified readiness evidence if present
  const evidence = computeEvidenceReadiness(student);
  if (evidence.overall !== null) {
    score += Math.round((evidence.overall - 55) * 0.18);
  }

  // Slight realism penalty for ultra-competitive national entrance/civil-service categories
  if (/upsc|jee|neet|cat\b|ca\b|actuarial/i.test(path.title) && (evidence.overall === null || evidence.overall < 68)) {
    score -= 6;
  }

  return Math.max(12, Math.min(96, Math.round(score)));
}

/**
 * Automatically classifies a student into Beginner, Intermediate, or Exam Last-Moment / Ready
 * using ALL available signals: verified scores, roadmap progress, syllabus, and chat messages.
 */
export function classifyReadinessDivision(student: StudentData): {
  activeId: ReadinessDivision;
  autoDetectedId: ReadinessDivision;
  source: 'auto' | 'manual';
  reason: string;
  confidenceScore: number;
} {
  const evidence = computeEvidenceReadiness(student);
  const textSignals = collectUserTextSignals(student);
  const totalAttempts =
    student.quiz_scores.length +
    student.mock_scores.length +
    student.interview_scores.length +
    (student.skill_checks?.length || 0);

  const avgQuiz = student.quiz_scores.length > 0 ? recentAverage(student.quiz_scores) : null;
  const avgMock = student.mock_scores.length > 0 ? recentAverage(student.mock_scores) : null;
  const avgInt = student.interview_scores.length > 0 ? recentAverage(student.interview_scores) * 10 : null;

  const doneCount = Object.values(student.done || {}).filter(Boolean).length;
  const totalTasks =
    student.roadmap_data?.roadmap?.reduce((sum, w) => sum + (w.tasks?.length || 0), 0) || 0;
  const planPct = totalTasks > 0 ? Math.round((doneCount / totalTasks) * 100) : 0;

  const lastMomentCue =
    /\b(tomorrow|next week|last minute|last moment|final revision|exam is in \d+ day|days left|almost ready|exam ready|mock stamina|cram|revise fast)\b/.test(
      textSignals
    );
  const beginnerCue =
    /\b(beginner|just starting|new to|never studied|don't know where to start|dont know where to start|from scratch|confused|first time|haven't started|havent started|still learning)\b/.test(
      textSignals
    );

  // Weighted readiness signal
  const numericScores = [avgQuiz, avgMock, avgInt, evidence.overall].filter(
    (v): v is number => typeof v === 'number' && Number.isFinite(v)
  );
  const composite =
    numericScores.length > 0 ? Math.round(numericScores.reduce((a, b) => a + b, 0) / numericScores.length) : null;

  let autoDetectedId: ReadinessDivision = 'beginner';
  let reason = '';
  let confidenceScore = totalAttempts >= 4 ? 85 : totalAttempts >= 2 ? 68 : totalAttempts === 1 ? 52 : 38;

  if (
    (lastMomentCue && (totalAttempts >= 1 || student.syllabi.length > 0)) ||
    (composite !== null && composite >= 76 && totalAttempts >= 3 && (avgMock === null || avgMock >= 72)) ||
    (planPct >= 75 && composite !== null && composite >= 70)
  ) {
    autoDetectedId = 'exam_ready';
    if (lastMomentCue && (composite === null || composite < 75)) {
      reason =
        'Your messages mention an upcoming/last-moment exam, so Madam Shama put you in Exam Last-Moment mode: focus strictly on high-yield revision and error logs — stop starting bulky new chapters.';
    } else {
      reason = `Your verified average is around ${composite ?? 75}% across ${totalAttempts} practice signal(s)${
        planPct >= 50 ? ` with ${planPct}% of your plan completed` : ''
      }. You are in Exam Ready / final polish territory.`;
    }
  } else if (
    (composite !== null && composite >= 48 && totalAttempts >= 1) ||
    (!beginnerCue && (student.syllabi.length >= 2 || totalAttempts >= 2 || planPct >= 25))
  ) {
    autoDetectedId = 'intermediate';
    reason =
      composite !== null
        ? `Your combined practice average is ${composite}% across ${totalAttempts} signal(s). You have real fundamentals — now it is about fixing specific weak spots and raising timed accuracy.`
        : 'You have started building structure (syllabus, goals, or conversations), so Intermediate pacing fits best: tighten weak areas and verify with a quick Skills Check.';
  } else {
    autoDetectedId = 'beginner';
    reason = beginnerCue
      ? 'Based on what you shared, you are starting fresh on core concepts. Starting in Beginner division protects your confidence and builds real foundations step by step.'
      : totalAttempts === 0
        ? 'No verified quiz, mock, or Skills Check results yet. You start in Beginner division until your scores prove otherwise — take one quick diagnostic to move up.'
        : `Your current verified average (${composite ?? 0}%) shows foundational gaps to strengthen before heavy timed exams.`;
  }

  const manual = student.readiness_division;
  if (manual === 'beginner' || manual === 'intermediate' || manual === 'exam_ready') {
    return {
      activeId: manual,
      autoDetectedId,
      source: 'manual',
      reason:
        manual === autoDetectedId
          ? reason
          : `You selected ${getDivisionMeta(manual).label}. Based on your current data and chat, Madam Shama would place you in ${getDivisionMeta(autoDetectedId).label} — stay honest about your pace.`,
      confidenceScore,
    };
  }

  return {
    activeId: autoDetectedId,
    autoDetectedId,
    source: 'auto',
    reason,
    confidenceScore,
  };
}

function suggestSolutionForWeakness(topic: string, division: ReadinessDivision): {
  solution: string;
  actionLabel: string;
  targetMode: AppMode;
} {
  const lower = topic.toLowerCase();
  if (/sql|coding|python|java|project|excel|dashboard|portfolio|algorithm|data structure/.test(lower)) {
    return {
      solution:
        division === 'exam_ready'
          ? `Do 1 rapid 20-min drill on "${topic}" pitfalls and trace 2 past examples — skip long tutorials.`
          : `Build or trace 1 tiny hands-on example on "${topic}" in Skill Builder, then test yourself in a 5-question quiz.`,
      actionLabel: 'Open Skill Builder',
      targetMode: 'skills',
    };
  }
  if (/interview|communication|viva|hr|speaking|clarity/.test(lower)) {
    return {
      solution: `Run a timed 90-second Voice Interview round focusing on clear structure (situation, action, result) for "${topic}".`,
      actionLabel: 'Practise Interview',
      targetMode: 'interview',
    };
  }
  if (/time|speed|timer|stamina|mock|consistency/.test(lower)) {
    return {
      solution: `Sit 1 shorter Timed Mock Paper to train pacing under the clock, then log every rushed mistake.`,
      actionLabel: 'Timed Mock Paper',
      targetMode: 'mock',
    };
  }
  if (division === 'beginner') {
    return {
      solution: `Learn "${topic}" from first principles in Doubt Solver (Step-by-step mode) using 2 solved examples before taking any timed quiz.`,
      actionLabel: 'Open Doubt Solver',
      targetMode: 'doubt',
    };
  }
  if (division === 'exam_ready') {
    return {
      solution: `Revise only high-weightage formulas/patterns for "${topic}" and attempt 5 timed recall questions to eliminate silly errors.`,
      actionLabel: 'Take Rapid Quiz',
      targetMode: 'quiz',
    };
  }
  return {
    solution: `Take a targeted 5-question Rapid Quiz on "${topic}", list every wrong step, and fix that exact concept immediately.`,
    actionLabel: 'Take Rapid Quiz',
    targetMode: 'quiz',
  };
}

function getCategoryEaseNote(category: PathCategory, isEasier: boolean): string {
  if (!isEasier) return 'Your current target aligns reasonably well with your background — stay disciplined on the gaps.';
  if (category === 'skill certificates and apprenticeships') {
    return 'Lower exam barrier and faster hands-on proof compared with long competitive entrance tracks.';
  }
  if (category === 'transferable skill roles') {
    return 'Uses strengths you already have so you do not have to restart from zero.';
  }
  if (category === 'freelancing and entrepreneurship') {
    return 'No formal entrance cutoff — fastest way to test skills and build portfolio proof immediately.';
  }
  return 'Closer match to your current verified strengths, budget, and timeline with lower entry friction.';
}

/**
 * Full, honest, supportive analysis combining ALL student data, conversation messages,
 * scores, strengths, weaknesses, ready-to-go topics, and easier-path comparison across
 * every available pathway.
 */
export function buildFullHonestAnalysis(
  student: StudentData,
  candidatePaths: ExploredPath[] = []
): FullHonestAnalysis {
  const divisionResult = classifyReadinessDivision(student);
  const meta = getDivisionMeta(divisionResult.activeId);
  const evidence = computeEvidenceReadiness(student);

  const strengths: DiagnosticTopicItem[] = [];
  const weaknesses: DiagnosticWeaknessItem[] = [];
  const readyToGo: DiagnosticTopicItem[] = [];

  const seenStrength = new Set<string>();
  const seenWeak = new Set<string>();
  const seenReady = new Set<string>();

  const pushUnique = <T extends DiagnosticTopicItem>(arr: T[], seen: Set<string>, item: T) => {
    const key = item.topic.trim().toLowerCase();
    if (!key || seen.has(key)) return;
    seen.add(key);
    arr.push(item);
  };

  // 1. Inspect recorded topic accuracy stats
  for (const [topic, stats] of Object.entries(student.topic_stats || {})) {
    const [correct, total] = Array.isArray(stats) ? stats : [0, 0];
    if (total <= 0) continue;
    const pct = Math.round((correct / total) * 100);
    if (pct >= 75) {
      pushUnique(readyToGo, seenReady, {
        topic,
        score: pct,
        evidence: `${correct}/${total} correct (${pct}%) in practice`,
      });
      pushUnique(strengths, seenStrength, {
        topic,
        score: pct,
        evidence: `Verified ${pct}% accuracy`,
      });
    } else if (pct >= 60) {
      pushUnique(strengths, seenStrength, {
        topic,
        score: pct,
        evidence: `Developing strength (${pct}% accuracy, ${correct}/${total})`,
      });
    } else {
      const fix = suggestSolutionForWeakness(topic, divisionResult.activeId);
      pushUnique(weaknesses, seenWeak, {
        topic,
        score: pct,
        severity: pct < 45 ? 'critical' : 'moderate',
        evidence: `Only ${correct}/${total} correct (${pct}%) in practice`,
        ...fix,
      });
    }
  }

  // 2. Inspect latest Skills Check breakdown
  const latestCheck = student.skill_checks?.[student.skill_checks.length - 1];
  if (latestCheck?.areas) {
    for (const [area, rawPct] of Object.entries(latestCheck.areas)) {
      const pct = Math.round(rawPct);
      if (pct >= 75) {
        pushUnique(readyToGo, seenReady, {
          topic: area,
          score: pct,
          evidence: `${pct}% in Skills Check (${latestCheck.date})`,
        });
        pushUnique(strengths, seenStrength, {
          topic: area,
          score: pct,
          evidence: `Skills Check verified ${pct}%`,
        });
      } else if (pct >= 60) {
        pushUnique(strengths, seenStrength, {
          topic: area,
          score: pct,
          evidence: `${pct}% in Skills Check`,
        });
      } else {
        const fix = suggestSolutionForWeakness(area, divisionResult.activeId);
        pushUnique(weaknesses, seenWeak, {
          topic: area,
          score: pct,
          severity: pct < 50 ? 'critical' : 'moderate',
          evidence: `${pct}% in Skills Check (${latestCheck.date})`,
          ...fix,
        });
      }
    }
  }

  // 3. Inspect Skill Assessment gaps & met requirements
  if (student.assessment?.requirements) {
    for (const req of student.assessment.requirements) {
      if (req.status === 'meets') {
        pushUnique(strengths, seenStrength, {
          topic: req.area,
          evidence: req.claimed || 'Listed as a current strength (verify via quiz)',
        });
      } else if (req.status === 'gap' || req.status === 'partial') {
        const fix = suggestSolutionForWeakness(req.area, divisionResult.activeId);
        pushUnique(weaknesses, seenWeak, {
          topic: req.area,
          severity: req.status === 'gap' ? 'critical' : 'moderate',
          evidence: req.note || `Marked as ${req.status} against your goal`,
          ...fix,
        });
      }
    }
  }

  // 4. Inspect Roadmap declared gaps
  for (const gap of student.roadmap_data?.gaps || []) {
    const fix = suggestSolutionForWeakness(gap.skill, divisionResult.activeId);
    pushUnique(weaknesses, seenWeak, {
      topic: gap.skill,
      severity: gap.priority === 'High' ? 'critical' : 'moderate',
      evidence: gap.why || 'Flagged in your study roadmap',
      ...fix,
    });
  }

  // 5. Inspect student conversation messages for stated struggles ("struggling with X", "weak in Y")
  const userMessages = (student.messages || []).filter((m) => m.role === 'user');
  for (const msg of userMessages.slice(-15)) {
    const match = msg.content.match(
      /(?:struggling with|weak in|stuck on|hard time with|confused about|difficult(?:y)? in)\s+([a-zA-Z0-9\s,&+-]{3,42})/i
    );
    if (match?.[1]) {
      const topic = match[1].replace(/[.?!/]+$/, '').trim();
      if (topic.length >= 3 && !seenWeak.has(topic.toLowerCase())) {
        const fix = suggestSolutionForWeakness(topic, divisionResult.activeId);
        pushUnique(weaknesses, seenWeak, {
          topic,
          severity: 'moderate',
          evidence: 'Mentioned directly in your chat with Madam Shama',
          ...fix,
        });
      }
    }
  }

  // Sort weaknesses: critical first, lowest score first
  weaknesses.sort((a, b) => {
    if (a.severity !== b.severity) return a.severity === 'critical' ? -1 : 1;
    return (a.score ?? 50) - (b.score ?? 50);
  });

  // 6. Easier / Best-Fit Path Analysis across ALL mapped + open catalog paths
  const mergedPathsMap = new Map<string, ExploredPath>();
  for (const p of [...(student.explorer?.paths || []), ...candidatePaths]) {
    const key = p.title.trim().toLowerCase();
    if (!mergedPathsMap.has(key)) mergedPathsMap.set(key, p);
  }
  const allUniquePaths = Array.from(mergedPathsMap.values());

  let easierPath: EasierPathRecommendation | null = null;
  if (allUniquePaths.length > 0) {
    const scored = allUniquePaths
      .map((path) => ({ path, fitScore: scorePathFitForStudent(path, student) }))
      .sort((a, b) => b.fitScore - a.fitScore);

    const activeGoalNorm = (student.role || '').trim().toLowerCase();
    const matchedCurrent =
      activeGoalNorm.length > 0
        ? scored.find(
            (x) =>
              x.path.title.trim().toLowerCase() === activeGoalNorm ||
              x.path.title.toLowerCase().includes(activeGoalNorm.slice(0, 14)) ||
              activeGoalNorm.includes(x.path.title.toLowerCase().slice(0, 14))
          ) || null
        : null;

    const topAlternative = scored[0];
    const currentFit = matchedCurrent ? matchedCurrent.fitScore : null;
    const isCurrentTargetHarder =
      matchedCurrent !== null &&
      topAlternative.path.id !== matchedCurrent.path.id &&
      topAlternative.fitScore - matchedCurrent.fitScore >= 6;
    const delta = currentFit !== null ? topAlternative.fitScore - currentFit : 0;

    easierPath = {
      path: topAlternative.path,
      fitScore: topAlternative.fitScore,
      currentTargetPath: matchedCurrent?.path || null,
      currentTargetFit: currentFit,
      isCurrentTargetHarder,
      scoreDelta: delta,
      reason: isCurrentTargetHarder
        ? `Based on your current skills, budget, timeline, and weak topics, "${topAlternative.path.title}" looks realistically more achievable right now (+${delta} fit points vs. "${matchedCurrent?.path.title}"). ${getCategoryEaseNote(topAlternative.path.category, true)} You can still chase your main target — just pair it with this safer backup.`
        : matchedCurrent
          ? `Your current target "${matchedCurrent.path.title}" fits well right now (${matchedCurrent.fitScore}% fit). ${getCategoryEaseNote(matchedCurrent.path.category, false)}`
          : `Among all ${allUniquePaths.length} open paths analyzed, "${topAlternative.path.title}" has the lowest friction and strongest current match (${topAlternative.fitScore}% fit).`,
    };
  }

  // 7. Strong, supportive, honest mentor note tailored to the student's division
  let honestMentorNote = '';
  const topWeak = weaknesses[0]?.topic;
  const topReady = readyToGo[0]?.topic;

  if (divisionResult.activeId === 'beginner') {
    honestMentorNote = `I am going to be straight with you because I want you to win: right now you are at the **Beginner** stage. Stop comparing yourself with toppers or rushing full 3-hour exams before your basics click.${
      topWeak ? ` Your #1 priority is **${topWeak}** — fix it slowly with worked examples first.` : ' Take one quick Skills Check so we know exactly where your baseline sits.'
    } Small, honest daily effort beats panic every time.`;
  } else if (divisionResult.activeId === 'intermediate') {
    honestMentorNote = `You have moved past square one — good. Now comes the part where most students stall: avoiding their weakest chapters. Stay disciplined.${
      topReady ? ` Protect **${topReady}** with brief revision,` : ''
    }${topWeak ? ` and hit **${topWeak}** directly until your timed accuracy crosses 75%.` : ' Keep testing under a real timer so gaps cannot hide.'}${
      easierPath?.isCurrentTargetHarder
        ? ` Also, read the easier-path warning below honestly — keeping a realistic parallel track is smart, not quitting.`
        : ''
    }`;
  } else {
    honestMentorNote = `You are in **Exam Last-Moment / Ready** mode — protect your score, not your ego. Do NOT start huge unfamiliar chapters right now.${
      topReady ? ` Keep **${topReady}** sharp with rapid recall,` : ''
    }${topWeak ? ` patch only the highest-yield mistakes in **${topWeak}**,` : ''} run timed mock drills, sleep properly, and trust the work you have already verified.`;
  }

  const signalsUsed: string[] = [];
  if (userMessages.length > 0) signalsUsed.push(`${userMessages.length} chat message${userMessages.length === 1 ? '' : 's'}`);
  if (student.quiz_scores.length > 0) signalsUsed.push(`${student.quiz_scores.length} quiz${student.quiz_scores.length === 1 ? '' : 'zes'}`);
  if (student.mock_scores.length > 0) signalsUsed.push(`${student.mock_scores.length} mock paper${student.mock_scores.length === 1 ? '' : 's'}`);
  if (student.interview_scores.length > 0) signalsUsed.push(`${student.interview_scores.length} interview${student.interview_scores.length === 1 ? '' : 's'}`);
  if ((student.skill_checks?.length || 0) > 0) signalsUsed.push(`${student.skill_checks.length} Skills Check${student.skill_checks.length === 1 ? '' : 's'}`);
  if (student.syllabi.length > 0) signalsUsed.push(`${student.syllabi.length} syllabus subject${student.syllabi.length === 1 ? '' : 's'}`);
  if (student.explorer_profile?.qualification || student.skills) signalsUsed.push('profile & skills');

  return {
    division: {
      id: divisionResult.activeId,
      meta,
      source: divisionResult.source,
      autoDetectedId: divisionResult.autoDetectedId,
      reason: divisionResult.reason,
      confidenceScore: divisionResult.confidenceScore,
    },
    overallReadiness: evidence.overall,
    strengths: strengths.slice(0, 6),
    weaknesses: weaknesses.slice(0, 6),
    readyToGo: readyToGo.slice(0, 6),
    easierPath,
    honestMentorNote,
    signalsUsed,
  };
}
