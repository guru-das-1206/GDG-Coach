import type { ExploredPath, RoadmapData } from '../types';

export interface SkillGapTopicItem {
  rank: number;
  topic: string;
  priority: 'Critical' | 'High' | 'Medium';
  status: 'Missing' | 'Strengthen' | 'Covered';
  reason: string;
  weekTarget: number;
  estimatedHours: string;
}

export interface SkillGapRoadmap {
  goalTitle: string;
  currentSkillsDetected: string[];
  missingCriticalSkills: string[];
  prioritizedTopics: SkillGapTopicItem[];
  summary: string;
  source: 'ai_enriched' | 'instant_gap_engine';
}

const STOP_WORDS = new Set([
  'and', 'the', 'for', 'with', 'from', 'into', 'basic', 'basics', 'beginner', 'intermediate',
  'advanced', 'level', 'skills', 'skill', 'student', 'year', 'final', 'school', 'college',
  'high', 'good', 'some', 'need', 'needs', 'seeking', 'learning', 'study', 'studying',
  'current', 'currently', 'experience', 'knowledge', 'rusty', 'comfortable', 'strong',
  'working', 'core', 'general', 'foundations', 'foundation', 'track', 'path', 'role',
]);

const DOMAIN_CORE_TOPICS: Array<{
  keywords: string[];
  topics: Array<{ topic: string; reason: string; hours: string }>;
}> = [
  {
    keywords: ['data', 'analyst', 'analytics', 'bi', 'sql', 'mis'],
    topics: [
      { topic: 'SQL Joins, GROUP BY & Window Functions', reason: 'Core technical screening filter for junior data roles.', hours: '10–14 hrs' },
      { topic: 'Applied Statistics (Median, Variance & Outliers)', reason: 'Prevents misreading averages and skewed business metrics.', hours: '6–8 hrs' },
      { topic: 'Excel Cleaning, XLOOKUP & Pivot Tables', reason: 'Daily operational reporting requirement across entry-level teams.', hours: '6–8 hrs' },
      { topic: 'Business KPI Storytelling & Dashboards', reason: 'Translates raw query outputs into clear stakeholder decisions.', hours: '5–7 hrs' },
      { topic: 'Python / Pandas Data Automation', reason: 'Speeds up repeatable cleaning workflows on larger datasets.', hours: '8–10 hrs' },
    ],
  },
  {
    keywords: ['engineering', 'jee', 'cet', 'science', 'physics', 'chemistry', 'maths', 'math', 'high school', 'class 11', 'class 12', 'iiser', 'olympiad'],
    topics: [
      { topic: 'Physics Mechanics & Free-Body Diagrams', reason: 'High-weightage foundation tested across boards and STEM entrances.', hours: '8–12 hrs' },
      { topic: 'Algebra, Quadratics & Trigonometry Identities', reason: 'Underpins nearly every higher-level math and physics problem.', hours: '8–12 hrs' },
      { topic: 'Chemistry Mole Concept & Reaction Stoichiometry', reason: 'High-scoring quantitative chapter where small errors cost marks.', hours: '6–8 hrs' },
      { topic: 'Timed Multi-Subject Exam Pacing & Error Log', reason: 'Prevents sign errors and builds speed under exam timers.', hours: '4–6 hrs' },
      { topic: 'Experimental Design & Scientific Reasoning', reason: 'Builds conceptual depth beyond rote memorization.', hours: '4–5 hrs' },
    ],
  },
  {
    keywords: ['software', 'developer', 'coding', 'computer', 'cs', 'web', 'frontend', 'backend', 'python', 'java', 'polytechnic'],
    topics: [
      { topic: 'Data Structures & Problem Solving (Arrays, Hash Maps, Recursion)', reason: 'Primary filter in coding rounds and technical interviews.', hours: '12–16 hrs' },
      { topic: 'Clean Code, Git & Debugging Discipline', reason: 'Expected from day one on real student and internship codebases.', hours: '5–7 hrs' },
      { topic: 'Databases, SQL & REST API Fundamentals', reason: 'Connects frontend interfaces to persistent backend storage.', hours: '8–10 hrs' },
      { topic: 'Responsive UI & Accessibility Verification', reason: 'Separates production-quality student projects from brittle demos.', hours: '6–8 hrs' },
      { topic: 'Deploying & Explaining a Live Portfolio Project', reason: 'Turns unverified resume claims into demonstrable proof.', hours: '6–8 hrs' },
    ],
  },
  {
    keywords: ['commerce', 'accountancy', 'economics', 'finance', 'ca', 'banking', 'ssc', 'cgl', 'government', 'exam', 'upsc', 'cuet'],
    topics: [
      { topic: 'Quantitative Aptitude & Speed Arithmetic', reason: 'Eliminates time bottlenecks in competitive exam tiers.', hours: '8–12 hrs' },
      { topic: 'Logical Reasoning & Data Interpretation', reason: 'High-accuracy scoring section with consistent daily drills.', hours: '6–8 hrs' },
      { topic: 'Core Subject Mastery (Accountancy / Economics / Domain Syllabus)', reason: 'Directly governs sectional cut-offs and board percentages.', hours: '10–14 hrs' },
      { topic: 'English Comprehension & Formal Writing', reason: 'Supports both objective verbal rounds and interview clarity.', hours: '5–7 hrs' },
      { topic: 'Full-Length Timed Mock Papers & Review', reason: 'Calibrates negative-marking strategy before official exams.', hours: '6–8 hrs' },
    ],
  },
];

