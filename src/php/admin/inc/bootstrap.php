<?php
/**
 * Core bootstrap, security headers, sessions, CSRF, rate limiting, and atomic JSON helpers.
 */
declare(strict_types=1);

if (!defined('SE_ROOT')) {
    define('SE_ROOT', dirname(__DIR__, 2));
}
if (!defined('SE_DATA_DIR')) {
    define('SE_DATA_DIR', SE_ROOT . '/data');
}
if (!defined('SE_IMG_DIR')) {
    define('SE_IMG_DIR', SE_ROOT . '/img');
}
if (!defined('SE_ADMIN_DIR')) {
    define('SE_ADMIN_DIR', dirname(__DIR__));
}
if (!defined('SE_STORAGE_DIR')) {
    define('SE_STORAGE_DIR', SE_ADMIN_DIR . '/storage');
}
if (!defined('SE_CONFIG_FILE')) {
    define('SE_CONFIG_FILE', SE_ADMIN_DIR . '/config.php');
}

function se_is_https(): bool {
    if (!empty($_SERVER['HTTPS']) && strtolower((string)$_SERVER['HTTPS']) !== 'off') {
        return true;
    }
    if ((int)($_SERVER['SERVER_PORT'] ?? 80) === 443) {
        return true;
    }
    $fwd = strtolower((string)($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? ''));
    return $fwd === 'https';
}

function se_send_admin_headers(): void {
    if (headers_sent()) return;
    header('X-Content-Type-Options: nosniff');
    header('X-Frame-Options: DENY');
    header('Referrer-Policy: same-origin');
    header('Cache-Control: no-store, no-cache, must-revalidate, max-age=0');
    header('Pragma: no-cache');
}

function se_ensure_dir(string $dir): void {
    if (!is_dir($dir)) {
        @mkdir($dir, 0755, true);
    }
}

function se_is_configured(): bool {
    if (!is_file(SE_CONFIG_FILE)) return false;
    $cfg = @require SE_CONFIG_FILE;
    return is_array($cfg)
        && !empty($cfg['admin_username'])
        && !empty($cfg['admin_password_hash'])
        && !empty($cfg['csrf_secret']);
}

function se_config(): array {
    static $cached = null;
    if ($cached !== null) return $cached;
    if (!is_file(SE_CONFIG_FILE)) {
        $cached = [];
        return $cached;
    }
    $loaded = @require SE_CONFIG_FILE;
    $cached = is_array($loaded) ? $loaded : [];
    return $cached;
}

function se_start_session(): void {
    if (session_status() === PHP_SESSION_ACTIVE) return;

    $sessionsDir = SE_STORAGE_DIR . '/sessions';
    se_ensure_dir($sessionsDir);
    if (is_dir($sessionsDir) && is_writable($sessionsDir)) {
        @ini_set('session.save_path', $sessionsDir);
    }

    @ini_set('session.use_strict_mode', '1');
    @ini_set('session.use_only_cookies', '1');
    session_name('SE_ADMIN_SESS');
    session_set_cookie_params([
        'lifetime' => 0,
        'path' => '/',
        'domain' => '',
        'secure' => se_is_https(),
        'httponly' => true,
        'samesite' => 'Strict',
    ]);
    session_start();
}

function se_boot_admin(bool $requireAuth = true): void {
    se_send_admin_headers();
    se_start_session();

    if (!se_is_configured()) {
        $script = basename((string)($_SERVER['SCRIPT_NAME'] ?? ''));
        if ($script !== 'setup.php') {
            header('Location: /admin/setup.php');
            exit;
        }
        return;
    }

    if ($requireAuth) {
        se_require_auth();
    }
}

function se_is_authenticated(): bool {
    if (empty($_SESSION['se_admin_auth']) || empty($_SESSION['se_admin_user'])) {
        return false;
    }
    $cfg = se_config();
    $lifetime = (int)($cfg['session_lifetime'] ?? 7200);
    $lastActive = (int)($_SESSION['se_admin_last_active'] ?? 0);
    if ($lifetime > 0 && (time() - $lastActive) > $lifetime) {
        $_SESSION = [];
        return false;
    }
    $_SESSION['se_admin_last_active'] = time();
    return true;
}

function se_require_auth(): void {
    if (!se_is_authenticated()) {
        $script = basename((string)($_SERVER['SCRIPT_NAME'] ?? ''));
        if ($script !== 'login.php') {
            header('Location: /admin/login.php');
            exit;
        }
    }
}

function se_csrf_token(): string {
    se_start_session();
    if (empty($_SESSION['se_csrf_token'])) {
        $_SESSION['se_csrf_token'] = bin2hex(random_bytes(32));
    }
    return (string)$_SESSION['se_csrf_token'];
}

function se_csrf_field(): string {
    return '<input type="hidden" name="csrf_token" value="' . se_h(se_csrf_token()) . '">';
}

function se_verify_csrf(): void {
    $submitted = (string)($_POST['csrf_token'] ?? $_SERVER['HTTP_X_CSRF_TOKEN'] ?? '');
    $expected = (string)($_SESSION['se_csrf_token'] ?? '');
    if ($expected === '' || $submitted === '' || !hash_equals($expected, $submitted)) {
        http_response_code(403);
        exit('Security check failed (invalid or expired CSRF token). Reload the page and retry.');
    }
}

