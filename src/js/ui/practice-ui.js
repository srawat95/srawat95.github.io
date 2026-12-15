/**
 * Accessible, mobile-first interactive Practice & Test Engine UI controller.
 * Mounts on #practice-root for chapter practice, mock builder, and bookmarks/SRS review.
 * Lazy-loads KaTeX and Virtual Calculator only when needed to stay inside JS budgets.
 */
import {
  fetchManifest,
  fetchTaxonomy,
  loadAllProgress,
  loadQuestionProgress,
  recordQuestionInteraction,
} from '../api/index.js';
import { getLatestIncompleteAttempt } from '../engine/state-store.js';
import { isResponseAttempted, scoreQuestion } from '../engine/evaluator.js';
import { computeNextReview } from '../engine/srs.js';
import { loadSessionQuestions, TestSession } from '../engine/test-runner.js';
import { downloadJsonExport } from '../engine/analytics.js';
import { renderMathRichText } from './katex-loader.js';
import { mountNatKeypad } from './nat-keypad.js';

const rootEl = document.getElementById('practice-root');
const PAGE_SIZES = [1, 5, 10, 15, 20];

function getSavedPageSize() {
  try {
    const val = Number(localStorage.getItem('se_per_page') || 1);
    return PAGE_SIZES.includes(val) ? val : 1;
  } catch {
    return 1;
  }
}

function savePageSize(val) {
  try {
    localStorage.setItem('se_per_page', String(val));
  } catch {
    // Ignore storage restriction
  }
}

function formatClock(totalSec) {
  const s = Math.max(0, Math.floor(totalSec));
  const hrs = Math.floor(s / 3600);
  const mins = Math.floor((s % 3600) / 60);
  const secs = s % 60;
  const pad = (n) => String(n).padStart(2, '0');
  return hrs > 0 ? `${hrs}:${pad(mins)}:${pad(secs)}` : `${pad(mins)}:${pad(secs)}`;
}

async function setRichHtml(el, text) {
  el.innerHTML = await renderMathRichText(text);
}

/**
 * Renders the Mock & Custom Test Builder on /mock/.
 */
async function renderMockBuilder(container) {
  const [taxonomy, manifest] = await Promise.all([fetchTaxonomy(), fetchManifest()]);
  let activeExam = new URLSearchParams(window.location.search).get('exam') || '';
  if (!activeExam) {
    try {
      activeExam = localStorage.getItem('se_active_exam') || 'all';
    } catch {
      activeExam = 'all';
    }
  }
  const chapExamsMap = new Map();
  for (const s of taxonomy.subjects || []) {
    for (const c of s.chapters || []) {
      chapExamsMap.set(`${s.id}/${c.id}`, c.exams || []);
    }
  }
  container.innerHTML = '';

  const h1 = document.createElement('h1');
  h1.textContent = 'Mock Tests & Custom Test Builder';

  const quickCard = document.createElement('section');
  quickCard.className = 'card';
  quickCard.innerHTML = '<h2>Exam-Pattern Mocks &amp; Daily Challenge</h2><p>Launches using official exam config JSON (marking, duration, tools).</p>';
  const btnRow = document.createElement('div');
  btnRow.className = 'actions-row';

  const dailyBtn = document.createElement('button');
  dailyBtn.type = 'button';
  dailyBtn.className = activeExam === 'all' ? 'btn btn--primary' : 'btn';
  dailyBtn.textContent = 'Start Daily Challenge (5 Qs)';
  dailyBtn.addEventListener('click', () => startSession({ mode: 'daily', scopeKey: 'daily', limit: 5 }));
  btnRow.appendChild(dailyBtn);

  for (const exam of taxonomy.exams || []) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = exam.id === activeExam ? 'btn btn--primary' : 'btn';
    b.textContent = `${exam.shortName} Mock`;
    b.addEventListener('click', () =>
      startSession({ mode: 'mock', examId: exam.id, scopeKey: `mock:${exam.id}` })
    );
    btnRow.appendChild(b);
  }
  quickCard.appendChild(btnRow);

  // Custom Test Builder form
  const customForm = document.createElement('form');
  customForm.className = 'card';
  customForm.innerHTML = `
    <h2>Custom Practice Builder</h2>
    <fieldset style="border: 1px solid var(--border); border-radius: var(--radius-sm); padding: 0.75rem;">
      <legend>Select Chapters</legend>
      <div id="custom-chapters-list" style="display: grid; gap: 0.35rem;"></div>
    </fieldset>
    <div class="actions-row">
      <label>Difficulty:
        <select id="custom-diff">
          <option value="all">All (1–5)</option>
          <option value="1,2">Easy (1–2)</option>
          <option value="3">Medium (3)</option>
          <option value="4,5">Hard (4–5)</option>
        </select>
      </label>
      <label>Questions:
        <input id="custom-limit" type="number" min="1" max="50" value="10" style="width: 90px;">
      </label>
      <label>Timer (min, 0 = untimed):
        <input id="custom-mins" type="number" min="0" max="180" value="15" style="width: 90px;">
      </label>
    </div>
    <div><button type="submit" class="btn btn--primary">Build &amp; Start Custom Test</button></div>
  `;

  const chapListEl = customForm.querySelector('#custom-chapters-list');
  for (const ch of manifest.chapters || []) {
    const lbl = document.createElement('label');
    lbl.style.display = 'flex';
    lbl.style.alignItems = 'center';
    lbl.style.gap = '0.5rem';
    const cb = document.createElement('input');
    cb.type = 'checkbox';
    const chExams = chapExamsMap.get(`${ch.subject}/${ch.chapter}`) || [];
    cb.checked = activeExam === 'all' || chExams.includes(activeExam);
    cb.value = `${ch.subject}/${ch.chapter}`;
    cb.style.minHeight = '20px';
    lbl.append(cb, `${ch.subject} / ${ch.chapter} (${ch.questionCount} Qs)`);
    chapListEl?.appendChild(lbl);
  }

  customForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const selected = Array.from(customForm.querySelectorAll('#custom-chapters-list input:checked')).map(
      (el) => {
        const [subject, chapter] = /** @type {HTMLInputElement} */ (el).value.split('/');
        return { subject, chapter };
      }
    );
    if (selected.length === 0) return;

    const diffVal = /** @type {HTMLSelectElement} */ (customForm.querySelector('#custom-diff')).value;
    const difficultyFilter = diffVal === 'all' ? undefined : diffVal.split(',').map(Number);
    const limit = Number(/** @type {HTMLInputElement} */ (customForm.querySelector('#custom-limit')).value) || 10;
    const mins = Number(/** @type {HTMLInputElement} */ (customForm.querySelector('#custom-mins')).value) || 0;

    startSession({
      mode: 'custom',
      scopeKey: 'custom',
      chapters: selected,
      difficultyFilter,
      limit,
      durationSec: mins * 60,
      instantCheck: mins === 0,
    });
  });

  container.append(h1, quickCard, customForm);
}

