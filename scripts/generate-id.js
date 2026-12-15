/**
 * Immutable sequential Question ID generator.
 * Format: {SUBJ_CODE}-{CHAP_CODE}-{6-digit sequence}, e.g., PHY-KIN-000006.
 * Scans all existing questions AND solutions (including deprecated items) so IDs are never reused.
 *
 * Usage:
 *   npm run gen:id -- --subject physics --chapter kinematics --count 5
 */
import fs from 'node:fs';
import path from 'node:path';
import { walkByExt } from './validate-data.js';

/**
 * Resolves the {SUBJ}-{CHAP} prefix from data/taxonomy.json and finds the next unused IDs.
 * @param {string} subjectId
 * @param {string} chapterId
 * @param {number} [count=1]
 * @param {string} [rootDir='.']
 * @returns {string[]}
 */
export function generateNextIds(subjectId, chapterId, count = 1, rootDir = '.') {
  const base = path.resolve(rootDir);
  const taxonomy = JSON.parse(fs.readFileSync(path.join(base, 'data', 'taxonomy.json'), 'utf8'));

  const subj = taxonomy.subjects.find((s) => s.id === subjectId);
  if (!subj) throw new Error(`Unknown subject "${subjectId}" in data/taxonomy.json`);
  const chap = subj.chapters.find((c) => c.id === chapterId);
  if (!chap) throw new Error(`Unknown chapter "${chapterId}" under "${subjectId}"`);

  const prefix = `${subj.code}-${chap.code}-`;
  let maxSeq = 0;

  const qFiles = walkByExt(path.join(base, 'data', 'questions'), '.json');
  for (const file of qFiles) {
    const data = JSON.parse(fs.readFileSync(file, 'utf8'));
    for (const q of data.questions || []) {
      if (q.id?.startsWith(prefix)) {
        const num = Number(q.id.slice(prefix.length));
        if (Number.isInteger(num) && num > maxSeq) maxSeq = num;
      }
    }
  }

  const sFiles = walkByExt(path.join(base, 'data', 'solutions'), '.json');
  for (const file of sFiles) {
    const data = JSON.parse(fs.readFileSync(file, 'utf8'));
    for (const id of Object.keys(data.solutions || {})) {
      if (id.startsWith(prefix)) {
        const num = Number(id.slice(prefix.length));
        if (Number.isInteger(num) && num > maxSeq) maxSeq = num;
      }
    }
  }

  const ids = [];
  for (let i = 1; i <= count; i += 1) {
    ids.push(`${prefix}${String(maxSeq + i).padStart(6, '0')}`);
  }
  return ids;
}

function getArg(flag) {
  const idx = process.argv.indexOf(flag);
  return idx !== -1 ? process.argv[idx + 1] : null;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const subject = getArg('--subject');
  const chapter = getArg('--chapter');
  const count = Number(getArg('--count') || 1);

  if (!subject || !chapter) {
    console.error('Usage: node scripts/generate-id.js --subject <id> --chapter <id> [--count N]');
    process.exit(1);
  }

  const ids = generateNextIds(subject, chapter, count);
  for (const id of ids) console.log(id);
}
