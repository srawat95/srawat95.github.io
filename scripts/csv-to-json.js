/**
 * Converts CSV or Excel (.xlsx) authoring spreadsheets into split
 * /data/questions/{subject}/{chapter}.json and /data/solutions/{subject}/{chapter}.json bundles.
 *
 * Usage:
 *   npm run csv2json -- --input templates/questions-template.csv [--auto-id] [--dry-run]
 */
import fs from 'node:fs';
import path from 'node:path';
import { parse as parseCsv } from 'csv-parse/sync';
import ExcelJS from 'exceljs';
import { generateNextIds } from './generate-id.js';

function splitPipe(val) {
  if (!val) return [];
  return String(val)
    .split('|')
    .map((s) => s.trim())
    .filter(Boolean);
}

/**
 * Reads rows from either a .csv or .xlsx file into normalized key-value objects.
 * @param {string} filePath
 * @returns {Promise<Record<string, string>[]>}
 */
async function readSpreadsheet(filePath) {
  const ext = path.extname(filePath).toLowerCase();
  if (ext === '.csv') {
    const raw = fs.readFileSync(filePath, 'utf8');
    return parseCsv(raw, {
      columns: true,
      skip_empty_lines: true,
      trim: true,
    });
  }

  if (ext === '.xlsx') {
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.readFile(filePath);
    const ws = wb.worksheets[0];
    if (!ws) throw new Error('Excel workbook contains no worksheets.');

    const headers = [];
    const rows = [];
    ws.eachRow((row, rowNumber) => {
      const vals = row.values; // 1-indexed array
      if (rowNumber === 1) {
        for (let i = 1; i < vals.length; i += 1) {
          headers[i] = String(vals[i] ?? '').trim();
        }
        return;
      }
      const obj = {};
      let hasContent = false;
      for (let i = 1; i < headers.length; i += 1) {
        const key = headers[i];
        if (!key) continue;
        const cellVal = vals[i];
        const str =
          cellVal && typeof cellVal === 'object' && 'text' in cellVal
            ? String(cellVal.text)
            : String(cellVal ?? '').trim();
        if (str) hasContent = true;
        obj[key] = str;
      }
      if (hasContent) rows.push(obj);
    });
    return rows;
  }

  throw new Error(`Unsupported file extension "${ext}". Use .csv or .xlsx.`);
}

function buildOptions(row, suffix = '') {
  const opts = [];
  for (const letter of ['A', 'B', 'C', 'D']) {
    const val = row[`option${letter}${suffix}`];
    if (val) opts.push({ id: letter, text: val });
  }
  if (row.type === 'true_false' && opts.length === 0) {
    opts.push({ id: 'TRUE', text: 'True' }, { id: 'FALSE', text: 'False' });
  }
  return opts;
}

function parseAnswer(row) {
  if (row.answerRange) {
    const [minStr, maxStr] = row.answerRange.split(':').map((s) => s.trim());
    return { range: [Number(minStr), Number(maxStr)] };
  }
  if (row.answerValue !== undefined && row.answerValue !== '') {
    return {
      value: Number(row.answerValue),
      tolerance: Number(row.answerTolerance || 0),
      ...(row.answerUnit ? { unit: row.answerUnit } : {}),
    };
  }
  const correctList = splitPipe(row.correctAnswer);
  if (correctList.length === 0) {
    throw new Error(`Row for "${row.statementEn?.slice(0, 40)}" is missing correctAnswer/answerValue/answerRange`);
  }
  return { correct: correctList };
}

/**
 * Converts rows into chapter question + solution bundles and merges into /data/.
 * @param {string} inputPath
 * @param {{ autoId?: boolean, dryRun?: boolean, rootDir?: string }} [options]
 */
