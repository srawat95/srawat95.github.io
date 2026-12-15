<?php
/**
 * Admin Login (rate-limited, bcrypt verified, CSRF & strict session protected).
 */
declare(strict_types=1);
require_once __DIR__ . '/inc/bootstrap.php';

se_boot_admin(false);

if (se_is_authenticated()) {
    header('Location: /admin/index.php');
    exit;
}

$error = '';
if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    se_verify_csrf();
    $waitSec = se_rate_limit_check('admin_login', 5, 600);
    if ($waitSec > 0) {
        $error = "Too many failed login attempts. Try again in {$waitSec} seconds.";
    } else {
        $cfg = se_config();
        $user = trim((string)($_POST['username'] ?? ''));
        $pass = (string)($_POST['password'] ?? '');
        $validUser = hash_equals((string)($cfg['admin_username'] ?? ''), $user);
        $validPass = password_verify($pass, (string)($cfg['admin_password_hash'] ?? ''));

        if ($validUser && $validPass) {
            se_rate_limit_clear('admin_login');
            session_regenerate_id(true);
            $_SESSION['se_admin_auth'] = true;
            $_SESSION['se_admin_user'] = $user;
            $_SESSION['se_admin_last_active'] = time();
            $_SESSION['se_csrf_token'] = bin2hex(random_bytes(32));
            header('Location: /admin/index.php');
            exit;
        }
        se_rate_limit_record('admin_login', 600);
        $error = 'Invalid username or password.';
    }
}

se_admin_header('Sign In', 'login', false);
?>
<div class="admin-auth-card">
  <span class="badge">Protected Area</span>
  <h1 style="margin: var(--space-2) 0;">Admin Studio Sign In</h1>
  <p style="color: var(--text-muted); font-size: var(--text-sm);">
    Sign in to add chapter notes, questions, syllabus exams/topics, and diagrams directly on your server.
  </p>

  <?php if ($error !== ''): ?>
    <div class="callout callout--warning" role="alert"><p style="margin:0;"><?php echo se_h($error); ?></p></div>
  <?php endif; ?>

  <form method="post" action="/admin/login.php">
    <?php echo se_csrf_field(); ?>
    <div class="admin-field">
      <label for="login-user">Username</label>
      <input type="text" id="login-user" name="username" required autocomplete="username">
    </div>
    <div class="admin-field">
      <label for="login-pass">Password</label>
      <input type="password" id="login-pass" name="password" required autocomplete="current-password">
    </div>
    <button type="submit" class="btn btn--primary" style="width: 100%;">Sign In</button>
  </form>
</div>
<?php se_admin_footer(); ?>
