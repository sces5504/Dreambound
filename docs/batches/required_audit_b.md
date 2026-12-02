# 必做記憶逐項核對：第 B 組（heroes_more.js 的 20 項，2026-11-30）

> 範圍：`docs/required_content_worklist.json` 裡 contentFiles[0] = `src/content/batches/heroes_more.js` 的 20 項（伊芮、綴頁、輕語的角色記憶）。
> 規格：`game_spec_pack/portable/AURENA_TRAITS.md`、`AURENA_Q.md`、`AURENA_R.md`、`BISMUTH_BOOK.md`、`BISMUTH_BURST_RING.md`、`BISMUTH_SLASH_CHARGE.md`、
> `LEGACY_CONTENT_PRESENTATION.md`、`SELECTED_MEMORIES_11.md`（疾頁行）、`NACHIA_TRAITS.md`、`NACHIA_Q.md`、`NACHIA_R.md`，加上同名 json、contracts、
> `assets/by_type/*`（逐項數值）與 `behavior/csharp/*.cs`（行為原始碼）。
> 改的檔案：`src/content/batches/heroes_more.js`（資料、說明、特效配方）、`src/sim/batches/heroes_more_aurena.js`／`_bismuth.js`／`_nachia.js`／`_common.js`（處理器）。
> 共用檔只動一處：`src/sim/skills/skill_kit.js` 的 `skillProjectile` 多一個可選的 `onlyId`（只打鎖定目標＝規格「停用途中碰撞」）。
> 測試：`tests/required_b.test.mjs`（每項至少一個，跑真的模擬）。

## 結果總表

