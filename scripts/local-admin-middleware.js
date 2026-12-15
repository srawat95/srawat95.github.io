/**
 * Localhost-only Eleventy dev-server Admin & Website Check middleware.
 * Active ONLY when ELEVENTY_ENV !== 'production' and client IP is loopback (127.0.0.1 / ::1).
 * Never bundled or included into production /dist outputs.
 */
import fs from 'node:fs';
import path from 'node:path';
import matter from 'gray-matter';
import { validateAll, walkByExt } from './validate-data.js';
import { buildManifest } from './build-manifest.js';
import { generateNextIds } from './generate-id.js';
import { renderLocalAdminHtml } from './local-admin-ui.js';

const MAX_BODY_BYTES = 4 * 1024 * 1024;

function isLoopback(remoteAddr) {
  const addr = String(remoteAddr || '');
  return (
    addr === '127.0.0.1' ||
    addr === '::1' ||
    addr === '::ffff:127.0.0.1' ||
    addr.startsWith('127.0.0.')
  );
}

function isValidSlug(s) {
  return /^[a-z0-9-]+$/.test(String(s || ''));
}

function sendJson(res, status, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
  });
  res.end(body);
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    let total = 0;
    const chunks = [];
    req.on('data', (chunk) => {
      total += chunk.length;
      if (total > MAX_BODY_BYTES) {
        reject(new Error('Request payload too large.'));
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      try {
        const raw = Buffer.concat(chunks).toString('utf8');
        resolve(raw ? JSON.parse(raw) : {});
      } catch {
        reject(new Error('Invalid JSON payload.'));
      }
    });
    req.on('error', reject);
  });
}

function splitMulti(raw) {
  return String(raw || '')
    .split(/[|,]+/)
    .map((s) => s.trim())
    .filter(Boolean);
}

