const toggle = document.getElementById("toggle");
const strength = document.getElementById("strength");
const ringEl = document.getElementById("ring");
const aimY = document.getElementById("aimY");
const aimX = document.getElementById("aimX");
const hpAllEl = document.getElementById("hpAll");
const xrayEl = document.getElementById("xray");
const arrowsEl = document.getElementById("arrows");
const coneEl = document.getElementById("cone");
const debugEl = document.getElementById("debug");
const keyBtn = document.getElementById("keyBtn");
const keyInfo = document.getElementById("keyInfo");
const aimStats = document.getElementById("aimStats");
const logBox = document.getElementById("logBox");
const autoLeadEl = document.getElementById("autoLead");
const leadBiasEl = document.getElementById("leadBias");
const leadBiasLbl = document.getElementById("leadBiasLbl");
const autoFireEl = document.getElementById("autoFire");
const autoSwitchEl = document.getElementById("autoSwitch");
const rapidSwapEl = document.getElementById("rapidSwap");
const aimHitGateEl = document.getElementById("aimHitGate");
const meleeNoAimEl = document.getElementById("meleeNoAim");
const firePxEl = document.getElementById("firePx");
const firePxLbl = document.getElementById("firePxLbl");
const updBtn = document.getElementById("updBtn");
updBtn.addEventListener("click", () => {
  chrome.tabs.create({ url: chrome.runtime.getURL("update.html") });
});

const FW_LABEL = { fire: "開火中", cool: "武器冷卻", noammo: "冇彈／等回彈", green0: "綠框未出", err: "誤差>firePx", noaimkey: "未按自瞄鍵", off: "未啟用", nobridge: "冇bridge" };
const KEY_LABEL = (code) => {
  if (code === "Mouse2") return "右鍵";
  if (code === "Mouse1") return "中鍵";
  if (code === "Mouse0") return "左鍵";
  return code.replace(/^Key/, "").replace(/^Digit/, "");
};

function load() {
  chrome.storage.local.get(["sdgw_aim"], (o) => {
    const a = o.sdgw_aim || {};
    toggle.checked = a.enabled !== false;
    strength.value = a.strength || 1;
    ringEl.checked = a.showRing !== false;
    aimY.value = a.aimYOff ?? 40;
    aimX.value = a.aimXOff ?? 0;
    hpAllEl.checked = a.hpAll !== false;
    xrayEl.checked = a.xray !== false;
    arrowsEl.checked = a.arrows !== false;
    coneEl.value = a.conePx ?? 500;
    debugEl.checked = a.debug !== false;
    keyBtn.dataset.code = a.key || "Mouse2";
    keyBtn.textContent = KEY_LABEL(keyBtn.dataset.code);
    keyInfo.textContent = "按住 " + keyBtn.textContent + " 開始追蹤";
    autoLeadEl.checked = a.autoLead !== false;
    leadBiasEl.value = a.leadBias ?? 0;
    leadBiasLbl.textContent = (a.leadBias ?? 0) + "ms";
    autoFireEl.checked = a.autoFire !== false;
    autoSwitchEl.checked = a.autoSwitch !== false;
    rapidSwapEl.checked = a.rapidSwap !== false;
    aimHitGateEl.checked = a.aimHitGate !== false;
    meleeNoAimEl.checked = a.meleeNoAim !== false;
    firePxEl.value = a.firePx ?? 18;
    firePxLbl.textContent = (a.firePx ?? 18) + "px";
  });
}
function save() {
  chrome.storage.local.set({
    sdgw_aim: { enabled: toggle.checked, strength: parseFloat(strength.value), key: keyBtn.dataset.code || "Mouse2", showRing: ringEl.checked, aimYOff: parseInt(aimY.value, 10), aimXOff: parseInt(aimX.value, 10), hpAll: hpAllEl.checked, xray: xrayEl.checked, arrows: arrowsEl.checked, conePx: parseInt(coneEl.value, 10), debug: debugEl.checked, autoLead: autoLeadEl.checked, leadBias: parseInt(leadBiasEl.value, 10), autoFire: autoFireEl.checked, autoSwitch: autoSwitchEl.checked, rapidSwap: rapidSwapEl.checked, aimHitGate: aimHitGateEl.checked, meleeNoAim: meleeNoAimEl.checked, firePx: parseInt(firePxEl.value, 10) },
  });
}
firePxEl.addEventListener("input", () => { firePxLbl.textContent = firePxEl.value + "px"; });
firePxEl.addEventListener("change", save);
autoFireEl.addEventListener("change", save);
autoSwitchEl.addEventListener("change", save);
rapidSwapEl.addEventListener("change", save);
aimHitGateEl.addEventListener("change", save);
meleeNoAimEl.addEventListener("change", save);
leadBiasEl.addEventListener("input", () => { leadBiasLbl.textContent = leadBiasEl.value + "ms"; });
leadBiasEl.addEventListener("change", save);
autoLeadEl.addEventListener("change", save);
toggle.addEventListener("change", save);
strength.addEventListener("change", save);
ringEl.addEventListener("change", save);
aimY.addEventListener("change", save);
aimX.addEventListener("change", save);
hpAllEl.addEventListener("change", save);
xrayEl.addEventListener("change", save);
arrowsEl.addEventListener("change", save);
coneEl.addEventListener("change", save);
debugEl.addEventListener("change", save);