function se_client_ip_hash(): string {
    $ip = (string)($_SERVER['REMOTE_ADDR'] ?? 'unknown');
    $secret = (string)(se_config()['csrf_secret'] ?? 'se-default-salt');
    return hash('sha256', $ip . '|' . $secret);
}

function se_rate_limit_path(string $bucket): string {
    $dir = SE_STORAGE_DIR . '/ratelimit';
    se_ensure_dir($dir);
    return $dir . '/' . preg_replace('/[^a-zA-Z0-9_-]/', '_', $bucket) . '_' . se_client_ip_hash() . '.json';
}

function se_rate_limit_check(string $bucket, int $maxAttempts = 5, int $windowSec = 600): int {
    $file = se_rate_limit_path($bucket);
    if (!is_file($file)) return 0;
    $data = json_decode((string)@file_get_contents($file), true);
    if (!is_array($data)) return 0;

    $now = time();
    $attempts = array_values(array_filter($data['attempts'] ?? [], fn($ts) => is_int($ts) && ($now - $ts) < $windowSec));
    if (count($attempts) < $maxAttempts) return 0;
    $oldest = min($attempts);
    return max(1, $windowSec - ($now - $oldest));
}

function se_rate_limit_record(string $bucket, int $windowSec = 600): void {
    $file = se_rate_limit_path($bucket);
    $now = time();
    $attempts = [];
    if (is_file($file)) {
        $data = json_decode((string)@file_get_contents($file), true);
        if (is_array($data['attempts'] ?? null)) {
            $attempts = array_values(array_filter($data['attempts'], fn($ts) => is_int($ts) && ($now - $ts) < $windowSec));
        }
    }
    $attempts[] = $now;
    @file_put_contents($file, json_encode(['attempts' => $attempts]), LOCK_EX);
}

function se_rate_limit_clear(string $bucket): void {
    $file = se_rate_limit_path($bucket);
    if (is_file($file)) @unlink($file);
}

function se_h(?string $value): string {
    return htmlspecialchars((string)$value, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
}

function se_flash_set(string $type, string $msg): void {
    $_SESSION['se_flash'] = ['type' => $type, 'msg' => $msg];
}

function se_flash_pop(): ?array {
    if (empty($_SESSION['se_flash'])) return null;
    $f = $_SESSION['se_flash'];
    unset($_SESSION['se_flash']);
    return is_array($f) ? $f : null;
}

function se_is_valid_slug(string $s): bool {
    return (bool)preg_match('/^[a-z0-9-]+$/', $s);
}

function se_is_valid_code(string $s): bool {
    return (bool)preg_match('/^[A-Z]{3}$/', $s);
}

function se_read_json(string $path, array $default = []): array {
    if (!is_file($path)) return $default;
    $raw = @file_get_contents($path);
    if ($raw === false || $raw === '') return $default;
    $decoded = json_decode($raw, true);
    return is_array($decoded) ? $decoded : $default;
}

/**
 * Atomically writes pretty-printed UTF-8 JSON and enforces host JSON payload ceiling.
 * @throws RuntimeException on serialization error, budget overflow, or write failure.
 */
function se_write_json_atomic(string $path, array $data, ?int $maxBytes = null): int {
    $limit = $maxBytes ?? (int)(se_config()['max_json_bytes'] ?? 204800);
    $json = json_encode($data, JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE);
    if ($json === false) {
        throw new RuntimeException('JSON encode failed: ' . json_last_error_msg());
    }
    $json .= "\n";
    $bytes = strlen($json);
    if ($bytes > $limit) {
        throw new RuntimeException(
            sprintf('JSON size (%d B) exceeds max host limit (%d B). Split or trim chapter data.', $bytes, $limit)
        );
    }
    se_ensure_dir(dirname($path));
    $tmp = $path . '.tmp.' . bin2hex(random_bytes(4));
    if (@file_put_contents($tmp, $json, LOCK_EX) === false) {
        throw new RuntimeException('Unable to write temporary file: ' . basename($path));
    }
    if (!@rename($tmp, $path)) {
        @unlink($tmp);
        throw new RuntimeException('Unable to save JSON file: ' . basename($path));
    }
    return $bytes;
}

function se_asset_map(): array {
    static $map = null;
    if ($map !== null) return $map;
    $manifestPath = SE_DATA_DIR . '/assets-manifest.json';
    $data = se_read_json($manifestPath, []);
    $map = [
        'tokens.css' => (string)($data['tokens.css'] ?? '/assets/tokens.css'),
        'base.css' => (string)($data['base.css'] ?? '/assets/base.css'),
        'components.css' => (string)($data['components.css'] ?? '/assets/components.css'),
        'practice.css' => (string)($data['practice.css'] ?? '/assets/practice.css'),
        'print.css' => (string)($data['print.css'] ?? '/assets/print.css'),
        'app.js' => (string)($data['app.js'] ?? '/assets/app.js'),
        'practice-ui.js' => (string)($data['practice-ui.js'] ?? '/assets/practice-ui.js'),
        'profile-ui.js' => (string)($data['profile-ui.js'] ?? '/assets/profile-ui.js'),
    ];
    return $map;
}
