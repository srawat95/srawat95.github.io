/**
 * Lazy-loaded GATE-style virtual scientific calculator.
 * Uses a safe recursive-descent expression parser (no eval / new Function)
 * so strict CSP headers remain intact.
 */

/**
 * Evaluates a mathematical expression string safely.
 * Supports +, -, *, /, ^, parentheses, pi, e, sin, cos, tan, ln, log, sqrt.
 * @param {string} expr
 * @returns {number}
 */
export function evaluateMathExpression(expr) {
  const tokens = [];
  const src = String(expr).replace(/\s+/g, '');
  let i = 0;

  while (i < src.length) {
    const ch = src[i];
    if (/[0-9.]/.test(ch)) {
      let num = '';
      while (i < src.length && /[0-9.]/.test(src[i])) {
        num += src[i];
        i += 1;
      }
      const parsed = Number(num);
      if (!Number.isFinite(parsed)) throw new Error('Invalid number');
      tokens.push({ type: 'num', value: parsed });
      continue;
    }
    if (/[a-zA-Z]/.test(ch)) {
      let ident = '';
      while (i < src.length && /[a-zA-Z0-9]/.test(src[i])) {
        ident += src[i];
        i += 1;
      }
      if (ident === 'pi') tokens.push({ type: 'num', value: Math.PI });
      else if (ident === 'e') tokens.push({ type: 'num', value: Math.E });
      else tokens.push({ type: 'fn', value: ident });
      continue;
    }
    if ('+-*/^()'.includes(ch)) {
      tokens.push({ type: 'op', value: ch });
      i += 1;
      continue;
    }
    throw new Error(`Unexpected character "${ch}"`);
  }

  let pos = 0;
  const peek = () => tokens[pos];
  const consume = () => tokens[pos++];

  function parseExpr() {
    let left = parseTerm();
    while (peek()?.type === 'op' && (peek().value === '+' || peek().value === '-')) {
      const op = consume().value;
      const right = parseTerm();
      left = op === '+' ? left + right : left - right;
    }
    return left;
  }

  function parseTerm() {
    let left = parsePower();
    while (peek()?.type === 'op' && (peek().value === '*' || peek().value === '/')) {
      const op = consume().value;
      const right = parsePower();
      if (op === '/' && right === 0) throw new Error('Division by zero');
      left = op === '*' ? left * right : left / right;
    }
    return left;
  }

  function parsePower() {
    const base = parseUnary();
    if (peek()?.type === 'op' && peek().value === '^') {
      consume();
      const exp = parsePower();
      return Math.pow(base, exp);
    }
    return base;
  }

  function parseUnary() {
    if (peek()?.type === 'op' && peek().value === '-') {
      consume();
      return -parseUnary();
    }
    if (peek()?.type === 'op' && peek().value === '+') {
      consume();
      return parseUnary();
    }
    return parsePrimary();
  }

  function parsePrimary() {
    const tok = peek();
    if (!tok) throw new Error('Unexpected end of expression');
    if (tok.type === 'num') {
      consume();
      return tok.value;
    }
    if (tok.type === 'fn') {
      consume();
      if (peek()?.value !== '(') throw new Error(`Expected '(' after ${tok.value}`);
      consume();
      const arg = parseExpr();
      if (peek()?.value !== ')') throw new Error('Missing closing parenthesis');
      consume();
      switch (tok.value) {
        case 'sin':
          return Math.sin(arg);
        case 'cos':
          return Math.cos(arg);
        case 'tan':
          return Math.tan(arg);
        case 'ln':
          return Math.log(arg);
        case 'log':
          return Math.log10(arg);
        case 'sqrt':
          return Math.sqrt(arg);
        default:
          throw new Error(`Unknown function "${tok.value}"`);
      }
    }
    if (tok.type === 'op' && tok.value === '(') {
      consume();
      const val = parseExpr();
      if (peek()?.value !== ')') throw new Error('Missing closing parenthesis');
      consume();
      return val;
    }
    throw new Error('Syntax error');
  }

  const result = parseExpr();
  if (pos < tokens.length) throw new Error('Unexpected trailing tokens');
  return result;
}

/**
 * Opens an accessible GATE-style calculator dialog.
 */
export function openVirtualCalculator() {
  let dialog = /** @type {HTMLDialogElement | null} */ (document.getElementById('virtual-calc-dialog'));
  if (!dialog) {
    dialog = document.createElement('dialog');
    dialog.id = 'virtual-calc-dialog';
    dialog.className = 'se-dialog';
    dialog.setAttribute('aria-labelledby', 'vcalc-title');
    dialog.innerHTML = `
      <div class="actions-row" style="justify-content: space-between; margin-bottom: 0.5rem;">
        <h2 id="vcalc-title" style="margin: 0;">Scientific Calculator (Radians)</h2>
        <button type="button" class="icon-btn" id="vcalc-close" aria-label="Close calculator">✕</button>
      </div>
      <label for="vcalc-input" class="sr-only">Expression</label>
      <input id="vcalc-input" type="text" style="width: 100%; font-family: var(--font-mono);" placeholder="e.g. sqrt(25) + log(100)">
      <p id="vcalc-out" aria-live="polite" style="font-weight: 800; font-family: var(--font-mono); margin: 0.5rem 0;">= 0</p>
      <div class="nat-keypad" style="max-width: 100%; grid-template-columns: repeat(4, 1fr);">
        <button type="button" data-ins="sin(">sin</button>
        <button type="button" data-ins="cos(">cos</button>
        <button type="button" data-ins="tan(">tan</button>
        <button type="button" data-ins="sqrt(">√</button>
        <button type="button" data-ins="ln(">ln</button>
        <button type="button" data-ins="log(">log10</button>
        <button type="button" data-ins="pi">π</button>
        <button type="button" data-ins="^">x^y</button>
        <button type="button" data-ins="(">(</button>
        <button type="button" data-ins=")">)</button>
        <button type="button" data-act="clear">AC</button>
        <button type="button" data-act="eval" class="btn--primary">=</button>
      </div>
    `;
    document.body.appendChild(dialog);

    const input = /** @type {HTMLInputElement} */ (dialog.querySelector('#vcalc-input'));
    const out = /** @type {HTMLElement} */ (dialog.querySelector('#vcalc-out'));
    dialog.querySelector('#vcalc-close')?.addEventListener('click', () => dialog?.close());

    const runEval = () => {
      try {
        const val = evaluateMathExpression(input.value || '0');
        out.textContent = `= ${Number(val.toPrecision(10))}`;
      } catch (err) {
        out.textContent = `Error: ${err.message}`;
      }
    };

    dialog.querySelectorAll('button[data-ins]').forEach((b) => {
      b.addEventListener('click', () => {
        input.value += b.getAttribute('data-ins') || '';
        input.focus();
      });
    });
    dialog.querySelector('[data-act="clear"]')?.addEventListener('click', () => {
      input.value = '';
      out.textContent = '= 0';
    });
    dialog.querySelector('[data-act="eval"]')?.addEventListener('click', runEval);
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        runEval();
      }
    });
  }
  dialog.showModal();
}
