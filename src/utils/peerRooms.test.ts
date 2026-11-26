import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeRoomStats,
  normalizeGoalSlug,
  sanitizePeerRoomPayload,
  sortPeersByStreak,
  suggestPublicHandle,
} from './peerRooms';
import type { PeerStudyRoomMember } from '../types';

test('normalizeGoalSlug maps career goals to consistent lowercase room slugs', () => {
  assert.equal(normalizeGoalSlug('Junior Data Analyst'), 'junior-data-analyst');
  assert.equal(normalizeGoalSlug('  Junior   Data / Analyst!! '), 'junior-data-analyst');
  assert.equal(normalizeGoalSlug('GATE CS & IT (2027)'), 'gate-cs-it-2027');
  assert.equal(normalizeGoalSlug(''), 'general-study-room');
  assert.equal(normalizeGoalSlug('---'), 'general-study-room');

  const veryLong = normalizeGoalSlug('A'.repeat(200));
  assert.ok(veryLong.length <= 80);
  assert.match(veryLong, /^[a-z0-9-]+$/);
});

test('suggestPublicHandle strips email domains and bounds length to 40 chars', () => {
  assert.equal(suggestPublicHandle('ananya.sharma@college.edu'), 'ananya.sharma');
  assert.equal(suggestPublicHandle('  '), 'Student');
  assert.equal(suggestPublicHandle('A'.repeat(90)).length, 40);
});

test('sanitizePeerRoomPayload enforces schema bounds and integer fields without PII', () => {
  const payload = sanitizePeerRoomPayload('user_123', {
    displayName: 'rohan@gmail.com',
    goalTitle: 'Junior Data Analyst',
    streakDays: 14.7,
    microGoalsCompleted: -4,
    statusNote: '  Practising   SQL joins today  ' + 'x'.repeat(200),
    isPublic: true,
    lastActiveDate: '2026-11-25',
  });

  assert.equal(payload.uid, 'user_123');
  assert.equal(payload.displayName, 'rohan');
  assert.equal(payload.goalSlug, 'junior-data-analyst');
  assert.equal(payload.goalTitle, 'Junior Data Analyst');
  assert.equal(payload.streakDays, 15);
  assert.equal(Number.isInteger(payload.streakDays), true);
  assert.equal(payload.microGoalsCompleted, 0);
  assert.equal(payload.statusNote.length, 140);
  assert.equal(payload.isPublic, true);
  assert.equal(payload.lastActiveDate, '2026-11-25');
  assert.equal('email' in payload, false);
});

test('sortPeersByStreak orders by streak desc, then microGoals desc, then name', () => {
  const peers: PeerStudyRoomMember[] = [
    {
      uid: 'u1',
      displayName: 'Zara',
      goalSlug: 'junior-data-analyst',
      goalTitle: 'Junior Data Analyst',
      streakDays: 5,
      microGoalsCompleted: 4,
      statusNote: '',
      isPublic: true,
      lastActiveDate: '2026-11-25',
    },
    {
      uid: 'u2',
      displayName: 'Aarav',
      goalSlug: 'junior-data-analyst',
      goalTitle: 'Junior Data Analyst',
      streakDays: 12,
      microGoalsCompleted: 9,
      statusNote: 'SQL Joins',
      isPublic: true,
      lastActiveDate: '2026-11-25',
    },
    {
      uid: 'u3',
      displayName: 'Meera',
      goalSlug: 'junior-data-analyst',
      goalTitle: 'Junior Data Analyst',
      streakDays: 5,
      microGoalsCompleted: 11,
      statusNote: 'Stats drill',
      isPublic: true,
      lastActiveDate: '2026-11-24',
    },
  ];

  const sorted = sortPeersByStreak(peers);
  assert.deepEqual(
    sorted.map((p) => p.uid),
    ['u2', 'u3', 'u1']
  );

  const stats = computeRoomStats(peers, 'u3', '2026-11-25');
  assert.equal(stats.memberCount, 3);
  assert.equal(stats.activeTodayCount, 2);
  assert.equal(stats.combinedStreakDays, 22);
  assert.equal(stats.topStreakDays, 12);
  assert.equal(stats.myRank, 2);
});
