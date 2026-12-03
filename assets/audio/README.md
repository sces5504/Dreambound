# 音效與音樂資源（可替換）

音檔由 ElevenLabs 生成（tools/audio/，試聽頁 demos/audio_preview/）；沒有音檔的鍵或音樂槽是安靜的（不再用合成音效）。
.ogg（Opus）＋同名 .m4a（AAC，舊版 Safari 用，src/audio/format.js 自動選）。
這個資料夾有兩份清單，填上檔名就會換成你的音檔：

| 清單 | 放檔案的地方 | 沒填時 | 程式 |
|---|---|---|---|
| `sounds.json`（音效） | `assets/audio/sfx/` | 安靜 | `src/audio/sfx.js` |
| `music.json`（背景音樂） | `assets/audio/music/` | 安靜（不發請求、不報錯） | `src/audio/music.js` |

每個檔案要有 `.ogg`（Opus）和同名 `.m4a`（AAC，舊版 Safari 用）。改完重新整理遊戲即可。
音量：Esc → 設定 → 「音效音量」管音效，「音樂音量」管背景音樂（兩個分開，存在瀏覽器裡）。

---

## 背景音樂（music.json）

1. 把音檔放進 `assets/audio/music/`（`.ogg`＋同名 `.m4a`）。
2. 在 `music.json` 的槽位填檔名，例如 `"title": "title_1.ogg"`。讀取畫面只先下載 `title`、`lobby`，其他曲子之後在背景下載。
3. 進階寫法：`"boss": { "file": "boss.ogg", "volume": 0.8, "loopStart": 12.5, "loopEnd": 96 }`
   - `volume`：這首的音量（0–1，預設 1，再乘上設定的音樂音量）。
   - `loopStart`／`loopEnd`：秒數。有前奏的曲子設 `loopStart`，播完一次後從那裡開始循環；沒設就整首循環。
4. `_crossfadeSeconds`：換曲時舊曲淡出、新曲淡入的秒數（預設 1.5）。

規則：
- 全部循環播放；換畫面時淡入淡出。前後兩個槽是同一個檔案時（例如地圖 → 同區的房間）不會重頭放。
- 槽沒填時會「退回」：`zone_<區域>` → `zone_default`；`boss_<區域>`、`boss_final` → `boss`。所以最少只要填 `zone_default` 和 `boss` 就有基本配樂。
- 填了但檔案不存在或壞掉：瀏覽器主控台警告一次，那一首改成安靜，其他照常。
- 網址加 `?mute=1` 時音效和音樂都靜音。

| 槽位 | 何時播放 | 建議檔名 |
|---|---|---|
| `title` | 標題畫面 | `music/title.ogg` |
| `lobby` | 大廳（選角、既視感、星座）與圖鑑 | `music/lobby.ogg` |
| `zone_default` | 任何區域沒有自己的曲子時 | `music/zone_default.ogg` |
| `zone_duskhusk` | 暮穗林：地圖與一般房間 | `music/zone_duskhusk.ogg` |
| `zone_inkcourt` | 靛痕庭 | `music/zone_inkcourt.ogg` |
| `zone_darkcave` | 礦潮穴 | `music/zone_darkcave.ogg` |
| `zone_kilnridge` | 熔脊 | `music/zone_kilnridge.ogg` |
| `zone_frostflint` | 霜燧峰 | `music/zone_frostflint.ogg` |
| `zone_windmast` | 風桅群島 | `music/zone_windmast.ogg` |
| `zone_hushbell` | 寂鐘原 | `music/zone_hushbell.ogg` |
| `zone_pivotlight` | 樞光庭（最終區） | `music/zone_pivotlight.ogg` |
| `boss` | 首領戰（任何區域沒有自己的首領曲時；也包含特殊／隱藏首領） | `music/boss.ogg` |
| `boss_duskhusk` | 暮穗林首領戰（裂冠） | `music/boss_duskhusk.ogg` |
| `boss_inkcourt` | 靛痕庭首領戰 | `music/boss_inkcourt.ogg` |
| `boss_darkcave` | 礦潮穴首領戰 | `music/boss_darkcave.ogg` |
| `boss_kilnridge` | 熔脊首領戰 | `music/boss_kilnridge.ogg` |
| `boss_frostflint` | 霜燧峰首領戰 | `music/boss_frostflint.ogg` |
| `boss_windmast` | 風桅群島首領戰 | `music/boss_windmast.ogg` |
| `boss_hushbell` | 寂鐘原首領戰 | `music/boss_hushbell.ogg` |
| `boss_final` | 最終首領（樞光庭：三誓斷界者） | `music/boss_final.ogg` |
| `victory` | 結算：勝利 | `music/victory.ogg` |
| `defeat` | 結算：失敗 | `music/defeat.ogg` |

