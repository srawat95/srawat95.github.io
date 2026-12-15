<?php
/**
 * Dynamic Chapter Notes Fallback & Live Updated Note Viewer
 * Routes: /{subject}/{chapter}/ and /hi/{subject}/{chapter}/
 */
declare(strict_types=1);
require_once __DIR__ . '/inc-site-shell.php';

$lang = ($_GET['lang'] ?? 'en') === 'hi' ? 'hi' : 'en';
$subjectId = (string)($_GET['subject'] ?? '');
$chapterId = (string)($_GET['chapter'] ?? '');

if (!se_is_valid_slug($subjectId) || !se_is_valid_slug($chapterId)) {
    se_serve_404();
}

$noteFile = SE_DATA_DIR . "/notes/{$lang}/{$subjectId}/{$chapterId}.json";
if (!is_file($noteFile)) {
    se_serve_404();
}

$note = se_read_json($noteFile);
$status = (string)($note['status'] ?? 'draft');
$isPreview = !empty($_GET['preview']);

if ($status !== 'published') {
    $allowPreview = false;
    if ($isPreview && se_is_configured()) {
        se_start_session();
        $allowPreview = se_is_authenticated();
    }
    if (!$allowPreview) {
        $staticFile = $lang === 'hi'
            ? SE_ROOT . "/hi/{$subjectId}/{$chapterId}/index.html"
            : SE_ROOT . "/{$subjectId}/{$chapterId}/index.html";
        if (is_file($staticFile)) {
            readfile($staticFile);
            exit;
        }
        se_serve_404();
    }
    header('Cache-Control: no-store, max-age=0');
} else {
    header('Cache-Control: public, max-age=60, must-revalidate');
}

$tax = se_load_taxonomy();
$subjObj = se_find_subject($tax, $subjectId);
$subjName = $subjObj['name'] ?? ucwords(str_replace('-', ' ', $subjectId));
$chapterKey = "{$subjectId}/{$chapterId}";
$currentUrl = $lang === 'hi' ? "/hi/{$subjectId}/{$chapterId}/" : "/{$subjectId}/{$chapterId}/";
$otherLangUrl = $lang === 'hi' ? "/{$subjectId}/{$chapterId}/" : "/hi/{$subjectId}/{$chapterId}/";
$hasOtherLang = is_file(
    $lang === 'hi'
        ? SE_DATA_DIR . "/notes/en/{$subjectId}/{$chapterId}.json"
        : SE_DATA_DIR . "/notes/hi/{$subjectId}/{$chapterId}.json"
) || is_file(
    $lang === 'hi'
        ? SE_ROOT . "/{$subjectId}/{$chapterId}/index.html"
        : SE_ROOT . "/hi/{$subjectId}/{$chapterId}/index.html"
);

$toc = [];
$htmlBody = se_render_note_html((string)($note['bodyMarkdown'] ?? ''), $toc);
$wordCount = str_word_count(strip_tags($htmlBody));
$readMins = max(1, (int)ceil($wordCount / 180));

$rightRailHtml = '';
if (!empty($toc)) {
    $rightRailHtml .= '<aside class="toc-panel toc-panel--desktop no-print" aria-label="On this page">';
    $rightRailHtml .= '<strong>On this page</strong><ul class="toc-list">';
    foreach ($toc as $item) {
        $lvlClass = 'toc-lvl-' . (int)$item['level'];
        $rightRailHtml .= '<li class="' . $lvlClass . '"><a href="#' . se_h($item['id']) . '">' . se_h($item['text']) . '</a></li>';
    }
    $rightRailHtml .= '</ul></aside>';
}

