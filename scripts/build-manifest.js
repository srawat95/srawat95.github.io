/**
 * Rebuilds /data/manifest.json from /data/questions and /data/solutions.
 * Records counts by exam, subject, chapter, difficulty, type, file sizes, and SHA-256 hashes.
 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { walkByExt } from './validate-data.js';

function sha256Short(filePath) {
  const buf = fs.readFileSync(filePath);
  return crypto.createHash('sha256').update(buf).digest('hex').slice(0, 12);
}

function inc(map, key) {
  map[key] = (map[key] || 0) + 1;
}

export function buildManifest(rootDir = '.') {
  const base = path.resolve(rootDir);
  const dataDir = path.join(base, 'data');
  const questionFiles = walkByExt(path.join(dataDir, 'questions'), '.json');

  const manifest = {
    schemaVersion: 1,
    generatedAt: new Date().toISOString(),
    totals: {
      questions: 0,
      published: 0,
      byExam: {},
      bySubject: {},
      byChapter: {},
      byDifficulty: {},
      byType: {},
    },
    chapters: [],
  };

  for (const qFile of questionFiles) {
    const qBundle = JSON.parse(fs.readFileSync(qFile, 'utf8'));
    const { subject, chapter, questions = [] } = qBundle;
    const solFile = path.join(dataDir, 'solutions', subject, `${chapter}.json`);

    const publishedQuestions = questions.filter((q) => q.status === 'published');
    manifest.totals.questions += questions.length;
    manifest.totals.published += publishedQuestions.length;

    for (const q of publishedQuestions) {
      inc(manifest.totals.bySubject, q.subject);
      inc(manifest.totals.byChapter, `${q.subject}/${q.chapter}`);
      inc(manifest.totals.byDifficulty, String(q.difficulty));
      inc(manifest.totals.byType, q.type);
      for (const examId of q.exams || []) {
        inc(manifest.totals.byExam, examId);
      }
    }

    const qRel = `/data/questions/${subject}/${chapter}.json`;
    const solRel = `/data/solutions/${subject}/${chapter}.json`;
    const hasSol = fs.existsSync(solFile);

    manifest.chapters.push({
      subject,
      chapter,
      questionFile: qRel,
      solutionFile: hasSol ? solRel : null,
      questionCount: publishedQuestions.length,
      totalCount: questions.length,
      questionBytes: fs.statSync(qFile).size,
      solutionBytes: hasSol ? fs.statSync(solFile).size : 0,
      questionHash: sha256Short(qFile),
      solutionHash: hasSol ? sha256Short(solFile) : null,
    });
  }

  const outPath = path.join(dataDir, 'manifest.json');
  fs.writeFileSync(outPath, JSON.stringify(manifest, null, 2) + '\n', 'utf8');
  console.log(
    `build-manifest: wrote ${manifest.totals.published} published (${manifest.totals.questions} total) questions across ${manifest.chapters.length} chapter bundles.`
  );
  return manifest;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  buildManifest();
}
