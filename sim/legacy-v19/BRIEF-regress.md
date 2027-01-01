# Task: restore cam-sim 288/288 without losing the debug-log feature

Project: `D:\Harness Project\sdgw-aim`.

## Situation

Your previous task ended with `sim/cam-sim.mjs` at 288/288 and all six fake-DOM suites green.
After that, a debug-log feature was added on top (ring buffer `logRing` + `dlog()` calls at
hold/idle/lock/switch/release, sign learn/watchdog flips, freeze on/off; `flushLog()` to
localStorage each second; `sdgw-aim-log` message handler; `__sdgwAim.log()` hook; popup
`logBox` panel). Since then `cam-sim` reports **216/288**, all failures in `restart` mode
(`lost: true`, flips 1–3, worst ~770). Individual reverts of each log edit (dlog noop,
changeTarget-log strip, freeze-log strip, flush strip, all-log strip) STILL fail at 216/288,
which suggests the regression is not in any single log line — find the real cause.

## Constraints

- Keep the debug-log feature (HUD, ring buffer, localStorage persistence, popup panel, hook).
- Keep all six fake-DOM suites green plus your cam-sim back to 288/288.
- Do not weaken cam-sim pass criteria to make it pass; if the harness itself drifted out of
  contract with content.js (e.g. it stubs something the log feature now requires, or a stub
  is missing such that a caught TypeError changes control flow), fix the harness or the
  content accordingly and say which.
- `node --check content.js` green.

## Method suggestions

- Diff current `content.js` against the state at the end of your drift task (reconstruct from
  your own transcript or from the v1.9.5 zip contents if recoverable) and list every delta.
- Instrument one failing run (restart, k=0.08, hz=30, seed=1): print per-frame
  `stats().locked/sx/sy/dist` and find the exact frame where `locked` goes false and why
  (which branch: nearest>cone, occluded filter, changeTarget null, freeze, exception?).
- Check whether `dlog`/`flushLog` can throw inside `frame()` in a way the try/catch does not
  cover (e.g. inside `updateDebug` ordering, or `logRing` splice), killing the rest of the
  frame body for some frames.

Report: root cause, fix, full outputs of cam-sim + all six suites.