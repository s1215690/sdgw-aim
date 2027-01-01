# BRIEF: coordinate-space audit + fake-DOM geometry test

You are auditing the coordinate-space assumptions of the overlay-label to
steering-point transform in a Chrome content script for a third-party
interactive web visualization.

## Facts about the host app's DOM
- 3D scene renders on a canvas that is LETTERBOXED inside the viewport (black bars left/right).
- Name-labels are absolutely-positioned div.tag.foe elements inside an overlay
  container whose origin may NOT coincide with the canvas origin.
- Each label ~87x15px on screen. The 3D object's body center sits roughly
  20-45 screen-px BELOW the label bottom edge; the gap scales with apparent size (distance).
- Field evidence: user screenshot shows labels ~15px tall, object bodies ~25-45px
  below label bottom at mid distance; user reported "ring completely not on the body"
  with the OLDER math (el.style.left/top + canvas rect offset). Current v1.6 uses
  getBoundingClientRect() and places a fixed-position ring at
  (labelRect.center.x + aimXOff, labelRect.bottom + aimYOff); aimYOff default 40,
  user-calibratable via popup sliders (aimXOff +/-40, aimYOff 0..120).

## Files
- Module: D:/Harness Project/sdgw-aim/content.js
- Shared transform lib (create): D:/Harness Project/sdgw-aim/sim/geom-lib.mjs
- Test (create): D:/Harness Project/sdgw-aim/sim/geom-test.mjs
- Node on PATH, no deps.

## Tasks
1. Read content.js. Enumerate EVERY coordinate assumption: label rect space,
   canvas rect vs viewport, innerWidth/innerHeight filtering, ring fixed positioning,
   crosshair = canvas rect center, style.opacity filtering.
2. State which assumptions break under: (i) offset overlay parent, (ii) letterbox bars,
   (iii) devicePixelRatio != 1, (iv) page CSS zoom/transform.
3. Put the shared transform logic in geom-lib.mjs (pure functions taking rects/config),
   and make content.js use it OR keep a byte-identical copy with a comment pointing here.
4. geom-test.mjs: minimal fake DOM (objects with getBoundingClientRect/style/className),
   4 configurations: (i) canvas full-viewport, (ii) letterboxed centered with 40px bars,
   (iii) overlay parent translated +6,+11 px relative to canvas, (iv) CSS zoom 1.25.
   For each: run the transform, assert ring viewport position equals expected body-center
   viewport position within 1px. Print PASS/FAIL table.
5. Patch content.js where an assumption is wrong; re-run tests until all PASS.
6. node --check content.js after edits.
7. Recommend (do NOT implement unless trivial) a distance-aware aimYOff:
   apparent-size proxy (label on-screen width vs reference width), formula + clamp.

## Report (Traditional Chinese, concise)
- assumptions list (with break/OK verdict), files_changed, test table, recommendation.