/**
 * Renders the Bookmarks & Spaced Repetition Review launcher on /bookmarks/.
 */
async function renderBookmarksView(container) {
  const progress = await loadAllProgress();
  const bookmarked = progress.filter((p) => p.bookmarked);
  const wrongOrDue = progress.filter((p) => p.attempted && !p.correct);

  container.innerHTML = '';
  const card = document.createElement('div');
  card.className = 'card';
  card.innerHTML = `
    <h1>Revision Queue &amp; Bookmarks</h1>
    <p>Bookmarked questions: <strong>${bookmarked.length}</strong> &middot; Incorrect / needing review: <strong>${wrongOrDue.length}</strong></p>
  `;

  const actions = document.createElement('div');
  actions.className = 'actions-row';

  const revBtn = document.createElement('button');
  revBtn.type = 'button';
  revBtn.className = 'btn btn--primary';
  revBtn.textContent = 'Practice Bookmarked & Wrong';
  revBtn.disabled = bookmarked.length + wrongOrDue.length === 0;
  revBtn.addEventListener('click', () => startSession({ mode: 'revision', scopeKey: 'revision' }));

  const srsBtn = document.createElement('button');
  srsBtn.type = 'button';
  srsBtn.className = 'btn';
  srsBtn.textContent = 'Spaced Repetition Due Queue';
  srsBtn.addEventListener('click', () => startSession({ mode: 'srs', scopeKey: 'srs' }));

  const homeLink = document.createElement('a');
  homeLink.href = '/physics/kinematics/practice/';
  homeLink.className = 'btn';
  homeLink.textContent = 'Open Kinematics Practice';

  actions.append(revBtn, srsBtn, homeLink);
  card.appendChild(actions);
  container.appendChild(card);
}

/**
 * Starts or resumes a practice/test session and mounts the interactive UI.
 */
async function startSession(opts) {
  if (!rootEl) return;
  rootEl.innerHTML = '<div class="question-card"><p>Preparing questions...</p></div>';

  const { questions, examConfig } = await loadSessionQuestions(opts);
  if (questions.length === 0) {
    rootEl.innerHTML = `
      <div class="callout callout--note">
        <p class="callout__title">No Matching Questions Found</p>
        <p>Try widening your filters or bookmarking/attempting questions in a chapter first.</p>
        <a href="/physics/kinematics/practice/" class="btn btn--primary">Practice Kinematics</a>
      </div>
    `;
    return;
  }

  const existing = await getLatestIncompleteAttempt(opts.scopeKey);
  if (existing && !opts.ignoreExisting && existing.questionIds?.length === questions.length) {
    rootEl.innerHTML = '';
    const promptCard = document.createElement('div');
    promptCard.className = 'callout callout--note';
    promptCard.innerHTML = `
      <p class="callout__title">Resume Interrupted Session?</p>
      <p>You have an unfinished ${existing.mode} session (${Object.keys(existing.responses || {}).length}/${questions.length} answered).</p>
    `;
    const row = document.createElement('div');
    row.className = 'actions-row';
    const resumeBtn = document.createElement('button');
    resumeBtn.type = 'button';
    resumeBtn.className = 'btn btn--primary';
    resumeBtn.textContent = 'Resume Session';
    resumeBtn.addEventListener('click', () =>
      mountRunner(new TestSession({ ...opts, questions, examConfig, existingAttempt: existing }))
    );
    const freshBtn = document.createElement('button');
    freshBtn.type = 'button';
    freshBtn.className = 'btn';
    freshBtn.textContent = 'Start Fresh';
    freshBtn.addEventListener('click', () =>
      mountRunner(new TestSession({ ...opts, questions, examConfig }))
    );
    row.append(resumeBtn, freshBtn);
    promptCard.appendChild(row);
    rootEl.appendChild(promptCard);
    return;
  }

  mountRunner(new TestSession({ ...opts, questions, examConfig }));
}

