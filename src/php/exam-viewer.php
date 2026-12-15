<?php
/**
 * Dynamic Exam & Exam-Subject Viewer Fallback for exams/chapters added via Admin Panel.
 * Routes: /{exam}/ and /{exam}/{subject}/
 */
declare(strict_types=1);
require_once __DIR__ . '/inc-site-shell.php';

$examId = (string)($_GET['exam'] ?? '');
$subjectId = (string)($_GET['subject'] ?? '');
if (!se_is_valid_slug($examId) || ($subjectId !== '' && !se_is_valid_slug($subjectId))) {
    se_serve_404();
}

$tax = se_load_taxonomy();
$exam = se_find_exam($tax, $examId);
if (!$exam) se_serve_404();
$cfg = se_read_json(SE_DATA_DIR . "/exams/{$examId}.json", []);

header('Cache-Control: public, max-age=60, must-revalidate');

if ($subjectId !== '') {
    $subj = se_find_subject($tax, $subjectId);
    if (!$subj) se_serve_404();
    $chapters = array_values(array_filter($subj['chapters'] ?? [], fn($c) => in_array($examId, $c['exams'] ?? [], true)));
    if (empty($chapters)) se_serve_404();

    se_render_public_shell_start([
        'taxonomy' => $tax,
        'title' => $exam['shortName'] . ' ' . $subj['name'] . ' — Chapters & Practice',
        'currentUrl' => "/{$examId}/{$subjectId}/",
    ]);
    ?>
    <nav class="breadcrumbs" aria-label="Breadcrumb">
      <a href="/">Home</a>
      <span aria-hidden="true">/</span>
      <a href="/<?php echo se_h($examId); ?>/"><?php echo se_h($exam['shortName']); ?></a>
      <span aria-hidden="true">/</span>
      <span aria-current="page"><?php echo se_h($subj['name']); ?></span>
    </nav>
    <h1><?php echo se_h($exam['name']); ?> &mdash; <?php echo se_h($subj['name']); ?></h1>
    <div class="card-grid">
      <?php foreach ($chapters as $ch): ?>
        <?php
        $hasNote = se_chapter_has_live_note($subj['id'], $ch['id']);
        $noteUrl = '/' . $subj['id'] . '/' . $ch['id'] . '/';
        $practiceUrl = $noteUrl . 'practice/';
        ?>
        <article class="card" data-subject="<?php echo se_h($subj['id']); ?>">
          <div>
            <h3><?php echo se_h($ch['name']); ?></h3>
            <?php if (!empty($ch['weightageByExam'][$examId])): ?>
              <p><strong>Weightage:</strong> <?php echo se_h((string)$ch['weightageByExam'][$examId]); ?></p>
            <?php endif; ?>
            <p><?php echo count($ch['topics'] ?? []); ?> topic(s)</p>
          </div>
          <div class="actions-row">
            <?php if ($hasNote): ?>
              <a href="<?php echo se_h($noteUrl); ?>" class="btn btn--primary">Read Notes</a>
            <?php endif; ?>
            <a href="<?php echo se_h($practiceUrl); ?>" class="btn <?php if (!$hasNote) echo 'btn--primary'; ?>">Practice</a>
          </div>
        </article>
      <?php endforeach; ?>
    </div>
    <?php
    se_render_public_shell_end();
    exit;
}

se_render_public_shell_start([
    'taxonomy' => $tax,
    'title' => $exam['name'] . ' — Notes, Syllabus & Practice',
    'currentUrl' => "/{$examId}/",
]);
?>
<nav class="breadcrumbs" aria-label="Breadcrumb">
  <a href="/">Home</a>
  <span aria-hidden="true">/</span>
  <span aria-current="page"><?php echo se_h($exam['name']); ?></span>
</nav>
<h1><?php echo se_h($exam['name']); ?></h1>
<div class="callout callout--warning">
  <p class="callout__title">Verify Against Official Notification</p>
  <p><?php echo se_h((string)($cfg['verificationNote'] ?? $exam['syllabusStatus'])); ?></p>
  <p>Official portal: <a href="<?php echo se_h((string)$exam['sourceUrl']); ?>" rel="noopener noreferrer"><?php echo se_h((string)$exam['sourceUrl']); ?></a> (last checked: <?php echo se_h((string)$exam['lastVerified']); ?>)</p>
</div>
<?php if (!empty($cfg)): ?>
  <h2>Exam Pattern Snapshot</h2>
  <div class="table-scroll">
    <table>
      <thead><tr><th>Section</th><th>Questions</th><th>Max Attempt</th><th>Question Types</th></tr></thead>
      <tbody>
        <?php foreach ($cfg['sections'] ?? [] as $sec): ?>
          <tr>
            <td><?php echo se_h((string)$sec['name']); ?></td>
            <td><?php echo (int)$sec['questionCount']; ?></td>
            <td><?php echo (int)$sec['maxAttempt']; ?></td>
            <td><?php echo se_h(implode(', ', $sec['questionTypes'] ?? [])); ?></td>
          </tr>
        <?php endforeach; ?>
      </tbody>
    </table>
  </div>
  <p>
    <strong>Duration:</strong> <?php echo (int)$cfg['durationMinutes']; ?> minutes &middot;
    <strong>Total Marks:</strong> <?php echo (int)$cfg['totalMarks']; ?> &middot;
    <strong>Virtual Calculator:</strong> <?php echo !empty($cfg['allowedTools']['virtualCalculator']) ? 'Allowed' : 'Not Allowed'; ?>
  </p>
<?php endif; ?>
<h2>Subjects for <?php echo se_h($exam['shortName']); ?></h2>
<div class="card-grid">
  <?php foreach ($tax['subjects'] ?? [] as $s): ?>
    <?php $matched = array_filter($s['chapters'] ?? [], fn($c) => in_array($examId, $c['exams'] ?? [], true)); ?>
    <?php if (empty($matched)) continue; ?>
    <article class="card" data-subject="<?php echo se_h($s['id']); ?>">
      <div>
        <h3><?php echo se_h($s['name']); ?></h3>
        <p><?php echo count($matched); ?> chapter(s) mapped</p>
      </div>
      <div class="actions-row">
        <a href="/<?php echo se_h($examId); ?>/<?php echo se_h($s['id']); ?>/" class="btn btn--primary">Open <?php echo se_h($s['name']); ?></a>
      </div>
    </article>
  <?php endforeach; ?>
</div>
<?php
se_render_public_shell_end();
