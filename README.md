## v2.14.0：交替射擊（交換武器）改立即觸發
- 以前要等 `Cool > 0` 才觸發切換；實際 Cool 要攻擊動作完才顯示（~25 tick）→ 太遲。現在追蹤各武器 Bullets 下降（= 啱啱射咗一發）即刻 `shotAt`，`justFired` 期間直接切去 ready 嘅另一把。
- 交替唔再要求誤差 ≤ firePx×1.5（只需要按住自瞄鍵＋autoFire 開）——因為 cooling/justFired 本身就係射完之後。
- 剛切槍 400ms 內：綠框閘（aimHit）改用自己誤差頂住（`justSwitched`），避免切完槍綠框未更新而卡死唔射。
- 實測 trace（bot 房）：射 → ~25 tick 遊戲才接受切槍 → 再 ~20 tick 才射得 = 每 ~39 tick 一發；單用步槍係 30 tick 一發。即係短冷卻武器交替反而慢少少（遊戲有切槍硬直），但可以燒埋另一把嘅彈藥（唔使等回彈）。長冷卻武器（大炮 40+、狙擊）交替才明顯有效。

## v2.13.0：Popup 顯示「點解唔開火」
- stats 加 `fw`：off / noaimkey / noammo / green0（綠框未出）/ err（誤差>firePx）/ cool（冷卻）/ fire；popup 追蹤中狀態行加入「火 …」。
- 目的：唔開槍時一眼睇到原因。

## v2.12.0：Popup 診斷加「近戰武器停用自瞄」提示
- content 嘅 inactive stats 都帶 `br/me/lk`；popup 待機時顯示 bridge ✓/✗、me ✓/✗。
- 若目前武器係近戰（meleeNoAim 開）→ popup 顯示「近戰武器：自瞄已停用」。

# SDGW 自瞄輔助 v2.10.1

以你最穩嗰版 **v1.8.0 reference** 為底重做，跟住只加咗唔影響控制嘅嘢。

## 新增：預判提前量（v2.2）
彈窗 →「預判提前量」滑桿（0–500ms，預設 250ms；0 = 關）。
- 瞄敵人「子彈飛到時」嘅位置：`目標螢幕位置 + 世界速度 × leadMs`。
- 做法：頁面世界腳本包住 `sim.js` 嘅 `WebSim/WebMatch.prototype.frame()`，把每部機嘅世界座標同自己鏡頭寫入 `<html data-sdgw-fr>`；content.js 用同一 unit Id 嘅坐標差計**世界速度**，再用投影公式（實測擬合 K = canvasHeight × 1.2217，兩軸符號都係負）換算成螢幕 px。
- 唔用螢幕速度：鏡頭跟住目標時目標螢幕速度 ≈ 0，lead 會自我抵消。實測世界速度正確（例如 300 單位/秒）。
- 上限 130px（防爆衝），跟唔到目標／冇 bridge 時自動 0。
- **控制器滯後補償（v2.3）**：純 P 控制追移動瞄準點有 τ≈110ms 穩態滯後（目標或你自己高速移動時，螢幕速度幾百 px/s → 幾十 px 誤差）。v2.3 自動喺 lead 時間加 110ms（`lagCompMs`，用 `__sdgwAim.set({lagCompMs:0})` 可關）＋ 速度平滑 τ 由 0.12→0.06s、bridge 座標精度 0.1。合成測試：高速擺動目標平均誤差 38.8 → 14.4px。
- 純瞄準層，唔改 sim 數據 → 真人房用得，唔會 desync。

## v2.10.1：近戰武器時唔自瞄
- 由 bridge 嘅 `me.wd[me.w][4]`（weapon def `melee` 旗標）判斷：近戰武器時 **即刻停止自瞄**（唔派 mousemove、放手自動開火、收埋目標圈），畫面上提示 `melee idle`。
- cfg `meleeNoAim`（預設 true），彈窗新增「近戰武器時唔自瞄」開關。
- 實機驗證：步槍 active=true、dispatched 上升 → 切 Digit1（近戰）→ stats `{active:false, melee:true}`、dispatched 停止增加。