| specId | 名稱 | 結果 | 改了什麼 | 證據（測試名稱，`required_b › …`） | 未完成原因／仍有的差異 |
|---|---|---|---|---|---|
| skill.0023 | 環羽 | 已修正 | 追蹤羽改成只打鎖定目標（規格 `canCollideMidFlight: 0`，`onlyId`）；加羽時的 pixelfx。數值（上限 6、每次 +2、Haste 20、同目標 0.05 秒、羽片 0.9 AP／自療 0.135 AP／友方 0.22 AP、初速 5→100）與延後一幀、滿血友方不射等分支都對 | `skill.0023 環羽：每次用技能 +2 羽…`、`skill.0023 環羽：攻擊效果延後一幀射羽…`、`skill.0118／0023 追蹤彈與追蹤羽停用途中碰撞…` | ① 羽數不跨房（規格的狀態跨房保留、只清時間表）：被動槽沒有 uid，`hero.js`／`session.js` 的 persistKeys 只支援 Q/W/E/R，需改共用檔。② 羽片起點用英雄中心（規格是第一片環繞羽的位置，約 1.25 格外）。③ 給友方的羽是 0.12 秒後直接治療，不是飛行投射物。④ 演出：加羽時播一次 pixelfx（`arcane/arcane-missiles`，stack 階段），但沒有常駐環繞身邊的金屬羽片——配方表沒有「依層數常駐」的階段，屬於特效配方能力缺口（使用者規定只能用 pixelfx，不手畫） |
| skill.0024 | 生息環 | 符合 | — | `skill.0024 生息環：非 Others 攻擊效果 → 召喚物回復…` | — |
| skill.0026 | 裂甲 | 已修正 | 補上規格的低血增幅公式與正式配置（`maxAmpHpThreshold −100`、`maxAmp 0`，處理器 `clawLowHp`）；追加傷害的觸發係數改成 0.5×強度（`ApplyStrength` 也乘 proc） | `skill.0026 裂甲：攻擊效果依強度自療…` | — |
| skill.0029 | 群心 | 已修正 | 爆發的觸發係數改成 1×攻擊效果強度（子實例繼承強度、`ApplyStrength`）。結契 10 秒、新建間隔 0.25 秒（已有只刷新、保留新建時間）、非 Others 才爆、0.15 秒後 r2、1.4 AP 光（g×1.35）都對 | `skill.0029 群心：給自己或友方有益效果 → 結契…` | — |
| skill.0031 | 稜瞳 | 符合 | — | `skill.0031 稜瞳：Haste 10+10L；鎖住手動普攻…`；落頁測試驗 SpendAttack | — |
| skill.0066 | 葉旋步 | 已修正 | 規格「先銷毀既有同類增益再套新的」：護盾加 key `leafWaltz`，再用一次是取代、不疊加（`heroShield` 多一個可選 key） | `skill.0066 葉旋步：結束時 4 格內召喚物得 3 秒護盾…` | 迴避被打斷（不是正常結束）時不給增益圈（規格是實例銷毀時、角色仍有效就給） |
| skill.0068 | 羽步 | 符合 | — | `skill.0068 羽步：冷卻 3.25、2 充能…` | 「不可碰撞」沿用共用迴避的無敵表示（專案層級的既有決定） |
| skill.0072 | 疾頁行 | 已修正 | 速度狀態建立時重置普攻（規格 `Se_M_Sprint.OnCreate` 的 `ResetCooldown`；位移基類 doAttackReset=false 不變）；說明補「重置普攻」 | `skill.0072 疾頁行：冷卻 3.5、2 充能…` | 同羽步（不可碰撞以無敵表示） |
| skill.0077 | 暖裂 | 已修正 | 生命支付上限改成「當前生命 − 0.00001」（原本 −1；`payHealth` 多一個可選 floor）。冷卻 0.25、65° r6.336、範圍 ×(1+0.1×枯竭)、單目標暴擊＋100%、多目標 proc 0.75、枯竭 +100%×層、空揮也加層、3 層 3.5 秒、生命要嚴格大於代價都對 | `skill.0077 暖裂：付 (5%+7%×枯竭) 最大生命…` | 掃掠是一次判定（規格分三步、每步等 0.01 秒，結果相同） |
| skill.0082 | 月契躍 | 已修正 | 落地：5 幀後建立落地實例、再 0.05 秒判定（原本 5 幀就判定；新增 `landDelay`）；技能等級改變時銷毀月獸、立刻依新等級重建（護甲 20+20L 在召喚時決定） | `skill.0082 月契躍：月獸 生命 350…` | — |
| skill.0083 | 銅芒 | 已修正 | 碰撞半徑 0.425 → 0.85（資產 `collisionRadius` 是半徑）；改成穿透（規格 `OnEntity` 不銷毀投射物）；起點＝施放者中心＋0.5 球內亂數（拿掉多加的前方 0.5） | `skill.0083 銅芒：生命比例要嚴格高於 8%…` | 投射物可命中友方並治療（0.18 AP）沒做：伊芮沒有召喚物，單人時沒有友方 |
| skill.0085 | 葉犬令 | 符合 | — | `skill.0085 葉犬令：落點 r2 2 AP…` | ① 規格點選射程 14 不夾限（`_isClamping 0`），本作夾在 14 格內（沒有「走到射程內再放」）。② 葉犬 0.02 機率的裝飾外觀沒做（純演出） |
| skill.0086 | 暮雨 | 已修正 | 冷卻改在按下時開始（CAST_SYSTEM.md：施放完成即扣充能並開始冷卻，配置沒有 lockCooldownUntilKilled；原本放出時才開始）；落點改成逐發序列：輪到第 i 發才讀目標當下位置，遺失目標直接略過（不等待、不抽亂數），有建立落點才等 0.1 秒（原本 0.25 秒時一次算完全部位置）；演出補落點地面墨圈（zone） | `skill.0086 暮雨：按下就開始冷卻…`、`skill.0086 暮雨：逐發才讀目標位置…` | ① 規格是「放開按鍵」放出；本作輸入沒有放開事件，仍是「再按一次」或 1.5 秒自動放出（要改共用輸入與命令格式）。② 預測目標速度（0.1×強度）沒做：敵人沒有速度向量 |
| skill.0087 | 燼環 | 已修正 | 同目標間隔改照規格 `bookRingStamp`（處理器 `ringStamp`：間歇重疊時紀錄記成排定時刻；例：第 1、4、5 次判定都命中，原本第 5 次打不到）；說明拿掉「由內向外擴張」（grow 已是 0＝規格固定空心環） | `skill.0087 燼環：空心環（內 4 外 5.5）…`、`skill.0087 燼環：間歇重疊…三次都命中` | 環形用「中心距離＋半徑 ≥ 內緣」近似規格的多邊形碰撞 |
| skill.0088 | 落頁 | 已修正 | 演出：光頁投射物原本沒有特效（proj 空陣列），補 `arcane/arcane-orb` 讓光頁看得到飛向落點。行為（發數 roundEven(2.51+0.4L)≤8、11 格目標輪流、0.4/n 間隔、×2 散射、5→50 點投射物、r2.5 光爆 1.08 AP g×0.4、緩速 60% 1 秒、每發 SpendAttack）都對 | `skill.0088 落頁：發數 roundEven(2.51+0.4L) ≤ 8…` | 散射用平面圓盤取代 insideUnitSphere |
| skill.0089 | 開卷斬 | 符合 | — | `skill.0089 開卷斬：2 充能…` | 起始特效的 X 鏡射（Random.value）沒做（純演出） |
| skill.0095 | 迴響圈 | 符合 | — | `skill.0095 迴響圈：15 次 × 0.4 秒…` | — |
| skill.0098 | 迫脈 | 已修正 | 強化判定改成規格 `Se_R_DangerousTheory.OnCreate` 的「生命比例 − 0.02 < 0.6」（61% 強化、63% 不強化）；起手門檻（星座 preventCastWhenNotEmpowered）仍用原比例；說明補「施放時再放寬 2%」 | `skill.0098 迫脈：狀態以「生命比例 − 0.02」判強化…` | — |
| skill.0108 | 林息令 | 符合 | — | `skill.0108 林息令：點選處 3 格內有敵人…` | 指令持續秒數（集中 5、移動 3）是本作設計（規格的命令沒有時限，召喚物 AI 不同） |
| skill.0118 | 蛇紋祝禱 | 已修正 | 追蹤彈改成只打攻擊效果的受害者（`canCollideMidFlight: 0`，`onlyId`）；觸發係數乘事件強度 | `skill.0118 蛇紋祝禱：對自己施放 → 10 格內最近的召喚物…`、`skill.0118／0023 追蹤彈與追蹤羽停用途中碰撞…` | ① 體型與外碰撞半徑 ×1.4 沒做（召喚物碰撞與畫面共用）。② 「同類狀態最多 4 個」：每個實體只存一個祝禱（冷卻 80 秒 > 持續 12 秒，實際不會重疊） |

