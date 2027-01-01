// node sim/cam-sim.mjs [path/to/archived-content.js]
// Exercise the shipped controller, including random skips/jitter, guards and selection.
// controller-sim.mjs is a historical replica; it is not the controller under test here.
import { readFileSync } from 'node:fs';
import { Script } from 'node:vm';

const source = readFileSync(process.argv[2] ?? new URL('../content.js', import.meta.url), 'utf8');
const controller = new Script(source, { filename: 'content.js' });
const width = 762, height = 428;
// Tangent-plane approximation at the crosshair, per BRIEF-control (default sensitivity 3).
const pxPerCount = (height / 2) / Math.tan(19 * Math.PI / 180) / 240;
const rect = (left, top, width, height) => ({ left, top, width, height, right: left + width, bottom: top + height });
const canvas = {
  offsetWidth: width, offsetHeight: height, clientWidth: width, clientHeight: height,
  getBoundingClientRect: () => rect(0, 0, width, height),
};
const div = () => ({ style: {}, appendChild() {}, getBoundingClientRect: () => rect(0, 0, 100, 100) });
const modes = {
  static: () => [160, 80],
  strafe: t => [50 * t, 90],                    // initially centered on the moving axis
  flee: t => [120 + 32 * t, 90 + 24 * t],      // radial, 40 px/s
  restart: t => [36, 48].map(v => v * Math.max(0, t - 1)), // starts moving after sign lock
};

function run(mode, k, hz, seed) {
  const mx = seed & 1 ? 1 : -1, my = seed & 2 ? 1 : -1;
  let state = Math.imul(seed, 0x9e3779b9) >>> 0;
  const math = Object.create(Math);
  math.random = () => {
    state ^= state << 13; state ^= state >>> 17; state ^= state << 5;
    return (state >>> 0) / 2 ** 32;
  };
  let tick, now, x, y, goalX = 0, goalY = 0, camX = 0, camY = 0;
  const tag = { getBoundingClientRect: () => rect(width / 2 + x - 10, height / 2 + y - 55, 20, 15) };
  const window = {
    dispatchEvent(e) {
      goalX += e.movementX * pxPerCount;
      goalY += e.movementY * pxPerCount;
    },
  };
  controller.runInNewContext({
    window, innerWidth: width, innerHeight: height, Math: math,
    document: { body: div(), createElement: div, querySelectorAll: q => q === 'canvas' ? [canvas] : [tag] },
    getComputedStyle: () => ({ visibility: 'visible', opacity: '1' }),
    addEventListener() {}, requestAnimationFrame(fn) { tick = fn; }, performance: { now: () => now },
    localStorage: { getItem: () => '3' },
    MouseEvent: class {
      constructor(type, e) {
        this.type = type;
        this.movementX = Math.trunc(e.movementX);
        this.movementY = Math.trunc(e.movementY);
      }
    },
  });
  const hook = window.__sdgwAim;
  hook.press(true);
  const [x0, y0] = modes[mode](0), size2 = x0 ** 2 + y0 ** 2;
  const xs = [], ys = [];
  let tailPath = 0;
  let sx = 1, sy = 1, flips = 0, lost = false, over = 0, offset = 0, peak = 0, path = 0, drift = 0, worst = 0;
  for (let i = 0; i <= 10 * hz; i++) {
    const [tx, ty] = modes[mode](i / hz);
    x = mx * tx - camX; y = my * ty - camY;
    xs.push(x); ys.push(y);
    // Overshoot = excursion past the target along the initial approach ray, in %.
    if (size2 && i <= 2 * hz) over = Math.max(over, -100 * (mx * x0 * x + my * y0 * y) / size2);
    // Fixed 2..10 s window, including failures and unlocked frames: never censor a runaway.
    // Net drift = rolling 1 s displacement of the residual (camera minus marker motion).
    // Also count all frame-to-frame travel so oscillations cannot cancel invisibly.
    if (i >= 2 * hz) {
      offset += Math.hypot(x, y);
      peak = Math.max(peak, Math.hypot(x, y));
      if (i > 2 * hz) {
        const step = Math.hypot(x - xs[i-1], y - ys[i-1]);
        path += step;
        if (i > 4 * hz) tailPath += step;
      }
      if (i >= 3 * hz) {
        const d = Math.hypot(x - xs[i-hz], y - ys[i-hz]);
        drift += d; worst = Math.max(worst, d);
      }
    }
    if (i === 10 * hz) break;
    // Repeat all four quadrants on a cold tick and after idle (clamped first dt).
    now = (seed > 4 ? 1000 : 0) + 1000 * (i + 1) / hz;
    tick();
    const s = hook.stats();
    if (!s.locked) lost = true;
    if (globalThis.DBG && mode==='restart' && k===0.08 && hz===30 && seed===1) console.log(i, s.active, s.locked, s.sx, s.sy, s.dist);
    else {
      flips += Number(s.sx !== sx) + Number(s.sy !== sy);
      sx = s.sx; sy = s.sy;
    }
    // Second order: integrate input into goal, then lag the visible camera behind it.
    // The camera coasts even on a skip, deadband frame or loss of lock.
    camX += k * (goalX - camX); camY += k * (goalY - camY);
  }
  return { mode, k, hz, seed, offset: offset / (8 * hz + 1), peak, over, path: path / 8, tailPath: tailPath / 6,
    drift: drift / (7 * hz + 1), worst, flips, lost };
}

