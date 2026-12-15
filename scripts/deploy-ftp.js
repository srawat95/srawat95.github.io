/**
 * Diff-based FTP uploader for InfinityFree /htdocs using basic-ftp (v6+).
 * - Computes SHA-256 hashes of /dist and compares against .deploy-manifest.json
 * - Uploads only new/changed files and removes deleted remote files
 * - Saves the last N (default 3) build snapshots locally in .ftp-snapshots/ (NOT on
 *   InfinityFree /htdocs, preserving the 30,019 inode host ceiling)
 *
 * Usage:
 *   npm run deploy:ftp -- [--dry-run] [--rollback <snapshot-folder>]
 */
import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { Client } from 'basic-ftp';

const DIST_DIR = path.resolve('dist');
const SNAPSHOTS_DIR = path.resolve('.ftp-snapshots');
const MANIFEST_FILE = path.resolve('.deploy-manifest.json');
const KEEP_SNAPSHOTS = Number(process.env.FTP_ROLLBACK_KEEP || 3);

function walkLocal(dir, base = dir) {
  const out = new Map();
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      for (const [k, v] of walkLocal(full, base)) out.set(k, v);
    } else if (entry.isFile()) {
      const rel = path.relative(base, full).replace(/\\/g, '/');
      const hash = crypto.createHash('sha256').update(fs.readFileSync(full)).digest('hex');
      out.set(rel, { full, hash });
    }
  }
  return out;
}

function saveLocalSnapshot(sourceDir) {
  fs.mkdirSync(SNAPSHOTS_DIR, { recursive: true });
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const target = path.join(SNAPSHOTS_DIR, `dist-${stamp}`);
  fs.cpSync(sourceDir, target, { recursive: true });

  const all = fs
    .readdirSync(SNAPSHOTS_DIR)
    .filter((d) => d.startsWith('dist-'))
    .sort()
    .reverse();

  for (const old of all.slice(KEEP_SNAPSHOTS)) {
    fs.rmSync(path.join(SNAPSHOTS_DIR, old), { recursive: true, force: true });
  }
  console.log(`deploy-ftp: saved local rollback snapshot ${target} (retaining last ${KEEP_SNAPSHOTS}).`);
}

async function main() {
  const isDryRun = process.argv.includes('--dry-run');
  const includeLiveData =
    process.argv.includes('--include-live-data') || process.env.FTP_PRESERVE_LIVE_DATA === 'false';
  const rbIdx = process.argv.indexOf('--rollback');
  const sourceDir =
    rbIdx !== -1 && process.argv[rbIdx + 1]
      ? path.resolve(SNAPSHOTS_DIR, process.argv[rbIdx + 1])
      : DIST_DIR;

  if (!fs.existsSync(sourceDir)) {
    throw new Error(`Source directory not found: ${sourceDir}`);
  }

  const isServerProtected = (rel) =>
    rel === 'admin/config.php' ||
    rel.startsWith('admin/storage/') ||
    rel === 'admin/.setup-lock';

  const isPreservedLiveData = (rel) => {
    if (includeLiveData) return false;
    if (rel === 'data/assets-manifest.json' || rel === 'data/notes/.htaccess') return false;
    return rel.startsWith('data/');
  };

  const currentMap = walkLocal(sourceDir);
  const prevManifest = fs.existsSync(MANIFEST_FILE)
    ? JSON.parse(fs.readFileSync(MANIFEST_FILE, 'utf8'))
    : {};

  const toUpload = [];
  const toDelete = [];
  const preservedDataHashes = {};

  for (const [rel, info] of currentMap.entries()) {
    if (isServerProtected(rel)) continue;
    if (isPreservedLiveData(rel) && prevManifest[rel]) {
      preservedDataHashes[rel] = prevManifest[rel];
      continue;
    }
    if (prevManifest[rel] !== info.hash) {
      toUpload.push({ rel, ...info });
    }
  }
  for (const oldRel of Object.keys(prevManifest)) {
    if (isServerProtected(oldRel) || isPreservedLiveData(oldRel)) continue;
    if (!currentMap.has(oldRel)) {
      toDelete.push(oldRel);
    }
  }

  console.log(
    `deploy-ftp: ${toUpload.length} file(s) to upload, ${toDelete.length} file(s) to delete, ${Object.keys(preservedDataHashes).length} server data file(s) preserved (${currentMap.size} local total).`
  );

  if (isDryRun) {
    for (const f of toUpload) console.log(`  [UPLOAD] ${f.rel}`);
    for (const d of toDelete) console.log(`  [DELETE] ${d}`);
    return;
  }

  const host = process.env.FTP_HOST;
  const user = process.env.FTP_USER;
  const password = process.env.FTP_PASSWORD;
  const rawRemote = (process.env.FTP_REMOTE_DIR || '/htdocs').replace(/\/+$/, '');
  const remoteDir = rawRemote.startsWith('/') ? rawRemote : `/${rawRemote}`;

  if (!host || !user || !password) {
    throw new Error('Missing FTP_HOST, FTP_USER, or FTP_PASSWORD environment variables.');
  }

  const client = new Client(30_000);
  try {
    await client.access({ host, user, password, secure: false });
    await client.ensureDir(remoteDir);

    for (const item of toUpload) {
      const remotePath = `${remoteDir}/${item.rel}`;
      const remoteFolder = path.posix.dirname(remotePath);
      await client.ensureDir(remoteFolder);
      // Upload relative to CWD set by ensureDir(remoteFolder) for Pure-FTPd compatibility
      await client.uploadFrom(item.full, path.posix.basename(remotePath));
      console.log(`Uploaded: ${item.rel}`);
    }

    for (const delRel of toDelete) {
      const remotePath = `${remoteDir}/${delRel}`;
      await client.remove(remotePath).catch(() => {});
      console.log(`Removed: ${delRel}`);
    }

    const nextManifest = {
      ...Object.fromEntries(
        Array.from(currentMap.entries())
          .filter(([rel]) => !isServerProtected(rel))
          .map(([rel, info]) => [rel, info.hash])
      ),
      ...preservedDataHashes,
    };
    fs.writeFileSync(MANIFEST_FILE, JSON.stringify(nextManifest, null, 2) + '\n', 'utf8');
    if (rbIdx === -1) saveLocalSnapshot(sourceDir);
    console.log('deploy-ftp: deployment complete.');
  } finally {
    client.close();
  }
}

main().catch((err) => {
  console.error('deploy-ftp failed:', err.message);
  process.exit(1);
});
