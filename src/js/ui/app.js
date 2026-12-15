/**
 * Sitewide progressive-enhancement UI shell (lightweight vanilla ESM).
 * Powers theme switching, font-size control, mobile drawer,
 * click-to-load video facades, lazy Pagefind search, continue-reading tracker,
 * and Auth modal shell (Firebase SDK is never imported here; loaded lazily in Phase 6).
 */

import {
  getAuthAdapter,
  isCloudAuthConfigured,
  shouldAutoInitCloudAuth,
} from '../auth/adapter.js';
import { loadAllProgress, registerCloudSyncHook } from '../api/progress-api.js';

const THEME_ORDER = ['light', 'dark', 'high-contrast'];
const IN_APP_UA_REGEX = /(FBAN|FBAV|Instagram|WhatsApp|Telegram|LinkedInApp|Snapchat|Line\/|wv\))/i;

function safeGet(key) {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function safeSet(key, value) {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Ignore storage quota / private-mode restrictions
  }
}

function initThemeAndDisplayControls() {
  const themeBtn = document.getElementById('theme-toggle');
  const fontDecBtns = [
    document.getElementById('font-dec'),
    document.getElementById('drawer-font-dec'),
  ].filter(Boolean);
  const fontIncBtns = [
    document.getElementById('font-inc'),
    document.getElementById('drawer-font-inc'),
  ].filter(Boolean);

  if (themeBtn) {
    themeBtn.addEventListener('click', () => {
      const current = document.documentElement.getAttribute('data-theme') || 'light';
      const next = THEME_ORDER[(THEME_ORDER.indexOf(current) + 1) % THEME_ORDER.length];
      document.documentElement.setAttribute('data-theme', next);
      safeSet('se_theme', next);
      themeBtn.setAttribute('aria-label', `Color theme: ${next}. Click to switch.`);
    });
  }

  const updateFontScale = (delta) => {
    const current = Number(safeGet('se_font_scale') || 1);
    const next = Math.min(1.25, Math.max(0.85, Number((current + delta).toFixed(2))));
    document.documentElement.style.setProperty('--font-scale', String(next));
    safeSet('se_font_scale', String(next));
  };

  fontDecBtns.forEach((b) => b?.addEventListener('click', () => updateFontScale(-0.08)));
  fontIncBtns.forEach((b) => b?.addEventListener('click', () => updateFontScale(0.08)));
}

function initMobileDrawer() {
  const openBtn = document.getElementById('nav-drawer-open');
  const closeBtn = document.getElementById('nav-drawer-close');
  const sidebar = document.getElementById('site-sidebar');
  const backdrop = document.getElementById('drawer-backdrop');
  if (!openBtn || !sidebar || !backdrop) return;

  const setOpen = (isOpen) => {
    sidebar.classList.toggle('is-open', isOpen);
    backdrop.hidden = !isOpen;
    openBtn.setAttribute('aria-expanded', String(isOpen));
    if (isOpen) {
      closeBtn?.focus();
    } else {
      openBtn.focus();
    }
  };

  openBtn.addEventListener('click', () => setOpen(true));
  closeBtn?.addEventListener('click', () => setOpen(false));
  backdrop.addEventListener('click', () => setOpen(false));
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && sidebar.classList.contains('is-open')) setOpen(false);
  });
}

