# 批次補齊規格內容的工作指南（2026-11-27 夜起）

使用者要求：**規格資料夾裡有的記憶、精華、角色全部做進遊戲**。沒有完整行為規格的，照已有規格的同類推測；自己的設計在資料或程式註解標「本作設計」。
大量內容分批做，每批**只動自己的兩個檔案**（加上可選的輔助檔），所以多人／多個代理可以同時做而不互相覆蓋。

## 檔案

| 你的批次 | 放什麼 |
|---|---|
| `src/content/batches/<批次>.js` | `export default { definitions, locale, behaviors, fx, essenceFx }`：資料、zh-TW 文字、行為驗證、特效配方 |
| `src/sim/batches/<批次>.js` | `export default { skills, essences }`：技能處理器、精華處理器 |
| `src/sim/batches/<批次>_*.js`（可選） | 處理器太多時拆出去的輔助檔，從上面的檔案 import |

**不要改**共用檔（skills.js、essences.js、locale.js、behaviors.js、skill_fx_recipes.js、sim/skills/index.js、sim/essences.js、其他人的測試檔…）。需要共用工具就在自己的批次檔裡寫一份；真的需要改共用檔，在回報裡說明要改什麼。
**測試是例外**：測試一律用共用的測試場地 `tests/arena.mjs`，缺場景或缺選項就擴充它（見下面「測試怎麼寫」）。
批次檔已登記在 `src/content/batches/index.js` 與 `src/sim/batches/index.js`，載入時自動合併。
注意循環 import（2026-11-27 修正：essences.js／skills/index.js／stars.js／room_mods.js 改成在檔尾合併批次處理器，循環時延到微任務，所以批次檔 import 它們已經安全）：sim 批次檔可以 import `src/sim/skills/skill_kit.js`、`skill_common.js`、`../world.js`、`../combat.js`、`../statuses.js`、`../essences.js` 的 `addBuff`／`gemValue`…，但**不要在模組頂層使用** SKILL_HANDLERS／ESSENCE_HANDLERS。

## 必讀（照這個順序）

1. `CLAUDE.md`（專案守則、檔案地圖）。
2. `docs/CONTENT_RULES.md`：必填欄位、說明模板（數值佔位 `{dmg.x}`、`{p.x}`、`{g.x}`）、**特效配方規則**（依名稱與說明挑 pixelfx、不擋視野、不是斬擊就不用斬擊、同一主特效最多 4 個技能）。
3. `docs/DAMAGE_RULES.md`：傷害公式、`params.dmg` 每段要寫 attackEffect／proc、精華 trigger／scope 列舉、什麼會觸發什麼。
4. `docs/spec/SKILL_SYSTEM.md`、`docs/spec/SKILLS_ESSENCES.md`（已實作的常見技能／精華的整理範例）。
5. 範例程式：`src/content/skills.js`、`src/content/essences.js`、`src/sim/skills/common_skills.js`、`src/sim/skills/skill_kit.js`（strike、skillProjectile、cast、dashAction、emitFx）、`src/sim/essences.js`、`src/content/skill_fx_recipes.js`。

## 規格來源（`/Users/roy/Documents/ChatGPT/sodrecomp/deliverables/game_spec_pack/`）

- `spec/skills/<類別名>.md`、`spec/essences/<類別名>.md`：每個記憶／精華的說明與數值（INDEX.md 是總表）。
- `catalogs/skills.json`、`catalogs/essences.json`：原始數值（冷卻、充能、係數）。
- `behavior/csharp/<類別名>.cs` 與 `Se_*`／`Gem_*` 相關檔：行為原始碼（最準）。
- `portable/*.md`（例：COMMON_*.md、RARE_ESSENCE_*.md、<角色>_Q.md／_R.md／_TRAITS.md）＋同名 json／reference.mjs：整理好的行為規格。
- `portable/loot_inventory.json`：每個物品的稀有度與 `skill.00xx`／`essence.00xx` 編號（資料的 `sourceRef` 寫這個編號）。

## 名稱

玩家可見名稱用**原創名稱**：規格包 portable 文件或 content_registry 有原創名就用；`spec/*/INDEX.md` 的中文名是原作翻譯，**不要用**。都沒有就自己取一個貼切的原創名（2–4 字，風格參考現有的「墨矢、黯樁、凝霜扇、循刻、近磐」），在資料旁註解「本作命名」。

## 每個項目的完成條件

