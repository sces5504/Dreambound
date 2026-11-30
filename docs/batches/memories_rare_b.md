# 批次 memories_rare_b：可掉落記憶（稀有 11、傳說 10、獨特 7）

2026-11-27 夜。照 docs/BATCH_GUIDE.md 製作。全部 28 個都做完並通過 `tests/skills.test.mjs`（每個都能施放、發 skill.fx，有 `params.dmg` 的都打得到敵人），內容規約與特效配方測試也通過。

## 檔案

| 檔案 | 內容 |
|---|---|
| `src/content/batches/memories_rare_b.js` | 28 筆資料、zh-TW 名稱與說明、行為驗證、特效配方 |
| `src/sim/batches/memories_rare_b.js` | 匯出處理器（合併下面三個檔） |
| `src/sim/batches/memories_rare_b_rare.js` | 稀有 11 個處理器 |
| `src/sim/batches/memories_rare_b_legendary.js` | 傳說 10 個處理器 |
| `src/sim/batches/memories_rare_b_unique.js` | 獨特 7 個處理器 |
| `src/sim/batches/memories_rare_b_kit.js` | 這批共用的小工具（選目標、地面瞄準、最大冷卻比例縮減、投射物消失回呼、致死攔截串接、反應傷害標記） |

## 對照表（規格類別 → 本作 id／名稱）

名稱除了「歸炬」（規格 portable/HERO_RETURN.md 的原創名）以外都是本作命名。

| 規格類別 | loot id | 本作 id | 名稱 | 稀有度 | 行為 |
|---|---|---|---|---|---|
| St_R_LightningDance | skill.0107 | skill.lightning_dance | 躍霆 | 稀有 | lightningDance |
| St_R_OrbOfLight | skill.0109 | skill.orb_of_light | 曦珠 | 稀有 | orbOfLight |
| St_R_PhaseShift | skill.0111 | skill.phase_shift | 換影 | 稀有 | phaseShift |
| St_R_PillarOfFlame | skill.0112 | skill.pillar_of_flame | 焚柱 | 稀有 | pillarOfFlame |
| St_R_RepulsiveShield | skill.0115 | skill.repulsive_shield | 斥盾 | 稀有 | repulsiveShield |
| St_R_Scattershot | skill.0117 | skill.scattershot | 散影彈 | 稀有 | scattershot |
| St_R_ShadowOverdrive | skill.0119 | skill.shadow_overdrive | 影馳 | 稀有 | shadowOverdrive |
| St_R_Smite | skill.0121 | skill.smite | 霆罰 | 稀有 | smite |
| St_R_Somersault | skill.0122 | skill.somersault | 騰翻 | 稀有 | somersault |
| St_R_StaticDischarge | skill.0123 | skill.static_discharge | 積霆 | 稀有 | staticDischarge |
| St_R_SummonLittleBaam | skill.0124 | skill.little_baam | 芒童 | 稀有 | summonLittleBaam |
| St_L_Blizzard | skill.0057 | skill.blizzard | 霜暴 | 傳說 | blizzard |
| St_L_ButchersStrike | skill.0058 | skill.butchers_strike | 屠刃 | 傳說 | butchersStrike |
| St_L_CoinExplosion | skill.0059 | skill.coin_explosion | 金爆 | 傳說 | coinExplosion |
| St_L_HerosReturn | skill.0142 | skill.heros_return | 歸炬 | 傳說（終極） | herosReturn |
| St_L_LightExplosion | skill.0060 | skill.light_explosion | 輝爆 | 傳說 | lightExplosion |
| St_L_MentalCorruption | skill.0061 | skill.mental_corruption | 蝕心 | 傳說 | mentalCorruption |
| St_L_Multishot | skill.0062 | skill.multishot | 連羽 | 傳說 | multishot |
| St_L_PyranasFireball | skill.0063 | skill.pyrana_fireball | 化焰球 | 傳說 | pyranaFireball |
| St_L_SmallMoltenCore | skill.0143 | skill.small_molten_core | 熔心龍 | 傳說 | smallMoltenCore |
| St_L_SpectreBullet | skill.0064 | skill.spectre_bullet | 魂彈 | 傳說 | spectreBullet |
| St_U_BeamOfBalance | skill.0127 | skill.beam_of_balance | 衡光 | 獨特（終極） | beamOfBalance |
| St_U_BigChomp | skill.0154 | skill.big_chomp | 巨噬 | 獨特 | bigChomp |
| St_U_Burrow | skill.0128 | skill.burrow | 遁土 | 獨特 | burrow |
| St_U_HerWorld | skill.0129 | skill.her_world | 淵核 | 獨特（終極） | herWorld |
| St_U_Hysteria | skill.0130 | skill.hysteria | 狂爪 | 獨特 | hysteria |
| St_U_ShoutOfOblivion | skill.0131 | skill.shout_of_oblivion | 忘咆 | 獨特（終極） | shoutOfOblivion |
| St_U_WorldCracker | skill.0132 | skill.world_cracker | 裂界光 | 獨特 | worldCracker |

