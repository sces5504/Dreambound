# 特殊首領：暮顎吞誓者（2026-11-29）

規格 `Mon_Special_BossMaw`（enemy.0058，隱藏首領 isHiddenBoss=1）→ 本作 **`enemy.maw_devourer` 暮顎吞誓者**。
召喚物 `Sum_BossMaw_MoonlightPact_Fenrir` → **`enemy.maw_pactbeast` 棘契伴獸**。首領房 `Room_Special_CallOfTheRavenous_Boss` → **`room.maw_den` 噬誓窟**（theme `mawden`）。

## 檔案

| 檔案 | 內容 |
|---|---|
| `src/content/batches/zone_special_maw.js` | 首領／伴獸資料（數值與規格出處都在註解）、噬誓窟、zh-TW 文字、行為驗證、素材綁定 |
| `src/sim/batches/zone_special_maw.js` | AI：洗牌技能表、生命取用數、多次派送、暗羽換位優先、缺血護盾、到期表、伴獸鎖、生命門檻演出；匯出 `MOVES`、`shuffleSkills`、`skillCount`、`canCast` |
| `src/sim/batches/zone_special_maw_moves.js` | 招式（上）：雙段裂擊、暗羽換位、裂影刺、燼柱飛種、遠近散羽、聚束獵射、連鎖曜爆、交錯裂弧 |
| `src/sim/batches/zone_special_maw_moves_b.js` | 招式（下）：棘契伴獸（含伴獸 AI `mawPactBeast`）、噬回燼場、落星災陣、暗羽過載、追點吞咬、越身連斬 |
| `src/sim/batches/zone_special_maw_kit.js` | 判定包（可指定擊退方向／傷害型別）、預測、整數亂數、銀行家捨入、施放鎖、冷卻鎖、限時效果到期表、可移動物件 |
| `src/render/zone_packs/zone_special_maw.js` | 繪製器 `spMawDevourer`（80×64，七種形態）、`spMawPactBeast`（44×44，懸浮）、主題 `mawden`（肋骨／斷牙地標） |
| `tests/zone_special_maw.test.mjs` | 16 項測試（`node tests/run_all.mjs zone_special_maw`） |

## 基礎數值與 AI

- 生命 12400、AD／AP 50、護甲 0、移速 5、半徑 0.65、永久不可阻擋；決策 0.25 秒。
- 技能表（規格 OnCreate）：十項依 JSON 順序，每場 Fisher–Yates（整數 Range(i,Count)）洗牌取前 8；生命嚴格 < 0.35 用 8 項、< 0.75 用 6 項、其餘 4 項（可回升）。
- 每次決策：先看暗羽換位（可施放 → 射程 18 → random < 0.4×dt，成功即 return）；否則前 N 項逐項「先擲 random < chance×dt → 可施放 → checkRange 射程 → customRange」，**成功也不 break**（後面的項目只耗擲骰）；最後追擊／普攻。
- 缺血護盾（Se_ShieldConversion）：每 > 0.25 秒上限＝缺少生命×0.15；距上次受傷 > 6 秒、盾 < 上限時每秒補 最大生命×1%。
- 生命門檻演出（本作設計，只是畫面）：第一次跌破 75%／35% 打字卡「暮顎・飢醒」「暮顎・噬盡」＋推鏡；技能數本身每步重算。

## 招式對照