function slugify(s) {
  return String(s || '')
    .trim()
    .toLowerCase()
    .replace(/&/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

/**
 * Returns the Express/Connect-style middleware for Eleventy Dev Server.
 */
export function createLocalAdminMiddleware() {
  const rootDir = path.resolve('.');

  return async function localAdminMiddleware(req, res, next) {
    const reqUrl = String(req.url || '/');
    const parsedUrl = new URL(reqUrl, 'http://127.0.0.1');
    const pathname = parsedUrl.pathname;

    // Convenience redirect in `npm run dev`: /admin -> /local-admin/
    if (pathname === '/admin' || pathname === '/admin/' || pathname === '/admin/login.php' || pathname === '/admin/setup.php') {
      if (!isLoopback(req.socket?.remoteAddress)) {
        res.writeHead(403, { 'Content-Type': 'text/plain' });
        res.end('Localhost only.');
        return;
      }
      res.writeHead(302, { Location: '/local-admin/' });
      res.end();
      return;
    }

    if (!pathname.startsWith('/local-admin')) {
      return next();
    }

    if (!isLoopback(req.socket?.remoteAddress)) {
      res.writeHead(403, { 'Content-Type': 'text/plain' });
      res.end('Forbidden: Localhost Admin only allows 127.0.0.1 / ::1.');
      return;
    }

    if (pathname === '/local-admin') {
      res.writeHead(302, { Location: '/local-admin/' });
      res.end();
      return;
    }

    if (pathname === '/local-admin/' && req.method === 'GET') {
      const assetsPath = path.join(rootDir, 'src', '_data', 'assets.json');
      const assets = fs.existsSync(assetsPath) ? JSON.parse(fs.readFileSync(assetsPath, 'utf8')) : {};
      res.writeHead(200, {
        'Content-Type': 'text/html; charset=utf-8',
        'Cache-Control': 'no-store',
      });
      res.end(renderLocalAdminHtml(assets));
      return;
    }

    try {
      if (pathname === '/local-admin/api/state' && req.method === 'GET') {
        const taxonomy = JSON.parse(fs.readFileSync(path.join(rootDir, 'data', 'taxonomy.json'), 'utf8'));
        const manifestPath = path.join(rootDir, 'data', 'manifest.json');
        const manifest = fs.existsSync(manifestPath) ? JSON.parse(fs.readFileSync(manifestPath, 'utf8')) : {};
        const noteFiles = walkByExt(path.join(rootDir, 'src', 'content', 'notes'), '.md').map((f) =>
          path.relative(rootDir, f).replace(/\\/g, '/')
        );
        const noteMap = {};
        for (const s of taxonomy.subjects || []) {
          for (const c of s.chapters || []) {
            noteMap[`${s.id}/${c.id}`] = fs.existsSync(
              path.join(rootDir, 'src', 'content', 'notes', 'en', s.id, `${c.id}.md`)
            );
          }
        }
        const validation = validateAll({ rootDir });
        sendJson(res, 200, { ok: true, taxonomy, manifest, noteFiles, noteMap, validation });
        return;
      }

      if (pathname === '/local-admin/api/validate' && req.method === 'POST') {
        const validation = validateAll({ rootDir });
        sendJson(res, 200, { ok: true, validation });
        return;
      }

      if (pathname === '/local-admin/api/rebuild-manifest' && req.method === 'POST') {
        const manifest = buildManifest(rootDir);
        sendJson(res, 200, { ok: true, manifest });
        return;
      }

      if (pathname === '/local-admin/api/chapter' && req.method === 'POST') {
        const body = await readJsonBody(req);
        const subjectId = String(body.subjectId || '');
        const chapterId = slugify(body.chapterId);
        const code = String(body.code || '').toUpperCase().trim();
        const name = String(body.name || '').trim();
        const exams = Array.isArray(body.exams) ? body.exams.filter(isValidSlug) : [];
        if (!isValidSlug(subjectId) || !isValidSlug(chapterId) || !/^[A-Z]{3}$/.test(code) || !name || exams.length === 0) {
          throw new Error('Provide valid subject, slug chapter ID, 3-letter uppercase code, name, and >= 1 exam.');
        }

        const topics = [];
        for (const rawLine of String(body.topicsText || '').split(/\r?\n/)) {
          const line = rawLine.trim();
          if (!line) continue;
          const [tIdRaw, tName, subRaw] = line.split('|').map((x) => x.trim());
          const tId = slugify(tIdRaw);
          if (!isValidSlug(tId) || !tName) {
            throw new Error(`Invalid topic format: "${line}". Use "slug | Name | sub1; sub2".`);
          }
          const subtopics = String(subRaw || '')
            .split(';')
            .map((s) => s.trim())
            .filter(Boolean)
            .map((s) => ({ id: slugify(s), name: s }));
          topics.push({ id: tId, name: tName, exams, ...(subtopics.length ? { subtopics } : {}) });
        }
        if (topics.length === 0) throw new Error('Enter at least 1 topic line.');

        const taxPath = path.join(rootDir, 'data', 'taxonomy.json');
        const tax = JSON.parse(fs.readFileSync(taxPath, 'utf8'));
        const subj = (tax.subjects || []).find((s) => s.id === subjectId);
        if (!subj) throw new Error(`Unknown subject "${subjectId}".`);

        const newChap = {
          id: chapterId,
          code,
          name,
          exams,
          syllabusStatus: 'Verify against latest official syllabus',
          prerequisites: [],
          topics,
        };
        const idx = subj.chapters.findIndex((c) => c.id === chapterId);
        if (idx !== -1) subj.chapters[idx] = { ...subj.chapters[idx], ...newChap };
        else subj.chapters.push(newChap);

        fs.writeFileSync(taxPath, JSON.stringify(tax, null, 2) + '\n', 'utf8');

        const qDir = path.join(rootDir, 'data', 'questions', subjectId);
        const sDir = path.join(rootDir, 'data', 'solutions', subjectId);
        fs.mkdirSync(qDir, { recursive: true });
        fs.mkdirSync(sDir, { recursive: true });
        const qPath = path.join(qDir, `${chapterId}.json`);
        const sPath = path.join(sDir, `${chapterId}.json`);
        if (!fs.existsSync(qPath)) {
          fs.writeFileSync(qPath, JSON.stringify({ schemaVersion: 1, subject: subjectId, chapter: chapterId, questions: [] }, null, 2) + '\n');
        }
        if (!fs.existsSync(sPath)) {
          fs.writeFileSync(sPath, JSON.stringify({ schemaVersion: 1, subject: subjectId, chapter: chapterId, solutions: {} }, null, 2) + '\n');
        }
        buildManifest(rootDir);
        sendJson(res, 200, { ok: true, chapterId });
        return;
      }

      if (pathname === '/local-admin/api/note' && req.method === 'GET') {
        const lang = parsedUrl.searchParams.get('lang') === 'hi' ? 'hi' : 'en';
        const subject = parsedUrl.searchParams.get('subject') || '';
        const chapter = parsedUrl.searchParams.get('chapter') || '';
        if (!isValidSlug(subject) || !isValidSlug(chapter)) throw new Error('Invalid subject/chapter slug.');
        const notePath = path.join(rootDir, 'src', 'content', 'notes', lang, subject, `${chapter}.md`);
        if (!fs.existsSync(notePath)) {
          sendJson(res, 200, { ok: true, exists: false, data: {}, content: '' });
          return;
        }
        const parsed = matter.read(notePath);
        sendJson(res, 200, { ok: true, exists: true, data: parsed.data, content: parsed.content.trim() });
        return;
      }

      if (pathname === '/local-admin/api/note' && req.method === 'POST') {
        const body = await readJsonBody(req);
        const lang = body.lang === 'hi' ? 'hi' : 'en';
        const subject = String(body.subject || '');
        const chapter = String(body.chapter || '');
        if (!isValidSlug(subject) || !isValidSlug(chapter)) throw new Error('Invalid subject/chapter.');

        const tax = JSON.parse(fs.readFileSync(path.join(rootDir, 'data', 'taxonomy.json'), 'utf8'));
        const subj = (tax.subjects || []).find((s) => s.id === subject);
        const chap = subj?.chapters?.find((c) => c.id === chapter);
        if (!chap) throw new Error('Unknown chapter in taxonomy.json.');

        const notePath = path.join(rootDir, 'src', 'content', 'notes', lang, subject, `${chapter}.md`);
        fs.mkdirSync(path.dirname(notePath), { recursive: true });
        const existingData = fs.existsSync(notePath) ? matter.read(notePath).data : {};
        const today = new Date().toISOString().split('T')[0];

        const front = {
          ...existingData,
          title: String(body.title || chap.name).trim(),
          description: String(body.description || `${chap.name} notes and worked examples.`).trim(),
          slug: chapter,
          exam: existingData.exam || chap.exams || ['jee-main'],
          subject,
          chapter,
          level: String(body.level || 'intermediate'),
          language: lang,
          lastReviewed: today,
          version: existingData.version || '1.0.0',
          author: existingData.author || String(body.reviewer || 'Shivam'),
          reviewer: String(body.reviewer || 'Shivam'),
          practiceSetId: `${subject}/${chapter}`,
          status: body.status === 'published' ? 'published' : 'draft',
        };
        const outMd = matter.stringify(String(body.content || '') + '\n', front);
        fs.writeFileSync(notePath, outMd, 'utf8');
        sendJson(res, 200, { ok: true, file: path.relative(rootDir, notePath).replace(/\\/g, '/') });
        return;
      }

      if (pathname === '/local-admin/api/questions' && req.method === 'GET') {
        const subject = parsedUrl.searchParams.get('subject') || '';
        const chapter = parsedUrl.searchParams.get('chapter') || '';
        if (!isValidSlug(subject) || !isValidSlug(chapter)) throw new Error('Invalid subject/chapter.');
        const qPath = path.join(rootDir, 'data', 'questions', subject, `${chapter}.json`);
        const sPath = path.join(rootDir, 'data', 'solutions', subject, `${chapter}.json`);
        const questions = fs.existsSync(qPath) ? JSON.parse(fs.readFileSync(qPath, 'utf8')).questions || [] : [];
        const solutions = fs.existsSync(sPath) ? JSON.parse(fs.readFileSync(sPath, 'utf8')).solutions || {} : {};
        sendJson(res, 200, { ok: true, questions, solutions });
        return;
      }

      if (pathname === '/local-admin/api/question' && req.method === 'POST') {
        const body = await readJsonBody(req);
        const subject = String(body.subject || '');
        const chapter = String(body.chapter || '');
        if (!isValidSlug(subject) || !isValidSlug(chapter)) throw new Error('Invalid subject/chapter.');

        const qPath = path.join(rootDir, 'data', 'questions', subject, `${chapter}.json`);
        const sPath = path.join(rootDir, 'data', 'solutions', subject, `${chapter}.json`);
        fs.mkdirSync(path.dirname(qPath), { recursive: true });
        fs.mkdirSync(path.dirname(sPath), { recursive: true });

        const prevQRaw = fs.existsSync(qPath) ? fs.readFileSync(qPath, 'utf8') : null;
        const prevSRaw = fs.existsSync(sPath) ? fs.readFileSync(sPath, 'utf8') : null;

        const qBundle = prevQRaw ? JSON.parse(prevQRaw) : { schemaVersion: 1, subject, chapter, questions: [] };
        const sBundle = prevSRaw ? JSON.parse(prevSRaw) : { schemaVersion: 1, subject, chapter, solutions: {} };

        const id = String(body.id || '').trim().toUpperCase() || generateNextIds(subject, chapter, 1, rootDir)[0];
        const today = new Date().toISOString().split('T')[0];
        const exams = splitMulti(body.exams);
        const topics = splitMulti(body.topics);
        const conceptsTested = splitMulti(body.conceptsTested);

        const options = ['A', 'B', 'C', 'D']
          .filter((l) => String(body[`option${l}`] || '').trim() !== '')
          .map((l) => ({ id: l, text: String(body[`option${l}`]).trim() }));
        if (body.type === 'true_false' && options.length === 0) {
          options.push({ id: 'TRUE', text: 'True' }, { id: 'FALSE', text: 'False' });
        }

        const existingIdx = (qBundle.questions || []).findIndex((q) => q.id === id);
        const createdAt = existingIdx !== -1 ? qBundle.questions[existingIdx].createdAt || today : today;

        const qObj = {
          id,
          schemaVersion: 1,
          type: String(body.type || 'mcq_single'),
          exams,
          subject,
          chapter,
          topics,
          difficulty: Number(body.difficulty || 2),
          source: { kind: 'original', copyrightReview: 'cleared' },
          language: {
            en: {
              statement: String(body.statementEn || '').trim(),
              ...(options.length > 0 ? { options } : {}),
            },
          },
          paragraphId: null,
          marking: { ref: exams[0] || 'jee-main' },
          timeSeconds: 90,
          conceptsTested,
          images: [],
          status: String(body.status || 'draft'),
          createdAt,
          updatedAt: today,
          reviewedBy: 'Shivam',
        };

        const ansVal = String(body.answerValue || '').trim();
        const answer = ansVal !== ''
          ? { value: Number(ansVal), tolerance: Number(body.answerTolerance || 0) }
          : { correct: splitMulti(body.correctAnswer) };

        const solObj = {
          id,
          answer,
          solution: { en: String(body.solutionEn || '').trim() },
          hints: [],
          commonMistake: '',
          videoSolution: null,
        };

        if (existingIdx !== -1) qBundle.questions[existingIdx] = qObj;
        else qBundle.questions.push(qObj);
        sBundle.solutions[id] = solObj;

        fs.writeFileSync(qPath, JSON.stringify(qBundle, null, 2) + '\n', 'utf8');
        fs.writeFileSync(sPath, JSON.stringify(sBundle, null, 2) + '\n', 'utf8');

        const check = validateAll({ rootDir });
        if (!check.ok) {
          if (prevQRaw !== null) fs.writeFileSync(qPath, prevQRaw, 'utf8');
          if (prevSRaw !== null) fs.writeFileSync(sPath, prevSRaw, 'utf8');
          throw new Error('Validation failed: ' + check.errors.join(' | '));
        }

        buildManifest(rootDir);
        sendJson(res, 200, { ok: true, id });
        return;
      }

      if (pathname === '/local-admin/api/upload-image' && req.method === 'POST') {
        const body = await readJsonBody(req);
        const sub = body.folder === 'notes' ? 'notes' : 'q';
        const rawName = path.basename(String(body.fileName || 'diagram.svg'));
        const ext = path.extname(rawName).toLowerCase();
        if (!['.svg', '.png', '.jpg', '.jpeg', '.webp'].includes(ext)) {
          throw new Error('Allowed image formats: .svg, .png, .jpg, .webp');
        }
        const m = String(body.dataUrl || '').match(/^data:[^;]+;base64,([A-Za-z0-9+/=]+)$/);
        if (!m) throw new Error('Invalid base64 image payload.');
        const buf = Buffer.from(m[1], 'base64');
        if (buf.length > 2 * 1024 * 1024) throw new Error('Image exceeds 2 MB limit.');

        if (ext === '.svg') {
          const svgStr = buf.toString('utf8');
          if (/<\s*(script|foreignObject|iframe)\b|on[a-z]+\s*=|javascript\s*:/i.test(svgStr)) {
            throw new Error('SVG contains disallowed scripting elements.');
          }
        }

        const safeBase = slugify(path.basename(rawName, ext)) || 'figure';
        const fileOut = `${safeBase}${ext}`;
        const destDir = path.join(rootDir, 'src', 'img', sub);
        fs.mkdirSync(destDir, { recursive: true });
        fs.writeFileSync(path.join(destDir, fileOut), buf);
        sendJson(res, 200, { ok: true, url: `/img/${sub}/${fileOut}` });
        return;
      }

      sendJson(res, 404, { ok: false, error: 'Unknown local-admin endpoint.' });
    } catch (err) {
      sendJson(res, 400, { ok: false, error: err instanceof Error ? err.message : String(err) });
    }
  };
}
