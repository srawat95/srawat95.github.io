<?php
/**
 * Safe Image & SVG Diagram Uploader (/img/q/ & /img/notes/).
 */
declare(strict_types=1);
require_once __DIR__ . '/inc/bootstrap.php';
require_once __DIR__ . '/inc/data-ops.php';
require_once __DIR__ . '/inc/layout.php';

se_boot_admin(true);

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    se_verify_csrf();
    try {
        $folder = (string)($_POST['folder'] ?? 'q');
        if (empty($_FILES['image_file'])) {
            throw new RuntimeException('No file selected.');
        }
        $publicUrl = se_handle_image_upload($_FILES['image_file'], $folder);
        se_flash_set('success', "Image saved safely to {$publicUrl}");
    } catch (Throwable $e) {
        se_flash_set('error', $e->getMessage());
    }
    header('Location: /admin/media.php');
    exit;
}

$qImgs = se_walk_files(SE_IMG_DIR . '/q', '');
$nImgs = se_walk_files(SE_IMG_DIR . '/notes', '');
$allMedia = array_merge($qImgs, $nImgs);

se_admin_header('Images & Diagrams', 'media');
?>
<h1>Upload &amp; Browse Diagrams</h1>

<section class="admin-panel">
  <h2>Upload Image or SVG Diagram</h2>
  <p>Allowed formats: <strong>.svg</strong> (script-sanitized), <strong>.png</strong>, <strong>.jpg</strong>, <strong>.webp</strong> (max 2 MB).</p>
  <form method="post" action="/admin/media.php" enctype="multipart/form-data">
    <?php echo se_csrf_field(); ?>
    <div class="admin-form-grid">
      <div class="admin-field">
        <label for="media-folder">Target Folder</label>
        <select id="media-folder" name="folder">
          <option value="q">Question Figures (/img/q/)</option>
          <option value="notes">Chapter Note Diagrams (/img/notes/)</option>
        </select>
      </div>
      <div class="admin-field">
        <label for="media-file">Choose Image / SVG</label>
        <input type="file" id="media-file" name="image_file" accept=".svg,.png,.jpg,.jpeg,.webp" required>
      </div>
    </div>
    <button type="submit" class="btn btn--primary">Upload &amp; Sanitize</button>
  </form>
</section>

<section class="admin-panel">
  <h2>Uploaded Assets (<?php echo count($allMedia); ?>)</h2>
  <div class="card-grid">
    <?php foreach ($allMedia as $fullPath): ?>
      <?php
      $ext = strtolower(pathinfo($fullPath, PATHINFO_EXTENSION));
      if (!in_array($ext, ['svg', 'png', 'jpg', 'jpeg', 'webp'], true)) continue;
      $rel = str_replace('\\', '/', substr($fullPath, strlen(SE_ROOT)));
      ?>
      <article class="card">
        <img src="<?php echo se_h($rel); ?>" alt="" style="max-height: 120px; object-fit: contain; background: var(--bg-subtle); border-radius: var(--radius-sm); padding: var(--space-2);">
        <code><?php echo se_h($rel); ?></code>
      </article>
    <?php endforeach; ?>
  </div>
</section>
<?php se_admin_footer(); ?>
