/**
 * Build-time performance & hosting limit gate.
 * Fails CI if /dist exceeds configurable budgets:
 *  - Core JS gzipped <= 100 KB (excludes lazy KaTeX & Firebase chunks)
 *  - Combined CSS <= 40 KB
 *  - Any JSON file in /dist/data <= 200 KB (configurable performance ceiling)
 *  - Any single file in /dist <= 10 MB (InfinityFree hard max file size)
 *  - Total inodes (files + directories) in /dist <= 25,000 safety cap (InfinityFree hard limit: 30,019)
 */
import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const DIST_DIR = path.resolve('dist');

const LIMITS = {
  maxJsonBytes: Number(process.env.MAX_JSON_BYTES || 204800), // 200 KB
  maxSingleFileBytes: Number(process.env.MAX_SINGLE_FILE_BYTES || 10485760), // 10 MB
  maxTotalInodes: Number(process.env.MAX_TOTAL_INODES || process.env.MAX_TOTAL_FILES || 25000), // < 30,019 InfinityFree cap
  maxCoreJsGzipBytes: Number(process.env.MAX_CORE_JS_GZIP_BYTES || 102400), // 100 KB gzip
  maxCssBytes: Number(process.env.MAX_CSS_BYTES || 40960), // 40 KB
};

/**
 * Recursively walks a directory and returns all file paths and directory paths (for inode count).
 * @param {string} dir
 * @returns {{ files: string[], dirs: string[] }}
 */
function walkInodes(dir) {
  if (!fs.existsSync(dir)) return { files: [], dirs: [] };
  const files = [];
  const dirs = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      dirs.push(full);
      const nested = walkInodes(full);
      files.push(...nested.files);
      dirs.push(...nested.dirs);
    } else if (entry.isFile()) {
      files.push(full);
    }
  }
  return { files, dirs };
}

function gzipSize(filePath) {
  const buf = fs.readFileSync(filePath);
  return zlib.gzipSync(buf, { level: 9 }).length;
}

function formatKb(bytes) {
  return `${(bytes / 1024).toFixed(2)} KB`;
}

function main() {
  if (!fs.existsSync(DIST_DIR)) {
    console.error('check-budgets: dist/ does not exist. Run build first.');
    process.exit(1);
  }

  const { files: allFiles, dirs: allDirs } = walkInodes(DIST_DIR);
  const totalInodes = allFiles.length + allDirs.length;
  const failures = [];

  // 1. Total inode count (files + folders; InfinityFree hard limit is 30,019)
  if (totalInodes > LIMITS.maxTotalInodes) {
    failures.push(
      `Total inodes ${totalInodes} (${allFiles.length} files + ${allDirs.length} dirs) exceeds MAX_TOTAL_INODES (${LIMITS.maxTotalInodes}).`
    );
  }

  // 2. Single-file hard size limit (InfinityFree 10 MB ceiling)
  for (const file of allFiles) {
    const size = fs.statSync(file).size;
    if (size > LIMITS.maxSingleFileBytes) {
      failures.push(
        `File ${path.relative(DIST_DIR, file)} is ${formatKb(size)}, exceeding MAX_SINGLE_FILE_BYTES (${formatKb(LIMITS.maxSingleFileBytes)}).`
      );
    }
  }

  // 2. JSON payload ceiling (excluding Pagefind internal binary/meta chunks)
  const dataJsonFiles = allFiles.filter(
    (f) => f.includes(`${path.sep}data${path.sep}`) && f.endsWith('.json')
  );
  for (const jsonFile of dataJsonFiles) {
    const size = fs.statSync(jsonFile).size;
    if (size > LIMITS.maxJsonBytes) {
      failures.push(
        `JSON file ${path.relative(DIST_DIR, jsonFile)} is ${formatKb(size)}, exceeding MAX_JSON_BYTES (${formatKb(LIMITS.maxJsonBytes)}). Split or trim chapter bundle.`
      );
    }
  }

  // 3. CSS budget (sum of core CSS bundles, excluding vendor katex.min.css which loads lazily/conditionally)
  const cssFiles = allFiles.filter(
    (f) =>
      f.includes(`${path.sep}assets${path.sep}`) &&
      f.endsWith('.css') &&
      !f.includes('katex')
  );
  const totalCssBytes = cssFiles.reduce((sum, f) => sum + fs.statSync(f).size, 0);
  if (totalCssBytes > LIMITS.maxCssBytes) {
    failures.push(
      `Core CSS total ${formatKb(totalCssBytes)} exceeds MAX_CSS_BYTES (${formatKb(LIMITS.maxCssBytes)}).`
    );
  }

  // 4. Core JS gzipped budget (excludes lazy Firebase/KaTeX/virtual-calc dynamic chunks and sw.js)
  const assetsManifestPath = path.resolve('src/_data/assets.json');
  const coreJsManifest = fs.existsSync(assetsManifestPath)
    ? JSON.parse(fs.readFileSync(assetsManifestPath, 'utf8')).__coreJs || null
    : null;

  const coreJsFiles = coreJsManifest
    ? coreJsManifest.map((p) => path.resolve(p)).filter((f) => fs.existsSync(f))
    : allFiles.filter(
        (f) =>
          f.includes(`${path.sep}assets${path.sep}`) &&
          f.endsWith('.js') &&
          !f.includes('firebase') &&
          !f.includes('katex') &&
          !f.includes('virtual-calc')
      );
  const totalCoreJsGzip = coreJsFiles.reduce((sum, f) => sum + gzipSize(f), 0);
  if (totalCoreJsGzip > LIMITS.maxCoreJsGzipBytes) {
    failures.push(
      `Core JS gzipped total ${formatKb(totalCoreJsGzip)} exceeds MAX_CORE_JS_GZIP_BYTES (${formatKb(LIMITS.maxCoreJsGzipBytes)}).`
    );
  }

  console.log('--- Build Budget Report ---');
  console.log(
    `Inodes in /dist:    ${totalInodes} (${allFiles.length} files + ${allDirs.length} dirs) / ${LIMITS.maxTotalInodes} max (host hard cap: 30,019)`
  );
  console.log(`Data JSON files:    ${dataJsonFiles.length} (max ${formatKb(LIMITS.maxJsonBytes)} each)`);
  console.log(`Core CSS (raw):     ${formatKb(totalCssBytes)} / ${formatKb(LIMITS.maxCssBytes)}`);
  console.log(`Core JS (gzipped):  ${formatKb(totalCoreJsGzip)} / ${formatKb(LIMITS.maxCoreJsGzipBytes)}`);

  if (failures.length > 0) {
    console.error('\nBudget checks FAILED:');
    for (const msg of failures) console.error(`  - ${msg}`);
    process.exit(1);
  }

  console.log('All performance and hosting budgets passed.');
}

main();
