# Firebase Auth & Cloud Firestore Setup Guide

> **UNVERIFIED QUOTAS:** Free Spark plan daily read/write/delete/auth limits change periodically. Always verify current quotas at `https://firebase.google.com/pricing` and `https://firebase.google.com/docs/firestore/quotas` before launch.

## 1. Why Firebase Web Config Is Public (And Why It's Safe)
Your `FIREBASE_API_KEY`, `projectId`, and `appId` in `.env` are embedded in the HTML `<meta name="se-config">` tag. This is **by design** in Firebase: web config values only identify your project. Actual security is enforced by:
1. **`firestore.rules`** (strict `request.auth.uid == userId`, schema validation, size caps)
2. **Authorized Domains** in Firebase Authentication (blocks OAuth from unauthorized sites)
3. **Firebase App Check** (optional reCAPTCHA v3/Enterprise token verification)

**NEVER** place Firebase Admin SDK service-account JSON files in this repository or frontend code.

---

## 2. Step-by-Step Firebase Project Setup

1. **Create Project:** Go to `https://console.firebase.google.com/` -> **Add project** (e.g., `shivam-explains`). Disable Google Analytics if using Cloudflare Web Analytics.
2. **Register Web App:** Click the `</>` (Web) icon -> copy `apiKey`, `authDomain`, `projectId`, `storageBucket`, `messagingSenderId`, `appId` into `.env` (for local) and GitHub Actions Repository Variables (`vars.*`).
3. **Enable Google Sign-In:**
   - Go to **Authentication -> Sign-in method -> Add new provider -> Google -> Enable**.
   - Set support email and save.
4. **Configure OAuth Consent Screen (Google Cloud Console):**
   - Go to `https://console.cloud.google.com/apis/credentials/consent` for your Firebase project.
   - Request **only** basic scopes (`email`, `profile`, `openid`).
   - Add Privacy Policy (`https://shivamexplains.com/privacy/`) and Terms (`https://shivamexplains.com/terms/`) links.
5. **Set Authorized Domains (Critical):**
   - In Firebase Console -> **Authentication -> Settings -> Authorized domains**, ensure these are listed:
     - `shivamexplains.com`
     - `www.shivamexplains.com`
     - `localhost` (for local dev)
     - Your Cloudflare Pages staging domain (e.g., `shivam-explains-staging.pages.dev`), if used.
   - **Redirect caveat:** Modern browsers with third-party cookie blocking (Safari ITP, Chrome Privacy Sandbox) may block `signInWithRedirect` if `authDomain` differs from your site origin. Using popup-first with redirect fallback works best; if you need seamless `signInWithRedirect` on Safari, either reverse-proxy `/__/auth/*` via Cloudflare Workers or host on Cloudflare/Firebase Hosting.
6. **Deploy Firestore Database & Rules BEFORE Launch:**
   - Create Firestore database in **Production mode** (select `asia-south1` Mumbai or `asia-south2` Delhi for lowest latency to Indian students).
   - Deploy rules and indexes via CLI before opening sign-in to users:
     ```bash
     npm install -g firebase-tools
     firebase login
     firebase use <your-project-id>
     firebase deploy --only firestore:rules,firestore:indexes
     ```
7. **Enable App Check (Recommended):**
   - Register a reCAPTCHA v3 site key in Google Cloud / reCAPTCHA Admin, add it under **Firebase Console -> App Check -> Apps -> Register**, and set `FIREBASE_APPCHECK_SITE_KEY` in `.env`.
8. **Set Budget & Quota Alerts:**
   - Go to **Google Cloud Console -> Billing -> Budgets & alerts** (even on Spark plan, or if you upgrade to Blaze with a low cap) and **Firebase Console -> Usage and billing** to monitor daily reads/writes.
