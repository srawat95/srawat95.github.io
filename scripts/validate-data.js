/**
 * Comprehensive build-time data & content validator for Shivam Explains.
 * Fails the build on:
 *  - JSON Schema (draft 2020-12) violations for taxonomy, exams, questions, solutions
 *  - Duplicate IDs, invalid ID format, or subject/chapter code mismatch
 *  - Missing solutions, orphan solutions, or answer referencing missing option ID
 *  - Broken image paths or missing image alt text
 *  - KaTeX / mhchem compilation errors in questions, solutions, or notes
 *  - Missing taxonomy/exam/marking references
 *  - Missing copyrightReview === 'cleared' on published PYQ/adapted questions
 *  - JSON file size > MAX_JSON_BYTES (configurable InfinityFree ceiling)
 * Emits non-fatal warnings for Hindi/English parity gaps.
 */
import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import Ajv2020 from 'ajv/dist/2020.js';
import addFormats from 'ajv-formats';
import katex from 'katex';
import 'katex/contrib/mhchem';
import matter from 'gray-matter';

const OPTION_TYPES = new Set([
  'mcq_single',
  'mcq_multi',
  'msq',
  'assertion_reason',
  'match',
  'true_false',
]);

/**
 * Recursively collects files matching an extension under a directory.
 * @param {string} dir
 * @param {string} ext
 * @returns {string[]}
 */
export function walkByExt(dir, ext) {
  if (!fs.existsSync(dir)) return [];
  const files = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...walkByExt(full, ext));
    } else if (entry.isFile() && entry.name.endsWith(ext)) {
      files.push(full);
    }
  }
  return files.sort();
}

/**
 * Extracts inline ($...$) and block ($$...$$) LaTeX segments and compiles each with KaTeX.
 * @param {string} text
 * @param {string} contextLabel
 * @param {string[]} errors
 */
export function checkKatexInText(text, contextLabel, errors) {
  if (!text || typeof text !== 'string') return;
  // Strip fenced code blocks before scanning math delimiters
  const cleaned = text.replace(/```[\s\S]*?```/g, '');
  const mathRegex = /\$\$([\s\S]+?)\$\$|(?<!\\)\$([^$\n]+?)(?<!\\)\$/g;
  let match;
  while ((match = mathRegex.exec(cleaned)) !== null) {
    const isBlock = match[1] !== undefined;
    const expr = (isBlock ? match[1] : match[2]).trim();
    if (!expr) continue;
    try {
      katex.renderToString(expr, {
        displayMode: isBlock,
        throwOnError: true,
        strict: 'warn',
        trust: false,
      });
    } catch (err) {
      errors.push(`${contextLabel}: KaTeX compile error in "${expr.slice(0, 60)}": ${err.message}`);
    }
  }
}

function readJson(filePath, errors) {
  try {
    return JSON.parse(fs.readFileSync(filePath, 'utf8'));
  } catch (err) {
    errors.push(`${filePath}: Invalid JSON (${err.message})`);
    return null;
  }
}

/**
 * Runs all validation checks against a project root directory.
 * @param {{ rootDir?: string, maxJsonBytes?: number }} [options]
 * @returns {{ ok: boolean, errors: string[], warnings: string[], stats: Record<string, number> }}
 */
