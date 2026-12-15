/**
 * Self-contained HTML/CSS/JS template for the Localhost Admin & Website Check Panel
 * served at http://localhost:8080/local-admin/ during `npm run dev`.
 */

/**
 * Escapes HTML special characters for safe attribute/body rendering.
 * @param {string} val
 * @returns {string}
 */
function esc(val) {
  return String(val ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

/**
 * Renders the Localhost Admin & Site Check SPA document.
 * @param {Record<string, string>} assets
 * @returns {string}
 */
export function renderLocalAdminHtml(assets) {
  const tokensCss = esc(assets['tokens.css'] || '/assets/tokens.css');
  const baseCss = esc(assets['base.css'] || '/assets/base.css');
  const compCss = esc(assets['components.css'] || '/assets/components.css');

  return `<!DOCTYPE html>
<html lang="en" data-theme="light">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Localhost Admin &amp; Website Check | Shivam Explains</title>
  <link rel="stylesheet" href="${tokensCss}">
  <link rel="stylesheet" href="${baseCss}">
  <link rel="stylesheet" href="${compCss}">
  <style>
    .la-wrap { max-width: 1240px; margin: 0 auto; padding: var(--space-4); }
    .la-head { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: var(--space-3); padding-bottom: var(--space-4); border-bottom: 1px solid var(--border); margin-bottom: var(--space-4); }
    .la-panel { background: var(--bg-elevated); border: 1px solid var(--border); border-radius: var(--radius-md); padding: var(--space-4); margin-bottom: var(--space-4); }
    .la-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: var(--space-3); }
    .la-split { display: grid; grid-template-columns: 1fr; gap: var(--space-4); }
    @media (min-width: 900px) { .la-split { grid-template-columns: 1fr 1fr; } }
    .la-field { display: flex; flex-direction: column; gap: var(--space-1); margin-bottom: var(--space-3); }
    .la-field label { font-size: var(--text-sm); font-weight: 700; }
    .la-field input, .la-field select, .la-field textarea { width: 100%; min-height: var(--touch-min); padding: var(--space-2) var(--space-3); font-size: var(--text-base); border: 1.5px solid var(--border-strong); border-radius: var(--radius-sm); background: var(--bg-elevated); color: var(--text); }
    .la-field textarea { min-height: 150px; font-family: var(--font-mono); font-size: 0.9rem; }
    .la-check-row { display: flex; flex-wrap: wrap; gap: var(--space-2); }
    .la-check-pill { display: inline-flex; align-items: center; gap: var(--space-1); min-height: var(--touch-min); padding: 0 var(--space-3); border: 1px solid var(--border); border-radius: var(--radius-full); background: var(--bg-subtle); font-size: var(--text-sm); font-weight: 600; }
    [data-tab-panel][hidden] { display: none; }
    .la-toast { position: sticky; top: 8px; z-index: 50; margin-bottom: var(--space-3); }
  </style>
</head>
<body>
<div class="la-wrap">
  <header class="la-head">
    <div>
      <span class="badge">Localhost Dev Mode &middot; 127.0.0.1 Only &middot; No Password Required</span>
      <h1 style="margin: var(--space-1) 0 0;">Shivam Explains — Localhost Admin &amp; Site Check</h1>
    </div>
    <div class="actions-row">
      <a href="/" class="btn btn--secondary" target="_blank" rel="noopener">Open Home</a>
      <a href="/roadmaps/" class="btn btn--secondary" target="_blank" rel="noopener">Open Roadmaps</a>
      <a href="/styleguide/" class="btn" target="_blank" rel="noopener">Styleguide</a>
    </div>
  </header>

  <div id="la-banner" class="callout la-toast" hidden><p id="la-banner-msg" style="margin:0;font-weight:700;"></p></div>

  <div class="tabs" role="tablist" aria-label="Localhost admin sections" style="margin-bottom: var(--space-4);">
    <button type="button" class="tab-btn" role="tab" aria-selected="true" data-tab="check">Website Check &amp; Health</button>
    <button type="button" class="tab-btn" role="tab" aria-selected="false" data-tab="taxonomy">Exams &amp; Syllabus</button>
    <button type="button" class="tab-btn" role="tab" aria-selected="false" data-tab="notes">Chapter Notes (.md)</button>
    <button type="button" class="tab-btn" role="tab" aria-selected="false" data-tab="questions">Question Bank</button>
    <button type="button" class="tab-btn" role="tab" aria-selected="false" data-tab="media">Diagrams &amp; Media</button>
  </div>

  <!-- TAB 1: WEBSITE CHECK -->
  <section class="la-panel" data-tab-panel="check">
    <div class="stats-strip" id="la-stats"></div>
    <div class="actions-row" style="margin-bottom: var(--space-4);">
      <button type="button" class="btn btn--primary" id="btn-run-route-check">Check All Website Routes</button>
      <button type="button" class="btn btn--secondary" id="btn-run-validate">Run Data &amp; Schema Validator</button>
      <button type="button" class="btn" id="btn-rebuild-manifest">Rebuild manifest.json</button>
    </div>
    <div id="la-validation-report" style="margin-bottom: var(--space-4);"></div>
    <div id="la-route-report"></div>
  </section>

  <!-- TAB 2: TAXONOMY -->
  <section class="la-panel" data-tab-panel="taxonomy" hidden>
    <h2>Add or Update Chapter in <code>data/taxonomy.json</code></h2>
    <form id="form-chapter">
      <div class="la-grid">
        <div class="la-field"><label for="tc-subj">Subject</label><select id="tc-subj" required></select></div>
        <div class="la-field"><label for="tc-id">Chapter Slug ID</label><input id="tc-id" placeholder="electrostatics" pattern="[a-z0-9-]+" required></div>
        <div class="la-field"><label for="tc-code">3-Letter Code</label><input id="tc-code" placeholder="ELC" maxlength="3" required></div>
        <div class="la-field"><label for="tc-name">Chapter Title</label><input id="tc-name" required></div>
      </div>
      <div class="la-field"><label>Mapped Exams</label><div class="la-check-row" id="tc-exams"></div></div>
      <div class="la-field">
        <label for="tc-topics">Topics &amp; Subtopics (1 per line: <code>topic-id | Topic Name | Sub1; Sub2</code>)</label>
        <textarea id="tc-topics" required placeholder="coulombs-law | Coulomb's Law | Point Charges; Superposition"></textarea>
      </div>
      <button type="submit" class="btn btn--primary">Save Chapter &amp; Rebuild Manifest</button>
    </form>
  </section>

  <!-- TAB 3: CHAPTER NOTES -->
  <section class="la-panel" data-tab-panel="notes" hidden>
    <h2>Edit or Create Chapter Note (<code>src/content/notes/</code>)</h2>
    <div class="actions-row" style="margin-bottom: var(--space-3);">
      <select id="tn-lang" aria-label="Note Language" style="min-height:44px;"><option value="en">English (en)</option><option value="hi">Hindi (hi)</option></select>
      <select id="tn-subj" aria-label="Note Subject" style="min-height:44px;"></select>
      <select id="tn-chap" aria-label="Note Chapter" style="min-height:44px;"></select>
      <button type="button" class="btn" id="btn-load-note">Load Note</button>
      <a href="/physics/kinematics/" id="link-view-note" class="btn btn--secondary" target="_blank" rel="noopener">Open Note Page</a>
    </div>
    <form id="form-note">
      <div class="la-grid">
        <div class="la-field"><label for="tn-title">Title</label><input id="tn-title" required></div>
        <div class="la-field"><label for="tn-status">Status</label><select id="tn-status"><option value="published">published</option><option value="draft">draft</option></select></div>
        <div class="la-field"><label for="tn-level">Level</label><select id="tn-level"><option value="foundation">foundation</option><option value="intermediate">intermediate</option><option value="advanced">advanced</option></select></div>
        <div class="la-field"><label for="tn-rev">Reviewer</label><input id="tn-rev" value="Shivam" required></div>
      </div>
      <div class="la-field"><label for="tn-desc">SEO Description</label><input id="tn-desc"></div>
      <div class="la-field"><label for="tn-body">Markdown + LaTeX ($...$, $$...$$, {% formula %}...{% endformula %})</label><textarea id="tn-body" rows="12" required></textarea></div>
      <button type="submit" class="btn btn--primary">Save Markdown Note</button>
    </form>
  </section>

  <!-- TAB 4: QUESTIONS -->
  <section class="la-panel" data-tab-panel="questions" hidden>
    <h2>Question &amp; Solution Bank (<code>data/questions</code> + <code>data/solutions</code>)</h2>
    <div class="actions-row" style="margin-bottom: var(--space-3);">
      <select id="tq-subj" aria-label="Question Subject" style="min-height:44px;"></select>
      <select id="tq-chap" aria-label="Question Chapter" style="min-height:44px;"></select>
      <button type="button" class="btn" id="btn-load-qs">Load Questions</button>
      <button type="button" class="btn btn--secondary" id="btn-new-q">+ New Question</button>
    </div>
    <div id="tq-list" style="margin-bottom: var(--space-4);"></div>
    <form id="form-question">
      <div class="la-grid">
        <div class="la-field"><label for="qf-id">Question ID</label><input id="qf-id" placeholder="Leave blank for Auto-ID"></div>
        <div class="la-field"><label for="qf-type">Type</label><select id="qf-type"><option>mcq_single</option><option>mcq_multi</option><option>nat</option><option>integer</option><option>numerical</option><option>msq</option><option>true_false</option><option>fill_blank</option></select></div>
        <div class="la-field"><label for="qf-diff">Difficulty (1-5)</label><input id="qf-diff" type="number" min="1" max="5" value="2"></div>
        <div class="la-field"><label for="qf-status">Status</label><select id="qf-status"><option value="published">published</option><option value="draft">draft</option><option value="review">review</option><option value="deprecated">deprecated</option></select></div>
      </div>
      <div class="la-grid">
        <div class="la-field"><label>Exams (comma/pipe separated)</label><input id="qf-exams" value="jee-main" required></div>
        <div class="la-field"><label>Topics (comma/pipe separated)</label><input id="qf-topics" required></div>
        <div class="la-field"><label>Concepts Tested</label><input id="qf-concepts" value="Core concept" required></div>
      </div>
      <div class="la-field"><label for="qf-stmt">Question Statement (English, $LaTeX$)</label><textarea id="qf-stmt" style="min-height:90px;" required></textarea></div>
      <div class="la-grid">
        <div class="la-field"><label for="qf-optA">Option A</label><input id="qf-optA"></div>
        <div class="la-field"><label for="qf-optB">Option B</label><input id="qf-optB"></div>
        <div class="la-field"><label for="qf-optC">Option C</label><input id="qf-optC"></div>
        <div class="la-field"><label for="qf-optD">Option D</label><input id="qf-optD"></div>
      </div>
      <div class="la-grid">
        <div class="la-field"><label for="qf-correct">Correct Option(s) / Answer</label><input id="qf-correct" placeholder="B or A|C"></div>
        <div class="la-field"><label for="qf-val">Numeric Value (for NAT/Num)</label><input id="qf-val" placeholder="e.g. 49.52"></div>
        <div class="la-field"><label for="qf-tol">Tolerance</label><input id="qf-tol" placeholder="0.05"></div>
      </div>
      <div class="la-field"><label for="qf-sol">Detailed Solution (English, $LaTeX$)</label><textarea id="qf-sol" style="min-height:90px;" required></textarea></div>
      <button type="submit" class="btn btn--primary">Validate &amp; Save Question</button>
    </form>
  </section>

  <!-- TAB 5: MEDIA -->
  <section class="la-panel" data-tab-panel="media" hidden>
    <h2>Upload Diagram to <code>src/img/</code></h2>
    <form id="form-media">
      <div class="la-grid">
        <div class="la-field"><label for="tm-folder">Folder</label><select id="tm-folder"><option value="q">Question Figures (/img/q/)</option><option value="notes">Note Diagrams (/img/notes/)</option></select></div>
        <div class="la-field"><label for="tm-file">Image / SVG File</label><input id="tm-file" type="file" accept=".svg,.png,.jpg,.jpeg,.webp" required></div>
      </div>
      <button type="submit" class="btn btn--primary">Upload Image</button>
    </form>
    <div id="tm-result" style="margin-top: var(--space-3);"></div>
  </section>
</div>

<script type="module">
const $ = (s) => document.querySelector(s);
let state = { taxonomy: { exams: [], subjects: [] }, manifest: {}, validation: {} };

function flash(msg, isErr = false) {
  const box = $('#la-banner');
  const txt = $('#la-banner-msg');
  box.className = 'callout la-toast ' + (isErr ? 'callout--warning' : 'callout--trick');
  txt.textContent = msg;
  box.hidden = false;
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

async function api(url, opts) {
  const res = await fetch(url, opts);
  const data = await res.json();
  if (!res.ok || data.ok === false) throw new Error(data.error || ('HTTP ' + res.status));
  return data;
}

document.querySelectorAll('[data-tab]').forEach((btn) => {
  btn.addEventListener('click', () => {
    const t = btn.getAttribute('data-tab');
    document.querySelectorAll('[data-tab]').forEach((b) => b.setAttribute('aria-selected', String(b === btn)));
    document.querySelectorAll('[data-tab-panel]').forEach((p) => p.toggleAttribute('hidden', p.getAttribute('data-tab-panel') !== t));
  });
});

function populateChapterSelectors() {
  const subjs = state.taxonomy.subjects || [];
  for (const selId of ['#tc-subj', '#tn-subj', '#tq-subj']) {
    const sel = $(selId);
    const prev = sel.value;
    sel.innerHTML = '';
    for (const s of subjs) {
      const opt = new Option(s.name + ' (' + s.code + ')', s.id);
      sel.appendChild(opt);
    }
    if (prev && subjs.some((s) => s.id === prev)) sel.value = prev;
  }

  const tcExams = $('#tc-exams');
  tcExams.innerHTML = '';
  for (const ex of state.taxonomy.exams || []) {
    const lbl = document.createElement('label');
    lbl.className = 'la-check-pill';
    lbl.innerHTML = '<input type="checkbox" value="' + ex.id + '"><span>' + ex.shortName + '</span>';
    tcExams.appendChild(lbl);
  }

  const syncChaps = (subjSel, chapSel) => {
    const s = subjs.find((x) => x.id === subjSel.value) || subjs[0];
    const prev = chapSel.value;
    chapSel.innerHTML = '';
    for (const c of s?.chapters || []) chapSel.appendChild(new Option(c.name, c.id));
    if (prev && (s?.chapters || []).some((c) => c.id === prev)) chapSel.value = prev;
  };
  syncChaps($('#tn-subj'), $('#tn-chap'));
  syncChaps($('#tq-subj'), $('#tq-chap'));
}

function renderValidation(v) {
  const wrap = $('#la-validation-report');
  const errs = v?.errors || [];
  const warns = v?.warnings || [];
  wrap.innerHTML = '<div class="callout ' + (errs.length ? 'callout--warning' : 'callout--trick') + '">' +
    '<p class="callout__title">Validator: ' + (errs.length ? errs.length + ' Error(s)' : 'All Data & Schemas Valid') + ' (' + warns.length + ' parity warning(s))</p>' +
    (errs.length ? '<ul>' + errs.map((e) => '<li>' + e.replace(/</g, '&lt;') + '</li>').join('') + '</ul>' : '') +
    (warns.length ? '<details><summary>Warnings (' + warns.length + ')</summary><ul>' + warns.map((w) => '<li>' + w.replace(/</g, '&lt;') + '</li>').join('') + '</ul></details>' : '') +
    '</div>';
}

async function refreshState() {
  state = await api('/local-admin/api/state');
  const t = state.taxonomy;
  const m = state.manifest;
  let chapCount = 0;
  for (const s of t.subjects || []) chapCount += (s.chapters || []).length;
  $('#la-stats').innerHTML =
    '<div class="stat-tile"><span class="stat-tile__val">' + (t.exams?.length || 0) + '</span><span class="stat-tile__lbl">Exams</span></div>' +
    '<div class="stat-tile"><span class="stat-tile__val">' + chapCount + '</span><span class="stat-tile__lbl">Chapters</span></div>' +
    '<div class="stat-tile"><span class="stat-tile__val">' + (m.totals?.published || 0) + ' / ' + (m.totals?.questions || 0) + '</span><span class="stat-tile__lbl">Published / Total Qs</span></div>' +
    '<div class="stat-tile"><span class="stat-tile__val">' + (state.noteFiles?.length || 0) + '</span><span class="stat-tile__lbl">Note .md Files</span></div>';
  populateChapterSelectors();
  renderValidation(state.validation);
}

$('#tn-subj').addEventListener('change', populateChapterSelectors);
$('#tq-subj').addEventListener('change', populateChapterSelectors);

$('#btn-run-validate').addEventListener('click', async () => {
  try {
    const res = await api('/local-admin/api/validate', { method: 'POST' });
    renderValidation(res.validation);
    flash(res.validation.ok ? 'Validation passed cleanly.' : 'Validation found errors — see report below.', !res.validation.ok);
  } catch (e) { flash(e.message, true); }
});

$('#btn-rebuild-manifest').addEventListener('click', async () => {
  try {
    await api('/local-admin/api/rebuild-manifest', { method: 'POST' });
    await refreshState();
    flash('data/manifest.json rebuilt.');
  } catch (e) { flash(e.message, true); }
});

$('#btn-run-route-check').addEventListener('click', async () => {
  const routes = ['/', '/roadmaps/', '/mock/', '/pyq/', '/bookmarks/', '/profile/', '/styleguide/'];
  for (const ex of state.taxonomy.exams || []) {
    routes.push('/' + ex.id + '/', '/roadmaps/' + ex.id + '/');
  }
  for (const s of state.taxonomy.subjects || []) {
    for (const c of s.chapters || []) {
      routes.push('/' + s.id + '/' + c.id + '/practice/');
      if (state.noteMap?.[s.id + '/' + c.id]) routes.push('/' + s.id + '/' + c.id + '/');
    }
  }
  const uniqueRoutes = Array.from(new Set(routes));
  const results = [];
  for (const r of uniqueRoutes) {
    const t0 = performance.now();
    try {
      const resp = await fetch(r, { cache: 'no-store' });
      const ms = Math.round(performance.now() - t0);
      results.push({ url: r, status: resp.status, ok: resp.ok, ms });
    } catch {
      results.push({ url: r, status: 0, ok: false, ms: 0 });
    }
  }
  const fails = results.filter((x) => !x.ok);
  $('#la-route-report').innerHTML =
    '<h3>Live Route Check (' + (results.length - fails.length) + ' / ' + results.length + ' OK)</h3>' +
    '<div class="table-scroll"><table><thead><tr><th>Route</th><th>HTTP</th><th>Time</th><th>Open</th></tr></thead><tbody>' +
    results.map((r) => '<tr><td><code>' + r.url + '</code></td><td><span class="badge ' + (r.ok ? 'badge--success' : 'badge--danger') + '">' + r.status + '</span></td><td>' + r.ms + ' ms</td><td><a href="' + r.url + '" target="_blank" class="btn">Visit</a></td></tr>').join('') +
    '</tbody></table></div>';
  flash(fails.length ? fails.length + ' route(s) failed HTTP check!' : 'All ' + results.length + ' localhost routes returned HTTP 200 OK!', fails.length > 0);
});

$('#form-chapter').addEventListener('submit', async (e) => {
  e.preventDefault();
  try {
    const exams = Array.from(document.querySelectorAll('#tc-exams input:checked')).map((i) => i.value);
    const res = await api('/local-admin/api/chapter', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        subjectId: $('#tc-subj').value,
        chapterId: $('#tc-id').value.trim(),
        code: $('#tc-code').value.trim().toUpperCase(),
        name: $('#tc-name').value.trim(),
        exams,
        topicsText: $('#tc-topics').value,
      }),
    });
    await refreshState();
    flash('Saved chapter ' + res.chapterId + ' & updated manifest.');
  } catch (err) { flash(err.message, true); }
});

async function loadSelectedNote() {
  const lang = $('#tn-lang').value;
  const subj = $('#tn-subj').value;
  const chap = $('#tn-chap').value;
  $('#link-view-note').href = (lang === 'hi' ? '/hi/' : '/') + subj + '/' + chap + '/';
  const res = await api('/local-admin/api/note?lang=' + encodeURIComponent(lang) + '&subject=' + encodeURIComponent(subj) + '&chapter=' + encodeURIComponent(chap));
  const d = res.data || {};
  $('#tn-title').value = d.title || chap;
  $('#tn-status').value = d.status || 'published';
  $('#tn-level').value = d.level || 'intermediate';
  $('#tn-rev').value = d.reviewer || 'Shivam';
  $('#tn-desc').value = d.description || '';
  $('#tn-body').value = res.content || '## Learning Objectives\\n- Core takeaways\\n\\n## Key Formulas\\n$$F = ma$$';
}
$('#btn-load-note').addEventListener('click', () => loadSelectedNote().catch((e) => flash(e.message, true)));

$('#form-note').addEventListener('submit', async (e) => {
  e.preventDefault();
  try {
    const res = await api('/local-admin/api/note', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        lang: $('#tn-lang').value,
        subject: $('#tn-subj').value,
        chapter: $('#tn-chap').value,
        title: $('#tn-title').value,
        description: $('#tn-desc').value,
        status: $('#tn-status').value,
        level: $('#tn-level').value,
        reviewer: $('#tn-rev').value,
        content: $('#tn-body').value,
      }),
    });
    await refreshState();
    flash('Saved Markdown note: ' + res.file + ' (Eleventy rebuilding live route!)');
  } catch (err) { flash(err.message, true); }
});

async function loadSelectedQuestions() {
  const subj = $('#tq-subj').value;
  const chap = $('#tq-chap').value;
  const res = await api('/local-admin/api/questions?subject=' + encodeURIComponent(subj) + '&chapter=' + encodeURIComponent(chap));
  const listEl = $('#tq-list');
  const qs = res.questions || [];
  const sols = res.solutions || {};
  listEl.innerHTML = qs.length === 0 ? '<p>No questions yet.</p>' :
    '<div class="table-scroll"><table><thead><tr><th>ID</th><th>Type</th><th>Status</th><th>Edit</th></tr></thead><tbody>' +
    qs.map((q) => '<tr><td><code>' + q.id + '</code></td><td>' + q.type + '</td><td>' + q.status + '</td><td><button type="button" class="btn" data-edit-q="' + q.id + '">Edit</button></td></tr>').join('') +
    '</tbody></table></div>';
  listEl.querySelectorAll('[data-edit-q]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const q = qs.find((x) => x.id === btn.getAttribute('data-edit-q'));
      if (!q) return;
      const s = sols[q.id] || {};
      $('#qf-id').value = q.id;
      $('#qf-type').value = q.type;
      $('#qf-diff').value = q.difficulty;
      $('#qf-status').value = q.status;
      $('#qf-exams').value = (q.exams || []).join('|');
      $('#qf-topics').value = (q.topics || []).join('|');
      $('#qf-concepts').value = (q.conceptsTested || []).join('|');
      $('#qf-stmt').value = q.language?.en?.statement || '';
      const optMap = Object.fromEntries((q.language?.en?.options || []).map((o) => [o.id, o.text]));
      $('#qf-optA').value = optMap.A || '';
      $('#qf-optB').value = optMap.B || '';
      $('#qf-optC').value = optMap.C || '';
      $('#qf-optD').value = optMap.D || '';
      $('#qf-correct').value = (s.answer?.correct || []).join('|');
      $('#qf-val').value = s.answer?.value ?? '';
      $('#qf-tol').value = s.answer?.tolerance ?? '';
      $('#qf-sol').value = s.solution?.en || '';
    });
  });
}
$('#btn-load-qs').addEventListener('click', () => loadSelectedQuestions().catch((e) => flash(e.message, true)));
$('#btn-new-q').addEventListener('click', () => {
  $('#form-question').reset();
  $('#qf-id').value = '';
  const subj = state.taxonomy.subjects?.find((s) => s.id === $('#tq-subj').value);
  const ch = subj?.chapters?.find((c) => c.id === $('#tq-chap').value);
  $('#qf-exams').value = (ch?.exams || ['jee-main']).join('|');
  $('#qf-topics').value = ch?.topics?.[0]?.id || '';
});

$('#form-question').addEventListener('submit', async (e) => {
  e.preventDefault();
  try {
    const res = await api('/local-admin/api/question', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        subject: $('#tq-subj').value,
        chapter: $('#tq-chap').value,
        id: $('#qf-id').value.trim(),
        type: $('#qf-type').value,
        difficulty: Number($('#qf-diff').value || 2),
        status: $('#qf-status').value,
        exams: $('#qf-exams').value,
        topics: $('#qf-topics').value,
        conceptsTested: $('#qf-concepts').value,
        statementEn: $('#qf-stmt').value,
        optionA: $('#qf-optA').value,
        optionB: $('#qf-optB').value,
        optionC: $('#qf-optC').value,
        optionD: $('#qf-optD').value,
        correctAnswer: $('#qf-correct').value,
        answerValue: $('#qf-val').value,
        answerTolerance: $('#qf-tol').value,
        solutionEn: $('#qf-sol').value,
      }),
    });
    await refreshState();
    await loadSelectedQuestions();
    flash('Saved question ' + res.id + ' & rebuilt manifest.');
  } catch (err) { flash(err.message, true); }
});

$('#form-media').addEventListener('submit', async (e) => {
  e.preventDefault();
  try {
    const file = $('#tm-file').files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async () => {
      try {
        const res = await api('/local-admin/api/upload-image', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            folder: $('#tm-folder').value,
            fileName: file.name,
            dataUrl: reader.result,
          }),
        });
        $('#tm-result').innerHTML = '<p>Uploaded cleanly to <code>' + res.url + '</code></p>';
        flash('Uploaded image: ' + res.url);
      } catch (err) { flash(err.message, true); }
    };
    reader.readAsDataURL(file);
  } catch (err) { flash(err.message, true); }
});

refreshState().then(() => {
  loadSelectedNote().catch(() => {});
  loadSelectedQuestions().catch(() => {});
}).catch((e) => flash(e.message, true));
</script>
</body>
</html>`;
}
