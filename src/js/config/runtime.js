/**
 * Client-side runtime configuration boundary.
 * Reads build-injected metadata from <meta name="se-config"> when present,
 * falling back to safe static defaults for local testing.
 *
 * Flip `apiBaseUrl` and `featureFlags` here (or via env at build time) to migrate
 * scoring/solutions/leaderboards to Cloudflare Workers without touching UI code.
 */

/**
 * @typedef {Object} RuntimeConfig
 * @property {'local'|'staging'|'production'} environment
 * @property {string} apiBaseUrl - Empty string means same-origin static JSON + Firestore.
 * @property {{ cloudSync: boolean, serverScoring: boolean, leaderboard: boolean }} featureFlags
 * @property {{ maxJsonBytes: number }} hostLimits
 * @property {Record<string, string>} firebase
 */

const DEFAULT_CONFIG = /** @type {RuntimeConfig} */ ({
  environment: 'local',
  apiBaseUrl: '',
  featureFlags: {
    cloudSync: true,
    serverScoring: false,
    leaderboard: false,
  },
  hostLimits: {
    // Must stay <= hosting ceiling (200 KB default, configurable)
    maxJsonBytes: 204800,
  },
  firebase: {
    apiKey: '',
    authDomain: 'shivamexplains.com',
    projectId: '',
    storageBucket: '',
    messagingSenderId: '',
    appId: '',
    appCheckSiteKey: '',
  },
});

/**
 * Returns resolved runtime configuration for the current page.
 * @returns {RuntimeConfig}
 */
export function getRuntimeConfig() {
  if (typeof document === 'undefined') {
    return DEFAULT_CONFIG;
  }

  const meta = document.querySelector('meta[name="se-config"]');
  if (!meta) return DEFAULT_CONFIG;

  try {
    const parsed = JSON.parse(meta.getAttribute('content') || '{}');
    return {
      ...DEFAULT_CONFIG,
      ...parsed,
      featureFlags: {
        ...DEFAULT_CONFIG.featureFlags,
        ...(parsed.featureFlags || {}),
      },
      hostLimits: {
        ...DEFAULT_CONFIG.hostLimits,
        ...(parsed.hostLimits || {}),
      },
      firebase: {
        ...DEFAULT_CONFIG.firebase,
        ...(parsed.firebase || {}),
      },
    };
  } catch {
    return DEFAULT_CONFIG;
  }
}
