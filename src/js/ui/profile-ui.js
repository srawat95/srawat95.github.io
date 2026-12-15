/**
 * Profile, Study Preferences, Export & Account Deletion Controller (/profile/).
 * Works seamlessly in Guest Mode (IndexedDB/localStorage) and Cloud Sync Mode (Firebase).
 */
import { getAuthAdapter, isCloudAuthConfigured, shouldAutoInitCloudAuth } from '../auth/adapter.js';
import {
  clearAllLocalStudyData,
  getAllAttempts,
  getAllProgress,
} from '../engine/state-store.js';
import { downloadJsonExport } from '../engine/analytics.js';

const rootEl = document.getElementById('profile-root');
const PREFS_KEY = 'se_profile_prefs';

function loadLocalPrefs() {
  try {
    return JSON.parse(localStorage.getItem(PREFS_KEY) || '{}');
  } catch {
    return {};
  }
}

function saveLocalPrefs(prefs) {
  try {
    localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore storage restriction
  }
}

async function renderProfile() {
  if (!rootEl) return;

  let adapter = null;
  let user = null;
  let cloudProfile = null;

  if (shouldAutoInitCloudAuth()) {
    try {
      adapter = await getAuthAdapter();
      await new Promise((resolve) => {
        const unsub = adapter.onAuthChange((u) => {
          user = u;
          unsub();
          resolve(null);
        });
      });
      if (user) {
        const cloud = await adapter.loadProgress(user);
        cloudProfile = cloud.profile;
      }
    } catch {
      // Fall back cleanly to guest view if offline or unconfigured
    }
  }

  const prefs = { ...loadLocalPrefs(), ...(cloudProfile || {}) };
  const [localProgress, localAttempts] = await Promise.all([getAllProgress(), getAllAttempts()]);

  rootEl.innerHTML = `
    <div class="note-meta">
      <span><strong>Account:</strong> ${user ? `${user.displayName || 'Student'} (${user.email})` : 'Guest Mode (Local Device Only)'}</span>
      <span><strong>Questions tracked:</strong> ${localProgress.length}</span>
      <span><strong>Tests completed:</strong> ${localAttempts.filter((a) => a.submittedAt).length}</span>
    </div>

    <form id="profile-prefs-form" style="display: grid; gap: 0.75rem; max-width: 480px;">
      <label>Target Exams (comma-separated, e.g. jee-main, neet):
        <input id="pref-exams" type="text" value="${(prefs.targetExams || ['jee-main']).join(', ')}">
      </label>
      <label>Preferred Language:
        <select id="pref-lang">
          <option value="en" ${prefs.preferredLang !== 'hi' ? 'selected' : ''}>English</option>
          <option value="hi" ${prefs.preferredLang === 'hi' ? 'selected' : ''}>हिंदी (Hindi)</option>
        </select>
      </label>
      <label>Target Exam Year:
        <input id="pref-year" type="number" min="2026" max="2035" value="${prefs.examYear || 2027}">
      </label>
      <label>Daily Question Goal:
        <input id="pref-goal" type="number" min="5" max="200" value="${prefs.dailyGoal || 20}">
      </label>
      <div class="actions-row">
        <button type="submit" class="btn btn--primary">Save Preferences</button>
        <span id="pref-status" aria-live="polite"></span>
      </div>
    </form>

    <hr style="margin: 1.25rem 0; border: 0; border-top: 1px solid var(--border);">

    <div class="actions-row">
      <button type="button" class="btn" id="export-data-btn">Export My Data (JSON)</button>
      ${
        user
          ? '<button type="button" class="btn" id="sync-now-btn">Sync Now</button><button type="button" class="btn" id="signout-btn">Sign Out</button><button type="button" class="btn" id="delete-account-btn" style="color: var(--danger); border-color: var(--danger);">Delete My Account &amp; All Data</button>'
          : isCloudAuthConfigured()
            ? '<button type="button" class="btn btn--primary" id="profile-signin-btn">Sign In with Google to Sync</button><button type="button" class="btn" id="clear-local-btn">Clear Local Guest Data</button>'
            : '<button type="button" class="btn" id="clear-local-btn">Clear Local Guest Data</button>'
      }
    </div>
  `;

  const form = rootEl.querySelector('#profile-prefs-form');
  const statusEl = /** @type {HTMLElement} */ (rootEl.querySelector('#pref-status'));
  form?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const rawYear = Number(/** @type {HTMLInputElement} */ (rootEl.querySelector('#pref-year')).value);
    const rawGoal = Number(/** @type {HTMLInputElement} */ (rootEl.querySelector('#pref-goal')).value);
    const nextPrefs = {
      targetExams: /** @type {HTMLInputElement} */ (rootEl.querySelector('#pref-exams'))
        .value.split(',')
        .map((s) => s.trim())
        .filter(Boolean),
      preferredLang: /** @type {HTMLSelectElement} */ (rootEl.querySelector('#pref-lang')).value,
      examYear: Math.min(2050, Math.max(2020, Math.round(rawYear) || 2027)),
      dailyGoal: Math.min(500, Math.max(1, Math.round(rawGoal) || 20)),
    };
    saveLocalPrefs(nextPrefs);
    if (user && adapter) {
      await adapter.saveProgress(user, { profile: nextPrefs, immediate: true });
    }
    statusEl.textContent = 'Saved.';
  });

  rootEl.querySelector('#export-data-btn')?.addEventListener('click', async () => {
    const payload =
      user && adapter
        ? await adapter.exportData(user)
        : {
            exportedAt: new Date().toISOString(),
            mode: 'guest',
            prefs: loadLocalPrefs(),
            progress: await getAllProgress(),
            attempts: await getAllAttempts(),
          };
    downloadJsonExport(payload, 'shivam-explains-my-data.json');
  });

  rootEl.querySelector('#profile-signin-btn')?.addEventListener('click', () => {
    document.getElementById('auth-trigger')?.click();
  });

  rootEl.querySelector('#sync-now-btn')?.addEventListener('click', async () => {
    if (adapter && user) {
      await adapter.syncQueuedMutations();
      statusEl.textContent = 'Synced with cloud.';
    }
  });

  rootEl.querySelector('#signout-btn')?.addEventListener('click', async () => {
    if (adapter) {
      await adapter.signOut();
      window.location.reload();
    }
  });

  rootEl.querySelector('#clear-local-btn')?.addEventListener('click', async () => {
    if (window.confirm('Clear all local study progress and bookmarks from this browser?')) {
      await clearAllLocalStudyData();
      localStorage.removeItem(PREFS_KEY);
      window.location.reload();
    }
  });

  rootEl.querySelector('#delete-account-btn')?.addEventListener('click', async () => {
    if (
      !window.confirm(
        'Permanently delete your cloud account, profile, and all synced progress? You will be asked to re-authenticate with Google.'
      )
    ) {
      return;
    }
    try {
      if (adapter && user) {
        await adapter.deleteAccount(user);
        window.location.href = '/';
      }
    } catch (err) {
      statusEl.textContent = err.message;
    }
  });
}

renderProfile();
