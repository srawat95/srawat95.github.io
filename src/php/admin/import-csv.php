<?php
/**
 * Bulk CSV Question & Solution Importer (matches /templates/questions-template.csv).
 */
declare(strict_types=1);
require_once __DIR__ . '/inc/bootstrap.php';
require_once __DIR__ . '/inc/data-ops.php';
require_once __DIR__ . '/inc/layout.php';

se_boot_admin(true);

if (($_GET['download_template'] ?? '') === '1') {
    header('Content-Type: text/csv; charset=utf-8');
    header('Content-Disposition: attachment; filename="questions-template.csv"');
    echo "id,subject,chapter,type,exams,topics,difficulty,sourceKind,sourceExam,sourceYear,sourceShift,copyrightReview,status,markingRef,timeSeconds,conceptsTested,statementEn,optionA,optionB,optionC,optionD,correctAnswer,answerValue,answerTolerance,answerUnit,answerRange,solutionEn,hints,commonMistake,statementHi,solutionHi,imageSrc,imageAlt,reviewedBy\n";
    echo ",physics,kinematics,mcq_single,jee-main|neet,motion-in-1d,2,original,,,,cleared,draft,jee-main,90,SUVAT equations|Acceleration,\"A body starts from rest with uniform acceleration $2\\text{ m/s}^2$. Find distance covered in $3\\text{ s}$.\",\"$6\\text{ m}$\",\"$9\\text{ m}$\",\"$12\\text{ m}$\",\"$18\\text{ m}$\",B,,,,\"Use $s = ut + \\frac{1}{2}at^2 = 0 + \\frac{1}{2}(2)(3)^2 = 9\\text{ m}$.\",\"Recall $u = 0$ at start.\",\"Forgetting the factor of 1/2.\",,,,,Shivam\n";
    exit;
}

$report = null;
$error = '';

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    se_verify_csrf();
    try {
        if (empty($_FILES['csv_file']['tmp_name'])) {
            throw new RuntimeException('Please choose a CSV file to import.');
        }
        $csvRaw = (string)file_get_contents((string)$_FILES['csv_file']['tmp_name']);
        $autoId = !empty($_POST['auto_id']);
        $dryRun = !empty($_POST['dry_run']);

        $report = se_import_csv_rows($csvRaw, $autoId, $dryRun);
        if (empty($report['errors']) && !$dryRun) {
            se_flash_set('success', "Imported {$report['validCount']} question(s) and rebuilt manifest.json.");
        }
    } catch (Throwable $e) {
        $error = $e->getMessage();
    }
}

se_admin_header('Bulk CSV Import', 'import');
?>
<h1>Bulk Import Questions via CSV</h1>

<section class="admin-panel">
  <p>
    Upload a UTF-8 CSV spreadsheet matching <code>templates/questions-template.csv</code>.
    Use <code>|</code> (pipe) between multiple <code>exams</code>, <code>topics</code>, <code>conceptsTested</code>, <code>hints</code>, or multi-correct answers.
  </p>
  <p><a href="/admin/import-csv.php?download_template=1" class="btn btn--secondary">Download Sample CSV Template</a></p>

  <?php if ($error !== ''): ?>
    <div class="callout callout--warning"><p style="margin:0;"><?php echo se_h($error); ?></p></div>
  <?php endif; ?>

  <form method="post" action="/admin/import-csv.php" enctype="multipart/form-data">
    <?php echo se_csrf_field(); ?>
    <div class="admin-field">
      <label for="csv-file">Choose .csv file</label>
      <input type="file" id="csv-file" name="csv_file" accept=".csv,text/csv" required>
    </div>
    <div class="admin-check-row" style="margin-bottom: var(--space-3);">
      <label class="admin-check-pill"><input type="checkbox" name="auto_id" value="1" checked> Auto-generate sequential IDs when blank</label>
      <label class="admin-check-pill"><input type="checkbox" name="dry_run" value="1" checked> Dry-run validate first (do not write yet)</label>
    </div>
    <button type="submit" class="btn btn--primary">Run CSV Import</button>
  </form>
</section>

<?php if ($report): ?>
  <section class="admin-panel">
    <h2>Import Result (<?php echo (int)$report['validCount']; ?> / <?php echo (int)$report['rowsTotal']; ?> valid)</h2>
    <?php if (!empty($report['errors'])): ?>
      <div class="callout callout--warning">
        <p class="callout__title">Validation Errors Found (No files were overwritten)</p>
        <ul>
          <?php foreach ($report['errors'] as $err): ?>
            <li><?php echo se_h($err); ?></li>
          <?php endforeach; ?>
        </ul>
      </div>
    <?php endif; ?>

    <?php if (!empty($report['preview'])): ?>
      <div class="table-scroll">
        <table>
          <thead><tr><th>CSV Row</th><th>Question ID</th><th>Chapter</th><th>Type</th><th>Status</th></tr></thead>
          <tbody>
            <?php foreach ($report['preview'] as $pr): ?>
              <tr>
                <td><?php echo (int)$pr['row']; ?></td>
                <td><code><?php echo se_h($pr['id']); ?></code></td>
                <td><code><?php echo se_h($pr['chapter']); ?></code></td>
                <td><?php echo se_h($pr['type']); ?></td>
                <td><?php echo se_h($pr['status']); ?></td>
              </tr>
            <?php endforeach; ?>
          </tbody>
        </table>
      </div>
    <?php endif; ?>
  </section>
<?php endif; ?>
<?php se_admin_footer(); ?>