function initNoteEnhancements() {
  const printBtn = document.getElementById('print-note-btn');
  printBtn?.addEventListener('click', () => window.print());

  // Track last visited note for "Continue where you left off"
  const article = document.querySelector('article[data-note-url]');
  if (article) {
    const url = article.getAttribute('data-note-url');
    const title = article.getAttribute('data-note-title');
    if (url && title) {
      safeSet('se_last_note', JSON.stringify({ url, title, visitedAt: Date.now() }));
    }
  }

  // Render continue reading banner on Home if present
  const continueSlot = document.getElementById('continue-reading-slot');
  if (continueSlot) {
    const raw = safeGet('se_last_note');
    if (raw) {
      try {
        const last = JSON.parse(raw);
        if (last?.url && last?.title) {
          continueSlot.innerHTML = '';
          const box = document.createElement('div');
          box.className = 'callout callout--note';
          const pTitle = document.createElement('p');
          pTitle.className = 'callout__title';
          pTitle.textContent = 'Continue Where You Left Off';
          const link = document.createElement('a');
          link.href = last.url;
          link.className = 'btn btn--primary';
          link.textContent = `Resume: ${last.title}`;
          box.append(pTitle, link);
          continueSlot.appendChild(box);
        }
      } catch {
        // Ignore malformed localStorage entry
      }
    }
  }

  // Click-to-load privacy-friendly YouTube video facade
  document.querySelectorAll('.video-facade').forEach((wrap) => {
    const btn = wrap.querySelector('.video-facade__btn');
    const videoId = wrap.getAttribute('data-video-id');
    const title = wrap.getAttribute('data-video-title') || 'Concept Video';
    if (!btn || !videoId) return;

    btn.addEventListener('click', () => {
      const iframe = document.createElement('iframe');
      iframe.width = '560';
      iframe.height = '315';
      iframe.loading = 'lazy';
      iframe.title = title;
      iframe.allowFullscreen = true;
      iframe.src = `https://www.youtube-nocookie.com/embed/${encodeURIComponent(videoId)}?autoplay=1`;
      iframe.style.width = '100%';
      iframe.style.aspectRatio = '16 / 9';
      iframe.style.border = '0';
      wrap.replaceChildren(iframe);
    });
  });

  // Reading progress bar + active TOC highlight on note pages
  const readBar = document.getElementById('read-progress-bar');
  if (readBar) {
    const onScroll = () => {
      const scrollTop = window.scrollY;
      const docHeight = document.documentElement.scrollHeight - window.innerHeight;
      const pct = docHeight > 0 ? Math.min(100, Math.max(0, (scrollTop / docHeight) * 100)) : 0;
      readBar.style.width = `${pct.toFixed(1)}%`;
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();
  }

  const tocLinks = Array.from(document.querySelectorAll('.toc-panel--desktop .toc-list a'));
  if (tocLinks.length > 0 && 'IntersectionObserver' in window) {
    const headingMap = new Map();
    for (const a of tocLinks) {
      const id = a.getAttribute('href')?.slice(1);
      if (id) {
        const el = document.getElementById(id);
        if (el) headingMap.set(el, a);
      }
    }
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            tocLinks.forEach((l) => l.classList.remove('is-active'));
            headingMap.get(entry.target)?.classList.add('is-active');
          }
        }
      },
      { rootMargin: '-15% 0px -70% 0px' }
    );
    headingMap.forEach((_, headingEl) => observer.observe(headingEl));
  }

  // Chapter completion toggle button
  const completeBtn = document.getElementById('mark-chapter-done-btn');
  if (completeBtn) {
    const key = completeBtn.getAttribute('data-chapter-key');
    const getCompletedSet = () => {
      try {
        return new Set(JSON.parse(safeGet('se_completed_chapters') || '[]'));
      } catch {
        return new Set();
      }
    };
    const updateCompleteBtn = (done) => {
      completeBtn.setAttribute('aria-pressed', String(done));
      completeBtn.textContent = done ? '✓ Completed' : 'Mark Completed';
      completeBtn.classList.toggle('badge--success', done);
    };
    if (key) {
      updateCompleteBtn(getCompletedSet().has(key));
      completeBtn.addEventListener('click', () => {
        const set = getCompletedSet();
        if (set.has(key)) set.delete(key);
        else set.add(key);
        safeSet('se_completed_chapters', JSON.stringify(Array.from(set)));
        updateCompleteBtn(set.has(key));
      });
    }
  }

  // Interactive quick-check option buttons on static sample questions in notes
  document.querySelectorAll('.static-sample-quiz').forEach((quizEl) => {
    const correctList = (quizEl.getAttribute('data-correct') || '').split(',').filter(Boolean);
    const feedback = quizEl.querySelector('.sample-quiz-feedback');
    const btns = Array.from(quizEl.querySelectorAll('.quick-opt-btn'));
    if (correctList.length === 0) return;

    btns.forEach((btn) => {
      btn.addEventListener('click', () => {
        const picked = btn.getAttribute('data-opt') || '';
        const isRight = correctList.includes(picked);
        btns.forEach((b) => {
          b.classList.remove('is-right', 'is-wrong');
          if (correctList.includes(b.getAttribute('data-opt') || '')) {
            b.classList.add('is-right');
          }
        });
        if (!isRight) btn.classList.add('is-wrong');
        if (feedback) {
          feedback.textContent = isRight
            ? `✓ Correct (${picked})! Great intuition.`
            : `✕ Not quite (${picked}). Correct answer: ${correctList.join(', ')}. Expand the solution below to see why.`;
        }
      });
    });
  });

  // Lazy-load interactive STEM simulations only when present on the page
  if (document.querySelector('[data-interactive-figure]')) {
    import('./interactive-figures.js').then((mod) => mod.initInteractiveFigures());
  }

  // Lazy-load KaTeX DOM renderer on dynamic PHP note pages when needed
  const dynNote = /** @type {HTMLElement | null} */ (
    document.querySelector('[data-dynamic-note-math]')
  );
  if (dynNote) {
    import('./katex-loader.js').then((mod) => mod.renderMathInDom(dynNote));
  }
}

/**
 * Populates and reveals the Home stats strip ONLY for signed-in users.
 * Keeps #home-stats-strip hidden in Guest Mode.
 * @param {import('../auth/adapter.js').AuthUser | null} user
 */
