# 架構整理第 1 輪：測試共用一個「測試場地」——施工筆記

> 給做這一輪票的人（新對話）看的。規格與票在 GitHub，這份放的是規格裡不能寫的東西：檔名、盤點數字、分批名單、風險。
> 整體背景：`docs/ARCH_REVIEW_2026-12-08.md`。數字是 2026-12-08 在 `ec12fc8` 上量的，動手前自己再量。

## 規格與票

規格：[#1 規格：測試共用一個「測試場地」](https://github.com/sces5504/Dreambound/issues/1)

| 票 | 內容 | 要等誰 | 狀態 |
|---|---|---|---|
| #2 | 骨架＋空房間場景，先搬 4 個檔 | 無 | 完成（2026-12-08） |
| #3 | 其餘空房間測試搬過去 | #2 | 完成（2026-12-08） |
| #4 | 技能測試場，搬技能／精華／必做內容的測試 | #2 | 完成（2026-12-08） |
| #5 | 六個角色星座的測試搬過去 | #4 | 完成（2026-12-08） |
| #6 | 區域敵人場與首領場，搬區域與首領的測試 | #2 | 完成（2026-12-08） |
| #7 | 特例與剩下的不按鍵輸入 | #3、#4、#5、#6 | 完成（2026-12-08） |
| #8 | 收尾（自動檢查＋指南） | #7 | 完成（2026-12-08） |

照編號順序一張一張做，不平行。每張做完：`npm test` 全過 → commit 到 `arch/refactor` → 在票上留言 → 關票 → 更新這張表。

## 怎麼做一張票

1. `gh issue view <票號>` 讀票，再讀規格 #1 與這份筆記。
2. 先寫測試再寫程式（`tdd` 技能）。共用場地放 `tests/arena.mjs`（新檔）；它自己的測試放 `tests/arena.test.mjs`。
3. 搬每一份小工具之前，寫一次性的比對腳本（放暫存資料夾，不進 repo）：舊的小工具與共用場地各建一次世界，比對剛建好的狀態完全一樣。`tests/multi_harness.mjs` 的 `digest` 只比實體的 id／種類／座標／血量／存活與亂數狀態，還要另外比 `world.tick`、英雄的配裝與每個技能的冷卻、`world.flags`、`world.eventLog` 的長度。
4. 只改 import 與搭場地的小工具，**不改斷言**。搬不動的留在原處，記進下面的「例外清單」。
5. 單跑一個檔：`node tests/run_all.mjs "<檔名> ›"`（過濾字串是「檔名 › 測試名」的子字串，不是前綴）。執行器會先載入全部測試檔，所以 `tests/arena.mjs` 一壞，所有測試都會壞——每張票結束前一定要跑 `npm test`。
6. 全部票做完後做一次程式審查（`code-review`），範圍從 `ec12fc8` 開始。最後確認 `git diff ec12fc8 -- src tests/baseline tests/goldens tests/cases` 是空的（這一輪不碰遊戲程式與基準）。

## 比對工具（施工時做的，放在暫存資料夾，不進 repo）

不是一份一份比小工具，而是**整個測試套件一起比**：用 node 的 loader hook 把 `createWorld`／`stepWorld` 包一層，記下每個測試建的每個世界——建好時的完整指紋（整個世界轉成文字，跳過內容物件與函式，Map／Set 展開）、每一步的摘要（tick、亂數、事件數、旗標、實體）滾成一個雜湊、測試結束時的完整指紋。開工前錄一份（1093 個有世界的測試、2783 個世界，兩次執行完全一樣），每張票做完再錄一份，必須完全一樣（只會多出 `arena ›`）。遭遇設定的鍵順序不影響行為，比之前先排序。

每張票的關卡：`npm test` 全過；測試名單（去掉毫秒）跟開工前一樣；世界指紋一樣；`git diff -U0 -- tests | grep 't\.(ok|eq|notEq|throws)('` 是空的（斷言行沒被動到）；`git diff ec12fc8 -- src tests/baseline tests/goldens tests/cases tests/*harness.mjs` 是空的。

**工具與「開工前」的紀錄另外備份在 `.claude/r1_trace/`**（沒有進 git，也不要 commit）：`hooks.mjs`／`register.mjs`／`trace_run.mjs`（錄指紋）、`cmp.mjs`（比對）、`before.json`（開工前的指紋）、`names_before.txt`（開工前的測試名單）、`gate.sh`（每張票的關卡）、`check_file.sh <檔名的一部分>`（單跑一個檔並比指紋）。兩個 `.sh` 裡的路徑寫死成當時的暫存資料夾，重開機後暫存資料夾會被清掉：把它們裡面的 `S=` 改成指到 `.claude/r1_trace` 的上一層用法即可（`$S/trace/…` → 備份資料夾裡的同名檔）。
備份也不見的話：用 `git worktree` 取出 `95f6058`（開工前）的測試，在它上面重錄 `before.json`。

**比對工具在 #6 改過一次**：`combat` 的波次設定鍵順序跟別的檔不一樣（`enemies` 排最後），所以 `trace_run.mjs` 改成每一波的鍵也排序後再比，`before.json` 用 `git worktree` 取出 `95f6058` 重錄（1093 個有世界的測試、2783 個世界，跟第一次錄的數字一樣）。備份資料夾裡的兩個檔已經換成新的。

**做到哪（2026-12-08）**：#2–#8 與整輪的程式審查都做完了（#8 與審查的結果在最後兩節）。下面是 #6、#7 當時的紀錄。#6 做出來的東西（都在 `tests/arena.mjs`）：
- `enemyArena(enemies, { laterWaves, scale, initialDelay, spawnInterval, encounterExtra, …build 的選項 })`：不暖身。`enemies` 可以是 id、`{ id, miniBoss }` 或陣列；物件原樣交出去（鍵有沒有出現會影響指紋，由各檔的包裝決定帶不帶 `miniBoss`）。`scale` 整份給（`zone_darkcave`／`zone_despair` 的波次倍率也帶 `hardBoss`／`specialSkill`）。`combat` 用到 `laterWaves`（兩波）、`spawnInterval: 0.2`、`initialDelay: null`。
- `bossArena(bossId, { scale, initialDelay, encounterExtra, … })`：`nodeType` 預設 `"boss"`，房間由呼叫者指定。
- `bossReady(world, bossId, { walk = 50, keepAlive, until, each })`：每 tick 的順序是走一步 → 補血 → 找首領 → `each` → `until`；`until` 是「取代」預設的 `ai.init`（`zone_special_light` 等 `ai.started`、`boss_heal` 等出生完成）。上限統一 600 tick。
- 各檔原本的小工具（`arena`／`ring`／`court`／`jail`／`den`／`nest`／`room`／`makeWorld`／`bossWorld`／`specRing`／`ready`）名字與參數都留著，只把內文換成呼叫共用場地，呼叫處沒動。
- 沒搬的：`zone_despair` 自己的 `bossReady(w)`（固定跑 540 tick，不是「等到準備好」，跟共用的同名但不同事；留在原處）。
#7 做出來的東西：
- 共用場地收多位英雄：每種場景都可以給 `heroSetups`（每位一份，照座位順序），不給就是一位。`coop_enemy_hits`、`miniboss_effects`、`coop_rules`、`oath_flow` 的多英雄房間都走這條。
- `enemyArena` 多一個 `waveExtra`（每一波另外帶的欄位：`spec_rooms` 的 `timeout: 99`、`miniboss_effects` 的 `miniBoss: true`）。
- 需要一局設定的（`curses`／`limbo`／`lucid_dreams`）：一局照舊在測試檔裡用 `newRun`＋`heroSetupOf` 準備，房間改用 `emptyRoom({ heroSetup, world: { lucid／limbo／mirage } })`；建好後的 `applyRunEffects` 留在各檔的小工具裡。這幾個檔沒傳深度，所以都帶 `depth: 0`。
- 「不按鍵輸入」：一模一樣的函式版（`flow`、`hunted_rooms`、`loop`、`tutorial_lessons`、`spec_rooms`）與不收參數的（`guidance_burst`、`progression`）直接 import `idle`；把它當物件用的檔（`coop_rules`、`coop_ally_effects`、`coop_enemy_hits`、`coop_run`、`multi_hero`、`miniboss_effects`、`net_snapshot`）寫 `const idle = idleKeys()`（`import { idle as idleKeys }`）；固定瞄準 (20, 10) 的（`curses`、`lucid_dreams`、`limbo`）寫 `idleKeys({ ax: 20, ay: 10 })`。
- `coop_rules` 的內容物件沿用 `multi_harness.mjs` 的那一份（跟 `multiWorld` 建的房間同一份），所以呼叫 `emptyRoom` 時明確傳 `content`。

現在 `tests/*.test.mjs` 裡還直接呼叫 `createWorld` 的只剩例外清單那三個檔（`combat`、`gem_effects`、`stars`）。

要再跑一次關卡的人：
- `.claude/r1_trace/` 的 `gate.sh`、`check_file.sh` 裡的 `S=` 還是舊的暫存資料夾，用之前先改成現在的暫存資料夾，並把 `hooks.mjs`／`register.mjs`／`trace_run.mjs`／`cmp.mjs`／`before.json` 複製到 `$S/trace/`、`names_before.txt` 複製到 `$S/`。
- `before.json` 是 #6 重錄的那一份（每一波的鍵排序後再比）；第一次錄的舊基準留在 `.claude/r1_trace/before_v1_unsorted_waves.json`，要配舊的 `trace_run.mjs`（`git` 裡沒有，只差那一行排序）才比得起來。
- 搬移前就沒用到的 import（`hunted_rooms` 的 `newRun`、`coop_rules` 的 `createContent`）沒動，不在這一輪的範圍。

## 設計上已經決定的

- interface 以「場景」為單位：空房間、技能測試場、區域敵人場、首領場。每種只收真的會變的東西。不要做成把 `createWorld` 每個參數原樣轉手的薄殼。
- 遊戲內容物件預設共用一份（`createContent()` 只跑一次）；會改內容或登錄表的測試自己另外建。目前看到會動全域表的只有 `ENEMY_AI.modInert ??=`（`coop_enemy_hits.test.mjs:16`、`miniboss_effects.test.mjs:17`）。
- 「不按任何鍵」的輸入：共用場地出一個函式版 `idle(extra)`（49 個檔的寫法）。`tests/net_harness.mjs` 已有一個物件版的 `idle`，不要動它（連線測試照舊用）。
- `tests/harness.mjs`、`tests/multi_harness.mjs`、`tests/net_harness.mjs` 的行為不改：凍結基準經過它們跑。
- `src/run/codex_preview.js` 的 `makeEnemyPreviewWorld` 跟區域敵人場長得很像（`enemy_interrupt.test.mjs` 已經在用），但它的房間種子是 5、傷害倍率 0、英雄血量一百萬，而且在遊戲程式裡。這一輪不合併、不改它。
- 測試內文裡直接改狀態的寫法（改血量、瞬移、清冷卻、凍結 AI，上千行）這一輪不動。共用場地只提供少數給新測試用的小工具（例如「推進 N 個 tick、每個 tick 給這組按鍵」）。

## 盤點（子代理走讀的結果）

90 個 `*.test.mjs`：**56 個直接呼叫 `createWorld`（80 處）**；其中 53 個包在 55 份私有小工具裡（34 份叫 `arena`、21 份別的名字），另有 25 處直接寫在測試裡；3 個檔只有直接寫的（`identity_level:18`、`run_events:90-91`、`coop_rules:168/170`）。15 個檔只走 session，3 個只用 `multiWorld`，16 個不建世界。

### 小工具的家族

| 家族 | 檔案 | 特徵 |
|---|---|---|
| **A 技能測試場** | `skills`、`buff_fx`、`cast_complete_order`、`cooldown_level`、`ultimate_charge`、`required_a`–`required_d`、`stars_aurbis`／`cethusk`／`hooks`／`lacmist`／`nacves`／`yub` | `room.grove_crossing`、種子 5、深度 1、三隻敵人一波、往前走 40 tick＋站 90 tick、敵人排在英雄前面 |
| A 的變形 | `audit_sim_fixes`（1 隻敵人、130 tick、`devGod`、`world.heroSetup`）、`stars`（沒有暖身） | 大致相同 |
| **B1 空房間（空的波次 `waves: []`）** | `charge_preview`、`dodge_direction`、`event_fx`、`uncollidable`、`stars_builtin`、`stars_generic`（另放 2 隻、5 tick）、`camera_invuln`、`one_shot_protection`、`mirage_skin`（別的房間、種子 11、`initialDelay` 99）、`combat` | |
| **B2 空房間（沒有遭遇 `kind: "none"`）** | `required_e`、`required_f`、`room_mods`、`gem_effects`、`difficulty_economy`、`spec_rooms` | |
| B3 需要一局設定 | `curses`、`limbo`、`lucid_dreams` | 用 `heroSetupOf`，建好後還要 `applyRunEffects`；特例 |
| **C1 區域敵人場** | `ink_zone`、`zone_darkcave`、`zone_sky`、`zone_snowmountain`、`zone_despair`、`zone_lavaland` | `arena(enemyId, { boss, hard, miniBoss })`，種子 7；幾乎是互相複製 |
| **C2 特殊首領場** | `zone_special`、`oath_flow`、`zone_special_polaris`／`erebos`／`light`／`maw`／`obliviax`、`pivotlight_rooms`、`boss_heal` | 種子 11，另有各自的 `ready()` |
| D 多英雄直接建 | `coop_enemy_hits`、`miniboss_effects`、`oath_flow:246` | 特例 |
| E 從一局流程導出 | `stars` 的 `worldWith`、`combat:48`、`gem_effects:137`、`stars:244` | 不屬於這個模式 |

### 會變的地方

- **房間**：`grove_crossing` 35 個檔、`riftcrown_clearing` 5、`pivot_ring` 2，其餘各 1。**種子**：5（29 個檔）、7（9）、3（6）、1（6）、11（4）、1234（3）。**深度**：1 佔絕大多數。**節點種類**：combat 58 處、boss 20、rest 3、merchant 3。
- **配裝**：42 個檔用 `newRun(content, { seed: 1, heroId }).equipment` 再直接改。槽的覆寫有兩種：有給才換（保留起始記憶，9 個檔，例 `required_b:20`）、沒給就清成空（3 個檔：`audit_sim_fixes:21`、`required_c:23`、`stars_yub:19`）。固定的物品編號：91／92（q／r）、99、精華 800+i 或 900+i。`heroSetup` 另外帶 `stars`（13 個檔）、`starState`（5）、`level`（4）、`itemState`（2）、`runFx`（5）。
- **英雄**：大多是 `hero.verdedge`；6 個檔會從要測的記憶反推角色（`ownerOf`／`heroFor`）。
- **遭遇**：波次 44 處、沒有遭遇 22、首領 18。倍率 `{ hp: 1, damage: 1 }` 33 處、`{ 20, 0 }` 9、`{ 1, 0.3 }` 7；首領另有 `hardBoss`／`specialSkill`。`initialDelay` 0.1 佔 45 處。常見的三隻：`buttonback`×2＋`slatepincer`（11 處）。
- **暖身**：40＋90（15 個檔）、130（`audit_sim_fixes:29`）、5（`stars_generic:23`）、3（`required_f:38`）、其餘沒有。首領的 `ready()`：走 40／50／60 tick，結束條件有三種——只看 `ai.init`（`zone_special:26`）、再加沒有過場（`erebos:27`）、再加不在生成中或 `cutsceneAiResume`（`polaris:25`）；7 個裡有 3 個每 tick 把英雄補滿血。
- **`idle`**：60 個檔自己定義。49 份是一模一樣的函式；6 份是物件；3 份不收參數；2 份瞄準 `ax: 20, ay: 10`（`curses:20`、`lucid_dreams:27`）。
- **小工具裡順手做的事**：把敵人排成 `(i - 1) * 1.2, -d` 並設 `spawning = false`；`eventLog = []`（39 個檔；`skills:23` 在暖身前清、`required_a:45` 在暖身後清、`cooldown_level` 從不清）；`cutsceneAiResume = Infinity`（`required_a:41`、`required_f:32`）；關掉單次致命保護（`stars_generic:24`、`uncollidable:15`）；`devGod`／`strictHero`；屬性全設 100（`required_d:33`）。
- **回傳**：約 40 份只回傳世界，約 10 份回傳物件（`{ w, h, enemies }` 之類）。

### 搬的時候會出事的地方

- **亂數狀態**：`world.rng` 會被選出生點、暴擊、敵人 AI、擊殺獎勵用掉。暖身長度、敵人數量與順序、波次時間都決定測試開始時的亂數狀態。
- **「沒有遭遇」與「空的波次」不一樣**：前者建好就 `cleared`／`exitOpen`（`world.js:89`）；後者要進場才開始、0.5 秒後才算清完（`encounter.js:76`）。`stars_lacmist:229` 沒有傳 `scale`。
- **tick 數**：測試會寫 `w.tick + N` 的冷卻；130 tick 的暖身與英雄走到的位置決定釘住敵人的位置。
- **用物品編號的斷言**：`gemState[900]`（`required_f:246-485`、`gem_effects:36`）、`itemState` 91（`stars_hooks:117`）、99（`ultimate_charge:137`）。
- **起始記憶保留或清掉**、**`stars: []` 與沒傳**不一樣。
- **事件紀錄**在哪裡清空會改變測試數到的事件數。
- **直接檢查亂數結果的測試**：`mirage_skin:89-92`、`miniboss_effects:60-64`、`multi_hero:69-70` 與 `:151`、`zone_special_obliviax:113-147`、`maw:116`、`light:232`。
- **寫死座標**的有 10 個檔（`curses`／`limbo`／`lucid` 的 30,20；`miniboss_effects` 的 23,22）。
- **會把東西掛在世界上的**：`required_b`／`required_d`、`stars_nacves`、`audit_sim_fixes`（`w.pinAt`／`w.testSetup`／`world.heroSetup`）。
- **基準**：`tests/baseline` 只有 `sp_baseline` 與 `net_snapshot` 在讀，`tests/goldens`／`cases` 只有 `replay`；它們都走 session，只要不改 `harness.mjs`／`multi_harness.mjs` 就不受影響。沒有測試檢查寫死的實體 id。

### 分批名單（對應票）

- **#2**：`event_fx`、`dodge_direction`、`charge_preview`、`uncollidable`（挑最單純的四個）。
- **#3**：`stars_builtin`、`identity_level`、`camera_invuln`、`one_shot_protection`、`stars_generic`、`required_e`、`required_f`、`room_mods`、`gem_effects`、`run_events`、`difficulty_economy`。
- **#4**：`skills`、`cooldown_level`、`cast_complete_order`、`buff_fx`、`ultimate_charge`、`audit_sim_fixes`、`required_a`–`required_d`、`stars`。
- **#5**：`stars_aurbis`、`stars_cethusk`、`stars_hooks`、`stars_lacmist`、`stars_nacves`、`stars_yub`。
- **#6**：`ink_zone`、`zone_darkcave`、`zone_sky`、`zone_snowmountain`、`zone_despair`、`zone_lavaland`、`combat`、`boss_heal`、`mirage_skin`、`zone_special`、`oath_flow`、`zone_special_polaris`／`erebos`／`light`／`maw`／`obliviax`、`pivotlight_rooms`。
- **#7**：`curses`、`limbo`、`lucid_dreams`、`spec_rooms`、`coop_enemy_hits`、`miniboss_effects`、`coop_rules`，以及只定義了 `idle`、沒建世界的檔。

單跑一個檔約 0.5–1.5 秒（`miniboss_effects` 2.8、`multi_hero` 2.3）；`npm test` 約 45 秒。

## #8 做出來的東西（2026-12-08）

- **自動檢查**：`tests/arena_guard.mjs`（規則 `arenaViolations(檔名, 原始碼, 例外清單)`＋例外清單 `ARENA_EXCEPTIONS`），掛在 `tests/arena.test.mjs` 最後兩個測試（放在這裡，測試名單只多出 `arena ›`）。掃 `tests/*.mjs` 的原始碼（不只 `*.test.mjs`，新的小工具檔也掃；`arena.mjs` 自己不掃）：
  - 規則 1：建房間那個函式的名字出現就算一次（import 與呼叫各算一次，改名 import 也抓得到）。
  - 規則 2：一行裡出現又一份「什麼都不按」就算一次——移動與瞄準四個欄位都是 0（順序、引號不管），或把 `attack`、`dodge` 都寫成 `false`（審查後加寬）。某一步自己瞄準的四欄位輸入（`ax: foe.x`）不算。
  - 例外是「檔名 → 准許次數＋原因」，次數要剛好：多了＝又自己建了一份；少了＝已經搬走，要把例外拿掉。
  - 紅燈看過兩次：純函式餵會違規的字串；暫時在 `dodge_direction.test.mjs` 加一份自己建的房間與自己的 `idle` → 檢查失敗、訊息指到 `tests/arena.mjs`（看完已還原）。
- **指南**：`docs/BATCH_GUIDE.md`「測試怎麼寫」（四種場景＋多位英雄的範例）、`docs/ZONE_PACK_GUIDE.md`「測試怎麼搭場地」（敵人場、首領場）、`docs/CONTENT_RULES.md`「新增後要做」。範例都用一次性的腳本實際跑過。首領的「準備好了」預設看 `ai.init`；裂冠不設這個旗標，要給 `until: (b) => !b.spawning`（範例有寫）。
- 整輪還剩：程式審查（`code-review`，從 `ec12fc8`），看完關規格 #1。

## 例外清單（搬不動、留在原處的）

**唯一的來源是 `tests/arena_guard.mjs` 的 `ARENA_EXCEPTIONS`**（檢查照它跑）；下面這張表是施工時的紀錄。檢查裡另外多出三項不是「搬不動」的：`multi_harness.mjs`（多英雄的整局工具）、`net_harness.mjs`（連線測試的物件版 `idle`）、`arena.test.mjs`（`idle()` 的預期值）。`assets`／`flow` 那幾步帶瞄準座標的輸入不符合規則 2，不用列例外。

| 檔案 | 留下的東西 | 原因 |
|---|---|---|
| `gem_effects.test.mjs` | `createWorld(walkTo(run, q.node))`（1 處） | 整份房間設定是從一局流程走到某個節點導出來的（真的房間、遭遇、修飾器），不是任何一種場景 |
| `stars.test.mjs` | `createWorld(enterNode(…))`（`worldWith`）、`createWorld(roomSetup(content, loaded.run))`（各 1 處） | 房間設定是一局走進地圖節點／讀檔後導出來的；測試檢查的就是「一局與房間裡的英雄一致」 |
| `combat.test.mjs` | `createWorld(setup)`（`enterNode` 導出，1 處） | 測的是「新局選的起始記憶進到房間裡」：房間設定要從一局走進節點導出來 |
| `run_save_fixes.test.mjs` | `const idle = { mx: 0, my: 0, ax: 0, ay: 0 }` | 不是一模一樣的輸入：只有四個欄位（其他鍵是「沒給」而不是 false），走 session；換成共用的會改變送進去的命令 |
| `stars_aurbis.test.mjs`（2 處 `still`）、`assets`／`flow`／`run_events` 裡寫在單一步驟上的輸入 | 各自的字面輸入 | 都是某一步專用的命令（欄位不同或帶瞄準座標），不是重複的「什麼都不按」 |

## 整輪的程式審查（2026-12-08，範圍 `ec12fc8..HEAD`）

兩個子代理分頭看（照規範、照規格）。照規格那一邊自己另外做了一套比對工具重跑：1319 個測試、2783 個世界，建好時、每一步、結束時的指紋跟開工前 0 差異；斷言行與測試名單沒變；`npm test` 1339 過。

**修掉的**
- `docs/img/moon_werewolf_2026-12-03.png` 在 `aa5b3d9` 被 commit 了（ARCH_REVIEW 寫明不能 commit）→ 從版本控制拿掉（檔案留在本機）。**它還在 `aa5b3d9` 的歷史裡**；分支還沒推送，要不要改寫歷史把它徹底拿掉由使用者決定。
- `tests/arena.mjs` 檔頭說「createWorld 只在這裡呼叫」不是事實（例外清單的檔也呼叫）→ 改寫，並補上漏列的小工具。
- 搬完後沒用到的 `const content = sharedContent()`（`audit_sim_fixes`、`required_b`）→ 刪掉。
- 自動檢查的規則 2 太窄（欄位順序一換就抓不到；`ay: 0.5` 會誤判）→ 改成看一行裡的欄位，不管順序與引號；另外抓「把 attack、dodge 都寫成 false」的寫法。`flow.test.mjs` 那一步專用的命令因此進了例外清單。
- 這份筆記裡過期的句子（「剩 #8」「檔案地圖還沒寫」）。

**看過、決定不動的（有紀錄的決定，或動了會改變世界指紋）**
- 約 44 個檔還留著自己的小工具名字（`arena`／`ready`／`pin`／`full`／`foes`…），內文是呼叫共用場地：票的做法是「名字與參數留著、呼叫處不動」，這樣斷言行才完全不用碰。六個角色星座檔的 `arena(heroId, {q,r}, stars, dist)` 與五個區域檔的 `boss ? bossArena : enemyArena` 彼此很像，之後有人要動這些檔時可以再收。
- `zone_despair` 自己的 `bossReady(w)`（固定跑 540 tick）、`zone_special_light` 的 `ready`：跟共用的不是同一件事，照舊留著；同名容易看錯，改名會動到呼叫處，這一輪不改。
- 只有一個檔在用的選項：`emptyRoom({ scale: null })`（`stars_lacmist`）、`enemyArena` 的 `laterWaves`（`combat`）。拿掉就得改那兩個檔的起始狀態，所以留著。
- `build` 的 `world`、`heroSetup`、`encounterExtra` 是原樣轉手：一局導出的設定（詛咒、清醒夢、靈薄獄、幻膚）要靠它們進房間。
- 新測試才會用的小工具（`placeEnemy`、`emptyRoom({ enemies })`、`advance` 的函式輸入）目前只有 `arena.test.mjs` 在用：設計時就決定提供，指南也有示範。
- 自動檢查擋不住存心繞過的寫法（整個模組 import、把輸入拆成好幾行、用 `makeEnemyPreviewWorld`）；註解裡提到建房間的函式名字會被算進去。
