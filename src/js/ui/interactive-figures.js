/**
 * Lazy-loaded interactive STEM concept explorers for chapter notes.
 * Dynamically imported ONLY on pages containing [data-interactive-figure].
 */

const SVG_NS = 'http://www.w3.org/2000/svg';

function svgEl(tag, attrs = {}) {
  const el = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) {
    el.setAttribute(k, String(v));
  }
  return el;
}

/**
 * Interactive Projectile Motion Simulator (Speed u, Angle theta, Gravity g).
 * @param {HTMLElement} container
 */
function mountProjectileSim(container) {
  let u = 20;
  let deg = 45;
  let g = 10;
  let animTime = 0;
  let playing = false;
  let rafId = 0;
  let lastTs = 0;

  container.innerHTML = `
    <div class="interactive-lab__head">
      <strong>Interactive Projectile Motion Lab</strong>
      <div class="actions-row">
        <button type="button" class="btn btn--primary" id="proj-play">Play</button>
        <button type="button" class="btn" id="proj-reset">Reset</button>
      </div>
    </div>
    <div class="interactive-lab__controls">
      <label>Speed u: <span id="proj-u-val">20</span> m/s
        <input id="proj-u" type="range" min="10" max="40" step="1" value="20">
      </label>
      <label>Angle &theta;: <span id="proj-deg-val">45</span>&deg;
        <input id="proj-deg" type="range" min="15" max="80" step="1" value="45">
      </label>
      <label>Gravity g:
        <select id="proj-g">
          <option value="10" selected>10 m/s² (Exam std)</option>
          <option value="9.8">9.8 m/s² (Earth)</option>
          <option value="1.62">1.62 m/s² (Moon)</option>
        </select>
      </label>
    </div>
    <div class="interactive-lab__canvas">
      <svg id="proj-svg" viewBox="0 0 420 200" width="420" height="200" role="img" aria-label="Projectile trajectory simulation"></svg>
    </div>
    <div class="telemetry-row" id="proj-telemetry"></div>
  `;

  const svg = /** @type {SVGSVGElement} */ (container.querySelector('#proj-svg'));
  const telemetry = /** @type {HTMLElement} */ (container.querySelector('#proj-telemetry'));
  const playBtn = /** @type {HTMLButtonElement} */ (container.querySelector('#proj-play'));
  const resetBtn = /** @type {HTMLButtonElement} */ (container.querySelector('#proj-reset'));
  const uInput = /** @type {HTMLInputElement} */ (container.querySelector('#proj-u'));
  const degInput = /** @type {HTMLInputElement} */ (container.querySelector('#proj-deg'));
  const gSel = /** @type {HTMLSelectElement} */ (container.querySelector('#proj-g'));
  const uVal = /** @type {HTMLElement} */ (container.querySelector('#proj-u-val'));
  const degVal = /** @type {HTMLElement} */ (container.querySelector('#proj-deg-val'));

  function physics() {
    const rad = (deg * Math.PI) / 180;
    const ux = u * Math.cos(rad);
    const uy = u * Math.sin(rad);
    const T = (2 * uy) / g;
    const H = (uy * uy) / (2 * g);
    const R = ux * T;
    return { ux, uy, T, H, R };
  }

  function render() {
    const { ux, uy, T, H, R } = physics();
    // Keep view scale readable up to 160m range / 80m height, or auto-scale for Moon
    const maxWorldX = Math.max(170, R * 1.1);
    const maxWorldY = Math.max(85, H * 1.25);
    const originX = 28;
    const groundY = 175;
    const drawW = 370;
    const drawH = 150;
    const toSvgX = (wx) => originX + (wx / maxWorldX) * drawW;
    const toSvgY = (wy) => groundY - (wy / maxWorldY) * drawH;

    svg.innerHTML = '';
    svg.appendChild(
      svgEl('line', {
        x1: 14,
        y1: groundY,
        x2: 408,
        y2: groundY,
        stroke: 'currentColor',
        'stroke-opacity': '0.45',
        'stroke-width': 2,
      })
    );

    // Trajectory path
    const pts = [];
    const steps = 40;
    for (let i = 0; i <= steps; i += 1) {
      const t = (T * i) / steps;
      const wx = ux * t;
      const wy = uy * t - 0.5 * g * t * t;
      pts.push(`${i === 0 ? 'M' : 'L'} ${toSvgX(wx).toFixed(1)} ${toSvgY(wy).toFixed(1)}`);
    }
    svg.appendChild(
      svgEl('path', {
        d: pts.join(' '),
        fill: 'none',
        stroke: '#2563eb',
        'stroke-width': 2.5,
      })
    );

    // Peak height guide
    const peakX = toSvgX(R / 2);
    const peakY = toSvgY(H);
    svg.appendChild(
      svgEl('line', {
        x1: peakX,
        y1: peakY,
        x2: peakX,
        y2: groundY,
        stroke: '#0f766e',
        'stroke-dasharray': '4 3',
        'stroke-width': 1.5,
      })
    );

    // Animated particle dot
    const clampedT = Math.min(T, Math.max(0, animTime));
    const px = toSvgX(ux * clampedT);
    const py = toSvgY(Math.max(0, uy * clampedT - 0.5 * g * clampedT * clampedT));
    svg.appendChild(svgEl('circle', { cx: px, cy: py, r: 6, fill: '#dc2626' }));

    telemetry.innerHTML = `
      <span class="badge">Time T = ${T.toFixed(2)} s</span>
      <span class="badge">Max Height H = ${H.toFixed(2)} m</span>
      <span class="badge">Range R = ${R.toFixed(2)} m</span>
      <span class="badge">Top Speed = ${ux.toFixed(1)} m/s</span>
    `;
  }

  function stepFrame(ts) {
    if (!playing) return;
    if (!lastTs) lastTs = ts;
    const dt = (ts - lastTs) / 1000;
    lastTs = ts;
    const { T } = physics();
    animTime += dt;
    if (animTime >= T) {
      animTime = T;
      playing = false;
      playBtn.textContent = 'Replay';
    }
    render();
    if (playing) rafId = requestAnimationFrame(stepFrame);
  }

  playBtn.addEventListener('click', () => {
    const { T } = physics();
    if (animTime >= T) animTime = 0;
    playing = !playing;
    playBtn.textContent = playing ? 'Pause' : 'Play';
    lastTs = 0;
    if (playing) rafId = requestAnimationFrame(stepFrame);
  });

  resetBtn.addEventListener('click', () => {
    playing = false;
    cancelAnimationFrame(rafId);
    animTime = 0;
    playBtn.textContent = 'Play';
    render();
  });

  const onParam = () => {
    u = Number(uInput.value);
    deg = Number(degInput.value);
    g = Number(gSel.value);
    uVal.textContent = String(u);
    degVal.textContent = String(deg);
    animTime = 0;
    playing = false;
    playBtn.textContent = 'Play';
    render();
  };

  uInput.addEventListener('input', onParam);
  degInput.addEventListener('input', onParam);
  gSel.addEventListener('change', onParam);
  render();
}

