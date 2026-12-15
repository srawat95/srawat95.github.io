/**
 * Eleventy v3 Configuration (ESM) for Shivam Explains.
 * - Pre-renders KaTeX + mhchem at build time (htmlAndMathml for screen-reader MathML)
 * - Excludes status != 'published' notes in production builds
 * - Copies self-hosted KaTeX fonts (woff2 only to minimize InfinityFree inode usage)
 * - Registers educational shortcodes (callout, formula, example, solution, video)
 */
import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import katex from 'katex';
import 'katex/contrib/mhchem';
import markdownIt from 'markdown-it';
import markdownItAnchor from 'markdown-it-anchor';
import { createLocalAdminMiddleware } from './scripts/local-admin-middleware.js';

const isProd = process.env.ELEVENTY_ENV === 'production';

/**
 * Lightweight, zero-dependency markdown-it plugin for KaTeX inline ($...$) and block ($$...$$).
 * Produces both visual HTML and accessible MathML at build time.
 * @param {import('markdown-it')} md
 */
function markdownItKatexPlugin(md) {
  function isEscaped(src, pos) {
    let backslashes = 0;
    for (let i = pos - 1; i >= 0 && src.charCodeAt(i) === 0x5c; i -= 1) {
      backslashes += 1;
    }
    return backslashes % 2 === 1;
  }

  function renderMath(tex, displayMode) {
    return katex.renderToString(tex, {
      displayMode,
      output: 'htmlAndMathml',
      throwOnError: isProd,
      strict: 'warn',
      trust: false,
    });
  }

  // Inline math: $...$
  md.inline.ruler.after('escape', 'math_inline', (state, silent) => {
    if (state.src.charCodeAt(state.pos) !== 0x24 /* $ */) return false;
    if (state.src.charCodeAt(state.pos + 1) === 0x24) return false; // let block handle $$
    if (isEscaped(state.src, state.pos)) return false;

    let match = state.pos + 1;
    while (match < state.posMax) {
      if (state.src.charCodeAt(match) === 0x24 && !isEscaped(state.src, match)) {
        break;
      }
      if (state.src.charCodeAt(match) === 0x0a) return false; // no multiline single-$
      match += 1;
    }
    if (match >= state.posMax || match === state.pos + 1) return false;

    const content = state.src.slice(state.pos + 1, match);
    if (!silent) {
      const token = state.push('math_inline', 'math', 0);
      token.markup = '$';
      token.content = content;
    }
    state.pos = match + 1;
    return true;
  });

  // Block math: $$...$$
  md.block.ruler.after(
    'blockquote',
    'math_block',
    (state, startLine, endLine, silent) => {
      const startPos = state.bMarks[startLine] + state.tShift[startLine];
      const maxPos = state.eMarks[startLine];
      if (startPos + 2 > maxPos) return false;
      if (state.src.slice(startPos, startPos + 2) !== '$$') return false;

      if (silent) return true;

      let nextLine = startLine;
      let foundClose = false;
      let contentLines = [];

      // Single-line $$ ... $$
      const firstLineRest = state.src.slice(startPos + 2, maxPos).trim();
      if (firstLineRest.endsWith('$$') && firstLineRest.length > 2) {
        contentLines.push(firstLineRest.slice(0, -2).trim());
        foundClose = true;
      } else {
        if (firstLineRest) contentLines.push(firstLineRest);
        while (nextLine + 1 < endLine) {
          nextLine += 1;
          const lineStart = state.bMarks[nextLine] + state.tShift[nextLine];
          const lineEnd = state.eMarks[nextLine];
          const lineText = state.src.slice(lineStart, lineEnd);
          const closeIdx = lineText.indexOf('$$');
          if (closeIdx !== -1) {
            const before = lineText.slice(0, closeIdx).trim();
            if (before) contentLines.push(before);
            foundClose = true;
            break;
          }
          contentLines.push(lineText);
        }
      }

      if (!foundClose) return false;

      state.line = nextLine + 1;
      const token = state.push('math_block', 'math', 0);
      token.block = true;
      token.content = contentLines.join('\n').trim();
      token.map = [startLine, state.line];
      token.markup = '$$';
      return true;
    },
    { alt: ['paragraph', 'reference', 'blockquote', 'list'] }
  );

  md.renderer.rules.math_inline = (tokens, idx) => renderMath(tokens[idx].content, false);
  md.renderer.rules.math_block = (tokens, idx) =>
    `<div class="math-scroll" role="region" aria-label="Equation">${renderMath(tokens[idx].content, true)}</div>\n`;
}

