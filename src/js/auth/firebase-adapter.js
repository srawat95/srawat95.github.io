/**
 * Firebase Authentication (Google) + Cloud Firestore Sync Adapter.
 * Uses modular Firebase v11 SDK and is dynamically imported ONLY when needed.
 *
 * Security & Quota Safeguards:
 *  - Only stores uid, displayName, email, photoURL, preferences, and question IDs (never question text)
 *  - Batches writes (writeBatch), debounced ~30s / on chapter exit / on test submit
 *  - Paginates Firestore reads (limit 200) to protect Spark free-tier quotas
 *  - Handles popup -> redirect fallback and detects in-app browsers cleanly
 */
import { initializeApp, getApps } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signInWithRedirect,
  getRedirectResult,
  reauthenticateWithPopup,
  signOut as fbSignOut,
  onAuthStateChanged,
  deleteUser,
} from 'firebase/auth';
import {
  getFirestore,
  doc,
  getDoc,
  setDoc,
  collection,
  getDocs,
  query,
  limit,
  startAfter,
  writeBatch,
  deleteDoc,
} from 'firebase/firestore';

import { getRuntimeConfig } from '../config/runtime.js';
import { setAuthSessionHint } from './adapter.js';
import { mergeAttemptRecords, mergeProgressRecords } from './merge.js';
import {
  clearAllLocalStudyData,
  getAllAttempts,
  getAllProgress,
  getSyncQueue,
  removeSyncQueueItem,
  saveAttempt,
  upsertQuestionProgress,
} from '../engine/state-store.js';

const IN_APP_UA_REGEX = /(FBAN|FBAV|Instagram|WhatsApp|Telegram|LinkedInApp|Snapchat|Line\/|wv\))/i;
const FIRESTORE_PAGE_SIZE = 200;

function mapFirebaseUser(fbUser) {
  if (!fbUser) return null;
  return {
    uid: fbUser.uid,
    displayName: fbUser.displayName || null,
    email: fbUser.email || null,
    photoURL: fbUser.photoURL || null,
  };
}

function friendlyAuthError(err) {
  const code = err?.code || '';
  if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
    return new Error('Sign-in was cancelled. You can continue studying in Guest Mode.');
  }
  if (code === 'auth/network-request-failed') {
    return new Error('Network error during sign-in. Please check your internet connection.');
  }
  if (code === 'auth/unauthorized-domain') {
    return new Error('This domain is not authorized in Firebase Console -> Authentication -> Settings.');
  }
  return err instanceof Error ? err : new Error('Unable to complete Google sign-in.');
}

async function readPaginatedSubcollection(db, uid, subcollectionName) {
  const results = [];
  let cursor = null;
  const colRef = collection(db, 'users', uid, subcollectionName);

  // Paginated reads cap single-burst document reads
  while (true) {
    const q = cursor
      ? query(colRef, startAfter(cursor), limit(FIRESTORE_PAGE_SIZE))
      : query(colRef, limit(FIRESTORE_PAGE_SIZE));
    const snap = await getDocs(q);
    for (const d of snap.docs) results.push(d.data());
    if (snap.docs.length < FIRESTORE_PAGE_SIZE) break;
    cursor = snap.docs[snap.docs.length - 1];
  }
  return results;
}