async function updateHomeStatsStrip(user) {
  const statsStrip = document.getElementById('home-stats-strip');
  if (!statsStrip) return;
  if (!user) {
    statsStrip.hidden = true;
    return;
  }

  try {
    const progress = await loadAllProgress();
    const attempted = progress.filter((p) => p.attempted);
    const correct = attempted.filter((p) => p.correct);
    const bookmarks = progress.filter((p) => p.bookmarked);
    const prefs = JSON.parse(safeGet('se_profile_prefs') || '{}');
    const goal = Number(prefs.dailyGoal || 20);
    const todayStart = new Date().setHours(0, 0, 0, 0);
    const todayCount = attempted.filter((p) => (p.updatedAt || 0) >= todayStart).length;

    statsStrip.hidden = false;
    const attEl = document.getElementById('stat-attempted');
    const accEl = document.getElementById('stat-accuracy');
    const bmEl = document.getElementById('stat-bookmarks');
    const goalTxt = document.getElementById('stat-goal-text');
    const goalBar = document.getElementById('stat-goal-bar');
    if (attEl) attEl.textContent = String(attempted.length);
    if (accEl) {
      accEl.textContent =
        attempted.length > 0 ? `${Math.round((correct.length / attempted.length) * 100)}%` : '0%';
    }
    if (bmEl) bmEl.textContent = String(bookmarks.length);
    if (goalTxt) goalTxt.textContent = `${todayCount} / ${goal}`;
    if (goalBar) {
      goalBar.style.width = `${Math.min(100, Math.round((todayCount / goal) * 100))}%`;
    }
  } catch {
    // Ignore IndexedDB errors on restricted browsers
  }
}

async function initHomeDashboard() {
  const filtersWrap = document.getElementById('home-subject-filters');
  const grid = document.getElementById('home-chapters-grid');

  if (filtersWrap && grid) {
    const pills = Array.from(filtersWrap.querySelectorAll('[data-filter-subject]'));
    const cards = Array.from(grid.querySelectorAll('[data-subject]'));

    pills.forEach((pill) => {
      pill.addEventListener('click', () => {
        const target = pill.getAttribute('data-filter-subject') || 'all';
        pills.forEach((p) => p.setAttribute('aria-pressed', String(p === pill)));

        cards.forEach((card) => {
          const subj = card.getAttribute('data-subject') || '';
          card.toggleAttribute('hidden', target !== 'all' && subj !== target);
        });
      });
    });

    // Mark completed chapters from localStorage
    try {
      const doneSet = new Set(JSON.parse(safeGet('se_completed_chapters') || '[]'));
      cards.forEach((card) => {
        const key = card.getAttribute('data-chapter-key');
        const badge = card.querySelector('[data-complete-badge]');
        if (key && badge && doneSet.has(key)) {
          badge.removeAttribute('hidden');
        }
      });
    } catch {
      // Ignore malformed storage
    }
  }
}

function initSearchDialog() {
  const openBtn = document.getElementById('search-open');
  const dialog = /** @type {HTMLDialogElement | null} */ (document.getElementById('search-dialog'));
  const closeBtn = document.getElementById('search-dialog-close');
  const input = /** @type {HTMLInputElement | null} */ (document.getElementById('search-input'));
  const resultsEl = document.getElementById('search-results');
  if (!openBtn || !dialog || !input || !resultsEl) return;

  let pagefind = null;
  let debounceTimer = null;

  const openSearchModal = async () => {
    dialog.showModal();
    input.focus();
    if (!pagefind) {
      try {
        const pagefindUrl = '/pagefind/pagefind.js';
        pagefind = await import(/* @vite-ignore */ pagefindUrl);
        await pagefind.init();
      } catch {
        resultsEl.innerHTML =
          '<p>Search index is generated on production builds (<code>npm run build</code>).</p>';
      }
    }
  };

  openBtn.addEventListener('click', openSearchModal);

  document.addEventListener('keydown', (e) => {
    const target = e.target instanceof HTMLElement ? e.target : null;
    const isEditing =
      Boolean(target?.closest('input, textarea, select, [contenteditable]'));
    if ((e.key === '/' && !isEditing) || ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k')) {
      e.preventDefault();
      if (!dialog.open) openSearchModal();
    }
  });

  closeBtn?.addEventListener('click', () => dialog.close());

  input.addEventListener('input', () => {
    clearTimeout(debounceTimer);
    debounceTimer = setTimeout(async () => {
      const query = input.value.trim();
      if (!query || !pagefind) {
        if (pagefind) resultsEl.innerHTML = '';
        return;
      }
      const res = await pagefind.search(query);
      const top = await Promise.all(res.results.slice(0, 6).map((r) => r.data()));
      resultsEl.innerHTML = '';
      if (top.length === 0) {
        const empty = document.createElement('p');
        empty.textContent = 'No matching chapters or topics found.';
        resultsEl.appendChild(empty);
        return;
      }
      const ul = document.createElement('ul');
      ul.className = 'nav-list';
      for (const item of top) {
        const li = document.createElement('li');
        const a = document.createElement('a');
        a.href = item.url;
        a.textContent = item.meta?.title || item.url;
        li.appendChild(a);
        ul.appendChild(li);
      }
      resultsEl.appendChild(ul);
    }, 180);
  });
}

