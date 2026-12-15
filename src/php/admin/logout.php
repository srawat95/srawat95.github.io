<?php
/**
 * Admin Logout (POST + CSRF only).
 */
declare(strict_types=1);
require_once __DIR__ . '/inc/bootstrap.php';

se_boot_admin(false);
if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    se_verify_csrf();
    $_SESSION = [];
    if (ini_get('session.use_cookies')) {
        $p = session_get_cookie_params();
        setcookie(session_name(), '', time() - 42000, $p['path'], $p['domain'], (bool)$p['secure'], (bool)$p['httponly']);
    }
    session_destroy();
}
header('Location: /admin/login.php');
exit;