## v2.10.0：GitHub 一鍵更新（唔再逐次傳 zip）
- 專案上載到 GitHub：`https://github.com/s1215690/sdgw-aim`
- 彈窗底部新增按鈕「檢查／安裝更新（GitHub）」→ 開一個 extension 頁（update.html）→
  1. 「檢查最新版本」：對 GitHub raw 嘅 manifest.json 版本
  2. 「下載並安裝最新版」：由 raw.githubusercontent 逐個檔案 fetch → 用 File System Access API 寫入 extension 資料夾 → 自動 `chrome.runtime.reload()`
  3. 「重新載入擴充功能」：手動 reload
- **第一次**會彈資料夾選擇器：揀你喺 chrome://extensions 載入嘅資料夾（例如 `D:\Harness Project\sdgw-aim`），Chrome 會用 IndexedDB 記住 handle，之後一鍵。
- 更新完請關舊遊戲分頁 → 開新分頁（content script 要重新注入）。
- manifest 加 host_permissions `https://raw.githubusercontent.com/*`。
- 注意：Chrome 唔支援 unpacked extension 背景自動更新；要真正自動就要上 Chrome Web Store（開發者帳號 US$5）。呢個方案係「一鍵」而唔係「全自動」。

## v2.9.1：自動開火在別人電腦唔 work 嘅處理
- **原因**：自動開火／自動換武裝／綠框閘全部靠 bridge（`boost.js`，MAIN world，Chrome ≥111）。如果 boost.js 冇跑（Chrome 太舊、舊版 zip、冇 reload），`fr.me` 冇 → 舊 code 係 `else if (autoFireOn) setAutoFire(false)` ＝ 永遠唔會開火（自瞄唔靠 bridge 所以仍然正常）。
- **Fallback**：冇 `fr.me` 時改用「誤差閘 + 160ms 脈衝」自動開火（冇武器資料，靠遊戲自己忽略 Cool／彈量）。
- **綠框閘防卡死**：舊 bridge 冇 `lk` 欄 → `fr.lk = -1` → 綠框閘自動當「唔適用」照常開火（唔會永遠唔射）。
- **Popup 診斷**：狀態行多咗 `bridge ✓/✗｜me ✓/✗｜綠框 ✓/—/✗`；朋友截個彈窗就知邊度斷。
- 朋友要檢查：`chrome://extensions` 版本係咪 2.9.1、有冇紅色錯誤；`chrome://version` Chrome ≥ 111；改完要「重新載入」+ 關舊分頁開新分頁。

## v2.9.0：綠框（aimHit）開火閘
- 遊戲個「綠框」＝ sim 內部 `aimHit`（`WebSim/WebMatch.view(meIndex)` 回傳 JSON 有 `aimHit:true/false`，game 就用佢畫十字準星樣式）。
- bridge 每個 frame 叫 `sim.view(meIdx)`，寫 `lk: 1/0` 落 `data-sdgw-fr`；content 自動開火多加一個閘：`cfg.aimHitGate !== false` 時要 `fr.lk === 1` 才射（連 firePx 閘一齊）。
- 彈窗新增「只喺綠框出現才開火」開關（預設開）；`__sdgwAim.set({aimHitGate:false})` 可關。
- 實測（bot 房，14s ×2）：gate on → 射 5 中 7（hitRatio 1.4）；gate off → 射 10 中 3（0.30）、射 6 中 4（0.67）。
- **賣點**：`aimHit` 只在目標喺武器射程內才會 true（實測 af 3050 → lk=1；af 3900 → lk=0；光束步槍 range 2800）→ 超遠距離（>射程）遊戲本來就唔會出綠框，而家會自動唔開槍（唔浪費子彈）。
- 注意：gate on 但有時 lk 一直 0（超遠/被遮）→ 一槍都唔會出，係正常。