function initAuthModalShell() {
  const trigger = document.getElementById('auth-trigger');
  const dialog = /** @type {HTMLDialogElement | null} */ (document.getElementById('auth-dialog'));
  const closeBtn = document.getElementById('auth-dialog-close');
  const guestBtn = document.getElementById('auth-guest-continue');
  const googleBtn = /** @type {HTMLButtonElement | null} */ (
    document.getElementById('google-signin-btn')
  );
  const consentBox = /** @type {HTMLInputElement | null} */ (
    document.getElementById('auth-consent-checkbox')
  );
  const statusEl = document.getElementById('auth-status-msg');
  const inAppWarn = document.getElementById('inapp-browser-warning');
  const copyBtn = document.getElementById('copy-page-url');

  if (!trigger || !dialog) return;

  const updateHeaderForUser = (user) => {
    if (user) {
      trigger.textContent = user.displayName ? user.displayName.split(' ')[0] : 'Profile';
      trigger.setAttribute('aria-label', 'Open profile and sync settings');
    } else {
      trigger.textContent = 'Sign in';
      trigger.setAttribute('aria-label', 'Sign in with Google');
    }
  };

  const wireAdapterSync = async () => {
    const adapter = await getAuthAdapter();
    adapter.onAuthChange(async (user) => {
      updateHeaderForUser(user);
      await updateHomeStatsStrip(user);
      if (user) {
        registerCloudSyncHook((evt) => {
          if (evt.type === 'progress') adapter.saveProgress(user, { progress: [evt.payload] });
          if (evt.type === 'test') {
            adapter.saveProgress(user, { attempts: [evt.payload], immediate: true });
          }
        });
        await adapter.syncQueuedMutations().catch(() => {});
      }
    });
    return adapter;
  };

  // Load Firebase lazily ONLY if user previously signed in on this browser
  if (shouldAutoInitCloudAuth()) {
    wireAdapterSync().catch(() => {});
  }

  trigger.addEventListener('click', () => {
    if (trigger.textContent !== 'Sign in' && shouldAutoInitCloudAuth()) {
      window.location.href = '/profile/';
      return;
    }
    if (inAppWarn) {
      inAppWarn.hidden = !IN_APP_UA_REGEX.test(navigator.userAgent || '');
    }
    if (statusEl && !isCloudAuthConfigured()) {
      statusEl.textContent =
        'Cloud sync is optional and not yet configured for this environment. Guest mode is fully active.';
    }
    dialog.showModal();
  });

  googleBtn?.addEventListener('click', async () => {
    if (consentBox && !consentBox.checked) {
      if (statusEl) {
        statusEl.textContent = 'Please accept the Privacy Policy and Terms before signing in.';
      }
      consentBox.focus();
      return;
    }
    try {
      if (statusEl) statusEl.textContent = 'Connecting to Google...';
      const adapter = await wireAdapterSync();
      const user = await adapter.signIn();
      if (user) {
        await /** @type {any} */ (adapter).mergeGuestDataWithCloud?.(user);
        updateHeaderForUser(user);
        await updateHomeStatsStrip(user);
        dialog.close();
      }
    } catch (err) {
      if (statusEl) statusEl.textContent = err.message;
    }
  });

  closeBtn?.addEventListener('click', () => dialog.close());
  guestBtn?.addEventListener('click', () => dialog.close());
  copyBtn?.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      copyBtn.textContent = 'Copied!';
    } catch {
      copyBtn.textContent = 'Copy from address bar';
    }
  });
}

function initErrataFormPrefill() {
  const form = document.getElementById('contact-form');
  if (!form) return;
  const params = new URLSearchParams(window.location.search);
  const errataUrl = params.get('errata');
  const qid = params.get('qid');
  const title = params.get('title');
  const msgEl = /** @type {HTMLTextAreaElement | null} */ (form.querySelector('#contact-message'));
  const subjEl = /** @type {HTMLInputElement | null} */ (form.querySelector('#contact-subject'));

  if ((errataUrl || qid) && msgEl && !msgEl.value) {
    const parts = [];
    if (qid) parts.push(`Question ID: ${qid}`);
    if (title) parts.push(`Page: ${title}`);
    if (errataUrl) parts.push(`URL: ${errataUrl}`);
    parts.push('Issue description:\n');
    msgEl.value = parts.join('\n');
    if (subjEl && !subjEl.value) {
      subjEl.value = qid ? `Errata report: ${qid}` : `Errata report: ${title || errataUrl}`;
    }
  }
}