const DEFAULT_CORE_TOPICS: Array<{ topic: string; reason: string; hours: string }> = [
  { topic: 'Core Domain Fundamentals & Concept Checks', reason: 'Builds reliable baseline accuracy before timed tests.', hours: '8–10 hrs' },
  { topic: 'Practical Hands-On Mini-Project', reason: 'Provides verifiable proof of skill beyond self-claims.', hours: '6–8 hrs' },
  { topic: 'Timed Problem Solving & Mock Reviews', reason: 'Surfaces real speed and accuracy gaps early.', hours: '5–7 hrs' },
  { topic: 'Structured Interview & Communication Framing', reason: 'Helps you articulate reasoning clearly under pressure.', hours: '4–6 hrs' },
];

/**
 * Parses a student's free-text skills description into clean skill phrases and normalized tokens.
 */
export function parseCurrentSkills(rawSkills: string): string[] {
  const cleaned = String(rawSkills || '').trim();
  if (!cleaned) return [];
  const parts = cleaned
    // Split on commas, semicolons, newlines, pipes, or full-sentence breaks (avoid breaking B.Com / Node.js)
    .split(/(?:[,;\n|]+|(?<!\b[A-Za-z])\.\s+)/)
    .map((p) => p.replace(/\([^)]*\)/g, '').replace(/^[-*•\s]+/, '').replace(/\.$/, '').trim())
    .filter((p) => p.length >= 2 && p.length <= 64)
    .filter((p) => !/^(worried about|struggling with|nervous about|weak in|scared of|confused about)\b/i.test(p));

  const unique: string[] = [];
  const seen = new Set<string>();
  for (const part of parts) {
    const key = part.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      unique.push(part);
    }
  }
  return unique.slice(0, 10);
}

