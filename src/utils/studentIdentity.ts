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
