# Task: selector stickiness (hysteresis) + visibility gating for a camera-steering module

Project: `D:\Harness Project\sdgw-aim` (Chrome MV3 extension; `content.js` is the whole runtime).

## Background

`content.js` runs a rAF loop that steers a virtual camera toward the nearest "marker"
(DOM element `div.tag.foe`, one per tracked object) using time-based exponential
convergence (`g = 1-exp(-rate*dt)`) on synthetic `mousemove` deltas. Convergence and
coordinate mapping are already validated by `sim/controller-sim.mjs` (9 scenarios) and
`sim/geom-test.mjs` (6 scenarios). Do NOT regress those.

## Problem to fix

1. **Selector jitter / ping-pong.** The loop re-picks the nearest marker every frame.
   With 2–3 markers inside the cone whose distances swap frame-to-frame (objects move,
   distances cross), the selected marker flips constantly and the camera oscillates
   between them — large, ugly swings.
2. **Tracking invisible markers.** Markers whose computed opacity is 0.12–0.4 are
   occluded/faded (behind geometry). They are currently trackable when the `xray`
   setting is on. Requirement: occluded markers are **display-only** (HP labels,
   off-screen arrows, xray info) and must **never** be steering targets. Markers with
   opacity >= 0.4 are "visible" and trackable.

## Required behaviour

- **Stickiness:** keep the currently selected marker while it remains in the candidate
  set (visible, on-screen, within cone). Switch to a challenger only when:
  - the current marker leaves the candidate set (lost / off-screen / occluded / gone), OR
  - a challenger sustains `dist < 0.55 * currentDist` for **10 consecutive frames**.
- **Marker identity:** store the DOM element reference in each scan result so the
  selected marker can be recognised across frames even when markers are added/removed
  or reorder. (Scan results already flow through `scanFoes`; extend them.)
- **Visibility gate:** tracking candidates require `op >= 0.4` regardless of the `xray`
  setting; `xray` keeps controlling only the display of occluded markers (labels/arrows).
- Reset stickiness state when the aim key is released, when there are no candidates,
  and keep the existing sign-calibration reset behaviour on target loss.
- Stats (`lastStats`) should expose the stickiness state for debugging, e.g.
  `locked: true/false` and `switchFrames: n`.

## Constraints

- Do NOT change the text of `bodyPoint` or `ringPosition` in `content.js` —
  `sim/geom-test.mjs` asserts a verbatim copy against `sim/geom-lib.mjs`.
- Keep the public test hook `window.__sdgwAim` shape (`cfg/set/stats/press/scan`).
- All existing tests must keep passing: `node sim/geom-test.mjs`,
  `node sim/controller-sim.mjs`, `node sim/v18-test.mjs`, `node sim/mouse-test.mjs`.
  (`v18-test` asserts occluded markers still appear in `scan()` with `occluded: true`
  and that display labels/arrows work — display path unchanged.)
- Add `sim/hyst-test.mjs` (fake-DOM VM harness, copy the pattern from
  `sim/v18-test.mjs`) covering at least:
  1. two markers whose distances alternate across frames → selection must NOT flip
     (assert via `stats().locked` / a `target` field you expose, or via which marker's
     HP label sits next to the ring);
  2. a challenger closer by <0.55x for >=10 frames → switch happens;
  3. challenger closer but only for <10 frames → no switch;
  4. current marker becomes occluded (opacity 0.25) → switch/reselect to visible one;
  5. occluded marker never selected as target even with xray on.
- Run every sim test and `node --check content.js` before finishing; report the
  command outputs.

Deliverable: patched `content.js`, new `sim/hyst-test.mjs`, all tests green.