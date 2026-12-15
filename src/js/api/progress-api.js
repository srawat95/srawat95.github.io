/**
 * Student progress & analytics API boundary.
 * Persists locally via IndexedDB and queues sync mutations when cloud sync is enabled.
 */
import {
  getAllAttempts,
  getAllProgress,
  getQuestionProgress,
  saveAttempt,
  upsertQuestionProgress,
  enqueueSyncMutation,
} from '../engine/state-store.js';

let syncListener = null;

/**
 * Registers an optional cloud sync hook (wired by Firebase adapter in Phase 6).
 * @param {(event: { type: string, payload: any }) => void} fn
 */
export function registerCloudSyncHook(fn) {
  syncListener = fn;
}

export async function recordQuestionInteraction(patch) {
  const updated = await upsertQuestionProgress(patch);
  await enqueueSyncMutation({ kind: 'progress', questionId: updated.questionId, updatedAt: updated.updatedAt });
  syncListener?.({ type: 'progress', payload: updated });
  return updated;
}

export async function saveTestAttempt(attempt) {
  const saved = await saveAttempt(attempt);
  if (saved.submittedAt) {
    await enqueueSyncMutation({ kind: 'test', attemptId: saved.attemptId, updatedAt: saved.updatedAt });
    syncListener?.({ type: 'test', payload: saved });
  }
  return saved;
}

export async function loadAllProgress() {
  return getAllProgress();
}

export async function loadAllAttempts() {
  return getAllAttempts();
}

export async function loadQuestionProgress(questionId) {
  return getQuestionProgress(questionId);
}
