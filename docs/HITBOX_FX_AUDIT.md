# 打擊判定 vs 特效 稽核（2026-12-04，只回報、還沒修）

> **2026-12-04 更新**：火舌長鞭、狂亂失序、霜牙雙掃、雙衡劍、寒潮俯衝、燼環、引燃烈性、回焰井、開卷斬、蝕心重擊、冥衝、迴刃、屠場重斬、巨顎吞噬、月契躍（迴斬契）已照使用者的清單修好（做法見 docs/PROGRESS.md 同日條目）；下表保留稽核當時的狀況。

使用者 2026-12-04：「幫我去抓打擊判定跟特效明顯不符的招式，比如火舌長鞭，然後回報」。

做法：node 跑真的模擬，英雄四周每 0.6 格放假人，施放一次記下真正被打到的格子；同一份特效配方用 pixelfx 離線畫出來疊在同一張圖。
1 格＝16 像素。涵蓋 111 個 q／r／any 記憶（1 級、單點，蓄力類＝最小蓄力）；普攻、迴避、被動、精華只靜態讀配方。敵人攻擊沒查。
證據圖在 `docs/img/hitfx/`（紅點＝被打到的格子，白線＝瞄準方向，藍／黃／綠＝命中前／命中前後 0.1 秒／命中後的特效）。
火舌長鞭已人工對過程式碼與圖（m7.png）確認。

## 一整類的原因

1. **`fit` 對不到特效的選項就等於沒寫**（`src/render/fx_player.js` 用 fit 的鍵名設特效選項）：冰殼、回焰井、碎骨撼擊寫 `fit:"radius"`，但特效的選項叫 `reach`；
   火舌長鞭寫 `fit:"reach"`，但 vine-whip 沒有 reach 選項；引燃寫 `fit:"radius"`，small-explosion 的選項叫 `size`（倍率）。
2. **pixelfx 的地面環是側視畫法**（fire-ring、heal-aoe、frost-nova、quake、ground-slam）：扁橢圓、畫在原點上方，俯視圓形判定的上下兩段沒特效。
   俯視圓要用 `custom/ground-zone`、`custom/blade-cyclone`、`custom/spark-pop`；扇形用 `custom/arc-sweep`；長方形用 `custom/claw-rake`。

## 明顯不符