const VSEPR_TABLE = {
  '2-0': { hyb: 'sp', geom: 'Linear', angle: '180°', polar: 'Symmetric (non-polar if identical ligands)', ex: 'BeCl₂, CO₂' },
  '3-0': { hyb: 'sp²', geom: 'Trigonal planar', angle: '120°', polar: 'Symmetric', ex: 'BF₃' },
  '2-1': { hyb: 'sp²', geom: 'Bent / V-shaped', angle: '< 120° (~119°)', polar: 'Polar (net dipole)', ex: 'SO₂' },
  '4-0': { hyb: 'sp³', geom: 'Tetrahedral', angle: '109.5°', polar: 'Symmetric', ex: 'CH₄' },
  '3-1': { hyb: 'sp³', geom: 'Trigonal pyramidal', angle: '< 109.5° (~107°)', polar: 'Polar (lone pair + N-H add)', ex: 'NH₃' },
  '2-2': { hyb: 'sp³', geom: 'Bent / V-shaped', angle: '~104.5°', polar: 'Strongly Polar', ex: 'H₂O' },
  '5-0': { hyb: 'sp³d', geom: 'Trigonal bipyramidal', angle: '90°, 120°', polar: 'Symmetric', ex: 'PCl₅' },
  '4-1': { hyb: 'sp³d', geom: 'See-saw', angle: '< 90°, < 120°', polar: 'Polar (equatorial LP)', ex: 'SF₄' },
  '3-2': { hyb: 'sp³d', geom: 'T-shaped', angle: '< 90° (~87.5°)', polar: 'Polar (2 eq. LPs)', ex: 'ClF₃' },
  '2-3': { hyb: 'sp³d', geom: 'Linear', angle: '180°', polar: 'Symmetric (3 eq. LPs cancel)', ex: 'ICl₂⁻, XeF₂' },
  '6-0': { hyb: 'sp³d²', geom: 'Octahedral', angle: '90°', polar: 'Symmetric', ex: 'SF₆' },
  '5-1': { hyb: 'sp³d²', geom: 'Square pyramidal', angle: '< 90°', polar: 'Polar', ex: 'BrF₅' },
  '4-2': { hyb: 'sp³d²', geom: 'Square planar', angle: '90°', polar: 'Symmetric (axial LPs cancel)', ex: 'XeF₄' },
};