export function validateAll(options = {}) {
  const rootDir = path.resolve(options.rootDir || '.');
  const maxJsonBytes = Number(options.maxJsonBytes || process.env.MAX_JSON_BYTES || 204800);

  const errors = [];
  const warnings = [];

  const dataDir = path.join(rootDir, 'data');
  const schemasDir = path.join(dataDir, 'schemas');
  const imgRoot = path.join(rootDir, 'src');

  // 1. Load & compile JSON Schemas
  const ajv = new Ajv2020({ allErrors: true, strict: false });
  addFormats(ajv);

  const schemaFiles = {
    taxonomy: path.join(schemasDir, 'taxonomy.schema.json'),
    exam: path.join(schemasDir, 'exam.schema.json'),
    question: path.join(schemasDir, 'question.schema.json'),
    solution: path.join(schemasDir, 'solution.schema.json'),
  };

  /** @type {Record<string, import('ajv').ValidateFunction>} */
  const validators = {};
  for (const [key, schemaPath] of Object.entries(schemaFiles)) {
    const schema = readJson(schemaPath, errors);
    if (schema) {
      validators[key] = ajv.compile(schema);
    }
  }

  // 2. Validate taxonomy.json
  const taxonomyPath = path.join(dataDir, 'taxonomy.json');
  const taxonomy = readJson(taxonomyPath, errors);
  const validExams = new Set();
  const subjectMap = new Map();

  if (taxonomy && validators.taxonomy) {
    if (!validators.taxonomy(taxonomy)) {
      errors.push(`data/taxonomy.json: ${ajv.errorsText(validators.taxonomy.errors)}`);
    }
    for (const exam of taxonomy.exams || []) validExams.add(exam.id);
    for (const subj of taxonomy.subjects || []) {
      const chapMap = new Map();
      for (const ch of subj.chapters || []) {
        const topicSet = new Set((ch.topics || []).map((t) => t.id));
        chapMap.set(ch.id, { code: ch.code, topics: topicSet, exams: new Set(ch.exams || []) });
      }
      subjectMap.set(subj.id, { code: subj.code, chapters: chapMap });
    }
  }

  // 3. Validate exam configs
  const examFiles = walkByExt(path.join(dataDir, 'exams'), '.json');
  const validMarkingRefs = new Set();

  for (const examFile of examFiles) {
    const rel = path.relative(rootDir, examFile);
    const size = fs.statSync(examFile).size;
    if (size > maxJsonBytes) {
      errors.push(`${rel}: size ${size} bytes exceeds MAX_JSON_BYTES (${maxJsonBytes})`);
    }
    const examData = readJson(examFile, errors);
    if (!examData) continue;

    if (validators.exam && !validators.exam(examData)) {
      errors.push(`${rel}: ${ajv.errorsText(validators.exam.errors)}`);
    }
    if (!validExams.has(examData.id)) {
      errors.push(`${rel}: exam id "${examData.id}" is missing from data/taxonomy.json`);
    }
    const localSchemes = new Set(Object.keys(examData.markingSchemes || {}));
    for (const ref of localSchemes) validMarkingRefs.add(ref);

    for (const sec of examData.sections || []) {
      if (!localSchemes.has(sec.markingSchemeRef)) {
        errors.push(`${rel}: section "${sec.id}" references missing markingSchemeRef "${sec.markingSchemeRef}"`);
      }
      if (sec.maxAttempt > sec.questionCount) {
        errors.push(`${rel}: section "${sec.id}" maxAttempt (${sec.maxAttempt}) > questionCount (${sec.questionCount})`);
      }
    }
  }

  // 4. Validate questions & matching solutions
  const questionFiles = walkByExt(path.join(dataDir, 'questions'), '.json');
  const solutionFiles = walkByExt(path.join(dataDir, 'solutions'), '.json');

  const allQuestionIds = new Set();
  const questionById = new Map();
  const solutionById = new Map();

  for (const solFile of solutionFiles) {
    const rel = path.relative(rootDir, solFile);
    const size = fs.statSync(solFile).size;
    if (size > maxJsonBytes) {
      errors.push(`${rel}: size ${size} bytes exceeds MAX_JSON_BYTES (${maxJsonBytes})`);
    }
    const solBundle = readJson(solFile, errors);
    if (!solBundle) continue;

    if (validators.solution && !validators.solution(solBundle)) {
      errors.push(`${rel}: ${ajv.errorsText(validators.solution.errors)}`);
    }

    for (const [keyId, solObj] of Object.entries(solBundle.solutions || {})) {
      if (keyId !== solObj.id) {
        errors.push(`${rel}: key "${keyId}" does not match solution.id "${solObj.id}"`);
      }
      if (solutionById.has(solObj.id)) {
        errors.push(`${rel}: duplicate solution for id "${solObj.id}"`);
      }
      solutionById.set(solObj.id, { solObj, rel });

      if (solObj.answer && Array.isArray(solObj.answer.range)) {
        const [minVal, maxVal] = solObj.answer.range;
        if (minVal > maxVal) {
          errors.push(`${rel} [${solObj.id}]: answer.range[0] (${minVal}) > answer.range[1] (${maxVal})`);
        }
      }

      // KaTeX checks on solutions
      checkKatexInText(solObj.solution?.en, `${rel} [${solObj.id}].solution.en`, errors);
      if (solObj.solution?.hi) {
        checkKatexInText(solObj.solution.hi, `${rel} [${solObj.id}].solution.hi`, errors);
      }
      (solObj.hints || []).forEach((h, i) =>
        checkKatexInText(h, `${rel} [${solObj.id}].hints[${i}]`, errors)
      );
      checkKatexInText(solObj.commonMistake, `${rel} [${solObj.id}].commonMistake`, errors);
    }
  }

  for (const qFile of questionFiles) {
    const rel = path.relative(rootDir, qFile);
    const size = fs.statSync(qFile).size;
    if (size > maxJsonBytes) {
      errors.push(`${rel}: size ${size} bytes exceeds MAX_JSON_BYTES (${maxJsonBytes})`);
    }
    const qBundle = readJson(qFile, errors);
    if (!qBundle) continue;

    if (validators.question && !validators.question(qBundle)) {
      errors.push(`${rel}: ${ajv.errorsText(validators.question.errors)}`);
    }

    for (const q of qBundle.questions || []) {
      if (allQuestionIds.has(q.id)) {
        errors.push(`${rel}: duplicate question id "${q.id}"`);
      }
      allQuestionIds.add(q.id);
      questionById.set(q.id, { q, rel });

      // Taxonomy check
      const subjEntry = subjectMap.get(q.subject);
      if (!subjEntry) {
        errors.push(`${rel} [${q.id}]: unknown subject "${q.subject}"`);
      } else {
        const chapEntry = subjEntry.chapters.get(q.chapter);
        if (!chapEntry) {
          errors.push(`${rel} [${q.id}]: unknown chapter "${q.chapter}" under "${q.subject}"`);
        } else {
          const expectedPrefix = `${subjEntry.code}-${chapEntry.code}-`;
          if (!q.id.startsWith(expectedPrefix)) {
            errors.push(`${rel} [${q.id}]: ID prefix must start with "${expectedPrefix}"`);
          }
          for (const t of q.topics || []) {
            if (!chapEntry.topics.has(t)) {
              errors.push(`${rel} [${q.id}]: topic "${t}" missing in taxonomy for "${q.chapter}"`);
            }
          }
        }
      }

      for (const ex of q.exams || []) {
        if (!validExams.has(ex)) {
          errors.push(`${rel} [${q.id}]: unknown exam tag "${ex}"`);
        }
      }

      if (q.marking?.ref && !validMarkingRefs.has(q.marking.ref)) {
        errors.push(`${rel} [${q.id}]: unknown marking.ref "${q.marking.ref}"`);
      }

      // Copyright review guard for published PYQs / adapted questions
      if (
        q.status === 'published' &&
        (q.source?.kind === 'pyq' || q.source?.kind === 'adapted') &&
        q.source?.copyrightReview !== 'cleared'
      ) {
        errors.push(`${rel} [${q.id}]: published ${q.source.kind} question requires copyrightReview="cleared"`);
      }

      // Image path & alt text verification
      for (const img of q.images || []) {
        if (!img.alt || img.alt.trim().length < 5) {
          errors.push(`${rel} [${q.id}]: image "${img.src}" requires descriptive alt text`);
        }
        const imgDiskPath = path.join(imgRoot, img.src.replace(/^\/+/, ''));
        if (!fs.existsSync(imgDiskPath)) {
          errors.push(`${rel} [${q.id}]: broken image path "${img.src}" (expected at ${imgDiskPath})`);
        }
      }

      // KaTeX checks on EN & HI content
      for (const langKey of ['en', 'hi']) {
        const content = q.language?.[langKey];
        if (!content) continue;
        checkKatexInText(content.statement, `${rel} [${q.id}].${langKey}.statement`, errors);
        checkKatexInText(content.paragraphText, `${rel} [${q.id}].${langKey}.paragraphText`, errors);
        checkKatexInText(content.assertion, `${rel} [${q.id}].${langKey}.assertion`, errors);
        checkKatexInText(content.reason, `${rel} [${q.id}].${langKey}.reason`, errors);
        for (const opt of content.options || []) {
          checkKatexInText(opt.text, `${rel} [${q.id}].${langKey}.option[${opt.id}]`, errors);
        }
        for (const item of content.matchColumns?.left || []) {
          checkKatexInText(item.text, `${rel} [${q.id}].${langKey}.match.left[${item.id}]`, errors);
        }
        for (const item of content.matchColumns?.right || []) {
          checkKatexInText(item.text, `${rel} [${q.id}].${langKey}.match.right[${item.id}]`, errors);
        }
      }

      // Solution & answer cross-check
      const solEntry = solutionById.get(q.id);
      if (!solEntry) {
        errors.push(`${rel} [${q.id}]: missing matching solution in /data/solutions/`);
      } else {
        const { solObj } = solEntry;
        const enOptions = q.language?.en?.options || [];
        if (OPTION_TYPES.has(q.type) && enOptions.length === 0) {
          errors.push(`${rel} [${q.id}]: question type "${q.type}" requires options array`);
        }
        if (enOptions.length > 0 && Array.isArray(solObj.answer?.correct)) {
          const validIds = new Set(enOptions.map((o) => o.id));
          for (const ansId of solObj.answer.correct) {
            if (!validIds.has(ansId)) {
              errors.push(
                `${rel} [${q.id}]: solution answer "${ansId}" does not match any option ID (${[...validIds].join(', ')})`
              );
            }
          }
        }

        // Bilingual parity warnings (non-fatal)
        if (q.status === 'published') {
          if (!q.language?.hi) {
            warnings.push(`${q.id}: missing Hindi (hi) question translation`);
          } else if (!solObj.solution?.hi) {
            warnings.push(`${q.id}: question has Hindi (hi), but solution.hi is missing`);
          }
        }
      }
    }
  }

  // Check for orphan solutions
  for (const [solId, { rel }] of solutionById.entries()) {
    if (!questionById.has(solId)) {
      errors.push(`${rel} [${solId}]: orphan solution with no matching question`);
    }
  }

  // 5. Validate Markdown notes front-matter & KaTeX
  const noteFiles = walkByExt(path.join(rootDir, 'src', 'content', 'notes'), '.md');
  const requiredNoteFields = [
    'title',
    'slug',
    'exam',
    'subject',
    'chapter',
    'topic',
    'level',
    'language',
    'lastReviewed',
    'version',
    'author',
    'reviewer',
    'status',
  ];
  for (const noteFile of noteFiles) {
    const rel = path.relative(rootDir, noteFile);
    const parsed = matter(fs.readFileSync(noteFile, 'utf8'));
    for (const field of requiredNoteFields) {
      if (parsed.data[field] === undefined || parsed.data[field] === '') {
        errors.push(`${rel}: missing required front-matter field "${field}"`);
      }
    }
    const noteSubj = subjectMap.get(parsed.data.subject);
    if (parsed.data.subject && !noteSubj) {
      errors.push(`${rel}: unknown note subject "${parsed.data.subject}"`);
    } else if (noteSubj && parsed.data.chapter && !noteSubj.chapters.has(parsed.data.chapter)) {
      errors.push(`${rel}: unknown note chapter "${parsed.data.chapter}" under "${parsed.data.subject}"`);
    }
    for (const ex of Array.isArray(parsed.data.exam) ? parsed.data.exam : []) {
      if (!validExams.has(ex)) {
        errors.push(`${rel}: unknown note exam tag "${ex}"`);
      }
    }
    checkKatexInText(parsed.content, rel, errors);
  }

  return {
    ok: errors.length === 0,
    errors,
    warnings,
    stats: {
      exams: examFiles.length,
      questions: allQuestionIds.size,
      solutions: solutionById.size,
      notes: noteFiles.length,
    },
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  const result = validateAll();
  if (result.warnings.length > 0) {
    console.warn(`\nWarnings (${result.warnings.length}):`);
    for (const w of result.warnings) console.warn(`  [WARN] ${w}`);
  }
  if (!result.ok) {
    console.error(`\nValidation FAILED with ${result.errors.length} error(s):`);
    for (const e of result.errors) console.error(`  [ERR] ${e}`);
    process.exit(1);
  }
  console.log(
    `\nValidation PASSED (${result.stats.exams} exams, ${result.stats.questions} questions, ${result.stats.solutions} solutions, ${result.stats.notes} notes).`
  );
}
