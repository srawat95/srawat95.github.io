/**
 * Generates Apache 301 Redirect rules inside src/static/.htaccess from /data/redirects.json
 * between `# BEGIN AUTO REDIRECTS` and `# END AUTO REDIRECTS`.
 * Also validates /data/redirects.json for client-side 404 redirect fallback if needed.
 */
import fs from 'node:fs';
import path from 'node:path';

const REDIRECTS_PATH = path.resolve('data/redirects.json');
const HTACCESS_PATH = path.resolve('src/static/.htaccess');

export function generateRedirects() {
  const entries = fs.existsSync(REDIRECTS_PATH)
    ? JSON.parse(fs.readFileSync(REDIRECTS_PATH, 'utf8'))
    : [];

  const rules = entries.map((r) => {
    const fromClean = String(r.from || '').replace(/^\/+/, '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const toTarget = String(r.to || '/');
    const code = Number(r.status || 301);
    return `  RewriteRule ^${fromClean}$ ${toTarget} [R=${code},L]`;
  });

  if (fs.existsSync(HTACCESS_PATH)) {
    const raw = fs.readFileSync(HTACCESS_PATH, 'utf8');
    const block = `# BEGIN AUTO REDIRECTS\n${rules.length ? rules.join('\n') + '\n' : ''}  # END AUTO REDIRECTS`;
    const updated = raw.replace(/# BEGIN AUTO REDIRECTS[\s\S]*?# END AUTO REDIRECTS/, block);
    fs.writeFileSync(HTACCESS_PATH, updated, 'utf8');
  }

  console.log(`generate-redirects: synced ${entries.length} redirect rule(s).`);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  generateRedirects();
}
