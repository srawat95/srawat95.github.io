# QA, Accessibility, SEO & Launch Checklists

## 1. Mobile QA Checklist
- [ ] Verify at `320px` (iPhone SE / small Android) and `360px` (budget Android) with zero horizontal page scroll (`scrollWidth <= innerWidth`).
- [ ] Wide equations (`.math-scroll`) and tables (`.table-scroll`) scroll inside their own containers.
- [ ] All buttons, links, palette cells, and keypad keys meet `>= 44x44px` touch target size.
- [ ] All text/numeric inputs use `>= 16px` font size (no iOS Safari auto-zoom).
- [ ] Bottom practice action bar respects `safe-area-inset-bottom` on gesture-navigation phones.
- [ ] Test on real Android Chrome, iOS Safari, Samsung Internet, and throttled 4G (`Slow 3G/4G`).
- [ ] Test inside Instagram / WhatsApp / Telegram in-app browsers: verify "Open in Chrome/Safari" OAuth banner appears cleanly and guest mode works without sign-in.
- [ ] Test Dark mode, High-Contrast mode, and Font-Size `A-`/`A+`.
- [ ] Test interrupted practice test (switch apps / refresh mid-test) and verify session resumes from IndexedDB.

## 2. Accessibility Checklist (WCAG 2.2 AA)
- [ ] Skip-to-content link (`#main-content`) works via `Tab` key.
- [ ] All headings follow clean `h1 -> h2 -> h3` hierarchy without skipped levels.
- [ ] Every image/SVG has descriptive `alt` text or `<title>`.
- [ ] KaTeX renders with `output: "htmlAndMathml"` for screen-reader MathML support.
- [ ] Question palette buttons announce question number and status via `aria-label` and `aria-current`.
- [ ] Color contrast passes AA in Light, Dark, and High-Contrast themes (`axe-core` 0 violations).
- [ ] Full keyboard navigation works in drawer, search dialog, palette, and practice runner (`Prev`, `Next`, `Mark`).

## 3. SEO & Discoverability Checklist
- [ ] Every published chapter has a crawlable HTML notes page + static "Sample Practice Questions with Solutions" block.
- [ ] Unique `<title>`, `<meta name="description">`, `<link rel="canonical">`, Open Graph tags, and `hreflang` alternates (`en`/`hi`).
- [ ] JSON-LD present (`BreadcrumbList`, `Article`, `LearningResource`).
- [ ] `/sitemap.xml` and `/robots.txt` return HTTP `200` and list only published canonical URLs.
- [ ] Every note includes E-E-A-T signals (`author`, `reviewer`, `lastReviewed`, `sources`, Errata link, and Disclaimer).

## 4. Pre-Launch Checklist
- [ ] Verify latest exam patterns/marking schemes in `/data/exams/*.json` against official NTA / IIT / GATE / CSIR bulletins.
- [ ] Verify InfinityFree inode count (`< 30,019`) and file sizes (`< 200 KB` JSON, `< 10 MB` max file) via `npm run build`.
- [ ] Deploy `firestore.rules` & `firestore.indexes.json` BEFORE enabling Google Sign-In in production.
- [ ] Configure Firebase Authorized Domains (`shivamexplains.com`, `www.shivamexplains.com`) and budget/quota alerts.
- [ ] Have qualified legal counsel review `/privacy/`, `/terms/`, `/disclaimer/`, and `/copyright/` (especially India DPDP Act 2023 minor/parental-consent rules).
- [ ] Confirm zero secrets or service-account JSON files exist in repo (`git log` / `.env` ignored).

## 5. Post-Deploy Smoke Test (Run After Every Production Upload)
1. Open `https://shivamexplains.com/` — verify HTTP `200`, HTTPS padlock, and `www.shivamexplains.com` `301` redirect to apex.
2. Open `/physics/kinematics/` and `/chemistry/chemical-bonding/` — confirm KaTeX + `mhchem` equations render without console errors.
3. Open `/physics/kinematics/practice/` — answer 1 question, check solution lazy-load (`Network` tab confirms `/data/solutions/...json` only fetches on click/submit), submit, and verify score summary.
4. Open `/sitemap.xml`, `/robots.txt`, `/manifest.webmanifest`, and a nonexistent URL (`/nonexistent-test-404/`) to verify custom `404.html`.
5. Disconnect internet (Airplane Mode / DevTools Offline) and revisit `/physics/kinematics/` to verify Service Worker offline caching and `/offline/` fallback on unvisited pages.
