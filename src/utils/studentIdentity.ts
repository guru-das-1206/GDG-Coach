import type { ChatMessage } from '../types';

const SAMPLE_NAME_PATTERNS = [
  /^$/,
  /^student$/i,
  /^high school student$/i,
  /^college student$/i,
  /^guest$/i,
  /^learner$/i,
  /^google user$/i,
  /^rohan$/i,
  /^rohan verma(?:\s*\(class\s*\d+\))?$/i,
  /^ananya$/i,
  /^ananya sharma$/i,
];

/**
 * Returns true if the stored display name is empty, generic, or a leftover sample/demo persona name.
 */
export function isSampleStudentName(name: string | null | undefined): boolean {
  const cleaned = String(name || '').trim();
  return SAMPLE_NAME_PATTERNS.some((re) => re.test(cleaned));
}

/**
 * Derives a human-readable fallback name from a Google email address when displayName is missing.
 */
export function deriveNameFromEmail(email: string | null | undefined): string {
  const raw = String(email || '').trim();
  if (!raw.includes('@')) return '';
  const local = raw.split('@')[0] || '';
  const tokens = local
    .replace(/[._-]+/g, ' ')
    .replace(/\d+$/g, '')
    .trim()
    .split(/\s+/)
    .filter((t) => t.length >= 2);
  if (tokens.length === 0) return '';
  return tokens
    .slice(0, 3)
    .map((t) => t.charAt(0).toUpperCase() + t.slice(1).toLowerCase())
    .join(' ');
}

/**
 * Resolves the authoritative display name for a signed-in Google user.
 * Always replaces empty, generic, or leftover demo/sample names ("Rohan Verma", "Ananya Sharma")
 * with the actual Google account name, while preserving any custom non-sample name the student edited.
 */
export function resolveSignedInDisplayName(
  profileName: string | null | undefined,
  googleDisplayName: string | null | undefined,
  googleEmail?: string | null | undefined
): string {
  const gName = String(googleDisplayName || '').trim();
  const pName = String(profileName || '').trim();
  const fallbackFromEmail = deriveNameFromEmail(googleEmail);
  const authoritative = gName || fallbackFromEmail;

  if (pName && !isSampleStudentName(pName)) {
    return pName.slice(0, 100);
  }
  if (authoritative) {
    return authoritative.slice(0, 100);
  }
  return pName ? pName.slice(0, 100) : 'Student';
}

/**
 * Extracts a warm, clean first name for greetings and coaching prompts.
 * Strips parenthetical tags like "(Class 11)" and returns "" when the name is generic.
 */