## v2.8.1：遠距離準星對唔正（穩態偏差）＋ 瞄準點改軀幹中
- 遠距離實測：`ex` 穩定停在 +6px（積分殘差）；而遠距離敵人命中盒只有 ~9px 高（hurtRadius 42→6.9px、hurtHeight 54→8.9px @af5250）→ 6px 偏差就係命中盒外，遊戲綠框唔會出。加入**細積分項**（`intX/intY`，ki 1.2、±20 clamp、放開自瞄鍵清零）→ 實測 ex 平均由 +6 → ~0。ci 調低過係因為 2.5×4 會令合成閉環測試（相機慣性模型）震盪 failed。
- 誤差細（<30px）時抖動由 0.06→0.025（遠距細目標更穩）。
- `aimPointFor` 改為 `Pos + aimHeight×0.5`（軀幹中）：aimHeight 中位 53.6 ≈ hurtHeight 54 → 係全身高度；瞄 1.0 等於瞄頭頂 capsule 邊緣，余量最差。cfg `aimHeightMul` 可調（0.2–1）。
- cfg `integral` (預設 true) 可關積分項。

## v2.8.0：命中盒中心瞄準＋武器 DPS 評分
- **瞄準點改為命中盒中心**：以前係「名牌底邊 + 固定 40px」，但 40px 唔隨距離縮放——遠距離敵人得 ~12px 高時瞄準點比實際中心低 24px（差唔多兩個機體）。而家直接用 bridge 投影 `Pos + aimHeight`（機體 `aimHeight` 由 sim-data 抽，附在 bridge unit row 第 9 格），按距離比例計。cfg `aimCenter`（預設 true）可關。
- **武器評分用 DPS**：新增武器 `power`（第 9 格）→ `dps = power / (coolTime + chargeTicks/bullet)`。實測 Infinite Justice：步槍 1250/(30+205/6)=19.5、大炮 710/(40+400/3)=4.1 → 之前淨計彈量會揀低傷大炮，而家優先高傷槍。
- 順手修好：`me.ns`（noSwap01）同 `aimHeight` 查表用錯欄位（應為 `u.Machine` 而非 `u.M`）。
- 傷害機制（SimConfig）：`critBack 2`（背後 ~135° 內 ×2）、`critSnipe 1.5`（狙擊模式 ×1.5）、`critBackSnipe 2.5`（狙擊＋背 ×2.5）、`guardDamageRate 0.5`（盾減半）。
- stats 加咗 `bx/by/ppx/ppy/paf/pah/poy` 方便查投影幾何。

## v2.7.0：交替射擊（冷卻中自動切槍）
- 之前只喺「當前武器冇彈」才自動切槍。而家加入：**當前武器仲冷卻中（`Slots[i].Cool > 0`）而另一把同形態武器係 ready（有彈、Cool=0、非近戰）→ 自動切過去射**，再切返，令射擊間隔縮短（SDGO 嘅「무장 교체」技巧）。
- 只喺有效交戰時才做（按住自瞄鍵＋瞄準誤差喺 `firePx×1.5` 內＋autoFire 開），避免平時亂切槍。
- 切換冷卻 `rapidCd` 預設 **80ms**；冇彈切槍仍舊 600ms 冷卻。
- 跟機體 `noSwap01`（176/934 部機）：設定咗就唔會自動 0↔1 互換（bridge 多傳 `me.ns`）。
- 彈窗新增「交替射擊（冷卻中切槍）」開關（預設開）。`__sdgwAim.set({rapidSwap:false})` 可以即時關。
- 實機 trace 見到 1↔2 交替開火正常；但命中/射速數字受 bot 走位同 autoFire 誤差閘影響，A/B 噪音大，未能統計證明增益（冷卻長嘅武器增益較大）。

## v2.6.0：移除無限增壓（氣消耗）功能
已刪除增壓模組（`boost-cfg.js`、sim-data 氣消耗縮放、彈窗嘅增壓開關／%滑桿）。`boost.js` 保留淨係做兩件事：抽武器表（自動開火／換武裝用）同 frame 橋（提前量用），**唔會再改任何 sim 數據**。

