/**
 * Local development orchestrator.
 * Builds initial assets, watches src/js & src/css for changes, and starts Eleventy --serve
 * (which includes draft/review notes because ELEVENTY_ENV is not 'production').
 */
import fs from 'node:fs';
import { spawn } from 'node:child_process';
import { buildAssets } from './build-assets.js';

async function startDev() {
  await buildAssets();

  let rebuildTimer = null;
  for (const dir of ['src/js', 'src/css']) {
    if (!fs.existsSync(dir)) continue;
    fs.watch(dir, { recursive: true }, () => {
      clearTimeout(rebuildTimer);
      rebuildTimer = setTimeout(() => {
        buildAssets().catch((err) => console.error('Asset rebuild error:', err));
      }, 150);
    });
  }

  const eleventy = spawn('npx', ['@11ty/eleventy', '--serve', '--port=8080'], {
    stdio: 'inherit',
    env: { ...process.env, ELEVENTY_ENV: 'local' },
  });

  eleventy.on('exit', (code) => process.exit(code ?? 0));
}

startDev().catch((err) => {
  console.error(err);
  process.exit(1);
});