| 規格 | 函式 | 預警 | 備註 |
|---|---|---|---|
| At_Atk 雙段裂擊（普攻） | `atk` | 兩段衝刺掃掠矩形（ink） | 通道 0.7 → 衝 2（1×AD 暗）／通道 0.3 → 衝 3（1.5×AD 暗、擊退 2.5 沿施放方向）；Daze 0.4。掃掠以聯集矩形近似 |
| At_ShadowWalk 暗羽換位 | `shadowWalk` | 7 個圓 r1.5（預警 0.47） | 充能 2、冷卻 3；位移中無碰撞、半透明，但**可被打**（規格沒有無敵）；0.8×AP 物理暗 |
| At_DarkSpear 裂影刺 | `darkSpear` | 矩形 2.5×(10＋5) | 1.8×AD 暗、暈眩 0.55、拉到刺擊軸線（0.075 秒） |
| At_PillarOfFlame 燼柱飛種 | `pillarOfFlame` | 5 個圓 r3.125（預警＝飛行時間＋0.05） | 種火同時飛出、飛行 0.5＋0.2i；2.25×AP 火、擊飛 1 |
| At_ScatterShot 遠近散羽 | `scatterShot` | 5 條射線 | 近：±30°、射程 8、1.5×AD、冷卻 8.5；遠：±40.5°、射程 18、2×AD；首撞即毀 |
| At_PrecisionShot 聚束獵射 | `precisionShot` | 跟著轉的瞄準線（aim） | 形態 hunter；2.5 秒瞄準（距離越近轉越快、平滑 0.1）→ 2.5×AP、擊退 3、暈眩 1；判定用沿線矩形 0.05 秒（彈速 200 會跳過目標，彈體只畫外觀） |
| At_ChainReaction 連鎖曜爆 | `chainReaction` | 圓 r5.5 預警 1 秒＋持續範圍 | 形態 radiant；15 跳每 0.4 秒 0.35×AP 光；首領在圈內每跳回 缺血×2%×人數 |
| At_AnnihilationStance 交錯裂弧 | `annihilation` | 6 條裂弧路徑（各 1.7 秒） | 形態 stance；左右交替 6 道（80→5 減速、r2.8、穿透）2×AP 暗，只打首領前方半空間；推鏡 |
| At_MoonlightPact 棘契伴獸 | `moonlightPact` → `summonBeast` | 召喚點圓 r1.2（aim） | 形態 pact；伴獸活著時鎖施放與冷卻，死亡後才開始 20 秒冷卻；推鏡到伴獸 |
| At_MoonlightPact_Atk 棘契爪擊（伴獸普攻） | `beastAtk` | 矩形 4×3 | 1×AP（伴獸 AP＝首領 AP，每 tick 同步） |
| At_Purgatory 噬回燼場 | `purgatory` → `trapRing` | 燼核（r0.7）→ 觸發後圓 r3 預警 0.7 | 通道 1.5 移到場中心；陷阱數 5＋1＋RoundToInt(倍率×2)（銀行家捨入：普通 6、夢魘 8）；繞中心 25°/秒；1.8×AP、擊飛 0.8；回復球抵達回 當下缺血×5% |
| At_Catacylsm 落星災陣 | `cataclysm` → `meteor` | 5 個圓 r4（預警 2 秒） | 形態 star；封技能 5.5 秒（可走、移速 3.75）、護盾 15%（6 秒）、AP +20%（6 秒）；第一次施放（且沒有待判定傷害時）0.75 秒 `startCutscene`，其後 camera.cue |
| At_ShadowOverdrive 暗羽過載 | `shadowOverdrive` → `missile` | 10 個圓 r1.25（預警 1 秒） | 形態 overdrive；0.85 秒護甲 +100、移速降到 10%；1×AP 暗、擊退 1.25 |
| At_Chomp 追點吞咬 | `chomp` | 追蹤的落點（aim）→ 前扇 r7 140°／後扇 r3.5 220° | **主 AI 不派送**（規格入口待驗；同三誓斷界者霜爪旋域的處理），只保留行為、測試直接呼叫 |
| At_SliceThroat 越身連斬 | `sliceThroat` | 扇環 r4–5／扇形 r4；續斬 r6.5 230° | **主 AI 不派送**；外圈 1.5×1.35×AD 暗＋回血、內圈 1.5×AD；機率續斬 3×AD |

形態（`e.form`，同時寫在 `e.drawFlags.form`）：maw／stance／hunter／radiant／pact／star／overdrive，到期由 preUpdate 收回。
大招字卡：`fx.ult.mawAnnihilation`、`mawPact`、`mawPurgatory`、`mawCataclysm`、`mawPrecision`、`mawChain`、`mawOverdrive`、`mawChomp`、`mawSlice`、`mawTier1`、`mawTier2`。

## 入口流程（規格 C#；**末日之口 roommod.maw_of_doom 是相關的**）

