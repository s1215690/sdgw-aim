// Grace-period regression: lock retention through occlusion flicker, removal,
// sustained occlusion, and challenger takeover rules (BRIEF-flicker.md).
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

const source = readFileSync(new URL('../content.js', import.meta.url), 'utf8');
const rect = (left, top, width, height) => ({ left, top, width, height, right: left + width, bottom: top + height });
const div = () => ({
  style: {}, children: [], isConnected: true,
  appendChild(child) { this.children.push(child); },
  getBoundingClientRect: () => rect(0, 0, 100, 100),
});
const tag = (dx, hp, opacity = 1) => ({
  dx, hp, opacity, isConnected: true,
  getBoundingClientRect() { return rect(390 + this.dx, 185, 20, 15); },
  nextElementSibling: { className: 'gauge', querySelector: () => ({ style: { width: hp + '%' } }) },
});
const canvas = {
  clientWidth: 800, clientHeight: 480, offsetWidth: 800, offsetHeight: 480,
  getBoundingClientRect: () => rect(0, 0, 800, 480),
};
function harness() {
  const body = div();
  let tick, now = 0, foes = [];
  const env = {
    window: {}, innerWidth: 800, innerHeight: 480,
    document: { body, createElement: div, querySelectorAll: q => q === 'canvas' ? [canvas] : foes },
    getComputedStyle: t => ({ visibility: t.visibility ?? 'visible', opacity: String(t.opacity) }),
    addEventListener() {},
    requestAnimationFrame(fn) { tick = fn; },
    performance: { now: () => now },
  };
  runInNewContext(source, env);
  const hook = env.window.__sdgwAim;
  hook.set({ key: 'KeyQ', xray: false, hpAll: false });
  hook.press(true);
  return {
    hook,
    setFoes(list) { foes = list; },
    frame() { now += 16; tick(); return hook.stats(); },
    log() { return hook.log(); },
  };
}
const since = (log, mark) => log.slice(log.findIndex(e => e.m === mark) + 1);

// a) occlusion flicker while held: zero release / switch cycles
{
  const h = harness(), a = tag(0, 100);
  h.setFoes([a]);
  let s = h.frame();
  assert.equal(s.locked, true);
  const mark = h.log().length;
  for (let i = 0; i < 40; i++) {
    a.opacity = Math.floor(i / 3) % 2 ? 0.15 : 1;
    s = h.frame();
    assert.equal(s.locked, true, 'flicker frame ' + i);
  }
  const tail = h.log().slice(mark);
  assert.equal(tail.filter(e => /release|switch/.test(e.m)).length, 0, 'no release/switch during flicker: ' + JSON.stringify(tail));
  assert.equal(s.hp, 100);
}

// b) tag removed from DOM while held: immediate release removed, then clean re-lock of replacement
{
  const h = harness(), a = tag(0, 100);
  h.setFoes([a]);
  assert.equal(h.frame().locked, true);
  a.isConnected = false;
  h.setFoes([]);
  let s = h.frame();
  assert.equal(s.locked, false, 'removed tag releases immediately');
  const log = h.log();
  assert.ok(log.some(e => e.m === 'release removed'), 'release removed logged: ' + JSON.stringify(log));
  const b = tag(60, 80);
  h.setFoes([b]);
  s = h.frame();
  assert.equal(s.locked, true);
  assert.equal(s.hp, 80);
}

// c) sustained occlusion beyond grace: release occluded once, no ghost steering (neither during hold nor after)
{
  const h = harness(), a = tag(0, 100);
  h.setFoes([a]);
  assert.equal(h.frame().locked, true);
  a.opacity = 0.15;
  let released = false, dispatchedAfter = -1, dispatchedOnOcclude = -1;
  for (let i = 0; i < 90; i++) {
    const s = h.frame();
    if (i === 2) dispatchedOnOcclude = s.dispatched;
    if (i === 20) assert.equal(s.dispatched, dispatchedOnOcclude, 'no steering toward occluded target during grace');
    if (!s.locked && !released) { released = true; dispatchedAfter = s.dispatched; }
    else if (released) assert.equal(s.dispatched, dispatchedAfter, 'no dispatch after release (frame ' + i + ')');
  }
  assert.ok(released, 'released after sustained occlusion');
  const rel = h.log().filter(e => e.m === 'release occluded');
  assert.equal(rel.length, 1, 'exactly one release occluded: ' + JSON.stringify(h.log()));
}

// d1) grace keeps occluded lock (frozen steering) even with a visible challenger; after grace switches
{
  const h = harness(), a = tag(200, 100);
  h.setFoes([a]);
  assert.equal(h.frame().locked, true);
  a.opacity = 0.2;
  const b = tag(100, 80);
  h.setFoes([a, b]);
  const mark = h.log().length;
  for (let i = 0; i < 50; i++) {
    const s = h.frame();
    assert.equal(s.hp, 100, 'grace retains a (frame ' + i + ')');
  }
  assert.equal(h.log().slice(mark).filter(e => /switch/.test(e.m)).length, 0, 'no switch during grace');
  let s = null;
  for (let i = 0; i < 40; i++) { s = h.frame(); if (s.hp === 80) break; }
  assert.equal(s.hp, 80, 'challenger takes over after grace');
}

// d2) challenger after grace: lock ends up on challenger, no release churn while key held
{
  const h = harness(), a = tag(200, 100);
  h.setFoes([a]);
  assert.equal(h.frame().locked, true);
  a.opacity = 0.2;
  const b = tag(150, 80);
  h.setFoes([a, b]);
  const mark = h.log().length;
  let s = null;
  for (let i = 0; i < 90; i++) { s = h.frame(); if (s.hp === 80) break; }
  assert.equal(s.hp, 80, 'visible challenger eventually takes over');
  const tail = h.log().slice(mark);
  assert.equal(tail.filter(e => /release/.test(e.m)).length, 0, 'no release churn: ' + JSON.stringify(tail));
}

// e) locked enemy leaves screen: gap grace holds briefly (no steering), then release gone, relock on return
{
  const h = harness(), a = tag(0, 100);
  h.setFoes([a]);
  assert.equal(h.frame().locked, true);
  a.dx = 700;
  let s = h.frame();
  for (let i = 0; i < 14; i++) s = h.frame();
  assert.equal(s.locked, false);
  const log = h.log();
  assert.ok(log.some(e => /^release (offscreen|gone|removed)$/.test(e.m)), 'release logged: ' + JSON.stringify(log));
  a.dx = 0;
  s = h.frame();
  assert.equal(s.locked, true);
  assert.equal(s.hp, 100);
}

console.log('GRACE-TEST PASS | flicker retention | removal + relock | sustained occlusion + no ghost steering | challenger takeover both sides');