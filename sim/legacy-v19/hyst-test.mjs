import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

const source = readFileSync(new URL('../content.js', import.meta.url), 'utf8');
const rect = (left, top, width, height) => ({ left, top, width, height, right: left + width, bottom: top + height });
const div = () => ({
  style: {}, children: [],
  appendChild(child) { this.children.push(child); },
  getBoundingClientRect: () => rect(0, 0, 100, 100),
});
// Body point is (400 + dx, 240). Unique HP values identify the ring's target.
const tag = (dx, hp, opacity = 1) => ({
  dx, hp, opacity,
  getBoundingClientRect() { return rect(390 + this.dx, 185, 20, 15); },
  nextElementSibling: { className: 'gauge', querySelector: () => ({ style: { width: hp + '%' } }) },
});
const canvas = {
  clientWidth: 800, clientHeight: 480, offsetWidth: 800, offsetHeight: 480,
  getBoundingClientRect: () => rect(0, 0, 800, 480),
};
const body = div();
const listeners = {};
let tick, now = 0, foes = [], canvases = [canvas];
const env = {
  window: {}, innerWidth: 800, innerHeight: 480,
  document: { body, createElement: div, querySelectorAll: q => q === 'canvas' ? canvases : foes },
  getComputedStyle: t => ({ visibility: 'visible', opacity: String(t.opacity) }),
  addEventListener(type, fn) { listeners[type] = fn; },
  requestAnimationFrame(fn) { tick = fn; },
  performance: { now: () => now },
};
runInNewContext(source, env);
const hook = env.window.__sdgwAim;
hook.set({ key: 'KeyQ', xray: true, hpAll: false });
hook.press(true);
function frame(target, count = 0) {
  now += 16;
  tick();
  const stats = hook.stats();
  assert.equal(stats.active, !!target);
  assert.equal(stats.locked, !!target);
  assert.equal(stats.switchFrames, count);
  const [label, ring] = body.children[0].children;
  assert.equal(ring.style.display, target ? 'block' : 'none');
  if (target) {
    assert.equal(stats.hp, target.hp);
    assert.equal(stats.dist, Math.abs(target.dx));
    assert.equal(label.textContent, target.hp + '%');
    assert.equal(parseFloat(ring.style.left), 400 + target.dx);
  }
  return stats;
}

const a = tag(-100, 70), b = tag(110, 40), c = tag(130, 90);
foes = [a, b];
assert.equal(hook.scan()[0].el, a);
frame(a);
for (let i = 0; i < 24; i++) {
  foes.reverse();
  a.dx = i % 2 ? -100 : -110;
  b.dx = i % 2 ? 110 : 100;
  frame(a);
}

// Nine frames are insufficient. Exactly 55% breaks the streak.
b.dx = 54;
for (let i = 1; i <= 9; i++) frame(a, i);
b.dx = 55;
frame(a);
b.dx = 54;
for (let i = 1; i <= 9; i++) frame(a, i);
frame(b);

// Xray still scans faded tags, but only the visible boundary (0.4) qualifies.
b.opacity = 0.25;
a.opacity = 0.4;
for (let i = 0; i < 60; i++) { now += 16; tick(); }
frame(a);
assert.equal(hook.scan().find(p => p.el === b).occluded, true);
for (let i = 0; i < 12; i++) frame(a);
a.opacity = 0.399;
for (let i = 0; i < 62; i++) { now += 16; tick(); }
frame(null);
hook.set({ xray: false });
frame(null);
hook.set({ xray: true });

// Different challengers cannot pool frames. A sustained challenger wins
// even if a newer challenger briefly becomes the nearest.
a.opacity = b.opacity = 1;
b.dx = 110;
foes = [a, b, c];
frame(a);
b.dx = 30;
for (let i = 1; i <= 6; i++) frame(a, i);
b.dx = 80;
c.dx = 40;
for (let i = 1; i <= 9; i++) {
  if (i === 6) b.dx = 20;
  frame(a, i);
}
frame(c);

// Immediate reselection on removal, cone exit and off-screen loss.
foes = [a, b];
frame(b);
hook.set({ conePx: 300 });
b.dx = 301;
frame(a);
hook.set({ conePx: 600 });
a.dx = -401;
frame(b);

// Release and re-press between animation frames must not retain a lock.
a.dx = -100;
frame(b, 1);
listeners.keyup({ code: 'KeyQ' });
assert.equal(hook.stats().locked, false);
listeners.keydown({ code: 'KeyQ' });
frame(a);
b.dx = 40;
frame(a, 1);
hook.press(false);
hook.press(true);
frame(b);

// Signs are learned once and stay stable through loss/reacquisition.
const sx0 = hook.stats().sx;
for (let i = 0; i < 10; i++) { a.dx -= 3; frame(b); }
for (let i = 0; i < 6; i++) frame(b);
foes = [];
frame(null);
foes = [a, b];
a.dx = -30;
frame(a);
assert.equal(hook.stats().sx, sx0, 'sign stable across loss/reacquire');
canvases = [];
frame(null);
canvases = [canvas];
a.dx = -100;
frame(b);
assert.equal(hook.stats().sx, sx0, 'sign stable under strafe');

console.log('HYST-TEST PASS | alternating distances + DOM reorder | 9/10 frames + strict 55% | occlusion + xray | independent challengers | target loss + release + calibration resets');
