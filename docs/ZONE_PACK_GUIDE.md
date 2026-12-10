# 區域包工作指南（2026-11-29 起）

使用者要求：**規格包裡的敵人、首領、地圖（區域）都做進遊戲**。一局是 tier 0 暮穗林 → tier 1（礦潮穴／熔脊／霜燧峰 抽 1）→ tier 2（靛痕庭／風桅群島 抽 1）→ tier 3 寂鐘原（規格 `portable/RUN_PROGRESSION.md`「選下一區」、`portable/zone_selection.json`）。
每個區域一個「區域包」，**只動自己的檔案**，多人／多個代理可以同時做。

## 你的檔案（已經建好空殼、已登記，直接填）

| 檔案 | 放什麼 |
|---|---|
| `src/content/batches/zone_<區>.js` | `export default { definitions, locale, behaviors, assets }`：敵人／首領資料、房間、區域定義、zh-TW 文字、行為驗證、素材綁定 |
| `src/sim/batches/zone_<區>.js` | `export default { enemyAi }`：behavior 名稱 → AI 模組 `{ think, act, preUpdate? }`（合併進 `src/sim/enemies/index.js` 的 ENEMY_AI） |
| `src/sim/batches/zone_<區>_*.js`（可選） | AI 太多時拆出去的檔案（例：`zone_lavaland_boss.js`） |
| `src/render/zone_packs/zone_<區>.js` | `export default { painters, styled, themes }`：敵人繪製器、新風格登記（招式樣式、階段分類、外觀旗標）、地面／樹冠／場景物件主題 |
| `src/render/zone_packs/zone_<區>_sprites.js` | 這一區敵人的新風格繪製器（2026-12-02 外觀翻新後全部在這裡；做法 `docs/VISUAL_STYLE.md` 第 2.3 節） |
| `tests/zone_<區>.test.mjs` | 你的測試（run_all 自動找 `*.test.mjs`）；房間一律用共用的測試場地 `tests/arena.mjs` 搭（見「完成條件」下面的範例） |
| `docs/zones/<區>.md` | 交接文件：做了什麼、規格來源、假設、沒做完的 |

