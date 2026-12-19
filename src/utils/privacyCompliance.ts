import type { StudentData } from '../types';

export const PRIVACY_NOTICE_VERSION = '2026-12-v1';

export type AgeBracket = 'adult_18_plus' | 'minor_under_18';

export interface ConsentRecord {
  version: string;
  privacy_accepted: boolean;
  terms_accepted: boolean;
  age_bracket: AgeBracket;
  guardian_consent_confirmed: boolean;
  accepted_at: string;
}

export interface SensitiveDataMatch {
  kind: 'aadhaar' | 'pan' | 'phone' | 'email' | 'ifsc' | 'card';
  label: string;
}

/**
 * Lightweight client-side detector that warns students BEFORE they send
 * sensitive personal identifiers (Aadhaar, PAN, phone number, email, IFSC, card digits)
 * to external AI models. Does not transmit or store matched values.
 */
export function detectSensitivePersonalData(input: string): SensitiveDataMatch[] {
  const text = String(input || '');
  if (text.trim().length < 6) return [];

  const matches: SensitiveDataMatch[] = [];

  // Aadhaar-like 12-digit number (spaced or contiguous), excluding common years/short numbers
  if (/\b[2-9]\d{3}[\s-]?\d{4}[\s-]?\d{4}\b/.test(text)) {
    matches.push({ kind: 'aadhaar', label: '12-digit ID / Aadhaar-like number' });
  }

  // Indian PAN-like format: 5 uppercase letters + 4 digits + 1 uppercase letter
  if (/\b[A-Z]{5}\d{4}[A-Z]\b/.test(text)) {
    matches.push({ kind: 'pan', label: 'PAN-like tax ID' });
  }

  // Indian 10-digit mobile number (+91 optional, starts with 6-9)
  if (/(?:^|[^\d])(?:\+91[\s-]?)?[6-9]\d{9}(?:[^\d]|$)/.test(text)) {
    matches.push({ kind: 'phone', label: 'mobile phone number' });
  }

  // Email address
  if (/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/.test(text)) {
    matches.push({ kind: 'email', label: 'email address' });
  }

  // Indian bank IFSC code
  if (/\b[A-Z]{4}0[A-Z0-9]{6}\b/.test(text)) {
    matches.push({ kind: 'ifsc', label: 'bank IFSC code' });
  }

  // Payment card-like 13-16 digits
  if (/\b(?:\d{4}[\s-]){3}\d{1,4}\b/.test(text)) {
    matches.push({ kind: 'card', label: 'payment card-like number' });
  }

  return matches;
}

/**
 * Checks whether a consent record satisfies the required privacy/terms/minor gate.
 */
export function isConsentComplete(consent: {
  privacyAccepted: boolean;
  termsAccepted: boolean;
  ageBracket: AgeBracket | null;
  guardianConfirmed: boolean;
}): boolean {
  if (!consent.privacyAccepted || !consent.termsAccepted) return false;
  if (!consent.ageBracket) return false;
  if (consent.ageBracket === 'minor_under_18' && !consent.guardianConfirmed) return false;
  return true;
}

/**
 * Builds a portable JSON export of the student's personal data for
 * DPDP-aligned Right to Access / Portability requests.
 */
export function buildStudentDataExport(student: StudentData): Record<string, unknown> {
  return {
    export_format: 'madam_shama_student_data_v1',
    exported_at: new Date().toISOString(),
    notice_version: PRIVACY_NOTICE_VERSION,
    profile: {
      uid: student.uid,
      displayName: student.displayName,
      role: student.role,
      skills: student.skills,
      situation: student.situation,
      level_name: student.level_name,
      readiness_division: student.readiness_division || null,
      last_visit: student.last_visit,
      explorer_profile: student.explorer_profile,
      consent: student.consent || null,
    },
    progress: {
      quiz_scores: student.quiz_scores,
      mock_scores: student.mock_scores,
      interview_scores: student.interview_scores,
      topic_stats: student.topic_stats,
      skill_checks: student.skill_checks,
      readiness_history: student.readiness_history || [],
      unlocked_badges: student.unlocked_badges || [],
      micro_goals_completed: student.micro_goals_completed || 0,
      daily_micro_goal: student.daily_micro_goal || null,
      done: student.done,
      activity: student.activity,
    },
    saved_content: {
      roadmap_data: student.roadmap_data,
      syllabi: student.syllabi,
      explorer: student.explorer,
      library: student.library,
      flashcard_decks: student.flashcard_decks || [],
      messages: student.messages,
      past_goals: student.past_goals,
    },
  };
}
