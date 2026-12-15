# PHP Admin Studio & Server-Side Backend Guide

Shivam Explains now supports a lightweight **PHP 8+ Server-Side Admin Backend** under `src/php/` (deployed into `/dist/admin/` and `/dist/*.php`) alongside the static Eleventy site and JSON schemas.

---

## 1. Initial Setup (InfinityFree or Any Apache + PHP Host)

1. Build `/dist` (`npm run build`) and upload `/dist` contents to InfinityFree `/htdocs/` via FTP (or push to `main`).
2. **Immediately after uploading**, open `https://shivamexplains.com/admin/setup.php` in your browser and create your admin username + strong password (`>= 10` characters).
   - `setup.php` saves `admin/config.php` (`password_hash(..., PASSWORD_BCRYPT)` + random CSRF secret) and locks itself permanently.
   - Alternatively, copy `src/php/admin/config.sample.php` to `admin/config.php` manually on the server with a bcrypt hash from `php -r "echo password_hash('YourPassword', PASSWORD_BCRYPT);"`.
3. Sign in at `https://shivamexplains.com/admin/login.php`.

---

## 2. What You Can Manage From `/admin/`

- **Exams & Syllabus (`/admin/taxonomy.php`)**: Create/edit exams (`/data/exams/*.json`), subjects, chapters, topics, subtopics, and exam weightage inside `/data/taxonomy.json`. Automatically seeds starter `/data/questions` + `/data/solutions` files and updates `/roadmaps/` immediately.
- **Chapter Notes (`/admin/notes.php`)**: Author/edit English & Hindi Markdown notes with `$LaTeX$` live KaTeX preview, callout buttons (`note`, `formula`, `example`, `warning`, `trick`), `.md` download export, and draft/published status inside `/data/notes/`.
- **Question Bank (`/admin/questions.php`)**: Add, edit, or deprecate all 11 question types (`mcq_single`, `mcq_multi`, `nat`, `integer`, `numerical`, `msq`, `assertion_reason`, `match`, `paragraph`, `true_false`, `fill_blank`) with auto sequential IDs (`{SUBJ}-{CHAP}-000001`), JSON schema + `200 KB` budget validation, and automatic `/data/manifest.json` rebuilding.
- **Bulk CSV Import (`/admin/import-csv.php`)**: Download sample CSV (`templates/questions-template.csv` schema), run dry-run validation preview, and import batches into chapter JSON bundles.
- **Diagrams & Images (`/admin/media.php`)**: Upload script-sanitized `.svg` or validated `.png` / `.jpg` / `.webp` diagrams under `/img/q/` or `/img/notes/`.
- **1-Click Backups (`/admin/backup.php`)**: Download full ZIP backup (`ZipArchive`) or JSON bundle of all live `/data/` and `/img/` files.

---

## 3. Safe Future FTP Deploys

- [`scripts/deploy-ftp.js`](../../scripts/deploy-ftp.js) protects `admin/config.php`, `admin/storage/`, and already-seeded `/data/` files from being overwritten or deleted during normal code deployments.
- Pass `--include-live-data` only if you intentionally want local `/data/` files to overwrite server `/data/`. Always download a backup from `/admin/backup.php` first.
