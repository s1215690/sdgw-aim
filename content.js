// SDGW 自瞄輔助 v2.0 — 以 v1.8.0（最穩定版本）為底重做。
// 選目標與控制律 100% 照 v1.8：每幀揀最近 onScreen 敵人（cone 內）、純 P 指數收斂、小數增量、
// 5 次不收窄就翻轉符號（放開／失目標即重置 sign=1，重新校準）。
// 相對 v1.8 只加三樣唔影響控制律嘅嘢：
//  1. 自瞄鍵支援鼠鍵（預設 Mouse2 右鍵）＋鍵盤；綁定鼠鍵時獨占攔截該鍵避免遊戲 lock-on 爭方向。
//  2. 合成 mousemove 帶實體鼠鍵 buttons（遊戲唔會當你放開咗左鍵開火）。
//  3. Debug HUD（可關）＋事件 log（popup 面板／__sdgwAim.log()）。
// 座標轉換同 sim/geom-lib.mjs 同步；ring 用 100x100 frame overflow-visible 定位。

(() => {
  const DEF = {
    enabled: true, strength: 1.0, conePx: 500, key: "Mouse2", gain: 0.386,
    showRing: true, aimXOff: 0, aimYOff: 40,
    hpAll: true, xray: true, arrows: true, debug: true,
    signX: 1, signY: 1,
    leadMs: 250, leadMaxPx: 130, lagCompMs: 110, autoLead: true, leadBias: 0, aimCenter: true,
    autoFire: true, autoSwitch: true, firePx: 18, rapidSwap: true, rapidCd: 80, meleeNoAim: true, backPref: true,
  };
  let cfg = { ...DEF };
  let aimKeyHeld = false;
  let gain = DEF.gain * (cfg.strength || 1) * 1.5;
  let lastStats = { active: false, locked: false, dist: -1, gain: +gain.toFixed(3), cone: cfg.conePx, dispatched: 0 };
  let running = false;

  // 滑鼠軸方向係引擎常數（遊戲碼 mx += movementX*scale，無滑鼠反轉設定；反轉只存在觸控設定）。
  // 固定 sx=1 sy=1（可經 cfg 覆寫），唔再做自動校準／翻轉 → 永遠唔會因翻符號而飄或震。
  let prevTarget = null, prevTargetAt = -1e9;
  let lastT = 0;

  // debug log（記憶體 ring buffer + localStorage 節流寫入）
  const logRing = [];
  let logDirty = false, logLastWrite = 0, loggedActive = false, loggedHeld = false;
  function dlog(m) {
    logRing.push({ t: Math.round(performance.now()), m });
    if (logRing.length > 300) logRing.splice(0, logRing.length - 300);
    logDirty = true;
  }
  function flushLog(now) {
    if (!logDirty || now - logLastWrite < 1000) return;
    logDirty = false; logLastWrite = now;
    try { localStorage.setItem("sdgw_aim_log", JSON.stringify(logRing.slice(-120))); } catch (e) {}
  }

  const applyCfg = () => { gain = DEF.gain * (cfg.strength || 1) * 1.5; };
  const readCfg = () => {
    try {
      chrome.storage.local.get("sdgw_aim").then((o) => {
        if (o.sdgw_aim) cfg = { ...DEF, ...o.sdgw_aim };
        applyCfg();
      });
    } catch (e) { /* no chrome (test) */ }
  };
  readCfg();
  try {
    chrome.storage.onChanged.addListener((ch) => {
      if (ch.sdgw_aim) {
        const next = { ...DEF, ...ch.sdgw_aim.newValue };
        if (aimKeyHeld && (!next.enabled || next.key !== cfg.key)) releaseAim();
        cfg = next;
        applyCfg();
      }
    });
  } catch (e) {}

  const mouseCode = (b) => (b === 0 ? "Mouse0" : b === 1 ? "Mouse1" : b === 2 ? "Mouse2" : null);
  let heldButtons = 0;
  const btnBit = (b) => (b === 0 ? 1 : b === 1 ? 4 : b === 2 ? 2 : 0);

  function releaseAim(why) {
    if (autoFireOn) setAutoFire(false);
    if (aimKeyHeld || loggedHeld) { loggedHeld = false; dlog(typeof why === "string" ? "idle " + why : "idle"); }
    aimKeyHeld = false;
    intX = intY = 0;
  }

  addEventListener("keydown", (e) => {
    if (e.repeat) return;
    if (cfg.enabled && e.code === cfg.key) { aimKeyHeld = true; if (!loggedHeld) { loggedHeld = true; dlog("hold " + cfg.key); } }
  }, true);
  addEventListener("keyup", (e) => {
    if (e.code === cfg.key) releaseAim("keyoff");
  }, true);
  addEventListener("mousedown", (e) => {
    if (e.isTrusted === false) return;   // 忽略自己合成嘅 mousedown（自動開火）
    heldButtons |= btnBit(e.button);
    const c = mouseCode(e.button);
    if (cfg.enabled && c && c === cfg.key) { aimKeyHeld = true; if (!loggedHeld) { loggedHeld = true; dlog("hold " + cfg.key); } }
  }, true);
  addEventListener("mouseup", (e) => {
    if (e.isTrusted === false) return;
    heldButtons &= ~btnBit(e.button);
    if (e.button > 2) heldButtons = 0;
    const c = mouseCode(e.button);
    if (c && c === cfg.key) releaseAim("mouseup");
  }, true);
  // 綁定鼠鍵獨占：阻止遊戲同時收呢個鍵嘅 lock-on／override（唔影響其他鍵）
  function blockIfExclusive(e) {
    const code = mouseCode(e.button);
    if (!cfg.enabled || !code || code !== cfg.key) return;
    if (e.type === "contextmenu") e.preventDefault();
    e.stopImmediatePropagation?.();
  }
  addEventListener("mousedown", blockIfExclusive, true);
  addEventListener("mouseup", blockIfExclusive, true);
  addEventListener("contextmenu", blockIfExclusive, true);
  addEventListener("blur", () => { heldButtons = 0; releaseAim("blur"); });

  function mouseScale() {
    try {
      const v = +(localStorage.getItem("sdg.mouse") ?? 3);
      const s = Number.isFinite(v) ? v : 3;
      return 240 / (s * 30 + 150);
    } catch (e) { return 1; }
  }

  function mainCanvas() {
    const locked = document.pointerLockElement;
    if (locked?.tagName === "CANVAS" && locked.clientWidth > 0) return locked;
    let best = null, area = 0;
    for (const c of document.querySelectorAll("canvas")) {
      const size = c.clientWidth * c.clientHeight;
      if (size > area) { best = c; area = size; }
    }
    return best;
  }

  // 與 sim/geom-lib.mjs 同步；geom-test.mjs 檢查副本。
  // 校準值用 canvas 未縮放 CSS px，輸出為視窗 CSS px，不乘 DPR。
  function bodyPoint(r, canvas, layout, cfg, viewport) {
    if (!(r.width > 0 && r.height > 0 && layout.width > 0 && layout.height > 0)) return null;
    const x = r.left + r.width / 2 + (cfg.aimXOff ?? 0) * canvas.width / layout.width;
    const y = r.bottom + (cfg.aimYOff ?? 40) * canvas.height / layout.height;
    const onScreen = x >= Math.max(0, canvas.left) && x < Math.min(viewport.width, canvas.right) &&
                     y >= Math.max(0, canvas.top) && y < Math.min(viewport.height, canvas.bottom);
    return { x, y, onScreen };
  }

  // 固定定位參考框為 100×100；支援平移和正向軸對齊縮放。
  function ringPosition(point, frameRect) {
    if (!(frameRect.width > 0 && frameRect.height > 0)) return null;
    return { x: (point.x - frameRect.left) * 100 / frameRect.width,
             y: (point.y - frameRect.top) * 100 / frameRect.height };
  }

  // 掃描所有敵人名牌：回傳 {x,y,onScreen,op,hp,occluded}
  // hp 來自 sibling div.gauge > b style.width（百分比）；op<0.4 = 被遮擋/淡出。
  function scanFoes(cv, canvas) {
    const out = [];
    const layout = { width: cv.offsetWidth, height: cv.offsetHeight };
    const viewport = { width: innerWidth, height: innerHeight };
    const minOp = cfg.xray ? 0.12 : 0.4;
    for (const t of document.querySelectorAll("div.tag.foe")) {
      const style = getComputedStyle(t);
      if (style.visibility !== "visible") continue;
      const op = Number(style.opacity);
      if (!(op >= minOp)) continue;
      if (t.checkVisibility && !t.checkVisibility({ opacityProperty: true })) continue;
      const p = bodyPoint(t.getBoundingClientRect(), canvas, layout, cfg, viewport);
      if (!p) continue;
      let hp = null;
      const g = t.nextElementSibling;
      if (g && String(g.className).includes("gauge")) {
        const b = g.querySelector("b");
        if (b) { const v = parseFloat(b.style.width); if (Number.isFinite(v)) hp = v; }
      }
      out.push({ x: p.x, y: p.y, onScreen: p.onScreen, op, hp, occluded: op < 0.4 });
    }
    return out;
  }

  let dispatched = 0;
  let ringFrame = null, ring = null, hpLabel = null, debugEl = null;
  let labelPool = [], arrowPool = [];
  function ensureFrame() {
    if (ringFrame || !document.body) return;
    ringFrame = document.createElement("div");
    ringFrame.style.cssText = "all:initial;position:fixed;left:0;top:0;width:100px;height:100px;pointer-events:none;z-index:9999";
    ring = document.createElement("div");
    ring.style.cssText =
      "all:initial;position:absolute;width:26px;height:26px;border:2px solid rgba(255,90,90,.95);" +
      "border-radius:50%;pointer-events:none;transform:translate(-50%,-50%);" +
      "box-shadow:0 0 6px rgba(255,90,90,.6);display:none";
    hpLabel = document.createElement("div");
    hpLabel.style.cssText =
      "all:initial;position:absolute;font:700 11px system-ui;color:#9f9;text-shadow:0 0 3px #000;display:none";
    ringFrame.appendChild(hpLabel);
    ringFrame.appendChild(ring);
    debugEl = document.createElement("div");
    debugEl.style.cssText =
      "all:initial;position:fixed;left:50%;top:4px;transform:translateX(-50%);" +
      "font:11px monospace;color:#8f8;background:rgba(0,0,0,.65);padding:2px 8px;" +
      "border-radius:4px;pointer-events:none;z-index:99999;white-space:nowrap;display:none";
    document.body.appendChild(debugEl);
    document.body.appendChild(ringFrame);
  }
  function localOf(x, y) {
    const fr = ringFrame.getBoundingClientRect();
    return ringPosition({ x, y }, fr);
  }
  function showRingAt(x, y, occluded, hp) {
    ensureFrame();
    if (!ring) return;
    const local = localOf(x, y);
    if (!local) return hideRing();
    ring.style.left = local.x + "px";
    ring.style.top = local.y + "px";
    ring.style.borderColor = occluded ? "rgba(200,200,210,.8)" : "rgba(255,90,90,.95)";
    ring.style.borderStyle = occluded ? "dashed" : "solid";
    ring.style.display = "block";
    if (hp != null) {
      hpLabel.style.left = (local.x + 16) + "px";
      hpLabel.style.top = (local.y - 8) + "px";
      hpLabel.textContent = Math.round(hp) + "%";
      hpLabel.style.color = hp > 50 ? "#9f9" : hp > 25 ? "#fd7" : "#f88";
      hpLabel.style.display = "block";
    } else hpLabel.style.display = "none";
  }
  function hideRing() {
    if (ring) ring.style.display = "none";
    if (hpLabel) hpLabel.style.display = "none";
  }
  function updateDebug() {
    if (!debugEl) return;
    if (cfg.debug === false) { debugEl.style.display = "none"; return; }
    debugEl.style.display = "block";
    debugEl.textContent =
      (aimKeyHeld ? "HELD" : "idle") + " d=" + lastStats.dist +
      " hp=" + (lastStats.hp == null ? "-" : Math.round(lastStats.hp)) + "%" +
      " sx" + (cfg.signX ?? 1) + " sy" + (cfg.signY ?? 1) + " disp" + dispatched +
      ((cfg.leadMs ?? 0) > 0 ? " ld" + (lastStats.lead ?? 0) + " v" + (lastStats.vx ?? 0) + "," + (lastStats.vy ?? 0) : "") +
      " | " + cfg.key + " cone" + cfg.conePx;
  }

  // HP 標籤池＋離屏箭頭池（全部掛喺 ringFrame 入面，跟 zoom 補償一致）
  function poolDiv(pool, i, css) {
    if (!pool[i]) {
      const d = document.createElement("div");
      d.style.cssText = "all:initial;position:absolute;pointer-events:none;white-space:nowrap;" + css;
      ringFrame.appendChild(d);
      pool[i] = d;
    }
    return pool[i];
  }
  function hidePools(pool) { for (const d of pool) if (d) d.style.display = "none"; }

  function updateInfo(foes, cvr) {
    ensureFrame();
    if (!ringFrame) return;
    const fr = ringFrame.getBoundingClientRect();
    const put = (d, x, y) => {
      const l = ringPosition({ x, y }, fr);
      if (!l) { d.style.display = "none"; return; }
      d.style.left = l.x + "px"; d.style.top = l.y + "px"; d.style.display = "block";
    };
    let li = 0, ai = 0;
    for (const f of foes) {
      if (f.onScreen) {
        if (cfg.hpAll && f.hp != null && li < 12) {
          const d = poolDiv(labelPool, li++, "font:700 10px system-ui;text-shadow:0 0 3px #000");
          d.textContent = Math.round(f.hp) + "%";
          d.style.color = f.hp > 50 ? "#9f9" : f.hp > 25 ? "#fd7" : "#f88";
          d.style.opacity = f.occluded ? "0.55" : "1";
          put(d, f.x + 46, f.y - 46);
        }
      } else if (cfg.arrows && ai < 8) {
        const ang = Math.atan2(f.y - (cvr.top + cvr.height / 2), f.x - (cvr.left + cvr.width / 2));
        const mx = cvr.width / 2 - 26, my = cvr.height / 2 - 26;
        const t = Math.min(mx / Math.abs(Math.cos(ang) || 1e-6), my / Math.abs(Math.sin(ang) || 1e-6));
        const px = cvr.left + cvr.width / 2 + Math.cos(ang) * t;
        const py = cvr.top + cvr.height / 2 + Math.sin(ang) * t;
        const d = poolDiv(arrowPool, ai++, "width:0;height:0;border-left:7px solid transparent;border-right:7px solid transparent;border-bottom:12px solid #f66");
        d.style.borderBottomColor = f.hp == null ? "#f66" : f.hp > 50 ? "#9f9" : f.hp > 25 ? "#fd7" : "#f88";
        d.style.transform = "translate(-50%,-50%) rotate(" + (ang * 180 / Math.PI + 90) + "deg)";
        d.style.opacity = f.occluded ? "0.5" : "0.9";
        put(d, px, py);
      }
    }
    for (let i = li; i < labelPool.length; i++) if (labelPool[i]) labelPool[i].style.display = "none";
    for (let i = ai; i < arrowPool.length; i++) if (arrowPool[i]) arrowPool[i].style.display = "none";
  }

  function dispatchMouseMove(dx, dy) {
    try {
      window.dispatchEvent(new MouseEvent("mousemove", {
        movementX: dx, movementY: dy, buttons: heldButtons | (autoFireOn ? 1 : 0), bubbles: true, cancelable: true, view: window,
      }));
      dispatched++;
    } catch (e) {}
  }

  // ── 預判提前量（v2.2）：由 page bridge 寫入嘅 <html data-sdgw-fr> 讀 sim frame ──
  // （世界座標＋鏡頭；isolated world 讀唔到頁面 window，所以經 DOM attribute 傳）
  // 投影公式（對 1262×708 canvas 實測擬合）：s_x = -K*(a·r)/(a·f)、s_y = -K*(a·u)/(a·f)，
  // K = canvasHeight × 1.2217（垂直 FOV≈45.3°），f=normalize(look-cam)、r=cross(f,up)、u=r×f。
  // 敵人世界速度用同一 unit Id 嘅 Pos 差／tick 差計（唔用螢幕速度：鏡頭跟住目標時會自我抵消）。
  let frRaw = null, fr = null, lastProj = null;
  let intX = 0, intY = 0;     // 積分項（消除穩態偏差）；放開自瞄鍵清零
  const velMap = new Map();   // unit id -> { t, x,y,z, vx,vy,vz, seen }
  let selfVel = null;         // 自己（相機）世界速度 — 橫移視差補償用
  function readBridge(now) {
    try {
      const raw = document.documentElement.getAttribute("data-sdgw-fr");
      if (!raw || raw === frRaw) return fr;
      frRaw = raw;
      const d = JSON.parse(raw);
      if (!d || !Array.isArray(d.cam) || !Array.isArray(d.look) || !Array.isArray(d.u)) { fr = null; return null; }
      for (const r of d.u) {
        const id = r[0], X = r[5], Y = r[6], Z = r[7];
        const p = velMap.get(id);
        if (p) {
          const dtT = d.t - p.t;
          if (dtT > 0) {
            const dt = Math.min(0.5, dtT / 60);
            const a = 1 - Math.exp(-dt / 0.06);
            p.vx += ((X - p.x) / dt - p.vx) * a;
            p.vy += ((Y - p.y) / dt - p.vy) * a;
            p.vz += ((Z - p.z) / dt - p.vz) * a;
            p.x = X; p.y = Y; p.z = Z; p.t = d.t;
          }
          p.seen = now;
        } else {
          velMap.set(id, { t: d.t, x: X, y: Y, z: Z, vx: 0, vy: 0, vz: 0, seen: now });
        }
      }
      for (const [id, v] of velMap) if (now - v.seen > 1000) velMap.delete(id);
      // 自己速度（由自己 Pos 差／tick 差；用嚟做「自己橫移」視差補償）
      if (d.me && Array.isArray(d.me.p)) {
        const p = d.me.p;
        if (!selfVel) selfVel = { t: d.t, x: p[0], y: p[1], z: p[2], vx: 0, vy: 0, vz: 0 };
        const dtT = d.t - selfVel.t;
        if (dtT > 0) {
          const dt = Math.min(0.5, dtT / 60);
          const ddx = (p[0] - selfVel.x) / dt, ddy = (p[1] - selfVel.y) / dt, ddz = (p[2] - selfVel.z) / dt;
          if (Math.hypot(ddx, ddy, ddz) > 6000) { selfVel.vx = selfVel.vy = selfVel.vz = 0; }  // 重生／瞬移
          else {
            const a = 1 - Math.exp(-dt / 0.06);
            selfVel.vx += (ddx - selfVel.vx) * a;
            selfVel.vy += (ddy - selfVel.vy) * a;
            selfVel.vz += (ddz - selfVel.vz) * a;
          }
          selfVel.x = p[0]; selfVel.y = p[1]; selfVel.z = p[2]; selfVel.t = d.t;
        }
        d.me.vx = selfVel.vx; d.me.vy = selfVel.vy; d.me.vz = selfVel.vz;
      }
      fr = { t: d.t, team: d.team, cam: d.cam, look: d.look, units: d.u, me: d.me || null,
        lk: (typeof d.lk === "number" ? d.lk : -1) };   // -1 = 舊 bridge 冇這欄
      return fr;
    } catch (e) { return fr; }
  }
  function basisOf(cam, look) {
    let fx = look[0] - cam[0], fy = look[1] - cam[1], fz = look[2] - cam[2];
    const fl = Math.hypot(fx, fy, fz) || 1; fx /= fl; fy /= fl; fz /= fl;
    let rx = -fz, rz = fx;
    const rl = Math.hypot(rx, rz) || 1; rx /= rl; rz /= rl;
    return {
      f: [fx, fy, fz],
      r: [rx, 0, rz],
      u: [-rz * fy, rz * fx - rx * fz, rx * fy],
    };
  }
  // 名牌座標配對去 frame 嘅敵 unit（回傳 index 或 -1）
  function matchFoe(best, cx, cy, K) {
    if (!fr) return -1;
    const b = basisOf(fr.cam, fr.look), cam = fr.cam;
    let bi = -1, bd = 90;
    for (let i = 0; i < fr.units.length; i++) {
      const u = fr.units[i];
      if (u[1] === fr.team) continue;
      const ax = u[5] - cam[0], ay = u[6] - cam[1], az = u[7] - cam[2];
      const af = ax * b.f[0] + ay * b.f[1] + az * b.f[2];
      if (!(af > 50)) continue;
      const px = cx - K * (ax * b.r[0] + az * b.r[2]) / af;
      const py = cy - K * (ax * b.u[0] + ay * b.u[1] + az * b.u[2]) / af;
      const d = Math.abs(px - best.x) + Math.abs(py - best.y - 33);
      if (d < bd) { bd = d; bi = i; }
    }
    return bi;
  }
  // 我哋係唔係喺敵人背後（critBack 2× 條件）：敵人 forward=(sin yaw, cos yaw)
  // 背向錐 = backAngle 2.356 rad (135°) → 點積 < -cos(67.5°) = -0.383
  function isBehind(u) {
    const mp = fr && fr.me && fr.me.p;
    if (!mp || !u) return false;
    const dx = mp[0] - u[5], dz = mp[2] - u[7];
    const L = Math.hypot(dx, dz);
    if (!(L > 1)) return false;
    const yaw = +u[9] || 0;
    return (dx * Math.sin(yaw) + dz * Math.cos(yaw)) / L < -0.383;
  }

  // 將 best（名牌螢幕座標）配對去 frame 嘅敵 unit，回傳螢幕空間 lead（px）
  function leadFor(best, cx, cy, K) {
    // 有效提前量 = 飛行時間 + 額外偏置 + 控制器滯後補償 lagCompMs
    // autoLead：飛行時間 = 距離(af) / (子彈速度×60)；bulletSpeed 0 = hitscan（即時命中 → 0ms）
    const lagMs = Math.max(0, +(cfg.lagCompMs ?? 0));
    if (!(lagMs > 0) && !(+(cfg.leadBias ?? 0) > 0) && !(+(cfg.leadMs ?? 0) > 0)) return null;
    if (!fr) return null;
    const b = basisOf(fr.cam, fr.look), cam = fr.cam;
    // 名牌位置 vs 投影位置配對（projected = 螢幕座標；名牌 anchor 低 ~33px，容差 90）
    let bi = -1, bd = 90;
    for (let i = 0; i < fr.units.length; i++) {
      const u = fr.units[i];
      if (u[1] === fr.team) continue;
      const ax = u[5] - cam[0], ay = u[6] - cam[1], az = u[7] - cam[2];
      const af = ax * b.f[0] + ay * b.f[1] + az * b.f[2];
      if (!(af > 50)) continue;
      const px = cx - K * (ax * b.r[0] + az * b.r[2]) / af;
      const py = cy - K * (ax * b.u[0] + ay * b.u[1] + az * b.u[2]) / af;
      const d = Math.abs(px - best.x) + Math.abs(py - best.y - 33);
      if (d < bd) { bd = d; bi = i; }
    }
    if (bi < 0) return null;
    const u = fr.units[bi], v = velMap.get(u[0]);
    if (!v) return null;
    const ax = u[5] - cam[0], ay = u[6] - cam[1], az = u[7] - cam[2];
    const af = ax * b.f[0] + ay * b.f[1] + az * b.f[2];
    if (!(af > 50)) return null;
    let flightMs;
    const mw = fr.me && fr.me.wd ? fr.me.wd[fr.me.w | 0] : null;
    if (cfg.autoLead !== false && mw && mw.length > 7) {
      const bs = mw[7] | 0;
      flightMs = bs > 0 ? Math.min(1500, af / (bs * 60) * 1000) : 0;   // hitscan → 0ms
    } else {
      flightMs = Math.max(0, +(cfg.leadMs ?? 0));
    }
    const leadMs = flightMs + Math.max(0, +(cfg.leadBias ?? 0)) + lagMs;
    const k = leadMs / 1000;   // k 已包含 飛行時間 + bias + lagCompMs（τ）
    // 自己橫移要補嘅只係「控制器滯後」τ 嗰部分（子彈飛行嘅提前量只用敵人速度）：
    //   lead = -K/af * [ V_target*(leadMs+τ) - V_self*τ ]
    const kS = lagMs / 1000;
    const sv = (cfg.selfLead !== false && fr.me) ? fr.me : null;
    const wvx = v.vx * k - (sv ? (sv.vx || 0) * kS : 0);
    const wvy = v.vy * k - (sv ? (sv.vy || 0) * kS : 0);
    const wvz = v.vz * k - (sv ? (sv.vz || 0) * kS : 0);
    let lx = -K * (wvx * b.r[0] + wvz * b.r[2]) / af;
    let ly = -K * (wvx * b.u[0] + wvy * b.u[1] + wvz * b.u[2]) / af;
    const lm = Math.hypot(lx, ly), cap = Math.max(10, +(cfg.leadMaxPx ?? 130));
    if (lm > cap) { lx *= cap / lm; ly *= cap / lm; }
    let proj = null;
    {
      const px = cx - K * (ax * b.r[0] + az * b.r[2]) / af;
      const py = cy - K * (ax * b.u[0] + ay * b.u[1] + az * b.u[2]) / af;
      const ah = +u[8] || 0;
      proj = { px: px, py: py, af: af, ah: ah, oy: K * ah * b.u[1] / af };
      lastProj = proj;
    }
    return { x: lx, y: ly, vx: v.vx, vy: v.vy, vz: v.vz, proj: proj };
  }

  // 目標命中盒中心：Pos + aimHeight×k（k=aimHeightMul，預設 0.5 即軀幹中間）。
  // 用 0.5 而唔用 1.0：aimHeight(median 53.6) ≈ hurtHeight(median 54) → aimHeight 係全身高度，
  // 瞄 1.0 就係頭頂邊緣（capsule 邊界，余量細）；瞄中間余量最大。
  function aimPointFor(ld) {
    if (!ld || !ld.proj) return null;
    if (cfg.aimCenter === false) return null;
    if (!(ld.proj.ah > 4)) return null;
    const m = Math.max(0.2, Math.min(1, +(cfg.aimHeightMul ?? 0.5)));
    return { x: ld.proj.px, y: ld.proj.py - ld.proj.oy * m };
  }

  // ── 自動開火／自動換武裝（v2.4）────────────────────────────────────────────
  // 自動開火：準星喺提前量點 firePx 內＋武器 ready 才開槍（唔浪費子彈）；半自動武器逐發 click。
  // 自動換武裝：當前武器 0 彈 → 按鍵切去同形態另一把有彈嘅（非近戰優先，其次剩彈多）。
  let autoFireOn = false, firePulseUntil = 0, lastSwitchAt = 0, blindNext = 0;
  function setAutoFire(on) {
    if (on === autoFireOn) return;
    autoFireOn = on;
    try {
      const cv = mainCanvas() || window;
      if (!on && (heldButtons & 1)) return;   // 玩家真係仲按住左鍵 → 唔好幫佢放開
      cv.dispatchEvent(new MouseEvent(on ? "mousedown" : "mouseup", {
        button: 0, buttons: on ? 1 : 0, bubbles: true, cancelable: true, view: window,
      }));
    } catch (e) {}
  }
  function weaponKeyCode(k) {
    try {
      const km = JSON.parse(localStorage.getItem("sdg.keys") || "{}");
      const c = km && km["weapon" + (k + 1)];
      if (c) return c;
    } catch (e) {}
    return "Digit" + (k + 1);
  }
  function switchWeapon(k) {
    const code = weaponKeyCode(k);
    try {
      for (const type of ["keydown", "keyup"]) window.dispatchEvent(new KeyboardEvent(type, { code, bubbles: true, cancelable: true }));
    } catch (e) {}
    lastSwitchAt = performance.now();
  }
  // 武器持續 DPS 估分（power / 每發佔用 tick：coolTime + 每發回彈 chargeTicks/bullet）
  function dpsOf(d, s) {
    if (!d || d[4] === 1) return -1;            // 近戰唔計
    const power = d[8] > 0 ? d[8] : 0;
    if (!power) return 0;
    const cool = Math.max(1, d[1] | 0), chg = Math.max(0, d[2] | 0), bul = (d[0] | 0) > 0 ? (d[0] | 0) : 1;
    return power / (cool + chg / bul);
  }
  function autoSwitchWeapon(now, engaged) {
    const me = fr && fr.me;
    if (!me || cfg.autoSwitch === false) return;
    const cur = me.w | 0, sl = me.sl || [], wd = me.wd || [], ns = me.ns | 0;
    const s0 = sl[cur] || [0, 0, 0], d0 = wd[cur] || null;
    if (!d0) return;
    const empty = d0[0] > 0 && s0[0] <= 0;        // 真係冇彈（近戰／無限彈 d0[0]===0 唔算）
    const cooling = s0[1] > 0;                    // 仲冷卻中
    const rapid = !empty && cooling && cfg.rapidSwap !== false && engaged;   // 交替射擊
    if (!empty && !rapid) return;
    const cd = empty ? 600 : Math.max(40, +(cfg.rapidCd ?? 80));
    if (now - lastSwitchAt < cd) return;
    const base = cur - (cur % 3), ck = cur % 3;
    let pick = -1, best = -1e9;
    for (let k = 0; k < 3; k++) {
      const i = base + k;
      if (i === cur) continue;
      const d2 = wd[i], s2 = sl[i] || [0, 0, 0];
      if (!d2) continue;
      if (ns && ((ck === 0 && k === 1) || (ck === 1 && k === 0))) continue;   // 機體 noSwap01：0↔1 唔准互換
      if (d2[4] === 1) continue;                 // 唔自動換去近戰
      if (d2[0] > 0 && s2[0] <= 0) continue;     // 冇彈
      if (rapid && s2[1] > 0) continue;          // 交替射擊：要 ready
      const dps = dpsOf(d2, s2);
      const score = (d2[4] === 1 ? 0 : 1000) + (d2[3] === 1 ? 30 : 0) + dps * 10 + (rapid ? -k * 0.01 : 0);
      if (score > best) { best = score; pick = k; }
    }
    if (pick >= 0) switchWeapon(pick);
  }

  function frame() {
    if (!running) return;
    requestAnimationFrame(frame);
    const cv = mainCanvas();
    if (!cv) { hideRing(); hidePools(labelPool); hidePools(arrowPool); updateDebug(); return; }
    const cvr = cv.getBoundingClientRect();
    const cx = cvr.left + cvr.width / 2, cy = cvr.top + cvr.height / 2;
    const foes = scanFoes(cv, cvr);
    const now = performance.now();
    readBridge(now);
    const K = cvr.height * 1.2217;

    // 選目標：最近 onScreen（v1.8 規則）＋ 20% 位置黏滯；「背對我們」嘅敵人加權（critBack ×2）
    let best = null, bd = 1e9;
    if (cfg.enabled && aimKeyHeld) {
      let near = null, nd = 1e9;
      for (const p of foes) {
        if (!p.onScreen) continue;
        const d0 = Math.hypot(p.x - cx, p.y - cy);
        if (d0 > cfg.conePx) continue;
        let bk = 0;
        const bi = matchFoe(p, cx, cy, K);
        if (bi >= 0 && isBehind(fr.units[bi])) bk = 1;
        p.bk = bk;
        const w = (cfg.backPref !== false && bk) ? 0.75 : 1;
        const d = d0 * w;
        if (d < nd) { nd = d; near = p; }
      }
      if (prevTarget && performance.now() - prevTargetAt < 250) {
        let cur = null, cd = 1e9;
        for (const p of foes) {
          if (!p.onScreen) continue;
          const tp = Math.hypot(p.x - prevTarget.x, p.y - prevTarget.y);
          if (tp < cd) { cd = tp; cur = p; }
        }
        if (cur && cd < 60) {
          const curD = Math.hypot(cur.x - cx, cur.y - cy);
          const cw = (cfg.backPref !== false && cur.bk) ? 0.75 : 1;
          if (curD <= cfg.conePx && (!near || curD * cw <= nd * 1.25)) { best = cur; bd = curD; }
        }
      }
      if (!best && near) { best = near; bd = Math.hypot(near.x - cx, near.y - cy); }
    }
    if (best) { prevTarget = { x: best.x, y: best.y }; prevTargetAt = performance.now(); }

    updateInfo(foes, cvr);
    flushLog(now);

    // 近戰武器：唔自瞄（cfg.meleeNoAim，預設開）→ 即刻放手＋唔派滑鼠事件
    const wdef = (fr && fr.me && fr.me.wd) ? fr.me.wd[fr.me.w | 0] : null;
    const meleeNow = !!(wdef && wdef[4] === 1);
    if (best && meleeNow && cfg.meleeNoAim !== false) {
      if (autoFireOn) setAutoFire(false);
      lastStats = { active: false, locked: false, melee: true, dist: Math.round(bd), gain: +gain.toFixed(3), cone: cfg.conePx, dispatched };
      if (loggedActive) { loggedActive = false; dlog("melee idle"); }
      lastT = now;
      hideRing();
      updateDebug();
      return;
    }

    if (!best) {
      if (autoFireOn) setAutoFire(false);
      lastStats = { active: false, locked: false, dist: bd === 1e9 ? -1 : Math.round(bd), gain: +gain.toFixed(3), cone: cfg.conePx, dispatched };
      if (loggedActive) { loggedActive = false; dlog("idle"); }
      lastT = now;
      hideRing();
      updateDebug();
      return;
    }
    if (cfg.showRing !== false) showRingAt(best.x, best.y, best.occluded, best.hp);
    else hideRing();
    if (!loggedActive) { loggedActive = true; dlog("lock hp=" + (best.hp == null ? "-" : Math.round(best.hp))); }

    // 預判提前量（世界速度 → 螢幕偏移；leadFor 內部已計埋控制器滯後補償 lagCompMs）
    const ld = leadFor(best, cx, cy, K);
    const leadX = ld ? ld.x : 0, leadY = ld ? ld.y : 0;
    // 瞄準點：優先命中盒中心（投影 Pos + aimHeight，按距離縮放）；冇 bridge 就退回名牌點
    const ap = aimPointFor(ld);
    const ax0 = ap ? ap.x : best.x, ay0 = ap ? ap.y : best.y;
    const ex = ax0 + leadX - cx, ey = ay0 + leadY - cy;

    // 純 P 指數收斂（v1.8 控制律）＋ 固定正確符號；加細積分項消除穩態偏差（遠距小目標靠佢）
    const dt = Math.min(0.1, Math.max(0.004, (now - lastT) / 1000));
    lastT = now;
    const g = 1 - Math.exp(-9 * (cfg.strength || 1) * dt);
    const scale = mouseScale();
    if (cfg.integral !== false) {
      const em = Math.hypot(ex, ey);
      if (em < 80) {
        intX = Math.max(-20, Math.min(20, intX + ex * dt * 1.2));
        intY = Math.max(-20, Math.min(20, intY + ey * dt * 1.2));
      } else { intX *= 0.9; intY *= 0.9; }
    } else { intX = intY = 0; }
    const dx = (cfg.signX ?? 1) * (ex * g + intX * g);
    const dy = (cfg.signY ?? 1) * (ey * g + intY * g);

    // 誤差細嗰陣收細抖動（遠距離細目標要更穩）
    const jitK = Math.hypot(ex, ey) < 30 ? 0.025 : 0.06;
    const jitter = () => (Math.random() - 0.5) * jitK * Math.max(6, Math.abs(dx) + Math.abs(dy));
    const stepX = Math.max(-50, Math.min(50, dx + jitter()));
    const stepY = Math.max(-50, Math.min(50, dy + jitter()));
    if (Math.random() > 0.03) dispatchMouseMove(stepX / scale, stepY / scale);

    // 自動換武器：冇彈 → 換槍；冷卻中 → 交替射擊（切去 ready 嘅槍）加快射速
    const lockedOn = Math.hypot(ex, ey) <= (cfg.firePx ?? 18) * 1.5;
    autoSwitchWeapon(now, cfg.enabled && aimKeyHeld && cfg.autoFire !== false && lockedOn);

    // 自動開火（要有 bridge 嘅 me 資料）：誤差細＋武器 ready 才开枪；半自動武器逐發 click
    if (cfg.autoFire !== false) {
      const me = fr && fr.me;
      if (me) {
        const cur = me.w | 0, sl = (me.sl || [])[cur] || [0, 0, 0], dp = (me.wd || [])[cur] || null;
        const hasAmmo = !dp || dp[0] === 0 || sl[0] > 0;
        const autoW = !dp || dp[3] === 1;
        // 綠框閘：遊戲自己嘅 aimHit（sim.view().aimHit）＝遊戲認為準星已對住敵人
        const greenOk = cfg.aimHitGate === false || fr.lk < 0 || fr.lk === 1;
        const wantBase = cfg.enabled && aimKeyHeld && hasAmmo && greenOk && Math.hypot(ex, ey) <= (cfg.firePx ?? 18);
        if (autoFireOn) {
          if (!wantBase) { if (now >= firePulseUntil) setAutoFire(false); }
          else if (!autoW && now >= firePulseUntil) setAutoFire(false);
        } else if (wantBase && sl[1] <= 0) {
          setAutoFire(true);
          if (!autoW) firePulseUntil = now + 45;
        }
      } else {
        // 冇 bridge（boost.js MAIN world 未跑／Chrome 舊過 111）：後備自動開火
        // 只用誤差閘 ＋ 定時脈衝（冇武器資料，唔知 Cool／彈量，靠遊戲自己忽略）
        const wantB = cfg.enabled && aimKeyHeld && Math.hypot(ex, ey) <= (cfg.firePx ?? 18);
        if (wantB) {
          if (!autoFireOn && now >= blindNext) { setAutoFire(true); firePulseUntil = now + 45; blindNext = now + 160; }
          else if (autoFireOn && now >= firePulseUntil) setAutoFire(false);
        } else if (autoFireOn) setAutoFire(false);
      }
    } else if (autoFireOn) setAutoFire(false);

    lastStats = {
      active: true, locked: true, dist: Math.round(bd), gain: +g.toFixed(3), cone: cfg.conePx,
      sx: (cfg.signX ?? 1), sy: (cfg.signY ?? 1), dispatched, hp: best.hp,
      lead: Math.round(Math.hypot(leadX, leadY)), vx: ld ? Math.round(ld.vx) : 0, vy: ld ? Math.round(ld.vy) : 0, vz: ld ? Math.round(ld.vz) : 0,
      ex: Math.round(ex), ey: Math.round(ey), lk: fr ? fr.lk : -1, bk: best && best.bk ? 1 : 0,
      br: fr ? 1 : 0, me: (fr && fr.me) ? 1 : 0,
      bx: Math.round(best.x), by: Math.round(best.y),
      ppx: lastProj ? Math.round(lastProj.px) : null, ppy: lastProj ? Math.round(lastProj.py) : null,
      paf: lastProj ? Math.round(lastProj.af) : null, pah: lastProj ? +lastProj.ah.toFixed(1) : null, poy: lastProj ? Math.round(lastProj.oy) : null,
    };
    updateDebug();
  }

  function start() {
    if (running) return;
    running = true;
    ensureFrame();
    requestAnimationFrame(frame);
  }
  start();

  try {
    chrome.runtime.onMessage.addListener((msg, _s, sendResponse) => {
      if (msg && msg.type === "sdgw-aim-stats") sendResponse({ ...lastStats, key: cfg.key, enabled: cfg.enabled });
      if (msg && msg.type === "sdgw-aim-cfg") sendResponse({ ...cfg });
      if (msg && msg.type === "sdgw-aim-log") sendResponse({ log: logRing.slice(-80) });
    });
  } catch (e) {}

  // test hook
  window.__sdgwAim = {
    cfg: () => ({ ...cfg }),
    set: (o) => { Object.assign(cfg, o); applyCfg(); },
    stats: () => ({ ...lastStats }),
    press: (down) => { aimKeyHeld = down; },
    scan: () => { const cv = mainCanvas(); return cv ? scanFoes(cv, cv.getBoundingClientRect()) : []; },
    log: () => logRing.slice(-80),
  };
})();