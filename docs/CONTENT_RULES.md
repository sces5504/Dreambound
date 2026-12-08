# 新增記憶（技能）／精華的規約

> 載入時由 `src/content/content_rules.js` 自動檢查，違反就無法啟動（`npm test` 也會失敗）。傷害公式見 [DAMAGE_RULES.md](DAMAGE_RULES.md)。

## 技能（記憶）資料必填

```js
{
  id: "skill.xxx", kind: "skill", slot: "q" | "r" | "identity" | "basic" | "movement" | "any",
  behavior: "處理器名",            // src/sim/skills/ 的處理器（登錄在 skills/index.js）
  rarity: "common" | "rare" | ...,   // slot "any" 的常見技能要寫
  skillType?: "ultimate",          // 終極技能（規格 SkillType）
  nameKey, descKey,                  // locale.js 的鍵；說明要用數值佔位（下面）
  icon: { shape, hue },              // src/render/icons.js 的形狀
  fx: { color: "#rrggbb", style },   // 特效：style ∈ fire / frost / shadow / light / bullet / steel
  params: {
    cooldown, ...其他數值,
    dmg: { 名字: { ad?, ap?, bonusHp?, m?, type?, element?, canCrit?, attackEffect, proc, chain? } },   // 所有傷害係數都放這裡；attackEffect／proc 必填（DAMAGE_RULES §8）
  },
}
```

## 處理器寫法

- 命中範圍一律用 `strike(world, hero, skill, shape, p.dmg.名字, opts)`；投射物一律用 `skillProjectile(world, hero, skill, { …, dmg: p.dmg.名字 })`（`src/sim/skills/skill_kit.js`）。
  兩者會發 `skill.fx` 事件，`src/render/skill_fx.js` 依配方（經 `fx_player.js`）播出 pixelfx 特效、`src/audio/sfx.js` 播放統一音效——新技能不用寫畫面程式，但要在 `skill_fx_recipes.js` 加一筆依名稱與說明挑的特效配方（見下方「特效配方」）。
- 起手、架式、蓄力、瞬移等用 `emitFx(world, skill, phase, data)`（phase：cast／buff／end／charge／release／dash／blink／proc／stack／mark／zone）。
- 非範圍的傷害（延遲區域、自訂投射物）用 `specDamage(hero, skill, p.dmg.名字)` 算數值，不要自己寫係數乘法。
- 施放不影響移動（使用者指示）：`allowMove: true`；位移類技能用 `dashAction`。
- 施放完成呼叫 `castComplete(world, hero, skill)`（精華與被動的施放觸發）。
- **技能狀態（`skill.state`）與實體上的欄位只放純資料**：不要存英雄、敵人、投射物這些實體物件（例：`st.armorHero = hero`、`st.proj = 投射物`）。
  多人同步會把狀態整份打包，存到英雄自己就是循環參照（2026-12-02 的 bug：房主每個 tick 出錯、畫面掉事件、預警留在地上）。
  要記「是哪個實體」就存 id，或用模組裡的 `WeakMap`（例：`memories_rare_b_kit.js` 的 `setBuffOwner`／`isBuffOwner`）。`tests/net_snapshot.test.mjs` 會逐個記憶檢查。

## 特效配方（2026-11-27 使用者第四次回饋）

每個技能（基礎攻擊與迴避以外）都要在 `src/content/skill_fx_recipes.js` 的 `SKILL_FX` 有一筆配方，精華的觸發特效寫在 `ESSENCE_FX`。
載入時合併成 `def.fx.pfx`；畫面由 `src/render/skill_fx.js` 播放，沒寫的階段才退回通用表。