**統計**：符合 7（0024、0031、0068、0085、0089、0095、0108）、已修正 13、整項未完成 0。
但下列規格核心行為仍沒做（都需要改共用檔，寫在對應列最後一欄）：
1. 暮雨「放開按鍵」放出：輸入與命令格式（`src/input/input.js`、命令編碼、重播）沒有放開事件。
2. 環羽羽數跨房保留：被動槽沒有 uid，`src/sim/hero.js` 的 itemState 套用與 `src/run/session.js` 的 `syncPersist` 只處理 Q/W/E/R。
3. 蛇紋祝禱受益者體型與外碰撞半徑 ×1.4：召喚物／英雄的碰撞半徑與繪製共用。

## 其他發現

- 普攻（不在這 20 項）：伊芮羽刃 `skill.iren_feather` 的碰撞半徑同樣是 0.425（資產 0.85），綴頁／輕語普攻也是減半寫法；這是普攻的共同寫法，沒有動，留給普攻核對。
- 召喚物的 `bornTick` 由 `addEntity` 設定（world.js），葉犬淘汰與生息環延長依此計算，沒有問題。
- `docs/batches/heroes_more.md`（舊批次交接）有幾處現在過時：疾頁行「不重置普攻」、燼環「前 3 次由內向外擴張」、銅芒半徑。以本檔為準。
- 新增／改動的特效配方（落頁 proj `arcane/arcane-orb`、暮雨 zone `shadow/hex-sigil`、環羽 stack `arcane/arcane-missiles`）都是 pixelfx 配方項目，沒有改任何 render 檔；還沒在瀏覽器圖鑑預覽過。

## 驗證

- `node tests/run_all.mjs required_b`：24 個測試全過（每項至少一個）。燼環間歇重疊與追蹤彈／羽的「中間擋著敵人」兩個測試，在把修正改回舊寫法的副本裡會失敗（確認測試真的驗到修正）。
- `npm test`（2026-11-30，其他組同時在改）：551 通過、17 失敗；依失敗項目的主題判斷都不是本組（不是乾淨的對照重跑）：replay／assets 重播（基準待主線統一重生；案例是女武神等角色）、required_d、skills › skill.rewind_memory、zone_special。
  開工前基準是 466 全過；本組改到的共用檔只有 `skill_kit.js` 的可選 `onlyId`（沒傳時行為不變）。