「首領戰」＝在首領房裡、房間還沒清完，或房裡有活著的首領。首領倒下、房間清完後回到該區的曲子。
建議檔名只是建議；`music.json` 裡填什麼檔名就讀什麼（路徑相對於 `assets/audio/music/`）。
新增區域時要在 `music.json` 補 `zone_<區域>`、`boss_<區域>` 兩格（`npm test` 的 audio_slots 測試會提醒）。

---

## 音效（sounds.json）

格式：`{ "音效鍵": "sfx/檔名.ogg" | ["sfx/a.ogg", "sfx/b.ogg"] | { "file": "sfx/x.ogg", "loopStart": 1, "loopEnd": 21 } }`；以 `_` 開頭的鍵是說明，不會被讀。
- 陣列＝戰鬥聲的隨機變化（每次挑一個，音高微調 ±3.5%）；介面、獎勵、提示固定一個檔案、不變音高（使用者 2026-12-03）。
- 物件＝循環音（環境音、按住分解），`loopStart`／`loopEnd` 是秒數（tools/audio/process.mjs 算好的無縫接點）。
- 沒填或讀不到＝那個聲音安靜（主控台警告），不影響遊戲。
- **哪個事件播哪個鍵、在哪個檔案哪一行發出**：`docs/AUDIO.md`（自動產生）與 `src/audio/event_sounds.js`（對照表本體）。敵人的肉質（受擊／死亡聲）：`src/audio/materials.js`。

下表由 `node tools/audio/promote.mjs` 依 `tools/audio/prompts.mjs` 自動更新：