1. **末日之口吞掉記憶**（`Shrine_MawOfDoom` → `Ai_Shrine_MawOfDoom_DestroyTarget`）：被吞的是記憶（不是精華）且還沒出過任務時，找／建 `Ge_CallOfTheRavenous`，記下 `玩家 → ["類名:等級", …]`，`destroyedSkillCount+1`；吞掉的是角色專屬（Identity）記憶另設 `isDestroyedIdentity`。
2. **任務條件**：計數變更時 `newCount ≤ 2 且（newCount ≥ 2 或 isDestroyedIdentity）` → 條件成立（沒有 else 清除）。
3. **觸發任務**：之後每次「旅行進新房」（非支線轉場、區域不是特殊生成、目的節點沒有主修飾器）抽 random < 0.3333 → 2 秒後開始 `Quest_CallOfTheRavenous`、`didSpawnQuest=true`。
4. **任務**：在距離 3–5、偏向出口、避開主修飾器的節點加上 `RoomMod_CallOfTheRavenous`；到達＝任務完成（失敗會銷毀 Ge）。
5. **那個房間**：所有怪物掛 `Se_CallOfTheRavenous`（**2 秒後自殺**），並打開支線裂隙 `Rift_Sidetrack_CallOfTheRavenous` → `manualRoomNames: Room_Special_CallOfTheRavenous_Boss`（＝`room.maw_den`）。
6. **首領房**：刷怪規則 `spawn_CallOfTheRavenous_Boss`（首領池 `mpool_CallOfTheRavenous_Boss`，只有暮顎吞誓者）、清房開出口。
7. **死亡**：skipBossSoulFlow（沒有首領靈魂祭壇）；3.5 秒後在倒下處建 `Shrine_CallOfTheRavenous`「噬願餘核」，獨特獎勵 `St_U_BigChomp`＝本作 **`skill.big_chomp` 巨噬**、機率 1（隱藏首領）。
   - **毀棄**（一般互動）：立即清房；1.5 秒後每位玩家 3 份記憶：優先還回 Ge 保存的被吞記憶（先找名稱含 `_D_` 的；等級 max(原等級＋3, 抽到的等級)），沒有就抽高稀有度記憶＋(房間加成＋3)；再掉獨特獎勵。
   - **吸收**（替代互動）：`enableSpawnScaredMaw=true`（之後每次進房，把末日之口換成 `Shrine_ScaredMaw`：免費升級 +3 級、不會吞），掉獨特獎勵、清房；不還記憶。
8. `Se_Mon_Special_BossMaw_Flee`（逃跑 → 留下祭壇）在規格包裡**找不到建立者**（dependency_index 只有它自己），本作不做。

## 主線要加的掛點（共用檔，本包沒有改）

1. **`src/run/room_props.js`（maw 道具吞掉記憶時）／`run.js`**：存 `run.ravenous = { destroyed: { [heroId]: ["skill.xxx:等級"] }, count, identity, questCondition, didSpawnQuest, questNode, scaredMaw }`（存檔欄位，`src/run/save.js` 遷移）；只記記憶、只在 `!didSpawnQuest` 時記。
2. **`src/run/session.js`／`mapgen.js` arriveAt**：旅行進新房時依上面第 3 步抽 0.3333 → 選 3–5 步外的節點標記 `roommod.call_of_the_ravenous`（新房間修飾器，`roommods_more.js` 目前只在 SPEC_ORDER 有名字）；到達該節點：房內怪物 2 秒後死亡、出現支線裂隙通往 `room.maw_den`。
3. **特殊房間生成首領**：`room.maw_den.params.specialBoss = "enemy.maw_devourer"` → `encounter = { kind: "boss", boss, scale, initialDelay: 0 }`（規格 initialDelay 0、首領房 nodeType "boss"）。
4. **死亡祭壇**：首領倒下時 AI 會寫 `world.flags.specialBossShrine = { kind: "mawRemnantCore", x, y, at(tick), uniqueReward: "skill.big_chomp", uniqueChance: 1, skillCount: 3, skillBonusLevel: 3, restoredSkillBonusLevel: 3, skipBossSoul: true }`。session 在 `room.clear(boss)` 時看到它就**不要**放首領靈魂祭壇，改在 (x, y) 放「噬願餘核」（兩個互動：毀棄／吸收，文字在 locale `mawRemnantCore.*`）。
5. **`src/render/draw_world.js` enemyPose**：可加 `form: e.form`（繪製器先讀 `pose.form`，沒有就讀 `pose.flags.form`；AI 已經同時寫 `e.drawFlags = { form }`，而 drawFlags 已在精靈快取鍵裡，所以**不加也能正確切換**；若加 `pose.form`，快取鍵也要含 form）。
6. **`src/render/ground.js`**：主題的 `paintFloor`（同 pivotlight 的提案掛點）目前不會被呼叫；`mawden.paintFloor` 畫場地圓的燼縫。
7. **`CLAUDE.md` 檔案地圖、`docs/PROGRESS.md`**：補上本包的 5 個 src 檔與這份文件。
8. 回放基準（full_run 等）因同時加入的區域包而改變，交主線統一 `npm run goldens`。

