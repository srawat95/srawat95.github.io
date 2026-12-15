/**
 * Client-side IndexedDB persistence layer for guest-first offline progress,
 * auto-saved active test sessions, and offline cloud-sync mutation queue.
 * Falls back cleanly to in-memory/localStorage if IndexedDB is unavailable.
 */

const DB_NAME = 'shivam_explains_db';
const DB_VERSION = 1;
const STORE_ATTEMPTS = 'attempts';
const STORE_PROGRESS = 'progress';
const STORE_SYNC_QUEUE = 'syncQueue';

/**
 * @typedef {Object} QuestionProgress
 * @property {string} questionId
 * @property {string} subject
 * @property {string} chapter
 * @property {boolean} attempted
 * @property {boolean} correct
 * @property {number} attemptsCount
 * @property {number} timeSpentSec
 * @property {boolean} bookmarked
 * @property {string} note
 * @property {{ intervalDays: number, easeFactor: number, repetitions: number, dueAt: number } | null} srs
 * @property {number} updatedAt
 */

const memoryFallback = {
  attempts: new Map(),
  progress: new Map(),
  syncQueue: new Map(),
};

let dbPromise = null;

function openDb() {
  if (typeof indexedDB === 'undefined') {
    return Promise.resolve(null);
  }
  if (dbPromise) return dbPromise;

  dbPromise = new Promise((resolve) => {
    try {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_ATTEMPTS)) {
          db.createObjectStore(STORE_ATTEMPTS, { keyPath: 'attemptId' });
        }
        if (!db.objectStoreNames.contains(STORE_PROGRESS)) {
          db.createObjectStore(STORE_PROGRESS, { keyPath: 'questionId' });
        }
        if (!db.objectStoreNames.contains(STORE_SYNC_QUEUE)) {
          db.createObjectStore(STORE_SYNC_QUEUE, { keyPath: 'queueId', autoIncrement: true });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
  return dbPromise;
}

async function idbPut(storeName, value) {
  const db = await openDb();
  if (!db) {
    const key = value.attemptId || value.questionId || value.queueId || Date.now();
    memoryFallback[storeName].set(key, value);
    return value;
  }
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    const req = tx.objectStore(storeName).put(value);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function idbGet(storeName, key) {
  const db = await openDb();
  if (!db) {
    return memoryFallback[storeName].get(key) || null;
  }
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readonly');
    const req = tx.objectStore(storeName).get(key);
    req.onsuccess = () => resolve(req.result || null);
    req.onerror = () => reject(req.error);
  });
}

async function idbGetAll(storeName) {
  const db = await openDb();
  if (!db) {
    return Array.from(memoryFallback[storeName].values());
  }
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readonly');
    const req = tx.objectStore(storeName).getAll();
    req.onsuccess = () => resolve(req.result || []);
    req.onerror = () => reject(req.error);
  });
}

async function idbDelete(storeName, key) {
  const db = await openDb();
  if (!db) {
    memoryFallback[storeName].delete(key);
    return;
  }
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    const req = tx.objectStore(storeName).delete(key);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
  });
}

export async function saveAttempt(attempt) {
  const record = { ...attempt, updatedAt: Date.now() };
  await idbPut(STORE_ATTEMPTS, record);
  return record;
}

export async function getAttempt(attemptId) {
  return idbGet(STORE_ATTEMPTS, attemptId);
}

export async function getAllAttempts() {
  return idbGetAll(STORE_ATTEMPTS);
}

export async function getLatestIncompleteAttempt(scopeKey) {
  const all = await getAllAttempts();
  return (
    all
      .filter((a) => !a.submittedAt && (!scopeKey || a.scopeKey === scopeKey))
      .sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0))[0] || null
  );
}

/**
 * @param {Partial<QuestionProgress> & { questionId: string }} patch
 * @returns {Promise<QuestionProgress>}
 */
export async function upsertQuestionProgress(patch) {
  const existing = (await idbGet(STORE_PROGRESS, patch.questionId)) || {
    questionId: patch.questionId,
    subject: patch.subject || '',
    chapter: patch.chapter || '',
    attempted: false,
    correct: false,
    attemptsCount: 0,
    timeSpentSec: 0,
    bookmarked: false,
    note: '',
    srs: null,
    updatedAt: 0,
  };
  const next = {
    ...existing,
    ...patch,
    updatedAt: Date.now(),
  };
  await idbPut(STORE_PROGRESS, next);
  return next;
}

export async function getQuestionProgress(questionId) {
  return idbGet(STORE_PROGRESS, questionId);
}

export async function getAllProgress() {
  return idbGetAll(STORE_PROGRESS);
}

export async function enqueueSyncMutation(mutation) {
  return idbPut(STORE_SYNC_QUEUE, {
    ...mutation,
    createdAt: Date.now(),
  });
}

export async function getSyncQueue() {
  return idbGetAll(STORE_SYNC_QUEUE);
}

export async function removeSyncQueueItem(queueId) {
  return idbDelete(STORE_SYNC_QUEUE, queueId);
}

export async function clearAllLocalStudyData() {
  const attempts = await getAllAttempts();
  for (const a of attempts) await idbDelete(STORE_ATTEMPTS, a.attemptId);
  const progress = await getAllProgress();
  for (const p of progress) await idbDelete(STORE_PROGRESS, p.questionId);
  const queue = await getSyncQueue();
  for (const q of queue) await idbDelete(STORE_SYNC_QUEUE, q.queueId);
}
