# Shivam Explains (`https://shivamexplains.com`)

Mobile-first, 100% static educational notes and interactive practice platform for **JEE Main/Advanced**, **NEET**, **GATE**, and **CSIR-NET** (with zero-code-change extensibility for future exams).

## Prerequisites
- **Node.js** `>= 20.11.0` and **npm** `>= 10.0.0`
- **Java 21+** (only required locally if running `npm run test:rules` with the Firebase Firestore Emulator)

## Quick Start
```bash
cp .env.example .env
npm install
npm run dev
```

## Build & Verification Commands
- `npm run validate` — Validates taxonomy, exam configs, question/solution schemas, KaTeX syntax, and image/copyright checks.
- `npm run build` — Runs validation, builds manifest/redirects, bundles & hashes JS/CSS, renders Eleventy HTML, builds Pagefind search index, and enforces size/file-count budgets.
- `npm test` — Runs Vitest unit tests.
- `npm run test:e2e` — Runs Playwright tests across 320px/360px mobile and desktop viewports plus `axe-core` accessibility checks.
- `npm run test:lhci` — Runs Lighthouse CI mobile performance/accessibility/SEO/best-practices checks (`>= 95`).

## Hosting Limits & Budget Thresholds
InfinityFree free hosting accounts enforce a hard limit of **30,019 inodes** (total files + folders) and **10 MB** max per file. `.env.example` and `scripts/check-budgets.js` enforce conservative headroom (`MAX_TOTAL_INODES=25000`, `MAX_SINGLE_FILE_BYTES=10485760`, `MAX_JSON_BYTES=204800`). Note that keeping FTP rollback snapshots on the same InfinityFree account consumes additional inodes—store rollback archives in GitHub Actions artifacts/releases or outside `/htdocs`.
