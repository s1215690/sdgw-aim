# BRIEF: control-law review + headless simulation

You are the engineering reviewer for the camera-steering module of a third-party
interactive web visualization (canvas-rendered scene with DOM overlay name-labels
above 3D objects). A hold-key camera assist dispatches synthetic mousemove events
so the virtual camera smoothly steers the nearest overlay label toward screen
center; a debug ring div marks the steering point.

## Files
- Module under review: D:/Harness Project/sdgw-aim/content.js
- Your sim (create): D:/Harness Project/sdgw-aim/sim/controller-sim.mjs
- Node on PATH (git-bash). No browser available. No npm deps. Deterministic (seeded RNG).

## Known field evidence (must beat)
- Old per-frame P-gain ~0.58/frame at 60fps overshot: error grew 80->134->256->291px; hot gain flung target off-screen.
- Current control law: time-based exponential smoothing g = 1-exp(-rate*dt), rate = 9*strength per second; per-axis sign auto-calibration (5 consecutive non-improvements of |error| flips that axis sign, reset on target loss); step cap +/-50px; +/-6% jitter; 3% of frames skipped.

## Input pipeline facts (from host app source)
- Host accumulates mx += movementX * scale, scale = 240/(sens*30+150); sens default 3 -> scale 1.
- Host consumes MouseX per frame; rad-per-unit = 1/240. Vertical: my -= movementY*scaleY.
- Screen focal (px per rad) = (canvasHeight/2)/tan(vfov/2); vfov ~38 deg; canvas ~762x428 css px.
- Our module divides its step by scale before dispatching (compensation).

## Tasks
1. Read content.js fully.
2. Write controller-sim.mjs replicating EXACTLY the controller math from content.js
   (do not import the extension file; replicate and keep a comment mapping line numbers).
   Model: camera yaw/pitch state, mouse accumulation + per-frame consumption,
   label screen position under pinhole projection, label moves independently of camera.
3. Scenarios (print one metrics table):
   (a) static target offset 200px: frames to converge under 30px; overshoot ratio (max error after first approach / initial).
   (b) linearly moving target (50 px/s on screen): steady-state lag px.
   (c) target loss (1s) then re-acquisition at new position: verify sign-cal state reset; no wrong-way lock for >0.5s.
   (d) sens 1 (scale 1.6) and sens 5 (scale 0.55): verify convergence similar to sens 3 (step compensation works).
   (e) frame rates 30 / 60 / 144 fps: verify convergence time (frames and seconds) is fps-invariant.
4. If any scenario fails, patch content.js minimally, re-run, until all pass.
5. node --check content.js after edits.

## Report (Traditional Chinese, concise)
- files_changed, metrics table as text, remaining risks.