<!-- sounds:start -->
| 鍵 | 何時播放 | 檔案數 |
|---|---|---|
| `swing` | 女武神的劍：普攻揮擊 | 4 |
| `swing_rivet` | 鉚影的機械細劍：普攻揮擊 | 3 |
| `swing_claw` | 伊芮的翼爪：普攻揮擊 | 3 |
| `swing_heavy` | 赤鐵的錘：普攻揮擊 | 3 |
| `shot_rifle` | 硝徑的長槍：普攻射擊 | 3 |
| `shot_ice` | 寒鑄的法杖冰彈：普攻射擊 | 3 |
| `shot_page` | 綴頁的書頁石彈：普攻射擊 | 3 |
| `shot_moss` | 輕語的木杖苔光：普攻射擊 | 3 |
| `shot_star` | 星屑的星晶彈：普攻射擊 | 3 |
| `thrust` | 突刺類招式（弓步刺、疾刺） | 3 |
| `hit_flesh` | 打中肉質敵人（野獸、狼、蝙蝠、人形） | 4 |
| `hit_wood` | 打中木質敵人（棘足、榆槌、藤縛雲軀） | 4 |
| `hit_shell` | 打中甲殼敵人（甲蟲、蜘蛛、鉗蟹、裂冠） | 4 |
| `hit_stone` | 打中岩石敵人（熔岩元素、立柱、泰坦） | 4 |
| `hit_crystal` | 打中晶體敵人（幽晶、冰棱、晶簇） | 4 |
| `hit_spirit` | 打中靈體敵人（墨影兵、幻軀、浮標） | 4 |
| `hit_metal` | 打中穿甲敵人（北境鐵誓、雙首領、三誓） | 4 |
| `hit_slime` | 打中軟囊敵人（苔囊、孵化器） | 4 |
| `crit_accent` | 暴擊：疊在材質受擊上的一層重音（不另播一般命中） | 3 |
| `death_flesh` | 肉質敵人死亡 | 3 |
| `death_wood` | 木質敵人死亡 | 3 |
| `death_shell` | 甲殼敵人死亡 | 3 |
| `death_stone` | 岩石敵人死亡 | 3 |
| `death_crystal` | 晶體敵人死亡 | 3 |
| `death_spirit` | 靈體敵人死亡 | 3 |
| `death_metal` | 穿甲敵人死亡 | 3 |
| `death_slime` | 軟囊敵人死亡 | 3 |
| `enemy_warn` | 一般敵人出招前的預警（很輕） | 1 |
| `enemy_spit` | 敵人吐彈（苔囊、囊砲） | 3 |
| `enemy_bolt` | 敵人放魔法彈 | 3 |
| `enemy_arrow` | 敵人射箭（墨簷哨） | 3 |
| `enemy_dash` | 敵人衝撞／突進 | 3 |
| `enemy_jump` | 敵人跳起 | 3 |
| `enemy_land` | 一般敵人落地 | 3 |
| `enemy_blink` | 敵人瞬移 | 3 |
| `enemy_summon` | 敵人出現／召喚（一群只播一次） | 1 |
| `boss_intro` | 首領登場 | 1 |
| `boss_phase` | 首領轉階段／狂暴 | 1 |
| `boss_warn` | 首領大招／重大攻擊的預警 | 1 |
| `boss_charge` | 首領／敵人蓄力 | 1 |
| `boss_mark` | 點名（被首領鎖定） | 1 |
| `boss_land` | 首領跳起落地的重撞擊 | 3 |
| `boss_death` | 首領倒下 | 1 |
| `boss_tell_melee` | 首領近戰招式起手（舉起武器／爪子往後拉） | 3 |
| `boss_tell_slam` | 首領重擊／踐踏起手（蓄力要砸地） | 3 |
| `boss_beam_charge` | 首領光束／雷射蓄力 | 1 |
| `boss_summon` | 首領召喚小怪／種下東西 | 1 |
| `boss_blink` | 首領瞬移／影行 | 3 |
| `boss_roar` | 首領咆哮（野獸型） | 1 |
| `boss_void` | 首領黑洞／吸引／反重力 | 1 |
| `boss_grab` | 首領抓取／捕捉／牽引 | 1 |
| `boss_guard` | 首領架起護壁／反擊架式 | 1 |
| `boss_cast_holy` | 首領施法起手：聖光（北極星、曙光守望者、三誓） | 3 |
| `boss_cast_ice` | 首領施法起手：冰（霜王） | 3 |
| `boss_cast_fire` | 首領施法起手：火（赤燼泰坦） | 3 |
| `boss_cast_star` | 首領施法起手：星（暮星織者、厄瑞玻斯） | 3 |
| `boss_cast_dark` | 首領施法起手：暗（燈司祭、噬界者、湮滅獵手、墨首領） | 3 |
| `boss_cast_earth` | 首領施法起手：大地（裂冠、地龍） | 3 |
| `boss_swing` | 首領近戰出手（大揮擊） | 4 |
| `boss_dash` | 首領衝撞／突進出手 | 3 |
| `boss_beam_fire` | 首領光束發射 | 1 |
| `boss_volley` | 首領齊射／彈幕放出 | 3 |
| `boss_slash_impact` | 首領斬擊落地（大刀砍進地面） | 4 |
| `boss_quake` | 首領大範圍重擊（大範圍砸地） | 3 |
| `boss_impact_holy` | 首領聖光範圍命中 | 4 |
| `boss_impact_ice` | 首領冰系範圍命中 | 4 |
| `boss_impact_fire` | 首領火系範圍命中 | 4 |
| `boss_impact_star` | 首領星系範圍命中 | 4 |
| `boss_impact_dark` | 首領暗系範圍命中 | 4 |
| `boss_impact_earth` | 首領大地範圍命中 | 4 |
| `boss_ult_holy` | 首領大招：聖光 | 1 |
| `boss_ult_ice` | 首領大招：冰 | 1 |
| `boss_ult_fire` | 首領大招：火 | 1 |
| `boss_ult_star` | 首領大招：星 | 1 |
| `boss_ult_dark` | 首領大招：暗 | 1 |
| `boss_ult_earth` | 首領大招：大地 | 1 |
| `boss_intro_holy` | 首領登場（holy） | 1 |
| `boss_phase_holy` | 首領轉階段（holy） | 1 |
| `boss_death_holy` | 首領倒下（holy） | 1 |
| `boss_intro_ice` | 首領登場（ice） | 1 |
| `boss_phase_ice` | 首領轉階段（ice） | 1 |
| `boss_death_ice` | 首領倒下（ice） | 1 |
| `boss_intro_fire` | 首領登場（fire） | 1 |
| `boss_phase_fire` | 首領轉階段（fire） | 1 |
| `boss_death_fire` | 首領倒下（fire） | 1 |
| `boss_intro_star` | 首領登場（star） | 1 |
| `boss_phase_star` | 首領轉階段（star） | 1 |
| `boss_death_star` | 首領倒下（star） | 1 |
| `boss_intro_dark` | 首領登場（dark） | 1 |
| `boss_phase_dark` | 首領轉階段（dark） | 1 |
| `boss_death_dark` | 首領倒下（dark） | 1 |
| `boss_intro_earth` | 首領登場（earth） | 1 |
| `boss_phase_earth` | 首領轉階段（earth） | 1 |
| `boss_death_earth` | 首領倒下（earth） | 1 |
| `status_stun` | 敵人被暈眩 | 3 |
| `status_root` | 敵人被定身 | 3 |
| `skill_blade` | 斬擊類記憶命中（劍波、爪擊、旋斬） | 4 |
| `skill_slam` | 砸地類記憶命中（重落地、震地、地刺） | 4 |
| `skill_blunt` | 打擊類記憶命中（重拳、上勾、彈射） | 4 |
| `skill_implosion` | 內爆／黑洞類記憶命中 | 3 |
| `skill_lightning` | 雷電類記憶命中 | 4 |
| `skill_arcane` | 奧術類記憶命中（魔力爆、符文） | 4 |
| `skill_nature` | 自然類記憶命中（藤蔓、花、毒） | 4 |
| `skill_water` | 水系記憶命中（漣漪、水花、漩渦） | 4 |
| `skill_beam` | 光束類記憶（能量光束、雷射） | 3 |
| `lightning_cast` | 雷電類記憶施放 | 3 |
| `nature_cast` | 自然類記憶施放 | 3 |
| `water_cast` | 水系記憶施放 | 3 |
| `proc_fire` | 精華觸發：火 | 3 |
| `proc_ice` | 精華觸發：冰 | 3 |
| `proc_holy` | 精華觸發：聖光／治療 | 3 |
| `proc_impact` | 精華觸發：打擊／爆炸 | 3 |
| `proc_arcane` | 精華觸發：奧術／其他 | 3 |
| `proc_lightning` | 精華觸發：雷電 | 3 |
| `proc_shadow` | 精華觸發：暗 | 3 |
| `proc_nature` | 精華觸發：自然／水 | 3 |
| `hit_hero` | 自己的英雄受傷（隊友受傷不播這個） | 3 |
| `dodge` | 閃避翻滾／衝刺 | 3 |
| `blink` | 英雄瞬移類位移 | 3 |
| `parry` | 格擋反擊成功 | 1 |
| `block` | 擋下攻擊（架式／護盾擋住） | 3 |
| `shield_up` | 得到護盾 | 1 |
| `shield_break` | 護盾破碎 | 1 |
| `stagger` | 打斷／暈眩／失衡 | 1 |
| `hero_down` | 自己的英雄倒地 | 1 |
| `hero_revive` | 被救起／復活 | 1 |
| `heal` | 治療（連續小治療會合併） | 1 |
| `pay_life` | 用生命支付（不是受傷） | 1 |
| `levelup` | 英雄升級 | 1 |
| `ice_cast` | 冰系技能施放 | 3 |
| `ice_hit` | 冰系技能命中／爆開 | 3 |
| `fire_cast` | 火系技能施放 | 3 |
| `fire_hit` | 火系技能命中 | 3 |
| `light_cast` | 光／雷系技能施放 | 3 |
| `light_hit` | 光／雷系技能命中 | 3 |
| `dark_cast` | 暗系技能施放 | 3 |
| `dark_hit` | 暗系技能命中 | 3 |
| `magic_cast` | 一般技能施放（沒有元素的） | 3 |
| `magic_hit` | 一般技能範圍命中 | 3 |
| `explosion` | 爆炸（炸彈、隕石） | 3 |
| `chain` | 連鎖閃電 | 3 |
| `spin` | 旋轉斬（每圈一聲，限頻） | 3 |
| `buff` | 增益／架式啟動 | 1 |
| `proc` | 精華被動觸發（很輕、限頻） | 1 |
| `summon` | 英雄召喚（葉犬、狼人、幼龍） | 1 |
| `door_seal` | 封門（進入戰鬥） | 1 |
| `exit_open` | 出口打開 | 1 |
| `warp` | 傳送／過房 | 1 |
| `room_clear` | 清房 | 1 |
| `prop_break` | 打碎礦石／道具 | 3 |
| `campfire` | 營火休息 | 1 |
| `shrine_appear` | 祭壇／獎勵出現 | 1 |
| `shrine_use` | 啟動祭壇 | 1 |
| `item_drop` | 物品掉到地上 | 1 |
| `pickup` | 撿起記憶／精華 | 1 |
| `dismantle_hold` | 按住 G 分解（循環，放開就停）（循環） | 1 |
| `dismantle_break` | 分解成功 | 1 |
| `sell` | 賣出物品 | 1 |
| `shop_refresh` | 刷新商店 | 1 |
| `gold` | 撿到金幣（短時間內合併） | 3 |
| `dust` | 撿到夢塵（短時間內合併） | 3 |
| `orb` | 撿到回復球 | 3 |
| `soul` | 靈魂／魂燈出現或使用 | 1 |
| `ui_hover` | 滑鼠移到按鈕上（很輕） | 1 |
| `ui_click` | 按鈕點擊 | 1 |
| `ui_open` | 打開面板／視窗 | 1 |
| `ui_close` | 關閉面板／視窗 | 1 |
| `ui_equip` | 裝上記憶／精華、換配裝 | 1 |
| `ui_deny` | 不能這樣做 | 1 |
| `ui_start` | 開始一局 | 1 |
| `ui_claim` | 領取獎勵 | 1 |
| `party_notice` | 多人：隊友加入／離開／回來 | 1 |
| `party_propose` | 多人：有人提議過房 | 1 |
| `party_cancel` | 多人：過房取消 | 1 |
| `tutorial_done` | 教學：完成一個目標 | 1 |
| `amb_duskhusk` | 暮穗林的環境底聲（循環） | 1 |
| `amb_inkcourt` | 靛痕庭的環境底聲（循環） | 1 |
| `amb_darkcave` | 礦潮穴的環境底聲（循環） | 1 |
| `amb_kilnridge` | 熔脊的環境底聲（循環） | 1 |
| `amb_frostflint` | 霜燧峰的環境底聲（循環） | 1 |
| `amb_windmast` | 風桅群島的環境底聲（循環） | 1 |
| `amb_hushbell` | 寂鐘原的環境底聲（循環） | 1 |
| `amb_pivotlight` | 樞光庭的環境底聲（循環） | 1 |
<!-- sounds:end -->