數值來源：`spec/skills/St_*.md`（冷卻、充能、rawDescVars）＋`assets/by_type/<Ai_/Se_/St_>*.json`（延遲、速度、範圍、proc）＋`behavior/csharp/*.cs`（行為）。
ScalingValue 的 AddedMultiplierPerLevel 0.25／0.1875／0.125／0.0875 → 本作 `m` 1／0.75／0.5／0.35；`base + lvl×L` 型數值寫成 `xxxBase`／`xxxPerLevel`。

## 本作設計與假設（都在資料或程式註解標了）

- **使用者規則優先（不影響移動）**：斥盾、積霆蓄力、狂爪、淵核的自身緩速拿掉；裂界光、衡光施放中照常移動；化焰球、狂爪不自動朝游標移動，改為照常走（化焰球另給大幅加速，速度約 10 格／秒）。
- **召喚物**（2026-11-27 改為實體）：芒童與熔心龍的幼龍現在是真的召喚物實體，共用 `src/sim/batches/heroes_more_summons.js`（type "summon"、team "hero"，敵人的範圍與投射物打得到；蘚語的林息令、生息環、葉旋步等「所有召喚物」效果也作用在它們身上）。為此該系統加了可選項：stationary／unstoppable／body／aggro／firstAttack／attack.resolve／think／dieOnUnequip／hover（預設關，葉犬月獸行為不變）。
  - 芒童：92 生命、40 護甲、不動、不可阻擋（規格 UnstoppableEffect），20 秒；每 1.5 秒（起手 0.35 秒）以瞬間光束 strike 打 5.5 格內最近敵人（規格 Ai_R_SummonLittleBaam_Baam_Atk），英雄為傷害來源；超過 10 隻殺最舊的。落點用 walkablePoint 修正。
  - 幼龍：229 生命、100 護甲、無時限；每 3–5 秒或離英雄 > 5 格換盤旋點（規格 Sum_L_SmallMoltenCore_Dragon）；英雄普攻的攻擊效果 → 從幼龍位置吐火（skillProjectile，飛行的火球），命中回復幼龍 5% 最大生命；主動只有幼龍在場才能用；幼龍死亡後切到重生配置，10 秒（受冷卻縮減）後重新召喚；卸下記憶時消失。
  - 兩者的攻擊命中後觸發「召喚物自己的」攻擊效果（actorAttackEffect：群心結契、蛇紋祝禱），傷害 attackEffect 0＋REACTION 標記，不觸發英雄的攻擊效果、不會無限連鎖。
  - 本作設計：兩者都浮空、不推擠（body false）；芒童半徑 0.35、幼龍 0.45、第一次攻擊等 0.5 秒為假設；強化吐火速度 ×3（規格 ×4，本作投射物沒有分段判定，太快會穿過目標）；技能升級時規格會重生幼龍，本作略過。
  - 外觀：`src/render/sprites/summons.js`（paintLittleBaam＝大頭小光靈、頭頂芒穗；paintMoltenWhelp＝玄武岩幼龍、胸口熔核、拍翅），在 `src/render/draw_world.js` PAINTERS 登錄、`src/content/assets.js` 綁定 contentId。draw_world 的 enemyPose 加了 hover：浮空召喚物靜止時也輪播影格。已在瀏覽器預覽看過兩個召喚物與芒童光束。
