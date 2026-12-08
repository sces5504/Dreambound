# 音效與音樂：每個聲音在哪裡觸發（自動產生，不要手改）
  
  產生：`node tools/audio/event_sites.mjs`。對照表本體：`src/audio/event_sounds.js`；肉質：`src/audio/materials.js`；引擎：`src/audio/sfx.js`（混音 `mixer.js`）。
  試聽：`npm start` → `/demos/audio_preview/`（「事件對照」分頁同這張表，可直接播）。音檔製作：`tools/audio/`（ElevenLabs；提示詞 `prompts.mjs`）。
  
  ## 聲音怎麼進遊戲（全部唯讀，不影響玩法）
  
  | 掛點 | 誰呼叫 | 做什麼 |
  |---|---|---|
  | `audio.handleEvents(events, world)` | `src/main.js`（每個 tick 的模擬事件；多人客端用 asLocal 讓 world.hero＝本機玩家） | 查下表播聲音；節流、同時發聲上限 24、依距離左右 |
  | `audio.ui(kind)` | `src/ui/*`（見最後一節） | 介面音，固定一個檔案、不變音高 |
  | `audio.update({ view, session, paused })` | `src/main.js` 每幀 | 區域環境音：只在遊戲房間、沒暫停時；標題／大廳／地圖安靜 |
  | `audio.dismantleHold(p)` | `src/main.js` 每幀 | 按住 G 分解的循環聲，放開就停 |
  | `audio.playMusic(slot)` | `src/main.js` 每幀（`pickMusicSlot`） | 背景音樂（`assets/audio/music.json`），同一首不重頭、換曲淡入淡出 |
  | `audio.prepare()`／`unlock()` | 讀取畫面結束／第一次點擊或按鍵 | 瀏覽器規定點過才能發聲：讀取畫面停在「點一下或按任意鍵進入」 |
  
  ## 模擬事件 → 聲音（212 個事件）
  
  | 事件 | 播什麼（sounds.json 的鍵） | 條件／節流 | 發出位置 |
  |---|---|---|---|
  | `swing` | `swing` `swing_rivet` `swing_claw` `swing_heavy` | 近戰普攻揮出（揮空也響）；依角色換武器聲；同一位 40ms 一次 | src/sim/batches/heroes_more_b_extra.js:282<br>src/sim/batches/heroes_more_b_vesper.js:38<br>src/sim/skills/melee_basic.js:56 |