let capturing = false;
keyBtn.addEventListener("click", () => {
  capturing = true;
  keyBtn.textContent = "…";
  keyInfo.textContent = "按一個鍵或鼠鍵來綁定（Esc 取消）";
});
function bindCapture(code) {
  capturing = false;
  if (code === "Escape") { load(); return; }
  keyBtn.dataset.code = code;
  keyBtn.textContent = KEY_LABEL(code);
  keyInfo.textContent = "按住 " + KEY_LABEL(code) + " 開始追蹤";
  save();
}
addEventListener("keydown", (e) => {
  if (!capturing) return;
  e.preventDefault();
  bindCapture(e.code);
}, true);
addEventListener("mousedown", (e) => {
  if (!capturing) return;
  e.preventDefault();
  bindCapture(e.button === 2 ? "Mouse2" : e.button === 1 ? "Mouse1" : "Mouse0");
}, true);
addEventListener("contextmenu", (e) => { if (capturing) e.preventDefault(); }, true);

setInterval(() => {
  chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
    if (!tabs[0]) return;
    chrome.tabs.sendMessage(tabs[0].id, { type: "sdgw-aim-stats" }, (r) => {
      if (chrome.runtime.lastError || !r) { aimStats.textContent = "狀態：開一個 sd.yongpu.net 分頁"; logBox.textContent = "log：—"; return; }
      if (!r.enabled) { aimStats.textContent = "狀態：已停用"; return; }
      if (r.active) aimStats.textContent = "追蹤中｜誤差 " + r.dist + "px｜派咗 " + (r.dispatched || 0) + " 個事件｜bridge " + (r.br ? "✓" : "✗") + "｜me " + (r.me ? "✓" : "✗") + "｜綠框 " + (r.lk > 0 ? "✓" : (r.lk < 0 ? "—" : "✗")) + "｜火 " + (FW_LABEL[r.fw] || (r.fw || "—"));
      else if (r.melee) aimStats.textContent = "近戰武器：自瞄已停用（近戰武器時唔自瞄）｜bridge " + (r.br ? "✓" : "✗");
      else aimStats.textContent = "待機｜按住 " + KEY_LABEL(r.key) + " 追蹤（cone " + r.cone + "px）｜bridge " + (r.br ? "✓" : "✗") + "｜me " + (r.me ? "✓" : "✗");
      chrome.tabs.sendMessage(tabs[0].id, { type: "sdgw-aim-log" }, (l) => {
        if (chrome.runtime.lastError || !l || !l.log) return;
        logBox.textContent = l.log.map((e) => e.t + "ms " + e.m).join("\n") || "log：（空）";
        logBox.scrollTop = logBox.scrollHeight;
      });
    });
  });
}, 700);

load();