# Legal Templates & Compliance Notes (`NEEDS LEGAL REVIEW`)

The live legal pages in `src/content/pages/legal/` (`privacy.njk`, `terms.njk`, `disclaimer.njk`, `copyright.njk`) are operational starting templates and **must be reviewed by qualified Indian legal counsel** before commercial scale or enabling cloud accounts.

## Key Legal Verification Checkpoints
1. **India Digital Personal Data Protection (DPDP) Act, 2023 & Rules:**
   - Verify current notified rules at `https://www.meity.gov.in/` regarding **verifiable parental consent** for users under 18 (many JEE/NEET students are 15–18 years old).
   - Keep **Guest Mode** as the default (zero server PII) so minors can study freely without data collection.
   - Verify Grievance Officer disclosure requirements and response timelines.
2. **Advertising / Analytics Policy (If Ads Are Added Later):**
   - Currently, zero ad scripts or tracking cookies are loaded, so no intrusive cookie banner is shown.
   - If Google AdSense or any third-party ad network is added later, you must: (a) add a consent banner (CMP) before loading ad scripts, (b) update `.htaccess` CSP headers, (c) disclose personalized/non-personalized ad cookies in `/privacy/`, and (d) review ad-network policies regarding minors.
