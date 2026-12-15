# Deployment, Rollback & Hosting Migration Guide

## 1. InfinityFree Account Limits & Strategy
- **Confirmed limits:** `30,019` inodes (total files + folders) and `10 MB` max single file size.
- **How we stay safe:**
  - `npm run build` enforces `MAX_TOTAL_INODES=25000`, `MAX_JSON_BYTES=204800` (200 KB), and `MAX_SINGLE_FILE_BYTES=10485760`.
  - Never upload `node_modules/`, `src/`, or rollback snapshots onto InfinityFree `/htdocs`.

---

## 2. Connecting Your Domain & Free SSL on InfinityFree
1. In InfinityFree Client Area, add `shivamexplains.com` as an **Addon / Custom Domain** (update your domain registrar's nameservers or A/CNAME records per InfinityFree's control panel).
2. Enable free SSL via InfinityFree's **Free SSL Certificates** panel (ZeroSSL / Let's Encrypt) OR place Cloudflare in front (see `docs/cloudflare-guide.md`).
3. Verify `.htaccess` is present inside `/htdocs/.htaccess` (forces HTTPS and redirects `www` -> `shivamexplains.com`).

---

## 3. Deploying `/dist` to InfinityFree

### Option A: Automated GitHub Actions (Recommended)
1. In GitHub Repository -> **Settings -> Secrets and variables -> Actions**, set:
   - **Secrets:** `FTP_HOST`, `FTP_USER`, `FTP_PASSWORD`, and optionally `CF_ZONE_ID`, `CF_API_TOKEN`.
   - **Variables:** `FTP_REMOTE_DIR` (`/htdocs`), `FIREBASE_*`, `FORM_*`, `ANALYTICS_*`.
2. Push to `main` (or trigger `.github/workflows/deploy-production.yml` manually).
3. CI validates data, runs unit tests, builds `/dist`, uploads **only changed files** via `scripts/deploy-ftp.js`, and purges Cloudflare cache.

### Option B: Manual FileZilla Upload
1. Build locally: `npm run build`
2. Connect FileZilla to your InfinityFree FTP host (`Port 21`, Plain FTP / Explicit TLS per InfinityFree settings).
3. Upload the **contents** of `dist/` (not the `dist` folder itself) into `/htdocs/`. Ensure hidden dotfiles (`.htaccess`) are shown and uploaded.

---

## 4. Rollback Procedure (Keep Last 3 Builds)
- **GitHub Actions:** Download any of the last `dist-build` artifacts from Actions -> CI run, or revert the commit on `main` (`git revert HEAD && git push`) so CI re-deploys the previous clean build.
- **Local FTP Snapshots:** `scripts/deploy-ftp.js` saves the last `3` builds in `.ftp-snapshots/` locally:
  ```bash
  ls .ftp-snapshots
  npm run deploy:ftp -- --rollback dist-2026-12-02T...
  ```

---

## 5. Zero-Code Migration Off InfinityFree
Because `/dist` is 100% static HTML/CSS/JS/JSON with same-origin `/data/` paths, you can migrate in minutes with **zero code changes**:

### Migrate to Cloudflare Pages (Recommended Upgrade)
1. Push repository to GitHub -> Cloudflare Dashboard -> **Workers & Pages -> Create -> Pages -> Connect to Git**.
2. Build command: `npm run build`
3. Build output directory: `dist`
4. Add environment variables (`ELEVENTY_ENV=production`, `SITE_URL=https://shivamexplains.com`, `FIREBASE_*`, etc.).
5. Point domain DNS to Cloudflare Pages (`shivamexplains.com`) — unlimited bandwidth, global edge CDN, automatic SSL, and zero inode limits.

### Migrate to Netlify or GitHub Pages
- **Netlify:** Build command `npm run build`, publish directory `dist`. Add `_redirects` / `_headers` if leaving Apache `.htaccess`.
- **GitHub Pages:** Upload `/dist` via `actions/upload-pages-artifact` + `actions/deploy-pages` in GitHub Actions and set custom domain `CNAME`.