| 名稱 | id | 判定 | 特效現況 | 建議修法 |
|---|---|---|---|---|
| 火舌長鞭 | skill.flaming_whip | 英雄為圓心、半徑 5、135° 扇形（事件給畫面的形狀卻寫 ±60°） | `nature/vine-whip` 照原始大小畫成側視藤鞭，先往背後揚再往側上甩；瞄右只蓋扇形上半，瞄左下大多在扇形外；鞭響在 0.56 秒，比傷害晚約半秒；`fire/spirit-flame` 畫在英雄腳下 | 換 `custom/arc-sweep`（aim、fit radius、evOpts halfArc、火焰色），事件 halfArc 改 67.5°；spirit-flame 拿掉或放 `at:"mid"` |
| 狂亂失序 | skill.hysteria | 半徑 5、120° 扇形 | `melee/claw-swipe` 放在 tip（4 格）沒調大小，爪痕在 4.6–6.9 格，判定外 | `custom/arc-sweep`；爪痕留作 `at:"mid"` 點綴 |
| 霜牙雙掃 | skill.frost_fang | 兩段 90° 扇形（半徑 4、5） | 同上，爪痕在扇形邊緣外而且很小 | 同上 |
| 寒潮俯衝 | skill.winter_dive | 落點為圓心、半徑 4.6 | `ice/ice-spikes` 是一條往右竄的冰刺線，永遠朝右、不跟瞄準 | `ice/frost-nova` fit reach 或 `custom/ground-zone` 短播 |
| 燼環 | skill.ember_ring | 空心環 4–5.5 格，第 0 tick 起每 0.1 秒判定 3 秒 | `fire/fire-ring` 從中心往外擴，0.6–1 秒才到環帶；上下壓扁，南北幾乎沒火 | `custom/guard-arc` 整圈（halfArc π）撐 3 秒，或每次判定播 `custom/blade-cyclone` |
| 引燃烈性 | skill.ignite | 單體 r0.4；已燃燒時 r3.5 爆炸 | 單體播原始大小的 small-explosion（約 10 格寬蕈狀爆炸）；r3.5 爆炸的 fit 沒作用，約 1.5 倍 | 單體換 `impacts/hit-spark`／`custom/spark-pop`；爆炸用 `opts.size≈0.6` 或 spark-pop |
| 碎骨撼擊 | skill.bone_crusher | 拖行接觸 r1.75；最後爆炸 r3.5 | `nature/quake` fit 沒作用（原始 7.4 格），而且每次接觸（十幾到四十幾下）都播一個 7 格地震 | `fit:"reach"`；另補 `strike.small` 小打擊 |
| 冰殼 | skill.ice_block | 英雄為中心 r3.5 | `ice/frost-nova` fit 沒作用，約 1.9 倍扁橢圓；起手 `ice/freeze` 可能畫出 pixelfx 替身人形 | `fit:"reach"`；freeze 檢查 actor |
| 回焰井 | skill.purgatory | r3.1，預警 0.65 秒 | 爆炸 fire-ring fit 沒作用約 1.85 倍；預警 shadow-flames 只有細火柱（約 0.4 倍） | 爆炸 `fit:"reach"`；預警換 `custom/ground-zone` |
| 開卷斬 | skill.open_slash | 4.5×2.5 長方形往前 | `melee/spear-sweep` fit 沒作用，約 2.4 倍長，一段在英雄背後 | `custom/claw-rake`（fit length／width） |
| 霧遁、蝕心重擊、冥衝 | mist_veil／vile_strike／stygian_rush | 圓 r3.5／2.5／2.5 | `shadow/dark-explosion` 原始大小（核心 ±5.5 格），約 1.6–2.2 倍；冥衝的 implosion 約 1.9 倍 | `custom/spark-pop` fit radius（暗色） |
| 餘燼庇護（被動） | mercy_hammer | 往前扇形，前緣 5.2 格 | `melee/spear-sweep` 原始大小，約一半畫在身後 | `custom/arc-sweep` |

## 可能不符（較輕，或看蓄力／情況）

| 名稱 | 差在哪 | 建議 |
|---|---|---|
| 震壁拳 wall_breaker | 判定 6×5 長方形到 7.5 格；特效只到約 2.7 格，後 40% 沒特效 | ground-slam 放長方形中心、fit reach |
| 屠場重斬、裁罪斷台 | heavy-cleave 沒大小選項，特效往前偏到 10 格／+6.6 格；砍中時刻比傷害晚 0.2–0.28 秒 | `custom/claw-rake`／`arc-sweep`／`ground-zone` |
| 焰節拳（被動） | 判定長方形延伸到 8–10 格，特效只到 4.4–5.5 格 | 補 `custom/claw-rake` |
| 燼泉禮 sun_rite | 判定 r5.5；sunburst 只有 ±1.5 格，fire-ring 壓扁且 0.5 秒才擴到邊 | `custom/ground-zone` 或 `blade-cyclone` |
| 暮雨 dusk_rain | 預警 r1，hex-sigil 原始 ±2.2 格 | `custom/ground-zone` fit |
| 碎穹耀 nova_burst（最小蓄力） | 判定 r1 時特效約 ±4–5 格；滿蓄力才吻合 | `custom/spark-pop` 跟著蓄力大小 |
| 精華（只讀資料推算） | 緋綻核 ≈2.7 倍、赤脈珠 ≈3.5 倍、鈍感外殼 ≈2.5 倍、暮核 ≈2.4 倍；定光印、封緘秘術的 sunburst 太小 | spark-pop／ground-zone fit radius（先確認觸發事件有帶 r） |

其他 fit 沒作用但只差約 1.2 倍、或另有特效補上的：霜沿行、彼方領域、forge_throw 的 snowflake-burst、蝕霧行、leaf_hound_call、anvil_sanctum。
