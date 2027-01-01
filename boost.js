// SDGW 模擬資料抽取＋frame 橋 — MAIN world，document_start。
// 1) 截 sim-data.json 嘅 fetch，抽武器表 window.__sdgwWpn（自動開火／自動換武裝用）；
//    **唔會改任何數值**（舊版嘅氣消耗縮放功能已移除）。
// 2) 包住 /simpkg/sim.js 嘅 WebSim / WebMatch.prototype.frame()，把「自己鏡頭 +
//    每部機世界座標/血量」寫入 <html data-sdgw-fr="…">（isolated world 嘅 content.js
//    讀唔到頁面 window，所以用 DOM attribute 傳）。
(function () {
  "use strict";
  if (window.__sdgwBridgeInstalled) return;
  window.__sdgwBridgeInstalled = true;

  var origFetch = window.fetch;

  // 由 sim-data.json 抽武器表（自動換武裝／自動開火用）：id → [bullet, coolTime, chargeTicks, autoFire, melee, range, magazine, bulletSpeed]
  function buildWpn(txt) {
    try {
      var data = JSON.parse(txt);
      var wpn = {};
      var ms = (data.SimConfig && data.SimConfig.original && data.SimConfig.original.machines) || [];
      for (var i = 0; i < ms.length; i++) {
        var ws = ms[i].weapons || [];
        for (var k = 0; k < ws.length; k++) {
          var w = ws[k];
          if (w && w.id > 0) wpn[w.id] = [w.bullet | 0, w.coolTime | 0, w.chargeTicks | 0, w.autoFire ? 1 : 0, w.melee ? 1 : 0, w.range | 0, w.magazine ? 1 : 0, w.bulletSpeed | 0, w.power | 0];
        }
      }
      window.__sdgwWpn = wpn;
      var nsm = {}, mc = {};
      for (var q = 0; q < ms.length; q++) { nsm[q] = ms[q].noSwap01 ? 1 : 0; mc[q] = ms[q].aimHeight || 0; }
      window.__sdgwNs = nsm; window.__sdgwMc = mc;
    } catch (e) {}
  }

  if (typeof origFetch === "function") {
    window.fetch = function (input, init) {
      var url = typeof input === "string" ? input : (input && input.url) || "";
      var p = origFetch.apply(this, arguments);
      if (!/sim-data\.json/i.test(url)) return p;
      if (window.__sdgwWpn) return p;
      return p.then(function (res) {
        if (!res || !res.ok) return res;
        try { res.clone().text().then(buildWpn).catch(function () {}); } catch (e) {}
        return res;
      });
    };
  }

  // ── SIM frame 橋（預判提前量／自動開火用）──────────────────────────────────
  // 包住 /simpkg/sim.js 嘅 WebSim / WebMatch.prototype.frame()，每次 frame 把
  // 「自己鏡頭 + 每部機世界座標/血量」寫入 <html data-sdgw-fr="…">（isolated world 嘅
  // content.js 讀唔到頁面 window，所以用 DOM attribute 傳）。
  (function frameBridge() {
    var wrapped = false;
    function publish(str, sim) {
      try {
        var j = JSON.parse(str);
        var us = j.Units || [];
        var me = null, meIdx = -1;
        for (var i = 0; i < us.length; i++) if (us[i].HasCamera) { me = us[i]; meIdx = i; break; }
        if (!me) return;
        var look = me.CamLook;
        if (typeof look === "string") look = JSON.parse(look);
        var cam = me.CamPos;
        if (!cam || !look) return;
        var out = {
          t: j.Tick, team: me.Team,
          cam: [Math.round(cam.X), Math.round(cam.Y), Math.round(cam.Z)],
          look: [Math.round(look.X), Math.round(look.Y), Math.round(look.Z)],
          u: [],
        };
        for (var k = 0; k < us.length; k++) {
          var u = us[k];
          if (u.Active === false || u.Dead) continue;
          out.u.push([u.Id, u.Team, u.M, Math.round(u.Hp), Math.round(u.HpMax || 0),
            Math.round(u.Pos.X * 10) / 10, Math.round(u.Pos.Y * 10) / 10, Math.round(u.Pos.Z * 10) / 10,
            Math.round(((window.__sdgwMc && window.__sdgwMc[u.Machine]) || 0) * 10) / 10,
            Math.round((u.Yaw || 0) * 1000) / 1000]);
        }
        // 自己嘅武器狀態（自動開火／自動換武裝用）：Weapon=當前槽、Slots=[Bullets,Cool,Charge]、Ws=武器 id 表
        try {
          var wsArr = me.Ws || [], slArr = me.Slots || [], wd = [], sl = [];
          for (var z = 0; z < wsArr.length; z++) {
            wd.push((window.__sdgwWpn && window.__sdgwWpn[wsArr[z]]) || null);
            var so = slArr[z] || {};
            sl.push([so.Bullets | 0, Math.round(so.Cool || 0), Math.round(so.Charge || 0)]);
          }
          out.me = { w: me.Weapon | 0, sl: sl, wd: wd, f: me.Form ? 1 : 0,
            ns: (window.__sdgwNs && window.__sdgwNs[me.Machine]) ? 1 : 0,
            p: [Math.round(me.Pos.X * 10) / 10, Math.round(me.Pos.Y * 10) / 10, Math.round(me.Pos.Z * 10) / 10] };
        } catch (e) {}
        // 遊戲自己嘅 aimHit（= 準星對住敵人「綠框」狀態，來自 sim.view(me).aimHit）
        try {
          out.lk = 0;
          if (sim && typeof sim.view === "function" && meIdx >= 0) {
            var vv = sim.view(meIdx);
            if (typeof vv === "string" && vv.indexOf('"aimHit":true') >= 0) out.lk = 1;
          }
        } catch (e) {}
        document.documentElement.setAttribute("data-sdgw-fr", JSON.stringify(out));
      } catch (e) {}
    }
    function wrap(C) {
      if (!C || C.__sdgwFr || !C.prototype || typeof C.prototype.frame !== "function") return;
      var orig = C.prototype.frame;
      C.prototype.frame = function () {
        var out = orig.apply(this, arguments);
        if (typeof out === "string") publish(out, this);
        return out;
      };
      C.__sdgwFr = true;
      wrapped = true;
    }
    function wait() {
      if (wrapped) return;
      var es = performance.getEntriesByType("resource") || [];
      for (var i = 0; i < es.length; i++) {
        if (/\/simpkg\/sim\.js/.test(es[i].name)) {
          import(es[i].name).then(function (m) {
            wrap(m.WebSim); wrap(m.WebMatch);
            if (!wrapped) setTimeout(wait, 500);
          }).catch(function () { setTimeout(wait, 500); });
          return;
        }
      }
      setTimeout(wait, 300);
    }
    wait();
  })();
})();