se_render_public_shell_start([
    'taxonomy' => $tax,
    'title' => (string)($note['title'] ?? $chapterId),
    'description' => (string)($note['description'] ?? ''),
    'lang' => $lang,
    'gridClass' => 'shell-grid--note',
    'hasMath' => true,
    'isNote' => true,
    'currentUrl' => $currentUrl,
]);
?>
<article data-pagefind-body data-note-url="<?php echo se_h($currentUrl); ?>" data-note-title="<?php echo se_h((string)($note['title'] ?? '')); ?>">
  <nav class="breadcrumbs no-print" aria-label="Breadcrumb">
    <a href="/">Home</a>
    <span aria-hidden="true">/</span>
    <a href="/formula-sheets/<?php echo se_h($subjectId); ?>/"><?php echo se_h($subjName); ?></a>
    <span aria-hidden="true">/</span>
    <span aria-current="page"><?php echo se_h((string)($note['title'] ?? '')); ?></span>
  </nav>

  <?php if ($status !== 'published'): ?>
    <div class="callout callout--warning no-print">
      <p class="callout__title">Admin Draft Preview</p>
      <p style="margin:0;">This note is currently marked as <strong>draft</strong> and is visible only to the signed-in admin.</p>
    </div>
  <?php endif; ?>

  <header>
    <h1><?php echo se_h((string)($note['title'] ?? '')); ?></h1>
    <div class="note-meta">
      <span><strong>Read time:</strong> <?php echo $readMins; ?> min</span>
      <span><strong>Level:</strong> <?php echo se_h(ucfirst((string)($note['level'] ?? 'intermediate'))); ?></span>
      <span><strong>Version:</strong> <?php echo se_h((string)($note['version'] ?? '1.0.0')); ?></span>
      <span><strong>Reviewed:</strong> <?php echo se_h((string)($note['lastReviewed'] ?? '')); ?> by <?php echo se_h((string)($note['reviewer'] ?? $note['author'] ?? 'Shivam')); ?></span>
      <span class="badge badge--warn">Verify against latest official syllabus</span>
      <?php foreach ($note['exam'] ?? [] as $ex): ?>
        <a href="/<?php echo se_h((string)$ex); ?>/" class="badge"><?php echo se_h(strtoupper((string)$ex)); ?></a>
      <?php endforeach; ?>
    </div>

    <div class="actions-row no-print" style="margin-bottom: 1rem;">
      <a href="/<?php echo se_h($subjectId); ?>/<?php echo se_h($chapterId); ?>/practice/" class="btn btn--primary">
        Practice <?php echo se_h(ucwords(str_replace('-', ' ', $chapterId))); ?> Questions
      </a>
      <button type="button" class="btn" id="mark-chapter-done-btn" data-chapter-key="<?php echo se_h($chapterKey); ?>" aria-pressed="false">Mark Completed</button>
      <button type="button" class="btn" id="print-note-btn">Print / Save PDF</button>
      <?php if ($hasOtherLang): ?>
        <a href="<?php echo se_h($otherLangUrl); ?>" class="btn"><?php echo $lang === 'hi' ? 'Read in English' : 'हिंदी में पढ़ें'; ?></a>
      <?php endif; ?>
      <a href="/contact/?errata=<?php echo urlencode($currentUrl); ?>&title=<?php echo urlencode((string)($note['title'] ?? '')); ?>" class="btn">Report Error</a>
    </div>
  </header>

  <?php if (!empty($note['prerequisites'])): ?>
    <div class="callout callout--note">
      <p class="callout__title">Prerequisites</p>
      <p>Before studying this chapter, make sure you are comfortable with: <?php echo se_h(implode(', ', $note['prerequisites'])); ?>.</p>
    </div>
  <?php endif; ?>

  <?php if (!empty($toc)): ?>
    <nav class="toc-panel toc-panel--mobile no-print" aria-label="Table of contents">
      <strong>On this page</strong>
      <ul class="toc-list">
        <?php foreach ($toc as $item): ?>
          <li class="toc-lvl-<?php echo (int)$item['level']; ?>"><a href="#<?php echo se_h($item['id']); ?>"><?php echo se_h($item['text']); ?></a></li>
        <?php endforeach; ?>
      </ul>
    </nav>
  <?php endif; ?>

  <div class="note-body" data-dynamic-note-math>
    <?php echo $htmlBody; ?>
  </div>

  <?php if (!empty($note['sources'])): ?>
    <section aria-labelledby="sources-heading" style="margin-top: 2rem;">
      <h2 id="sources-heading">Sources &amp; Syllabus Alignment</h2>
      <ul>
        <?php foreach ($note['sources'] as $src): ?>
          <li><?php echo se_h((string)$src); ?></li>
        <?php endforeach; ?>
      </ul>
    </section>
  <?php endif; ?>
</article>
<?php
se_render_public_shell_end(['rightRailHtml' => $rightRailHtml]);
