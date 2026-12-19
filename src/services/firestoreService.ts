import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  getDocFromServer,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  type Unsubscribe,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import type { HelpRequest, PathAuditEntry, PeerStudyRoomMember, StudentData } from '../types';
import { hydrateProfileFromFirestore, sanitizeProfileForFirestore } from '../utils/pathRoadmap';
import { sanitizePeerRoomPayload, type PeerRoomWriteInput } from '../utils/peerRooms';

const knownExistingProfiles = new Set<string>();
const profileWriteQueue = new Map<string, Promise<void>>();

function makeDocId(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

export function subscribeStudentProfile(
  uid: string,
  onData: (profile: StudentData | null) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const path = `studentProfiles/${uid}`;
  const ref = doc(db, 'studentProfiles', uid);
  let deliveredInitial = false;
  return onSnapshot(
    ref,
    (snap) => {
      // Skip local optimistic echo snapshots after initial load so rapid local state changes (like starting a Timed Mock Paper) are never clobbered
      if (deliveredInitial && snap.metadata.hasPendingWrites) {
        return;
      }
      deliveredInitial = true;
      if (snap.exists()) {
        // Only treat the document as server-committed once pending local writes settle
        if (!snap.metadata.hasPendingWrites) {
          knownExistingProfiles.add(uid);
        }
        const data = snap.data() as Record<string, unknown>;
        onData(hydrateProfileFromFirestore(uid, data));
      } else {
        knownExistingProfiles.delete(uid);
        onData(null);
      }
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.GET, path);
      } catch (wrapped) {
        if (onError && wrapped instanceof Error) {
          onError(wrapped);
        }
      }
    }
  );
}

