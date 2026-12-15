# Authoring Guide (For Content Creators & Subject Experts)

This guide explains how to write notes, add questions via spreadsheet, preview changes locally, and publish safely without touching engine code.

---

## 1. Editorial Rule (Non-Negotiable)
- **All explanations, solutions, and diagrams must be 100% original.** Never copy text or figures from coaching modules, textbooks, or competitor sites.
- If an AI tool assists with drafting, a human subject expert must verify every formula, sign, unit, and calculation and set `reviewedBy` + `lastReviewed` before changing `status` to `published`.

---

## 2. Writing a New Chapter Note
1. Copy `templates/note-template.md` into `src/content/notes/en/{subject}/{chapter}.md` (or `hi/{subject}/{chapter}.md` for Hindi).
2. Ensure `{subject}` and `{chapter}` match `/data/taxonomy.json` (if adding a new chapter, add it to `data/taxonomy.json` first).
3. Keep `status: "draft"` while writing (visible in `npm run dev`, automatically hidden in production builds).
4. Use built-in educational blocks:
   - `{% note "Title" %} ... {% endnote %}`
   - `{% formula "Title" %} $$...$$ {% endformula %}`
   - `{% warning "Common Mistake" %} ... {% endwarning %}`
   - `{% trick "Exam Shortcut" %} ... {% endtrick %}`
   - `{% example "Example 1" %} ... {% solution "Show Solution" %} ... {% endsolution %} {% endexample %}`
5. Write math using `$...$` (inline) and `$$...$$` (block), and chemistry using `\ce{H2O}`, `\ce{NH3}`.
6. When reviewed and ready, update `status: "published"`, `lastReviewed`, and `changelog`.

---

## 3. Adding Questions via CSV or Excel
1. Copy `templates/questions-template.csv` (or open in Excel/LibreOffice/Google Sheets).
2. Leave the `id` column blank if you want automatic sequential ID generation (`--auto-id`), or generate IDs upfront:
   ```bash
   npm run gen:id -- --subject physics --chapter kinematics --count 5
   ```
3. Separate multiple values (`exams`, `topics`, `conceptsTested`, `hints`, multiple `correctAnswer` options) with a pipe `|`, e.g. `jee-main|neet` or `A|C`.
4. Convert your spreadsheet into chapter JSON bundles:
   ```bash
   npm run csv2json -- --input my-questions.xlsx --auto-id
   ```
5. To edit existing questions in a spreadsheet later:
   ```bash
   npm run json2csv -- --subject physics --chapter kinematics --out review.xlsx --format xlsx
   ```

---

## 4. Preview, Validate & Publish
1. Run validation (checks schemas, KaTeX math, missing solutions, images, file sizes, and copyright flags):
   ```bash
   npm run validate
   ```
2. Preview locally (includes drafts):
   ```bash
   npm run dev
   ```
   Open `http://localhost:8080`.
3. Commit and push to `main` (GitHub Actions validates, builds `/dist`, checks budgets, and deploys).

---

## 5. Fixing an Errata Report
- **Note typo:** Edit the `.md` file, increment `version` (e.g. `1.0.0 -> 1.0.1`), add a line to `changelog`, update `lastReviewed`.
- **Question/Answer fix:** Edit `/data/questions/{subject}/{chapter}.json` or `/data/solutions/{subject}/{chapter}.json`, update `updatedAt`, and run `npm run validate && npm run build:manifest`.
- **Never delete or reuse a question ID**—if a question must be retired, set `"status": "deprecated"` and fill `"deprecationReason"`.
