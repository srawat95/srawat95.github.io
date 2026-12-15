<?php
/**
 * Admin Studio Overview Dashboard.
 */
declare(strict_types=1);
require_once __DIR__ . '/inc/bootstrap.php';
require_once __DIR__ . '/inc/data-ops.php';
require_once __DIR__ . '/inc/layout.php';

se_boot_admin(true);

$tax = se_load_taxonomy();
$manifest = se_read_json(SE_DATA_DIR . '/manifest.json', []);
$noteFiles = se_walk_files(SE_DATA_DIR . '/notes', '.json');
$imgFiles = array_merge(
    se_walk_files(SE_IMG_DIR . '/q', ''),
    se_walk_files(SE_IMG_DIR . '/notes', '')
);

$totalChapters = 0;
foreach ($tax['subjects'] ?? [] as $s) {
    $totalChapters += count($s['chapters'] ?? []);
}

$maxJsonSeen = 0;
foreach (se_walk_files(SE_DATA_DIR, '.json') as $jf) {
    $sz = (int)filesize($jf);
    if ($sz > $maxJsonSeen) $maxJsonSeen = $sz;
}
$maxLimit = (int)(se_config()['max_json_bytes'] ?? 204800);

if ($_SERVER['REQUEST_METHOD'] === 'POST' && ($_POST['action'] ?? '') === 'rebuild_manifest') {
    se_verify_csrf();
    try {
        se_rebuild_manifest();
        se_flash_set('success', 'Manifest rebuilt successfully from /data/questions and /data/solutions.');
    } catch (Throwable $e) {
        se_flash_set('error', 'Manifest rebuild failed: ' . $e->getMessage());
    }
    header('Location: /admin/index.php');
    exit;
}

se_admin_header('Dashboard', 'dashboard');
?>
<h1>Content Management Dashboard</h1>

<div class="stats-strip">
  <div class="stat-tile">
    <span class="stat-tile__val"><?php echo count($tax['exams'] ?? []); ?></span>
    <span class="stat-tile__lbl">Exams Configured</span>
  </div>
  <div class="stat-tile">
    <span class="stat-tile__val"><?php echo $totalChapters; ?></span>
    <span class="stat-tile__lbl">Syllabus Chapters</span>
  </div>
  <div class="stat-tile">
    <span class="stat-tile__val"><?php echo (int)($manifest['totals']['published'] ?? 0); ?> / <?php echo (int)($manifest['totals']['questions'] ?? 0); ?></span>
    <span class="stat-tile__lbl">Published / Total Questions</span>
  </div>
  <div class="stat-tile">
    <span class="stat-tile__val"><?php echo count($noteFiles); ?></span>
    <span class="stat-tile__lbl">Dynamic Notes in /data/notes</span>
  </div>
</div>

<section class="admin-panel">
  <h2>Quick Authoring Actions</h2>
  <div class="card-grid">
    <article class="card">
      <div>
        <h3>Add / Edit Exam or Chapter</h3>
        <p>Manage exams, subjects, chapters, topics, weightage, and exam marking schemes.</p>
      </div>
      <a href="/admin/taxonomy.php" class="btn btn--primary">Open Syllabus Editor</a>
    </article>
    <article class="card">
      <div>
        <h3>Write Chapter Notes</h3>
        <p>Create or update EN/HI Markdown notes with LaTeX math, callouts, and live preview.</p>
      </div>
      <a href="/admin/notes.php" class="btn btn--primary">Open Notes Studio</a>
    </article>
    <article class="card">
      <div>
        <h3>Add Questions &amp; Solutions</h3>
        <p>Author any of the 11 question types with automatic sequential IDs and schema validation.</p>
      </div>
      <a href="/admin/questions.php" class="btn btn--primary">Open Question Bank</a>
    </article>
    <article class="card">
      <div>
        <h3>Bulk Import CSV &amp; Backups</h3>
        <p>Upload spreadsheets matching <code>questions-template.csv</code> or download a full ZIP backup.</p>
      </div>
      <div class="actions-row">
        <a href="/admin/import-csv.php" class="btn btn--secondary">CSV Import</a>
        <a href="/admin/backup.php" class="btn">Download Backup</a>
      </div>
    </article>
  </div>
</section>

<section class="admin-panel">
  <h2>Server Health &amp; Chapter Bundles</h2>
  <p>
    Largest JSON payload: <strong><?php echo number_format($maxJsonSeen / 1024, 1); ?> KB</strong> /
    <?php echo number_format($maxLimit / 1024, 0); ?> KB limit.
    Total uploaded media files: <strong><?php echo count($imgFiles); ?></strong>.
  </p>

  <form method="post" action="/admin/index.php" style="margin-bottom: var(--space-4);">
    <?php echo se_csrf_field(); ?>
    <input type="hidden" name="action" value="rebuild_manifest">
    <button type="submit" class="btn btn--secondary">Rebuild /data/manifest.json Now</button>
  </form>

  <div class="table-scroll">
    <table>
      <thead>
        <tr>
          <th>Chapter</th>
          <th>Published Qs</th>
          <th>Total Qs</th>
          <th>Questions Size</th>
          <th>Solutions Size</th>
          <th>Actions</th>
        </tr>
      </thead>
      <tbody>
        <?php foreach ($manifest['chapters'] ?? [] as $c): ?>
          <tr>
            <td><code><?php echo se_h($c['subject'] . '/' . $c['chapter']); ?></code></td>
            <td><?php echo (int)$c['questionCount']; ?></td>
            <td><?php echo (int)$c['totalCount']; ?></td>
            <td><?php echo number_format(((int)$c['questionBytes']) / 1024, 1); ?> KB</td>
            <td><?php echo number_format(((int)$c['solutionBytes']) / 1024, 1); ?> KB</td>
            <td class="actions-row">
              <a href="/admin/questions.php?subject=<?php echo urlencode((string)$c['subject']); ?>&chapter=<?php echo urlencode((string)$c['chapter']); ?>" class="btn">Questions</a>
              <a href="/admin/notes.php?subject=<?php echo urlencode((string)$c['subject']); ?>&chapter=<?php echo urlencode((string)$c['chapter']); ?>" class="btn">Notes</a>
            </td>
          </tr>
        <?php endforeach; ?>
      </tbody>
    </table>
  </div>
</section>
<?php se_admin_footer(); ?>
