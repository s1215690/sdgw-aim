# Task: lock-retention flicker under held aim key (grace period + release reasons)

Project: `D:\Harness Project\sdgw-aim`. Runtime content.js, fake-DOM suites in sim/.

## Field log evidence (user held Mouse2 continuously; timestamps ms)

```
7944 hold Mouse2 | 7945 lock hp=100 | 8606 signY watchdog->-1 | 8694 release | 9155 idle
10043 hold | 10045 lock hp=100 | 10078 release | 10483 idle
11377 hold | 11378 lock hp=100 | 11422 release | 11984 lock hp=100 | 12007 release |
12322 lock | 12339 release | 12661 lock | 12672 release | 12917 lock | 12942 release | 13265 idle
```

Reading: between 11422 and 12942 the key was NEVER released (no `idle` between), yet the
target is released and re-locked every ~300ms (`release` = changeTarget(null), `lock` =
re-acquire). So while the aim key is held, the lock does not survive occlusion/visibility
flicker or short target displacement: release → re-acquire cycle ~3x/second. First hold also
shows a `signY watchdog->-1` flip ~660ms in.

## Required changes

1. **Release reason logging**: every path that calls changeTarget(null) or resetTracking
   while held must dlog the reason (`occluded`, `offscreen`, `cone`, `removed`, `blur`,
   `keyoff`) so future field logs are unambiguous.
2. **Lock grace period (~400ms)**: while the aim key is held, if the locked enemy fails the
   visibility gate (occluded / off-screen / just-out-of-cone) but its tag element is still
   `document.contains`-connected:
   - keep the lock (no release, no re-acquire flicker);
   - if the tag rect is on-screen: keep steering to it as now;
   - if the tag rect is off-screen or zero-size: hold steering frozen (no dispatch, do not
     reset freeze counters) instead of releasing;
   - after the grace window expires with the gate still failing → release with reason.
   - if the tag element is removed from DOM during grace → release immediately with
     reason `removed` (existing re-acquire logic handles the next target).
3. Keep the hysteresis/challenger logic intact for actual target switching (grace must not
   block a nearer visible enemy from taking over: challenger rules unchanged).
4. New sim scenario file `sim/grace-test.mjs` (fake DOM, same style as hyst-test):
   a) occlusion flicker (opacity toggling 1 / 0.1 every 2-4 frames) while held → zero
      release/re-acquire cycles, zero switch events;
   b) target tag removed while held → exactly one release `removed`, then clean re-lock of
      the replacement enemy;
   c) enemy stays occluded beyond grace → release with reason `occluded`, no ghost steering;
   d) nearer visible enemy arrives during grace → challenger still switches (grace does not
      pin the old target).
5. All existing suites stay green: cam-sim 288/288, geom, controller, v18, mouse, hyst, ring.

Constraints: MV3, content.js stays self-contained; `node --check` green; do not regress
drift metrics in cam-sim (it includes occlusion-free runs; grace must not change them).

Report: root-cause reasoning for the flicker, the diff, full outputs of all suites.