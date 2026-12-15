<?php
/**
 * Shared HTML layout wrapper for Admin Panel pages.
 */
declare(strict_types=1);

function se_admin_header(string $title, string $activeSlug = 'dashboard', bool $showNav = true): void {
    $assets = se_asset_map();
    $flash = se_flash_pop();
    $navItems = [
        ['slug' => 'dashboard', 'href' => '/admin/index.php', 'label' => 'Dashboard'],
        ['slug' => 'taxonomy', 'href' => '/admin/taxonomy.php', 'label' => 'Exams & Syllabus'],
        ['slug' => 'notes', 'href' => '/admin/notes.php', 'label' => 'Chapter Notes'],
        ['slug' => 'questions', 'href' => '/admin/questions.php', 'label' => 'Question Bank'],
        ['slug' => 'import', 'href' => '/admin/import-csv.php', 'label' => 'Bulk CSV Import'],
        ['slug' => 'media', 'href' => '/admin/media.php', 'label' => 'Images & SVG'],
        ['slug' => 'backup', 'href' => '/admin/backup.php', 'label' => 'Backup Export'],
    ];
    ?><!DOCTYPE html>
<html lang="en" data-theme="light">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="robots" content="noindex, nofollow">
  <title><?php echo se_h($title); ?> | Shivam Explains Admin</title>
  <link rel="stylesheet" href="<?php echo se_h($assets['tokens.css']); ?>">
  <link rel="stylesheet" href="<?php echo se_h($assets['base.css']); ?>">
  <link rel="stylesheet" href="<?php echo se_h($assets['components.css']); ?>">
  <link rel="stylesheet" href="/assets/katex/katex.min.css">
  <link rel="stylesheet" href="/admin/admin.css">
</head>
<body>
<div class="admin-shell">
  <header class="admin-topbar">
    <div class="actions-row">
      <a href="<?php echo $showNav ? '/admin/index.php' : '/'; ?>" class="brand">
        <span class="brand__mark" aria-hidden="true">SE</span>
        <span class="brand__text">Admin Studio</span>
      </a>
      <a href="/" class="btn btn--ghost" target="_blank" rel="noopener">View Live Site</a>
    </div>
    <?php if ($showNav): ?>
      <div class="actions-row">
        <span class="badge">User: <?php echo se_h((string)($_SESSION['se_admin_user'] ?? 'admin')); ?></span>
        <form method="post" action="/admin/logout.php" style="margin: 0;">
          <?php echo se_csrf_field(); ?>
          <button type="submit" class="btn btn--danger">Log out</button>
        </form>
      </div>
    <?php endif; ?>
  </header>

  <?php if ($showNav): define('SE_ADMIN_NAV_OPENED', true); ?>
    <div class="admin-layout">
      <aside>
        <nav class="admin-nav" aria-label="Admin sections">
          <?php foreach ($navItems as $item): ?>
            <a
              href="<?php echo se_h($item['href']); ?>"
              <?php if ($item['slug'] === $activeSlug): ?>aria-current="page"<?php endif; ?>
            ><?php echo se_h($item['label']); ?></a>
          <?php endforeach; ?>
        </nav>
      </aside>
      <main id="admin-main" style="min-width: 0;">
  <?php else: ?>
    <main id="admin-main" style="min-width: 0; padding: var(--space-4);">
  <?php endif; ?>

  <?php if ($flash): ?>
    <div class="callout <?php echo $flash['type'] === 'error' ? 'callout--warning' : 'callout--trick'; ?>" role="status">
      <p style="margin: 0; font-weight: 700;"><?php echo se_h($flash['msg']); ?></p>
    </div>
  <?php endif;
}

function se_admin_footer(bool $withMathPreview = false): void {
    $assets = se_asset_map();
    ?>
      </main>
    <?php if (defined('SE_ADMIN_NAV_OPENED')): ?></div><?php endif; ?>
</div>
<?php if ($withMathPreview): ?>
  <script type="module" src="<?php echo se_h($assets['app.js']); ?>"></script>
<?php endif; ?>
</body>
</html>
<?php
}
