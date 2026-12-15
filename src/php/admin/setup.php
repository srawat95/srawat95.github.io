<?php
/**
 * First-run Admin credentials setup wizard.
 * Automatically locks itself once admin/config.php is written.
 */
declare(strict_types=1);
require_once __DIR__ . '/inc/bootstrap.php';

se_boot_admin(false);

if (se_is_configured()) {
    http_response_code(403);
    se_admin_header('Setup Locked', 'dashboard', false);
    echo '<div class="admin-auth-card"><h1>Setup Complete</h1><p>Admin configuration is already locked. <a href="/admin/login.php" class="btn btn--primary">Go to Login</a></p></div>';
    se_admin_footer();
    exit;
}

$error = '';
if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    se_verify_csrf();
    $username = trim((string)($_POST['username'] ?? ''));
    $password = (string)($_POST['password'] ?? '');
    $confirm = (string)($_POST['confirm'] ?? '');

    if (!preg_match('/^[a-zA-Z0-9_.-]{3,32}$/', $username)) {
        $error = 'Username must be 3–32 alphanumeric characters (._- allowed).';
    } elseif (strlen($password) < 10) {
        $error = 'Choose a strong password of at least 10 characters.';
    } elseif ($password !== $confirm) {
        $error = 'Password and confirmation do not match.';
    } else {
        $hash = password_hash($password, PASSWORD_BCRYPT);
        $secret = bin2hex(random_bytes(32));
        $phpContent = "<?php\nreturn " . var_export([
            'admin_username' => $username,
            'admin_password_hash' => $hash,
            'csrf_secret' => $secret,
            'session_lifetime' => 7200,
            'max_json_bytes' => 204800,
            'max_image_bytes' => 2097152,
        ], true) . ";\n";

        if (@file_put_contents(SE_CONFIG_FILE, $phpContent, LOCK_EX) === false) {
            $error = 'Could not write admin/config.php. Check folder permissions or copy config.sample.php manually.';
        } else {
            @chmod(SE_CONFIG_FILE, 0640);
            se_flash_set('success', 'Admin account created and setup locked. Please sign in.');
            header('Location: /admin/login.php');
            exit;
        }
    }
}

se_admin_header('Initial Setup', 'dashboard', false);
?>
<div class="admin-auth-card">
  <span class="badge">One-Time Setup</span>
  <h1 style="margin: var(--space-2) 0;">Configure Admin Login</h1>
  <p style="color: var(--text-muted); font-size: var(--text-sm);">
    Set your administrator username and password. Once saved into <code>admin/config.php</code>, this setup page locks permanently.
  </p>

  <?php if ($error !== ''): ?>
    <div class="callout callout--warning"><p style="margin:0;"><?php echo se_h($error); ?></p></div>
  <?php endif; ?>

  <form method="post" action="/admin/setup.php">
    <?php echo se_csrf_field(); ?>
    <div class="admin-field">
      <label for="setup-user">Admin Username</label>
      <input type="text" id="setup-user" name="username" value="<?php echo se_h($_POST['username'] ?? 'admin'); ?>" required autocomplete="username">
    </div>
    <div class="admin-field">
      <label for="setup-pass">Password (min 10 characters)</label>
      <input type="password" id="setup-pass" name="password" minlength="10" required autocomplete="new-password">
    </div>
    <div class="admin-field">
      <label for="setup-confirm">Confirm Password</label>
      <input type="password" id="setup-confirm" name="confirm" minlength="10" required autocomplete="new-password">
    </div>
    <button type="submit" class="btn btn--primary" style="width: 100%;">Save Credentials &amp; Lock Setup</button>
  </form>
</div>
<?php se_admin_footer(); ?>