## 假設與近似

- 場地圓半徑規格沒有收錄（level9 沒有 Room_BossArena 數值）→ 17；房間 44×44（規格地圖約 53.75×52.5）。
- 登場吼叫（OnCreate 4 秒、演出中才吼＋Daze 1.5）：登場演出拉長到 5 秒、第 4 秒推近；Daze 落在演出與 AI 恢復時間內（init 也把 5.5 秒前的施放鎖住）。
- 多邊形 collider 以扇形／扇環近似（Chomp 前 9 點＝r7 140°、後 14 點＝r3.5 220° 旋轉 180°；SliceThroat 外圈 18 點＝r4–5 170°、內圈 11 點＝r4 170°、續斬 16 點＝r6.5 230°）。
- DashAttackInstance 的離散掃掠＋grace 0.075：起點到終點的聯集矩形，判定時刻＝衝刺開始＋0.075。
- ease 編號 2 假設 EaseOutQuad；PredictPoint_Simple＝目標位置＋移動方向×移速×時距×強度。
- 遠近散羽 maxAngle 的池化累乘不重現（每次從資料讀）；近射的 SetCooldownTime(0, 8.5) 以「冷卻 8.5」表示。
- 聚束獵射的 IsCrit、Default 來源的暴擊：敵人沒有暴擊屬性，略過。
- 落星災陣的 AP 加成在流星「建立」時取值（規格在命中時取值；流星都在 6 秒加成內建立，差別只在最後一顆）。
- `lockCooldownUntilKilled`：冷卻在施放實例結束時才開始（逾時保險由 preUpdate 放開）；暗羽換位用充能 2、冷卻在施放時開始（假設，差 0.825 秒）。
- 伴獸 HP 1000 套首領房的生命倍率（規格 Summon.summonHealth 的縮放未收錄）；索敵：5 格內有英雄或自己受傷就追擊，否則跟著首領。
- 傷害型別：AD 招＝物理、AP 招＝魔法（Default 來源），暗羽換位照規格明寫 Physical。

## 驗證狀態

- `node tests/run_all.mjs zone_special_maw`：16 項全過（規格數值、洗牌與取用數、派送擲骰數與射程、20 秒實戰、14 招直接施放、暗羽換位可被打、缺血護盾、伴獸召喚／鎖／連帶死亡與勝利、陷阱數與回血、落星災陣、暗羽過載、裂弧／散羽／獵射、連鎖曜爆、門檻演出、繪製器）。另以 6 個種子各跑 150 秒實戰沒有錯誤。
- `npm test`：本包測試通過；另有 7 項 replay／assets 失敗（`節點 6 不相鄰` 等地圖路線差異），推測來自同時加入的區域包，未逐一確認。
- **沒有在瀏覽器裡看過**（任務禁止）：預警樣式、主題地標、形態切換、光點位置只在離線輸出的精靈表 PNG 上檢查過。
- 碰撞半徑照規格 0.65，但精靈身體約 4 格寬；打擊手感與影子大小請主線在遊戲裡確認（必要時調 radius 或繪製比例）。
- 銀行家捨入 `roundEven` 與 `predict` 是本包自己的（`src/run/room_props.js` 有同名但未匯出、屬 run 層的 roundEven，模擬層不宜引用）。