- 資料：id（`skill.<英文蛇形>`／`essence.<英文蛇形>`）、kind、slot（掉落記憶用 `"any"`；角色專屬 q／r／identity／basic／movement）、rarity（common／rare／epic／legendary／unique）、behavior、nameKey、descKey、sourceRef、icon `{ shape, hue }`（shape 用 icons.js 已有的）、fx `{ color, style }`、params（數值照規格；傷害係數在 `params.dmg`）。精華另要 trigger、scope。
- 說明：寫清楚數值，用佔位符讓介面自動算出實際數字。
- 處理器：命中一律用 `strike`／`skillProjectile`（自動有特效事件），其他階段用 `emitFx`。不影響移動（使用者規則：普攻與招式可邊走邊放）。
- 特效配方：在批次的 `fx`（技能）或 `essenceFx`（精華，procKind 要對到你發的 `essence.proc` 的 kind）寫一筆，依名稱與說明挑 pixelfx（`src/vendor/pixelfx/fx/` 下有 260 種：fire、ice、lightning、holy、shadow、nature、water、melee、impacts、explosions、arcane…）。
- **特效大小跟著判定**：範圍類的特效在配方寫 `fit: true`（半徑、張角、長寬自動照判定），不要寫死像素；特效庫有兩個來源（`<分類>/<名>` 與擴充版 `ext/<分類>/<名>`）；地上的範圍特效要看得出前後（用俯視的 `custom/…` 版本）。寫法、範例、新特效在哪裡登記：`docs/CONTENT_RULES.md`「特效大小跟著判定、新特效在哪裡登記」。`npm test` 的 `fx_size` 會量你的記憶／精華，超出範圍就失敗（改配方，不要加豁免）。
- **事件**：記憶與精華幾乎不用新事件——`strike`／`skillProjectile`／`emitFx` 發的 `skill.fx`、精華的 `essence.proc`（種類放 `kind`，畫面拿到時在 `subKind`）就夠了。房間道具、星座效果之類真的要新的事件名稱時，照 `docs/CONTENT_RULES.md`「新增一個事件」做三步：`src/sim/event_catalog.js` 登記名稱與欄位 → 只要播特效就在 `EVENT_FX` 加同名配方 → `src/audio/event_sounds.js` 加一列（有聲音或 `silent`），最後跑 `node tools/audio/event_sites.mjs`。例：房間道具「破碎祭壇」被打碎時發 `emit(world, "rmm.shatter", { x, y, gold })`，目錄加 `["rmm.shatter", "sim", "破碎祭壇被打碎", { must: "x y gold" }]`、配方加 `"rmm.shatter": [e("explosions/small-explosion", { light: 0.3 })]`、音效加 `{ event: "rmm.shatter", silent: "金幣聲由 gold.gain 發" }`。沒登記就發出，`npm test` 會失敗並指到目錄（跑到那一行的測試在執行時被擋；沒有測試跑到時，`tests/event_catalog.test.mjs` 掃原始碼抓）。
- 跑 `npm test`：內容規約、每個主動技能都能施放並打到敵人、特效配方檢查都要過。別的批次同時在改，若失敗來自別人的檔案就忽略並在回報裡提。
- 規格沒寫清楚、自己決定的地方：資料或程式註解標「本作設計」或「假設」。

## 測試怎麼寫（一律用共用的測試場地）

測試檔**不要自己建房間**（不要 import 建房間的函式）、**不要自己再寫一份「什麼都不按」的輸入**：全部從 `tests/arena.mjs` 拿。缺場景或缺選項就擴充 `tests/arena.mjs`（順手在 `tests/arena.test.mjs` 補一個測試），不要在自己的測試檔裡另外寫一份。
`npm test` 有自動檢查（`tests/arena_guard.mjs`）：自己建房間或自己定義不按鍵輸入會失敗，訊息會指到共用場地。真的搬不過去的才在那個檔的例外清單加一項並寫原因。

四種場景（每種只給「跟預設不一樣的東西」；共同的選項：`heroId`、`equipment`、`hero`（`stars`／`level`／`starState`…）、`room`、`seed`、`depth`、`log: true` 記事件、`heroSetups` 多位英雄）：

```js
import { idle, advance, startingGear, equip, fullStars, foesOf, placeEnemy, emptyRoom, skillArena, enemyArena, bossArena, bossReady } from "./arena.mjs";

// 1. 技能測試場：帶著要測的記憶／精華，三隻打不死的敵人已經排在面前（暖身 130 tick 做完了）
const gear = equip(startingGear("hero.verdedge"), { q: "skill.mystic_dagger" }); // 沒寫的槽保留起始記憶；null＝清空
gear.gems.q = [{ uid: 900, id: "essence.<你的精華>", quality: 100 }];
const w = skillArena({ equipment: gear, line: 2.5, log: true });
const foe = foesOf(w)[0];
advance(w, 1, idle({ q: true, ax: foe.x, ay: foe.y })); // 按一下 Q、瞄準第一隻
advance(w, 60);                                          // 什麼都不按，跑 60 個 tick
t.ok(foe.hp < foe.maxHp);

// 2. 空房間：只有英雄（被動、星座、房間效果）；"none"＝一建好就已清房，預設＝走進去才開始
const room = emptyRoom({ encounter: "none", heroId: "hero.flinttrail", hero: { level: 4, stars: fullStars(["star.<你的星>"]) } });
const dummy = placeEnemy(room, "enemy.buttonback", 0, -3); // 在英雄前方 3 格放一隻

// 3. 區域敵人場：敵人照自己的 AI 打（不暖身；往前走才開戰）
const fight = enemyArena(["enemy.buttonback", { id: "enemy.slatepincer", miniBoss: true }], { seed: 7 });
advance(fight, 1200, idle({ my: -1 }));

// 4. 首領場：bossReady 走到首領開戰，回傳首領
const arena = bossArena("enemy.trioath", { room: "room.pivot_ring", seed: 11 });
const boss = bossReady(arena, "enemy.trioath", { keepAlive: true }); // 「準備好了」的條件不一樣就給 until: (b) => !b.spawning

// 多位英雄：每位一份設定，照座位順序
const seat = (heroId) => ({ heroId, equipment: startingGear(heroId), hp: null });
const duo = enemyArena("enemy.buttonback", { heroSetups: [seat("hero.verdedge"), seat("hero.flinttrail")] });
```

每個函式能給什麼，看 `tests/arena.mjs` 裡的註解；整局流程（選路、祭壇、存檔）的測試走 `tests/harness.mjs`／`multi_harness.mjs`，不經過場地。

## 回報

最後回報：做了哪些（規格類別名 → 本作 id／名稱）、哪些沒做完與原因、需要改共用檔的地方。也把同樣內容寫進 `docs/batches/<批次>.md`（新檔，給之後的人接手）。