export function getFirstName(displayName: string | null | undefined): string {
  const cleaned = String(displayName || '')
    .replace(/\([^)]*\)/g, '')
    .trim();
  if (
    !cleaned ||
    /^(student|high school student|college student|guest|learner|google user)$/i.test(cleaned)
  ) {
    return '';
  }
  const first = cleaned.split(/\s+/)[0]?.replace(/[^a-zA-Z\u0900-\u0DFF'-]/g, '') || '';
  return first.length >= 2 ? first.slice(0, 40) : '';
}

/**
 * Replaces stale hardcoded sample names ("Welcome, Rohan!", "Welcome back, Ananya!") inside
 * starter assistant greeting messages so signed-in users are always greeted by their real name.
 */
export function personalizeMessagesForStudent(
  messages: ChatMessage[],
  displayName: string | null | undefined
): { messages: ChatMessage[]; changed: boolean } {
  const firstName = getFirstName(displayName);
  const greetingPrefix = firstName ? `Welcome, ${firstName}!` : 'Welcome!';
  const welcomeBackPrefix = firstName ? `Welcome back, ${firstName}!` : 'Welcome back!';
  let changed = false;

  const updated = messages.map((msg) => {
    if (msg.role !== 'assistant') return msg;
    const isStarter = msg.id === 'hs-m1' || msg.id === 'demo-m1' || msg.id === 'welcome-1';
    const text = msg.content || '';
    if (!isStarter && !/^Welcome(?: back)?,\s+(?:Rohan|Ananya)!/i.test(text)) {
      return msg;
    }

    let nextText = text
      .replace(/^Welcome,\s+Rohan!/i, greetingPrefix)
      .replace(/^Welcome back,\s+Ananya!/i, welcomeBackPrefix)
      .replace(/^Welcome,\s+Ananya!/i, greetingPrefix)
      .replace(/^Welcome back,\s+Rohan!/i, welcomeBackPrefix);

    if (firstName && /^Welcome!\s+I am Madam Shama/i.test(nextText)) {
      nextText = nextText.replace(/^Welcome!/i, greetingPrefix);
    }

    if (nextText !== text) {
      changed = true;
      return { ...msg, content: nextText };
    }
    return msg;
  });

  return { messages: updated, changed };
}

/**
 * Distinguishes a student's actual question/doubt from a short career/exam goal answer
 * during onboarding so real questions are answered directly instead of being stored as `student.role`.
 */
export function isDirectStudentQuestion(text: string): boolean {
  const cleaned = String(text || '').trim();
  if (!cleaned) return false;
  if (cleaned.includes('?')) return true;
  if (cleaned.length > 90) return true;
  return /^(what|how|why|when|where|who|which|can|could|should|would|is|are|do|does|did|explain|solve|help|teach|compare|define|give|write|summarize|summarise|tell me|show me|quiz me|recommend|suggest|list|difference between)\b/i.test(
    cleaned
  );
}

/**
 * Returns true when a signed-in user has no usable Firebase displayName and no saved custom name,
 * so the UI can ask them once and save it under their Firebase uid.
 */
export function needsOneTimeNamePrompt(
  profileName: string | null | undefined,
  firebaseDisplayName: string | null | undefined
): boolean {
  const hasFirebaseName = Boolean(String(firebaseDisplayName || '').trim()) && !isSampleStudentName(firebaseDisplayName);
  const hasProfileName = Boolean(String(profileName || '').trim()) && !isSampleStudentName(profileName);
  return !hasFirebaseName && !hasProfileName;
}

/**
 * Cleans raw conversational onboarding sentences (e.g.
 * "hello myself a 2nd year B.Tech student from CSC help me to explore the parts")
 * into a concise, polished profile tagline (e.g. "2nd Year B.Tech CSE · Exploring tech career paths").
 */
export function formatCleanGoalTagline(
  role: string | null | undefined,
  qualification?: string | null | undefined
): string {
  const raw = String(role || '').replace(/\s+/g, ' ').trim();
  if (!raw) {
    const qual = String(qualification || '').replace(/\s+/g, ' ').trim();
    return qual ? qual.slice(0, 80) : '';
  }

  const looksConversational =
    /\b(hello|hi|hey|myself|i am|i'm|my name is|help me|please guide|can you|want to explore|explore the parts|don't know)\b/i.test(
      raw
    ) || raw.length > 72;

  if (!looksConversational) {
    return raw;
  }

  // Extract academic year (e.g. "2nd year", "3rd year", "first year", "class 12")
  const yearMatch =
    raw.match(/\b(1st|2nd|3rd|4th|first|second|third|final)\s*(?:year|yr)\b/i) ||
    raw.match(/\b(?:class|grade)\s*(9|10|11|12)\b/i);
  let yearLabel = '';
  if (yearMatch) {
    const token = yearMatch[1].toLowerCase();
    const ordinalMap: Record<string, string> = {
      '1st': '1st Year',
      first: '1st Year',
      '2nd': '2nd Year',
      second: '2nd Year',
      '3rd': '3rd Year',
      third: '3rd Year',
      '4th': '4th Year',
      final: 'Final Year',
    };
    yearLabel = ordinalMap[token] || `Class ${token}`;
  }

  // Extract degree
  let degree = '';
  if (/\bb\.?\s*tech\b/i.test(raw)) degree = 'B.Tech';
  else if (/\bb\.?\s*e\b/i.test(raw)) degree = 'B.E.';
  else if (/\bbca\b/i.test(raw)) degree = 'BCA';
  else if (/\bmca\b/i.test(raw)) degree = 'MCA';
  else if (/\bb\.?\s*sc\b/i.test(raw)) degree = 'B.Sc';
  else if (/\bb\.?\s*com\b/i.test(raw)) degree = 'B.Com';
  else if (/\bb\.?\s*a\b/i.test(raw)) degree = 'B.A.';
  else if (/\bmba\b/i.test(raw)) degree = 'MBA';
  else if (/\bm\.?\s*tech\b/i.test(raw)) degree = 'M.Tech';
  else if (/\bdiploma\b/i.test(raw)) degree = 'Diploma';

  // Extract branch (including common speech-to-text typo "CSC" -> "CSE" for engineering)
  let branch = '';
  if (/\b(cse|csc|computer science|comp sci|cs)\b/i.test(raw)) {
    branch = degree === 'B.Tech' || degree === 'B.E.' || degree === 'M.Tech' ? 'CSE' : 'Computer Science';
  } else if (/\b(ece|electronics)\b/i.test(raw)) branch = 'ECE';
  else if (/\b(it|information technology)\b/i.test(raw)) branch = 'IT';
  else if (/\b(mechanical|mech)\b/i.test(raw)) branch = 'Mechanical';
  else if (/\b(electrical|eee)\b/i.test(raw)) branch = 'Electrical';
  else if (/\b(civil)\b/i.test(raw)) branch = 'Civil';
  else if (/\b(ai|artificial intelligence|ml|data science)\b/i.test(raw)) branch = 'AI & Data';
  else if (/\b(science|pcm|pcb)\b/i.test(raw)) branch = 'Science';
  else if (/\b(commerce)\b/i.test(raw)) branch = 'Commerce';
  else if (/\b(arts|humanities)\b/i.test(raw)) branch = 'Humanities';

  const identityPart = [yearLabel, degree, branch].filter(Boolean).join(' ').trim();

  // Extract clean intent phrase
  let intentPart = '';
  if (/\b(explore|paths|parts|options|career|confused)\b/i.test(raw)) {
    intentPart =
      branch === 'CSE' || branch === 'Computer Science' || branch === 'IT' || branch === 'AI & Data'
        ? 'Exploring tech career paths'
        : 'Exploring career paths';
  } else if (/\b(exam|gate|jee|neet|upsc|ssc|placement|interview)\b/i.test(raw)) {
    intentPart = 'Preparing for target exams & placements';
  }

  if (identityPart && intentPart) {
    return `${identityPart} · ${intentPart}`;
  }
  if (identityPart) {
    return identityPart;
  }

  // Fallback: strip conversational intro prefixes cleanly
  const stripped = raw
    .replace(/^(?:hello|hi|hey)[,!\s]+/i, '')
    .replace(/^(?:myself|i am|i'm|my name is)\s+/i, '')
    .replace(/\bhelp me (?:to )?explore (?:the )?(?:parts|paths)\b/gi, 'Exploring career paths')
    .replace(/\s+/g, ' ')
    .trim();
  const formatted = stripped ? stripped.charAt(0).toUpperCase() + stripped.slice(1) : 'Exploring career paths';
  return formatted.length > 72 ? `${formatted.slice(0, 69).trimEnd()}…` : formatted;
}