// Per-run limits (not averages): hold lock with correct signs for 10 s, no large
// rebound (>10%), steady error <12 px, mean/worst rolling 1 s drift <2/6 px.
// Static: <1 px/s total travel after 2 s and <0.01 px/s after 4 s.
// Moving: <55 px/s total residual travel. Even an ideal rounded goal at 144 Hz,
// k=.30 gives ~45 px/s on the restart diagonal (one count is ~2.59 px).
function passes(r) {
  return !r.lost && r.flips === 0 && r.over <= 10 && r.peak < 12 && r.drift < 2 && r.worst < 6 &&
    (r.mode === 'static' ? r.path < 1 && r.tailPath < 0.01 : r.path < 55);
}
const rows = [];
for (const mode of Object.keys(modes)) for (const k of [0.08, 0.15, 0.3]) {
  for (const hz of [30, 60, 144]) for (let seed = 1; seed <= 8; seed++) rows.push(run(mode, k, hz, seed));
}
console.log('10 s | k=.08/.15/.30 | Hz=30/60/144 | seeds=1..8 (5..8 after idle) | px, px/s, flips/10s');
console.log('mode      n   offset  peakMax overMax% path/s drift/s worst1s flipsAvg flipsMax lost fail');
for (const mode of [...Object.keys(modes), 'all']) {
  const group = rows.filter(r => mode === 'all' || r.mode === mode);
  const avg = key => (group.reduce((s, r) => s + r[key], 0) / group.length).toFixed(3);
  const max = key => Math.max(...group.map(r => r[key])).toFixed(3);
  const lost = group.filter(r => r.lost).length, bad = group.filter(r => !passes(r));
  console.log(mode.padEnd(8), group.length, avg('offset'), max('peak'), mode === 'restart' ? '-' : max('over'),
    avg('path'), avg('drift'), max('worst'), avg('flips'), Math.max(...group.map(r => r.flips)), lost, bad.length);
  if (mode !== 'all' && bad.length) console.log('  first failure:', JSON.stringify(bad[0], (_, v) => typeof v === 'number' ? +v.toFixed(3) : v));
}
console.log('static max path/s after 4s:', Math.max(...rows.filter(r => r.mode === 'static').map(r => r.tailPath)).toFixed(6));
const failed = rows.filter(r => !passes(r));
console.log(`CAM-SIM ${failed.length ? 'FAIL' : 'PASS'} | ${rows.length - failed.length}/${rows.length} runs passed`);
if (failed.length) process.exitCode = 1;