/**
 * Interactive VSEPR Geometry & Hybridization Explorer.
 * @param {HTMLElement} container
 */
function mountVseprExplorer(container) {
  let bp = 4;
  let lp = 1;

  container.innerHTML = `
    <div class="interactive-lab__head">
      <strong>Interactive VSEPR Geometry Explorer</strong>
      <div class="actions-row" id="vsepr-presets">
        <button type="button" class="btn" data-bp="4" data-lp="0">CH₄</button>
        <button type="button" class="btn" data-bp="3" data-lp="1">NH₃</button>
        <button type="button" class="btn" data-bp="2" data-lp="2">H₂O</button>
        <button type="button" class="btn" data-bp="4" data-lp="1">SF₄</button>
        <button type="button" class="btn" data-bp="3" data-lp="2">ClF₃</button>
        <button type="button" class="btn" data-bp="2" data-lp="3">ICl₂⁻</button>
        <button type="button" class="btn" data-bp="4" data-lp="2">XeF₄</button>
      </div>
    </div>
    <div class="interactive-lab__controls">
      <label>Sigma Bond Pairs: <strong id="vsepr-bp-val">4</strong>
        <input id="vsepr-bp" type="range" min="2" max="6" step="1" value="4">
      </label>
      <label>Lone Pairs: <strong id="vsepr-lp-val">1</strong>
        <input id="vsepr-lp" type="range" min="0" max="3" step="1" value="1">
      </label>
    </div>
    <div class="interactive-lab__canvas">
      <svg id="vsepr-svg" viewBox="0 0 360 170" width="360" height="170" role="img" aria-label="VSEPR molecular shape schematic"></svg>
    </div>
    <div class="telemetry-row" id="vsepr-info"></div>
  `;

  const bpIn = /** @type {HTMLInputElement} */ (container.querySelector('#vsepr-bp'));
  const lpIn = /** @type {HTMLInputElement} */ (container.querySelector('#vsepr-lp'));
  const bpVal = /** @type {HTMLElement} */ (container.querySelector('#vsepr-bp-val'));
  const lpVal = /** @type {HTMLElement} */ (container.querySelector('#vsepr-lp-val'));
  const svg = /** @type {SVGSVGElement} */ (container.querySelector('#vsepr-svg'));
  const info = /** @type {HTMLElement} */ (container.querySelector('#vsepr-info'));

  function render() {
    // Clamp steric number <= 6 for standard VSEPR table
    if (bp + lp > 6) {
      lp = 6 - bp;
      lpIn.value = String(lp);
    }
    bpVal.textContent = String(bp);
    lpVal.textContent = String(lp);
    const sn = bp + lp;
    const entry = VSEPR_TABLE[`${bp}-${lp}`];

    svg.innerHTML = '';
    const cx = 180;
    const cy = 85;
    const r = 54;

    // Distribute bond pairs and lone pairs evenly on schematic circle
    for (let i = 0; i < sn; i += 1) {
      const ang = (i * 2 * Math.PI) / sn - Math.PI / 2;
      const x2 = cx + r * Math.cos(ang);
      const y2 = cy + r * Math.sin(ang);
      if (i < bp) {
        svg.appendChild(
          svgEl('line', { x1: cx, y1: cy, x2, y2, stroke: '#2563eb', 'stroke-width': 3 })
        );
        svg.appendChild(svgEl('circle', { cx: x2, cy: y2, r: 10, fill: '#0f766e' }));
        const t = svgEl('text', {
          x: x2,
          y: y2 + 4,
          'text-anchor': 'middle',
          fill: '#ffffff',
          'font-size': 10,
          'font-weight': 'bold',
        });
        t.textContent = 'X';
        svg.appendChild(t);
      } else {
        svg.appendChild(
          svgEl('line', {
            x1: cx,
            y1: cy,
            x2,
            y2,
            stroke: '#d97706',
            'stroke-width': 2,
            'stroke-dasharray': '3 3',
          })
        );
        svg.appendChild(
          svgEl('ellipse', {
            cx: x2,
            cy: y2,
            rx: 11,
            ry: 8,
            fill: '#fef3c7',
            stroke: '#d97706',
            'stroke-width': 1.5,
          })
        );
      }
    }

    svg.appendChild(svgEl('circle', { cx, cy, r: 14, fill: '#1d4ed8' }));
    const centralTxt = svgEl('text', {
      x: cx,
      y: cy + 4,
      'text-anchor': 'middle',
      fill: '#ffffff',
      'font-size': 12,
      'font-weight': 'bold',
    });
    centralTxt.textContent = 'A';
    svg.appendChild(centralTxt);

    if (!entry) {
      info.innerHTML = `<span class="badge badge--warn">SN = ${sn} (${bp} BP + ${lp} LP): uncommon combination</span>`;
      return;
    }

    info.innerHTML = `
      <span class="badge">Steric No: ${sn}</span>
      <span class="badge">Hybridization: ${entry.hyb}</span>
      <span class="badge badge--success">Shape: ${entry.geom}</span>
      <span class="badge">Angle: ${entry.angle}</span>
      <span class="badge">${entry.polar}</span>
      <span class="badge">Examples: ${entry.ex}</span>
    `;
  }

  container.querySelectorAll('#vsepr-presets button').forEach((btn) => {
    btn.addEventListener('click', () => {
      bp = Number(btn.getAttribute('data-bp'));
      lp = Number(btn.getAttribute('data-lp'));
      bpIn.value = String(bp);
      lpIn.value = String(lp);
      render();
    });
  });

  bpIn.addEventListener('input', () => {
    bp = Number(bpIn.value);
    render();
  });
  lpIn.addEventListener('input', () => {
    lp = Number(lpIn.value);
    render();
  });
  render();
}

export function initInteractiveFigures() {
  document.querySelectorAll('[data-interactive-figure]').forEach((el) => {
    const id = el.getAttribute('data-interactive-figure');
    if (id === 'projectile-sim') mountProjectileSim(/** @type {HTMLElement} */ (el));
    else if (id === 'vsepr-explorer') mountVseprExplorer(/** @type {HTMLElement} */ (el));
  });
}
