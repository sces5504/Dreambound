# 必做記憶／精粹核對：E 組（2026-11-30）

範圍：`docs/required_content_worklist.json` 中 contentFiles[0] 為 `src/content/batches/memories_epic_legendary.js`（15 記憶，處理器 `src/sim/batches/memories_epic_legendary_a.js`／`_b.js`）與 `src/content/essences.js`（14 精粹，處理器 `src/sim/essences.js`）。
規格：`portable/SELECTED_MEMORIES_07–10.md`＋`selected_content_parameters_07–10.json`、`portable/COMMON_ESSENCE_*.md`、`RARE_ESSENCE_*.md`＋同名 json／reference.mjs、`behavior/csharp/`（Gem_*、Ai_E_*、Se_E_*）。
測試：`tests/required_e.test.mjs`（`node tests/run_all.mjs required_e`，29 項全過）。成長公式核對：規格 gemRatio＝本作 gemValue（有效等級 max(1,q)+1）。

結果：符合 8、已修正 21、未完成 0（部分細節列在「未完成原因」欄，屬於本作沒有對應機制的整合項）。

| specId | 名稱 | 結果 | 改了什麼 | 證據（測試名稱） | 未完成原因 |
|---|---|---|---|---|---|
| essence.0003 | 近磐 | 符合 | — | 近磐 essence.0003 | — |
| essence.0004 | 循刻 | 符合（技能 1 級） | — | 循刻 essence.0004 | 規格 SkillBonus.cooldownMultiplier 與等級急速**相乘**；本作 `skill_common.js cooldownMultiplier` 把精華急速與等級急速**相加**（技能 ≥2 級時冷卻略長，例：3 級 0.769 vs 0.757）。屬共用核心，未改，見回報 |
| essence.0006 | 破曉楔 | 符合 | — | 破曉楔 essence.0006 | — |
| essence.0008 | 逐汐滴 | 已修正 | 補「此技能造成火焰傷害（含燼脈砂轉火）」觸發；已有狀態只重設時間（沿用原強度）；說明更新 | 逐汐滴 essence.0008 | — |
| essence.0009 | 回芽芯 | 已修正 | 再施放先銷毀舊序列再重建（原本會疊兩份 14 跳）；跳間隔「嚴格大於」0.357 秒＝22 tick | 回芽芯 essence.0009 | — |
| essence.0010 | 迴響鉚 | 已修正 | 施放完成（就緒）即開始 8 秒冷卻、1.2 秒從施放算起；收集整段 1.2 秒；沒有存活目標重設冷卻；逐一派送間隔 0.25/人數；說明更新 | 迴響鉚 essence.0010 | 假設：以施放後 1.2 秒內此槽的命中代表「該次施放實例」 |
| essence.0011 | 弦翎 | 已修正 | 箭速固定 15（原本加速到 30）；Target 模式只打選中目標（onHitRaw）；觸發係數 0.5 | 弦翎 essence.0011 | 箭的 sin 弧線偏移只是外觀，未做 |
| essence.0013 | 燼脈砂 | 符合 | — | 燼脈砂 essence.0013 | — |
| essence.0016 | 暮核 | 已修正 | 爆裂改暗元素；改掛攻擊效果事件並略過普攻次命中（basicSub）與自身反應鏈；強度同時縮放傷害與觸發係數；說明更新 | 暮核 essence.0016 | — |
| essence.0017 | 連風環 | 符合 | — | 連風環 essence.0017 | — |
| essence.0061 | 回鋒鉚 | 已修正 | 段間隔改為 intervalCurve 在段數的 Hermite 值（hermiteCurve，原本固定 0.2）；資料加 intervalCurve | 回鋒鉚 essence.0061 | 精華自身被減冷卻累加到每敵冷卻（_reducedCooldownTime）未做（本作精華沒有減冷卻事件） |
| essence.0075 | 續拍輪 | 已修正 | 改掛 hooks.onAttackEffect，減量＝成長後 0.2 秒×事件強度（原本普攻一律強度 1） | 續拍輪 essence.0075 | — |
| essence.0084 | 躍弧扣 | 已修正 | 觸發改為第四擊（combo index 3）那一下的主命中攻擊效果；跳躍改「−1000×已命中次數＋距離²」最高者、可回打同一目標；每段等 0.05 秒＋飛行（速度 140）；資料加 firstProc／chainProc／speed；說明更新 | 躍弧扣 essence.0084 | 傷害類型維持本作的魔法（規格 Damage(ScalingValue) 未明寫類型） |
| essence.0101 | 流棱 | 符合 | — | 流棱 essence.0101 | — |
| skill.0037 | 連環雷網 | 已修正 | 每段：先傷害→等 0.05 秒→受擊次數 +1→從目前位置選下一個→依速率 140 加飛行時間；移除「彈跳範圍是假設」註解（規格 chainRange 半徑 6） | 連環雷網 skill.0037 | — |
| skill.0039 | 赤曜長鋒 | 已修正 | 命中首領：記憶立刻銷毀（consumedSkills）；首領倒下且英雄存活 → 首領專屬獎勵（敵人 death.uniqueReward，否則區域 bossDrop），沒有就退回赤曜長鋒（原等級），位置在首領朝英雄 3 格（src/run/run_events.js）；說明更新 | 赤曜長鋒 skill.0039 | 0.4–0.8 秒隨機等待、三誓首領自動裝備未做（本作沒有三誓首領）；專屬精華品質假設 100 |
| skill.0041 | 終局爆燃 | 已修正 | 冷卻鎖到 2 秒狀態結束（lockCooldownUntilKilled）；自傷直接扣生命（無視護盾、無敵、護甲，可致死，上限 0.8）；移除擊退（doKnockback=0）；×2.5 改看爆發時施放者是否已倒下；說明更新 | 終局爆燃 skill.0041 | 致命保護星座（onFatal）仍可救命（假設：那是免死不是傷害免疫） |
| skill.0042 | 烈焰噴流 | 已修正 | 冷卻鎖到噴射結束或被取消；說明更新 | 烈焰噴流 skill.0042 | 火彈仍以長方形即時判定（既有簡化，未改成減速飛行的火彈）；自身 40 緩速依使用者規則不套用 |
| skill.0043 | 收割時刻 | 符合 | — | 收割時刻 skill.0043 | — |
| skill.0044 | 裁罪斷台 | 已修正 | 落擊半徑 3.2（原 3＝施放提示）；初距離 <2.5 直接取目標點；目標失效時沿用目標初始位置為中心；傷害來源固定初始位置；冷卻鎖到實例結束 | 裁罪斷台 skill.0044 | — |
| skill.0046 | 群靈滌淨 | 已修正 | 移除水平擊退（doKnockback=0，保留 knockup 1）；淨化清單加 silenced（Silence） | 群靈滌淨 skill.0046 | — |
| skill.0047 | 秘儀飛匕 | 符合 | — | 秘儀飛匕 skill.0047 | — |
| skill.0048 | 萬年封凍 | 已修正 | 移除臆造的英雄不可阻擋（規格只有 Daze）；效果中再施放：刷新 10 秒、護甲層最多 3（100/200/300）、盾只補回首次保存量；已有封凍不刷新；冷卻鎖到主實例結束；說明更新 | 萬年封凍 skill.0048 | — |
| skill.0049 | 回溯刻度 | 已修正 | 沒有記錄的 Q/W/E/R 槽不能施放（移除臆造的「普攻替代」）；不記錄任何回溯技能；強化由下一個合格施放（onCast）消耗；說明更新；tests/skills.test.mjs 的通用施放測試對它先放 W | 回溯刻度 skill.0049 | 假設：追蹤實例存活期以被消耗後 3 秒內該槽命中代表 |
| skill.0050 | 灼步突進 | 已修正 | 擊殺檢查從衝刺結束就開始（第二擊前也算），到第二擊後 0.5 秒；每 tick 檢查一次 | 灼步突進 skill.0050 | — |
| skill.0052 | 沉默割喉 | 已修正 | 判定照規格多邊形：普通區 120° 扇形半徑 4.5、強化區 120° 前緣帶 4–5（原本外緣假設 3.5）；比例減冷卻改為完整冷卻 ×0.2N；零命中也提出零量治療；說明更新 | 沉默割喉 skill.0052 | — |
| skill.0054 | 暗界鋒芒 | 已修正 | 冷卻鎖到 7 秒狀態結束（原本同時倒數）；觸發係數 ×事件強度；狀態換代後舊延遲不出手；說明更新 | 暗界鋒芒 skill.0054 | 起手自身 30 緩速依使用者規則不套用 |
| skill.0055 | 蝕心重擊 | 已修正 | 無敵只到位移結束；傷害在保存的終點判定；移除擊退（doKnockback=0）；施放者死亡取消；說明更新 | 蝕心重擊 skill.0055 | — |
| skill.0056 | 寒潮俯衝 | 已修正 | 落擊半徑 4.6（原 4.5＝施放提示） | 寒潮俯衝 skill.0056 | — |

## 共用檔的小修改

- `src/sim/essences.js`：只改本組 14 個處理器；新增匯出 `hermiteCurve`（回鋒鉚用）。`isAttackEffect`、`spawnArea` import 已不被本組使用但保留（避免與 F 組衝突）。
- `src/content/locale.js`：迴響鉚、暮核、逐汐滴、躍弧扣四條精華說明。
- `src/run/run_events.js`：只改赤曜長鋒區塊（`rollSkill`／rng import 保留未用）。
- `tests/skills.test.mjs`：回溯刻度的通用施放測試先放 W（`NEEDS_OTHER_CAST`），並列入 `NO_DIRECT_DAMAGE`。
- 本批次 `memories_epic_legendary_a.js` 新增並匯出 `lockCooldown`／`releaseLockedCooldown`（規格 lockCooldownUntilKilled）。
- 沒有新增任何畫面特效（只沿用既有 essence.proc 種類與 chain 事件）。

## 給主線

- 回放基準（replay、assets）預期改變，需要 `npm run goldens`。
- 循刻相乘 vs 相加：要改 `skill_common.js cooldownMultiplier`（例如加 `skill.cooldownMul` 相乘欄位，循刻寫入它），會影響所有用 `skill.haste` 的來源，請統一決定。
