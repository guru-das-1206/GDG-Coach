import React, { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import { auth, googleProvider } from './firebase';
import type { AppMode, HelpRequest, QuizQuestion, StudentData } from './types';
import { api, ApiError } from './services/api';
import {
  createCounsellorRequestInFirestore,
  deleteAllMyCounsellorRequests,
  deleteAllMyPathAudits,
  deleteStudentProfileFromFirestore,
  leavePeerStudyRoom,
  saveStudentProfileToFirestore,
  subscribeMyCounsellorRequests,
  subscribeStudentProfile,
} from './services/firestoreService';
import { createBlankStudent, createDemoStudent } from './data/seedData';
import { createHighSchoolStarterStudent } from './data/zeroQuotaHub';
import { buildFallbackRoadmapData } from './utils/skillGapRoadmap';
import { computeEvidenceReadiness, computeReadinessScore, getLevelForScore, getStreakDays } from './utils/readiness';
import { classifyReadinessDivision, getDivisionMeta } from './utils/readinessDivision';
import { getTodayIsoDate, shouldShowMicroGoalPopup } from './utils/microGoal';
import { evaluateBadges } from './utils/badges';
import { clearLocalProfile, loadLocalProfile, saveLocalProfile } from './utils/localFirstStore';
import {
  formatCleanGoalTagline,
  isSampleStudentName,
  needsOneTimeNamePrompt,
  personalizeMessagesForStudent,
  resolveSignedInDisplayName,
} from './utils/studentIdentity';
import type { ExploredPath } from './types';
import { CoachView } from './components/CoachView';
const PathExplorerView = lazy(() =>
  import('./components/PathExplorerView').then((m) => ({ default: m.PathExplorerView }))
);
const SkillsCheckView = lazy(() =>
  import('./components/SkillsCheckView').then((m) => ({ default: m.SkillsCheckView }))
);
const MockPaperView = lazy(() =>
  import('./components/ExamPracticeViews').then((m) => ({ default: m.MockPaperView }))
);
const RapidQuizView = lazy(() =>
  import('./components/ExamPracticeViews').then((m) => ({ default: m.RapidQuizView }))
);
const SyllabusView = lazy(() =>
  import('./components/ExamPracticeViews').then((m) => ({ default: m.SyllabusView }))
);
const DoubtSolverView = lazy(() =>
  import('./components/InterviewDoubtSkillViews').then((m) => ({ default: m.DoubtSolverView }))
);
const SkillBuilderView = lazy(() =>
  import('./components/InterviewDoubtSkillViews').then((m) => ({ default: m.SkillBuilderView }))
);
const VoiceInterviewView = lazy(() =>
  import('./components/InterviewDoubtSkillViews').then((m) => ({ default: m.VoiceInterviewView }))
);
const LibraryView = lazy(() =>
  import('./components/PlanLibraryProgressViews').then((m) => ({ default: m.LibraryView }))
);
const ProgressView = lazy(() =>
  import('./components/PlanLibraryProgressViews').then((m) => ({ default: m.ProgressView }))
);
const StudyPlanView = lazy(() =>
  import('./components/PlanLibraryProgressViews').then((m) => ({ default: m.StudyPlanView }))
);
const MentorDashboardView = lazy(() =>
  import('./components/MentorDashboardView').then((m) => ({ default: m.MentorDashboardView }))
);
const PeerRoomsView = lazy(() =>
  import('./components/PeerRoomsView').then((m) => ({ default: m.PeerRoomsView }))
);
const NotesFlashcardStudioView = lazy(() =>
  import('./components/NotesFlashcardStudioView').then((m) => ({ default: m.NotesFlashcardStudioView }))
);
import { DailyMicroGoalBar, MicroGoalModal } from './components/MicroGoalModal';
import { ApiRateLimitBanner } from './components/ApiRateLimitBanner';
import { SuccessConfetti } from './components/SuccessConfetti';
import { PrivacyAndTermsModal, type LegalTab } from './components/PrivacyAndTermsModal';
import {
  buildStudentDataExport,
  isConsentComplete,
  PRIVACY_NOTICE_VERSION,
  type AgeBracket,
  type ConsentRecord,
} from './utils/privacyCompliance';
import {
  Award,
  BarChart3,
  BookMarked,
  BookOpen,
  CalendarDays,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Cloud,
  Compass,
  Download,
  FileText,
  Flame,
  HelpCircle,
  Layers,
  Loader2,
  LogIn,
  LogOut,
  Menu,
  MessageSquare,
  MessageSquareHeart,
  Mic,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Target,
  Trash2,
  Users,
  Wrench,
  X,
  Zap,
} from 'lucide-react';

const UID_STORAGE_KEY = 'madam_shama_uid';

const NAV_GROUPS: Array<{
  label: string;
  items: Array<{ id: AppMode; label: string; icon: React.ComponentType<{ className?: string }> }>;
}> = [
  {
    label: 'Discover & Measure',
    items: [
      { id: 'coach', label: 'AI Coach', icon: MessageSquare },
      { id: 'explorer', label: 'Path Explorer', icon: Compass },
      { id: 'skillcheck', label: 'Skills Check', icon: Target },
    ],
  },
  {
    label: 'Practise & Build',
    items: [
      { id: 'syllabus', label: 'Syllabus & Papers', icon: BookOpen },
      { id: 'mock', label: 'Timed Mock Paper', icon: FileText },
      { id: 'quiz', label: 'Rapid Quiz', icon: Zap },
      { id: 'interview', label: 'Voice Interview', icon: Mic },
      { id: 'doubt', label: 'Doubt Solver', icon: HelpCircle },
      { id: 'notes', label: 'Notes & Flashcards', icon: Layers },
      { id: 'skills', label: 'Skill Builder', icon: Wrench },
    ],
  },
  {
    label: 'Plan & Support',
    items: [
      { id: 'plan', label: 'Study Plan', icon: CalendarDays },
      { id: 'library', label: 'My Library', icon: BookMarked },
      { id: 'progress', label: 'Profile & Progress', icon: BarChart3 },
      { id: 'rooms', label: 'Peer Study Rooms', icon: Flame },
      { id: 'mentor', label: 'Mentor Dashboard', icon: Users },
    ],
  },
];

const MODE_LABELS: Record<AppMode, string> = {
  coach: 'AI Coach',
  explorer: 'Path Explorer',
  skillcheck: 'Skills Check',
  syllabus: 'Syllabus & Papers',
  mock: 'Timed Mock Paper',
  quiz: 'Rapid Quiz',
  interview: 'Voice Interview',
  doubt: 'Doubt Solver',
  notes: 'Notes & Flashcards',
  skills: 'Skill Builder',
  plan: 'Study Plan',
  library: 'My Library',
  progress: 'Profile & Progress',
  rooms: 'Peer Study Rooms',
  mentor: 'Mentor Dashboard',
};

const LANGUAGES = ['English', 'Hindi', 'Hinglish', 'Marathi', 'Tamil', 'Telugu', 'Bengali', 'Urdu'];

function getOrCreateUid(): string {
  try {
    const existing = window.localStorage.getItem(UID_STORAGE_KEY);
    if (existing && /^[a-zA-Z0-9_-]{4,64}$/.test(existing)) return existing;
    const created = `stu_${Math.random().toString(36).slice(2, 10)}${Date.now().toString(36).slice(-4)}`;
    window.localStorage.setItem(UID_STORAGE_KEY, created);
    return created;
  } catch {
    return `stu_${Date.now().toString(36)}`;
  }
}

export default function App() {
  const [student, setStudent] = useState<StudentData | null>(null);
  const [hydrating, setHydrating] = useState(true);
  const [mode, setMode] = useState<AppMode>('coach');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  // Preferences
  const [replyLanguage, setReplyLanguage] = useState('English');
  const [readAloud, setReadAloud] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  // Mentor token stays strictly in React memory (never localStorage/sessionStorage)
  const [mentorToken, setMentorToken] = useState<string | null>(null);

  // Cross-view quiz launch from Library
  const [externalQuiz, setExternalQuiz] = useState<QuizQuestion[] | null>(null);

  // Quick counsellor modal & student's past requests
  const [counsellorOpen, setCounsellorOpen] = useState(false);
  const [counsellorText, setCounsellorText] = useState('');
  const [sendingHelp, setSendingHelp] = useState(false);
  const [myRequests, setMyRequests] = useState<HelpRequest[]>([]);
  const [showRepliesModal, setShowRepliesModal] = useState(false);

  // Firebase Auth state
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [signingIn, setSigningIn] = useState(false);
  const [cloudSynced, setCloudSynced] = useState(false);

  // Daily Micro-Goal popup & Success Confetti state
  const [microGoalModalOpen, setMicroGoalModalOpen] = useState(false);
  const [confettiBurstKey, setConfettiBurstKey] = useState(0);
  const microGoalPromptedUidRef = useRef<string | null>(null);

  // DPDP Privacy, Age Gate, Guardian Consent & Terms modal state
  const [legalModalTab, setLegalModalTab] = useState<LegalTab | null>(null);
  const [gateAgeBracket, setGateAgeBracket] = useState<AgeBracket | null>(null);
  const [gateGuardianOk, setGateGuardianOk] = useState(false);
  const [gatePrivacyOk, setGatePrivacyOk] = useState(false);
  const [gateTermsOk, setGateTermsOk] = useState(false);
  const [gateError, setGateError] = useState('');

  // Toast notification
  const [toast, setToast] = useState<string | null>(null);
  const toastTimer = useRef<number | null>(null);
  const saveTimer = useRef<number | null>(null);
  const hydratedRef = useRef(false);
  const skipNextSaveRef = useRef(false);
  const activeAuthKeyRef = useRef<string | null>(null);
  const seenBadgesRef = useRef<{ uid: string; ids: Set<string> } | null>(null);
  const suppressBadgeToastRef = useRef(true);

  // One-time missing-name prompt (when signed-in Firebase user has no displayName and no custom saved name)
  const [namePromptOpen, setNamePromptOpen] = useState(false);
  const [namePromptValue, setNamePromptValue] = useState('');
  const [namePromptError, setNamePromptError] = useState('');
  const namePromptCheckedRef = useRef<Set<string>>(new Set());
  const missingNameUidRef = useRef<string | null>(null);

  const triggerConfetti = useCallback(() => {
    setConfettiBurstKey((k) => k + 1);
  }, []);

  const notify = useCallback(
    (msg: string) => {
      setToast(msg);
      if (toastTimer.current) window.clearTimeout(toastTimer.current);
      toastTimer.current = window.setTimeout(() => setToast(null), 4200);
      // Celebrate verified student wins across quizzes, mocks, skills checks, interviews, and projects
      if (/\b(passed|complete|completed|scored [6-9]\d%|scored 100%|skill verified|goal updated)\b/i.test(msg)) {
        triggerConfetti();
      }
    },
    [triggerConfetti]
  );

  // Observe Firebase Auth state
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (user) => {
      setFirebaseUser(user);
      setAuthReady(true);
    });
    return () => unsub();
  }, []);

  // Load profile from Firestore when signed in, or from local workspace API in guest/demo mode
  useEffect(() => {
    if (!authReady) return;
    const params = new URLSearchParams(window.location.search);
    const autostart = params.get('autostart') === '1';
    const today = new Date().toISOString().slice(0, 10);

    const nextAuthKey = firebaseUser ? `fb:${firebaseUser.uid}` : 'guest';
    if (activeAuthKeyRef.current !== null && activeAuthKeyRef.current !== nextAuthKey) {
      // Strictly clear previous user's in-memory records before hydrating the next identity
      if (saveTimer.current) {
        window.clearTimeout(saveTimer.current);
        saveTimer.current = null;
      }
      hydratedRef.current = false;
      skipNextSaveRef.current = true;
      suppressBadgeToastRef.current = true;
      seenBadgesRef.current = null;
      setStudent(null);
      setMyRequests([]);
      setCloudSynced(false);
      setNamePromptOpen(false);
      setHydrating(true);
    }
    activeAuthKeyRef.current = nextAuthKey;

    if (firebaseUser) {
      const healProfileForGoogleUser = (profile: StudentData): { data: StudentData; healed: boolean } => {
        if (needsOneTimeNamePrompt(profile.displayName, firebaseUser.displayName)) {
          missingNameUidRef.current = firebaseUser.uid;
        } else if (missingNameUidRef.current === firebaseUser.uid) {
          missingNameUidRef.current = null;
        }
        const resolvedName = resolveSignedInDisplayName(
          profile.displayName,
          firebaseUser.displayName,
          firebaseUser.email
        );
        const msgFix = personalizeMessagesForStudent(profile.messages || [], resolvedName);
        const healed = resolvedName !== profile.displayName || msgFix.changed;
        return {
          data: {
            ...profile,
            uid: firebaseUser.uid,
            displayName: resolvedName,
            messages: msgFix.messages,
            notice_ok: autostart ? true : profile.notice_ok,
          },
          healed,
        };
      };

      // Local-first immediate hydration strictly scoped to this Firebase uid
      const rawLocalCached = loadLocalProfile(firebaseUser.uid);
      const localCached =
        rawLocalCached && rawLocalCached.uid === firebaseUser.uid ? rawLocalCached : null;
      if (localCached) {
        skipNextSaveRef.current = true;
        suppressBadgeToastRef.current = true;
        const { data: healedLocal } = healProfileForGoogleUser(localCached);
        setStudent(healedLocal);
        hydratedRef.current = true;
        setHydrating(false);
      }

      let initialized = false;
      const unsubProfile = subscribeStudentProfile(
        firebaseUser.uid,
        (cloudProfile) => {
          if (cloudProfile) {
            const nextActivity = cloudProfile.activity?.includes(today)
              ? cloudProfile.activity
              : [...(cloudProfile.activity || []), today];
            skipNextSaveRef.current = true;
            suppressBadgeToastRef.current = true;
            let shouldRepairCloud = false;
            let repairedForCloud: StudentData | null = null;
            setStudent((prev) => {
              // Never wipe an in-progress local timed mock paper when an older cloud snapshot arrives
              const preservedExam =
                cloudProfile.active_exam ??
                (prev && prev.uid === firebaseUser.uid && prev.active_exam ? prev.active_exam : null);
              const { data: healed, healed: wasHealed } = healProfileForGoogleUser({
                ...cloudProfile,
                activity: nextActivity,
                last_visit: today,
                active_exam: preservedExam,
              });
              shouldRepairCloud = wasHealed;
              repairedForCloud = healed;
              saveLocalProfile(firebaseUser.uid, healed);
              return healed;
            });
            if (shouldRepairCloud && repairedForCloud) {
              saveStudentProfileToFirestore(firebaseUser.uid, repairedForCloud).catch(() => {});
            }
            setCloudSynced(true);
          } else if (!initialized) {
            const authName = resolveSignedInDisplayName('', firebaseUser.displayName, firebaseUser.email);
            const rawInitial =
              localCached ||
              (autostart
                ? createDemoStudent(firebaseUser.uid, authName)
                : {
                    ...createBlankStudent(firebaseUser.uid, authName),
                    notice_ok: true,
                  });
            const { data: initial } = healProfileForGoogleUser(rawInitial);
            skipNextSaveRef.current = true;
            suppressBadgeToastRef.current = true;
            saveLocalProfile(firebaseUser.uid, initial);
            setStudent(initial);
            saveStudentProfileToFirestore(firebaseUser.uid, initial)
              .then(() => setCloudSynced(true))
              .catch(() => {});
          }
          initialized = true;
          hydratedRef.current = true;
          setHydrating(false);
        },
        () => {
          hydratedRef.current = true;
          setHydrating(false);
        }
      );

      const unsubReqs = subscribeMyCounsellorRequests(firebaseUser.uid, (items) => {
        setMyRequests(items);
      });

      return () => {
        unsubProfile();
        unsubReqs();
      };
    }

    // Guest / local-first mode: hydrate instantaneously from localStorage, then reconcile with server backup
    setCloudSynced(false);
    const uid = getOrCreateUid();
    const localGuest = loadLocalProfile(uid);
    if (localGuest) {
      const nextActivity = localGuest.activity?.includes(today)
        ? localGuest.activity
        : [...(localGuest.activity || []), today];
      setStudent({
        ...localGuest,
        notice_ok: autostart ? true : localGuest.notice_ok,
        activity: nextActivity,
        last_visit: today,
      });
      hydratedRef.current = true;
      setHydrating(false);
    }

    let active = true;
    api
      .loadProfile(uid)
      .then((res) => {
        if (!active) return;
        if (res.profile) {
          const loaded = res.profile;
          const nextActivity = loaded.activity?.includes(today)
            ? loaded.activity
            : [...(loaded.activity || []), today];
          setStudent((prev) => {
            if (prev && prev.uid === uid && prev.active_exam && !loaded.active_exam) {
              return prev;
            }
            const next: StudentData = {
              ...loaded,
              notice_ok: autostart ? true : loaded.notice_ok,
              activity: nextActivity,
              last_visit: today,
            };
            saveLocalProfile(uid, next);
            return next;
          });
        } else if (!localGuest) {
          if (autostart) {
            const demo = createDemoStudent(uid);
            saveLocalProfile(uid, demo);
            setStudent(demo);
            api.saveProfile(uid, demo).catch(() => {});
          } else {
            const blank = createBlankStudent(uid);
            saveLocalProfile(uid, blank);
            setStudent(blank);
          }
        }
      })
      .catch(() => {
        if (!active || localGuest) return;
        const fallback = autostart ? createDemoStudent(uid) : createBlankStudent(uid);
        saveLocalProfile(uid, fallback);
        setStudent(fallback);
      })
      .finally(() => {
        if (active) {
          hydratedRef.current = true;
          setHydrating(false);
        }
      });

    return () => {
      active = false;
    };
  }, [authReady, firebaseUser]);

  // Local-first immediate persistence + debounced background sync strictly scoped to active identity
  useEffect(() => {
    if (!hydratedRef.current || !student) return;
    if (firebaseUser && student.uid !== firebaseUser.uid) return;
    if (!firebaseUser && student.uid !== getOrCreateUid()) return;

    saveLocalProfile(student.uid, student);
    if (skipNextSaveRef.current) {
      skipNextSaveRef.current = false;
      return;
    }
    if (saveTimer.current) window.clearTimeout(saveTimer.current);
    const snapshot = student;
    const expectedFbUid = firebaseUser?.uid || null;
    saveTimer.current = window.setTimeout(() => {
      if (expectedFbUid) {
        if (snapshot.uid !== expectedFbUid) return;
        api.saveProfile(snapshot.uid, snapshot).catch(() => {});
        saveStudentProfileToFirestore(expectedFbUid, snapshot)
          .then(() => setCloudSynced(true))
          .catch(() => {});
      } else {
        api.saveProfile(snapshot.uid, snapshot).catch(() => {});
      }
    }, 650);
    return () => {
      if (saveTimer.current) window.clearTimeout(saveTimer.current);
    };
  }, [student, firebaseUser]);

  // Ask signed-in users once for their name when Firebase displayName is missing and no custom name is saved
  useEffect(() => {
    if (!firebaseUser || hydrating || !student || !student.notice_ok) return;
    if (student.uid !== firebaseUser.uid) return;
    const flagKey = `madam_shama_name_prompted_v1:${firebaseUser.uid}`;
    if (namePromptCheckedRef.current.has(firebaseUser.uid)) return;
    try {
      if (window.localStorage.getItem(flagKey) === '1') {
        namePromptCheckedRef.current.add(firebaseUser.uid);
        return;
      }
    } catch {
      // Ignore storage errors
    }
    if (
      missingNameUidRef.current === firebaseUser.uid ||
      needsOneTimeNamePrompt(student.displayName, firebaseUser.displayName)
    ) {
      namePromptCheckedRef.current.add(firebaseUser.uid);
      setNamePromptValue(isSampleStudentName(student.displayName) ? '' : student.displayName);
      setNamePromptError('');
      setNamePromptOpen(true);
    } else {
      namePromptCheckedRef.current.add(firebaseUser.uid);
    }
  }, [firebaseUser, hydrating, student]);

  const handleGoogleSignIn = useCallback(async () => {
    setSigningIn(true);
    try {
      const cred = await signInWithPopup(auth, googleProvider);
      notify(`Signed in as ${cred.user.displayName || cred.user.email || 'Google user'}. Cloud sync active.`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Sign-in cancelled.';
      if (!msg.includes('popup-closed-by-user')) {
        notify(`Google Sign-in failed: ${msg}`);
      }
    } finally {
      setSigningIn(false);
    }
  }, [notify]);

  const handleSignOut = useCallback(async () => {
    try {
      await signOut(auth);
      setCloudSynced(false);
      notify('Signed out of Google account. Switched to local guest workspace.');
    } catch {
      notify('Could not sign out right now.');
    }
  }, [notify]);

  const updateStudent = useCallback((updater: (prev: StudentData) => StudentData) => {
    setStudent((prev) => {
      if (!prev) return prev;
      const next = updater(prev);
      const score = computeReadinessScore(next);
      const levelName = getLevelForScore(score.total);
      const evidence = computeEvidenceReadiness(next);
      const today = new Date().toISOString().slice(0, 10);

      // Update readiness_history if readiness changed so Path Explorer trends stay live
      const prevHist = Array.isArray(next.readiness_history) ? [...next.readiness_history] : [];
      const lastPt = prevHist[prevHist.length - 1];
      let nextHist = prevHist;
      if (!lastPt || lastPt.score !== score.total || lastPt.verifiedScore !== evidence.overall) {
        const entry = {
          date: today,
          score: score.total,
          verifiedScore: evidence.overall,
          label: prevHist.length === 0 ? 'Start' : 'Latest',
        };
        if (lastPt && lastPt.date === today) {
          nextHist = [...prevHist.slice(0, -1), entry];
        } else {
          nextHist = [...prevHist, entry].slice(-60);
        }
      }

      const withMetrics: StudentData = {
        ...next,
        level_name: levelName,
        readiness_history: nextHist,
      };
      const badgeEval = evaluateBadges(withMetrics, today);
      return {
        ...withMetrics,
        unlocked_badges: badgeEval.unlockedIds,
        badge_unlock_dates: badgeEval.unlockDates,
      };
    });
  }, []);

  // Celebrate newly unlocked achievement badges outside state updaters
  useEffect(() => {
    if (hydrating || !student) return;
    const evalResult = evaluateBadges(student);
    const currentIds = new Set(evalResult.unlockedIds);
    const prev = seenBadgesRef.current;

    if (!prev || prev.uid !== student.uid || suppressBadgeToastRef.current) {
      seenBadgesRef.current = { uid: student.uid, ids: currentIds };
      suppressBadgeToastRef.current = false;
      return;
    }

    const newlyEarned = evalResult.badges.filter((b) => b.unlocked && !prev.ids.has(b.id));
    seenBadgesRef.current = { uid: student.uid, ids: currentIds };

    if (newlyEarned.length > 0) {
      triggerConfetti();
      const firstTitle = newlyEarned[0].title;
      const suffix = newlyEarned.length > 1 ? ` (+${newlyEarned.length - 1} more)` : '';
      notify(`Badge unlocked: ${firstTitle}${suffix}! View on your Profile.`);
    }
  }, [hydrating, student, triggerConfetti, notify]);

  // Automatically open the Daily Micro-Goal popup when a student enters/logs in today without a micro-goal set
  useEffect(() => {
    if (hydrating || !student || !student.notice_ok) return;
    const promptKey = `${student.uid}:${getTodayIsoDate()}`;
    if (microGoalPromptedUidRef.current === promptKey) return;
    if (shouldShowMicroGoalPopup(student)) {
      microGoalPromptedUidRef.current = promptKey;
      setMicroGoalModalOpen(true);
    } else {
      microGoalPromptedUidRef.current = promptKey;
    }
  }, [hydrating, student]);

  const handleSaveMicroGoal = useCallback(
    (text: string, minutes: number) => {
      const today = getTodayIsoDate();
      updateStudent((prev) => ({
        ...prev,
        daily_micro_goal: {
          date: today,
          text,
          minutes,
          completed: false,
        },
        activity: prev.activity.includes(today) ? prev.activity : [...prev.activity, today],
      }));
      setMicroGoalModalOpen(false);
      notify(`Today's micro-goal locked in (${minutes} min).`);
    },
    [updateStudent, notify]
  );

  const handleSkipMicroGoal = useCallback(() => {
    const today = getTodayIsoDate();
    updateStudent((prev) => ({
      ...prev,
      daily_micro_goal: {
        date: today,
        text: '',
        minutes: 15,
        completed: false,
        skipped: true,
      },
    }));
    setMicroGoalModalOpen(false);
  }, [updateStudent]);

  const handleToggleMicroGoalComplete = useCallback(() => {
    if (!student?.daily_micro_goal || student.daily_micro_goal.skipped) return;
    const today = getTodayIsoDate();
    const willComplete = !student.daily_micro_goal.completed;
    updateStudent((prev) => {
      const cur = prev.daily_micro_goal;
      if (!cur) return prev;
      const prevCount = Number(prev.micro_goals_completed || 0);
      return {
        ...prev,
        daily_micro_goal: {
          ...cur,
          completed: willComplete,
          completedAt: willComplete ? new Date().toISOString() : undefined,
        },
        micro_goals_completed: willComplete ? prevCount + 1 : Math.max(0, prevCount - 1),
        activity: prev.activity.includes(today) ? prev.activity : [...prev.activity, today],
      };
    });
    if (willComplete) {
      triggerConfetti();
      notify('Daily micro-goal completed! Great consistency today.');
    }
  }, [student, updateStudent, triggerConfetti, notify]);

  const handleLoadDemo = useCallback((consentOverride?: ConsentRecord) => {
    if (!student) return;
    const preferredName = firebaseUser
      ? resolveSignedInDisplayName(student.displayName, firebaseUser.displayName, firebaseUser.email)
      : !isSampleStudentName(student.displayName)
        ? student.displayName
        : undefined;
    const demo = createDemoStudent(student.uid, preferredName);
    if (consentOverride ?? student.consent) {
      demo.consent = consentOverride ?? student.consent;
    }
    skipNextSaveRef.current = true;
    suppressBadgeToastRef.current = true;
    setStudent(demo);
    api.saveProfile(demo.uid, demo).catch(() => {});
    if (firebaseUser) {
      saveStudentProfileToFirestore(firebaseUser.uid, demo).catch(() => {});
    }
    notify('Loaded college sample roadmap (Junior Data Analyst with 7 paths & trends).');
  }, [student, firebaseUser, notify]);

  const handleLoadHighSchoolDemo = useCallback((consentOverride?: ConsentRecord) => {
    if (!student) return;
    const preferredName = firebaseUser
      ? resolveSignedInDisplayName(student.displayName, firebaseUser.displayName, firebaseUser.email)
      : !isSampleStudentName(student.displayName)
        ? student.displayName
        : undefined;
    const hs = createHighSchoolStarterStudent(student.uid, preferredName);
    if (consentOverride ?? student.consent) {
      hs.consent = consentOverride ?? student.consent;
    }
    skipNextSaveRef.current = true;
    suppressBadgeToastRef.current = true;
    setStudent(hs);
    api.saveProfile(hs.uid, hs).catch(() => {});
    if (firebaseUser) {
      saveStudentProfileToFirestore(firebaseUser.uid, hs).catch(() => {});
    }
    notify('Loaded High School starter (Physics, Chemistry & Maths syllabus ready).');
  }, [student, firebaseUser, notify]);

  const handleResetFresh = useCallback(() => {
    if (!student) return;
    const preferredName = firebaseUser
      ? resolveSignedInDisplayName(student.displayName, firebaseUser.displayName, firebaseUser.email)
      : !isSampleStudentName(student.displayName)
        ? student.displayName
        : 'Student';
    const fresh = createBlankStudent(student.uid, preferredName);
    fresh.notice_ok = true;
    if (student.consent) {
      fresh.consent = student.consent;
    }
    skipNextSaveRef.current = true;
    suppressBadgeToastRef.current = true;
    setStudent(fresh);
    api.saveProfile(fresh.uid, fresh).catch(() => {});
    if (firebaseUser) {
      saveStudentProfileToFirestore(firebaseUser.uid, fresh).catch(() => {});
    }
    setMode('coach');
    notify('Started a fresh student profile.');
  }, [student, firebaseUser, notify]);

  const handleExportMyData = useCallback(() => {
    if (!student) return;
    try {
      const payload = buildStudentDataExport(student);
      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      const safeName = (student.displayName || 'student').toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 40) || 'student';
      a.href = url;
      a.download = `madam-shama-data-${safeName}-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      notify('Downloaded a portable JSON copy of your saved data.');
    } catch {
      notify('Could not export your data right now. Please try again.');
    }
  }, [student, notify]);

  const handleDeleteAllData = useCallback(async () => {
    if (!student) return;
    let failedCount = 0;
    try {
      await api.deleteProfile(student.uid);
    } catch {
      // Continue erasing cloud and local data even if the backend cache is unreachable
    }
    if (firebaseUser) {
      const results = await Promise.allSettled([
        deleteStudentProfileFromFirestore(firebaseUser.uid),
        deleteAllMyCounsellorRequests(firebaseUser.uid),
        deleteAllMyPathAudits(firebaseUser.uid),
        leavePeerStudyRoom(firebaseUser.uid),
      ]);
      failedCount = results.filter((r) => r.status === 'rejected').length;
    }
    clearLocalProfile(student.uid);
    const fresh = createBlankStudent(student.uid, firebaseUser?.displayName || 'Student');
    suppressBadgeToastRef.current = true;
    setGateAgeBracket(null);
    setGateGuardianOk(false);
    setGatePrivacyOk(false);
    setGateTermsOk(false);
    setGateError('');
    setStudent(fresh);
    setConfirmDelete(false);
    setSettingsOpen(false);
    setMobileNavOpen(false);
    setLegalModalTab(null);
    setMode('coach');
    if (failedCount > 0) {
      notify(
        'Local data erased, but some cloud items could not be deleted right now. Please sign in again and retry or email sarkarmadhu1206@gmail.com.'
      );
    } else {
      notify('Consent withdrawn and all saved profile data, requests, audits & local cache erased.');
    }
  }, [student, firebaseUser, notify]);

  const handleSelectGoal = useCallback(
    async (title: string, options?: { stayInExplorer?: boolean; pathHint?: ExploredPath | null }) => {
      if (!student) return;
      if (student.active_exam) {
        notify('Finish or submit your active timed mock paper before switching goals.');
        return;
      }

      const skillsContext =
        student.explorer_profile.skills ||
        student.skills ||
        `${student.explorer_profile.qualification} ${student.explorer_profile.interests}`.trim() ||
        'Starting out; needs structured fundamentals.';

      const matchedPath =
        options?.pathHint ||
        student.explorer?.paths.find((p) => p.title.toLowerCase() === title.toLowerCase()) ||
        null;

      const fallbackRoadmap = buildFallbackRoadmapData(title, skillsContext, matchedPath);
      const today = new Date().toISOString().slice(0, 10);

      updateStudent((prev) => {
        const pastGoals =
          prev.role && prev.role !== title
            ? [
                ...prev.past_goals,
                {
                  goal: prev.role,
                  until: today,
                  mock_scores: prev.mock_scores,
                  quiz_scores: prev.quiz_scores,
                  interview_scores: prev.interview_scores,
                  projects: prev.skill_projects_completed,
                  level: prev.level_name,
                },
              ]
            : prev.past_goals;

        return {
          ...prev,
          step: 'coach_mode',
          role: title,
          skills: skillsContext,
          roadmap_data: fallbackRoadmap,
          topics: fallbackRoadmap.topics?.length ? fallbackRoadmap.topics : [],
          exam_duration: fallbackRoadmap.exam_duration_minutes || 60,
          assessment: null,
          skill_checks: [],
          interview_scores: [],
          interview_runs: [],
          quiz_scores: [],
          mock_scores: [],
          topic_stats: {},
          skill_projects_completed: 0,
          done: {},
          syllabi: [],
          subject_papers: {},
          past_goals: pastGoals,
          messages: [
            ...prev.messages,
            {
              id: `goal-${Date.now()}`,
              role: 'assistant',
              content: `Your target goal is now **${title}**. ${
                fallbackRoadmap.summary || 'Your Skill-Gap Roadmap is ready in Path Explorer and Study Plan.'
              }`,
            },
          ],
        };
      });

      if (!options?.stayInExplorer) {
        setMode('skillcheck');
      }
      notify(`Goal updated to "${title}". Local-first Skill-Gap Roadmap generated (0 AI quota used).`);
    },
    [student, notify, updateStudent]
  );

  const handleOpenMyReplies = async () => {
    if (!student) return;
    setShowRepliesModal(true);
    try {
      const res = await api.getMyHelpRequests(student.uid);
      setMyRequests(res.requests || []);
    } catch {
      setMyRequests([]);
    }
  };

  const handleSendQuickCounsellor = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!student || !counsellorText.trim()) return;
    setSendingHelp(true);
    try {
      await api.sendHelpRequest({
        uid: student.uid,
        studentName: student.displayName || 'Student',
        category: 'counsellor',
        pathTitle: student.role || undefined,
        message: counsellorText.trim(),
      });
      if (firebaseUser) {
        await createCounsellorRequestInFirestore({
          uid: firebaseUser.uid,
          studentName: student.displayName || firebaseUser.displayName || 'Student',
          category: 'counsellor',
          pathTitle: student.role || undefined,
          message: counsellorText.trim(),
        });
      }
      setCounsellorText('');
      setCounsellorOpen(false);
      notify('Help request sent to the Mentor Dashboard. A counsellor can reply there.');
    } catch (err) {
      notify(err instanceof ApiError ? err.message : 'Could not send request.');
    } finally {
      setSendingHelp(false);
    }
  };

  const navigateTo = useCallback((nextMode: AppMode) => {
    setMode(nextMode);
    setMobileNavOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  if (hydrating || !student) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F8FAFC] text-slate-600">
        <div className="flex items-center gap-2.5 text-sm">
          <Loader2 className="h-4 w-4 animate-spin text-teal-700" />
          Loading Madam Shama workspace…
        </div>
      </div>
    );
  }

  // First-visit honest privacy, age & minor/guardian consent gate (DPDP-aligned)
  if (!student.notice_ok) {
    const consentReady = isConsentComplete({
      privacyAccepted: gatePrivacyOk,
      termsAccepted: gateTermsOk,
      ageBracket: gateAgeBracket,
      guardianConfirmed: gateGuardianOk,
    });

    const buildConsentRecord = (): ConsentRecord => ({
      version: PRIVACY_NOTICE_VERSION,
      privacy_accepted: true,
      terms_accepted: true,
      age_bracket: gateAgeBracket || 'adult_18_plus',
      guardian_consent_confirmed: gateAgeBracket === 'minor_under_18' ? gateGuardianOk : false,
      accepted_at: new Date().toISOString(),
    });

    const requireConsentOrWarn = (): boolean => {
      if (!consentReady) {
        setGateError(
          gateAgeBracket === 'minor_under_18' && !gateGuardianOk
            ? 'Please ask a parent or legal guardian to confirm consent before continuing.'
            : 'Please select your age group and accept the Privacy Notice and Terms to continue.'
        );
        return false;
      }
      setGateError('');
      return true;
    };

    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F8FAFC] px-4 py-10">
        <div className="w-full max-w-2xl rounded-xl border border-slate-200 bg-white p-6 sm:p-8">
          <div className="flex items-center gap-2 text-xs font-medium text-teal-700">
            <ShieldCheck className="h-4 w-4" aria-hidden="true" />
            Before you begin
          </div>
          <h1 className="mt-2 text-2xl font-semibold tracking-tight text-slate-900">
            Madam Shama — Career &amp; Exam Coach
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-slate-600">
            Explore realistic career paths, check your verified skill readiness, practise timed mock exams and voice
            interviews, and connect with human career counsellors when you need real judgement.
          </p>

          <div className="mt-5 space-y-2.5 rounded-lg border border-slate-200 bg-slate-50 p-4 text-xs leading-relaxed text-slate-700">
            <div>
              <strong className="text-slate-900">Honest AI limits:</strong> Madam Shama uses Google Gemini with optional
              Google Search grounding. She cannot guarantee jobs, exam ranks, or salaries—always confirm eligibility and
              deadlines on official portals.
            </div>
            <div>
              <strong className="text-slate-900">Privacy &amp; sensitive data:</strong> Never enter Aadhaar, PAN, phone
              numbers, bank details, or home addresses into AI chat. You can export or erase all saved data anytime.
            </div>
            <div className="flex flex-wrap gap-x-3 gap-y-1 pt-1 text-[11px]">
              <button
                type="button"
                onClick={() => setLegalModalTab('privacy')}
                className="font-medium text-teal-700 hover:underline"
              >
                Read Privacy Notice (DPDP)
              </button>
              <button
                type="button"
                onClick={() => setLegalModalTab('terms')}
                className="font-medium text-teal-700 hover:underline"
              >
                Read Terms &amp; Disclaimers
              </button>
              <button
                type="button"
                onClick={() => setLegalModalTab('rights')}
                className="font-medium text-teal-700 hover:underline"
              >
                Grievance Contact
              </button>
            </div>
          </div>

          {/* Age Band & Minor / Guardian Consent */}
          <fieldset className="mt-5 space-y-3 rounded-lg border border-slate-200 p-4">
            <legend className="px-1 text-xs font-semibold text-slate-900">Age check &amp; consent</legend>
            <div className="grid gap-2 sm:grid-cols-2">
              <button
                type="button"
                aria-pressed={gateAgeBracket === 'adult_18_plus'}
                onClick={() => {
                  setGateAgeBracket('adult_18_plus');
                  setGateGuardianOk(false);
                  setGateError('');
                }}
                className={`rounded-lg border px-3.5 py-2.5 text-left text-xs font-medium transition-colors ${
                  gateAgeBracket === 'adult_18_plus'
                    ? 'border-teal-700 bg-teal-50 text-teal-900'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                I am 18 years or older
              </button>
              <button
                type="button"
                aria-pressed={gateAgeBracket === 'minor_under_18'}
                onClick={() => {
                  setGateAgeBracket('minor_under_18');
                  setGateError('');
                }}
                className={`rounded-lg border px-3.5 py-2.5 text-left text-xs font-medium transition-colors ${
                  gateAgeBracket === 'minor_under_18'
                    ? 'border-teal-700 bg-teal-50 text-teal-900'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                I am under 18 (e.g. Grades 9–12)
              </button>
            </div>

            {gateAgeBracket === 'minor_under_18' && (
              <label className="flex cursor-pointer items-start gap-2.5 rounded-md border border-amber-200 bg-amber-50/70 p-3 text-xs text-amber-950">
                <input
                  type="checkbox"
                  checked={gateGuardianOk}
                  onChange={(e) => {
                    setGateGuardianOk(e.target.checked);
                    setGateError('');
                  }}
                  className="mt-0.5 h-3.5 w-3.5 rounded border-amber-400 accent-teal-700"
                />
                <span>
                  <strong>Parent / Legal Guardian Consent:</strong> My parent or legal guardian has reviewed the{' '}
                  <button
                    type="button"
                    onClick={() => setLegalModalTab('privacy')}
                    className="font-semibold text-teal-800 underline"
                  >
                    Privacy Notice
                  </button>{' '}
                  and consents to my using this educational tool (zero ads, no behavioural tracking).
                </span>
              </label>
            )}

            <label className="flex cursor-pointer items-start gap-2.5 text-xs text-slate-700">
              <input
                type="checkbox"
                checked={gatePrivacyOk}
                onChange={(e) => {
                  setGatePrivacyOk(e.target.checked);
                  setGateError('');
                }}
                className="mt-0.5 h-3.5 w-3.5 rounded border-slate-300 accent-teal-700"
              />
              <span>
                I acknowledge the{' '}
                <button
                  type="button"
                  onClick={() => setLegalModalTab('privacy')}
                  className="font-medium text-teal-700 underline"
                >
                  Privacy Notice (DPDP Act, 2023 aligned)
                </button>{' '}
                describing data storage and external Google Gemini AI processing.
              </span>
            </label>

            <label className="flex cursor-pointer items-start gap-2.5 text-xs text-slate-700">
              <input
                type="checkbox"
                checked={gateTermsOk}
                onChange={(e) => {
                  setGateTermsOk(e.target.checked);
                  setGateError('');
                }}
                className="mt-0.5 h-3.5 w-3.5 rounded border-slate-300 accent-teal-700"
              />
              <span>
                I accept the{' '}
                <button
                  type="button"
                  onClick={() => setLegalModalTab('terms')}
                  className="font-medium text-teal-700 underline"
                >
                  Terms &amp; AI Limits
                </button>{' '}
                and understand this tool gives educational guidance only (no guarantees).
              </span>
            </label>
          </fieldset>

          {gateError && (
            <p role="alert" className="mt-3 text-xs font-medium text-rose-700">
              {gateError}
            </p>
          )}

          <div className="mt-6 flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => {
                if (!requireConsentOrWarn()) return;
                updateStudent((prev) => ({ ...prev, consent: buildConsentRecord() }));
                void handleGoogleSignIn();
              }}
              disabled={signingIn}
              className={`inline-flex items-center gap-2 rounded-lg px-5 py-2.5 text-sm font-medium text-white transition-colors ${
                consentReady ? 'bg-teal-700 hover:bg-teal-800' : 'bg-slate-400 hover:bg-slate-500'
              } disabled:opacity-60`}
            >
              {signingIn ? <Loader2 className="h-4 w-4 animate-spin" /> : <LogIn className="h-4 w-4" />}
              Sign in with Google
            </button>
            <button
              type="button"
              onClick={() => {
                if (!requireConsentOrWarn()) return;
                updateStudent((prev) => ({ ...prev, notice_ok: true, consent: buildConsentRecord() }));
              }}
              className="rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-slate-800 hover:bg-slate-50"
            >
              Continue as guest
            </button>
            <button
              type="button"
              onClick={() => {
                if (!requireConsentOrWarn()) return;
                handleLoadDemo(buildConsentRecord());
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-slate-800 hover:bg-slate-50"
            >
              <Sparkles className="h-4 w-4 text-teal-700" />
              College demo profile
            </button>
            <button
              type="button"
              onClick={() => {
                if (!requireConsentOrWarn()) return;
                handleLoadHighSchoolDemo(buildConsentRecord());
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-teal-200 bg-teal-50 px-4 py-2.5 text-sm font-medium text-teal-800 hover:bg-teal-100"
            >
              High School starter (Grades 9–12)
            </button>
          </div>
        </div>

        {legalModalTab && (
          <PrivacyAndTermsModal
            initialTab={legalModalTab}
            onClose={() => setLegalModalTab(null)}
          />
        )}
      </div>
    );
  }

  const readinessScore = computeReadinessScore(student).total;
  const levelName = getLevelForScore(readinessScore);
  const divisionMeta = getDivisionMeta(classifyReadinessDivision(student).activeId);
  const streak = getStreakDays(student.activity);
  const badgeSummary = evaluateBadges(student);

  const sidebarContent = (
    <div className="flex h-full flex-col bg-white">
      {/* Brand header */}
      <div className="flex items-center justify-between border-b border-slate-200 px-4 py-4">
        <button
          type="button"
          onClick={() => navigateTo('coach')}
          className="flex items-center gap-2.5 text-left"
        >
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-teal-700 text-xs font-semibold text-white">
            MS
          </div>
          <div className="min-w-0">
            <div className="truncate text-sm font-semibold tracking-tight text-slate-900">Madam Shama</div>
            <div className="truncate text-[11px] text-slate-500">Career & Exam Coach</div>
          </div>
        </button>
        <button
          type="button"
          onClick={() => setMobileNavOpen(false)}
          className="rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 lg:hidden"
          aria-label="Close navigation"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      {/* Compact readiness & profile badges summary */}
      <div className="border-b border-slate-200 px-4 py-3.5">
        <div className="flex items-baseline justify-between gap-2">
          <span className="truncate text-xs font-medium text-slate-900">
            {formatCleanGoalTagline(student.role, student.explorer_profile?.qualification) || 'No goal selected yet'}
          </span>
          <span className="font-mono-num shrink-0 text-xs font-semibold text-teal-700">
            {readinessScore}%
          </span>
        </div>
        <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
          <div
            className="h-full rounded-full bg-teal-700 transition-all duration-300"
            style={{ width: `${Math.min(100, Math.max(0, readinessScore))}%` }}
          />
        </div>
        <div className="mt-1.5 flex items-center justify-between text-[11px] text-slate-500">
          <span className="truncate font-medium text-slate-700" title={`${divisionMeta.label} · ${levelName}`}>
            {divisionMeta.shortLabel}
          </span>
          <span className="font-mono-num shrink-0">
            {streak}d streak
          </span>
        </div>
        <button
          type="button"
          onClick={() => navigateTo('progress')}
          className="mt-2.5 flex w-full items-center justify-between rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-[11px] font-medium text-slate-700 transition-colors hover:border-teal-300 hover:bg-teal-50/50 hover:text-teal-800"
        >
          <span className="inline-flex items-center gap-1.5">
            <Award className="h-3.5 w-3.5 text-teal-700" aria-hidden="true" />
            <span className="font-mono-num font-semibold text-slate-900">
              {badgeSummary.unlockedCount}/{badgeSummary.totalCount}
            </span>
            <span>badges</span>
          </span>
          <span className="text-[10px] text-teal-700">View profile</span>
        </button>
      </div>

      {/* Navigation groups */}
      <nav className="flex-1 overflow-y-auto px-3 py-3" aria-label="Workspace modes">
        <div className="space-y-4">
          {NAV_GROUPS.map((group) => (
            <div key={group.label}>
              <div className="px-2 pb-1 text-[11px] font-medium text-slate-400">{group.label}</div>
              <div className="space-y-0.5">
                {group.items.map((item) => {
                  const Icon = item.icon;
                  const active = mode === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => navigateTo(item.id)}
                      className={`flex w-full items-center gap-2.5 whitespace-nowrap rounded-lg px-2.5 py-2 text-left text-[13px] font-medium transition-colors ${
                        active
                          ? 'bg-teal-50 text-teal-800'
                          : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                      }`}
                    >
                      <Icon className={`h-4 w-4 shrink-0 ${active ? 'text-teal-700' : 'text-slate-400'}`} />
                      <span className="truncate">{item.label}</span>
                      {item.id === 'mock' && student.active_exam && (
                        <span className="ml-auto text-[10px] font-semibold text-amber-700">LIVE</span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      </nav>

      {/* Collapsible Account & Firebase Cloud Sync footer */}
      <div className="border-t border-slate-200 px-3 py-2.5">
        {firebaseUser ? (
          <div className="mb-2 space-y-2 rounded-lg border border-slate-200 bg-slate-50 p-2.5">
            <div className="flex items-center gap-2.5">
              {firebaseUser.photoURL ? (
                <img
                  src={firebaseUser.photoURL}
                  alt={firebaseUser.displayName || student.displayName}
                  referrerPolicy="no-referrer"
                  className="h-8 w-8 shrink-0 rounded-full object-cover ring-1 ring-slate-200"
                />
              ) : (
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-teal-700 text-xs font-semibold text-white">
                  {(firebaseUser.displayName || student.displayName || firebaseUser.email || 'S')
                    .trim()
                    .charAt(0)
                    .toUpperCase()}
                </div>
              )}
              <div className="min-w-0 flex-1">
                <div className="truncate text-xs font-semibold text-slate-900">
                  {firebaseUser.displayName || student.displayName}
                </div>
                {firebaseUser.email && (
                  <div className="truncate text-[10px] text-slate-500" title={firebaseUser.email}>
                    {firebaseUser.email}
                  </div>
                )}
              </div>
            </div>
            <div className="flex items-center justify-between gap-2 border-t border-slate-200/80 pt-1.5">
              <div className="flex items-center gap-1 text-[10px] text-teal-700">
                <Cloud className="h-3 w-3 shrink-0" aria-hidden="true" />
                <span>{cloudSynced ? 'Firestore synced' : 'Syncing…'}</span>
              </div>
              <button
                type="button"
                onClick={handleSignOut}
                className="inline-flex shrink-0 items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-100 hover:text-slate-900"
              >
                <LogOut className="h-3 w-3" aria-hidden="true" />
                Sign out
              </button>
            </div>
          </div>
        ) : (
          <div className="mb-2 space-y-1.5">
            <div className="px-1 text-[10px] text-slate-500">Guest mode · Saved on this device</div>
            <button
              type="button"
              onClick={handleGoogleSignIn}
              disabled={signingIn}
              className="flex w-full items-center justify-center gap-2 whitespace-nowrap rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-800 hover:bg-slate-50 disabled:opacity-60"
            >
              {signingIn ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <LogIn className="h-3.5 w-3.5 text-teal-700" />}
              Sign in with Google
            </button>
          </div>
        )}

        <button
          type="button"
          onClick={() => setSettingsOpen((v) => !v)}
          className="flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
        >
          <span className="flex items-center gap-2">
            <SlidersHorizontal className="h-3.5 w-3.5 text-slate-400" />
            Account & Preferences
          </span>
          {settingsOpen ? <ChevronDown className="h-3.5 w-3.5 text-slate-400" /> : <ChevronUp className="h-3.5 w-3.5 text-slate-400" />}
        </button>

        {settingsOpen && (
          <div className="mt-2 space-y-2.5 rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs">
            <div>
              <label className="block text-[11px] font-medium text-slate-600">Student name</label>
              <input
                type="text"
                value={student.displayName}
                onChange={(e) => updateStudent((prev) => ({ ...prev, displayName: e.target.value }))}
                className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-teal-600 focus:outline-none"
                placeholder="Your name"
              />
            </div>

            <div>
              <label className="block text-[11px] font-medium text-slate-600">Coach reply language</label>
              <select
                value={replyLanguage}
                onChange={(e) => setReplyLanguage(e.target.value)}
                className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2 py-1.5 text-xs text-slate-900 focus:border-teal-600 focus:outline-none"
              >
                {LANGUAGES.map((lang) => (
                  <option key={lang} value={lang}>
                    {lang}
                  </option>
                ))}
              </select>
            </div>

            <label className="flex cursor-pointer items-center justify-between gap-2 pt-0.5 text-slate-700">
              <span>Read replies aloud</span>
              <input
                type="checkbox"
                checked={readAloud}
                onChange={(e) => setReadAloud(e.target.checked)}
                className="h-3.5 w-3.5 rounded border-slate-300 text-teal-700 focus:ring-teal-600"
              />
            </label>

            <div className="space-y-1.5 border-t border-slate-200 pt-2">
              <button
                type="button"
                onClick={handleOpenMyReplies}
                className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-left font-medium text-slate-700 hover:bg-slate-100"
              >
                View counsellor replies
              </button>
              <button
                type="button"
                onClick={() => handleLoadHighSchoolDemo()}
                className="w-full rounded-md border border-teal-200 bg-teal-50 px-2.5 py-1.5 text-left font-medium text-teal-800 hover:bg-teal-100"
              >
                Load High School starter (Grades 9–12)
              </button>
              <button
                type="button"
                onClick={() => handleLoadDemo()}
                className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-left font-medium text-slate-700 hover:bg-slate-100"
              >
                Load college demo profile
              </button>
              <button
                type="button"
                onClick={handleResetFresh}
                className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-left font-medium text-slate-700 hover:bg-slate-100"
              >
                Start fresh profile
              </button>
              <button
                type="button"
                onClick={handleExportMyData}
                className="flex w-full items-center gap-1.5 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-left font-medium text-slate-700 hover:bg-slate-100"
              >
                <Download className="h-3.5 w-3.5 text-teal-700" aria-hidden="true" />
                Export my data (JSON)
              </button>
              <button
                type="button"
                onClick={() => setLegalModalTab('privacy')}
                className="flex w-full items-center gap-1.5 rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-left font-medium text-slate-700 hover:bg-slate-100"
              >
                <ShieldCheck className="h-3.5 w-3.5 text-teal-700" aria-hidden="true" />
                Privacy, Terms &amp; Grievance
              </button>

              {!confirmDelete ? (
                <button
                  type="button"
                  onClick={() => setConfirmDelete(true)}
                  className="flex w-full items-center gap-1.5 rounded-md px-2.5 py-1.5 text-left font-medium text-rose-700 hover:bg-rose-50"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Delete my saved data
                </button>
              ) : (
                <div className="rounded-md border border-rose-200 bg-rose-50 p-2">
                  <div className="text-[11px] text-rose-800">Permanently erase saved progress?</div>
                  <div className="mt-1.5 flex gap-1.5">
                    <button
                      type="button"
                      onClick={handleDeleteAllData}
                      className="rounded bg-rose-700 px-2.5 py-1 text-[11px] font-medium text-white hover:bg-rose-800"
                    >
                      Confirm delete
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDelete(false)}
                      className="rounded border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-slate-900">
      {/* Desktop fixed left sidebar */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-[260px] border-r border-slate-200 bg-white lg:block">
        {sidebarContent}
      </aside>

      {/* Mobile slide-over drawer */}
      {mobileNavOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-slate-900/40"
            onClick={() => setMobileNavOpen(false)}
            aria-hidden="true"
          />
          <div className="relative z-10 w-[272px] max-w-[85vw] border-r border-slate-200 bg-white shadow-xl">
            {sidebarContent}
          </div>
        </div>
      )}

      {/* Main content area */}
      <div className="flex min-h-screen min-w-0 flex-col overflow-x-clip lg:pl-[260px]">
        {/* Top utility bar */}
        <header className="sticky top-0 z-20 flex h-14 items-center justify-between gap-3 border-b border-slate-200 bg-white/95 px-4 backdrop-blur sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-50 lg:hidden"
              aria-label="Open menu"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="flex min-w-0 items-center gap-2 text-sm">
              <span className="hidden text-slate-400 sm:inline">Madam Shama</span>
              <span className="hidden text-slate-300 sm:inline">/</span>
              <span className="truncate font-semibold text-slate-900">{MODE_LABELS[mode]}</span>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            {mode !== 'mentor' && (
              <button
                type="button"
                onClick={() => setCounsellorOpen(true)}
                className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-50"
              >
                <MessageSquareHeart className="h-3.5 w-3.5 text-teal-700" />
                Talk to a counsellor
              </button>
            )}
          </div>
        </header>

        {/* Sticky global rate-limit & retry notification banner */}
        <ApiRateLimitBanner onNavigate={navigateTo} />

        {/* Active mode view */}
        <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-6 sm:px-6 lg:px-8">
          {mode !== 'mentor' && (
            <DailyMicroGoalBar
              student={student}
              onToggleComplete={handleToggleMicroGoalComplete}
              onOpenEdit={() => setMicroGoalModalOpen(true)}
            />
          )}

          {mode === 'coach' && (
            <CoachView
              student={student}
              googleDisplayName={firebaseUser?.displayName || ''}
              onUpdateStudent={updateStudent}
              onNavigate={navigateTo}
              onLoadDemo={() => handleLoadDemo()}
              onLoadHighSchoolDemo={() => handleLoadHighSchoolDemo()}
              replyLanguage={replyLanguage}
              readAloud={readAloud}
            />
          )}

          <Suspense
            fallback={
              <div className="flex items-center justify-center rounded-xl border border-slate-200 bg-white py-16 text-sm text-slate-500">
                <Loader2 className="mr-2 h-4 w-4 animate-spin text-teal-700" aria-hidden="true" />
                Loading view…
              </div>
            }
          >
            {mode === 'explorer' && (
              <PathExplorerView
                student={student}
                isFirebaseSignedIn={Boolean(firebaseUser)}
                onUpdateStudent={updateStudent}
                onSelectGoal={handleSelectGoal}
                onNavigate={navigateTo}
                onNotify={notify}
              />
            )}

            {mode === 'skillcheck' && (
              <SkillsCheckView
                student={student}
                onUpdateStudent={updateStudent}
                onNavigate={navigateTo}
                onNotify={notify}
              />
            )}

            {mode === 'syllabus' && (
              <SyllabusView
                student={student}
                onUpdateStudent={updateStudent}
                onNavigate={navigateTo}
                onNotify={notify}
              />
            )}

            {mode === 'mock' && (
              <MockPaperView
                student={student}
                onUpdateStudent={updateStudent}
                onNavigate={navigateTo}
                onNotify={notify}
              />
            )}

            {mode === 'quiz' && (
              <RapidQuizView
                student={student}
                onUpdateStudent={updateStudent}
                onNavigate={navigateTo}
                onNotify={notify}
                externalQuiz={externalQuiz}
                onClearExternalQuiz={() => setExternalQuiz(null)}
              />
            )}

            {mode === 'interview' && (
              <VoiceInterviewView
                student={student}
                onUpdateStudent={updateStudent}
                onNavigate={navigateTo}
                onNotify={notify}
                readAloud={readAloud}
              />
            )}

            {mode === 'doubt' && (
              <DoubtSolverView
                student={student}
                onUpdateStudent={updateStudent}
                onNavigate={navigateTo}
                onNotify={notify}
              />
            )}

            {mode === 'notes' && (
              <NotesFlashcardStudioView
                student={student}
                onUpdateStudent={updateStudent}
                onNavigate={navigateTo}
                onNotify={notify}
              />
            )}

            {mode === 'skills' && (
              <SkillBuilderView
                student={student}
                onUpdateStudent={updateStudent}
                onNavigate={navigateTo}
                onNotify={notify}
              />
            )}

            {mode === 'plan' && (
              <StudyPlanView
                student={student}
                onUpdateStudent={updateStudent}
                onNavigate={navigateTo}
                onNotify={notify}
              />
            )}

            {mode === 'library' && (
              <LibraryView
                student={student}
                onUpdateStudent={updateStudent}
                onNavigate={navigateTo}
                onNotify={notify}
                onLaunchQuiz={(qs) => {
                  setExternalQuiz(qs);
                  navigateTo('quiz');
                }}
              />
            )}

            {mode === 'progress' && (
              <ProgressView
                student={student}
                onUpdateStudent={updateStudent}
                onNavigate={navigateTo}
                onNotify={notify}
              />
            )}

            {mode === 'rooms' && (
              <PeerRoomsView
                student={student}
                firebaseUser={firebaseUser}
                signingIn={signingIn}
                onGoogleSignIn={handleGoogleSignIn}
                onNavigate={navigateTo}
                onNotify={notify}
              />
            )}

            {mode === 'mentor' && (
              <MentorDashboardView
                mentorToken={mentorToken}
                onSetMentorToken={setMentorToken}
                onNotify={notify}
              />
            )}
          </Suspense>
        </main>

        {/* Quiet DPDP & Legal Transparency Footer */}
        <footer className="border-t border-slate-200 bg-white/70 px-4 py-3 text-[11px] text-slate-500 sm:px-6 lg:px-8">
          <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-2">
            <span>Educational guidance only — no job, rank, or salary guarantees. Never share Aadhaar, PAN, or bank details in chat.</span>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <button
                type="button"
                onClick={() => setLegalModalTab('privacy')}
                className="hover:text-teal-700 hover:underline"
              >
                Privacy (DPDP)
              </button>
              <button
                type="button"
                onClick={() => setLegalModalTab('terms')}
                className="hover:text-teal-700 hover:underline"
              >
                Terms &amp; Limits
              </button>
              <button
                type="button"
                onClick={() => setLegalModalTab('rights')}
                className="hover:text-teal-700 hover:underline"
              >
                Grievance &amp; Data Rights
              </button>
            </div>
          </div>
        </footer>
      </div>

      {/* Quick Talk to a Counsellor Modal */}
      {counsellorOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
          <div className="w-full max-w-lg rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-lg font-semibold text-slate-900">Talk to a human career counsellor</h2>
                <p className="mt-1 text-xs text-slate-600">
                  Your message is sent directly to the Mentor Dashboard so a real mentor can review your options and reply.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setCounsellorOpen(false)}
                className="rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                aria-label="Close modal"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSendQuickCounsellor} className="mt-4 space-y-3">
              <textarea
                rows={4}
                value={counsellorText}
                onChange={(e) => setCounsellorText(e.target.value)}
                placeholder="Describe what you are deciding between, any constraints, or which path you want a counsellor to double-check..."
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-teal-600 focus:outline-none"
                required
              />
              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setCounsellorOpen(false)}
                  className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={sendingHelp || !counsellorText.trim()}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-4 py-2 text-xs font-medium text-white hover:bg-teal-800 disabled:opacity-50"
                >
                  {sendingHelp && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  Send to Mentor Dashboard
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* My Counsellor Replies Modal */}
      {showRepliesModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
          <div className="max-h-[80vh] w-full max-w-lg overflow-y-auto rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-lg font-semibold text-slate-900">Your Counsellor Requests & Replies</h2>
                <p className="mt-1 text-xs text-slate-600">
                  Replies from mentors in the Mentor Dashboard appear here.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowRepliesModal(false)}
                className="rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                aria-label="Close replies"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 space-y-3">
              {myRequests.length === 0 ? (
                <p className="rounded-lg border border-slate-200 bg-slate-50 p-4 text-xs text-slate-600">
                  You haven&apos;t sent any counsellor requests yet. Use &ldquo;Talk to a counsellor&rdquo; anytime you want human review.
                </p>
              ) : (
                myRequests.map((req) => (
                  <div key={req.id} className="rounded-lg border border-slate-200 p-3.5 text-xs">
                    <div className="flex items-center justify-between text-slate-500">
                      <span className="font-medium text-slate-800">{req.pathTitle || 'General counselling'}</span>
                      <span>{req.time}</span>
                    </div>
                    <p className="mt-1.5 text-slate-700">{req.message}</p>
                    {req.reply ? (
                      <div className="mt-2.5 rounded-md border border-teal-200 bg-teal-50 p-2.5 text-teal-900">
                        <div className="font-semibold">Counsellor reply ({req.repliedAt || 'recent'}):</div>
                        <p className="mt-1 whitespace-pre-wrap">{req.reply}</p>
                      </div>
                    ) : (
                      <div className="mt-2 text-[11px] text-amber-700">Awaiting counsellor review</div>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* Daily Micro-Goal Login Popup */}
      <MicroGoalModal
        open={microGoalModalOpen}
        student={student}
        initialGoal={
          student.daily_micro_goal && student.daily_micro_goal.date === getTodayIsoDate() && !student.daily_micro_goal.skipped
            ? student.daily_micro_goal
            : null
        }
        onSave={handleSaveMicroGoal}
        onSkip={handleSkipMicroGoal}
        onClose={() => {
          const cur = student.daily_micro_goal;
          if (cur && cur.date === getTodayIsoDate() && !cur.skipped && cur.text.trim()) {
            setMicroGoalModalOpen(false);
          } else {
            handleSkipMicroGoal();
          }
        }}
      />

      {/* Success Confetti Celebration Overlay */}
      <SuccessConfetti burstKey={confettiBurstKey} />

      {/* Privacy Notice (DPDP), Terms & Grievance Contact Modal */}
      {legalModalTab && (
        <PrivacyAndTermsModal
          initialTab={legalModalTab}
          onClose={() => setLegalModalTab(null)}
          onExportData={handleExportMyData}
          onRequestDelete={() => {
            setLegalModalTab(null);
            setMobileNavOpen(true);
            setSettingsOpen(true);
            setConfirmDelete(true);
          }}
        />
      )}

      {/* One-time name prompt when signed-in account has no display name */}
      {namePromptOpen && firebaseUser && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="one-time-name-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4"
        >
          <div className="w-full max-w-sm rounded-2xl border border-slate-200 bg-white p-6 shadow-xl">
            <h2 id="one-time-name-title" className="text-base font-semibold text-slate-900">
              What should Madam Shama call you?
            </h2>
            <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
              Your sign-in account didn&apos;t include a display name. Enter it once and it will be saved privately under
              your account.
            </p>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const cleaned = namePromptValue.replace(/\s+/g, ' ').trim().slice(0, 60);
                if (cleaned.length < 2) {
                  setNamePromptError('Please enter at least 2 letters.');
                  return;
                }
                try {
                  window.localStorage.setItem(`madam_shama_name_prompted_v1:${firebaseUser.uid}`, '1');
                } catch {
                  // Ignore storage errors
                }
                updateStudent((prev) => {
                  const msgFix = personalizeMessagesForStudent(prev.messages || [], cleaned);
                  return { ...prev, displayName: cleaned, messages: msgFix.messages };
                });
                setNamePromptOpen(false);
                notify(`Saved your name as ${cleaned}.`);
              }}
              className="mt-4 space-y-3"
            >
              <input
                type="text"
                autoFocus
                value={namePromptValue}
                onChange={(e) => {
                  setNamePromptValue(e.target.value);
                  if (namePromptError) setNamePromptError('');
                }}
                placeholder="Your first name or full name"
                className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 focus:border-teal-600 focus:outline-none"
              />
              {namePromptError && <p className="text-xs text-rose-600">{namePromptError}</p>}
              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => {
                    try {
                      window.localStorage.setItem(`madam_shama_name_prompted_v1:${firebaseUser.uid}`, '1');
                    } catch {
                      // Ignore storage errors
                    }
                    setNamePromptOpen(false);
                  }}
                  className="rounded-lg px-3 py-2 text-xs font-medium text-slate-500 hover:bg-slate-100"
                >
                  Skip for now
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-teal-700 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-800"
                >
                  Save name
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Non-blocking toast banner */}
      {toast && (
        <div
          role="status"
          className="fixed right-4 bottom-4 z-50 flex max-w-md items-center gap-2.5 rounded-lg border border-slate-200 bg-slate-900 px-4 py-3 text-xs font-medium text-white shadow-lg"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0 text-teal-400" />
          <span>{toast}</span>
          <button
            type="button"
            onClick={() => setToast(null)}
            className="ml-1 text-slate-400 hover:text-white"
            aria-label="Dismiss notification"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}
    </div>
  );
}
