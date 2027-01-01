# Task: marker highlight ring fails to attach — find and fix the acquisition bug

Project: `D:\Harness Project\sdgw-aim` (Chrome MV3 extension, single content script `content.js`).

## Symptom (from the field, real browser game)

The overlay highlight ring (red circle drawn over the tracked object) **does not appear on
enemies at all** in the current build (v1.9.2), while two older builds (v1.8.x) attached it
reliably. Secondary report: when something does lock, it is the wrong object. The ring is a
DOM overlay (`ringFrame` 100×100 fixed box, children positioned via `ringPosition`).

## What the module does

rAF loop → `scanFoes()` reads DOM markers (`div.tag.foe`, sibling `div.gauge > b` width = HP%,
computed opacity: ≥0.4 visible, 0.12–0.4 occluded/faded) → `bodyPoint()` maps marker rect to
viewport px (calibration offsets, canvas/layout scaling) → cone filter → `chooseTarget()`
stickiness (locked element identity; challenger must hold `dist < 0.55×current` for 10
consecutive frames) → steering dispatch + ring show.

## Version deltas to suspect (v1.8.x working → v1.9.x broken)

1. `chooseTarget()` stickiness + `lockedEl` element-identity (`p.el === lockedEl`).
2. Visibility gate: occluded markers (opacity < 0.4) excluded from tracking candidates.
3. Sign self-calibration rewritten to learn-once (8-frame decisive test) + divergence watchdog.
4. Default cone 300 → 500; popup saves `conePx`.
5. Exclusive mouse-button capture: when the aim key is a mouse button, `mousedown/mouseup/
   contextmenu` for that button get `stopImmediatePropagation()` in window capture phase
   (added AFTER the gate listeners on purpose — check listener ORDER effects).
6. `releaseAim()` refactor (was inline `aimKeyHeld=false`).

## Field data points (real game, sampled live)

- Enemy tags present: `div.tag.foe` count 2–3, computed opacity 1.0 when on screen.
- At medium range marker-to-crosshair distance ≈ 400 px (old cone 300 meant no lock at all).
- Older build sampled sign ping-pong (sx/sy flipping ±1 every ~0.25 s) — fixed by learn-once,
  but the ring regression appeared together with the hysteresis rewrite.
- Node fake-DOM suite (5 tests) passes on the broken build → the bug is in a code path the
  fake DOM does NOT exercise. Think about what a real browser has that the fake DOM lacks:
  real `getComputedStyle`, real element lifecycle (Svelte may REPLACE tag elements on state
  change → element identity breaks → `lockedEl` never matches again), real opacity flicker
  around the 0.4 boundary, real pointer-lock element changes mid-battle, DPR/zoom, and the
  fact that `changeTarget`/`chooseTarget` run every frame.

## Required work

1. Audit `content.js` end-to-end for every path where `best` stays null or the ring stays
   hidden despite visible on-screen markers. Rank hypotheses; prove or eliminate each with a
   new fake-DOM scenario (extend `sim/` or add `sim/ring-test.mjs`), especially:
   - tag element replaced between frames (identity loss) — does tracking recover?
   - opacity flickering 0.39↔0.41 around the gate — does lock thrash or die?
   - `changeTarget` called with the same element repeatedly — any state corruption?
   - exclusive-capture listener order vs gate (gate must run before blocker).
2. Fix whatever the audit proves. Keep the v1.9 features (stickiness, visibility gate,
   learn-once signs, cone config) unless the audit proves one of them is the culprit.
3. All existing tests must stay green: `geom-test`, `controller-sim`, `v18-test`,
   `mouse-test`, `hyst-test`; plus your new test(s). `node --check content.js`.
4. Do NOT change the verbatim-copied `bodyPoint`/`ringPosition` text (geom-test asserts it
   against `sim/geom-lib.mjs`).

Deliverable: patched `content.js`, new test file(s), full output of every test run, and a
short ranked post-mortem (what was actually broken vs what was ruled out).