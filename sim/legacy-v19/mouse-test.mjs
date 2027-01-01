import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

const source = readFileSync(new URL('../content.js', import.meta.url), 'utf8');
const rect = (left, top, width, height) => ({ left, top, width, height, right: left + width, bottom: top + height });
const mkEl = (className, box, style = {}) => {
  const el = {
    className, style: { ...style }, textContent: '', children: [],
    getBoundingClientRect: () => box,
    appendChild(c) { this.children.push(c); this.child = c; return c; },
    querySelector: (s) => (this._q ? this._q(s) : null),
    nextElementSibling: null,
  };
  return el;
};
const canvas = mkEl('', rect(0, 0, 800, 480));
Object.assign(canvas, { tagName: 'CANVAS', width: 1600, offsetWidth: 800, offsetHeight: 480, clientWidth: 800, clientHeight: 480 });
const gauge = (p) => { const b = mkEl('', rect(0, 0, 68, 4), { width: p + '%' }); const g = mkEl('gauge svelte', rect(0, 0, 68, 4)); g.querySelector = (s) => (s === 'b' ? b : null); return g; };
const tagA = mkEl('tag svelte foe', rect(300, 160, 87, 15), { opacity: '1' });
tagA.nextElementSibling = gauge(73);
const body = mkEl('', null);

const listeners = {};
let tick;
const env = {
  window: {},
  document: { body, createElement: () => mkEl('', rect(0, 0, 100, 100)), querySelectorAll: (q) => (q === 'canvas' ? [canvas] : [tagA]) },
  getComputedStyle: (t) => ({ visibility: 'visible', opacity: t.style.opacity ?? '1' }),
  addEventListener(type, fn) { (listeners[type] = listeners[type] || []).push(fn); },
  requestAnimationFrame: (fn) => { tick = fn; },
  performance: { now: () => 16 },
  innerWidth: 800, innerHeight: 480,
};
runInNewContext(source, env);
const hook = env.window.__sdgwAim;
const fire = (type, ev) => { for (const fn of listeners[type] || []) fn(ev); };

hook.set({ key: 'Mouse2', showRing: false });
assert.equal(hook.stats().active, false);
fire('mousedown', { button: 2 });
tick();
assert.equal(hook.stats().active, true, 'RMB hold engages aim');
fire('mouseup', { button: 2 });
tick();
assert.equal(hook.stats().active, false, 'RMB release disengages');

// other buttons must NOT engage when bound to Mouse2
hook.set({ key: 'Mouse2' });
fire('mousedown', { button: 0 });
tick();
assert.equal(hook.stats().active, false, 'LMB ignored while bound to RMB');
fire('mousedown', { button: 2 }); tick();
// keyboard ignored too
fire('mouseup', { button: 2 });
hook.set({ key: 'KeyQ' });
fire('mousedown', { button: 2 });
tick();
assert.equal(hook.stats().active, false, 'RMB ignored while bound to KeyQ');
fire('keydown', { code: 'KeyQ', repeat: false });
tick();
assert.equal(hook.stats().active, true, 'KeyQ still works');

console.log('MOUSE-TEST PASS | RMB gate on/off | button isolation | keyboard unaffected');