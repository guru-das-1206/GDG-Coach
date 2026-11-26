import React, { useEffect, useMemo, useState } from 'react';
import type { User } from 'firebase/auth';
import type { AppMode, PeerStudyRoomMember, StudentData } from '../types';
import { getStreakDays } from '../utils/readiness';
import { getTodayIsoDate } from '../utils/microGoal';
import {
  computeRoomStats,
  normalizeGoalSlug,
  POPULAR_CAREER_ROOMS,
  sortPeersByStreak,
  suggestPublicHandle,
} from '../utils/peerRooms';
import {
  leavePeerStudyRoom,
  subscribeMyPeerRoomStatus,
  subscribePeerStudyRoom,
  upsertPeerStudyRoomEntry,
} from '../services/firestoreService';
import {
  CheckCircle2,
  Compass,
  Flame,
  Loader2,
  LogIn,
  RefreshCw,
  ShieldCheck,
  Target,
  UserMinus,
  Users,
} from 'lucide-react';

interface PeerRoomsViewProps {
  student: StudentData;
  firebaseUser: User | null;
  signingIn: boolean;
  onGoogleSignIn: () => void;
  onNavigate: (mode: AppMode) => void;
  onNotify: (msg: string) => void;
}

export const PeerRoomsView: React.FC<PeerRoomsViewProps> = ({
  student,
  firebaseUser,
  signingIn,
  onGoogleSignIn,
  onNavigate,
  onNotify,
}) => {
  const defaultGoalTitle = student.role?.trim() || 'Junior Data Analyst';
  const [selectedGoalTitle, setSelectedGoalTitle] = useState<string>(defaultGoalTitle);
  const [customGoalInput, setCustomGoalInput] = useState<string>('');

  const activeGoalSlug = useMemo(() => normalizeGoalSlug(selectedGoalTitle), [selectedGoalTitle]);
  const myStreak = useMemo(() => getStreakDays(student.activity), [student.activity]);
  const myMicroGoals = Math.max(0, Math.round(Number(student.micro_goals_completed) || 0));
  const todayIso = getTodayIsoDate();

  // Live Firestore state (only subscribed when signed in with Google)
  const [roomMembers, setRoomMembers] = useState<PeerStudyRoomMember[]>([]);
  const [loadingRoom, setLoadingRoom] = useState<boolean>(false);
  const [roomError, setRoomError] = useState<string | null>(null);
  const [myEntry, setMyEntry] = useState<PeerStudyRoomMember | null>(null);

  // Opt-in form state
  const [handleInput, setHandleInput] = useState<string>(() =>
    suggestPublicHandle(firebaseUser?.displayName || student.displayName)
  );
  const [statusNoteInput, setStatusNoteInput] = useState<string>(() => {
    if (student.daily_micro_goal && !student.daily_micro_goal.skipped && student.daily_micro_goal.text) {
      return student.daily_micro_goal.text.slice(0, 140);
    }
    return '';
  });
  const [saving, setSaving] = useState<boolean>(false);
  const [leaving, setLeaving] = useState<boolean>(false);

  // Keep selected room synced if student sets a new role
  useEffect(() => {
    if (student.role?.trim()) {
      setSelectedGoalTitle(student.role.trim());
    }
  }, [student.role]);

  // Subscribe to current user's own room presence doc
  useEffect(() => {
    if (!firebaseUser) {
      setMyEntry(null);
      return;
    }
    const unsub = subscribeMyPeerRoomStatus(
      firebaseUser.uid,
      (entry) => {
        setMyEntry(entry);
        if (entry) {
          setHandleInput(entry.displayName);
          if (entry.statusNote) {
            setStatusNoteInput(entry.statusNote);
          }
        }
      },
      () => {
        // Handled cleanly in UI
      }
    );
    return () => unsub();
  }, [firebaseUser]);

  // Subscribe to peers in the currently selected career goal room
  useEffect(() => {
    if (!firebaseUser) {
      setRoomMembers([]);
      setLoadingRoom(false);
      setRoomError(null);
      return;
    }
    setLoadingRoom(true);
    setRoomError(null);
    const unsub = subscribePeerStudyRoom(
      activeGoalSlug,
      (members) => {
        setRoomMembers(members);
        setLoadingRoom(false);
      },
      (err) => {
        setRoomError(err.message || 'Could not load peers for this room right now.');
        setLoadingRoom(false);
      }
    );
    return () => unsub();
  }, [firebaseUser, activeGoalSlug]);

  const sortedPeers = useMemo(() => sortPeersByStreak(roomMembers), [roomMembers]);
  const stats = useMemo(
    () => computeRoomStats(sortedPeers, firebaseUser?.uid || null, todayIso),
    [sortedPeers, firebaseUser?.uid, todayIso]
  );

  // Available room options: student's goal + explored/past goals + curated popular rooms (deduped by slug)
  const roomOptions = useMemo(() => {
    const candidates: string[] = [];
    if (student.role?.trim()) candidates.push(student.role.trim());
    if (myEntry?.goalTitle) candidates.push(myEntry.goalTitle);
    for (const p of student.explorer?.paths || []) {
      if (p.title?.trim()) candidates.push(p.title.trim());
    }
    for (const pg of student.past_goals || []) {
      if (pg.goal?.trim()) candidates.push(pg.goal.trim());
    }
    for (const preset of POPULAR_CAREER_ROOMS) {
      candidates.push(preset);
    }

    const seen = new Set<string>();
    const unique: Array<{ title: string; slug: string }> = [];
    for (const title of candidates) {
      const slug = normalizeGoalSlug(title);
      if (!seen.has(slug)) {
        seen.add(slug);
        unique.push({ title, slug });
      }
    }
    return unique;
  }, [student.role, student.explorer, student.past_goals, myEntry?.goalTitle]);

  const isInCurrentRoom = Boolean(myEntry && myEntry.isPublic && myEntry.goalSlug === activeGoalSlug);

  const handleJoinOrSync = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseUser) {
      onGoogleSignIn();
      return;
    }
    const cleanHandle = suggestPublicHandle(handleInput);
    if (!cleanHandle) {
      onNotify('Enter a short public nickname before joining the room.');
      return;
    }

    setSaving(true);
    try {
      await upsertPeerStudyRoomEntry(firebaseUser.uid, {
        displayName: cleanHandle,
        goalTitle: selectedGoalTitle,
        streakDays: myStreak,
        microGoalsCompleted: myMicroGoals,
        statusNote: statusNoteInput.trim(),
        isPublic: true,
        lastActiveDate: todayIso,
      });
      onNotify(
        isInCurrentRoom
          ? `Synced your ${myStreak}-day streak in the ${selectedGoalTitle} room.`
          : `Joined the ${selectedGoalTitle} Peer Study Room with your ${myStreak}-day streak.`
      );
    } catch {
      onNotify('Could not update your Peer Study Room streak right now. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  const handleLeaveRoom = async () => {
    if (!firebaseUser) return;
    setLeaving(true);
    try {
      await leavePeerStudyRoom(firebaseUser.uid);
      onNotify('Left Peer Study Rooms. Your streak is private again.');
    } catch {
      onNotify('Could not leave the study room right now.');
    } finally {
      setLeaving(false);
    }
  };

  const handleCustomRoomSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = customGoalInput.trim();
    if (!trimmed) return;
    setSelectedGoalTitle(trimmed.slice(0, 120));
    setCustomGoalInput('');
  };

  return (
    <div className="space-y-6">
      {/* Page header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Peer Study Rooms</h1>
          <p className="mt-1 text-sm text-slate-600">
            Stay accountable with students preparing for the same career goal by opting in to share your daily study streak.
          </p>
        </div>
        {!student.role && (
          <button
            type="button"
            onClick={() => onNavigate('explorer')}
            className="inline-flex shrink-0 items-center gap-1.5 self-start rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-800 hover:bg-slate-50"
          >
            <Compass className="h-3.5 w-3.5 text-teal-700" />
            Pick your career goal in Path Explorer
          </button>
        )}
      </div>

      {/* Room Switcher Bar */}
      <section
        aria-label="Career goal study room selector"
        className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5"
      >
        <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div className="min-w-0 flex-1">
            <label htmlFor="peer-room-select" className="block text-xs font-medium text-slate-600">
              Active career goal room
            </label>
            <div className="mt-1.5 flex flex-wrap items-center gap-2.5">
              <select
                id="peer-room-select"
                value={selectedGoalTitle}
                onChange={(e) => setSelectedGoalTitle(e.target.value)}
                className="w-full max-w-md rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-900 focus:border-teal-600 focus:outline-none"
              >
                {!roomOptions.some((o) => o.slug === activeGoalSlug) && (
                  <option value={selectedGoalTitle}>{selectedGoalTitle}</option>
                )}
                {roomOptions.map((opt) => (
                  <option key={opt.slug} value={opt.title}>
                    {opt.title}
                    {student.role && normalizeGoalSlug(student.role) === opt.slug ? ' (Your goal)' : ''}
                  </option>
                ))}
              </select>
              <span className="font-mono-num text-xs text-slate-500">
                Room ID: <strong className="font-medium text-slate-700">{activeGoalSlug}</strong>
              </span>
            </div>
          </div>

          <form onSubmit={handleCustomRoomSubmit} className="flex w-full gap-2 lg:w-auto">
            <label htmlFor="custom-goal-room" className="sr-only">
              Enter any career goal or exam room
            </label>
            <input
              id="custom-goal-room"
              type="text"
              value={customGoalInput}
              onChange={(e) => setCustomGoalInput(e.target.value)}
              maxLength={120}
              placeholder="Jump to another goal room…"
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:outline-none lg:w-56"
            />
            <button
              type="submit"
              className="shrink-0 rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-800 hover:bg-slate-100"
            >
              Open room
            </button>
          </form>
        </div>
      </section>

      {/* Main 2-column grid */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left column: Peer streak board */}
        <section aria-label="Room streak leaderboard" className="space-y-4 lg:col-span-7">
          {/* Room summary metrics */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-xl border border-slate-200 bg-white p-3.5">
              <div className="text-[11px] font-medium text-slate-500">Peers in room</div>
              <div className="font-mono-num mt-1 text-xl font-semibold text-slate-900">
                {firebaseUser ? stats.memberCount : '—'}
              </div>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-3.5">
              <div className="text-[11px] font-medium text-slate-500">Active today</div>
              <div className="font-mono-num mt-1 text-xl font-semibold text-teal-700">
                {firebaseUser ? stats.activeTodayCount : '—'}
              </div>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-3.5">
              <div className="text-[11px] font-medium text-slate-500">Top streak</div>
              <div className="font-mono-num mt-1 text-xl font-semibold text-slate-900">
                {firebaseUser ? `${stats.topStreakDays}d` : '—'}
              </div>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-3.5">
              <div className="text-[11px] font-medium text-slate-500">Combined days</div>
              <div className="font-mono-num mt-1 text-xl font-semibold text-slate-900">
                {firebaseUser ? `${stats.combinedStreakDays}d` : '—'}
              </div>
            </div>
          </div>

          {/* Roster container */}
          <div className="rounded-xl border border-slate-200 bg-white">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
              <div className="flex items-center gap-2">
                <Users className="h-4 w-4 text-teal-700" aria-hidden="true" />
                <h2 className="text-sm font-semibold text-slate-900">{selectedGoalTitle}</h2>
              </div>
              {firebaseUser && stats.myRank !== null && (
                <span className="font-mono-num text-xs font-medium text-teal-700">
                  Your rank: #{stats.myRank}
                </span>
              )}
            </div>

            {!firebaseUser ? (
              <div className="p-6">
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-5">
                  <div className="flex items-start gap-3">
                    <Flame className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" aria-hidden="true" />
                    <div className="min-w-0">
                      <h3 className="text-sm font-semibold text-slate-900">
                        Sign in with Google to view live peer streaks
                      </h3>
                      <p className="mt-1 text-xs leading-relaxed text-slate-600">
                        Peer Study Rooms connect real verified students pursuing{' '}
                        <strong className="font-medium text-slate-800">{selectedGoalTitle}</strong> through Firestore.
                        We never fabricate fake classmates—sign in to see peers in this room and optionally share your
                        current <strong className="font-mono-num font-medium text-slate-800">{myStreak}-day</strong>{' '}
                        study streak.
                      </p>
                      <button
                        type="button"
                        onClick={onGoogleSignIn}
                        disabled={signingIn}
                        className="mt-4 inline-flex items-center gap-2 rounded-lg bg-teal-700 px-4 py-2 text-xs font-medium text-white hover:bg-teal-800 disabled:opacity-60"
                      >
                        {signingIn ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <LogIn className="h-3.5 w-3.5" />}
                        Sign in with Google
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            ) : loadingRoom ? (
              <div className="flex items-center justify-center gap-2 px-5 py-12 text-xs text-slate-500">
                <Loader2 className="h-4 w-4 animate-spin text-teal-700" />
                Loading live peers in {selectedGoalTitle}…
              </div>
            ) : roomError ? (
              <div className="p-5">
                <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-800">
                  {roomError}
                </div>
              </div>
            ) : sortedPeers.length === 0 ? (
              <div className="px-6 py-10 text-center">
                <Flame className="mx-auto h-7 w-7 text-slate-300" aria-hidden="true" />
                <h3 className="mt-3 text-sm font-semibold text-slate-900">
                  You&rsquo;re the first student in this room
                </h3>
                <p className="mx-auto mt-1 max-w-md text-xs leading-relaxed text-slate-600">
                  Opt in on the right to publish your{' '}
                  <strong className="font-mono-num font-medium text-slate-800">{myStreak}-day streak</strong> to the{' '}
                  <strong className="font-medium text-slate-800">{selectedGoalTitle}</strong> room, then invite
                  classmates pursuing the same goal to join with their Google accounts.
                </p>
              </div>
            ) : (
              <ul className="divide-y divide-slate-100" aria-label="Opted-in study peers">
                {sortedPeers.map((peer, idx) => {
                  const isMe = peer.uid === firebaseUser.uid;
                  const activeToday = peer.lastActiveDate === todayIso;
                  return (
                    <li
                      key={peer.uid}
                      className={`flex items-center justify-between gap-4 px-5 py-3.5 ${
                        isMe ? 'bg-teal-50/60' : 'bg-white'
                      }`}
                    >
                      <div className="flex min-w-0 items-start gap-3">
                        <span className="font-mono-num mt-0.5 w-6 shrink-0 text-xs font-semibold text-slate-400">
                          #{idx + 1}
                        </span>
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="truncate text-sm font-semibold text-slate-900">
                              {peer.displayName}
                            </span>
                            {isMe && (
                              <span className="text-[11px] font-semibold text-teal-700">(You)</span>
                            )}
                            {activeToday && (
                              <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700">
                                <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                                Active today
                              </span>
                            )}
                          </div>
                          {peer.statusNote ? (
                            <p className="mt-0.5 truncate text-xs text-slate-600">{peer.statusNote}</p>
                          ) : (
                            <p className="mt-0.5 text-xs text-slate-400">
                              Last check-in: {peer.lastActiveDate || 'Recently'}
                            </p>
                          )}
                        </div>
                      </div>

                      <div className="flex shrink-0 items-center gap-4 text-right">
                        <div className="hidden sm:block">
                          <div className="font-mono-num text-xs font-semibold text-slate-700">
                            {peer.microGoalsCompleted}
                          </div>
                          <div className="text-[10px] text-slate-400">micro-goals</div>
                        </div>
                        <div className="min-w-[74px] rounded-lg border border-amber-200/80 bg-amber-50/70 px-2.5 py-1.5 text-center">
                          <div className="font-mono-num flex items-center justify-center gap-1 text-sm font-semibold text-amber-900">
                            <Flame className="h-3.5 w-3.5 text-amber-600" aria-hidden="true" />
                            {peer.streakDays}d
                          </div>
                          <div className="text-[10px] text-amber-700">streak</div>
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </section>

        {/* Right column: Opt-in presence & privacy controls */}
        <aside aria-label="Your public streak settings" className="space-y-4 lg:col-span-5">
          <div className="rounded-xl border border-slate-200 bg-white p-5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-slate-900">Your Accountability Card</h2>
              <span className="font-mono-num inline-flex items-center gap-1 text-xs font-semibold text-amber-700">
                <Flame className="h-3.5 w-3.5 text-amber-600" aria-hidden="true" />
                {myStreak}d streak
              </span>
            </div>

            <div className="mt-3 rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs leading-relaxed text-slate-600">
              <div className="flex items-center gap-1.5 font-medium text-slate-800">
                <ShieldCheck className="h-3.5 w-3.5 text-teal-700" aria-hidden="true" />
                Privacy-first opt-in sharing
              </div>
              <p className="mt-1">
                Only your chosen nickname, career goal room, public study streak count, completed micro-goals, and
                optional study note are shown to signed-in peers. Your email, quiz/mock scores, and private chats are
                never shared.
              </p>
            </div>

            <form onSubmit={handleJoinOrSync} className="mt-4 space-y-3.5">
              <div>
                <label htmlFor="peer-room-handle" className="block text-xs font-medium text-slate-700">
                  Public room nickname
                </label>
                <input
                  id="peer-room-handle"
                  type="text"
                  required
                  maxLength={40}
                  value={handleInput}
                  onChange={(e) => setHandleInput(e.target.value)}
                  placeholder="e.g. Ananya S."
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-teal-600 focus:outline-none"
                />
                <p className="mt-1 text-[11px] text-slate-500">
                  Avoid using your email address or phone number.
                </p>
              </div>

              <div>
                <label htmlFor="peer-room-note" className="block text-xs font-medium text-slate-700">
                  Today&rsquo;s short study check-in (optional)
                </label>
                <input
                  id="peer-room-note"
                  type="text"
                  maxLength={140}
                  value={statusNoteInput}
                  onChange={(e) => setStatusNoteInput(e.target.value)}
                  placeholder="e.g. Practising 5 SQL Joins questions today"
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-teal-600 focus:outline-none"
                />
              </div>

              <div className="flex items-center justify-between rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-600">
                <span>Streak to publish</span>
                <span className="font-mono-num font-semibold text-slate-900">
                  {myStreak} days · {myMicroGoals} micro-goals
                </span>
              </div>

              {myEntry && myEntry.goalSlug !== activeGoalSlug && (
                <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
                  You are currently sharing your streak in <strong>{myEntry.goalTitle}</strong>. Clicking below will
                  move your public streak into <strong>{selectedGoalTitle}</strong>.
                </div>
              )}

              <div className="flex flex-col gap-2 pt-1">
                <button
                  type="submit"
                  disabled={saving || signingIn}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-teal-700 px-4 py-2.5 text-sm font-medium text-white hover:bg-teal-800 disabled:opacity-60"
                >
                  {saving ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : isInCurrentRoom ? (
                    <RefreshCw className="h-4 w-4" />
                  ) : (
                    <Flame className="h-4 w-4" />
                  )}
                  {!firebaseUser
                    ? 'Sign in with Google to join room'
                    : isInCurrentRoom
                    ? 'Sync my latest streak & check-in'
                    : 'Join room & share my streak'}
                </button>

                {firebaseUser && myEntry && (
                  <button
                    type="button"
                    onClick={handleLeaveRoom}
                    disabled={leaving}
                    className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-60"
                  >
                    {leaving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <UserMinus className="h-3.5 w-3.5" />}
                    Leave Peer Study Rooms (hide my streak)
                  </button>
                )}
              </div>
            </form>
          </div>

          {/* Quick next-action helper */}
          <div className="rounded-xl border border-slate-200 bg-white p-4">
            <div className="flex items-center gap-2 text-xs font-semibold text-slate-900">
              <Target className="h-4 w-4 text-teal-700" aria-hidden="true" />
              Keep your streak alive today
            </div>
            <p className="mt-1 text-xs leading-relaxed text-slate-600">
              Complete a 5-question Rapid Quiz, finish your daily micro-goal, or attempt a Campus Practice Mock Paper to
              keep your daily study streak growing.
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => onNavigate('quiz')}
                className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-50"
              >
                Open Rapid Quiz
              </button>
              <button
                type="button"
                onClick={() => onNavigate('mock')}
                className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-50"
              >
                Open Mock Paper
              </button>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
};