/**
 * Escapes HTML special characters for safe attribute/text rendering in shortcodes.
 * @param {string} str
 * @returns {string}
 */
function escapeHtml(str) {
  return String(str ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

export default function (eleventyConfig) {
  // Ignore PHP sources from Eleventy template compilation (copied via passthrough below)
  eleventyConfig.ignores.add('src/php/**');

  // Localhost-only Admin & Site Check UI during `npm run dev` (never active in production builds)
  if (!isProd && process.env.DISABLE_LOCAL_ADMIN !== 'true') {
    eleventyConfig.setServerOptions({
      middleware: [createLocalAdminMiddleware()],
    });
  }

  // Markdown engine with KaTeX + mhchem + accessible heading anchors
  const md = markdownIt({
    html: true,
    breaks: false,
    linkify: true,
    typographer: true,
  })
    .use(markdownItAnchor, {
      slugify: (s) =>
        String(s)
          .trim()
          .toLowerCase()
          .replace(/&/g, '')
          .replace(/[^\p{L}\p{N}]+/gu, '-')
          .replace(/^-+|-+$/g, ''),
      permalink: markdownItAnchor.permalink.headerLink({
        safariReaderFix: true,
      }),
      level: [2, 3],
    })
    .use(markdownItKatexPlugin);

  eleventyConfig.setLibrary('md', md);

  // Passthrough static assets (only WOFF2 fonts copied from KaTeX to limit file count)
  eleventyConfig.addPassthroughCopy({ 'src/static': '.' });
  eleventyConfig.addPassthroughCopy({ 'src/img': 'img' });
  eleventyConfig.addPassthroughCopy({ 'src/fonts': 'fonts' });
  eleventyConfig.addPassthroughCopy({
    'node_modules/katex/dist/katex.min.css': 'assets/katex/katex.min.css',
  });
  eleventyConfig.addPassthroughCopy({
    'node_modules/katex/dist/fonts/*.woff2': 'assets/katex/fonts',
  });

  // Public runtime JSON data (schemas intentionally omitted from /dist)
  eleventyConfig.addPassthroughCopy({ 'data/exams': 'data/exams' });
  eleventyConfig.addPassthroughCopy({ 'data/questions': 'data/questions' });
  eleventyConfig.addPassthroughCopy({ 'data/solutions': 'data/solutions' });
  eleventyConfig.addPassthroughCopy({ 'data/taxonomy.json': 'data/taxonomy.json' });
  eleventyConfig.addPassthroughCopy({ 'data/manifest.json': 'data/manifest.json' });
  eleventyConfig.addPassthroughCopy({ 'data/redirects.json': 'data/redirects.json' });

  // Hashed asset manifest & PHP Admin + dynamic Apache fallback viewers
  eleventyConfig.addPassthroughCopy({ 'src/_data/assets.json': 'data/assets-manifest.json' });
  eleventyConfig.addPassthroughCopy({ 'src/php/admin': 'admin' });
  eleventyConfig.addPassthroughCopy({ 'src/php/data-notes': 'data/notes' });
  eleventyConfig.addPassthroughCopy({ 'src/php/inc-site-shell.php': 'inc-site-shell.php' });
  eleventyConfig.addPassthroughCopy({ 'src/php/notes-viewer.php': 'notes-viewer.php' });
  eleventyConfig.addPassthroughCopy({ 'src/php/practice-viewer.php': 'practice-viewer.php' });
  eleventyConfig.addPassthroughCopy({ 'src/php/roadmaps-viewer.php': 'roadmaps-viewer.php' });
  eleventyConfig.addPassthroughCopy({ 'src/php/exam-viewer.php': 'exam-viewer.php' });

  // Watch targets for dev rebuilds
  eleventyConfig.addWatchTarget('./src/css/');
  eleventyConfig.addWatchTarget('./src/js/');
  eleventyConfig.addWatchTarget('./data/');

  // Collections: published notes (or all notes in local dev)
  eleventyConfig.addCollection('notes', (collectionApi) => {
    return collectionApi.getFilteredByGlob('src/content/notes/**/*.md').filter((item) => {
      if (!isProd) return true;
      return item.data.status === 'published';
    });
  });

  eleventyConfig.addCollection('authors', (collectionApi) => {
    return collectionApi.getFilteredByGlob('src/content/authors/*.md');
  });

  // Filters
  eleventyConfig.addFilter('readingTime', (content) => {
    if (!content) return 1;
    const text = String(content).replace(/<[^>]+>/g, ' ');
    const words = text.trim().split(/\s+/).filter(Boolean).length;
    return Math.max(1, Math.ceil(words / 180));
  });

  eleventyConfig.addFilter('isoDate', (dateInput) => {
    if (!dateInput) return '';
    return new Date(dateInput).toISOString().split('T')[0];
  });

  eleventyConfig.addFilter('readableDate', (dateInput) => {
    if (!dateInput) return '';
    return new Date(dateInput).toLocaleDateString('en-IN', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    });
  });

  eleventyConfig.addFilter('jsonStringify', (value) => JSON.stringify(value));

  eleventyConfig.addFilter('renderMd', (text) => {
    if (!text) return '';
    return md.render(String(text));
  });

  eleventyConfig.addFilter('renderMdInline', (text) => {
    if (!text) return '';
    return md.renderInline(String(text));
  });

  eleventyConfig.addFilter('extractToc', (html) => {
    if (!html) return [];
    const items = [];
    const regex = /<h([23])\s+id="([^"]+)"[^>]*>([\s\S]*?)<\/h\1>/gi;
    let match;
    while ((match = regex.exec(html)) !== null) {
      const text = match[3].replace(/<[^>]+>/g, '').trim();
      items.push({ level: Number(match[1]), id: match[2], text });
    }
    return items;
  });

  // Paired educational shortcodes
  const calloutTypes = {
    note: { label: 'Note', role: 'note' },
    warning: { label: 'Common Mistake / Warning', role: 'note' },
    formula: { label: 'Key Formula', role: 'region' },
    trick: { label: 'Exam Trick', role: 'note' },
    definition: { label: 'Definition', role: 'note' },
    theorem: { label: 'Theorem', role: 'region' },
    example: { label: 'Worked Example', role: 'region' },
  };

  for (const [name, meta] of Object.entries(calloutTypes)) {
    eleventyConfig.addPairedShortcode(name, (content, title) => {
      const heading = escapeHtml(title || meta.label);
      const rendered = md.render(content);
      return `<aside class="callout callout--${name}" role="${meta.role}" aria-label="${heading}">
  <p class="callout__title">${heading}</p>
  <div class="callout__body">${rendered}</div>
</aside>`;
    });
  }

  eleventyConfig.addPairedShortcode('solution', (content, label = 'Show Solution') => {
    const rendered = md.render(content);
    return `<details class="collapsible-solution">
  <summary>${escapeHtml(label)}</summary>
  <div class="collapsible-solution__body">${rendered}</div>
</details>`;
  });

  // Privacy-friendly click-to-load video embed (loads zero YouTube JS until clicked)
  eleventyConfig.addShortcode('videoEmbed', (videoId, title = 'Concept Video') => {
    const safeId = escapeHtml(videoId);
    const safeTitle = escapeHtml(title);
    return `<div class="video-facade" data-video-id="${safeId}" data-video-title="${safeTitle}">
  <button type="button" class="video-facade__btn" aria-label="Load video: ${safeTitle}">
    <span>▶ Load Video: ${safeTitle}</span>
    <small>Click to load external player (uses extra data)</small>
  </button>
</div>`;
  });

  // Lazy-loaded interactive STEM figure / simulator shortcode
  eleventyConfig.addShortcode('interactive', (figureId, title = 'Interactive Explorer') => {
    const safeId = escapeHtml(figureId);
    const safeTitle = escapeHtml(title);
    return `<section class="interactive-lab no-print" data-interactive-figure="${safeId}" aria-label="${safeTitle}">
  <div class="interactive-lab__head">
    <strong>${safeTitle}</strong>
    <span class="badge">Interactive Lab</span>
  </div>
  <p style="margin: 0; color: var(--text-muted); font-size: 0.9rem;">Loading interactive visualization...</p>
</section>`;
  });

  // Helper to resolve hashed asset path from src/_data/assets.json
  eleventyConfig.addShortcode('assetUrl', (logicalName) => {
    const manifestPath = path.resolve('src/_data/assets.json');
    if (!fs.existsSync(manifestPath)) return `/assets/${logicalName}`;
    const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
    return manifest[logicalName] || `/assets/${logicalName}`;
  });

  return {
    dir: {
      input: 'src',
      includes: '_includes',
      layouts: '_includes/layouts',
      data: '_data',
      output: 'dist',
    },
    templateFormats: ['njk', 'md', 'html'],
    markdownTemplateEngine: 'njk',
    htmlTemplateEngine: 'njk',
  };
}
