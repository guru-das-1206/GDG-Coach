import type { PeerStudyRoomMember } from '../types';

export const POPULAR_CAREER_ROOMS: string[] = [
  'Junior Data Analyst',
  'Software Developer',
  'GATE CS & IT',
  'SSC CGL / Banking Exams',
  'AI & Cloud Engineering',
  'Campus Placements & DSA',
];

const GOAL_SLUG_REGEX = /^[a-z0-9-]+$/;

export function normalizeGoalSlug(goalTitle: string): string {
  const cleaned = String(goalTitle || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80)
    .replace(/-+$/g, '');

  if (cleaned && GOAL_SLUG_REGEX.test(cleaned)) {
    return cleaned;
  }
  return 'general-study-room';
}

export function suggestPublicHandle(displayName: string): string {
  const raw = String(displayName || '').trim();
  if (!raw) return 'Student';
  // Never expose an email address in a public peer study room
  const withoutEmail = raw.includes('@') ? raw.split('@')[0] : raw;
  const firstToken = withoutEmail.replace(/[^a-zA-Z0-9 ._-]/g, '').trim();
  if (!firstToken) return 'Student';
  return firstToken.slice(0, 40);
}

export interface PeerRoomWriteInput {
  displayName: string;
  goalTitle: string;
  streakDays: number;
  microGoalsCompleted: number;
  statusNote?: string;
  isPublic: boolean;
  lastActiveDate: string;
}

export interface SanitizedPeerRoomPayload {
  uid: string;
  displayName: string;
  goalSlug: string;
  goalTitle: string;
  streakDays: number;
  microGoalsCompleted: number;
  statusNote: string;
  isPublic: boolean;
  lastActiveDate: string;
}

export function sanitizePeerRoomPayload(
  uid: string,
  input: PeerRoomWriteInput
): SanitizedPeerRoomPayload {
  const safeUid = String(uid || '')
    .trim()
    .slice(0, 128);
  const safeTitle = String(input.goalTitle || '').trim().slice(0, 120) || 'General Study Room';
  const safeSlug = normalizeGoalSlug(safeTitle);
  const safeName = suggestPublicHandle(input.displayName);
  const safeStreak = Math.max(0, Math.min(1000, Math.round(Number(input.streakDays) || 0)));
  const safeMicroGoals = Math.max(0, Math.min(10000, Math.round(Number(input.microGoalsCompleted) || 0)));
  const safeNote = String(input.statusNote || '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 140);
  const todayFallback = new Date().toISOString().slice(0, 10);
  const safeDate = String(input.lastActiveDate || todayFallback).trim().slice(0, 32) || todayFallback;

  return {
    uid: safeUid,
    displayName: safeName,
    goalSlug: safeSlug,
    goalTitle: safeTitle,
    streakDays: safeStreak,
    microGoalsCompleted: safeMicroGoals,
    statusNote: safeNote,
    isPublic: Boolean(input.isPublic),
    lastActiveDate: safeDate,
  };
}

export function sortPeersByStreak(peers: PeerStudyRoomMember[]): PeerStudyRoomMember[] {
  return [...peers].sort((a, b) => {
    if (b.streakDays !== a.streakDays) return b.streakDays - a.streakDays;
    if (b.microGoalsCompleted !== a.microGoalsCompleted) {
      return b.microGoalsCompleted - a.microGoalsCompleted;
    }
    return a.displayName.localeCompare(b.displayName);
  });
}

export interface PeerRoomStats {
  memberCount: number;
  activeTodayCount: number;
  combinedStreakDays: number;
  topStreakDays: number;
  myRank: number | null;
}

export function computeRoomStats(
  peers: PeerStudyRoomMember[],
  currentUid?: string | null,
  todayIso?: string
): PeerRoomStats {
  const sorted = sortPeersByStreak(peers);
  const today = todayIso || new Date().toISOString().slice(0, 10);
  const activeTodayCount = sorted.filter((p) => p.lastActiveDate === today).length;
  const combinedStreakDays = sorted.reduce((sum, p) => sum + Math.max(0, p.streakDays || 0), 0);
  const topStreakDays = sorted.length > 0 ? sorted[0].streakDays : 0;
  const rankIdx = currentUid ? sorted.findIndex((p) => p.uid === currentUid) : -1;

  return {
    memberCount: sorted.length,
    activeTodayCount,
    combinedStreakDays,
    topStreakDays,
    myRank: rankIdx >= 0 ? rankIdx + 1 : null,
  };
}