**不要改**共用檔（zones.js、enemies.js、rooms.js、locale.js、behaviors.js、assets.js、sprite_registry.js、ground.js、light_sources.js、src/render/hd2d/ 的共用檔、sim/enemies/*.js、encounter.js、world.js、run.js、其他人的測試檔…）。真的需要改共用檔，在回報裡寫清楚要改什麼、為什麼。可以 **import** 共用工具。
**測試場地是例外**：測試一律用共用的 `tests/arena.mjs`；缺場景或缺選項就擴充它（並在 `tests/arena.test.mjs` 補測試），不要在自己的測試檔裡另外建房間。

## 必讀範例（照這個順序）

1. `CLAUDE.md`（守則、檔案地圖）。
2. 靛痕庭是完整範例，照它的寫法：`docs/spec/INK_ZONE.md`（規格整理）、`src/content/enemies_ink.js`（敵人／首領資料）、`src/content/rooms.js` 的 `room.ink_*`（房間）、`src/content/zones.js` 的 `zone.inkcourt`（區域定義與刷怪表）、`src/sim/enemies/ink_enemies.js`、`ink_bosses.js`、`ink_bosses_hard.js`（AI）、`src/render/sprites/ink.js`（繪製器）、`src/content/behaviors.js`（`inkSword` 等驗證寫法）、`src/content/assets.js`（sprite 綁定）。
3. 共用 AI 工具：`src/sim/enemies/common.js`（createEnemy、stepAction、thinkDue、動作佇列）、`src/sim/areas.js`（延遲判定區＝預警）、`src/sim/projectiles.js`、`src/sim/statuses.js`、`src/sim/combat.js`（dealDamage）。森林範例：`basic_enemies.js`、`riftcrown.js`。
4. `docs/DAMAGE_RULES.md`（傷害公式、元素、攻擊效果）。

## 規格來源（`/Users/roy/Documents/ChatGPT/sodrecomp/deliverables/game_spec_pack/`）

- `validation/ENEMY_BATCH_PROGRESS.md`：哪一批補了哪些敵人、對應文件（先看這份找你的敵人）。
- `spec/enemies/Mon_<區>_*.md`：每隻敵人的數值、技能（canonical）。
- `portable/<…>.md` ＋同名 json／reference.mjs／test_*.mjs：逐招行為契約（例：`BOSS_SKOLL.md`、`DARK_CAVE_BAT.md`、`LAVA_*`、`SNOW_*`、`SKY_*`、`DESPAIR_*`…；用 `ls portable | grep -i <關鍵字>` 找）。
- `portable/BOSS_POOL_RULES.md`（首領招式池、困難池、死亡退場）、`portable/ENEMY_AI.md`（共用 AI）、`portable/MONSTER_WAVES.md`（刷怪）。
- `catalogs/zones.json`（區域：節點數、商人數、房間池、zoneTier）、`portable/room_encounter_index.json`（每區的刷怪規則 spawn_<區>_Default 與敵人池）。
- 美術：`portable/art/<區>_ENEMY_ART.md`（**敵人原創名稱**與外觀）、`portable/art/BOSS_BATCH8_ART.md`、`SPECIAL_ENEMY_ART.md`、`portable/art/zone_briefs.json`（區域原創名稱、色盤、地表、邊界、地標）、`portable/art/ROOM_ART.md`。

## 名稱

玩家可見名稱一律用規格包的**原創名稱**（art 文件、zone_briefs）。沒有就自己取 2–4 字的原創名，資料旁註解「本作命名」。

## 區域定義（照 zones.js 的 zone.inkcourt）

```js
{ id: "zone.<英文>", kind: "zone", behavior: "branchingMap", nameKey, sourceRef: "zone.000N",
  params: {
    tier: 1, specOrder: 0,          // tier 照 zone_selection.json；specOrder＝同 tier 的規格資源順序（tier1：礦潮穴0 熔脊1 霜燧峰2；tier2：靛痕庭0 風桅群島1）
    specName: "Zone_DarkCave",       // 房間修飾器 allowedZones 用
    bossDrop: { id: "skill.xxx", chance: 0.1 } | null, // 首領靈魂祭壇的專屬掉落（規格有寫才放）
    world: { numOfNodes, numOfMerchants, numOfEvents, specialNodes }, // catalogs/zones.json
    roomPools: { start: [...], combat: [≥4 間], merchant: [...], boss: [...] },
    encounters: { combat: { waves, budget, nextWaveAtPopulation, nextWaveTimeout, initialDelay, spawnInterval, pool: [{ enemy, chance, count, minCleared }], miniBossCandidates }, boss: { bosses: [...], initialDelay } },
  },
  refs: { rooms: [...], enemies: [...] } }
```
- **不要寫 monsterScale**：怪物縮放由區域索引公式自動算（`src/run/difficulty.js zoneScaling`，規格 GetScaledZoneIndex）。敵人資料填規格的**基礎**數值。
- 房間：`kind: "room"`，`params.theme: "<你的主題名>"`（例 `"darkcave"`），type rest／combat／merchant／boss，landmarks／scatter／clearZones／spawnZones／altar（看 rooms.js 的靛痕庭房間）。地標 type 可用既有的（tree、rock、ruinPillar、ruinWall、brazier…；圓形障礙只有 room_build.js 的 CIRCLE_TYPES），也可以自創矩形地標 type，再在主題的 `props` 給畫法。
- 小頭目修改：寫在敵人自己的 `params.miniBoss`（common.js 會讀）。

## 敵人與首領

- 資料欄位照 `enemies_ink.js`：hp、radius、speed、armor、cost（人口）、moves（每招數值）、spawnTime…；首領加 `boss: true`、招式池（pool 0 普通、pool 1 困難／夢魘：`world.encounter.scale.hardBoss`）、相位（若規格有）。
- behavior 名稱要**全域唯一**，加區域前綴（例 `caveBat`、`lavaInfernus`）。每個 behavior 在你的 `behaviors` 寫驗證（照 behaviors.js 的 `inkSword`）。
- 每招都要有**看得懂的預警**（areas 的延遲判定區、或 telegraph 事件），保留規格的前搖、判定時間與範圍。
- 首領登場演出是自動的（`src/sim/encounter.js` 的 spawnBoss 會呼叫 `startCutscene`，鏡頭推近首領、顯示名稱字卡）。想要客製：首領資料 `params.intro = { seconds, shots: [{ t, focus: { entityId } | { x, y } | "hero", zoom, ease }] }`；可加 `titleKey`（字卡副標，locale 鍵）。
- **相位轉換／大招的電影運鏡**：`import { startCutscene } from "../cutscene.js"`（從 `src/sim/batches/` 是 `"../cutscene.js"`），在 AI 裡呼叫 `startCutscene(world, { id: "<首領>.phase", seconds, shots, title })`。演出中英雄被鎖住且無敵、全域 AI 暫停，結束後 0.7 秒恢復。規格有 cutscene 的地方（例：Polaris 相位、Skoll 開場吼、Primus）照規格的時間；只是純演出的可以自己設計，但不要改變判定時序。也可以發 `emit(world, "camera.cue", { focus, zoom, seconds })` 做不鎖操作的短暫推鏡（例：大招落地瞬間）。
- 不要用 `Math.random`／`Date.now`（用 `world.rng` 或 `src/sim/rng.js`）。
- **事件**：先用現成的（`telegraph`／`area.hit` 由延遲判定區自動發、`enemy.rush`、`enemy.land`、`boss.land`、`enemy.summon`、`camera.cue`…；全部事件與欄位查 `src/sim/event_catalog.js` 的「敵人」「首領」兩組）。招式要自己的事件時，照 `docs/CONTENT_RULES.md`「新增一個事件」做三步：目錄登記 → 特效（只要播一個特效就在 `EVENT_FX` 加同名配方；要震動、閃光才在 `src/render/event_fx.js` 寫分支）→ 音效表一列（`src/audio/event_sounds.js`；有聲音或 `silent`），最後跑 `node tools/audio/event_sites.mjs`。例：首領砸地發 `emit(world, "boss.quake", { entityId: e.id, x: e.x, y: e.y, r: m.radius })` → 目錄「首領」組加 `["boss.quake", "sim", "首領砸地（r＝判定半徑）", { must: "entityId x y r" }]` → `EVENT_FX` 加 `"boss.quake": [e("custom/quake-ring", { fit: true, light: 0.3 })]` → 音效加 `{ event: "boss.quake", keys: ["enemy_land"], when: "首領砸地", play: () => [P("enemy_land", 0.8, 60)] }`。資料裡放了 `kind` 的話，畫面拿到時它在 `subKind`。沒登記就發出，`npm test` 會失敗並指到目錄（跑到那一招的測試在執行時被擋；沒有測試跑到時，`tests/event_catalog.test.mjs` 掃原始碼抓）。

## 畫面（`src/render/zone_packs/zone_<區>.js`）

- **敵人的圖一律照新風格（樣板 A）畫**：`docs/VISUAL_STYLE.md` 第 2 節（規則、共用工具 `style_kit.js`／`creature_kit.js`、「接一隻新的敵人」步驟）。繪製器 `(pose) => { buf, ax, ay, top, lights, clipped }` 放在 `zone_<區>_sprites.js`，並在 `export default` 的 `styled` 登記，才會拿到蓄勢／出手／收回的姿勢。下面這一行是舊簽名（舊繪製器仍然能跑，但不要再照它寫新的）。
- `painters: { <painter 名>: (pose, palette?) => { buf, ax, ay } }`，簽名照 `src/render/sprites/ink.js`（PixelBuffer、`pose.action`／`pose.t`／`pose.facing`…；姿勢怎麼算看 `src/render/enemy_pose.js`，HD-2D 照姿勢畫進貼圖集的一格：`src/render/hd2d/frames.js`）。素材綁定在 content 的 `assets`：`{ contentId: "enemy.xxx", event: "sprite", asset: { type: "sprite", painter: "<painter 名>" } }`。
- `themes: { <主題名>: { floor, dirt（5 階色碼，暗→亮）, litter, grass, flowers（色碼陣列）, tiles（布林，石板縫）, canopy（6 階樹冠色）或 paintCanopy(size, variant) → { buf, ax, ay }, ambient: "rgb(r,g,b)", ambientBoss, props: { <地標 type>: (p) => { buf, ax, ay } } } }`。缺的欄位用森林值。色盤照 zone_briefs.json。
- 外觀照 `<區>_ENEMY_ART.md` 的剪影與色盤；像素風、俯視 3/4、敵人 24–40 px、首領 48–80 px；不同敵人剪影要一眼分得出來。
- 特效：命中用 strike／dealDamage 會有通用特效；敵人招式的預警靠 areas（自動畫預警圈）。
- 敵人自己的招式特效寫在 `src/content/fx_recipes.js` 的 `ENEMY_FX`：範圍類的寫 `fit: true`（大小、張角、長寬跟著那一招的判定，不要寫死像素）；地上的範圍特效用俯視的 `custom/…` 版本（看得出前後，不要一條水平線）；特效庫有兩個來源（`<分類>/<名>` 與 `ext/<分類>/<名>`）。寫法、範例、新特效在哪裡登記：`docs/CONTENT_RULES.md`「特效大小跟著判定、新特效在哪裡登記」。（敵人的招式目前不在 `fx_size` 的自動量測裡，要自己在圖鑑預覽看。）

## 完成條件

- 該區 5 種左右的一般敵人＋首領（含規格的困難池、相位、召喚物／衍生物）都有資料、AI、繪製器、名稱。
- 區域定義、≥1 起點房、≥4 戰鬥房、≥1 商人房、首領房，主題外觀與規格色盤一致。
- `tests/zone_<區>.test.mjs`：每種敵人在房間裡和英雄打 20 秒不出錯且會出招、首領會出招／換相位、規格關鍵數值（至少 hp／招式係數）對得上、`planZones` 能抽到這區（tier 對）。
- `npm test` 全過（別人的批次同時在改，失敗若來自別人的檔案就忽略並在回報提）。**不要跑 `npm run goldens`**（回放基準由主線統一重生；你的區域加入後 full_run 回放可能改變，這是預期的——回報裡說一聲）。
- 規格沒寫清楚、自己決定的地方：註解標「本作設計」或「假設」。

### 測試怎麼搭場地

測試檔**不要自己建房間、不要自己再寫一份「什麼都不按」的輸入**（`npm test` 的自動檢查 `tests/arena_guard.mjs` 會擋，訊息指到共用場地）。用 `tests/arena.mjs` 的區域敵人場與首領場：

```js
import { idle, advance, foesOf, enemyArena, bossArena, bossReady } from "./arena.mjs";

// 一種敵人和英雄打 20 秒（敵人照自己的 AI；往前走才開戰）。小頭目＝{ id, miniBoss: true }，一次好幾隻＝陣列
const w = enemyArena("enemy.<你的敵人>", { room: "room.<你的戰鬥房>", seed: 7 });
advance(w, 1200, idle({ my: -1 }));

// 首領：bossReady 走到開戰並回傳首領；困難版的倍率整份給
const arena = bossArena("enemy.<你的首領>", { room: "room.<你的首領房>", seed: 7, scale: { hp: 1, damage: 0.3, hardBoss: true } });
const boss = bossReady(arena, "enemy.<你的首領>", { keepAlive: true }); // 「準備好了」預設看 ai.init；不一樣就給 until: (b) => !b.spawning
advance(arena, 600);
```

空房間（`emptyRoom`）、技能測試場（`skillArena`）、多位英雄（`heroSetups`）與其他選項的範例在 `docs/BATCH_GUIDE.md`「測試怎麼寫」；每個函式的說明在 `tests/arena.mjs` 的註解。

## 回報

做了哪些（規格類名 → 本作 id／原創名）、首領招式與相位對照、哪些沒做完與原因、需要改共用檔的地方。同樣內容寫進 `docs/zones/<區>.md`。

## HD-2D 的場景（G 段之後唯一的畫面）

區域包除了敵人繪製器與地面主題，還要寫 HD-2D 的場景主題（`scenes`）：步驟 `docs/hd2d/D1_ZONE_RECIPE.md`「加一區（或重做一區）的步驟」；整體結構 `docs/ARCHITECTURE.md`「畫面」。區域包每幀的東西只剩 `draws: [{ update, hd2d, marks }]`（1.10 的 `top`／`overlay` 在 G 段刪了，覆蓋層改給 `marks`）。
