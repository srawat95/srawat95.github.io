<?php
/**
 * Dynamic Practice Runner Fallback for chapters added via Admin Panel.
 * Route: /{subject}/{chapter}/practice/
 */
declare(strict_types=1);
require_once __DIR__ . '/inc-site-shell.php';

$subjectId = (string)($_GET['subject'] ?? '');
$chapterId = (string)($_GET['chapter'] ?? '');

if (!se_is_valid_slug($subjectId) || !se_is_valid_slug($chapterId)) {
    se_serve_404();
}

$tax = se_load_taxonomy();
$subjObj = se_find_subject($tax, $subjectId);
$chapObj = se_find_chapter($tax, $subjectId, $chapterId);
if (!$subjObj || !$chapObj) {
    se_serve_404();
}

header('Cache-Control: public, max-age=60, must-revalidate');
$currentUrl = "/{$subjectId}/{$chapterId}/practice/";
$hasNote = se_chapter_has_live_note($subjectId, $chapterId);

se_render_public_shell_start([
    'taxonomy' => $tax,
    'title' => 'Practice: ' . $chapObj['name'] . ' (' . $subjObj['name'] . ')',
    'description' => 'Interactive practice session with instant hints and step-by-step solutions.',
    'hasPractice' => true,
    'hasMath' => true,
    'currentUrl' => $currentUrl,
]);
?>
<nav class="breadcrumbs" aria-label="Breadcrumb">
  <a href="/">Home</a>
  <span aria-hidden="true">/</span>
  <?php if ($hasNote): ?>
    <a href="/<?php echo se_h($subjectId); ?>/<?php echo se_h($chapterId); ?>/"><?php echo se_h($chapObj['name']); ?></a>
  <?php else: ?>
    <span><?php echo se_h($chapObj['name']); ?></span>
  <?php endif; ?>
  <span aria-hidden="true">/</span>
  <span aria-current="page">Practice</span>
</nav>

<section
  id="practice-root"
  data-mode="chapter"
  data-subject="<?php echo se_h($subjectId); ?>"
  data-chapter="<?php echo se_h($chapterId); ?>"
  data-exam=""
  aria-live="polite"
>
  <div class="question-card">
    <p>Loading questions and interactive practice tools...</p>
  </div>
</section>
<?php
se_render_public_shell_end(['hasPractice' => true]);
