// SDGW 自瞄輔助 — 一鍵更新頁（chrome-extension://…/update.html）
// 由 GitHub raw 拉最新檔案，用 File System Access API 寫返 extension 資料夾，再 chrome.runtime.reload()。
const REPO = "s1215690/sdgw-aim";
const BRANCH = "main";
const RAW = `https://raw.githubusercontent.com/${REPO}/${BRANCH}/`;
const FILES = ["manifest.json", "content.js", "boost.js", "popup.html", "popup.js", "update.html", "update.js"];

const curEl = document.getElementById("cur");
const latEl = document.getElementById("lat");
const statusEl = document.getElementById("status");

curEl.textContent = chrome.runtime.getManifest().version;

function log(s) { statusEl.textContent += "\n" + s; }
function say(s) { statusEl.textContent = s; }

async function fetchRaw(path) {
  const r = await fetch(RAW + path + "?t=" + Date.now(), { cache: "no-store" });
  if (!r.ok) throw new Error(path + " → HTTP " + r.status);
  return r.text();
}

// ── IndexedDB 存 directory handle ──
function idbOpen() {
  return new Promise((res, rej) => {
    const r = indexedDB.open("sdgw-upd", 1);
    r.onupgradeneeded = () => r.result.createObjectStore("kv");
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
}
async function kvGet(k) {
  try {
    const db = await idbOpen();
    return await new Promise((res) => {
      const rq = db.transaction("kv", "readonly").objectStore("kv").get(k);
      rq.onsuccess = () => res(rq.result || null);
      rq.onerror = () => res(null);
    });
  } catch (e) { return null; }
}
async function kvSet(k, v) {
  try {
    const db = await idbOpen();
    await new Promise((res) => {
      const tx = db.transaction("kv", "readwrite");
      tx.objectStore("kv").put(v, k);
      tx.oncomplete = () => res();
      tx.onerror = () => res();
    });
  } catch (e) {}
}

let dirHandle = null;

async function getDir(needWrite) {
  if (!dirHandle) dirHandle = await kvGet("dir");
  if (!dirHandle) {
    if (!window.showDirectoryPicker) throw new Error("此 Chrome 不支援 showDirectoryPicker（要 Chrome 86+）");
    dirHandle = await window.showDirectoryPicker({ mode: needWrite ? "readwrite" : "read" });
    await kvSet("dir", dirHandle);
  }
  const opts = { mode: needWrite ? "readwrite" : "read" };
  if (await dirHandle.queryPermission(opts) !== "granted") {
    if (await dirHandle.requestPermission(opts) !== "granted") throw new Error("未取得資料夾寫入權限");
  }
  return dirHandle;
}

document.getElementById("checkBtn").addEventListener("click", async () => {
  say("檢查中…");
  try {
    const m = JSON.parse(await fetchRaw("manifest.json"));
    latEl.textContent = m.version;
    const cur = chrome.runtime.getManifest().version;
    log(m.version === cur ? "已是最新版本。" : `有新版本 ${m.version}（目前 ${cur}），按「下載並安裝最新版」。`);
  } catch (e) { log("檢查失敗：" + e.message); }
});

document.getElementById("installBtn").addEventListener("click", async () => {
  say("開始更新…");
  try {
    const num = await (async () => {
      const m = JSON.parse(await fetchRaw("manifest.json"));
      latEl.textContent = m.version;
      return m.version;
    })();
    log("最新版本 " + num);
    const dir = await getDir(true);
    for (const f of FILES) {
      const text = await fetchRaw(f);
      const fh = await dir.getFileHandle(f, { create: true });
      const w = await fh.createWritable();
      await w.write(text);
      await w.close();
      log("寫入 " + f + " (" + text.length + " bytes)");
    }
    log("全部寫入完成，2 秒後重新載入擴充功能…");
    setTimeout(() => { try { chrome.runtime.reload(); } catch (e) { log("要手動去 chrome://extensions 按重新載入：" + e.message); } }, 1500);
  } catch (e) {
    log("更新失敗：" + e.message + "（可以後備用：去 GitHub 下載 zip 解壓覆蓋，再喺 chrome://extensions 按重新載入）");
  }
});

document.getElementById("reloadBtn").addEventListener("click", () => {
  try { chrome.runtime.reload(); } catch (e) { log("重新載入失敗：" + e.message); }
});

// 開頁自動檢查一次
(async () => {
  try {
    const m = JSON.parse(await fetchRaw("manifest.json"));
    latEl.textContent = m.version;
    const cur = chrome.runtime.getManifest().version;
    say(m.version === cur ? "已是最新版本（" + cur + "）。" : "有新版本 " + m.version + "（目前 " + cur + "）。");
  } catch (e) { say("檢查失敗：" + e.message); }
})();