## v2.5.0：自動提前量（按武器子彈速度＋距離）
之前提前量固定 250ms。但 sim-data 顯示 **光束武器 `bulletSpeed = 0` = hitscan（即時命中）**，實際飛行時間 0；慢速投射物（例：迴力鏢 bulletSpeed 40、range 2500）就要 1 秒以上。
- 現在 `flightMs = 距離(af) ÷ (bulletSpeed × 60)`（bulletSpeed 0 → 0ms）；總提前 = flightMs + 額外偏置(leadBias) + 滯後補償 lagCompMs(110)。
- 實測（步槍 hitscan）：lead 由 0–60px 降至 0–19px（只剩滯後補償），追蹤誤差 ex/ey 在 ±14px。
- popup：「自動提前量」開關（預設開）＋「額外提前量」滑桿（預設 0ms）。舊的 leadMs 只在關掉自動提前量時做 fallback。
- 武器表第 8 格加入 bulletSpeed；`autoLead/leadBias` 兩個新 cfg key。

## v2.4.2：噴氣橫移補償（selfLead）
之前 lead 只用「敵人世界速度」；你自己噴氣橫移時，目標螢幕位置會因為視差移動，控制器(~0.11s 滯後)追唔切 → 準心落後、打唔中。
而家 lead 公式改為：`lead = -K/af × [ V_target×(leadMs+τ) − V_self×τ ]`（子彈飛行提前量只用敵人速度；自己速度只補控制器滯後 τ）。
bridge 多傳 `me.p`（自己世界座標），內容用 Pos 差計自己速度。可用 `__sdgwAim.set({selfLead:false})` 關閉。

## 新增：自動開火＋自動換武裝（v2.4）
彈窗有兩個開關（預設開）＋「開火誤差」滑桿（6–60px，預設 18px）。
- **自動開火**：按住自瞄鍵時，只有當準星同提前量點距離 ≤ 開火誤差，才自動按左鍵開槍（唔中就唔浪費子彈）；半自動武器逐發 click、連射武器長按。
- **自動換武裝**：當前武器子彈 = 0 → 自動按武器鍵（預設 Digit1–3，會跟 localStorage `sdg.keys` 自訂鍵位）切去同形態另一把有彈嘅（非近戰優先、其次剩彈多）；隔 0.6s 才可以再切。
- 資料來源：bridge 每次 frame 都寫入自己嘅 `Weapon / Ws / Slots[].{Bullets,Cool,Charge}`，武器定義（bullet/coolTime/chargeTicks/autoFire/melee/range）由 sim-data.json 抽取。
- 純輸入模擬（唔改 sim 數據）→ 真人房都用得。

## 同 v1.8 嘅分別（只有呢幾樣）
- 自瞄鍵預設**右鍵**（可喺彈窗改綁任何鍵／鼠鍵）。用右鍵時獨占攔截右鍵，遊戲嘅右鍵 lock-on 唔會同時搶方向。
- 派出去嘅 mousemove 會帶返真實鼠鍵狀態（你按住左鍵開火時自瞄唔會令遊戲以為你放開咗左鍵）。
- 選目標加咗 20% 位置黏滯（敵人名牌位置相近就當同一個），避免多敵人時目標跳嚟跳去；名牌被遊戲重建唔會影響。
- 移除咗自動符號校準／翻轉：呢個遊戲滑鼠方向係固定常數（sx=1, sy=1），以前嘅自動校準會因換目標亂翻方向，就係震動同飄走嘅來源之一。
- 畫面頂有細條 debug HUD（彈窗可關）；彈窗底部有 log 盒方便回報問題。

## 安裝／更新
1. 解壓縮到固定資料夾（或者直接用 `D:\Harness Project\sdgw-aim`）。
2. `chrome://extensions` → 移除舊版（如果係另一個資料夾）→ 「載入未封裝項目」揀呢個資料夾；已載入嘅就直接撳「重新載入」。
3. **關掉舊遊戲分頁，開新分頁**入 `https://sd.yongpu.net/`（舊分頁仲行緊舊代碼）。

## 設定建議
- 自瞄鍵：右鍵（預設）；想還原 Q 就喺彈窗「自瞄鍵」撳一下再按 Q。
- cone：500 預設，戰鬥密集可調 600–900。
- 強度：1.0，覺得慢就加，覺得衝就減。
