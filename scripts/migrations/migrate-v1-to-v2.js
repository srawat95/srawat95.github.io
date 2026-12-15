/**
 * Schema Migration Template: schemaVersion 1 -> 2.
 * Demonstrates safe, idempotent transformation of question/solution chapter bundles
 * without ever remapping or reusing immutable question IDs.
 *
 * Usage:
 *   node scripts/migrations/migrate-v1-to-v2.js --dry-run
 */
import fs from 'node:fs';
import path from 'node:path';
import { walkByExt } from '../validate-data.js';

const DRY_RUN = process.argv.includes('--dry-run');

function migrateQuestionBundle(bundle) {
  if (bundle.schemaVersion >= 2) return { changed: false, bundle };

  const updatedQuestions = (bundle.questions || []).map((q) => ({
    ...q,
    schemaVersion: 2,
    // Example additive field in v2 (preserve all v1 fields & immutable id)
    deprecated: q.status === 'deprecated',
  }));

  return {
    changed: true,
    bundle: {
      ...bundle,
      schemaVersion: 2,
      questions: updatedQuestions,
    },
  };
}

function main() {
  const files = walkByExt(path.resolve('data/questions'), '.json');
  let migratedCount = 0;

  for (const file of files) {
    const raw = JSON.parse(fs.readFileSync(file, 'utf8'));
    const { changed, bundle } = migrateQuestionBundle(raw);
    if (!changed) continue;
    migratedCount += 1;

    if (!DRY_RUN) {
      fs.writeFileSync(file, JSON.stringify(bundle, null, 2) + '\n', 'utf8');
    }
    console.log(`${DRY_RUN ? '[DRY-RUN] Would migrate' : 'Migrated'}: ${path.relative('.', file)}`);
  }

  console.log(`Done. ${migratedCount} file(s) ${DRY_RUN ? 'eligible for' : 'updated in'} v1 -> v2 migration.`);
}

main();
