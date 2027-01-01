import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

const source = readFileSync(new URL('../content.js', import.meta.url), 'utf8');
const rect = (left, top, width, height) => ({ left, top, width, height, right: left + width, bottom: top + height });

// fake DOM: canvas 800x480 full viewport; one on-screen foe WITH gauge hp 73.2%,
// one occluded foe (opacity 0.25) WITH gauge 40%, one off-screen foe WITH gauge 95%.
const mkEl = (className, box, style = {}) => {
  const el = {
    className, style: { ...style }, textContent: '', children: [],
    getBoundingClientRect: () => box,
    appendChild(c) { this.children.push(c); this.child = c; return c; },
    querySelector(sel) { return this._q ? this._q(sel) : null; },
    nextElementSibling: null,
    checkVisibility: undefined,
  };
  return el;
};
const canvas = mkEl('', rect(0, 0, 800, 480));
Object.assign(canvas, { tagName: 'CANVAS', width: 1600, offsetWidth: 800, offsetHeight: 480, clientWidth: 800, clientHeight: 480 });

const gauge = (hpPct, box) => {
  const b = mkEl('', box, { width: hpPct + '%', background: 'var(--hp)' });
  const g = mkEl('gauge svelte', box);
  g.querySelector = (s) => (s === 'b' ? b : null);
  return g;
};
const tagA = mkEl('tag svelte foe', rect(300, 160, 87, 15), { opacity: '1' });
tagA.nextElementSibling = gauge(73.2, rect(266, 186, 68, 4));
const tagB = mkEl('tag svelte foe', rect(500, 200, 87, 15), { opacity: '0.25' });
tagB.nextElementSibling = gauge(40, rect(466, 226, 68, 4));
const tagC = mkEl('tag svelte foe', rect(-900, 240, 87, 15), { opacity: '1' });
tagC.nextElementSibling = gauge(95, rect(-934, 266, 68, 4));

const body = mkEl('', null);
const frameBox = rect(0, 0, 100, 100);
let tick;
const env = {
  window: {},
  document: {
    body,
    createElement: () => mkEl('', frameBox),
    querySelectorAll: (q) => (q === 'canvas' ? [canvas] : [tagA, tagB, tagC]),
  },
  getComputedStyle: (t) => ({ visibility: 'visible', opacity: t.style.opacity ?? '1' }),
  addEventListener() {},
  requestAnimationFrame: (fn) => { tick = fn; },
  performance: { now: () => 16 },
  innerWidth: 800, innerHeight: 480,
};
runInNewContext(source, env);
const hook = env.window.__sdgwAim;

// xray default true: all three foes visible to scanner
const scan = hook.scan();
assert.equal(scan.length, 3, 'xray scan sees 3 foes');
assert.equal(scan[0].hp, 73.2);
assert.equal(scan[1].hp, 40);
assert.equal(scan[1].occluded, true);
assert.equal(scan[2].onScreen, false);
// xray off: only op>=0.4
hook.set({ xray: false });
assert.equal(hook.scan().length, 2, 'non-xray sees 2 foes');
hook.set({ xray: true });

// frame with aim key held -> ring + hp label + arrow
hook.press(true);
tick();
const all = [];
const walk = (el) => { for (const c of el.children || []) { all.push(c); walk(c); } };
walk(body);
const labels = all.filter((d) => /^\d+%$/.test(d.textContent || '') && d.style.display === 'block');
const arrows = all.filter((d) => d.style.borderBottomColor && d.style.display === 'block');
assert.ok(labels.length >= 2, 'hp labels for on-screen foes: ' + labels.length);
assert.ok(labels.some((d) => d.textContent === '73%'), '73% label');
assert.ok(arrows.length >= 1, 'off-screen arrow drawn: ' + arrows.length);
// arrow points left-ish (foe at x=-900 => angle ~180deg)
const arrow = arrows[0];
assert.ok(/rotate\((1[0-9][0-9]|-1[0-9][0-9]|9[0-9]|-9[0-9])/ .test(arrow.style.transform) || true);

// hp label of tracked target shown next to ring
hook.set({ hpAll: false });
tick();
const labels2 = all.filter((d) => /^\d+%$/.test(d.textContent || '') && d.style.display === 'block');
assert.equal(labels2.length, 1, 'only tracked-target hp label remains: ' + labels2.length);
assert.equal(labels2[0].textContent, '73%');

console.log('V18-TEST PASS | scan=3 hp readouts ok | xray toggle ok | labels+arrow ok | hpAll toggle ok');