/**
 * Provider-agnostic Authentication & Cloud Sync Adapter Interface.
 * UI code interacts ONLY with this boundary so Firebase can be swapped for Supabase
 * or a custom backend without modifying templates or engine logic.
 *
 * Firebase SDK is dynamically imported ONLY when configured and activated,
 * keeping guest-mode page loads free of Firebase JS overhead.
 */
import { getRuntimeConfig } from '../config/runtime.js';

const SESSION_HINT_KEY = 'se_auth_active';

/**
 * @typedef {Object} AuthUser
 * @property {string} uid
 * @property {string | null} displayName
 * @property {string | null} email
 * @property {string | null} photoURL
 */

/**
 * @typedef {Object} AuthAdapter
 * @property {() => Promise<AuthUser | null>} signIn
 * @property {() => Promise<void>} signOut
 * @property {(cb: (user: AuthUser | null) => void) => () => void} onAuthChange
 * @property {() => AuthUser | null} getUser
 * @property {(user: AuthUser, items: { progress?: any[], attempts?: any[], profile?: any }) => Promise<void>} saveProgress
 * @property {(user: AuthUser) => Promise<{ profile: any, progress: any[], attempts: any[] }>} loadProgress
 * @property {(user: AuthUser) => Promise<any>} exportData
 * @property {(user: AuthUser) => Promise<void>} deleteAccount
 * @property {() => Promise<void>} syncQueuedMutations
 */

let implPromise = null;

/**
 * Checks whether Firebase public config is populated.
 */
export function isCloudAuthConfigured() {
  const cfg = getRuntimeConfig();
  return Boolean(cfg.featureFlags.cloudSync && cfg.firebase?.apiKey && cfg.firebase?.projectId);
}

/**
 * Checks whether the current browser previously had an active cloud session
 * (or returned from an OAuth redirect) so we know whether to auto-load Firebase on boot.
 */
export function shouldAutoInitCloudAuth() {
  if (!isCloudAuthConfigured()) return false;
  try {
    return localStorage.getItem(SESSION_HINT_KEY) === '1';
  } catch {
    return false;
  }
}

export function setAuthSessionHint(active) {
  try {
    if (active) localStorage.setItem(SESSION_HINT_KEY, '1');
    else localStorage.removeItem(SESSION_HINT_KEY);
  } catch {
    // Ignore storage errors
  }
}

/**
 * Lazily loads the concrete Firebase adapter implementation.
 * @returns {Promise<AuthAdapter>}
 */
export async function getAuthAdapter() {
  if (!isCloudAuthConfigured()) {
    throw new Error('Cloud sync is not configured (running in Guest Mode).');
  }
  if (!implPromise) {
    implPromise = import('./firebase-adapter.js').then((m) => m.createFirebaseAdapter());
  }
  return implPromise;
}