| `swing.resolve` | （刻意安靜） | 揮擊判定：命中由 hit 事件發聲 | src/sim/batches/heroes_more_b_vesper.js:75<br>src/sim/skills/melee_basic.js:88 |
| `shot` | `shot_rifle` `shot_ice` `shot_page` `shot_moss` `shot_star` | 遠程普攻射出；依角色換武器聲；同一位 35ms 一次 | src/sim/batches/heroes_more_bismuth.js:82<br>src/sim/skills/ranged_basic.js:76 |
| `dodge` | `dodge` | 迴避開始（不代表躲掉傷害） | src/sim/batches/heroes_more_b_extra.js:68<br>src/sim/batches/heroes_more_b_util.js:166<br>src/sim/skills/dodge_dash.js:43 |
| `thrust` | `thrust` | 突刺出手 | src/sim/skills/common_skills.js:344<br>src/sim/skills/fleche.js:100<br>src/sim/skills/lunge.js:88 |
| `cast` | `thrust` `ice_cast` `dark_cast` `dodge` `buff` `magic_cast` | 技能起手（和 skill.fx 的 cast 共用節流，不會一招響兩次） | src/sim/batches/memories_common_rare_a_common.js:32<br>src/sim/batches/memories_common_rare_a_common.js:82<br>src/sim/batches/memories_common_rare_a_common.js:132<br>src/sim/batches/memories_common_rare_a_common.js:303<br>src/sim/batches/memories_common_rare_a_common.js:335<br>src/sim/batches/memories_common_rare_a_rare.js:99<br>…共 43 處 |
| `skill.fx` | `fire_cast` `ice_cast` `lightning_cast` `light_cast` `dark_cast` `nature_cast` `water_cast` `magic_cast` `skill_blade` `skill_slam` `skill_blunt` `explosion` `skill_implosion` `fire_hit` `ice_hit` `skill_lightning` `light_hit` `dark_hit` `skill_arcane` `skill_nature` `skill_water` `skill_beam` `proc_fire` `proc_impact` `proc_ice` `proc_holy` `proc_lightning` `proc_shadow` `proc_arcane` `proc_nature` `proc` `magic_hit` `buff` `blink` `dodge` | 所有技能的統一事件；聲音照技能的特效配方挑（src/audio/fx_sounds.js：斬波＝斬擊、砸地＝重擊、雷＝雷…，認不出來才看元素）。cast／release＝施放聲；strike／hit＝命中聲（quiet 不響，同技能 60ms 一次，大範圍大聲一點）；buff＝增益；blink＝瞬移；dash＝衝刺；charge＝低量蓄力；proc＝記憶的被動觸發（小聲，150ms 一次） | src/sim/batches/stars_more_skill.js:187<br>src/sim/skills/skill_kit.js:26 |
| `chain` | `chain` | 連鎖閃電 | src/sim/essences.js:321 |
| `spin.tick` | `spin` | 旋轉斬每一圈（150ms 一次） | src/sim/skills/common_skills.js:386 |
| `spin.end` | （刻意安靜） | 旋轉結束（沒有循環聲要停） | src/sim/skills/common_skills.js:399 |
| `bomb.throw` | `magic_cast` | 丟出炸彈 | src/sim/skills/common_skills.js:33 |
| `bomb.explode` | `explosion` | 炸彈爆開（80ms 一次） | src/sim/batches/zone_despair_boss.js:268<br>src/sim/batches/zone_despair_boss_hard.js:127<br>src/sim/batches/zone_despair_boss_hard.js:269<br>src/sim/batches/zone_despair_enemies.js:56<br>src/sim/batches/zone_despair_enemies.js:362<br>src/sim/batches/zone_despair_enemies.js:430<br>…共 7 處 |
| `vanguard.finish` | `magic_hit` | 前鋒終結 | src/sim/skills/passives.js:98 |
| `wall.slam` | `enemy_land` | 撞牆 | src/sim/skills/common_skills.js:311 |
| `mark` | `proc` | 英雄被動標記敵人 | src/sim/skills/passives.js:87<br>src/sim/skills/passives.js:105<br>src/sim/skills/passives.js:116<br>src/sim/skills/passives.js:122 |
| `marks.refill` | `proc` | 標記補滿 | src/sim/skills/passives.js:38 |
| `pip` | （刻意安靜） | 被動層數小變化（太頻繁） | src/sim/skills/passives.js:37<br>src/sim/skills/passives.js:47<br>src/sim/skills/passives.js:62<br>src/sim/skills/passives.js:71 |
| `resolve.end` | `buff` | 決意結束 | src/sim/skills/resolve.js:48 |
| `essence.proc` | `proc` `proc_fire` `proc_impact` `proc_ice` `proc_holy` `proc_lightning` `proc_shadow` `proc_arcane` `proc_nature` | 精華被動觸發：照精華的特效配方挑一個小聲的觸發聲（火、冰、聖、打擊、奧術、雷、暗、自然；認不出來＝通用）；同一種 150ms 一次 | src/sim/batches/essences_common_rare_a.js:33<br>src/sim/batches/essences_common_rare_a.js:67<br>src/sim/batches/essences_common_rare_a.js:87<br>src/sim/batches/essences_common_rare_a.js:112<br>src/sim/batches/essences_common_rare_a.js:127<br>src/sim/batches/essences_common_rare_a.js:143<br>…共 77 處 |
| `summon.spawn` | `summon` | 英雄召喚物出現（一群 600ms 只響一次） | src/sim/batches/heroes_more_summons.js:58<br>src/sim/batches/heroes_more_summons.js:134 |
| `hero.pay` | `pay_life` | 用生命支付（不是受傷警示） | src/sim/batches/heroes_more_common.js:130 |
| `hit` | `hit_flesh` `hit_wood` `hit_shell` `hit_stone` `hit_crystal` `hit_spirit` `hit_metal` `hit_slime` `crit_accent` `hit_hero` `ice_hit` `fire_hit` `light_hit` `dark_hit` | 正式命中才響（揮空不響）。打到敵人＝依肉質的受擊聲，暴擊再疊一層重音（不疊兩個受擊）；持續傷害 200ms 一次且很小聲；元素技能另疊一層小聲的元素命中。打礦石：夢塵石＝晶、金礦石＝石。打到自己的英雄＝受傷警示；打到隊友＝很小的提示；召喚物被打＝小聲肉質聲 | src/sim/batches/essences_epic_legendary_kit.js:125<br>src/sim/batches/essences_epic_legendary_kit.js:166<br>src/sim/batches/memories_epic_legendary_a.js:339<br>src/sim/combat.js:165 |
| `inkStrike.hit` | `hit_spirit` | 房間修飾器的墨擊命中 | src/sim/batches/zone_special_obliviax_moves.js:275<br>src/sim/room_mods.js:103 |
| `smallSoul.hit` | `hit_spirit` | 小魂命中 | src/sim/room_mods.js:146 |
| `death` | `death_flesh` `death_wood` `death_shell` `death_stone` `death_crystal` `death_spirit` `death_metal` `death_slime` `boss_death` `boss_death_holy` `boss_death_ice` `boss_death_fire` `boss_death_star` `boss_death_dark` `boss_death_earth` | 敵人正式死亡一次；依肉質；首領＝首領倒下；英雄的死亡看 hero.death | src/sim/batches/roommods_more.js:78<br>src/sim/combat.js:249 |
| `hero.death` | `hero_down` `party_notice` | 英雄倒下：自己＝倒地提示；隊友＝短通知（和 hero.down 合併，1 秒內同一位只響一次） | src/sim/combat.js:257<br>src/sim/knockout.js:37 |
| `hero.down` | `hero_down` `party_notice` | 多人倒地（同 hero.death） | src/sim/knockout.js:34 |
| `hero.revive` | `hero_revive` | 被救起 | src/sim/knockout.js:52 |
| `parry` | `parry` | 格擋反擊成功 | src/sim/skills/riposte.js:81 |
| `block` | `block` | 擋下攻擊（80ms 一次） | src/sim/batches/memories_rare_b_rare.js:206<br>src/sim/batches/zone_despair_boss.js:176<br>src/sim/batches/zone_snowmountain_enemies.js:426<br>src/sim/skills/riposte.js:46 |
| `mirage.protectedHit` | `block` | 幻膚庇護擋下 | src/sim/mirage_skin.js:313 |
| `shield` | （刻意安靜） | 得到護盾：使用者 2026-12-03 要求拿掉（太頻繁；護盾破碎仍有聲音） | src/sim/batches/essences_common_rare_kit.js:78<br>src/sim/batches/essences_epic_legendary.js:903<br>src/sim/batches/zone_sky_boss.js:114<br>src/sim/batches/zone_sky_boss_hard.js:208<br>src/sim/batches/zone_special_obliviax_charge.js:57<br>src/sim/combat.js:311 |
| `lava.shield` | `shield_up` | 首領架起熔岩護盾 | src/sim/batches/zone_lavaland_boss.js:273 |
| `mirage.protect` | （刻意安靜） | 幻膚庇護（給怪物護盾）：同「得到護盾」拿掉 | src/sim/mirage_skin.js:295 |
| `lava.shieldBreak` | `shield_break` | 熔岩護盾破碎 | src/sim/batches/zone_lavaland_boss.js:65 |
| `mirage.shieldBreak` | `shield_break` | 幻膚護盾破碎 | src/sim/mirage_skin.js:344 |
| `stagger` | `stagger` | 失衡 | src/sim/batches/zone_darkcave.js:124<br>src/sim/batches/zone_darkcave_boss.js:569 |
| `enemy.interrupt` | `stagger` | 敵人招式被打斷 | src/sim/batches/zone_special_obliviax_charge.js:66<br>src/sim/enemies/common.js:111 |
| `mirage.heroStun` | `stagger` | 被幻膚暈眩 | src/sim/mirage_skin.js:332 |
| `mirage.silenced` | `stagger` | 被封語 | src/sim/batches/zone_special_polaris_monster.js:264<br>src/sim/batches/zone_special_primus_moves.js:611<br>src/sim/mirage_skin.js:327 |
| `heal` | （刻意安靜） | 回血不出聲（使用者 2026-12-04：移除回血的音效） | src/sim/boss_heal.js:36<br>src/sim/combat.js:298 |
| `hero.oneShotSave` | `shield_up` | 單次致命傷害保護救了一命（留 15% 生命，每房一次） | src/sim/one_shot_protection.js:29 |
| `hero.bossHeal` | （刻意安靜） | 打倒首領後回滿血也不出聲（使用者 2026-12-04：移除回血的音效） | src/sim/boss_heal.js:20<br>src/sim/boss_heal.js:21 |
| `status` | `status_stun` `status_root` | 敵人被暈眩／定身的那一下（狀態刷新也會發，所以同一隻 700ms 最多一次）；其他狀態安靜（太頻繁） | src/sim/batches/essences_common_rare_b.js:126<br>src/sim/batches/essences_epic_legendary.js:579<br>src/sim/batches/heroes_more_nachia.js:60<br>src/sim/batches/heroes_more_nachia.js:104<br>src/sim/batches/heroes_more_nachia.js:386<br>src/sim/batches/heroes_more_nachia.js:405<br>…共 37 處 |
| `hero.levelUp` | `levelup` | 自己升級（隊友不響） | src/sim/progression.js:117 |
| `telegraph` | `enemy_warn` `boss_warn` | 敵方預警出現：首領放的＝很輕的提示（起手聲由 boss_moves.js 播，不再疊重大預警；250ms 一次）；其他的首領／重擊風格＝重大預警（同一來源 300ms 一次）；一般＝很輕的預警（120ms 一次）；英雄自己的範圍不響 | src/sim/areas.js:58<br>src/sim/batches/heroes_more_b_yubar.js:297<br>src/sim/batches/roommods_more.js:168<br>src/sim/batches/zone_snowmountain_enemies.js:61<br>src/sim/batches/zone_special_light_moves.js:116<br>src/sim/curses.js:225<br>…共 7 處 |
| `telegraph.move` | （刻意安靜） | 預警移動：只更新位置，不重播 | src/sim/miniboss_effects.js:130<br>src/sim/miniboss_effects.js:172<br>src/sim/miniboss_effects.js:271 |
| `telegraph.cancel` | （刻意安靜） | 預警取消：預警聲是短聲，沒有循環要收 | src/sim/areas.js:72<br>src/sim/areas.js:89<br>src/sim/batches/heroes_more_b_yubar.js:312<br>src/sim/batches/roommods_more.js:170<br>src/sim/batches/zone_special_polaris_kit.js:258<br>src/sim/curses.js:227<br>…共 7 處 |
| `area.hit` | `explosion` `boss_land` `magic_hit` `boss_slash_impact` `boss_quake` `boss_land` `boss_impact_holy` `boss_impact_ice` `boss_impact_fire` `boss_impact_star` `boss_impact_dark` `boss_impact_earth` | 範圍判定落下：英雄的隕石／決意＝爆炸；首領放的＝照那一招（src/audio/boss_moves.js：斬擊落地、砸地／大範圍震地、屬性爆炸）；其他首領／重擊風格＝重撞擊（和 boss.land 共用節流）；其他敵方範圍＝小聲魔法命中 | src/sim/areas.js:92<br>src/sim/batches/zone_darkcave_boss.js:89<br>src/sim/batches/zone_despair_boss.js:274<br>src/sim/batches/zone_lavaland_boss.js:303<br>src/sim/batches/zone_lavaland_boss.js:385<br>src/sim/batches/zone_sky_kit.js:206<br>…共 14 處 |
| `projectile.spawn` | `enemy_spit` `enemy_bolt` `enemy_arrow` `fire_cast` `ice_cast` `light_cast` | 敵人射出投射物（英雄的由技能事件發聲）；同一種 90ms 一次；旋箭等高頻的 300ms 一次、小聲 | src/sim/projectiles.js:31 |
| `ink.volley` | `enemy_arrow` | 墨簷哨齊射 | src/sim/enemies/ink_enemies.js:287 |
| `ink.spear` | `enemy_arrow` | 墨矛擲出 | src/sim/enemies/ink_bosses_hard.js:247 |
| `rmm.ambushShot` | `enemy_arrow` | 埋伏射擊 | src/sim/batches/roommods_more.js:275 |
| `enemy.action` | `enemy_warn` | 敵人出招提示 | src/sim/batches/zone_despair_enemies.js:75<br>src/sim/enemies/common.js:194 |
| `enemy.stalk` | `enemy_warn` | 敵人潛行接近 | src/sim/batches/zone_snowmountain_enemies.js:347 |
| `enemy.dash` | `enemy_dash` | 敵人衝撞 | src/sim/batches/zone_darkcave.js:43<br>src/sim/batches/zone_despair_boss.js:305<br>src/sim/batches/zone_despair_kit.js:51<br>src/sim/batches/zone_lavaland_common.js:146<br>src/sim/batches/zone_snowmountain_boss.js:252<br>src/sim/batches/zone_snowmountain_enemies.js:85<br>…共 15 處 |
| `enemy.rush` | `enemy_dash` | 敵人突進 | src/sim/enemies/ink_bosses_hard.js:131 |
| `enemy.whirl` | `enemy_dash` | 敵人開始旋轉 | src/sim/batches/zone_snowmountain_boss.js:374 |
| `enemy.whirlTick` | `spin` | 敵人旋轉每圈（200ms 一次） | src/sim/batches/zone_snowmountain_boss.js:382 |
| `beast.bite` | `enemy_dash` | 野獸撲咬 | src/sim/enemies/ink_enemies.js:381<br>src/sim/enemies/ink_enemies.js:392 |
| `beast.grab` | `enemy_dash` | 野獸抓人 | src/sim/batches/zone_special_primus_moves.js:96<br>src/sim/enemies/ink_enemies.js:377<br>src/sim/enemies/ink_enemies.js:389 |
| `enemy.jump` | `enemy_jump` | 敵人跳起 | src/sim/batches/zone_darkcave.js:182<br>src/sim/batches/zone_lavaland_enemies.js:190<br>src/sim/enemies/basic_enemies.js:222 |
| `boss.jump` | `enemy_jump` | 首領跳起 | src/sim/batches/zone_despair_boss.js:80<br>src/sim/batches/zone_despair_kit.js:71<br>src/sim/batches/zone_lavaland_boss.js:181<br>src/sim/batches/zone_snowmountain_boss.js:153<br>src/sim/batches/zone_special_erebos_moves.js:229<br>src/sim/batches/zone_special_maw_moves_b.js:303<br>…共 9 處 |
| `enemy.land` | `enemy_land` | 敵人落地（和範圍命中共用節流） | src/sim/batches/zone_darkcave.js:188<br>src/sim/batches/zone_despair_boss.js:80<br>src/sim/batches/zone_despair_boss.js:247<br>src/sim/batches/zone_despair_boss.js:384<br>src/sim/batches/zone_despair_kit.js:78<br>src/sim/batches/zone_lavaland_enemies.js:196<br>…共 13 處 |
| `boss.land` | `boss_land` | 首領落地（和範圍命中共用節流，只留一個主撞擊） | src/sim/batches/zone_despair_boss.js:88<br>src/sim/batches/zone_despair_boss.js:128<br>src/sim/batches/zone_despair_boss.js:227<br>src/sim/batches/zone_despair_boss.js:273<br>src/sim/batches/zone_despair_boss.js:380<br>src/sim/batches/zone_despair_boss_hard.js:49<br>…共 28 處 |
| `enemy.blink` | `enemy_blink` | 敵人瞬移 | src/sim/batches/zone_darkcave.js:301<br>src/sim/batches/zone_darkcave_boss.js:197<br>src/sim/batches/zone_darkcave_boss.js:344<br>src/sim/batches/zone_despair_enemies.js:133<br>src/sim/batches/zone_lavaland_enemies.js:395<br>src/sim/batches/zone_sky_boss.js:221<br>…共 24 處 |
| `boss.blink` | `enemy_blink` | 首領瞬移 | src/sim/batches/zone_despair_boss.js:351<br>src/sim/enemies/riftcrown.js:113 |
| `enemy.summon` | `enemy_summon` | 敵人召喚（一群 1.2 秒只響一次） | src/sim/batches/zone_despair_boss.js:144<br>src/sim/batches/zone_despair_boss_hard.js:93<br>src/sim/batches/zone_despair_enemies.js:50<br>src/sim/batches/zone_despair_enemies.js:451<br>src/sim/batches/zone_sky_boss.js:317<br>src/sim/batches/zone_sky_enemies.js:284<br>…共 15 處 |
| `spawn` | `enemy_summon` | 敵人出現（一波 1.2 秒只響一次） | src/sim/enemies/common.js:61 |
| `miniboss.spawn` | `enemy_summon` | 小頭目出現 | src/sim/encounter.js:90<br>src/run/dev_tools.js:59 |
| `hunter.welcome` | `enemy_summon` | 獵人迎接波 | src/sim/hunted.js:76 |
| `rmm.hunterArrive` | `enemy_summon` | 獵人抵達 | src/sim/batches/roommods_more.js:336 |
| `ink.phantom` | `enemy_summon` | 墨影分身出現 | src/sim/batches/zone_darkcave_boss.js:366<br>src/sim/batches/zone_darkcave_boss.js:375<br>src/sim/batches/zone_darkcave_boss.js:586<br>src/sim/batches/zone_special_obliviax_charge.js:259<br>src/sim/enemies/ink_bosses.js:391<br>src/sim/enemies/ink_bosses.js:451<br>…共 9 處 |
| `enemy.charge` | `boss_charge` | 敵人蓄力（400ms 一次） | src/sim/batches/zone_darkcave.js:260<br>src/sim/batches/zone_darkcave.js:432<br>src/sim/batches/zone_darkcave_boss.js:140<br>src/sim/batches/zone_darkcave_boss.js:228<br>src/sim/batches/zone_darkcave_boss.js:259<br>src/sim/batches/zone_darkcave_boss.js:338<br>…共 20 處 |
| `mirage.charge` | `boss_charge` | 幻膚怪蓄力 | src/sim/mirage_skin.js:260 |
| `lava.breath` | `fire_cast` | 熔岩吐息 | src/sim/batches/zone_lavaland_boss.js:238 |
| `lava.ground` | `fire_cast` | 地面熔岩 | src/sim/batches/zone_lavaland_boss.js:495<br>src/sim/batches/zone_lavaland_common.js:126 |
| `lava.chain` | `chain` | 熔岩鎖鏈 | src/sim/batches/zone_lavaland_enemies.js:67 |
| `ink.zone` | `magic_hit` | 墨池／持續區域落下 | src/sim/batches/zone_sky_boss.js:337<br>src/sim/batches/zone_snowmountain_boss.js:428<br>src/sim/batches/zone_special_maw_moves.js:237<br>src/sim/batches/zone_special_polaris_holy.js:342<br>src/sim/batches/zone_special_polaris_monster.js:311<br>src/sim/enemies/ink_enemies.js:70 |
| `boss.burst` | `magic_hit` | 首領爆發 | src/sim/enemies/riftcrown.js:211 |
| `mirage.stomp` | `magic_hit` | 幻膚踐踏 | src/sim/mirage_skin.js:276 |
| `rmm.dreamBurst` | `magic_hit` | 夢爆 | src/sim/batches/roommods_more.js:213 |
| `rmm.starfall` | `light_hit` | 星落 | src/sim/batches/roommods_more.js:171<br>src/sim/batches/zone_sky_boss.js:297<br>src/sim/batches/zone_sky_boss.js:318<br>src/sim/batches/zone_sky_boss.js:386<br>src/sim/batches/zone_sky_enemies.js:374<br>src/sim/batches/zone_sky_enemies.js:403 |
| `miniboss.cast` | `boss_charge` `enemy_bolt` `ice_cast` `explosion` `enemy_arrow` | 小頭目特技：charge＝蓄力；release＝依特技（血棘、冰環、不穩爆裂、旋箭） | src/sim/miniboss_effects.js:149<br>src/sim/miniboss_effects.js:158<br>src/sim/miniboss_effects.js:200<br>src/sim/miniboss_effects.js:247<br>src/sim/miniboss_effects.js:276<br>src/sim/miniboss_effects.js:282 |
| `miniboss.orb` | `enemy_bolt` | 小頭目法球（每 0.35 秒一顆）：250ms 一次 | src/sim/miniboss_effects.js:223 |
| `miniboss.thornFly` | `enemy_bolt` | 血棘飛出（200ms 一次） | src/sim/miniboss_effects.js:108 |
| `miniboss.zone` | `ice_hit` | 冰環區域 | src/sim/miniboss_effects.js:181 |
| `miniboss.bleed` | `proc` | 血棘流血 | src/sim/miniboss_effects.js:90 |
| `boss.intro` | `boss_intro` `boss_intro_holy` `boss_intro_ice` `boss_intro_fire` `boss_intro_star` `boss_intro_dark` `boss_intro_earth` | 首領登場（一次）：依首領屬性（聖、冰、火、星、暗、大地） | src/sim/encounter.js:144<br>src/sim/enemies/ink_bosses.js:59 |
| `boss.phase` | `boss_phase` `boss_phase_holy` `boss_phase_ice` `boss_phase_fire` `boss_phase_star` `boss_phase_dark` `boss_phase_earth` | 首領轉階段（一次）：依首領屬性 | src/sim/enemies/ink_bosses.js:77 |
| `boss.partnerDown` | `boss_phase` `boss_phase_holy` `boss_phase_ice` `boss_phase_fire` `boss_phase_star` `boss_phase_dark` `boss_phase_earth` | 雙首領之一倒下（另一位狂暴） | src/sim/combat.js:269 |
| `enemy.rage` | `boss_phase` `boss_phase_holy` `boss_phase_ice` `boss_phase_fire` `boss_phase_star` `boss_phase_dark` `boss_phase_earth` | 敵人狂暴（首領＝依屬性） | src/sim/batches/zone_special_maw.js:110<br>src/sim/batches/zone_special_maw_moves_b.js:188<br>src/sim/batches/zone_special_polaris.js:149<br>src/sim/batches/zone_special_polaris.js:204<br>src/sim/batches/zone_special_polaris_monster.js:181<br>src/sim/batches/zone_special_primus_phase.js:210<br>…共 8 處 |
| `lampseer.stage` | `boss_phase_dark` | 洞燈司祭換階段 | src/sim/batches/zone_darkcave_boss.js:621 |
| `boss.charge` | `boss_charge` | 首領蓄力（400ms 一次） | src/sim/batches/zone_despair_boss.js:124<br>src/sim/batches/zone_despair_boss.js:198<br>src/sim/batches/zone_despair_boss_hard.js:83<br>src/sim/batches/zone_despair_boss_hard.js:110<br>src/sim/batches/zone_despair_boss_hard.js:132<br>src/sim/batches/zone_despair_boss_hard.js:159<br>…共 41 處 |
| `boss.mark` | `boss_mark` | 首領點名 | src/sim/batches/zone_snowmountain_boss.js:178<br>src/sim/batches/zone_special_erebos_moves_b.js:304<br>src/sim/batches/zone_special_obliviax_charge.js:112<br>src/sim/batches/zone_special_obliviax_moves.js:168<br>src/sim/enemies/ink_bosses.js:432<br>src/sim/enemies/riftcrown.js:130<br>…共 7 處 |
| `boss.ultimate` | `boss_ult_holy` `boss_ult_ice` `boss_ult_fire` `boss_ult_star` `boss_ult_dark` `boss_ult_earth` | 首領的大招／招式名稱橫幅（依首領屬性；事件沒寫是誰就找房裡的首領）；同一場 5 秒最多一次，不會每個橫幅都轟一次 | src/sim/batches/zone_darkcave_boss.js:343<br>src/sim/batches/zone_darkcave_boss.js:403<br>src/sim/batches/zone_despair_boss.js:160<br>src/sim/batches/zone_despair_boss.js:198<br>src/sim/batches/zone_despair_boss.js:322<br>src/sim/batches/zone_despair_boss_hard.js:159<br>…共 14 處 |
| `boss.roar` | `boss_roar` | 首領咆哮（和招式起手共用節流） | src/sim/batches/zone_snowmountain_boss.js:128 |
| `lava.roar` | `boss_roar` | 首領咆哮（和招式起手共用節流） | src/sim/batches/zone_lavaland_boss.js:441 |
| `enemy.roarPulse` | `boss_roar` | 敵人咆哮震波 | src/sim/batches/zone_despair_boss_hard.js:209 |
| `boss.beam` | `boss_beam_fire` | 首領光束／掃射發射（和招式出手共用節流，不疊兩次） | src/sim/batches/zone_special_erebos_moves_b.js:61<br>src/sim/enemies/riftcrown.js:192 |
| `boss.sweep` | `boss_beam_fire` | 首領光束／掃射發射（和招式出手共用節流，不疊兩次） | src/sim/batches/zone_special_light_moves.js:181<br>src/sim/enemies/ink_bosses.js:236 |
| `boss.blades` | `boss_volley` | 首領懸鋒（和招式出手共用節流） | src/sim/enemies/ink_bosses.js:499 |
| `boss.sealWave` | `boss_cast_dark` | 封印崩解的波（起手） | src/sim/enemies/ink_bosses.js:322 |
| `boss.sealStrike` | `boss_impact_dark` | 封印崩解落下 | src/sim/batches/zone_special_erebos.js:115<br>src/sim/batches/zone_special_light_moves.js:259<br>src/sim/batches/zone_special_maw_moves_b.js:275<br>src/sim/batches/zone_special_polaris.js:202<br>src/sim/batches/zone_special_polaris.js:259<br>src/sim/batches/zone_special_polaris_holy.js:194<br>…共 12 處 |
| `enemy.beamGrow` | （刻意安靜） | 光束變長：只是更新 | src/sim/batches/zone_special_erebos_moves_b.js:174 |
| `enemy.camo` | （刻意安靜） | 敵人隱身：刻意安靜（不洩露位置） | src/sim/batches/zone_darkcave.js:361 |
| `door.seal` | `door_seal` | 封門（進戰鬥） | src/sim/encounter.js:32<br>src/sim/room_sections.js:53<br>src/sim/tutorial.js:55 |
| `door.open` | `exit_open` | 門打開 | src/sim/encounter.js:197<br>src/sim/room_sections.js:88<br>src/sim/tutorial.js:55 |
| `exit.open` | `exit_open` | 出口打開 | src/sim/encounter.js:122<br>src/sim/tutorial.js:121 |
| `room.clear` | `room_clear` | 清房（一次） | src/sim/encounter.js:196 |
| `section.clear` | （刻意安靜） | 區段清完：清房另有 room.clear | src/sim/room_sections.js:87 |
| `link.warp` | `warp` | 區段之間傳送 | src/sim/room_sections.js:169 |
| `rmm.warp` | `warp` | 房間修飾器傳送 | src/sim/batches/roommods_more.js:136 |
| `travel.go` | `warp` | 真的過房 | src/run/session.js:816 |
| `travel.propose` | `party_propose` | 多人：有人提議過房 | src/run/session.js:783 |
| `travel.ready` | `ui_click` | 多人：準備好 | src/run/session.js:655 |
| `travel.cancel` | `party_cancel` | 多人：過房取消 | src/run/session.js:803 |
| `trioath.ending` | `warp` | 三誓斷界者的結局演出 | src/sim/batches/zone_special_primus_ending.js:75<br>src/sim/batches/zone_special_primus_ending.js:80<br>src/sim/batches/zone_special_primus_ending.js:109<br>src/sim/batches/zone_special_primus_ending.js:115<br>src/sim/batches/zone_special_primus_ending.js:150<br>src/sim/batches/zone_special_primus_ending.js:184 |
| `prop.break` | `prop_break` | 打碎礦石／道具 | src/sim/room_mods.js:173 |
| `rmm.stoneBroken` | `prop_break` | 打碎石頭 | src/sim/batches/roommods_more.js:240 |
| `rmm.spawnerBroken` | `prop_break` | 打碎孵化器 | src/sim/batches/roommods_more.js:284 |
| `cat.pet` | `campfire` | 摸貓 | src/run/session.js:606 |
| `primusDoor.knock` | `shrine_use` | 敲樞光庭的門 | src/sim/batches/zone_special_primus_door.js:20 |
| `shrine.appear` | `shrine_appear` | 祭壇出現 | src/run/session.js:894<br>src/run/tutorial_lessons.js:147<br>src/run/tutorial_lessons.js:167 |
| `chaos.appear` | `shrine_appear` | 混沌祭壇出現 | src/run/session.js:881 |
| `dreamRift.appear` | `shrine_appear` | 夢裂出現 | src/run/session.js:895 |
| `shrine.use` | `shrine_use` | 啟動祭壇（還沒領到獎勵） | src/run/session.js:470<br>src/run/session.js:485<br>src/run/session.js:582 |
| `anitya.pray` | `shrine_use` | 祈禱 | src/run/session.js:600 |
| `guidance.burst` | `shrine_use` | 指引祭壇 1 秒後的回復圈 | src/sim/room_mods.js:30 |
| `guidance.use` | `shrine_use` | 指引祭壇 | src/run/session.js:592 |
| `soul.appear` | `soul` | 多人：倒下的隊友留下靈魂 | src/sim/knockout.js:81 |
| `soul.use` | `soul` | 使用魂燈 | src/sim/knockout.js:92 |
| `bossSoul.burst` | `ui_claim` | 首領之魂爆開 | src/run/session.js:472<br>src/run/session.js:497<br>src/run/session.js:871 |
| `bossSoul.take` | `pickup` | 拿首領之魂 | src/run/session.js:486 |
| `item.drop` | `item_drop` | 物品掉到地上（100ms 一次） | src/run/session.js:471<br>src/run/session.js:500<br>src/run/session.js:716<br>src/run/session.js:734<br>src/run/session.js:870<br>src/run/session.js:882<br>…共 8 處 |
| `item.pickup` | `pickup` | 撿起物品（自己的才響） | src/run/session.js:567 |
| `item.dismantle` | `dismantle_break` | 分解成功（一次） | src/run/session.js:637<br>src/run/session.js:176 |
| `item.buy` | `sell` | 商店選單買到東西（自己的才響） | src/run/session.js:736 |
| `item.sell` | `sell` | 賣出成功 | src/run/session.js:621<br>src/run/session.js:176 |
| `shop.refresh` | `shop_refresh` | 刷新商店 | src/run/session.js:747 |
| `gold.gain` | `gold` | 得到金幣（自己的；90ms 內合併成一聲） | src/sim/batches/essences_common_rare_a.js:142<br>src/sim/batches/essences_common_rare_b.js:283<br>src/sim/batches/memories_epic_legendary_a.js:485<br>src/sim/batches/stars_more.js:228<br>src/sim/batches/stars_more.js:281<br>src/sim/batches/stars_more_skill.js:233<br>…共 7 處 |
| `dust.gain` | `dust` | 得到夢塵（自己的；90ms 內合併） | src/sim/batches/memories_rare_b_legendary.js:563<br>src/sim/batches/roommods_more.js:64<br>src/sim/batches/stars_more.js:236<br>src/sim/batches/zone_special_primus_ending.js:46<br>src/sim/lucid_dreams.js:238<br>src/sim/progression.js:69 |
| `rmm.stardust` | `dust` | 星塵 | src/sim/batches/roommods_more.js:158<br>src/sim/batches/zone_sky_boss.js:226<br>src/sim/batches/zone_sky_boss.js:388<br>src/sim/batches/zone_sky_boss_hard.js:34<br>src/sim/batches/zone_sky_boss_hard.js:175 |
| `coop.give` | `gold` `dust` | 多人：把金幣／夢塵給隊友（給的人和收的人聽得到） | src/run/session.js:158 |
| `orb.pickup` | `orb` | 撿到回復球 | src/sim/progression.js:144 |
| `smallSoul.gain` | `buff` | 得到小魂 | src/run/session.js:613 |
| `exp.gain` | （刻意安靜） | 經驗：太頻繁，靠升級聲 | src/sim/progression.js:90 |
| `loadout.change` | `ui_equip` | 配裝變更成功 | src/run/session.js:373 |
| `loadout.denied` | `ui_deny` | 配裝變更被拒 | src/run/session.js:178<br>src/run/session.js:206<br>src/run/session.js:594<br>src/run/session.js:728<br>src/run/session.js:748<br>src/run/session.js:1004 |
| `exit.confirm` | `ui_click` | 確認出口 | src/run/session.js:553 |
| `dreamRift.confirm` | `ui_click` | 確認夢裂 | src/run/session.js:558 |
| `cutscene.vote` | `ui_click` | 多人：投票略過過場 | src/sim/cutscene.js:81 |
| `rmm.curseLifted` | `buff` | 詛咒解除 | src/run/run_events.js:104<br>src/run/session.js:239<br>src/run/session.js:1039 |
| `tutorial.lessonDone` | `tutorial_done` | 教學：完成一課 | src/run/tutorial_lessons.js:98 |
| `tutorial.statue` | `tutorial_done` | 教學：雕像 | src/sim/tutorial.js:80 |
| `curse.anchorDrop` | `proc` | 詛咒／清醒夢的小觸發（200ms 一次） | src/sim/curses.js:185 |
| `curse.anchorSnap` | `proc` | 詛咒／清醒夢的小觸發（200ms 一次） | src/sim/curses.js:193 |
| `curse.seal` | `proc` | 詛咒／清醒夢的小觸發（200ms 一次） | src/sim/curses.js:247 |
| `curse.silence` | `proc` | 詛咒／清醒夢的小觸發（200ms 一次） | src/sim/curses.js:126 |
| `curse.sleepwalk` | `proc` | 詛咒／清醒夢的小觸發（200ms 一次） | src/sim/curses.js:274 |
| `curse.smite` | `proc` | 詛咒／清醒夢的小觸發（200ms 一次） | src/sim/curses.js:228 |
| `curse.zap` | `proc` | 詛咒／清醒夢的小觸發（200ms 一次） | src/sim/curses.js:118 |
| `lucid.whispersAnger` | `proc` | 詛咒／清醒夢的小觸發（200ms 一次） | src/sim/lucid_dreams.js:189 |
| `lucid.levelUp` | `buff` | 清醒夢／幻膚的狀態變化 | src/sim/lucid_dreams.js:227 |
| `lucid.lifeline` | `buff` | 清醒夢／幻膚的狀態變化 | src/sim/lucid_dreams.js:135 |
| `lucid.scales` | `buff` | 清醒夢／幻膚的狀態變化 | src/sim/lucid_dreams.js:101 |
| `mirage.apply` | `buff` | 清醒夢／幻膚的狀態變化 | src/sim/mirage_skin.js:114 |
| `mirage.break` | `buff` | 清醒夢／幻膚的狀態變化 | src/sim/mirage_skin.js:133 |
| `camera.cue` | （刻意安靜） | 鏡頭指令 | src/sim/cutscene.js:47 |
| `cutscene.start` | （刻意安靜） | 過場開始 | src/sim/cutscene.js:63 |
| `cutscene.end` | （刻意安靜） | 過場結束 | src/sim/cutscene.js:99 |
| `cutscene.skip` | （刻意安靜） | 略過過場 | src/sim/cutscene.js:94 |
| `encounter.start` | （刻意安靜） | 遭遇開始（封門另有聲音） | src/sim/encounter.js:33<br>src/sim/room_sections.js:54<br>src/sim/room_sections.js:64 |
| `wave.start` | （刻意安靜） | 下一波（出現另有聲音） | src/sim/encounter.js:65 |
| `spawn.done` | （刻意安靜） | 出現完成 | src/sim/enemies/index.js:32 |
| `room.enter` | （刻意安靜） | 進房 | src/sim/world.js:94 |
| `hero.spawn` | （刻意安靜） | 英雄出現 | src/sim/hero.js:109 |
| `hero.rebuild` | （刻意安靜） | 配裝重建 | src/sim/hero.js:160 |
| `hunter.buff` | （刻意安靜） | 獵人增益 | src/sim/hunted.js:42 |
| `hunter.welcomeDone` | （刻意安靜） | 迎接波結束 | src/sim/hunted.js:94 |
| `gold.lose` | （刻意安靜） | 失去金幣（付款不是獎勵） | src/sim/batches/stars_more.js:363 |
| `gold.spend` | （刻意安靜） | 花金幣 | src/sim/batches/memories_rare_b_legendary.js:139 |
| `orb.drop` | （刻意安靜） | 回復球掉落 | src/sim/batches/essences_epic_legendary.js:471<br>src/sim/progression.js:82 |
| `orb.expire` | （刻意安靜） | 回復球消失 | src/sim/progression.js:132 |
| `lucid.whispers` | （刻意安靜） | 低語 | src/sim/lucid_dreams.js:178 |
| `mirage.delusionIgnored` | （刻意安靜） | 迷惘忽略 | src/sim/mirage_skin.js:370 |
| `mirage.delusional` | （刻意安靜） | 迷惘 | src/sim/mirage_skin.js:366<br>src/sim/mirage_skin.js:376 |
| `mirage.healReduced` | （刻意安靜） | 治療減少 | src/sim/mirage_skin.js:402 |
| `mirage.missile` | （刻意安靜） | 幻膚飛彈（命中另有聲音） | src/sim/mirage_skin.js:221 |
| `tutorial.step` | （刻意安靜） | 教學步驟切換 | src/sim/tutorial.js:74<br>src/run/tutorial_lessons.js:115 |
| `well.hint` | （刻意安靜） | 升級之井提示 | src/run/session.js:572<br>src/run/session.js:616<br>src/run/session.js:617 |
| `windTrail` | （刻意安靜） | 風痕（純畫面） | src/sim/batches/zone_sky_boss.js:264<br>src/sim/batches/zone_sky_enemies.js:199 |
| `projectile.end` | （刻意安靜） | 投射物結束（沒有循環聲） | src/sim/batches/heroes_more_b_yubar.js:32<br>src/sim/batches/zone_darkcave_boss.js:538<br>src/sim/batches/zone_special_maw_kit.js:120<br>src/sim/miniboss_effects.js:63<br>src/sim/projectiles.js:44 |
| `rmm.use` | （刻意安靜） | 之前沒有聲音，這一輪不改（房間道具互動、詛咒扣錢；等決定要不要加聲音） | src/run/session.js:1011 |
| `rmm.open` | （刻意安靜） | 之前沒有聲音，這一輪不改（房間道具互動、詛咒扣錢；等決定要不要加聲音） | src/run/session.js:1011 |
| `rmm.chaos` | （刻意安靜） | 之前沒有聲音，這一輪不改（房間道具互動、詛咒扣錢；等決定要不要加聲音） | src/run/session.js:1011 |
| `rmm.pot` | （刻意安靜） | 之前沒有聲音，這一輪不改（房間道具互動、詛咒扣錢；等決定要不要加聲音） | src/run/session.js:1011 |
| `rmm.stash` | （刻意安靜） | 之前沒有聲音，這一輪不改（房間道具互動、詛咒扣錢；等決定要不要加聲音） | src/run/session.js:1011 |
| `rmm.gold` | （刻意安靜） | 之前沒有聲音，這一輪不改（房間道具互動、詛咒扣錢；等決定要不要加聲音） | src/run/session.js:1011 |
| `rmm.dust` | （刻意安靜） | 之前沒有聲音，這一輪不改（房間道具互動、詛咒扣錢；等決定要不要加聲音） | src/run/session.js:1011 |
| `rmm.hatredChoose` | （刻意安靜） | 之前沒有聲音，這一輪不改（房間道具互動、詛咒扣錢；等決定要不要加聲音） | src/run/session.js:1011 |
| `rmm.identity` | （刻意安靜） | 之前沒有聲音，這一輪不改（房間道具互動、詛咒扣錢；等決定要不要加聲音） | src/run/session.js:1011 |
| `rmm.strayMemory` | （刻意安靜） | 之前沒有聲音，這一輪不改（房間道具互動、詛咒扣錢；等決定要不要加聲音） | src/run/session.js:1011 |
| `rmm.disintegrate` | （刻意安靜） | 之前沒有聲音，這一輪不改（房間道具互動、詛咒扣錢；等決定要不要加聲音） | src/run/session.js:1011 |
| `rmm.artifact` | （刻意安靜） | 之前沒有聲音，這一輪不改（房間道具互動、詛咒扣錢；等決定要不要加聲音） | src/run/session.js:1011 |
| `rmm.ascend` | （刻意安靜） | 之前沒有聲音，這一輪不改（房間道具互動、詛咒扣錢；等決定要不要加聲音） | src/run/session.js:177 |
| `rmm.destinyReroll` | （刻意安靜） | 之前沒有聲音，這一輪不改（房間道具互動、詛咒扣錢；等決定要不要加聲音） | src/run/session.js:177 |
| `rmm.mawUpgrade` | （刻意安靜） | 之前沒有聲音，這一輪不改（房間道具互動、詛咒扣錢；等決定要不要加聲音） | src/run/session.js:177 |
| `rmm.devoured` | （刻意安靜） | 之前沒有聲音，這一輪不改（房間道具互動、詛咒扣錢；等決定要不要加聲音） | src/run/session.js:177 |
| `lucid.marsh` | （刻意安靜） | 之前沒有聲音，這一輪不改（房間道具互動、詛咒扣錢；等決定要不要加聲音） | src/run/session.js:1011 |
| `rmm.goldLoss` | （刻意安靜） | 之前沒有聲音，這一輪不改（房間道具互動、詛咒扣錢；等決定要不要加聲音） | src/sim/curses.js:100 |
| `rmm.dustLoss` | （刻意安靜） | 之前沒有聲音，這一輪不改（房間道具互動、詛咒扣錢；等決定要不要加聲音） | src/sim/curses.js:100 |
  
  所有 emit 的事件都在對照表裡（有聲音或刻意安靜）。

  ## 敵人的肉質（受擊 `hit_<材質>`、死亡 `death_<材質>`）
  
  | 材質 | 敵人 |
  |---|---|
  | `flesh` | emberhorn、ashwing、misttail、bellwarden、scorchtracker、notchaxe、rimestalker、despair_displacer、despair_rat、maw_devourer、maw_pactbeast |
