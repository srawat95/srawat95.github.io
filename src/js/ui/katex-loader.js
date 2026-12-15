/**
 * Lazy KaTeX + mhchem renderer for dynamic client-rendered questions & solutions.
 * Kept isolated so esbuild places KaTeX into a separate dynamic chunk excluded from
 * the initial page JS budget and only downloaded when dynamic math is displayed.
 */

let katexInstance = null;

async function ensureKatex() {
  if (!katexInstance) {
    const mod = await import('katex');
    await import('katex/contrib/mhchem');
    katexInstance = mod.default || mod;
  }
  return katexInstance;
}

function escapeHtml(str) {
  return String(str ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;');
}

function formatPlainTextSegment(str) {
  return escapeHtml(str)
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
    .replace(/\n/g, '<br>');
}

/**
 * Renders Markdown-lite + KaTeX ($...$ / $$...$$) safely into an HTML string.
 * Tokenizes math segments first so KaTeX HTML/MathML is never corrupted by
 * downstream newline or inline regex passes.
 * @param {string} rawText
 * @returns {Promise<string>}
 */
export async function renderMathRichText(rawText) {
  const text = String(rawText ?? '');
  if (!text.includes('$')) {
    return formatPlainTextSegment(text);
  }

  const katex = await ensureKatex();
  const mathRegex = /\$\$([\s\S]+?)\$\$|(?<!\\)\$([^$\n]+?)(?<!\\)\$/g;
  const parts = [];
  let lastIndex = 0;
  let match;

  while ((match = mathRegex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      parts.push(formatPlainTextSegment(text.slice(lastIndex, match.index)));
    }
    const isBlock = match[1] !== undefined;
    const expr = (isBlock ? match[1] : match[2]).trim();
    try {
      const rendered = katex.renderToString(expr, {
        displayMode: isBlock,
        output: 'htmlAndMathml',
        throwOnError: false,
      });
      parts.push(isBlock ? `<div class="math-scroll">${rendered}</div>` : rendered);
    } catch {
      parts.push(`<code>${escapeHtml(match[0])}</code>`);
    }
    lastIndex = match.index + match[0].length;
  }

  if (lastIndex < text.length) {
    parts.push(formatPlainTextSegment(text.slice(lastIndex)));
  }

  return parts.join('');
}

/**
 * Progressively renders inline ($...$) and block ($$...$$) LaTeX inside an
 * existing DOM container while skipping code/pre/katex subtrees.
 * Used by PHP dynamic note fallback pages and Admin live previews.
 * @param {HTMLElement} rootEl
 */
export async function renderMathInDom(rootEl) {
  if (!rootEl || !rootEl.textContent?.includes('$')) return;
  const katex = await ensureKatex();
  const walker = document.createTreeWalker(rootEl, NodeFilter.SHOW_TEXT);
  const nodes = [];
  let node;
  while ((node = walker.nextNode())) {
    const p = node.parentElement;
    if (!p) continue;
    if (p.closest('code, pre, script, style, textarea, .katex, .no-math')) continue;
    if (node.nodeValue && node.nodeValue.includes('$')) nodes.push(node);
  }

  const mathRegex = /\$\$([\s\S]+?)\$\$|(?<!\\)\$([^$\n]+?)(?<!\\)\$/g;
  for (const textNode of nodes) {
    const text = textNode.nodeValue || '';
    mathRegex.lastIndex = 0;
    if (!mathRegex.test(text)) continue;
    mathRegex.lastIndex = 0;

    const frag = document.createDocumentFragment();
    let last = 0;
    let m;
    while ((m = mathRegex.exec(text)) !== null) {
      if (m.index > last) {
        frag.appendChild(document.createTextNode(text.slice(last, m.index)));
      }
      const isBlock = m[1] !== undefined;
      const expr = (isBlock ? m[1] : m[2]).trim();
      const span = document.createElement(isBlock ? 'div' : 'span');
      if (isBlock) span.className = 'math-scroll';
      try {
        span.innerHTML = katex.renderToString(expr, {
          displayMode: isBlock,
          output: 'htmlAndMathml',
          throwOnError: false,
        });
      } catch {
        span.textContent = m[0];
      }
      frag.appendChild(span);
      last = m.index + m[0].length;
    }
    if (last < text.length) {
      frag.appendChild(document.createTextNode(text.slice(last)));
    }
    textNode.parentNode?.replaceChild(frag, textNode);
  }
}
