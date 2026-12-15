/**
 * Loads /data/manifest.json + static sample questions/solutions per chapter for SEO HTML blocks.
 * Note: Only up to 2 sample questions are rendered statically on notes pages for crawlability;
 * the /practice/ runner fetches full chapter JSON dynamically without answers in the DOM.
 */
import fs from 'node:fs';
import path from 'node:path';

export default function () {
  const manifestPath = path.resolve('data/manifest.json');
  const manifest = fs.existsSync(manifestPath)
    ? JSON.parse(fs.readFileSync(manifestPath, 'utf8'))
    : { totals: { published: 0 }, chapters: [] };

  const sampleQuestionsByChapter = {};
  for (const ch of manifest.chapters || []) {
    const qPath = path.resolve('data/questions', ch.subject, `${ch.chapter}.json`);
    const sPath = path.resolve('data/solutions', ch.subject, `${ch.chapter}.json`);
    if (!fs.existsSync(qPath) || !fs.existsSync(sPath)) continue;

    const qJson = JSON.parse(fs.readFileSync(qPath, 'utf8'));
    const sJson = JSON.parse(fs.readFileSync(sPath, 'utf8')).solutions || {};
    const samples = (qJson.questions || [])
      .filter((q) => q.status === 'published')
      .slice(0, 2)
      .map((q) => ({ question: q, solution: sJson[q.id] || null }));

    sampleQuestionsByChapter[`${ch.subject}/${ch.chapter}`] = samples;
  }

  return {
    ...manifest,
    sampleQuestionsByChapter,
  };
}
