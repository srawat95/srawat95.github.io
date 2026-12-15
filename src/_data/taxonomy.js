/**
 * Loads /data/taxonomy.json for Eleventy templates & navigation builders.
 */
import fs from 'node:fs';
import path from 'node:path';

export default function () {
  const file = path.resolve('data/taxonomy.json');
  return JSON.parse(fs.readFileSync(file, 'utf8'));
}