export function createFirebaseAdapter() {
  const cfg = getRuntimeConfig();
  const app = getApps().length > 0 ? getApps()[0] : initializeApp(cfg.firebase);
  const auth = getAuth(app);
  const db = getFirestore(app);
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });

  let currentUser = mapFirebaseUser(auth.currentUser);
  let debounceTimer = null;
  let pendingProgress = new Map();
  let pendingAttempts = new Map();

  // Complete any mobile redirect sign-in on page load
  getRedirectResult(auth)
    .then((res) => {
      if (res?.user) setAuthSessionHint(true);
    })
    .catch(() => {
      // Redirect errors handled cleanly when user interacts
    });

  async function flushPendingBatches(uid) {
    if (!uid || (typeof navigator !== 'undefined' && !navigator.onLine)) return;
    const progList = Array.from(pendingProgress.values());
    const attList = Array.from(pendingAttempts.values());
    if (progList.length === 0 && attList.length === 0) return;

    pendingProgress.clear();
    pendingAttempts.clear();

    const opsList = [];
    for (const p of progList) {
      opsList.push({
        ref: doc(db, 'users', uid, 'progress', p.questionId),
        data: {
          questionId: p.questionId,
          subject: p.subject || '',
          chapter: p.chapter || '',
          attempted: Boolean(p.attempted),
          correct: Boolean(p.correct),
          attemptsCount: Math.max(0, Math.floor(Number(p.attemptsCount || 0))),
          timeSpentSec: Math.max(0, Number(p.timeSpentSec || 0)),
          bookmarked: Boolean(p.bookmarked),
          note: String(p.note || '').slice(0, 1000),
          srs: p.srs || null,
          updatedAt: Number(p.updatedAt || Date.now()),
        },
      });
    }

    for (const a of attList) {
      opsList.push({
        ref: doc(db, 'users', uid, 'tests', a.attemptId),
        data: {
          attemptId: a.attemptId,
          mode: String(a.mode || 'chapter'),
          examId: a.examId || null,
          score: Number(a.evaluation?.totalScore ?? 0),
          maxScore: Math.max(0, Number(a.evaluation?.maxScore ?? 0)),
          accuracyPct: Math.min(100, Math.max(0, Number(a.evaluation?.accuracyPct ?? 0))),
          submittedAt: Number(a.submittedAt || Date.now()),
          updatedAt: Number(a.updatedAt || Date.now()),
        },
      });
    }

    // Commit in chunks of 450 to respect Firestore's 500-operation batch limit
    for (let i = 0; i < opsList.length; i += 450) {
      const batch = writeBatch(db);
      for (const op of opsList.slice(i, i + 450)) {
        batch.set(op.ref, op.data);
      }
      await batch.commit();
    }
  }

  function scheduleDebouncedFlush(uid) {
    clearTimeout(debounceTimer);
    debounceTimer = setTimeout(() => {
      flushPendingBatches(uid).catch((err) => console.warn('Deferred sync skipped:', err.message));
    }, 30_000);
  }

  // Flush queued writes on page hide / online reconnect
  if (typeof window !== 'undefined') {
    window.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden' && currentUser) {
        flushPendingBatches(currentUser.uid).catch(() => {});
      }
    });
    window.addEventListener('online', () => {
      if (currentUser) syncQueuedMutations().catch(() => {});
    });
  }

  async function signIn() {
    if (typeof navigator !== 'undefined') {
      if (!navigator.onLine) {
        throw new Error('You appear to be offline. Connect to the internet to sign in.');
      }
      if (IN_APP_UA_REGEX.test(navigator.userAgent || '')) {
        throw new Error('Google blocks sign-in inside in-app browsers. Please open this link in Chrome or Safari.');
      }
    }

    try {
      const cred = await signInWithPopup(auth, provider);
      setAuthSessionHint(true);
      currentUser = mapFirebaseUser(cred.user);
      return currentUser;
    } catch (err) {
      const code = err?.code || '';
      if (code === 'auth/popup-blocked' || code === 'auth/operation-not-supported-in-this-environment') {
        setAuthSessionHint(true);
        await signInWithRedirect(auth, provider);
        return null;
      }
      throw friendlyAuthError(err);
    }
  }

  async function signOut() {
    if (currentUser) {
      await flushPendingBatches(currentUser.uid).catch(() => {});
    }
    setAuthSessionHint(false);
    await fbSignOut(auth);
    currentUser = null;
  }

  function onAuthChange(cb) {
    return onAuthStateChanged(auth, (fbUser) => {
      currentUser = mapFirebaseUser(fbUser);
      setAuthSessionHint(Boolean(currentUser));
      cb(currentUser);
    });
  }

  function getUser() {
    return currentUser;
  }

  async function saveProgress(user, items = {}) {
    if (!user?.uid) return;
    if (items.profile) {
      await setDoc(
        doc(db, 'users', user.uid),
        {
          uid: user.uid,
          displayName: user.displayName || '',
          email: user.email || '',
          photoURL: user.photoURL || '',
          ...items.profile,
          updatedAt: Date.now(),
        },
        { merge: true }
      );
    }
    for (const p of items.progress || []) pendingProgress.set(p.questionId, p);
    for (const a of items.attempts || []) pendingAttempts.set(a.attemptId, a);

    if (items.immediate) {
      await flushPendingBatches(user.uid);
    } else {
      scheduleDebouncedFlush(user.uid);
    }
  }

  async function loadProgress(user) {
    if (!user?.uid) return { profile: null, progress: [], attempts: [] };
    const [profileSnap, remoteProgress, remoteAttempts] = await Promise.all([
      getDoc(doc(db, 'users', user.uid)),
      readPaginatedSubcollection(db, user.uid, 'progress'),
      readPaginatedSubcollection(db, user.uid, 'tests'),
    ]);
    return {
      profile: profileSnap.exists() ? profileSnap.data() : null,
      progress: remoteProgress,
      attempts: remoteAttempts,
    };
  }

  /**
   * Deterministic guest-to-account merge executed on login.
   */
  async function mergeGuestDataWithCloud(user) {
    const [localProg, localAtt, remote] = await Promise.all([
      getAllProgress(),
      getAllAttempts(),
      loadProgress(user),
    ]);

    const progMerge = mergeProgressRecords(localProg, remote.progress);
    const attMerge = mergeAttemptRecords(localAtt, remote.attempts);

    for (const item of progMerge.toSaveLocal) await upsertQuestionProgress(item);
    for (const att of attMerge.toSaveLocal) await saveAttempt(att);

    await saveProgress(user, {
      profile: {
        consentAcceptedAt: remote.profile?.consentAcceptedAt || Date.now(),
      },
      progress: progMerge.toPushRemote,
      attempts: attMerge.toPushRemote,
      immediate: true,
    });
  }

  async function syncQueuedMutations() {
    if (!currentUser) return;
    const queue = await getSyncQueue();
    if (queue.length === 0) return;

    const [allProg, allAtt] = await Promise.all([getAllProgress(), getAllAttempts()]);
    const progById = new Map(allProg.map((p) => [p.questionId, p]));
    const attById = new Map(allAtt.map((a) => [a.attemptId, a]));

    for (const qItem of queue) {
      if (qItem.kind === 'progress' && progById.has(qItem.questionId)) {
        pendingProgress.set(qItem.questionId, progById.get(qItem.questionId));
      } else if (qItem.kind === 'test' && attById.has(qItem.attemptId)) {
        pendingAttempts.set(qItem.attemptId, attById.get(qItem.attemptId));
      }
    }

    await flushPendingBatches(currentUser.uid);
    for (const qItem of queue) {
      await removeSyncQueueItem(qItem.queueId);
    }
  }

  async function exportData(user) {
    const cloud = await loadProgress(user);
    const localProgress = await getAllProgress();
    const localAttempts = await getAllAttempts();
    return {
      exportedAt: new Date().toISOString(),
      user,
      cloud,
      local: { progress: localProgress, attempts: localAttempts },
    };
  }

  async function deleteAccount(user) {
    const fbUser = auth.currentUser;
    if (!fbUser || fbUser.uid !== user.uid) {
      throw new Error('No active authenticated user to delete.');
    }

    // Re-authenticate before destructive account deletion
    await reauthenticateWithPopup(fbUser, provider);

    const [progDocs, testDocs] = await Promise.all([
      getDocs(collection(db, 'users', user.uid, 'progress')),
      getDocs(collection(db, 'users', user.uid, 'tests')),
    ]);

    const refsToDelete = [
      ...progDocs.docs.map((d) => d.ref),
      ...testDocs.docs.map((d) => d.ref),
      doc(db, 'users', user.uid, 'streaks', 'summary'),
      doc(db, 'users', user.uid),
    ];

    for (let i = 0; i < refsToDelete.length; i += 450) {
      const batch = writeBatch(db);
      for (const ref of refsToDelete.slice(i, i + 450)) batch.delete(ref);
      await batch.commit();
    }

    // Also delete user root document explicitly if subcollections were empty
    await deleteDoc(doc(db, 'users', user.uid)).catch(() => {});
    await deleteUser(fbUser);
    await clearAllLocalStudyData();
    setAuthSessionHint(false);
    currentUser = null;
  }

  return {
    signIn,
    signOut,
    onAuthChange,
    getUser,
    saveProgress,
    loadProgress,
    exportData,
    deleteAccount,
    mergeGuestDataWithCloud,
    syncQueuedMutations,
  };
}
