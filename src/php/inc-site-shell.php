<?php
/**
 * Shared public HTML shell for dynamic PHP viewer fallbacks
 * (notes-viewer.php, practice-viewer.php, roadmaps-viewer.php, exam-viewer.php).
 * Reads live /data/taxonomy.json, /data/manifest.json & /data/assets-manifest.json.
 */
declare(strict_types=1);

require_once __DIR__ . '/admin/inc/bootstrap.php';
require_once __DIR__ . '/admin/inc/data-ops.php';

function se_extract_runtime_meta_content(): string {
    $homeHtml = SE_ROOT . '/index.html';
    if (is_file($homeHtml)) {
        $head = (string)file_get_contents($homeHtml, false, null, 0, 8192);
        if (preg_match('/<meta\s+name="se-config"\s+content="([^"]*)"/i', $head, $m)) {
            return html_entity_decode($m[1], ENT_QUOTES | ENT_HTML5, 'UTF-8');
        }
    }
    return json_encode(['environment' => 'production', 'apiBaseUrl' => '', 'firebase' => new stdClass()], JSON_UNESCAPED_SLASHES) ?: '{}';
}

function se_chapter_has_live_note(string $subjectId, string $chapterId, string $lang = 'en'): bool {
    $jsonNote = SE_DATA_DIR . "/notes/{$lang}/{$subjectId}/{$chapterId}.json";
    if (is_file($jsonNote)) {
        $n = se_read_json($jsonNote);
        if (($n['status'] ?? '') === 'published') return true;
    }
    $staticPath = $lang === 'hi'
        ? SE_ROOT . "/hi/{$subjectId}/{$chapterId}/index.html"
        : SE_ROOT . "/{$subjectId}/{$chapterId}/index.html";
    return is_file($staticPath);
}