function initServiceWorker() {
  if (!('serviceWorker' in navigator)) return;
  window.addEventListener('load', async () => {
    try {
      const reg = await navigator.serviceWorker.register('/sw.js');
      reg.addEventListener('updatefound', () => {
        const newWorker = reg.installing;
        if (!newWorker) return;
        newWorker.addEventListener('statechange', () => {
          if (newWorker.state === 'installed' && navigator.serviceWorker.controller) {
            const toast = document.getElementById('sw-toast');
            const reloadBtn = document.getElementById('sw-reload-btn');
            if (toast) toast.hidden = false;
            reloadBtn?.addEventListener('click', () => window.location.reload());
          }
        });
      });
    } catch {
      // Service worker registration optional on local dev
    }
  });
}

function initExamAwareSidebar() {
  const selectEl = /** @type {HTMLSelectElement | null} */ (
    document.getElementById('sidebar-exam-select')
  );
  const overviewLink = /** @type {HTMLAnchorElement | null} */ (
    document.getElementById('sidebar-exam-overview-link')
  );
  const pyqLink = /** @type {HTMLAnchorElement | null} */ (
    document.getElementById('sidebar-pyq-link')
  );
  const mockLink = /** @type {HTMLAnchorElement | null} */ (
    document.getElementById('sidebar-mock-link')
  );
  const subjectGroups = Array.from(document.querySelectorAll('.nav-subject-group'));
  const examPills = Array.from(document.querySelectorAll('.exam-bar .exam-pill'));
  if (!selectEl) return;

  const validExamIds = new Set(
    Array.from(selectEl.options)
      .map((o) => o.value)
      .filter((v) => v !== 'all')
  );

  // Detect active exam from URL path (/gate-cs/... or /roadmaps/gate-cs/), query param (?exam=...), or saved preference
  const pathSegments = window.location.pathname.split('/').filter(Boolean);
  const pathSeg = pathSegments[0] || '';
  const secondSeg = pathSegments[1] || '';
  const queryExam = new URLSearchParams(window.location.search).get('exam') || '';
  const pathExam = validExamIds.has(pathSeg)
    ? pathSeg
    : pathSeg === 'roadmaps' && validExamIds.has(secondSeg)
      ? secondSeg
      : '';
  let activeExam = pathExam
    ? pathExam
    : validExamIds.has(queryExam)
      ? queryExam
      : safeGet('se_active_exam') || 'all';

  if (!validExamIds.has(activeExam) && activeExam !== 'all') activeExam = 'all';

  // Ensure the active chapter itself isn't hidden if student navigated directly from another exam
  const currentRow = document.querySelector('.nav-chapter-row[data-current-chapter="true"]');
  if (currentRow && activeExam !== 'all') {
    const rowExams = (currentRow.getAttribute('data-exams') || '').split(',').filter(Boolean);
    if (!rowExams.includes(activeExam)) {
      activeExam = rowExams[0] || 'all';
    }
  }

  const applyExamFilter = (examId) => {
    activeExam = examId;
    safeSet('se_active_exam', examId);
    selectEl.value = examId;

    for (const group of subjectGroups) {
      const rows = Array.from(group.querySelectorAll('.nav-chapter-row'));
      let visibleCount = 0;
      for (const row of rows) {
        const exams = (row.getAttribute('data-exams') || '').split(',').filter(Boolean);
        const show = examId === 'all' || exams.includes(examId);
        row.toggleAttribute('hidden', !show);
        if (show) visibleCount += 1;
      }
      group.toggleAttribute('hidden', visibleCount === 0);
    }

    // Also filter PYQ archive cards if on /pyq/
    const pyqGrid = document.getElementById('pyq-chapters-grid');
    if (pyqGrid) {
      pyqGrid.querySelectorAll('[data-exams]').forEach((card) => {
        const exams = (card.getAttribute('data-exams') || '').split(',').filter(Boolean);
        card.toggleAttribute('hidden', examId !== 'all' && !exams.includes(examId));
      });
    }

    if (overviewLink) {
      if (examId === 'all') {
        overviewLink.hidden = true;
      } else {
        const label = selectEl.options[selectEl.selectedIndex]?.text || examId.toUpperCase();
        overviewLink.href = `/${examId}/`;
        overviewLink.textContent = `${label} Pattern & Syllabus`;
        overviewLink.hidden = false;
      }
    }

    if (pyqLink) pyqLink.href = examId === 'all' ? '/pyq/' : `/pyq/?exam=${encodeURIComponent(examId)}`;
    if (mockLink) mockLink.href = examId === 'all' ? '/mock/' : `/mock/?exam=${encodeURIComponent(examId)}`;

    examPills.forEach((pill) => {
      const pillExam = (pill.getAttribute('href') || '').replace(/\//g, '');
      pill.classList.toggle('is-active', examId !== 'all' && pillExam === examId);
    });
  };

  selectEl.addEventListener('change', () => applyExamFilter(selectEl.value));
  applyExamFilter(activeExam);
}

/**
 * Powers the interactive hierarchical syllabus roadmap (/roadmaps/<exam>/)
 * and progress fill indicators on /roadmaps/, computed from covered topics + attempted questions.
 */
async function initSyllabusRoadmap() {
  const summaryGrid = document.getElementById('roadmaps-directory-grid');
  const root = document.getElementById('syllabus-roadmap');
  if (!summaryGrid && !root) return;

  const readSet = (key) => {
    try {
      return new Set(JSON.parse(safeGet(key) || '[]'));
    } catch {
      return new Set();
    }
  };
  const writeSet = (key, set) => safeSet(key, JSON.stringify(Array.from(set)));
  const uniqueList = (str) => Array.from(new Set((str || '').split(',').filter(Boolean)));

  let attemptedQuestions = new Set();
  try {
    const allProgress = await loadAllProgress();
    attemptedQuestions = new Set(
      (allProgress || []).filter((p) => p && p.attempted && p.questionId).map((p) => p.questionId)
    );
  } catch {
    attemptedQuestions = new Set();
  }

  if (summaryGrid) {
    const doneChapters = readSet('se_completed_chapters');
    const doneTopics = readSet('se_completed_topics');

    summaryGrid.querySelectorAll('[data-roadmap-summary]').forEach((card) => {
      const chKeys = uniqueList(card.getAttribute('data-chapters'));
      const topicKeys = uniqueList(card.getAttribute('data-topics'));
      const qIds = uniqueList(card.getAttribute('data-question-ids'));

      const coveredTopics = topicKeys.filter((tKey) => {
        const parts = tKey.split('/');
        const parentCh = parts.length >= 2 ? `${parts[0]}/${parts[1]}` : '';
        return doneTopics.has(tKey) || (parentCh && doneChapters.has(parentCh));
      }).length;
      const doneQs = qIds.filter((q) => attemptedQuestions.has(q)).length;

      const totalUnits = topicKeys.length + qIds.length || chKeys.length || 1;
      const doneUnits =
        topicKeys.length + qIds.length > 0
          ? coveredTopics + doneQs
          : chKeys.filter((k) => doneChapters.has(k)).length;
      const pct = Math.min(100, Math.round((doneUnits / totalUnits) * 100));

      /** @type {HTMLElement} */ (card).style.setProperty('--fill-pct', `${pct}%`);
      const countEl = card.querySelector('[data-roadmap-summary-count]');
      const barEl = card.querySelector('[data-roadmap-summary-bar]');
      if (countEl) countEl.textContent = `${pct}% (${doneUnits}/${totalUnits})`;
      if (barEl) /** @type {HTMLElement} */ (barEl).style.width = `${pct}%`;
    });
  }

  if (!root) return;

  const tiers = Array.from(root.querySelectorAll('.roadmap-tier'));
  const subjectGroups = Array.from(root.querySelectorAll('[data-roadmap-subject-group]'));
  const filterInput = /** @type {HTMLInputElement | null} */ (
    document.getElementById('roadmap-filter-input')
  );
  const subjectBtns = Array.from(root.querySelectorAll('[data-roadmap-subject]'));
  const statusBtns = Array.from(root.querySelectorAll('[data-roadmap-status]'));
  const toggleAllBtn = document.getElementById('roadmap-toggle-all');
  const progressBadge = document.getElementById('roadmap-progress-badge');
  const progressFill = document.getElementById('roadmap-progress-fill');
  const rootBox = document.getElementById('roadmap-root-box');
  const rootPctBadge = document.getElementById('roadmap-root-pct');
  const emptyState = document.getElementById('roadmap-empty-state');
  const resetBtn = document.getElementById('roadmap-reset-filters');

  let activeSubject = 'all';
  let activeStatus = 'all';

  const syncCompletionState = () => {
    const doneChapters = readSet('se_completed_chapters');
    const doneTopics = readSet('se_completed_topics');
    let examDone = 0;
    let examTotal = 0;

    for (const group of subjectGroups) {
      const subjNode = /** @type {HTMLElement | null} */ (
        group.querySelector('.roadmap-subject-node')
      );
      const subjPctEl = group.querySelector('[data-subject-pct]');
      const groupTiers = Array.from(group.querySelectorAll('.roadmap-tier'));
      let subjDone = 0;
      let subjTotal = 0;

      for (const tier of groupTiers) {
        const chKey = tier.getAttribute('data-chapter-tier') || '';
        const chMarkedDone = Boolean(chKey && doneChapters.has(chKey));
        const chQIds = uniqueList(tier.getAttribute('data-question-ids'));
        const topicNodes = Array.from(tier.querySelectorAll('.roadmap-topic-node'));
        let topicsCovered = 0;

        for (const tNode of topicNodes) {
          const tKey = tNode.getAttribute('data-topic-key') || '';
          const tCovered = Boolean(chMarkedDone || (tKey && doneTopics.has(tKey)));
          if (tCovered) topicsCovered += 1;

          const tQIds = uniqueList(tNode.getAttribute('data-question-ids'));
          const tQDone = tQIds.filter((q) => attemptedQuestions.has(q)).length;
          const tTotal = 1 + tQIds.length;
          const tDone = (tCovered ? 1 : 0) + tQDone;
          const tPct = Math.min(100, Math.round((tDone / tTotal) * 100));

          /** @type {HTMLElement} */ (tNode).style.setProperty('--fill-pct', `${tPct}%`);
          tNode.setAttribute('data-covered', String(tCovered || tPct === 100));

          const tPctEl = tNode.querySelector('[data-topic-pct]');
          if (tPctEl) {
            tPctEl.textContent =
              tQIds.length > 0 ? `${tPct}% · ${tQDone}/${tQIds.length} Qs` : `${tPct}%`;
          }
          const tBtn = tNode.querySelector('[data-roadmap-topic-done]');
          if (tBtn) {
            tBtn.setAttribute('aria-pressed', String(tCovered));
            tBtn.textContent = tCovered ? '✓ Covered' : 'Cover Topic';
          }
        }

        const chQDone = chQIds.filter((q) => attemptedQuestions.has(q)).length;
        const chTotal = topicNodes.length + chQIds.length || 1;
        const chDoneUnits =
          topicNodes.length + chQIds.length > 0
            ? topicsCovered + chQDone
            : chMarkedDone
              ? 1
              : 0;
        const chPct = Math.min(100, Math.round((chDoneUnits / chTotal) * 100));
        const isTierDone = chMarkedDone || chPct === 100;

        tier.setAttribute('data-completed', String(isTierDone));
        const chCard = /** @type {HTMLElement | null} */ (
          tier.querySelector('.roadmap-chapter-card')
        );
        if (chCard) chCard.style.setProperty('--fill-pct', `${chPct}%`);

        const chPctEl = tier.querySelector('[data-chapter-pct]');
        if (chPctEl) {
          chPctEl.textContent =
            chQIds.length > 0 ? `${chPct}% · ${chQDone}/${chQIds.length} Qs` : `${chPct}%`;
        }
        const doneBtn = tier.querySelector('[data-roadmap-done]');
        if (doneBtn) {
          doneBtn.setAttribute('aria-pressed', String(chMarkedDone));
          doneBtn.textContent = chMarkedDone ? '✓ Done' : 'Mark Done';
        }

        subjDone += chDoneUnits;
        subjTotal += chTotal;
      }

      const subjPct = subjTotal > 0 ? Math.min(100, Math.round((subjDone / subjTotal) * 100)) : 0;
      if (subjNode) subjNode.style.setProperty('--fill-pct', `${subjPct}%`);
      if (subjPctEl) subjPctEl.textContent = `${subjPct}% covered`;

      examDone += subjDone;
      examTotal += subjTotal;
    }

    const examPct = examTotal > 0 ? Math.min(100, Math.round((examDone / examTotal) * 100)) : 0;
    if (rootBox) rootBox.style.setProperty('--fill-pct', `${examPct}%`);
    if (rootPctBadge) rootPctBadge.textContent = `${examPct}% mastered`;
    if (progressBadge) progressBadge.textContent = `${examPct}% (${examDone}/${examTotal})`;
    if (progressFill) progressFill.style.width = `${examPct}%`;
  };

  const applyFilters = () => {
    const query = (filterInput?.value || '').trim().toLowerCase();
    let visibleTiers = 0;

    for (const group of subjectGroups) {
      const subjId = group.getAttribute('data-roadmap-subject-group') || '';
      const groupTiers = Array.from(group.querySelectorAll('.roadmap-tier'));
      let groupVisible = 0;

      for (const tier of groupTiers) {
        const isDone = tier.getAttribute('data-completed') === 'true';
        const matchSubj = activeSubject === 'all' || subjId === activeSubject;
        const matchStatus =
          activeStatus === 'all' ||
          (activeStatus === 'done' && isDone) ||
          (activeStatus === 'pending' && !isDone);
        const searchBlob = tier.getAttribute('data-search') || '';
        const matchQuery = !query || searchBlob.includes(query);

        const showTier = matchSubj && matchStatus && matchQuery;
        tier.toggleAttribute('hidden', !showTier);
        if (showTier) {
          groupVisible += 1;
          visibleTiers += 1;
        }
      }

      group.toggleAttribute('hidden', groupVisible === 0);
    }

    if (emptyState) emptyState.hidden = visibleTiers > 0;
  };

  root.querySelectorAll('[data-roadmap-done]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const chKey = btn.getAttribute('data-roadmap-done');
      if (!chKey) return;
      const doneChapters = readSet('se_completed_chapters');
      const doneTopics = readSet('se_completed_topics');
      const tier = btn.closest('.roadmap-tier');
      const topicKeys = tier
        ? Array.from(tier.querySelectorAll('.roadmap-topic-node'))
            .map((n) => n.getAttribute('data-topic-key') || '')
            .filter(Boolean)
        : [];

      if (doneChapters.has(chKey)) {
        doneChapters.delete(chKey);
        topicKeys.forEach((tk) => doneTopics.delete(tk));
      } else {
        doneChapters.add(chKey);
        topicKeys.forEach((tk) => doneTopics.add(tk));
      }
      writeSet('se_completed_chapters', doneChapters);
      writeSet('se_completed_topics', doneTopics);
      syncCompletionState();
      applyFilters();
    });
  });

  root.querySelectorAll('[data-roadmap-topic-done]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const tKey = btn.getAttribute('data-roadmap-topic-done');
      if (!tKey) return;
      const tNode = btn.closest('.roadmap-topic-node');
      const chKey = tNode?.getAttribute('data-chapter-key') || '';
      const tier = btn.closest('.roadmap-tier');
      const doneChapters = readSet('se_completed_chapters');
      const doneTopics = readSet('se_completed_topics');

      const siblingKeys = tier
        ? Array.from(tier.querySelectorAll('.roadmap-topic-node'))
            .map((n) => n.getAttribute('data-topic-key') || '')
            .filter(Boolean)
        : [];

      const wasCovered = doneTopics.has(tKey) || (chKey && doneChapters.has(chKey));
      if (wasCovered) {
        if (chKey && doneChapters.has(chKey)) {
          doneChapters.delete(chKey);
          siblingKeys.forEach((sk) => {
            if (sk !== tKey) doneTopics.add(sk);
          });
        }
        doneTopics.delete(tKey);
      } else {
        doneTopics.add(tKey);
        if (chKey && siblingKeys.length > 0 && siblingKeys.every((sk) => doneTopics.has(sk))) {
          doneChapters.add(chKey);
        }
      }

      writeSet('se_completed_chapters', doneChapters);
      writeSet('se_completed_topics', doneTopics);
      syncCompletionState();
      applyFilters();
    });
  });

  root.querySelectorAll('[data-roadmap-topics-toggle]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const tier = btn.closest('.roadmap-tier');
      if (!tier) return;
      const collapsed = tier.getAttribute('data-topics-collapsed') === 'true';
      const nextExpanded = collapsed;
      tier.setAttribute('data-topics-collapsed', nextExpanded ? 'false' : 'true');
      btn.setAttribute('aria-expanded', String(nextExpanded));
    });
  });

  if (toggleAllBtn) {
    toggleAllBtn.addEventListener('click', () => {
      const currentlyExpanded = toggleAllBtn.getAttribute('aria-pressed') === 'true';
      const nextExpanded = !currentlyExpanded;
      toggleAllBtn.setAttribute('aria-pressed', String(nextExpanded));
      toggleAllBtn.textContent = nextExpanded ? 'Collapse Topics' : 'Expand Topics';
      for (const tier of tiers) {
        tier.setAttribute('data-topics-collapsed', nextExpanded ? 'false' : 'true');
        const btn = tier.querySelector('[data-roadmap-topics-toggle]');
        btn?.setAttribute('aria-expanded', String(nextExpanded));
      }
    });
  }

  subjectBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      activeSubject = btn.getAttribute('data-roadmap-subject') || 'all';
      subjectBtns.forEach((b) => b.setAttribute('aria-pressed', String(b === btn)));
      applyFilters();
    });
  });

  statusBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      activeStatus = btn.getAttribute('data-roadmap-status') || 'all';
      statusBtns.forEach((b) => b.setAttribute('aria-pressed', String(b === btn)));
      applyFilters();
    });
  });

  filterInput?.addEventListener('input', applyFilters);

  resetBtn?.addEventListener('click', () => {
    activeSubject = 'all';
    activeStatus = 'all';
    if (filterInput) filterInput.value = '';
    subjectBtns.forEach((b) =>
      b.setAttribute('aria-pressed', String(b.getAttribute('data-roadmap-subject') === 'all'))
    );
    statusBtns.forEach((b) =>
      b.setAttribute('aria-pressed', String(b.getAttribute('data-roadmap-status') === 'all'))
    );
    applyFilters();
  });

  syncCompletionState();
  applyFilters();
}

function initAdminLiveMathPreview() {
  const inputs = Array.from(document.querySelectorAll('[data-admin-math-src]'));
  if (inputs.length === 0) return;

  inputs.forEach((inputEl) => {
    const outId = inputEl.getAttribute('data-admin-math-src');
    const outEl = outId ? document.getElementById(outId) : null;
    if (!outEl) return;

    let timer = null;
    const renderNow = async () => {
      const val =
        inputEl instanceof HTMLTextAreaElement || inputEl instanceof HTMLInputElement
          ? inputEl.value
          : '';
      const mod = await import('./katex-loader.js');
      outEl.innerHTML = await mod.renderMathRichText(val);
    };

    inputEl.addEventListener('input', () => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        renderNow().catch(() => {});
      }, 220);
    });
    renderNow().catch(() => {});
  });
}

initThemeAndDisplayControls();
initMobileDrawer();
initExamAwareSidebar();
initSyllabusRoadmap().catch(() => {});
initNoteEnhancements();
initHomeDashboard();
initSearchDialog();
initAuthModalShell();
initErrataFormPrefill();
initServiceWorker();
initAdminLiveMathPreview();