- **依名稱與說明挑特效**：爪擊用 `melee/claw-swipe`、噴火用 `fire/fire-breath`、寒風扇形用 `ice/frost-breath`、掌擊用 `impacts/blunt-hit`、踐踏用 `impacts/ground-slam`……不是斬擊的技能不能用斬擊（測試會檢查名稱有沒有「斬／劍／刃／鋒／掃」）。
- **混合**：一個階段可以放多個特效（例：躍刺＝落地衝擊＋刺擊；黯樁＝刺擊＋暗影之手把敵人拉回）。
- **不濫用**：同一個 pixelfx 當「第一個特效」的技能最多 4 個（測試檢查）。
- **不擋視野**：禁止光柱類與物件類（`src/content/fx_facts.js` 的禁用清單，`fxBanned`：holy-pillar、magic-circle-cast、respawn-beam、loot-beam、ice-shatter 冰磚、pickups/*）、側視人物動作 `moves/*`、天氣、轉場、介面。架式類用「進場一下＋腳下低調的地面效果」，不要整段循環亮光（大片、會蓋住角色的那種）。
- **持續型增益期間身上要有特效**（使用者指示 2026-12-03：「好幾個持續型增益只有施放那一下有特效，期間身上沒東西」）：記憶或精華給英雄 2 秒以上的限時增益／架式／「下一擊已強化」，除了施放那一下，期間要有一個小的、跟著英雄的持續特效，增益沒了就收。做法：
  - 用 `src/content/buff_fx.js` 的零件，攤開放進該階段的配方（通常是 `buff`；精華放 `proc`）：`orbitAura`（繞身光點：攻速、急速）、`riseAura`（腳邊往上飄的光點：傷害、法力）、`ringAura`（腳下虛線環：護甲、架式）、`glintAura`（頭上小星：等著被用掉的強化）、`heldFx("特效名", …)`（pixelfx 現成的循環特效）。畫法在 `src/render/fx_custom/buff-aura.js`。
  - 第一個參數決定「什麼時候結束」，直接讀模擬狀態：`onState("until")`＝這個技能的 `skill.state.until` 還是未來的 tick；`onBuff("key 開頭")`＝英雄身上還有這個 key 開頭的限時加成（`addBuff` 的 key、精華的 `ecrTimed`／`elArmor`／`elStats`）；`ON_OVERRIDE`＝普攻還被替換（`hero.basicOverride`）；`ON_SECONDS`＝照事件秒數（只有「只會照時間結束、事件的 seconds 就是增益長度」才用）。增益可能給召喚物的招式包一層 `selfOnly(…)`。所以新增限時增益時，把結束時間記在 `skill.state` 或給 `addBuff` 一個 key，畫面就接得上，不用另外發事件。完全沒有事件的增益（連風環、逐汐滴、沉星帶原本就是）要在「加成從沒有變成有」的那一下發一次 `emitFx(…, "buff")` 或 `essence.proc`（刷新不用發），配方才有東西可以接；名字短的 key 用 `slotKeys("gale")` 列出四個槽。
  - 小、不蓋住角色、`light` ≤ 0.4；不同主題用不同零件與顏色，同一位角色的招式盡量一致；**冰雪類特效只給寒冷技能**。
  - **不要用 `status/rage`、`status/burning`、`status/haste`、`lightning/electrified` 這類「身上狀態」當英雄的增益**：它們會把 pixelfx 的替身人形（抖動的身體、殘影）畫在英雄身上（英雄沒有把自己的精靈交給特效）。敵人身上的用 `actor: "required"`（用敵人自己的精靈）沒有這個問題。
    2026-12-03 起載入時會檢查（特效事實 `fx_facts.js` 標 `body` 的特效，`drawsDummy`）：技能與精華的配方用到這些特效而沒有 `actor` 就報錯。真的要用（例如傳送的消散）就寫 `actor: "hero"`，播放器會拿英雄自己的精靈當身體（`rc.heroSpriteOf`）。
  - 播放器的保證（`src/render/fx_player.js`）：跟著英雄的持續項目每位英雄只會有一份（重複施放不會疊兩份）、英雄倒下就收、換房間全部清掉（`renderer.setWorld`）。
- **循環特效要有結束**：loop 類（噴火、光束、狀態）沒寫 hold／life 時預設 0.6 秒淡出。
- 欄位說明在 `skill_fx_recipes.js` 檔頭（at、turn、fit、speed、skip、life、once、hold、follow、layer）。`hold` 看模擬狀態的寫法（"state"／"buff"／"override"）在 `fx_player.js` 的「英雄身上的持續型增益」一節。投射物外觀用 `proj`、命中用 `hit`。
- 新增後在圖鑑按「預覽」實際看一次：方向、大小對得上判定範圍、英雄沒被蓋住。

### 統一特效管線（2026-11-30）

所有攻擊特效（普攻、記憶、精粹、敵人與首領招式、投射物、受擊、死亡）同一套作法，見 **docs/FX_PIPELINE.md**：

- **只寫配方，不寫畫面程式**：記憶／精華在 `skill_fx_recipes.js`；事件、英雄、投射物、敵方範圍攻擊、個別敵人與區域在 `src/content/fx_recipes.js`（`EVENT_FX`、`HERO_FX`、`PROJECTILE_FX`、`AREA_FX`、`ENEMY_FX`、`ZONE_FX`）。播放一律經 `src/render/fx_player.js`。
- **禁止**在 `src/render` 用 `vfx.slash／thrust／beam／ring／impact／burst／decal`（已刪除）或自己畫粒子、圓環、光束、幾何投射物；測試 `tests/fx_recipes.test.mjs` 會擋。
- 新敵人：在 `ENEMY_FX` 依圖鑑說明寫 `area`（依形狀）或 `<招式名>`、需要時 `proj`／`death`；沒寫就用區域預設與通用表。新投射物 style 要在 `PROJECTILE_FX` 加本體與命中。
- 特效庫有兩個來源：原本的 `<分類>/<名>` 與擴充版 `ext/<分類>/<名>`（`docs/FX_PIPELINE.md`「特效庫的兩個來源」）；兩邊都沒有合適的：在 `src/render/fx_custom/` 寫 pixelfx 介面的模組（同像素格、`fit` 色盤、遞色），配方用 `custom/<名>`。

### 特效大小跟著判定、新特效在哪裡登記（2026-12-08，架構整理第 2 輪）

- **配方只寫 `fit: true`**（可加 `k` 微調倍率）。半徑、扇形的張角、長方形的長與寬都由播放器照這次判定算，蓄力變大的招也自動對上。不要寫特效庫的選項名稱（`fit: "radius"`）、不要在 `opts` 寫死像素大小。完整規則：`docs/FX_PIPELINE.md`「特效大小跟著判定」。

  ```js
  // 扇形：寒霜錐噴滿整個判定（半徑與張角都跟著判定）
  "skill.frost_fan": { cast: [], strike: [e("custom/frost-cone", { aim: true, fit: true, light: 0.3 })] },
  // 長方形：重斬沿整段判定（長與寬都跟著判定），放在判定的近端、朝判定方向
  "skill.butchers_strike": { "strike.rect": [e("custom/cleave-crack", { at: "start", turn: true, fit: true })] },
  // 圓形：沒有大小選項的特效也可以（整個縮放），前提是特效事實登記了原始半徑 raw
  "skill.mist_veil": { strike: [e("shadow/dark-explosion", { fit: true, k: 1.25 })] },
  ```
- **每個特效自己的事只寫在 `src/content/fx_facts.js`**（大小選項 `size`、張角選項 `arc`、寬度選項 `width`、原始半徑 `raw`、聲音家族 `family`、腳下圓環的比例 `flat`…）。配方用到一個還沒登記的特效而且要它跟著判定：在那裡加一行。寫了 `fit` 卻不能縮放的特效，載入時就會報錯並告訴你怎麼辦。
- **每個用到的特效都要有擺法**（HD-2D 新畫面，2026-12-09 票 #34）：在 `src/content/fx_placement.js` 登記 `ground`（形狀在地面上的：刀光、扇形、光束、投射物、地上的池子）或 `stand`（往上長的：爆炸、火柱、狀態圖示、身上的光）；地上一層＋往上長一層的寫進混合型 `FX_MIXED`（值＝暫時的擺法）。漏寫 `tests/fx_placement.test.mjs` 會指出是哪一個。單一配方要不一樣就在配方項目寫 `place`（例：`buff_fx.js` 的 `ringAura` 寫 `place: "ground"`）。自製模組把地上的圓畫成前後壓扁的橢圓時，在特效事實登記 `tilt`（壓扁的比例），新畫面貼地時會拉回真的圓。做法：`docs/hd2d/S6_FX_PLACEMENT.md`。
- **新增自製模組**（`src/render/fx_custom/<名>.js`）：照特效庫既有的圖樣改寫（不要做純幾何的光片）；在 `fx_facts.js` 登記；跑 `node tools/fx_measure.mjs` 更新量測資料；`CLAUDE.md` 的檔案地圖與 `docs/FX_PIPELINE.md` 的自製模組清單各加一句。
- **地上的範圍特效要看得出前後**：斜視角，地上的圓畫成橢圓（前後 ÷ 左右約 0.6），不要畫成一條水平線。特效庫裡側視的地面特效（冰環、地震、毒池、石刺…）已經有俯視的自製版本（`custom/ice-spike-ring`、`quake-ring`、`toxic-pool`、`poison-fog`、`earth-spike`、`icicle-drop`、`thorn-ring`、`dirt-burst`）；腳下本來就有圓環只是太扁的，在特效事實登記 `flat` 就會自動前後拉開。
- **自動檢查**（`npm test`）：`tests/fx_size.test.mjs` 用真的模擬事件量每個記憶與精華「最大的特效 ÷ 判定」，圓與扇形要在 0.6–1.6、長方形 0.4–1.6。新內容超出範圍就會失敗——改配方，不要往豁免清單 `tests/fx_size_exempt.json` 加（那份清單只放這一輪之前就對不上、還沒修的舊項目）。`tests/fx_round2.test.mjs` 擋在畫面程式裡手寫技能畫面。
- 改了看得到的東西要給使用者前後對照：先在 `tools/fx_compare/items.mjs` 加一筆、`node tools/fx_compare/capture.mjs before <key>` 截改之前，改完再 `after <key>`（對照頁 `/demos/fx_compare/`）。

## 說明模板（介面自動填數值）

| 佔位 | 顯示 |
|---|---|
| `{dmg.名字}` | 依目前英雄 AD／AP／額外生命、技能等級算出的傷害，後面標係數與類型元素，例「74（1.8 AP 火焰魔法）」 |
| `{dmg.basic}` | 普攻 1 AD 物理 |
| `{p.路徑}` | 參數值，例 `{p.cooldown}`、`{p.dmg.shot.apFull}` |
| `{pct.路徑}` | 參數 ×100%，例 `{pct.movementCooldownCut}` → 60% |
| `{zp.路徑}` | 怪物生命類參數 × 區域／難度生命倍率（呼叫者傳 `ctx.zoneHp`＝`difficultyScale(難度, 區域索引, 區域).hp`，跟模擬同一個倍率）；沒有區域（圖鑑）顯示基礎值加「（隨區域成長）」。例：伏擊 `{zp.spawnerHp}` |
| `{g.路徑}`／`{gpct.路徑}` | 精華依品質成長後的值（GemDefault） |

佔位對不到資料時載入失敗，所以說明一定和實際數值一致。

## 精華資料必填

`id, kind: "essence", trigger, scope, behavior, rarity, nameKey, descKey, icon, params`（數值寫 `{ base, m }`；trigger／scope 見 DAMAGE_RULES §8.2，介面會顯示「觸發：施放此技能時」等）。說明用 `{g.x}` 顯示依品質成長後的數值。處理器在 `src/sim/essences.js`；有視覺回饋的精華發 `essence.proc` 事件。

## 標籤與規則顯示

描述標籤（終極、元素、攻擊效果、硬控、治療、護盾、位移）由 `src/content/content_tags.js` 從資料自動推導；說明卡與圖鑑自動顯示每段傷害的攻擊效果、觸發係數、連鎖，以及精華的觸發時機與作用範圍。不用手寫。

## 星座資料必填

`id: "star.x", kind: "star", category: "D"|"L"|"I", behavior, nameKey, descKey, icon, params.values: [各等級數值]`；說明用 `{s.values}`／`{spct.values}`。處理器在 `src/sim/stars.js`；run 層效果用 `params.effect` 並在 `src/run/run.js` 以 starValue 讀取。

## 圖鑑

圖鑑直接讀 content registry（`content.all(kind)`），新增資料會自動出現，不用手動登錄。

## 新增一個事件（2026-12-08，架構整理第 3 輪）

模擬跟畫面、音效、介面、連線之間只靠事件溝通。**先找現成的**：記憶命中用 `strike`／`skillProjectile`、其他階段用 `emitFx`（都發 `skill.fx`）；精華觸發發 `essence.proc`（種類放 `kind`）；敵人範圍攻擊用延遲判定區（`telegraph`／`area.hit`）。全部事件、各自帶什麼欄位，查 `src/sim/event_catalog.js`（依主題分組，一列一個事件）。真的需要新事件時做三步：

1. **目錄登記**：在 `src/sim/event_catalog.js` 對應的組加一列 `[名稱, 誰發出, 什麼時候發出, { must: "一定有的欄位", may: "有時有的欄位" }]`。誰發出：`"sim"`＝房間模擬（`src/sim`）、`"run"`＝一局流程（`src/run`）、兩邊都發寫 `"sim run"`。
2. **要不要特效**：只要在事件位置播一個特效 → 在 `src/content/fx_recipes.js` 的 `EVENT_FX` 加一筆**同名**配方就會播（預設查表），不用改畫面程式。還要震動、閃光、浮字、條件、上色 → 才在 `src/render/event_fx.js` 的分派寫專屬分支（`curse.*`／`lucid.*` 在 `src/render/curse_fx.js`、`miniboss.*` 在 `miniboss_fx.js`、`mirage.*` 在 `mirage_fx.js`）。
3. **音效表一列**：`src/audio/event_sounds.js` 的 `EVENT_SOUNDS` 加 `{ event, keys, when, play }`，不要聲音就寫 `{ event, silent: "理由" }`。最後跑 `node tools/audio/event_sites.mjs`（重新產生「每個事件在哪裡發出」的總表）。

範例：撿到金幣的 `gold.gain`（沒有專屬分支，靠預設查表播配方）——

```js
// 發出（src/sim/…）
emit(world, "gold.gain", { x: hero.x, y: hero.y, amount });
// 1. 目錄（src/sim/event_catalog.js「金幣、物品與一局的流程」那一組）
["gold.gain", "sim", "得到金幣", { must: "x y amount", may: "star" }],
// 2. 特效（src/content/fx_recipes.js 的 EVENT_FX；同名＝自動播）
"gold.gain": [e("spawn/coin-drop", { speed: 2.2, life: 0.9, light: 0.25, native: true })],
// 3. 音效（src/audio/event_sounds.js 的 EVENT_SOUNDS）
{ event: "gold.gain", keys: ["gold"], when: "得到金幣（自己的；90ms 內合併成一聲）", play: (ev, q) => (q.mine(ev) ? [P("gold", 0.4, 25, ["gold", 90], null)] : []) },
```

**事件到消費者手上的樣子**（`src/sim/world.js` 的 `emit` 會加東西；目錄的欄位照這個寫）：

- `kind`＝事件名稱。發出時資料裡如果也有 `kind`（例：道具或精華的種類），它被改放到 **`subKind`**——畫面要比 `ev.subKind`，目錄的欄位寫 `subKind`（夢塵石破碎的特效曾經因為比錯欄位完全不播）。
- 每個事件都有 `seq`（這個世界第幾個事件）、`tick`；這些共通欄位只寫在目錄的 `COMMON_FIELDS`，各事件不要重寫。
- `heroId`：多人時 `emit` 自動加（是哪位英雄的事件），單人沒有。發出處自己一定會帶的（例 `cast`、`dodge`）才寫進那一列的 `must`。

漏了哪一步，`npm test` 會指出來：名稱沒登記、少帶 `must` 的欄位、多帶目錄沒寫的欄位 → 發出它的那個測試失敗（執行時檢查，`tests/run_all.mjs`；整套測試跑不到的發出處由 `tests/event_catalog.test.mjs` 掃原始碼檢查）；音效表少一列、畫面或介面引用了不存在的事件名稱 → `tests/event_consumers.test.mjs`；分派裡寫了「只轉給同名配方」的分支 → `tests/event_fx.test.mjs`（刪掉分支，靠預設查表）；忘了重新產生總表 → `tests/audio_events.test.mjs`。名稱要從資料算出來的（例 `r.event`）也要在目錄的 `COMPUTED`／`DATA_EVENTS` 登記。

## 新增後要做

1. `npm test`（內容規約、每個技能都能施放並發出特效、回放基準）。要為新內容寫測試：房間一律用共用的測試場地 `tests/arena.mjs` 搭（範例在 [BATCH_GUIDE.md](BATCH_GUIDE.md)「測試怎麼寫」），不要在測試檔裡自己建房間。
2. 若改了平衡或流程：`npm run goldens` 並在 docs/PROGRESS.md 記錄原因。
