/**
 * Accessible mobile-first numeric/integer keypad for NAT, numerical, and integer questions.
 */

const KEYS_DECIMAL = ['7', '8', '9', '⌫', '4', '5', '6', '-', '1', '2', '3', '.', '0', 'C'];
const KEYS_INTEGER = ['7', '8', '9', '⌫', '4', '5', '6', '-', '1', '2', '3', 'C', '0'];

/**
 * Mounts an accessible keypad linked to `inputEl`.
 * @param {HTMLElement} container
 * @param {HTMLInputElement} inputEl
 * @param {{ allowDecimal?: boolean, onChange?: (val: string) => void }} [opts]
 */
export function mountNatKeypad(container, inputEl, opts = {}) {
  const keys = opts.allowDecimal === false ? KEYS_INTEGER : KEYS_DECIMAL;
  const grid = document.createElement('div');
  grid.className = 'nat-keypad';
  grid.setAttribute('role', 'group');
  grid.setAttribute('aria-label', 'Numeric answer keypad');

  for (const key of keys) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.textContent = key;
    if (key === '⌫') btn.setAttribute('aria-label', 'Backspace');
    if (key === 'C') btn.setAttribute('aria-label', 'Clear answer');

    btn.addEventListener('click', () => {
      let val = inputEl.value;
      if (key === 'C') {
        val = '';
      } else if (key === '⌫') {
        val = val.slice(0, -1);
      } else if (key === '-') {
        val = val.startsWith('-') ? val.slice(1) : `-${val}`;
      } else if (key === '.') {
        if (!val.includes('.')) val = val === '' || val === '-' ? `${val}0.` : `${val}.`;
      } else {
        val += key;
      }
      inputEl.value = val;
      opts.onChange?.(val);
    });

    grid.appendChild(btn);
  }

  container.replaceChildren(grid);
}
