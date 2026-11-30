# 統一特效管線（2026-11-30 使用者決定：「遊戲的所有特效（記憶、精粹、攻擊、敵人）要統一作法」＋「特效只能用 pixelfx，不要自己亂做」）

## 規則

1. **範圍（使用者 2026-11-30 補充）**：限制只管**攻擊的特效**——英雄普攻、記憶、精粹、敵人與首領招式、投射物（本體與命中）、受擊、死亡。
   這些一律用 pixelfx（github.com/patch-gg/pixelfx，`src/vendor/pixelfx`，不要改 vendor），透過配方表播放。
   其他（撿取、掉落、升級、祭壇、房間修飾器、門、轉場、畫面淡入淡出、環境、介面）**沒有限制**；這次已經一起改成配方（能用就保留）。
2. **不要全部長一樣**：依招式／記憶／精粹／事件的**名稱與說明**（`locale.js`、`enemy_codex_text.js`、規格的演出描述）挑特效，
   用換色（`color`／`pal`）、大小（`fit`／`k`／`opts`）、速度（`speed`／`life`）、兩三個特效搭配做出差異；同一個特效不要到處重複。
3. **pixelfx 沒有合適的才自己做，而且要跟 pixelfx 同一個畫風**：寫成 pixelfx 介面的模組（`meta`／`create(o)`→`{ update, draw(p) }`），
   放在 `src/render/fx_custom/`（名稱 `custom/<檔名>`），用 vendor 的 painter／`fit` 色盤／遞色（`p.dot`、`a < 1` 自動 Bayer）／`p.glow` 光層，
   同樣的像素格（PX）、有限色階、俐落像素、相近的節奏。可以 import vendor 的 core 與各類 `_lib.js`（只讀，不改）。
   一般的 canvas 線條、圓環、模糊粒子（以前 `vfx.js` 那種）使用者不接受。
4. **不是特效、可以保留的**：預警形狀（`vfx.addTelegraph`）、傷害數字、文字標記／橫幅（markers）、HUD；
   畫面回饋（`shake`、`flash`、`wave`、`juice.aberration`、`zoomKick`、hitstop、`addLight`）；精靈本身的受擊白閃、後仰、殘影、屍體淡出；環境氛圍（`ambient.js`、主題）。
5. **已刪除**：`vfx.slash／thrust／beam／ring／impact／burst／decal`、粒子、焦痕、`transientChains`／`drawLightning`、draw_world 的幾何投射物。
   `vfx.js` 只剩預警與傷害數字；`tests/fx_recipes.test.mjs` 會擋下 `src/render` 裡任何舊呼叫。

## 架構：資料表 → 播放器

```
模擬事件 ──► event_fx.js ──► 查表（src/content/fx_recipes.js／skill_fx_recipes.js）──► fx_player.play() ──► fx_bridge（pixelfx 模組）
              skill_fx.js（skill.fx、essence.proc）        area_hit_fx.js（area.hit）     mirage_fx.js（mirage.*）
              draw_world.drawProjectile ──► fx_player.ensureProjectile（投射物本體跟著飛）
```

- **`src/content/fx_recipes.js`（資料）**
  - `HERO_FX`：英雄普攻 `swing`／`swing.heavy`、射擊槍口 `shot.<style>`、命中 `hit`（＋`hit.color`）、閃避 `dodge`、受擊 `hurt`；依角色 id 覆寫，`"*"` 通用。
  - `EVENT_FX`：事件 → 配方（命中、死亡通用、首領通用招式、熔脊 `lava.*`、`enemy.dash／jump／stalk／camo`、`boss.roar`、`ink.spear`、`wall.slam`、`spin.end`、等級／資源／物品、房間修飾器…）。
  - `PROJECTILE_FX`：投射物 style → `{ body, hit, fizzle, color }`；`heroDefault`／`enemyDefault` 接住沒列出的 style。
  - `AREA_FX`：敵方範圍攻擊的通用表（扇形／寬扇形／大扇形、矩形、首領寬直線、小圈、大圈 × 元素、元素附加、`styles.ink／holy`、`colors`）。
  - `ZONE_FX`：區域預設（`death` 死亡、`spawn` 出生）：暮穗林燃盡、靛痕庭墨散、礦潮穴碎晶、熔脊燒灰、霜燧峰凍碎、風桅魂升、寂鐘原灰散。
  - `ENEMY_FX`：個別敵人／首領：`area`（依形狀）、`<招式名>`（只限那一招，對 `source.action.name`）、`proj`、`death`、`spawn`、`intro`。
  - `MIRAGE_FX`：幻膚事件與 `area.<招式>`。`SKILL_FALLBACK_FX`：記憶沒寫配方的階段（phase × style）。
  - `allFxNames()`：全部表用到的名稱（`fx_bridge` 預先載入、測試檢查）。