export async function convertSpreadsheetToJson(inputPath, options = {}) {
  const rootDir = path.resolve(options.rootDir || '.');
  const rows = await readSpreadsheet(path.resolve(inputPath));
  const today = new Date().toISOString().split('T')[0];

  // Track next IDs per subject/chapter when --auto-id is enabled
  const pendingSeqCache = new Map();
  function nextAutoId(subject, chapter) {
    const key = `${subject}/${chapter}`;
    if (!pendingSeqCache.has(key)) {
      const [firstId] = generateNextIds(subject, chapter, 1, rootDir);
      const prefix = firstId.slice(0, 8);
      const num = Number(firstId.slice(8));
      pendingSeqCache.set(key, { prefix, nextNum: num });
    }
    const state = pendingSeqCache.get(key);
    const id = `${state.prefix}${String(state.nextNum).padStart(6, '0')}`;
    state.nextNum += 1;
    return id;
  }

  /** @type {Map<string, { subject: string, chapter: string, questions: any[], solutions: Record<string, any> }>} */
  const grouped = new Map();

  for (const row of rows) {
    const subject = row.subject;
    const chapter = row.chapter;
    if (!subject || !chapter) {
      throw new Error('Every spreadsheet row must specify "subject" and "chapter".');
    }

    const id = row.id || (options.autoId ? nextAutoId(subject, chapter) : '');
    if (!id) {
      throw new Error(`Missing "id" in row (${subject}/${chapter}). Pass --auto-id to generate IDs.`);
    }

    const key = `${subject}/${chapter}`;
    if (!grouped.has(key)) {
      const qPath = path.join(rootDir, 'data', 'questions', subject, `${chapter}.json`);
      const sPath = path.join(rootDir, 'data', 'solutions', subject, `${chapter}.json`);
      const existingQ = fs.existsSync(qPath)
        ? JSON.parse(fs.readFileSync(qPath, 'utf8')).questions
        : [];
      const existingS = fs.existsSync(sPath)
        ? JSON.parse(fs.readFileSync(sPath, 'utf8')).solutions
        : {};
      grouped.set(key, { subject, chapter, questions: existingQ, solutions: existingS });
    }

    const bucket = grouped.get(key);
    const enOpts = buildOptions(row, '');
    const hiOpts = buildOptions(row, 'Hi');

    const language = {
      en: {
        statement: row.statementEn,
        ...(row.paragraphTextEn ? { paragraphText: row.paragraphTextEn } : {}),
        ...(row.assertionEn ? { assertion: row.assertionEn } : {}),
        ...(row.reasonEn ? { reason: row.reasonEn } : {}),
        ...(enOpts.length > 0 ? { options: enOpts } : {}),
      },
    };
    if (row.statementHi) {
      language.hi = {
        statement: row.statementHi,
        ...(hiOpts.length > 0 ? { options: hiOpts } : {}),
      };
    }

    const questionObj = {
      id,
      schemaVersion: 1,
      type: row.type,
      exams: splitPipe(row.exams),
      subject,
      chapter,
      topics: splitPipe(row.topics),
      difficulty: Number(row.difficulty || 2),
      source: {
        kind: row.sourceKind || 'original',
        ...(row.sourceExam ? { exam: row.sourceExam } : {}),
        ...(row.sourceYear ? { year: Number(row.sourceYear) } : {}),
        ...(row.sourceShift ? { shift: row.sourceShift } : {}),
        copyrightReview: row.copyrightReview || 'pending',
      },
      language,
      paragraphId: row.paragraphId || null,
      marking: { ref: row.markingRef || splitPipe(row.exams)[0] },
      timeSeconds: Number(row.timeSeconds || 90),
      conceptsTested: splitPipe(row.conceptsTested),
      images: row.imageSrc ? [{ src: row.imageSrc, alt: row.imageAlt || '' }] : [],
      status: row.status || 'draft',
      createdAt: row.createdAt || today,
      updatedAt: today,
      reviewedBy: row.reviewedBy || 'Pending Review',
    };

    const solutionObj = {
      id,
      answer: parseAnswer(row),
      solution: {
        en: row.solutionEn,
        ...(row.solutionHi ? { hi: row.solutionHi } : {}),
      },
      hints: splitPipe(row.hints),
      commonMistake: row.commonMistake || '',
      videoSolution: null,
    };

    // Upsert by immutable ID
    const idx = bucket.questions.findIndex((q) => q.id === id);
    if (idx !== -1) bucket.questions[idx] = questionObj;
    else bucket.questions.push(questionObj);

    bucket.solutions[id] = solutionObj;
  }

  if (options.dryRun) {
    console.log(`csv2json (dry-run): processed ${rows.length} rows across ${grouped.size} chapter(s).`);
    return grouped;
  }

  for (const bucket of grouped.values()) {
    const qOut = path.join(rootDir, 'data', 'questions', bucket.subject, `${bucket.chapter}.json`);
    const sOut = path.join(rootDir, 'data', 'solutions', bucket.subject, `${bucket.chapter}.json`);
    fs.mkdirSync(path.dirname(qOut), { recursive: true });
    fs.mkdirSync(path.dirname(sOut), { recursive: true });

    fs.writeFileSync(
      qOut,
      JSON.stringify(
        {
          schemaVersion: 1,
          subject: bucket.subject,
          chapter: bucket.chapter,
          questions: bucket.questions,
        },
        null,
        2
      ) + '\n',
      'utf8'
    );

    fs.writeFileSync(
      sOut,
      JSON.stringify(
        {
          schemaVersion: 1,
          subject: bucket.subject,
          chapter: bucket.chapter,
          solutions: bucket.solutions,
        },
        null,
        2
      ) + '\n',
      'utf8'
    );
    console.log(`csv2json: wrote ${bucket.questions.length} question(s) to ${bucket.subject}/${bucket.chapter}.json`);
  }

  return grouped;
}

function getArg(flag) {
  const idx = process.argv.indexOf(flag);
  return idx !== -1 ? process.argv[idx + 1] : null;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const input = getArg('--input');
  if (!input) {
    console.error('Usage: node scripts/csv-to-json.js --input <file.csv|file.xlsx> [--auto-id] [--dry-run]');
    process.exit(1);
  }
  convertSpreadsheetToJson(input, {
    autoId: process.argv.includes('--auto-id'),
    dryRun: process.argv.includes('--dry-run'),
  }).catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
