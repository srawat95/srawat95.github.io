/**
 * Loads all exam configs from /data/exams/*.json into both `byId` map and `list` array.
 */
import fs from 'node:fs';
import path from 'node:path';

export default function () {
  const dir = path.resolve('data/exams');
  const files = fs.readdirSync(dir).filter((f) => f.endsWith('.json')).sort();
  const list = files.map((f) => JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')));
  const byId = Object.fromEntries(list.map((e) => [e.id, e]));
  return { list, byId };
}
