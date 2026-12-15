<?php
/**
 * Sample Admin Configuration for Shivam Explains PHP Backend.
 * Copy to admin/config.php (or generate automatically via /admin/setup.php on first deploy).
 * NEVER commit admin/config.php to Git!
 */
return [
    'admin_username' => 'admin',
    // Generate hash locally with: php -r "echo password_hash('YourStrongPass123!', PASSWORD_BCRYPT);"
    'admin_password_hash' => '',
    // Generate random hex with: php -r "echo bin2hex(random_bytes(32));"
    'csrf_secret' => '',
    'session_lifetime' => 7200, // 2 hours idle timeout
    'max_json_bytes' => 204800, // 200 KB limit aligned with build budgets
    'max_image_bytes' => 2097152, // 2 MB upload cap
];