- **配方項目**（格式同 `skill_fx_recipes.js`）：`{ fx, at, turn, fit, k, speed, skip, light, layer, follow, hold, life, once, native, pal, color, opts, aim, actor, dy, ahead, flip, rot, chance }`。
  - `at`：origin／hero／entity／target／from／to／start／near／mid／tip／end；`follow`：true（英雄）／"entity"／"target"／"event"；
    `hold`："stance"／"seconds"／"charge"／"alive"／"event"／秒數；`actor`："required" 用該敵人自己的精靈當 pixelfx 的身體（死亡、閃現、狀態），沒有精靈就不播（不會畫出 pixelfx 的假人）。
  - 顏色：`native` 原色 → `pal` → `color` → 呼叫者給的顏色（事件、元素、技能顏色、幻膚顏色）。
- **`src/render/fx_player.js`（播放器）**：`play(list, ev, world, col, key)`、`anchor`、`ensureProjectile`／`projectileSpawn`／`projectileEnd`、`enemyRecipe`（敵人 → 區域）、
  `actorOf`（敵人精靈 → pixelfx actor）、`fxRamp`、`hexToRgb`、`FX_ADJUST`（各特效的大小鍵、角度偏移、亮度上限）。
  pixelfx 的碎石預設紫灰，播放器統一換成土色。
- **`src/render/fx_custom/`**：`bolt-link`（兩點間閃電：連鎖閃電、熔脊連鎖點燃）、`energy-beam`（可調長寬的光束：首領光束、刻輪光掃、逐光巨軀、定星射）、`crescent-wave`（飛行月牙斬波）、
  `blade-cyclone`（俯視的繞身旋斬，radius＝打擊半徑：交鋒旋轉型、凜冬獵王旋風的每次判定；pixelfx 的 spin-slash 是側視扁環）。
- **事件入口不變**：模擬照樣發事件；畫面不改模擬。

## 位置的坑（2026-11-30 定星射回報）

- 很多 pixelfx 是「側視人物手上」的特效（meta 有 `actor`、程式裡 `HX/HY`＝手的位置，常見在原點右 9–15、上 20–24 像素）：
  arcane/arcane-beam、lightning/charge-up、arcane/spell-charge、melee/thrust……。俯視角旋轉後這段偏移也跟著轉，位置會跑掉。
  槍口／手上的東西改用沒有手部偏移的特效（custom/energy-beam、projectiles/plasma-shot），位置用 `ahead`（往面向前推）＋`dy`；
  `follow: true` 時 `ahead` 會跟著英雄面向（fx_player.followFn）。
- 持續型攻擊（旋風、引導）要有「整段時間」的特效：模擬發開始事件（帶 seconds、r）＋每次判定事件，配方用 `hold: "seconds"`＋`follow: "entity"`（例：`enemy.whirl`／`enemy.whirlTick`）。
- 敵人的範圍命中震動可以用 `ENEMY_FX[id].shake` 調倍率（逐風幼影連爆 0.3）。

## 方向的坑

- pixelfx 刀光是側視「面向右」、弧形偏上：`FX_ADJUST` 的 `angleOffset`（sword-slash 0.75、double-slash 0.4）。
- 鏡像（第二段、交替揮擊 `ev.mirror`／`ev.stage === 1`）：pixelfx **先鏡像再旋轉** → 角度 = `dir + π − offset`（播放器自動處理，2026-11-30 修正舊的反向問題）。
- 不用：柱狀光（holy-pillar、respawn-beam、loot-beam、magic-circle-cast）、側視人物動作（moves/*）、側視「從頭頂劈到地上」類（heavy-cleave、earth-spike、ice-spikes、spear-sweep 在俯視角看起來不對）、帶英文字的 ui/*。

## 驗收

- `tests/fx_recipes.test.mjs`：每個名稱都存在（vendor 或 fx_custom）、場景事件不用禁用特效、身體類特效都有 `actor: "required"`、記憶與精華配方都存在、`src/render` 沒有舊 vfx 手畫呼叫。
- 瀏覽器（`?mute=1`、`__db.freeze(true)`、直接 `__db.renderer.handleEvents([...], world)` 送事件再 `renderer.render` 推幀）看過：普攻（兩個方向＋鏡像）、記憶投射物、精粹觸發、敵人扇形（榆槌）、首領光束／刻輪光掃／吼叫、連鎖閃電、敵人衝刺與閃現（用自己的精靈）、八種投射物本體與命中、一般與首領死亡（精靈燃盡／瓦解）、受擊、掉落、撿取、升級、熔脊護盾／熔岩池。
- 效能：25 發首領光彈同時在場約 12 ms／幀（推 1/30 秒、含 pixelfx 120 Hz 子步）；一般場面 < 2 ms。