export function saveStudentProfileToFirestore(uid: string, student: StudentData): Promise<void> {
  const prev = profileWriteQueue.get(uid) || Promise.resolve();
  const next = prev
    .catch(() => {})
    .then(async () => {
      const path = `studentProfiles/${uid}`;
      const ref = doc(db, 'studentProfiles', uid);
      const sanitized = sanitizeProfileForFirestore(uid, student);
      let attemptedOp: OperationType = OperationType.GET;

      try {
        let exists = knownExistingProfiles.has(uid);
        let isLegacyFlatDoc = false;
        if (!exists) {
          attemptedOp = OperationType.GET;
          try {
            const serverSnap = await getDocFromServer(ref);
            exists = serverSnap.exists();
            if (exists) {
              const raw = serverSnap.data() as Record<string, unknown>;
              isLegacyFlatDoc = !raw || typeof raw.workspace !== 'object' || raw.workspace === null;
            }
          } catch {
            const cacheSnap = await getDoc(ref);
            exists = cacheSnap.exists();
            if (exists) {
              const raw = cacheSnap.data() as Record<string, unknown>;
              isLegacyFlatDoc = !raw || typeof raw.workspace !== 'object' || raw.workspace === null;
            }
          }
          if (exists && !isLegacyFlatDoc) knownExistingProfiles.add(uid);
        }

        if (exists && isLegacyFlatDoc) {
          attemptedOp = OperationType.DELETE;
          await deleteDoc(ref);
          exists = false;
          knownExistingProfiles.delete(uid);
        }

        if (!exists) {
          attemptedOp = OperationType.CREATE;
          await setDoc(ref, {
            ...sanitized,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          knownExistingProfiles.add(uid);
        } else {
          attemptedOp = OperationType.UPDATE;
          const { uid: _ignoredUid, ...updatable } = sanitized;
          await updateDoc(ref, {
            ...updatable,
            updatedAt: serverTimestamp(),
          });
        }
      } catch (error) {
        handleFirestoreError(error, attemptedOp, path);
      }
    });

  profileWriteQueue.set(uid, next);
  return next;
}

export async function deleteStudentProfileFromFirestore(uid: string): Promise<void> {
  const path = `studentProfiles/${uid}`;
  try {
    await deleteDoc(doc(db, 'studentProfiles', uid));
    knownExistingProfiles.delete(uid);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function createCounsellorRequestInFirestore(payload: {
  uid: string;
  studentName: string;
  category: 'counsellor' | 'mentor' | 'path_review';
  pathTitle?: string;
  message: string;
}): Promise<string> {
  const id = makeDocId('req');
  const path = `counsellorRequests/${id}`;
  try {
    await setDoc(doc(db, 'counsellorRequests', id), {
      uid: payload.uid.slice(0, 128),
      studentName: (payload.studentName || 'Student').trim().slice(0, 100) || 'Student',
      category: payload.category,
      pathTitle: (payload.pathTitle || '').trim().slice(0, 160),
      message: payload.message.trim().slice(0, 2000),
      status: 'open',
      reply: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export function subscribeMyCounsellorRequests(
  uid: string,
  onData: (items: HelpRequest[]) => void
): Unsubscribe {
  const path = 'counsellorRequests';
  const q = query(collection(db, 'counsellorRequests'), where('uid', '==', uid));
  return onSnapshot(
    q,
    (snap) => {
      const items: HelpRequest[] = snap.docs.map((d) => {
        const data = d.data();
        const ts = data.createdAt?.toDate ? data.createdAt.toDate().toISOString().slice(0, 10) : '';
        return {
          id: d.id,
          uid: String(data.uid || uid),
          studentName: String(data.studentName || 'Student'),
          category: (data.category as HelpRequest['category']) || 'counsellor',
          pathTitle: data.pathTitle ? String(data.pathTitle) : undefined,
          message: String(data.message || ''),
          time: ts || new Date().toISOString().slice(0, 10),
          reply: data.reply ? String(data.reply) : undefined,
          repliedAt: data.status === 'replied' && data.updatedAt?.toDate ? data.updatedAt.toDate().toISOString().slice(0, 10) : undefined,
        };
      });
      onData(items);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch {
        // Logged via handleFirestoreError
      }
    }
  );
}

export async function createPathAuditInFirestore(payload: {
  uid: string;
  studentName: string;
  qualification: string;
  location: string;
  paths: Array<{ title: string; category: string; readiness: number }>;
}): Promise<string> {
  const id = makeDocId('audit');
  const path = `pathAudits/${id}`;
  try {
    await setDoc(doc(db, 'pathAudits', id), {
      uid: payload.uid.slice(0, 128),
      studentName: (payload.studentName || 'Student').trim().slice(0, 100) || 'Student',
      qualification: (payload.qualification || '').slice(0, 200),
      location: (payload.location || '').slice(0, 200),
      paths: payload.paths.slice(0, 12).map((p) => ({
        title: String(p.title || '').slice(0, 120),
        category: String(p.category || '').slice(0, 80),
        readiness: Math.max(0, Math.min(100, Math.round(Number(p.readiness) || 0))),
      })),
      status: 'pending',
      counsellorNote: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export function subscribeMyPathAudits(
  uid: string,
  onData: (items: PathAuditEntry[]) => void
): Unsubscribe {
  const path = 'pathAudits';
  const q = query(collection(db, 'pathAudits'), where('uid', '==', uid));
  return onSnapshot(
    q,
    (snap) => {
      const items: PathAuditEntry[] = snap.docs.map((d) => {
        const data = d.data();
        const ts = data.createdAt?.toDate ? data.createdAt.toDate().toISOString().slice(0, 10) : '';
        return {
          id: d.id,
          uid: String(data.uid || uid),
          studentName: String(data.studentName || 'Student'),
          qualification: String(data.qualification || ''),
          location: String(data.location || ''),
          paths: Array.isArray(data.paths) ? data.paths : [],
          time: ts || new Date().toISOString().slice(0, 10),
          reviewed: data.status === 'reviewed',
          counsellorNote: data.counsellorNote ? String(data.counsellorNote) : undefined,
        };
      });
      onData(items);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch {
        // Logged via handleFirestoreError
      }
    }
  );
}

// =============================================================================
// Peer Study Rooms (Opt-In Public Streak Split Collection: /peerStudyRooms/{uid})
// =============================================================================
const knownPeerRoomEntries = new Set<string>();

function mapPeerRoomDoc(docId: string, data: Record<string, unknown>): PeerStudyRoomMember {
  const updatedAtIso =
    data.updatedAt && typeof (data.updatedAt as { toDate?: () => Date }).toDate === 'function'
      ? (data.updatedAt as { toDate: () => Date }).toDate().toISOString()
      : undefined;

  return {
    uid: String(data.uid || docId),
    displayName: String(data.displayName || 'Student'),
    goalSlug: String(data.goalSlug || 'general-study-room'),
    goalTitle: String(data.goalTitle || 'General Study Room'),
    streakDays: Math.max(0, Math.round(Number(data.streakDays) || 0)),
    microGoalsCompleted: Math.max(0, Math.round(Number(data.microGoalsCompleted) || 0)),
    statusNote: typeof data.statusNote === 'string' ? data.statusNote : '',
    isPublic: Boolean(data.isPublic),
    lastActiveDate: String(data.lastActiveDate || ''),
    updatedAtIso,
  };
}

export function subscribePeerStudyRoom(
  goalSlug: string,
  onData: (members: PeerStudyRoomMember[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const path = 'peerStudyRooms';
  const q = query(
    collection(db, 'peerStudyRooms'),
    where('goalSlug', '==', goalSlug),
    where('isPublic', '==', true),
    limit(50)
  );
  return onSnapshot(
    q,
    (snap) => {
      const members = snap.docs.map((d) => mapPeerRoomDoc(d.id, d.data() as Record<string, unknown>));
      onData(members);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        if (onError && wrapped instanceof Error) {
          onError(wrapped);
        }
      }
    }
  );
}

export function subscribeMyPeerRoomStatus(
  uid: string,
  onData: (entry: PeerStudyRoomMember | null) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const path = `peerStudyRooms/${uid}`;
  const ref = doc(db, 'peerStudyRooms', uid);
  return onSnapshot(
    ref,
    (snap) => {
      if (snap.exists()) {
        if (!snap.metadata.hasPendingWrites) {
          knownPeerRoomEntries.add(uid);
        }
        onData(mapPeerRoomDoc(snap.id, snap.data() as Record<string, unknown>));
      } else {
        knownPeerRoomEntries.delete(uid);
        onData(null);
      }
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.GET, path);
      } catch (wrapped) {
        if (onError && wrapped instanceof Error) {
          onError(wrapped);
        }
      }
    }
  );
}

export async function upsertPeerStudyRoomEntry(
  uid: string,
  input: PeerRoomWriteInput
): Promise<void> {
  const path = `peerStudyRooms/${uid}`;
  const ref = doc(db, 'peerStudyRooms', uid);
  const sanitized = sanitizePeerRoomPayload(uid, input);
  let attemptedOp: OperationType = OperationType.GET;

  try {
    let exists = knownPeerRoomEntries.has(uid);
    if (!exists) {
      attemptedOp = OperationType.GET;
      try {
        const serverSnap = await getDocFromServer(ref);
        exists = serverSnap.exists();
      } catch {
        const cacheSnap = await getDoc(ref);
        exists = cacheSnap.exists();
      }
      if (exists) knownPeerRoomEntries.add(uid);
    }

    if (!exists) {
      attemptedOp = OperationType.CREATE;
      await setDoc(ref, {
        ...sanitized,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      knownPeerRoomEntries.add(uid);
    } else {
      attemptedOp = OperationType.UPDATE;
      const { uid: _ignoredUid, ...updatable } = sanitized;
      await updateDoc(ref, {
        ...updatable,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, attemptedOp, path);
  }
}

export async function leavePeerStudyRoom(uid: string): Promise<void> {
  const path = `peerStudyRooms/${uid}`;
  try {
    await deleteDoc(doc(db, 'peerStudyRooms', uid));
    knownPeerRoomEntries.delete(uid);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function deleteAllMyCounsellorRequests(uid: string): Promise<number> {
  const q = query(collection(db, 'counsellorRequests'), where('uid', '==', uid));
  const snap = await getDocs(q);
  await Promise.all(snap.docs.map((d) => deleteDoc(d.ref)));
  return snap.size;
}

export async function deleteAllMyPathAudits(uid: string): Promise<number> {
  const q = query(collection(db, 'pathAudits'), where('uid', '==', uid));
  const snap = await getDocs(q);
  await Promise.all(snap.docs.map((d) => deleteDoc(d.ref)));
  return snap.size;
}

