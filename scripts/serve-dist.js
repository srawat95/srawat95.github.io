/**
 * Minimal, zero-dependency static file server for testing /dist locally and in Playwright CI.
 * Emulates Apache clean URLs (/path/ -> /path/index.html) and serves strict MIME types.
 */
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';

const DIST_DIR = path.resolve('dist');
const portArgIdx = process.argv.indexOf('--port');
const PORT = portArgIdx !== -1 ? Number(process.argv[portArgIdx + 1]) : 4173;

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.avif': 'image/avif',
  '.woff2': 'font/woff2',
  '.xml': 'application/xml; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
};

function resolveFilePath(urlPath) {
  const cleanUrl = decodeURIComponent(urlPath.split('?')[0]);
  const safeRelative = path.normalize(cleanUrl).replace(/^(\.\.(\/|\\|$))+/, '');
  let candidate = path.join(DIST_DIR, safeRelative);

  if (fs.existsSync(candidate) && fs.statSync(candidate).isDirectory()) {
    candidate = path.join(candidate, 'index.html');
  } else if (!fs.existsSync(candidate) && !path.extname(candidate)) {
    const withIndex = path.join(candidate, 'index.html');
    if (fs.existsSync(withIndex)) candidate = withIndex;
  }

  // Prevent path traversal outside DIST_DIR
  if (!candidate.startsWith(DIST_DIR)) return null;
  return candidate;
}

const server = http.createServer((req, res) => {
  const filePath = resolveFilePath(req.url || '/');
  if (!filePath || !fs.existsSync(filePath)) {
    const notFoundPage = path.join(DIST_DIR, '404.html');
    res.writeHead(404, { 'Content-Type': 'text/html; charset=utf-8' });
    if (fs.existsSync(notFoundPage)) {
      fs.createReadStream(notFoundPage).pipe(res);
    } else {
      res.end('404 Not Found');
    }
    return;
  }

  const ext = path.extname(filePath).toLowerCase();
  res.writeHead(200, { 'Content-Type': MIME_TYPES[ext] || 'application/octet-stream' });
  fs.createReadStream(filePath).pipe(res);
});

server.listen(PORT, '127.0.0.1', () => {
  console.log(`Static /dist server listening at http://127.0.0.1:${PORT}`);
});