- **金爆**：沒有金幣也能擲（不花錢）；規格要求金幣 > 0。花費從 `world.stats.goldGained` 扣（清房寫回 run.gold）。爆炸範圍未提供，假設 2.5 格。
- **輝爆**：連爆上限 10 次（規格無上限）。射程內沒有敵人時目標是自己（規格可指定友方）。
- **裂界光**：最長 8 秒自動結束（規格可無限維持，避免機器人卡住）；機器人用 `botRelease` 在 3 秒時再按停止。
- 未提供、自行假設的數值：曦珠減速（25→5 以減速度 30 近似）、換影衝擊波 4.5 格、積霆範圍隨蓄力 0.5→1 倍、屠刃肉塊存在 15 秒與撿取半徑 1、連羽副目標範圍 3、熔心龍飛行速度 6、淵核吸力曲線（5 格內 4 格／秒、20 格外 1.5 格／秒）與爆炸範圍 7、狂爪爪擊 120° 3 格、霜暴護盾不衰減（規格會衰減）。
- 反應傷害：連羽的箭、熔心龍吐火、芒童的光束帶 `tags.reaction`，本批次所有「攻擊效果」鉤子都略過這種傷害，避免互相無限觸發。熔心龍吐火與芒童的攻擊 attackEffect＝0（召喚物自己的攻擊，不觸發英雄的攻擊效果）。
- 歸炬自動復活：combat.js 在 onFatal 之後會把 invulnUntil 設成 0.3 秒，所以倒地期間每 tick 補回無敵；觸發時清掉被打斷動作留下的 unstoppable／guard／hidden／phasing。

## 需要改共用檔才能完全照規格（沒有改，留給之後；依重要性排序）

1. **（最重要）歸炬銷毀記憶**：在接上之前，歸炬每個房間都會重新出現——等於每房一次免費復活、一次免費施放，說明寫的「銷毀」只在當房成立。
   細節：施放後把 `{ uid, id, slot }` 推進 `world.flags.consumedSkills`，並在 `skill.state.consumed` 標記（本房間內不能再用）。需要 `src/run/session.js`（或 run.js）在提交／清房時讀這個陣列，把該技能從 `run.equipment.slots` 移除（精華留在槽上，規格 SKILL_DESTRUCTION.md）。
2. **歸炬永久 +AD／AP**：現在只加在本房間的英雄上。需要 run 層的永久屬性加成（例如 `run.permanentStats`），在 heroSetup 帶進 createHero。
3. **屠刃永久增傷、金爆傷害倍率**：存在 `skill.state`，換房間就重置。需要 run 層把技能狀態（以裝備 uid）存起來並在建英雄時還原。
4. **忘咆獵殺威脅等級**：讀 `world.huntLevel`（目前沒人設定，等於 0）。需要 `roomSetup` 把 `run.roomEntry.huntLevel` 傳進 createWorld 設成 `world.huntLevel`。
5. ~~**召喚物外觀**（芒童、幼龍）~~：2026-11-27 已完成（見上面「召喚物」）。
6. **掉落池與稀有度**：規格 loot_inventory 這 28 個的 excludeFromPool 都是 false，所以沒有加 excludeFromPool；但 `src/run/run.js` rollSkill 目前不分稀有度平均抽，獨特記憶會跟常見一樣常出現（需要稀有度權重）。狂爪（skill.0130）同時是規格的森林首領魂祭壇專屬掉落，首領魂祭壇還沒做。
7. **獨特稀有度的介面**：本批 locale 補了 `rarity.unique`（與 essences_common_rare 批次相同）；`src/ui/style.css` 沒有 `.r-unique` 顏色，`src/run/run.js` 的拆解／售價倍率表沒有 unique（退回倍率 1，不會出錯）。

## 測試狀態

- 特效配方沒有在圖鑑「預覽」實際看過（多個代理同時改檔，沒開瀏覽器）；之後請在圖鑑逐一預覽，特別是 holy/smite、shadow/black-hole、explosions/cartoon-pow、impacts/impact-frame 的大小。
- 本批的主特效沒有和別人一起把任何 pixelfx 推到 4 個的上限（檢查時最多 3 個）。

- `node <scratchpad>/run.mjs <ids>` 篩出本批 28 個 skills 測試：全部通過。
- `npm test` 的 replay／assets 重播失敗不是這批造成的（把這批資料拿掉也一樣失敗：各批次都在加入可掉落記憶，掉落池變了）；需要在所有批次完成後 `npm run goldens` 並在 PROGRESS 記錄原因。`stars › 每類數量不超過上限` 是別的批次的問題。
