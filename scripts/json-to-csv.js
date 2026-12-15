/**
 * Exports a chapter's questions and solutions JSON pair into a flat CSV or XLSX spreadsheet
 * for offline subject-expert review, editing, or Hindi translation.
 *
 * Usage:
 *   npm run json2csv -- --subject physics --chapter kinematics --out export.csv [--format xlsx]
 */
import fs from 'node:fs';
import path from 'node:path';
import { stringify as stringifyCsv } from 'csv-stringify/sync';
import ExcelJS from 'exceljs';

const COLUMNS = [
  'id',
  'type',
  'exams',
  'subject',
  'chapter',
  'topics',
  'difficulty',
  'sourceKind',
  'sourceExam',
  'sourceYear',
  'sourceShift',
  'copyrightReview',
  'markingRef',
  'timeSeconds',
  'conceptsTested',
  'statementEn',
  'optionA',
  'optionB',
  'optionC',
  'optionD',
  'statementHi',
  'optionAHi',
  'optionBHi',
  'optionCHi',
  'optionDHi',
  'correctAnswer',
  'answerValue',
  'answerTolerance',
  'answerRange',
  'solutionEn',
  'solutionHi',
  'hints',
  'commonMistake',
  'status',
  'reviewedBy',
];

function optMap(options = []) {
  const map = {};
  for (const o of options) map[o.id] = o.text;
  return map;
}

export async function exportChapterToSpreadsheet(subject, chapter, outPath, format = 'csv', rootDir = '.') {
  const base = path.resolve(rootDir);
  const qFile = path.join(base, 'data', 'questions', subject, `${chapter}.json`);
  const sFile = path.join(base, 'data', 'solutions', subject, `${chapter}.json`);

  const qData = JSON.parse(fs.readFileSync(qFile, 'utf8'));
  const sData = fs.existsSync(sFile) ? JSON.parse(fs.readFileSync(sFile, 'utf8')).solutions : {};

  const records = (qData.questions || []).map((q) => {
    const sol = sData[q.id] || {};
    const enOpts = optMap(q.language?.en?.options);
    const hiOpts = optMap(q.language?.hi?.options);
    const ans = sol.answer || {};

    return {
      id: q.id,
      type: q.type,
      exams: (q.exams || []).join('|'),
      subject: q.subject,
      chapter: q.chapter,
      topics: (q.topics || []).join('|'),
      difficulty: q.difficulty,
      sourceKind: q.source?.kind || '',
      sourceExam: q.source?.exam || '',
      sourceYear: q.source?.year || '',
      sourceShift: q.source?.shift || '',
      copyrightReview: q.source?.copyrightReview || '',
      markingRef: q.marking?.ref || '',
      timeSeconds: q.timeSeconds,
      conceptsTested: (q.conceptsTested || []).join('|'),
      statementEn: q.language?.en?.statement || '',
      optionA: enOpts.A || '',
      optionB: enOpts.B || '',
      optionC: enOpts.C || '',
      optionD: enOpts.D || '',
      statementHi: q.language?.hi?.statement || '',
      optionAHi: hiOpts.A || '',
      optionBHi: hiOpts.B || '',
      optionCHi: hiOpts.C || '',
      optionDHi: hiOpts.D || '',
      correctAnswer: Array.isArray(ans.correct) ? ans.correct.join('|') : '',
      answerValue: ans.value ?? '',
      answerTolerance: ans.tolerance ?? '',
      answerRange: Array.isArray(ans.range) ? ans.range.join(':') : '',
      solutionEn: sol.solution?.en || '',
      solutionHi: sol.solution?.hi || '',
      hints: (sol.hints || []).join('|'),
      commonMistake: sol.commonMistake || '',
      status: q.status,
      reviewedBy: q.reviewedBy,
    };
  });

  const resolvedOut = path.resolve(outPath);
  fs.mkdirSync(path.dirname(resolvedOut), { recursive: true });

  if (format === 'xlsx') {
    const wb = new ExcelJS.Workbook();
    const ws = wb.addWorksheet(`${subject}-${chapter}`);
    ws.columns = COLUMNS.map((c) => ({ header: c, key: c, width: 24 }));
    for (const rec of records) ws.addRow(rec);
    await wb.xlsx.writeFile(resolvedOut);
  } else {
    const csv = stringifyCsv(records, { header: true, columns: COLUMNS });
    fs.writeFileSync(resolvedOut, csv, 'utf8');
  }

  console.log(`json2csv: exported ${records.length} rows to ${resolvedOut}`);
}

function getArg(flag) {
  const idx = process.argv.indexOf(flag);
  return idx !== -1 ? process.argv[idx + 1] : null;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const subject = getArg('--subject');
  const chapter = getArg('--chapter');
  const out = getArg('--out');
  const format = getArg('--format') || (out?.endsWith('.xlsx') ? 'xlsx' : 'csv');

  if (!subject || !chapter || !out) {
    console.error('Usage: node scripts/json-to-csv.js --subject <id> --chapter <id> --out <file> [--format csv|xlsx]');
    process.exit(1);
  }

  exportChapterToSpreadsheet(subject, chapter, out, format).catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
