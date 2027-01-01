# Task: closed-loop drift hunt for a smoothed second-order camera controller

Project: `D:\Harness Project\sdgw-aim` (Chrome MV3 content script `content.js` + node fake-DOM suite in `sim/`).

## System under study

A rAF controller steers a **smoothed camera** toward a moving point marker. Each frame it
computes error `(ex, ey)` from the marker's viewport position to screen center, applies
time-based exponential convergence `g = 1-exp(-rate*dt)`, multiplies by learned per-axis
signs, adds small jitter, skips 3% of frames, and dispatches synthetic `mousemove` deltas.
The "game" (not in this repo) receives those deltas and moves the camera with **its own
inertia/smoothing**: a dispatched delta does not translate 1:1 into an immediate marker
shift; the marker position lags and overshoots the commanded input (second-order behavior).

Current guard stack (already implemented, keep unless proven wrong):
- per-axis sign learn-once (10-frame window, 8/10 growth + cumulative threshold),
- divergence watchdog (flip after 30 frames beyond 1.6× lock-time error),
- freeze guard (stop dispatching after 30 frames without error shrink),
- deadband (no dispatch when |ex|+|ey| < 5).

## Symptom (field report, real browser)

With the lock engaged, the view **drifts in an arbitrary direction (right / up / down)**,
sometimes for a while, then re-converges "after a few movements". Two older builds of this
same module did not drift under the same input law. The drift direction is not correlated
with marker position. All node fake-DOM tests pass on the broken build, which means the
fake DOM's *instantaneous* marker update hides the bug: the fake DOM moves the marker the
same frame the delta is dispatched, while the real camera lags and overshoots.

## Required work

1. Build `sim/cam-sim.mjs`: extend the existing controller-sim pattern with a **closed-loop
   smoothed camera model** — the marker position updates from the dispatched deltas through a
   second-order lag (e.g. `cam += (target - cam) * k` per frame with `k` in 0.05–0.5, plus
   optional acceleration term), so controller/camera interaction (overshoot spiral, slow
   drift, sign churn) becomes observable deterministically. Sweep: k ∈ {0.08, 0.15, 0.3},
   dt 30/60/144 Hz, moving markers (lateral strafe, radial flee), and the 3%-skip/jitter on.
2. Measure with the sim: steady-state offset, overshoot %, drift distance per second while
   "converged", sign-flip count per 10 s. Use it to decide the minimal control-law change
   that removes drift across the whole sweep (candidates: derivative/damping term, lower
   rate with longer settle, per-axis rate asymmetry, deadband in velocity space instead of
   position space, gating dispatch by marker motion prediction). Justify the choice with
   numbers from the sweep.
3. Implement the chosen change in `content.js` (keep the public hook shape, keep
   `bodyPoint`/`ringPosition` verbatim-copied with `sim/geom-lib.mjs`, keep all features:
   stickiness, visibility gate, learn-once signs, cone config, debug HUD).
4. Add drift regression scenarios to `sim/cam-sim.mjs` assertions (pass criteria stated in
   the file), keep every existing test green: geom-test, controller-sim, v18-test,
   mouse-test, hyst-test, ring-test. `node --check content.js`.
5. Report: the measured drift numbers before/after, the chosen control law and why, files
   changed, full test outputs.

Constraint: the fake-DOM tests model an instantaneous camera; do not "fix" content.js to
satisfy them at the cost of the closed-loop sim — the closed-loop sim is the source of
truth for drift, the fake-DOM suite for API/geometry regressions.