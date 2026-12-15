/**
 * Asset bundling, minification, and content-hashing pipeline using esbuild.
 * - Bundles JS ES modules with code-splitting so lazy Firebase & KaTeX chunks stay separate
 * - Bundles & minifies CSS files with content hashes for immutable long-term caching
 * - Outputs Service Worker (/dist/sw.js) unhashed at root scope
 * - Generates src/_data/assets.json so Eleventy templates reference exact hashed URLs
 */
import fs from 'node:fs';
import path from 'node:path';
import esbuild from 'esbuild';

const isProd = process.env.ELEVENTY_ENV === 'production';

const JS_ENTRYPOINTS = [
  'src/js/ui/app.js',
  'src/js/ui/practice-ui.js',
  'src/js/ui/profile-ui.js',
];

const CSS_ENTRYPOINTS = [
  'src/css/tokens.css',
  'src/css/base.css',
  'src/css/components.css',
  'src/css/practice.css',
  'src/css/print.css',
];

const SW_ENTRYPOINT = 'src/js/sw.js';
const MANIFEST_OUT = path.resolve('src/_data/assets.json');

/**
 * Filters entrypoints to files that currently exist on disk.
 * Ensures Phase 2 build pipeline runs cleanly while UI/CSS modules are added in Phases 4–6.
 * @param {string[]} list
 * @returns {string[]}
 */
function existingFiles(list) {
  return list.filter((relPath) => fs.existsSync(path.resolve(relPath)));
}

/**
 * Extracts logical-name -> public URL mappings from an esbuild metafile.
 * @param {import('esbuild').Metafile | undefined} metafile
 * @returns {Record<string, string>}
 */
function mapMetafileOutputs(metafile) {
  const map = {};
  if (!metafile) return map;

  for (const [outFile, info] of Object.entries(metafile.outputs)) {
    if (!info.entryPoint) continue;
    const logicalName = path.basename(info.entryPoint);
    const normalizedOut = outFile.replace(/\\/g, '/').replace(/^dist\//, '/');
    map[logicalName] = normalizedOut;
  }
  return map;
}

export async function buildAssets() {
  fs.mkdirSync(path.resolve('dist/assets'), { recursive: true });
  fs.mkdirSync(path.dirname(MANIFEST_OUT), { recursive: true });

  const jsEntries = existingFiles(JS_ENTRYPOINTS);
  const cssEntries = existingFiles(CSS_ENTRYPOINTS);
  const hasSw = fs.existsSync(path.resolve(SW_ENTRYPOINT));

  /** @type {Record<string, string>} */
  const assetMap = {};

  if (jsEntries.length > 0) {
    // Keep [hash] in chunkNames even in dev so multiple code-split chunks never collide on chunk.js
    const chunksDir = path.resolve('dist/assets/chunks');
    if (!isProd && fs.existsSync(chunksDir)) {
      fs.rmSync(chunksDir, { recursive: true, force: true });
    }
    const jsResult = await esbuild.build({
      entryPoints: jsEntries,
      outdir: 'dist/assets',
      entryNames: isProd ? '[name].[hash]' : '[name]',
      chunkNames: 'chunks/[name].[hash]',
      bundle: true,
      splitting: true,
      format: 'esm',
      target: ['es2020', 'chrome88', 'safari14.1'],
      minify: isProd,
      sourcemap: !isProd,
      metafile: true,
      logLevel: 'info',
    });
    Object.assign(assetMap, mapMetafileOutputs(jsResult.metafile));

    // Walk static (non-dynamic) imports ONLY from true JS_ENTRYPOINTS so check-budgets.js
    // excludes dynamic-import root chunks (KaTeX, mhchem, Firebase, Virtual Calc, Interactive Figures).
    const trueEntries = new Set(jsEntries.map((p) => p.replace(/\\/g, '/')));
    const outputs = jsResult.metafile.outputs;
    const coreReachable = new Set();
    const queue = Object.entries(outputs)
      .filter(([, info]) => Boolean(info.entryPoint && trueEntries.has(info.entryPoint.replace(/\\/g, '/'))))
      .map(([outFile]) => outFile);

    while (queue.length > 0) {
      const curr = queue.shift();
      if (!curr || coreReachable.has(curr)) continue;
      coreReachable.add(curr);
      for (const imp of outputs[curr]?.imports || []) {
        if (imp.kind !== 'dynamic-import' && outputs[imp.path] && !coreReachable.has(imp.path)) {
          queue.push(imp.path);
        }
      }
    }
    assetMap.__coreJs = Array.from(coreReachable).map((p) => p.replace(/\\/g, '/'));
  } else {
    console.log('build-assets: no JS entrypoints present yet (added in Phases 4–6).');
  }

  if (cssEntries.length > 0) {
    const cssResult = await esbuild.build({
      entryPoints: cssEntries,
      outdir: 'dist/assets',
      entryNames: isProd ? '[name].[hash]' : '[name]',
      bundle: true,
      minify: isProd,
      sourcemap: !isProd,
      metafile: true,
      logLevel: 'info',
    });
    Object.assign(assetMap, mapMetafileOutputs(cssResult.metafile));
  } else {
    console.log('build-assets: no CSS entrypoints present yet (added in Phase 4).');
  }

  if (hasSw) {
    await esbuild.build({
      entryPoints: [SW_ENTRYPOINT],
      outfile: 'dist/sw.js',
      bundle: true,
      format: 'iife',
      target: ['es2020'],
      minify: isProd,
      sourcemap: !isProd,
      logLevel: 'info',
    });
    assetMap['sw.js'] = '/sw.js';
  }

  fs.writeFileSync(MANIFEST_OUT, JSON.stringify(assetMap, null, 2) + '\n', 'utf8');
  console.log(`build-assets: wrote ${Object.keys(assetMap).length} entries to src/_data/assets.json`);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  buildAssets().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
