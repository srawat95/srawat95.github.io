# Backup & Disaster Recovery Guide (3-2-1 Strategy)

Follow the **3-2-1 Rule** (`3` copies, `2` different media/providers, `1` offsite copy) for code, educational data, and student Firestore progress.

---

## 1. What Needs Backups
1. **Source Code, Notes & Question/Solution JSON:** Already versioned in Git.
   - **Copy 1:** GitHub private repository (`origin/main`).
   - **Copy 2:** Local developer workstation clone.
   - **Copy 3:** Monthly encrypted archive or secondary Git mirror (e.g. GitLab/Bitbucket private mirror or external drive).
2. **Cloud Firestore Student Data (`users/{uid}`):**
   - Periodic scheduled export using Google Cloud / Firebase CLI (requires Blaze plan for automated `gcloud firestore export` to GCS bucket, or an admin export script on Spark plan):
     ```bash
     gcloud firestore export gs://shivam-explains-backups/$(date +%F)
     ```
   - Retain daily/weekly exports for 30 days in a private storage bucket in `asia-south1`.

---

## 2. Documented Restore Drill (Run Quarterly)
1. **Static Site / Content Restore Drill:**
   - Clone repo into a clean temporary directory, run `npm ci && npm run validate && npm run build`.
   - Verify `dist/` builds cleanly and run `npm run deploy:ftp -- --dry-run` against a test directory or preview on Cloudflare Pages staging.
2. **Firestore Restore Drill:**
   - Start local Firebase Emulator (`firebase emulators:start --only firestore`).
   - Import the latest backup snapshot or test JSON into the emulator and verify a test student's progress/bookmarks load cleanly on `/profile/`.
   - Record the date and outcome of each drill in your ops log.