## 製作與更換（ElevenLabs）

1. 提示詞：`tools/audio/prompts.mjs`（音效 `SOUNDS`、音樂 `MUSIC`）。金鑰在 `~/.config/elevenlabs/api_key`（不要放進專案）。
2. 生成候選：`node tools/audio/generate.mjs --only <id> --takes 4`（`--dry` 只算點數）。原始檔在 `assets/audio/_raw/`（不進 git）。
3. 處理：`node tools/audio/process.mjs --only <id> --force`（裁靜音、響度、循環接點、轉 .ogg＋.m4a）→ `assets/audio/takes/`（不進 git）。
4. 試聽與挑選：`npm start` → `/demos/audio_preview/`，每個候選標 ✓／✗，按「複製我的選擇」存成檔案。
5. 放進遊戲：`node tools/audio/promote.mjs --marks 我的選擇.json`（寫 sounds.json／music.json、複製到 sfx/ 與 music/）。
6. 新增事件或改對照表後：`node tools/audio/event_sites.mjs`（更新 docs/AUDIO.md），再 `npm test`。

## 來源與授權

所有音效與音樂都是本專案用 ElevenLabs（Sound Effects v2、Music）依 `tools/audio/prompts.mjs` 的原創提示詞生成（2026-12，Starter 方案）。沒有使用任何第三方音檔或取樣。
**發行前請確認 ElevenLabs 當時的使用條款**（音效與音樂的條款分開；這裡沒有替你確認商用授權）。
