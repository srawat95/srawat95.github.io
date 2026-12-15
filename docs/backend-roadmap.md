# Backend Roadmap & Upgrade Ladder

Shivam Explains is engineered so `/src/js/api/` and `/src/js/auth/adapter.js` abstract away storage and scoring. You can move up the ladder below without rewriting UI templates or the exam engine.

---

## 1. Upgrade Ladder
1. **Stage 1 (Launch):** 100% static `/dist` on InfinityFree + guest IndexedDB.
2. **Stage 2 (Better Static Host + Cloud Sync):** Cloudflare Pages + Firebase Auth & Firestore.
3. **Stage 3 (Serverless Functions):** Add Cloudflare Workers (`api.shivamexplains.com`) for server-side scoring, hidden mock solutions, leaderboards, AI doubt-solver proxy, and Razorpay webhooks—configured simply via `API_BASE_URL` and `featureFlags` in `src/js/config/runtime.js`.
4. **Stage 4 (Managed Database):** Migrate `/data/questions` & `/data/solutions` into Postgres/D1/Firestore using immutable IDs (`PHY-KIN-000001`) and `scripts/migrations/` with zero URL or ID remapping.
5. **Stage 5 (Full Dedicated Backend):** Only if real-time proctoring, live classes, or institutional dashboards require stateful WebSockets/jobs.

---

## 2. Planned Serverless Endpoints & Architecture

### A. Server-Side Scoring & Hidden Answers (Anti-Cheat for High-Stakes Mocks)
- Move `/data/solutions/*` out of `/dist` for paid/ranked mock exams into Worker KV / R2 / D1.
- Client fetches only `/data/questions/*`. On test submit, `POST /api/submit-test` verifies Firebase ID token (`Authorization: Bearer <jwt>`), evaluates responses using the exact same `evaluator.js` module, persists official score to Firestore/D1, and returns solutions only after submission.
- See `docs/workers-examples/score-worker.js`.

### B. Leaderboards & Percentiles
- Computed asynchronously or inside `POST /api/submit-test` using sorted sets (Upstash Redis / Cloudflare Durable Objects / Firestore aggregation), exposing `GET /api/leaderboard?exam=jee-main&testId=...`. Never expose user emails on public leaderboards (display initials/anonymized handle only).

### C. AI Doubt-Solver Proxy (With Cost Caps)
- **NEVER** put Gemini/OpenAI API keys in client JS.
- Proxy via `POST /api/doubt` (`docs/workers-examples/ai-doubt-proxy.js`):
  1. Verify Firebase Auth ID token.
  2. Enforce per-user daily/hourly rate limits (e.g., 10 doubts/day free tier).
  3. Enforce strict `max_tokens` and global monthly spend cap alerts.

### D. Payments (Razorpay — India)
1. Client calls `POST /api/payments/create-order` (authenticated) -> Worker calls Razorpay Orders API using secret `RAZORPAY_KEY_SECRET` (never in frontend) and returns `order_id`.
2. Student completes Razorpay Checkout.
3. Razorpay sends server-to-server webhook (`POST /api/payments/webhook`). Worker verifies `X-Razorpay-Signature` using **HMAC-SHA256** (`crypto.subtle`) against `RAZORPAY_WEBHOOK_SECRET` before granting Firebase Auth **Custom Claims** (e.g. `{ pro: true, expiresAt: ... }`). Never trust client-side payment callbacks alone!

### E. Scheduled Emails, Admin Tools & Secrets Management
- **Scheduled Emails:** Cloudflare Cron Triggers / Cloud Scheduler -> Resend/SES for weekly revision digests (opt-in only, 1-click unsubscribe).
- **Admin Tools:** Separate admin route protected by Firebase Auth Custom Claim (`{ admin: true }`) + `firestore.rules` check.
- **Secrets & Environments:** Separate `staging` and `production` secrets via `wrangler secret put` / GCP Secret Manager. Never share production keys with staging.
- **Abuse Prevention:** Cloudflare Turnstile on unauthenticated contact forms, per-IP + per-UID rate limits, and Firebase App Check enforcement on all `/api/*` routes.