function extractTokens(text: string): string[] {
  return String(text || '')
    .toLowerCase()
    .replace(/[^a-z0-9+#\s]/g, ' ')
    .split(/\s+/)
    .filter((t) => t.length >= 2 && !STOP_WORDS.has(t));
}

function classifySkillCoverage(
  topic: string,
  currentSkillsRaw: string
): 'Missing' | 'Strengthen' | 'Covered' {
  const skillsLower = String(currentSkillsRaw || '').toLowerCase();
  if (!skillsLower.trim()) return 'Missing';

  const topicTokens = extractTokens(topic);
  if (topicTokens.length === 0) return 'Missing';

  const matchedTokens = topicTokens.filter((tok) => {
    const regex = new RegExp(`(^|[^a-z0-9])${tok.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}([^a-z0-9]|$)`, 'i');
    return regex.test(skillsLower);
  });

  if (matchedTokens.length === 0) return 'Missing';

  // Check whether the student described themselves as beginner/rusty/weak near a matched skill
  const weakQualifier = /\b(beginner|basic|rusty|struggl|weak|learning|intro|starting|little|zero|no )\b/i;
  for (const tok of matchedTokens) {
    const idx = skillsLower.indexOf(tok);
    const windowStr = skillsLower.slice(Math.max(0, idx - 25), Math.min(skillsLower.length, idx + tok.length + 30));
    if (weakQualifier.test(windowStr)) {
      return 'Strengthen';
    }
  }

  const coverageRatio = matchedTokens.length / Math.min(topicTokens.length, 3);
  return coverageRatio >= 0.65 ? 'Covered' : 'Strengthen';
}

/**
 * Generates a prioritized Skill-Gap Roadmap comparing the student's current skills
 * against the target goal's required skills and gaps (works both instantaneously at 0 AI quota
 * and enriched with AI roadmap gaps when available).
 */
export function buildSkillGapRoadmap(
  goalTitle: string,
  currentSkills: string,
  pathHint?: ExploredPath | null,
  aiRoadmap?: RoadmapData | null
): SkillGapRoadmap {
  const goal = String(goalTitle || 'Selected Goal').trim();
  const currentSkillsDetected = parseCurrentSkills(currentSkills);
  const haystack = `${goal} ${pathHint?.category || ''} ${pathHint?.why_fit || ''}`.toLowerCase();

  // Gather candidate topics in order of signal strength:
  // 1. Explicit AI roadmap gaps (if available)
  // 2. Explicit ExploredPath gaps (if selected from Path Explorer)
  // 3. AI roadmap topics (if available)
  // 4. Domain-matched core syllabus topics
  const candidates: Array<{
    topic: string;
    reason: string;
    hours: string;
    fromGap: boolean;
    explicitHigh: boolean;
  }> = [];
  const seen = new Set<string>();

  const pushCandidate = (
    topic: string,
    reason: string,
    hours: string,
    fromGap: boolean,
    explicitHigh: boolean
  ) => {
    const clean = String(topic || '').trim();
    if (!clean) return;
    const norm = clean.toLowerCase();
    // Deduplicate near-identical labels
    if (seen.has(norm)) return;
    for (const existing of seen) {
      if (existing.includes(norm) || norm.includes(existing)) return;
    }
    seen.add(norm);
    candidates.push({ topic: clean, reason, hours, fromGap, explicitHigh });
  };

  if (aiRoadmap?.gaps?.length) {
    for (const g of aiRoadmap.gaps) {
      pushCandidate(
        g.skill,
        g.why || `Priority gap identified for ${goal}.`,
        g.priority === 'High' ? '8–12 hrs' : '5–8 hrs',
        true,
        g.priority === 'High'
      );
    }
  }

  if (pathHint?.gaps?.length) {
    for (const g of pathHint.gaps) {
      pushCandidate(
        g,
        `Key missing skill flagged for "${goal}".`,
        '8–10 hrs',
        true,
        true
      );
    }
  }

  if (aiRoadmap?.topics?.length) {
    for (const t of aiRoadmap.topics) {
      pushCandidate(t, `Core study topic in your ${goal} roadmap.`, '6–8 hrs', false, false);
    }
  }

  const matchedDomain = DOMAIN_CORE_TOPICS.find((d) =>
    d.keywords.some((kw) => haystack.includes(kw))
  );
  const domainTopics = matchedDomain ? matchedDomain.topics : DEFAULT_CORE_TOPICS;
  for (const item of domainTopics) {
    pushCandidate(item.topic, item.reason, item.hours, false, false);
  }

  const scored = candidates.slice(0, 7).map((c) => {
    const status = classifySkillCoverage(c.topic, currentSkills);
    let priority: 'Critical' | 'High' | 'Medium';
    if (status === 'Missing' && (c.fromGap || c.explicitHigh)) {
      priority = 'Critical';
    } else if (status === 'Missing') {
      priority = 'High';
    } else if (status === 'Strengthen') {
      priority = c.fromGap ? 'High' : 'Medium';
    } else {
      priority = 'Medium';
    }

    const sortScore =
      (status === 'Missing' ? 30 : status === 'Strengthen' ? 20 : 10) +
      (priority === 'Critical' ? 15 : priority === 'High' ? 8 : 0) +
      (c.fromGap ? 5 : 0);

    return { ...c, status, priority, sortScore };
  });

  scored.sort((a, b) => b.sortScore - a.sortScore);

  const prioritizedTopics: SkillGapTopicItem[] = scored.slice(0, 6).map((item, idx) => ({
    rank: idx + 1,
    topic: item.topic,
    priority: item.priority,
    status: item.status,
    reason:
      item.status === 'Covered'
        ? `Matches your existing skills — verify quickly with a diagnostic quiz (${item.reason})`
        : item.reason,
    weekTarget: Math.min(4, Math.floor(idx / 2) + 1),
    estimatedHours: item.hours,
  }));

  const missingCriticalSkills = prioritizedTopics
    .filter((t) => t.status === 'Missing' && (t.priority === 'Critical' || t.priority === 'High'))
    .map((t) => t.topic);

  const summary =
    missingCriticalSkills.length > 0
      ? `Prioritized ${prioritizedTopics.length} study topics for ${goal} based on your current skills. Start immediately with ${missingCriticalSkills.slice(0, 2).join(' and ')}.`
      : `Prioritized ${prioritizedTopics.length} study topics for ${goal}. Verify your existing skills with a Skills Check and sharpen speed on weak areas.`;

  return {
    goalTitle: goal,
    currentSkillsDetected,
    missingCriticalSkills,
    prioritizedTopics,
    summary,
    source: aiRoadmap ? 'ai_enriched' : 'instant_gap_engine',
  };
}

/**
 * Builds a complete zero-AI-quota RoadmapData fallback from a SkillGapRoadmap so
 * selecting a goal ALWAYS populates Study Plan, Topics, and Gaps even if Gemini is rate-limited.
 */
export function buildFallbackRoadmapData(
  goalTitle: string,
  currentSkills: string,
  pathHint?: ExploredPath | null
): RoadmapData {
  const sg = buildSkillGapRoadmap(goalTitle, currentSkills, pathHint, null);
  const topics = sg.prioritizedTopics.map((t) => t.topic).slice(0, 5);
  const gaps = sg.prioritizedTopics
    .filter((t) => t.status !== 'Covered')
    .slice(0, 4)
    .map((t) => ({
      skill: t.topic,
      why: t.reason,
      priority: (t.priority === 'Critical' || t.priority === 'High' ? 'High' : 'Medium') as 'High' | 'Medium',
    }));

  const weekBuckets: Array<{ week: number; focus: string; tasks: string[] }> = [1, 2, 3, 4].map((w) => {
    const items = sg.prioritizedTopics.filter((t) => t.weekTarget === w);
    const focus = items.length > 0 ? items.map((i) => i.topic).join(' & ') : `Timed Mock Paper & Review for ${goalTitle}`;
    const tasks =
      items.length > 0
        ? [
            ...items.map((i) => `Study ${i.topic} (${i.estimatedHours}) and log 5 practice problems.`),
            w === 1 && pathHint?.first_step
              ? pathHint.first_step
              : `Run a 5-question Rapid Quiz or Skills Check on Week ${w} topics.`,
          ]
        : [
            `Sit one full Timed Mock Paper for ${goalTitle} and record every missed topic.`,
            'Review weak topics in Doubt Solver and finish one hands-on Skill Builder mini-project.',
          ];
    return { week: w, focus, tasks };
  });

  return {
    summary: sg.summary,
    exam_duration_minutes: 60,
    topics: topics.length > 0 ? topics : ['Core Fundamentals', 'Applied Practice', 'Timed Review'],
    gaps,
    roadmap: weekBuckets,
    careers: [
      {
        title: goalTitle,
        why_fit: pathHint?.why_fit || `Directly aligned with your selected goal: ${goalTitle}.`,
        skills_needed: topics.slice(0, 3),
        next_steps: [pathHint?.first_step || 'Verify your baseline in Skills Check today.'],
      },
    ],
  };
}