function se_render_public_shell_start(array $opts): void {
    $assets = se_asset_map();
    $tax = $opts['taxonomy'] ?? se_load_taxonomy();
    $title = (string)($opts['title'] ?? 'Shivam Explains');
    $desc = (string)($opts['description'] ?? 'Structured notes, PYQs & practice for JEE, NEET, GATE & CSIR-NET.');
    $lang = (string)($opts['lang'] ?? 'en');
    $gridClass = (string)($opts['gridClass'] ?? 'shell-grid--with-sidebar');
    $hasPractice = !empty($opts['hasPractice']);
    $hasMath = !empty($opts['hasMath']);
    $isNote = !empty($opts['isNote']);
    $currentUrl = (string)($opts['currentUrl'] ?? ($_SERVER['REQUEST_URI'] ?? '/'));
    $currentPath = (string)(parse_url($currentUrl, PHP_URL_PATH) ?: '/');
    $GLOBALS['se_current_path'] = $currentPath;
    $GLOBALS['se_is_note'] = $isNote;
    $metaConfig = se_extract_runtime_meta_content();
    ?><!DOCTYPE html>
<html lang="<?php echo se_h($lang); ?>" data-theme="light">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
  <title><?php echo se_h($title); ?> | Shivam Explains</title>
  <meta name="description" content="<?php echo se_h($desc); ?>">
  <link rel="canonical" href="https://shivamexplains.com<?php echo se_h($currentPath); ?>">
  <meta name="theme-color" content="#2557d6">
  <link rel="manifest" href="/manifest.webmanifest">
  <meta name="se-config" content="<?php echo se_h($metaConfig); ?>">
  <script>
    (function () {
      try {
        var t = localStorage.getItem('se_theme');
        if (!t && window.matchMedia('(prefers-color-scheme: dark)').matches) t = 'dark';
        if (t) document.documentElement.setAttribute('data-theme', t);
        var fs = localStorage.getItem('se_font_scale');
        if (fs) document.documentElement.style.setProperty('--font-scale', fs);
      } catch (e) {}
    })();
  </script>
  <link rel="stylesheet" href="<?php echo se_h($assets['tokens.css']); ?>">
  <link rel="stylesheet" href="<?php echo se_h($assets['base.css']); ?>">
  <link rel="stylesheet" href="<?php echo se_h($assets['components.css']); ?>">
  <?php if ($hasPractice): ?>
    <link rel="stylesheet" href="<?php echo se_h($assets['practice.css']); ?>">
  <?php endif; ?>
  <?php if ($hasMath || $hasPractice): ?>
    <link rel="stylesheet" href="/assets/katex/katex.min.css">
  <?php endif; ?>
  <link rel="stylesheet" href="<?php echo se_h($assets['print.css']); ?>" media="print">
</head>
<body>
  <?php if ($isNote): ?>
    <div id="read-progress-bar" class="read-progress no-print" aria-hidden="true"></div>
  <?php endif; ?>
  <a href="#main-content" class="skip-link">Skip to main content</a>

  <header class="site-header no-print">
    <div class="container">
      <div class="header-inner">
        <div class="actions-row">
          <button type="button" class="icon-btn nav-menu-btn" id="nav-drawer-open" aria-label="Open navigation menu" aria-expanded="false" aria-controls="site-sidebar">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><line x1="3" y1="6" x2="21" y2="6"/><line x1="3" y1="12" x2="21" y2="12"/><line x1="3" y1="18" x2="21" y2="18"/></svg>
          </button>
          <a href="/" class="brand">
            <span class="brand__mark" aria-hidden="true">SE</span>
            <span class="brand__text">Shivam Explains</span>
          </a>
        </div>
        <div class="header-controls">
          <button type="button" class="icon-btn search-open-btn" id="search-open" aria-label="Search notes and chapters (/ or Ctrl+K)" title="Search (/ or Ctrl+K)">
            <svg class="se-icon" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
            <span class="search-open__label">Search notes...</span>
            <kbd class="kbd-hint">/</kbd>
          </button>
          <button type="button" class="icon-btn" id="theme-toggle" aria-label="Switch color theme" title="Theme">
            <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41"/></svg>
          </button>
          <button type="button" class="icon-btn compact-hide" id="font-dec" aria-label="Decrease text size" title="Smaller text">A-</button>
          <button type="button" class="icon-btn compact-hide" id="font-inc" aria-label="Increase text size" title="Larger text">A+</button>
          <button type="button" class="btn btn--primary" id="auth-trigger" aria-haspopup="dialog" style="white-space: nowrap;">Sign in</button>
        </div>
      </div>
      <nav class="exam-bar" aria-label="Exams switcher">
        <?php foreach ($tax['exams'] ?? [] as $ex): ?>
          <a href="/<?php echo se_h($ex['id']); ?>/" class="exam-pill" <?php if (str_starts_with($currentPath, '/' . $ex['id'] . '/')) echo 'aria-current="page"'; ?>><?php echo se_h($ex['shortName']); ?></a>
        <?php endforeach; ?>
      </nav>
    </div>
  </header>

  <div id="drawer-backdrop" class="drawer-backdrop" hidden></div>

  <div class="container shell-grid <?php echo se_h($gridClass); ?>">
    <aside id="site-sidebar" class="sidebar no-print" aria-label="Syllabus navigation">
      <div class="drawer-header">
        <strong>Navigation</strong>
        <button type="button" class="icon-btn" id="nav-drawer-close" aria-label="Close navigation menu">&#x2715;</button>
      </div>
      <nav aria-label="Chapters and study tools navigation" id="sidebar-nav">
        <div class="sidebar-exam-box">
          <label for="sidebar-exam-select" class="nav-group__title" style="display: block; margin-top: 0;">Target Exam</label>
          <select id="sidebar-exam-select" style="width: 100%; margin-bottom: 0.5rem;">
            <option value="all">All Exams</option>
            <?php foreach ($tax['exams'] ?? [] as $ex): ?>
              <option value="<?php echo se_h($ex['id']); ?>"><?php echo se_h($ex['name']); ?></option>
            <?php endforeach; ?>
          </select>
          <a id="sidebar-exam-overview-link" href="/" class="btn" style="width: 100%; margin-bottom: 0.5rem;" hidden>Exam Pattern &amp; Syllabus</a>
        </div>

        <div class="nav-group__title">Subjects &amp; Chapters</div>
        <?php foreach ($tax['subjects'] ?? [] as $subj): ?>
          <details class="nav-subject-group" open data-subject-id="<?php echo se_h($subj['id']); ?>">
            <summary class="nav-group__summary"><?php echo se_h($subj['name']); ?></summary>
            <ul class="nav-list">
              <?php foreach ($subj['chapters'] ?? [] as $ch): ?>
                <?php
                $hasN = se_chapter_has_live_note($subj['id'], $ch['id']);
                $practiceHref = '/' . $subj['id'] . '/' . $ch['id'] . '/practice/';
                $chUrl = $hasN ? '/' . $subj['id'] . '/' . $ch['id'] . '/' : $practiceHref;
                ?>
                <li class="nav-chapter-row" data-exams="<?php echo se_h(implode(',', $ch['exams'] ?? [])); ?>" <?php if ($currentPath === $chUrl || $currentPath === $practiceHref) echo 'data-current-chapter="true"'; ?>>
                  <a href="<?php echo se_h($chUrl); ?>" class="nav-chapter-link" <?php if ($currentPath === $chUrl) echo 'aria-current="page"'; ?>><?php echo se_h($ch['name']); ?></a>
                  <a href="<?php echo se_h($practiceHref); ?>" class="nav-practice-chip" aria-label="Practice <?php echo se_h($ch['name']); ?>" <?php if ($currentPath === $practiceHref) echo 'aria-current="page"'; ?>>Practice</a>
                </li>
              <?php endforeach; ?>
            </ul>
          </details>
        <?php endforeach; ?>

        <h2 class="nav-group__title">Roadmaps</h2>
        <ul class="nav-list">
          <li><a href="/roadmaps/" <?php if ($currentPath === '/roadmaps/') echo 'aria-current="page"'; ?>>All Exam Roadmaps</a></li>
          <?php foreach ($tax['exams'] ?? [] as $ex): ?>
            <li><a href="/roadmaps/<?php echo se_h($ex['id']); ?>/" data-roadmap-nav="<?php echo se_h($ex['id']); ?>" <?php if ($currentPath === '/roadmaps/' . $ex['id'] . '/') echo 'aria-current="page"'; ?>><?php echo se_h($ex['shortName']); ?> Roadmap</a></li>
          <?php endforeach; ?>
        </ul>

        <h2 class="nav-group__title">Practice &amp; Revision</h2>
        <ul class="nav-list">
          <li><a id="sidebar-pyq-link" href="/pyq/">PYQ Archive</a></li>
          <li><a id="sidebar-mock-link" href="/mock/">Mock Test Builder</a></li>
          <li><a href="/formula-sheets/">Formula Sheets</a></li>
        </ul>

        <h2 class="nav-group__title">My Study Space</h2>
        <ul class="nav-list">
          <li><a href="/bookmarks/">Bookmarks &amp; Mistake Review</a></li>
          <li><a href="/profile/">Profile &amp; Settings</a></li>
        </ul>

        <div class="compact-display-tools">
          <h2 class="nav-group__title">Text Size</h2>
          <div class="actions-row">
            <button type="button" class="btn" id="drawer-font-dec" aria-label="Decrease text size">A-</button>
            <button type="button" class="btn" id="drawer-font-inc" aria-label="Increase text size">A+</button>
          </div>
        </div>
      </nav>
    </aside>

    <main id="main-content" tabindex="-1">
<?php
}