| `wood` | bristlefoot、burlmaul、vinehulk |
| `shell` | buttonback、slatepincer、riftcrown、cragclaw、riftspider、despair_dreadbug、despair_fly、despair_artillery、despair_egg、obliviax_hunter |
| `stone` | cinderwalker、forgefist、lava_pillar、cinder_titan、despair_pillar、despair_azurak |
| `crystal` | gloomshard、rimedancer、driftshard、prismrunner、lumenhulk、starseed、polaris_beacon、erebos_beambuoy、light_warden |
| `spirit` | hangblade、rentsleeve、hookspear、inkeave、lampseer、echoshade、gustling、duskweaver、obliviax_phantom、erebos、erebos_slowbuoy、erebos_vortex、light_mote |
| `metal` | flintseal、foldedge、northoath、winterking、trioath、polaris |
| `slime` | mossbladder、despair_spawner |
  
  沒列到的敵人與英雄召喚物＝`flesh`。
  
  ## 介面音 → 呼叫位置
  
  | kind | 音效鍵 | 呼叫位置 |
  |---|---|---|
  | `click` | `ui_click` | src/ui/lobby_help.js:45<br>src/ui/lobby_help.js:78<br>src/ui/lucid_window.js:55<br>src/ui/lucid_window.js:68<br>src/ui/mates_panel.js:68<br>src/ui/mates_panel.js:73<br>src/ui/screen_codex.js:223<br>src/ui/screen_codex.js:224<br>src/ui/screen_codex.js:225<br>src/ui/screen_codex.js:232<br>src/ui/screen_lobby.js:80<br>src/ui/screen_lobby.js:81<br>src/ui/screen_lobby.js:82<br>src/ui/screen_lobby.js:83<br>src/ui/screen_lobby.js:85<br>src/ui/screen_lobby.js:86<br>src/ui/screen_lobby.js:87<br>src/ui/screen_lobby.js:88<br>src/ui/screen_lobby.js:187<br>src/ui/screen_lobby.js:199<br>src/ui/screen_lobby.js:220<br>src/ui/screen_lobby.js:256<br>src/ui/screen_map.js:167<br>src/ui/screen_pause.js:37<br>src/ui/screen_pause.js:42<br>src/ui/screen_pause.js:51<br>src/ui/screen_profile.js:115<br>src/ui/screen_profile.js:116<br>src/ui/screen_results.js:40<br>src/ui/screen_results.js:41<br>src/ui/screen_select.js:97<br>src/ui/screen_select.js:108<br>src/ui/screen_select.js:121<br>src/ui/screen_select.js:122<br>src/ui/screen_select.js:137<br>src/ui/screen_select.js:147<br>src/ui/screen_select.js:165<br>src/ui/screen_title.js:27<br>src/ui/screen_title.js:28<br>src/ui/screen_title.js:29<br>src/ui/screen_title.js:30 |
| `close` | `ui_close` | src/ui/lobby_help.js:75<br>src/ui/lucid_window.js:64<br>src/ui/screen_codex.js:243<br>src/ui/screen_lobby.js:262<br>src/ui/screen_map.js:197<br>src/ui/screen_pause.js:34<br>src/ui/star_board.js:106 |
| `deny` | `ui_deny` | src/ui/edit_panel.js:113<br>src/ui/screen_select.js:155<br>src/ui/star_board.js:99 |
| `equip` | `ui_equip` | src/ui/edit_panel.js:113<br>src/ui/star_board.js:102 |
| `hover` | `ui_hover` | src/ui/dom.js:11<br>src/ui/edit_panel.js:125<br>src/ui/mates_panel.js:79 |
| `open` | `ui_open` | src/ui/lobby_help.js:43<br>src/ui/screen_lobby.js:186<br>src/ui/screen_lobby.js:219<br>src/ui/screen_pause.js:33<br>src/ui/screen_select.js:162 |
| `start` | `ui_start` | src/ui/lobby_help.js:92<br>src/ui/screen_lobby.js:223<br>src/ui/screen_select.js:167 |
  