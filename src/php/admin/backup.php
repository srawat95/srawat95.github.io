<?php
/**
 * 1-Click Server Backup Exporter (/data/ + /img/ -> ZIP archive or JSON bundle fallback).
 */
declare(strict_types=1);
require_once __DIR__ . '/inc/bootstrap.php';
require_once __DIR__ . '/inc/data-ops.php';
require_once __DIR__ . '/inc/layout.php';

se_boot_admin(true);

if (($_GET['download'] ?? '') === 'zip' && class_exists('ZipArchive')) {
    $tmpZip = tempnam(sys_get_temp_dir(), 'se_backup_');
    $zip = new ZipArchive();
    if ($zip->open($tmpZip, ZipArchive::CREATE | ZipArchive::OVERWRITE) !== true) {
        http_response_code(500);
        exit('Unable to create ZIP archive.');
    }

    foreach ([SE_DATA_DIR => 'data', SE_IMG_DIR => 'img'] as $dir => $prefix) {
        foreach (se_walk_files($dir, '') as $full) {
            if (str_ends_with($full, '.htaccess')) continue;
            $rel = $prefix . str_replace('\\', '/', substr($full, strlen($dir)));
            $zip->addFile($full, $rel);
        }
    }
    $zip->close();

    $fname = 'shivam-explains-backup-' . gmdate('Y-m-d_His') . '.zip';
    header('Content-Type: application/zip');
    header("Content-Disposition: attachment; filename=\"{$fname}\"");
    header('Content-Length: ' . filesize($tmpZip));
    readfile($tmpZip);
    @unlink($tmpZip);
    exit;
}

if (($_GET['download'] ?? '') === 'json') {
    $bundle = [
        'exportedAt' => gmdate('c'),
        'files' => [],
    ];
    foreach (se_walk_files(SE_DATA_DIR, '.json') as $full) {
        $rel = 'data' . str_replace('\\', '/', substr($full, strlen(SE_DATA_DIR)));
        $bundle['files'][$rel] = se_read_json($full);
    }
    $fname = 'shivam-explains-data-backup-' . gmdate('Y-m-d_His') . '.json';
    header('Content-Type: application/json; charset=utf-8');
    header("Content-Disposition: attachment; filename=\"{$fname}\"");
    echo json_encode($bundle, JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE);
    exit;
}

se_admin_header('Backup Export', 'backup');
?>
<h1>Download Live Content Backup</h1>

<section class="admin-panel">
  <p>
    Because future FTP code deploys preserve live server files under <code>/data/</code>, download a backup regularly before major site updates.
  </p>
  <div class="actions-row">
    <?php if (class_exists('ZipArchive')): ?>
      <a href="/admin/backup.php?download=zip" class="btn btn--primary">Download Full ZIP Backup (data + images)</a>
    <?php else: ?>
      <span class="badge badge--warn">ZipArchive extension unavailable — use JSON bundle below</span>
    <?php endif; ?>
    <a href="/admin/backup.php?download=json" class="btn btn--secondary">Download All JSON Data Bundle (.json)</a>
  </div>
</section>
<?php se_admin_footer(); ?>