function mountRunner(session) {
  if (!rootEl) return;
  let lang = document.documentElement.lang === 'hi' ? 'hi' : 'en';
  let perPage = getSavedPageSize();
  let timerHandle = null;

  // Build static outer shell
  rootEl.innerHTML = `
    <div class="practice-topbar">
      <div class="practice-topbar__row">
        <div class="actions-row">
          <span class="badge">${session.mode.toUpperCase()}</span>
          <span id="q-counter" aria-live="polite" style="font-weight: 700;"></span>
          <span id="answered-badge" class="badge badge--success">0/${session.questions.length} answered</span>
        </div>
        <div class="actions-row">
          <span id="session-timer" class="timer-pill" aria-live="off">00:00</span>
          <button type="button" class="btn" id="lang-switch-btn">EN/HI</button>
          <button type="button" class="btn" id="vcalc-open-btn" hidden>Calculator</button>
          <button type="button" class="btn" id="palette-open-btn">Palette</button>
        </div>
      </div>
      <div class="progress-track" aria-hidden="true">
        <div class="progress-fill" id="practice-progress-fill" style="width: 0%;"></div>
      </div>
    </div>

    <div id="filter-bar" class="actions-row" style="font-size: 0.88rem; justify-content: space-between;">
      <div class="actions-row">
        <label>Topic:
          <select id="filter-topic"><option value="all">All Topics</option></select>
        </label>
        <label>Difficulty:
          <select id="filter-diff">
            <option value="all">All</option>
            <option value="1">1 (Easy)</option>
            <option value="2">2</option>
            <option value="3">3 (Med)</option>
            <option value="4">4</option>
            <option value="5">5 (Hard)</option>
          </select>
        </label>
      </div>
      <label>Show:
        <select id="per-page-select" aria-label="Questions per page">
          ${PAGE_SIZES.map((n) => `<option value="${n}" ${n === perPage ? 'selected' : ''}>${n} / page</option>`).join('')}
        </select>
      </label>
    </div>

    <div id="question-stage" class="question-stack"></div>

    <div class="practice-bottombar" role="region" aria-label="Question controls">
      <button type="button" class="btn" id="btn-prev">Prev</button>
      <button type="button" class="btn" id="btn-mark">Mark</button>
      <button type="button" class="btn" id="btn-clear">Clear</button>
      <button type="button" class="btn btn--primary" id="btn-next">Save &amp; Next</button>
      <button type="button" class="btn btn--primary" id="btn-submit">Submit</button>
    </div>

    <dialog id="palette-dialog" class="se-dialog" aria-labelledby="palette-title">
      <div class="actions-row" style="justify-content: space-between;">
        <h2 id="palette-title" style="margin: 0;">Question Palette</h2>
        <button type="button" class="icon-btn" id="palette-close" aria-label="Close palette">✕</button>
      </div>
      <p style="font-size: 0.85rem; color: var(--text-muted);">
        Green: Answered &middot; Purple: Marked &middot; Amber: Unanswered &middot; White: Not Visited
      </p>
      <div id="palette-grid" class="palette-grid"></div>
    </dialog>
  `;

  const counterEl = /** @type {HTMLElement} */ (rootEl.querySelector('#q-counter'));
  const answeredBadgeEl = /** @type {HTMLElement} */ (rootEl.querySelector('#answered-badge'));
  const progressFillEl = /** @type {HTMLElement} */ (rootEl.querySelector('#practice-progress-fill'));
  const timerEl = /** @type {HTMLElement} */ (rootEl.querySelector('#session-timer'));

  const updateProgressBar = () => {
    const answeredCount = session.questions.filter((q) =>
      isResponseAttempted(session.responses[q.id])
    ).length;
    const total = session.questions.length || 1;
    answeredBadgeEl.textContent = `${answeredCount}/${session.questions.length} answered`;
    progressFillEl.style.width = `${Math.round((answeredCount / total) * 100)}%`;
  };
  const stageEl = /** @type {HTMLElement} */ (rootEl.querySelector('#question-stage'));
  const paletteDialog = /** @type {HTMLDialogElement} */ (rootEl.querySelector('#palette-dialog'));
  const paletteGrid = /** @type {HTMLElement} */ (rootEl.querySelector('#palette-grid'));
  const vcalcBtn = /** @type {HTMLButtonElement} */ (rootEl.querySelector('#vcalc-open-btn'));

  // Populate topic filter
  const topicSel = /** @type {HTMLSelectElement} */ (rootEl.querySelector('#filter-topic'));
  const allTopics = new Set(session.questions.flatMap((q) => q.topics || []));
  for (const t of allTopics) {
    const opt = document.createElement('option');
    opt.value = t;
    opt.textContent = t;
    topicSel.appendChild(opt);
  }

  // Show virtual calculator if allowed by exam config (lazy-loaded on click)
  if (session.examConfig?.allowedTools?.virtualCalculator) {
    vcalcBtn.hidden = false;
    vcalcBtn.addEventListener('click', async () => {
      const mod = await import('./virtual-calc.js');
      mod.openVirtualCalculator();
    });
  }

  // Timer tick (counts down if timed, or counts up elapsed)
  let elapsedUp = Object.values(session.timeSpentById || {}).reduce(
    (sum, sec) => sum + Number(sec || 0),
    0
  );
  const updateTimerDisplay = () => {
    if (session.durationSec > 0) {
      timerEl.textContent = formatClock(session.remainingSec);
      timerEl.classList.toggle('timer-pill--low', session.remainingSec <= 120);
    } else {
      timerEl.textContent = formatClock(elapsedUp);
    }
  };
  updateTimerDisplay();

  timerHandle = window.setInterval(() => {
    if (session.submittedAt) return;
    session.recordTick(1);
    elapsedUp += 1;
    updateTimerDisplay();
    if (session.durationSec > 0 && session.remainingSec === 0) {
      handleSubmit();
    }
  }, 1000);

  // Auto-save on page hide / app switching on mobile
  const onVisibility = () => {
    if (document.visibilityState === 'hidden') {
      session.persist();
    }
  };
  document.addEventListener('visibilitychange', onVisibility);

  async function renderPalette() {
    paletteGrid.innerHTML = '';
    session.questions.forEach((q, idx) => {
      const state = session.getPaletteState(q.id);
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'palette-btn';
      btn.textContent = String(idx + 1);
      btn.setAttribute('data-state', state);
      btn.setAttribute('aria-label', `Question ${idx + 1}, status ${state}`);
      if (idx === session.currentIndex) btn.setAttribute('aria-current', 'true');
      btn.addEventListener('click', async () => {
        await session.goTo(idx);
        paletteDialog.close();
        await renderCurrentQuestion(q.id);
      });
      paletteGrid.appendChild(btn);
    });
  }

  /**
   * Builds a single accessible question card DOM node for index `idx`.
   * Allows rendering 1, 5, 10, 15, or 20 independent cards per page.
   */
  async function buildQuestionCard(q, idx) {
    const card = document.createElement('article');
    card.className = 'question-card';
    card.id = `q-card-${q.id}`;
    if (idx === session.currentIndex) card.classList.add('is-active-card');

    const activateCard = () => {
      if (session.currentIndex !== idx) {
        session.currentIndex = idx;
        stageEl.querySelectorAll('.question-card').forEach((c) => c.classList.remove('is-active-card'));
        card.classList.add('is-active-card');
      }
    };
    card.addEventListener('pointerdown', activateCard);
    card.addEventListener('focusin', activateCard);

    const content = q.language?.[lang] || q.language?.en;
    const prog = await loadQuestionProgress(q.id);

    // Header row: question number, badges, mark, bookmark, errata
    const metaRow = document.createElement('div');
    metaRow.className = 'actions-row';
    metaRow.style.justifyContent = 'space-between';
    metaRow.innerHTML = `
      <div class="actions-row">
        <strong>Q${idx + 1}</strong>
        <span class="badge">${q.id}</span>
        <span class="badge">${q.type.replace('_', ' ').toUpperCase()}</span>
        <span class="badge">Diff ${q.difficulty}/5</span>
        ${q.source?.kind === 'pyq' ? `<span class="badge">${q.source.exam?.toUpperCase()} ${q.source.year || ''}</span>` : ''}
      </div>
    `;
    const toolRow = document.createElement('div');
    toolRow.className = 'actions-row';

    const markCardBtn = document.createElement('button');
    markCardBtn.type = 'button';
    markCardBtn.className = 'btn';
    const isMarkedInit = session.marked.has(q.id);
    markCardBtn.setAttribute('aria-pressed', String(isMarkedInit));
    markCardBtn.textContent = isMarkedInit ? 'Marked' : 'Mark';
    markCardBtn.addEventListener('click', async () => {
      await session.toggleMark(q.id);
      const nextMarked = session.marked.has(q.id);
      markCardBtn.setAttribute('aria-pressed', String(nextMarked));
      markCardBtn.textContent = nextMarked ? 'Marked' : 'Mark';
    });

    const bmBtn = document.createElement('button');
    bmBtn.type = 'button';
    bmBtn.className = 'btn';
    bmBtn.setAttribute('aria-pressed', String(Boolean(prog?.bookmarked)));
    bmBtn.textContent = prog?.bookmarked ? '★ Bookmarked' : '☆ Bookmark';
    bmBtn.addEventListener('click', async () => {
      const nextBm = bmBtn.getAttribute('aria-pressed') !== 'true';
      await recordQuestionInteraction({
        questionId: q.id,
        subject: q.subject,
        chapter: q.chapter,
        bookmarked: nextBm,
      });
      bmBtn.setAttribute('aria-pressed', String(nextBm));
      bmBtn.textContent = nextBm ? '★ Bookmarked' : '☆ Bookmark';
    });

    const errLink = document.createElement('a');
    errLink.className = 'btn';
    errLink.href = `/contact/?qid=${encodeURIComponent(q.id)}&errata=${encodeURIComponent(location.pathname)}`;
    errLink.textContent = 'Report Error';

    toolRow.append(markCardBtn, bmBtn, errLink);
    metaRow.appendChild(toolRow);
    card.appendChild(metaRow);

    // Optional paragraph stem
    if (content.paragraphText) {
      const para = document.createElement('div');
      para.className = 'callout callout--note';
      await setRichHtml(para, content.paragraphText);
      card.appendChild(para);
    }

    // Question statement
    const stmt = document.createElement('div');
    stmt.style.margin = '0.75rem 0';
    await setRichHtml(stmt, content.statement);
    card.appendChild(stmt);

    // Assertion / Reason block
    if (content.assertion && content.reason) {
      const arBox = document.createElement('div');
      arBox.className = 'callout';
      const pA = document.createElement('p');
      const pR = document.createElement('p');
      await setRichHtml(pA, `Assertion (A): ${content.assertion}`);
      await setRichHtml(pR, `Reason (R): ${content.reason}`);
      arBox.append(pA, pR);
      card.appendChild(arBox);
    }

    // Match-the-columns table
    if (content.matchColumns) {
      const wrap = document.createElement('div');
      wrap.className = 'table-scroll';
      const table = document.createElement('table');
      table.innerHTML = '<thead><tr><th>List I</th><th>List II</th></tr></thead><tbody></tbody>';
      const tbody = table.querySelector('tbody');
      const rows = Math.max(content.matchColumns.left.length, content.matchColumns.right.length);
      for (let i = 0; i < rows; i += 1) {
        const l = content.matchColumns.left[i];
        const r = content.matchColumns.right[i];
        const tr = document.createElement('tr');
        const td1 = document.createElement('td');
        const td2 = document.createElement('td');
        if (l) await setRichHtml(td1, `${l.id}. ${l.text}`);
        if (r) await setRichHtml(td2, `${r.id}. ${r.text}`);
        tr.append(td1, td2);
        tbody?.appendChild(tr);
      }
      wrap.appendChild(table);
      card.appendChild(wrap);
    }

    // Question diagrams
    for (const img of q.images || []) {
      const fig = document.createElement('figure');
      const imageEl = document.createElement('img');
      imageEl.src = img.src;
      imageEl.alt = img.alt;
      if (img.width) imageEl.width = img.width;
      if (img.height) imageEl.height = img.height;
      imageEl.loading = 'lazy';
      fig.appendChild(imageEl);
      card.appendChild(fig);
    }

    // Answer input controls
    const currentResp = session.responses[q.id];
    const displayOptions = session.getDisplayOptions(q, lang);

    if (displayOptions.length > 0) {
      const isMulti = q.type === 'mcq_multi' || q.type === 'msq';
      const ul = document.createElement('ul');
      ul.className = 'option-list';
      const selectedSet = new Set(Array.isArray(currentResp) ? currentResp : currentResp ? [currentResp] : []);

      for (const opt of displayOptions) {
        const li = document.createElement('li');
        const label = document.createElement('label');
        label.className = 'option-label';
        const input = document.createElement('input');
        input.type = isMulti ? 'checkbox' : 'radio';
        input.name = `q-${q.id}`;
        input.value = opt.id;
        input.checked = selectedSet.has(opt.id);
        input.addEventListener('change', async () => {
          if (isMulti) {
            const checked = Array.from(ul.querySelectorAll('input:checked')).map(
              (el) => /** @type {HTMLInputElement} */ (el).value
            );
            await session.setResponse(q.id, checked);
          } else {
            await session.setResponse(q.id, opt.id);
          }
          updateProgressBar();
        });
        const span = document.createElement('span');
        await setRichHtml(span, `${opt.id}. ${opt.text}`);
        label.append(input, span);
        li.appendChild(label);
        ul.appendChild(li);
      }
      card.appendChild(ul);
    } else {
      // Numeric / Integer / NAT / Fill-blank input
      const inputWrap = document.createElement('div');
      const lbl = document.createElement('label');
      lbl.textContent = q.type === 'fill_blank' ? 'Your Answer:' : 'Enter Numerical Value:';
      const inp = document.createElement('input');
      inp.type = 'text';
      inp.inputMode = q.type === 'fill_blank' ? 'text' : 'decimal';
      inp.value = currentResp ? String(currentResp) : '';
      inp.placeholder = q.type === 'integer' ? 'Integer (e.g. 30)' : 'Type answer...';
      inp.style.display = 'block';
      inp.style.width = '100%';
      inp.style.maxWidth = '300px';
      inp.style.marginTop = '0.35rem';
      inp.addEventListener('input', () => {
        session.setResponse(q.id, inp.value);
        updateProgressBar();
      });
      lbl.appendChild(inp);
      inputWrap.appendChild(lbl);

      if (q.type !== 'fill_blank') {
        const keypadMount = document.createElement('div');
        mountNatKeypad(keypadMount, inp, {
          allowDecimal: q.type !== 'integer',
          onChange: (val) => {
            session.setResponse(q.id, val);
            updateProgressBar();
          },
        });
        inputWrap.appendChild(keypadMount);
      }
      card.appendChild(inputWrap);
    }

    // Personal Note per question
    const noteDetails = document.createElement('details');
    noteDetails.className = 'collapsible-solution';
    const noteSum = document.createElement('summary');
    noteSum.textContent = prog?.note ? 'Personal Note (Saved)' : 'Add Personal Note';
    const noteTa = document.createElement('textarea');
    noteTa.rows = 2;
    noteTa.style.width = '100%';
    noteTa.value = prog?.note || '';
    noteTa.placeholder = 'Write a personal reminder or shortcut for this problem...';
    noteTa.addEventListener('change', async () => {
      await recordQuestionInteraction({
        questionId: q.id,
        subject: q.subject,
        chapter: q.chapter,
        note: noteTa.value,
      });
    });
    noteDetails.append(noteSum, noteTa);
    card.appendChild(noteDetails);

    // Anti-peek Hint & Solution reveal (instant-check modes or after submission)
    if (session.instantCheck || session.submittedAt) {
      const revealRow = document.createElement('div');
      revealRow.className = 'actions-row';
      revealRow.style.marginTop = '0.75rem';

      const hintBtn = document.createElement('button');
      hintBtn.type = 'button';
      hintBtn.className = 'btn';
      hintBtn.textContent = 'Show Hint';

      const solBtn = document.createElement('button');
      solBtn.type = 'button';
      solBtn.className = 'btn btn--primary';
      solBtn.textContent = 'Check Answer & Solution';

      const revealBox = document.createElement('div');
      revealBox.style.marginTop = '0.75rem';

      hintBtn.addEventListener('click', async () => {
        const sol = await session.revealSolution(q);
        const hints = sol?.hints || ['No hint available.'];
        await setRichHtml(revealBox, `Hint: ${hints.join(' | ')}`);
      });

      const showFullSol = async () => {
        const sol = await session.revealSolution(q);
        if (!sol) return;
        const ansStr = sol.answer?.correct
          ? sol.answer.correct.join(', ')
          : sol.answer?.range
            ? `${sol.answer.range[0]} to ${sol.answer.range[1]}`
            : `${sol.answer?.value} ± ${sol.answer?.tolerance} ${sol.answer?.unit || ''}`;
        const solText = sol.solution?.[lang] || sol.solution?.en || '';
        const box = document.createElement('div');
        box.className = 'callout callout--note';

        const userResp = session.responses[q.id];
        if (isResponseAttempted(userResp)) {
          const scheme = session.examConfig?.markingSchemes?.[q.marking?.ref] || {
            correct: 4,
            incorrect: -1,
            unattempted: 0,
          };
          const res = scoreQuestion(q, sol, userResp, scheme);
          const banner = document.createElement('div');
          const cls =
            res.status === 'correct' || res.status === 'bonus'
              ? 'feedback-banner--correct'
              : res.status === 'partial'
                ? 'feedback-banner--partial'
                : 'feedback-banner--incorrect';
          banner.className = `feedback-banner ${cls}`;
          banner.textContent =
            res.status === 'correct' || res.status === 'bonus'
              ? `✓ Correct! (+${res.marks} marks)`
              : res.status === 'partial'
                ? `◐ Partially Correct (+${res.marks} / ${res.maxMarks} marks)`
                : `✕ Incorrect (${res.marks} marks)`;
          box.appendChild(banner);
        }

        const ansP = document.createElement('p');
        const ansLabel = document.createElement('strong');
        ansLabel.textContent = 'Correct Answer: ';
        ansP.append(ansLabel, document.createTextNode(ansStr));
        const bodyDiv = document.createElement('div');
        await setRichHtml(bodyDiv, solText);
        box.append(ansP, bodyDiv);
        if (sol.commonMistake) {
          const cm = document.createElement('p');
          cm.style.marginTop = '0.5rem';
          await setRichHtml(cm, `Common Mistake: ${sol.commonMistake}`);
          box.appendChild(cm);
        }

        const srsBar = document.createElement('div');
        srsBar.className = 'actions-row no-print';
        srsBar.style.marginTop = '0.75rem';
        const srsTitle = document.createElement('span');
        srsTitle.style.fontSize = '0.84rem';
        srsTitle.style.color = 'var(--text-muted)';
        srsTitle.textContent = 'Schedule review:';
        srsBar.appendChild(srsTitle);
        for (const [label, quality] of [
          ['Hard (1d)', 2],
          ['Good', 4],
          ['Easy', 5],
        ]) {
          const qBtn = document.createElement('button');
          qBtn.type = 'button';
          qBtn.className = 'btn';
          qBtn.textContent = label;
          qBtn.addEventListener('click', async () => {
            const prev = await loadQuestionProgress(q.id);
            const nextSrs = computeNextReview(prev?.srs || null, /** @type {any} */ (quality));
            await recordQuestionInteraction({
              questionId: q.id,
              subject: q.subject,
              chapter: q.chapter,
              srs: nextSrs,
            });
            srsTitle.textContent = `Scheduled in ${nextSrs.intervalDays} day(s).`;
          });
          srsBar.appendChild(qBtn);
        }
        box.appendChild(srsBar);
        revealBox.replaceChildren(box);
      };

      solBtn.addEventListener('click', showFullSol);
      revealRow.append(hintBtn, solBtn);
      card.append(revealRow, revealBox);
      if (session.submittedAt) await showFullSol();
    }

    return card;
  }

  function getPageBounds() {
    const start = Math.floor(session.currentIndex / perPage) * perPage;
    const end = Math.min(session.questions.length, start + perPage);
    return {
      start,
      end,
      totalPages: Math.max(1, Math.ceil(session.questions.length / perPage)),
      pageNum: Math.floor(start / perPage) + 1,
    };
  }

  async function renderCurrentQuestion(scrollToQId = null) {
    const q = session.currentQuestion;
    if (!q) return;
    const { start, end, totalPages, pageNum } = getPageBounds();

    if (perPage === 1) {
      counterEl.textContent = `Q ${session.currentIndex + 1} / ${session.questions.length} (${q.id})`;
    } else {
      counterEl.textContent = `Qs ${start + 1}–${end} of ${session.questions.length} (Page ${pageNum}/${totalPages})`;
    }
    updateProgressBar();

    const slice = session.questions.slice(start, end);
    for (const item of slice) session.visited.add(item.id);

    const cards = await Promise.all(
      slice.map((item, offset) => buildQuestionCard(item, start + offset))
    );
    stageEl.replaceChildren(...cards);

    // Update Prev/Next button states & labels for current page
    const prevBtn = /** @type {HTMLButtonElement | null} */ (rootEl?.querySelector('#btn-prev'));
    const nextBtn = /** @type {HTMLButtonElement | null} */ (rootEl?.querySelector('#btn-next'));
    if (prevBtn) prevBtn.disabled = start === 0;
    if (nextBtn) {
      if (end < session.questions.length) {
        nextBtn.textContent = perPage === 1 ? 'Save & Next' : 'Next Page';
      } else {
        nextBtn.textContent = 'Review All';
      }
    }

    if (scrollToQId) {
      document.getElementById(`q-card-${scrollToQId}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }

  async function handleSubmit() {
    if (timerHandle) clearInterval(timerHandle);
    document.removeEventListener('visibilitychange', onVisibility);
    document.removeEventListener('keydown', onKeyDown);
    const { evaluation, analytics } = await session.submit();
    renderResultsDashboard(evaluation, analytics);
  }

  function renderResultsDashboard(evaluation, analytics) {
    if (!rootEl) return;
    rootEl.innerHTML = '';
    const card = document.createElement('section');
    card.className = 'card';
    card.innerHTML = `
      <h1>Test Summary &amp; Analytics</h1>
      <div class="stats-strip">
        <div class="stat-tile"><span class="stat-tile__val">${evaluation.totalScore} / ${evaluation.maxScore}</span><span class="stat-tile__lbl">Total Score</span></div>
        <div class="stat-tile"><span class="stat-tile__val">${evaluation.accuracyPct}%</span><span class="stat-tile__lbl">Accuracy</span></div>
        <div class="stat-tile"><span class="stat-tile__val">${evaluation.correctCount} / ${evaluation.incorrectCount}</span><span class="stat-tile__lbl">Correct / Wrong</span></div>
        <div class="stat-tile"><span class="stat-tile__val">${formatClock(analytics.totalTimeSec)}</span><span class="stat-tile__lbl">Time Spent (${evaluation.unattemptedCount} skipped)</span></div>
      </div>
      <h2>Attempt Strategy Insights</h2>
      <ul>${analytics.insights.map((i) => `<li>${i}</li>`).join('')}</ul>
      <h2>Topic Mastery Breakdown</h2>
      <div class="table-scroll">
        <table>
          <thead><tr><th>Topic</th><th>Attempted</th><th>Mastery</th><th>Marks</th></tr></thead>
          <tbody>
            ${analytics.topics
              .map(
                (t) =>
                  `<tr><td>${t.topic}</td><td>${t.correct}/${t.total}</td><td><div>${t.accuracyPct}%</div><div class="progress-track" style="min-width: 90px;"><div class="progress-fill" style="width: ${t.accuracyPct}%;"></div></div></td><td>${t.marks}/${t.maxMarks}</td></tr>`
              )
              .join('')}
          </tbody>
        </table>
      </div>
    `;

    const actions = document.createElement('div');
    actions.className = 'actions-row no-print';

    const reviewBtn = document.createElement('button');
    reviewBtn.type = 'button';
    reviewBtn.className = 'btn btn--primary';
    reviewBtn.textContent = 'Review Questions & Solutions';
    reviewBtn.addEventListener('click', () => mountRunner(session));

    const exportBtn = document.createElement('button');
    exportBtn.type = 'button';
    exportBtn.className = 'btn';
    exportBtn.textContent = 'Export Result (JSON)';
    exportBtn.addEventListener('click', () =>
      downloadJsonExport({ attemptId: session.attemptId, evaluation, analytics })
    );

    const printBtn = document.createElement('button');
    printBtn.type = 'button';
    printBtn.className = 'btn';
    printBtn.textContent = 'Print / Save PDF';
    printBtn.addEventListener('click', () => window.print());

    actions.append(reviewBtn, exportBtn, printBtn);
    card.appendChild(actions);
    rootEl.appendChild(card);
  }

  // Wire bottom bar & top controls (page-aware for 1/5/10/15/20 per page)
  const goPrevPage = async () => {
    const { start } = getPageBounds();
    if (start > 0) {
      await session.goTo(Math.max(0, start - perPage));
      await renderCurrentQuestion();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const goNextPage = async () => {
    const { end } = getPageBounds();
    if (end < session.questions.length) {
      await session.goTo(end);
      await renderCurrentQuestion();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } else {
      await renderPalette();
      paletteDialog.showModal();
    }
  };

  rootEl.querySelector('#btn-prev')?.addEventListener('click', goPrevPage);
  rootEl.querySelector('#btn-next')?.addEventListener('click', goNextPage);
  rootEl.querySelector('#btn-mark')?.addEventListener('click', async () => {
    const q = session.currentQuestion;
    if (q) {
      await session.toggleMark(q.id);
      await renderCurrentQuestion();
    }
  });
  rootEl.querySelector('#btn-clear')?.addEventListener('click', async () => {
    const q = session.currentQuestion;
    if (q) {
      await session.clearResponse(q.id);
      await renderCurrentQuestion();
    }
  });
  rootEl.querySelector('#btn-submit')?.addEventListener('click', handleSubmit);
  rootEl.querySelector('#palette-open-btn')?.addEventListener('click', async () => {
    await renderPalette();
    paletteDialog.showModal();
  });
  rootEl.querySelector('#palette-close')?.addEventListener('click', () => paletteDialog.close());
  rootEl.querySelector('#lang-switch-btn')?.addEventListener('click', async () => {
    lang = lang === 'en' ? 'hi' : 'en';
    await renderCurrentQuestion();
  });

  const perPageSel = /** @type {HTMLSelectElement | null} */ (rootEl.querySelector('#per-page-select'));
  perPageSel?.addEventListener('change', async () => {
    perPage = Number(perPageSel.value) || 1;
    savePageSize(perPage);
    await renderCurrentQuestion();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  });

  // Jump to matching question & scroll its card into view
  const applyFilterJump = async () => {
    const t = topicSel.value;
    const d = /** @type {HTMLSelectElement} */ (rootEl.querySelector('#filter-diff')).value;
    const idx = session.questions.findIndex((q) => {
      const okTopic = t === 'all' || (q.topics || []).includes(t);
      const okDiff = d === 'all' || String(q.difficulty) === d;
      return okTopic && okDiff;
    });
    if (idx !== -1) {
      await session.goTo(idx);
      await renderCurrentQuestion(session.questions[idx].id);
    }
  };
  topicSel.addEventListener('change', applyFilterJump);
  rootEl.querySelector('#filter-diff')?.addEventListener('change', applyFilterJump);

  // Keyboard shortcuts (ignored when typing inside inputs/textareas; cleaned up on submit)
  async function onKeyDown(e) {
    const tag = (e.target instanceof HTMLElement ? e.target.tagName : '').toLowerCase();
    if (tag === 'input' || tag === 'textarea' || tag === 'select') return;
    if (e.key === 'ArrowRight' || e.key === 'n') {
      await goNextPage();
    } else if (e.key === 'ArrowLeft' || e.key === 'p') {
      await goPrevPage();
    } else if (e.key === 'm') {
      const q = session.currentQuestion;
      if (q) {
        await session.toggleMark(q.id);
        await renderCurrentQuestion();
      }
    }
  }
  document.addEventListener('keydown', onKeyDown);

  // Touch swipe navigation on mobile (ignores horizontal math/table scrollers)
  let touchStartX = 0;
  let touchStartY = 0;
  let touchIgnored = false;
  stageEl.addEventListener(
    'touchstart',
    (e) => {
      const target = e.target instanceof Element ? e.target : null;
      touchIgnored = Boolean(target?.closest('.math-scroll, .table-scroll, input, textarea'));
      touchStartX = e.changedTouches[0]?.clientX || 0;
      touchStartY = e.changedTouches[0]?.clientY || 0;
    },
    { passive: true }
  );
  stageEl.addEventListener(
    'touchend',
    async (e) => {
      if (touchIgnored) return;
      const dx = (e.changedTouches[0]?.clientX || 0) - touchStartX;
      const dy = (e.changedTouches[0]?.clientY || 0) - touchStartY;
      if (Math.abs(dx) > 65 && Math.abs(dx) > Math.abs(dy) * 1.6) {
        if (dx < 0) await goNextPage();
        else await goPrevPage();
      }
    },
    { passive: true }
  );

  renderCurrentQuestion();
}

async function initPracticePage() {
  if (!rootEl) return;
  const params = new URLSearchParams(window.location.search);
  const modeAttr = rootEl.getAttribute('data-mode') || 'chapter';
  const subject = rootEl.getAttribute('data-subject') || params.get('subject') || undefined;
  const chapter = rootEl.getAttribute('data-chapter') || params.get('chapter') || undefined;
  const examId = rootEl.getAttribute('data-exam') || params.get('exam') || undefined;
  const mode = /** @type {any} */ (params.get('mode') || modeAttr);

  if (mode === 'mock-builder') {
    await renderMockBuilder(rootEl);
    return;
  }
  if (mode === 'bookmarks') {
    await renderBookmarksView(rootEl);
    return;
  }

  await startSession({
    mode,
    subject,
    chapter,
    examId,
    scopeKey: `${mode}:${subject || 'all'}:${chapter || examId || 'all'}`,
  });
}

initPracticePage().catch((err) => {
  if (rootEl) {
    rootEl.innerHTML = `<div class="callout callout--warning"><p class="callout__title">Unable to Load Practice Set</p><p>${err.message}</p></div>`;
  }
});