function se_render_public_shell_end(array $opts = []): void {
    $assets = se_asset_map();
    $rightRailHtml = (string)($opts['rightRailHtml'] ?? '');
    $hasPractice = !empty($opts['hasPractice']);
    $hasProfile = !empty($opts['hasProfile']);
    ?>
    </main>
    <?php if ($rightRailHtml !== '') echo $rightRailHtml; ?>
  </div>

  <footer class="site-footer no-print">
    <div class="container">
      <div class="footer-links">
        <a href="/about/">About</a>
        <a href="/contact/">Contact &amp; Errata</a>
        <a href="/editorial-policy/">Editorial Policy</a>
        <a href="/privacy/">Privacy Policy</a>
        <a href="/terms/">Terms</a>
        <a href="/disclaimer/">Disclaimer</a>
        <a href="/copyright/">Copyright / DMCA</a>
      </div>
      <p>
        <strong>Disclaimer:</strong> Shivam Explains is an independent educational resource and is
        <strong>not affiliated with NTA, IITs, CSIR, IISc, or any official examination authority</strong>.
      </p>
      <p>&copy; Shivam Explains &middot; Original explanations &amp; solutions.</p>
    </div>
  </footer>

  <?php if (!$hasPractice):
    $p = (string)($GLOBALS['se_current_path'] ?? '/');
  ?>
    <nav class="mobile-bottom-nav no-print" aria-label="Primary mobile navigation">
      <a href="/" <?php if ($p === '/') echo 'aria-current="page"'; ?>>
        <svg class="se-icon" width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M3 10.5L12 3l9 7.5"/><path d="M5 9.5V20a1 1 0 0 0 1 1h4v-6h4v6h4a1 1 0 0 0 1-1V9.5"/></svg>
        <span>Home</span>
      </a>
      <a href="/roadmaps/" <?php if (str_starts_with($p, '/roadmaps/')) echo 'aria-current="page"'; ?>>
        <svg class="se-icon" width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="14" y="14" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/></svg>
        <span>Roadmaps</span>
      </a>
      <a href="/physics/kinematics/" <?php if (!empty($GLOBALS['se_is_note']) || str_starts_with($p, '/formula-sheets/')) echo 'aria-current="page"'; ?>>
        <svg class="se-icon" width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/></svg>
        <span>Notes</span>
      </a>
      <a href="/mock/" <?php if ($p === '/mock/' || $p === '/pyq/') echo 'aria-current="page"'; ?>>
        <svg class="se-icon" width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.5"/></svg>
        <span>Practice</span>
      </a>
      <a href="/profile/" <?php if ($p === '/profile/' || $p === '/bookmarks/') echo 'aria-current="page"'; ?>>
        <svg class="se-icon" width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>
        <span>Profile</span>
      </a>
    </nav>
  <?php endif; ?>

  <dialog id="auth-dialog" class="se-dialog" aria-labelledby="auth-dialog-title">
    <div class="actions-row" style="justify-content: space-between;">
      <h2 id="auth-dialog-title" style="margin: 0;">Sync Your Progress (Optional)</h2>
      <button type="button" class="icon-btn" id="auth-dialog-close" aria-label="Close sign-in dialog">&#x2715;</button>
    </div>
    <p>Study freely on this device without signing in. Sign in with Google only if you want to back up and sync bookmarks, streaks, and test history across devices.</p>
    <div id="inapp-browser-warning" class="callout callout--warning" hidden>
      <p class="callout__title">In-App Browser Detected</p>
      <p>Google blocks sign-in inside Instagram, WhatsApp, Facebook, or Telegram browsers. Please tap the menu and choose <strong>Open in Chrome / Safari</strong>.</p>
      <button type="button" class="btn" id="copy-page-url">Copy Page Link</button>
    </div>
    <div id="auth-consent-wrap" style="margin: 0.75rem 0;">
      <label style="display: flex; align-items: flex-start; gap: 0.5rem;">
        <input type="checkbox" id="auth-consent-checkbox" style="min-height: 20px; width: 20px; height: 20px; margin-top: 2px;">
        <span>I agree to the <a href="/privacy/">Privacy Policy</a> and <a href="/terms/">Terms</a>.</span>
      </label>
    </div>
    <div id="auth-status-msg" aria-live="polite" style="margin: 0.5rem 0; color: var(--text-muted);"></div>
    <div class="actions-row">
      <button type="button" class="btn btn--primary" id="google-signin-btn">Continue with Google</button>
      <button type="button" class="btn" id="auth-guest-continue">Continue as Guest</button>
    </div>
  </dialog>

  <dialog id="search-dialog" class="se-dialog" aria-labelledby="search-dialog-title">
    <div class="actions-row" style="justify-content: space-between; margin-bottom: 0.75rem;">
      <h2 id="search-dialog-title" style="margin: 0;">Search Notes &amp; Chapters</h2>
      <button type="button" class="icon-btn" id="search-dialog-close" aria-label="Close search">&#x2715;</button>
    </div>
    <label for="search-input" class="sr-only">Search query</label>
    <input type="search" id="search-input" placeholder="Type chapter, formula, or topic..." style="width: 100%;">
    <div id="search-results" style="margin-top: 1rem;"></div>
  </dialog>

  <div id="sw-toast" class="toast no-print" role="status" aria-live="polite" hidden>
    <span>New content or update available.</span>
    <button type="button" class="btn btn--primary" id="sw-reload-btn">Refresh</button>
  </div>

  <script type="module" src="<?php echo se_h($assets['app.js']); ?>"></script>
  <?php if ($hasPractice): ?>
    <script type="module" src="<?php echo se_h($assets['practice-ui.js']); ?>"></script>
  <?php endif; ?>
  <?php if ($hasProfile): ?>
    <script type="module" src="<?php echo se_h($assets['profile-ui.js']); ?>"></script>
  <?php endif; ?>
</body>
</html>
<?php
}

function se_serve_404(): void {
    http_response_code(404);
    $static404 = SE_ROOT . '/404.html';
    if (is_file($static404)) {
        readfile($static404);
    } else {
        echo '<!DOCTYPE html><html><head><title>404 Not Found</title></head><body><h1>Page Not Found</h1><p><a href="/">Go Home</a></p></body></html>';
    }
    exit;
}
