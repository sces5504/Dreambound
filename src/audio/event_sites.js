// 自動產生（node tools/audio/event_sites.mjs）：每個模擬事件在哪個檔案哪一行發出、每個介面音在哪裡呼叫。不要手改。
// 呼叫者：demos/audio_preview（事件對照分頁）、tests/audio_events.test.mjs（檢查有沒有過期）。
export const EVENT_SITES = {
 "telegraph": [
  "src/sim/areas.js:58",
  "src/sim/batches/heroes_more_b_yubar.js:297",
  "src/sim/batches/roommods_more.js:168",
  "src/sim/batches/zone_snowmountain_enemies.js:61",
  "src/sim/batches/zone_special_light_moves.js:116",
  "src/sim/curses.js:225",
  "src/sim/room_mods.js:100"
 ],
 "telegraph.cancel": [
  "src/sim/areas.js:72",
  "src/sim/areas.js:89",
  "src/sim/batches/heroes_more_b_yubar.js:312",
  "src/sim/batches/roommods_more.js:170",
  "src/sim/batches/zone_special_polaris_kit.js:258",
  "src/sim/curses.js:227",
  "src/sim/room_mods.js:102"
 ],
 "area.hit": [
  "src/sim/areas.js:92",
  "src/sim/batches/zone_darkcave_boss.js:89",
  "src/sim/batches/zone_despair_boss.js:274",
  "src/sim/batches/zone_lavaland_boss.js:303",
  "src/sim/batches/zone_lavaland_boss.js:385",
  "src/sim/batches/zone_sky_kit.js:206",
  "src/sim/batches/zone_special_erebos_kit.js:186",
  "src/sim/batches/zone_special_erebos_moves.js:75",
  "src/sim/batches/zone_special_erebos_moves_b.js:254",
  "src/sim/batches/zone_special_erebos_moves_b.js:308",
  "src/sim/batches/zone_special_kit.js:105",
  "src/sim/batches/zone_special_maw_moves_b.js:309",
  "src/sim/batches/zone_special_maw_moves_b.js:370",
  "src/sim/batches/zone_special_obliviax_charge.js:301"
 ],
 "essence.proc": [
  "src/sim/batches/essences_common_rare_a.js:33",
  "src/sim/batches/essences_common_rare_a.js:67",
  "src/sim/batches/essences_common_rare_a.js:87",
  "src/sim/batches/essences_common_rare_a.js:112",
  "src/sim/batches/essences_common_rare_a.js:127",
  "src/sim/batches/essences_common_rare_a.js:143",
  "src/sim/batches/essences_common_rare_a.js:173",
  "src/sim/batches/essences_common_rare_a.js:195",
  "src/sim/batches/essences_common_rare_a.js:224",
  "src/sim/batches/essences_common_rare_a.js:240",
  "src/sim/batches/essences_common_rare_a.js:260",
  "src/sim/batches/essences_common_rare_a.js:275",
  "src/sim/batches/essences_common_rare_a.js:292",
  "src/sim/batches/essences_common_rare_a.js:309",
  "src/sim/batches/essences_common_rare_b.js:25",
  "src/sim/batches/essences_common_rare_b.js:48",
  "src/sim/batches/essences_common_rare_b.js:78",
  "src/sim/batches/essences_common_rare_b.js:90",
  "src/sim/batches/essences_common_rare_b.js:110",
  "src/sim/batches/essences_common_rare_b.js:128",
  "src/sim/batches/essences_common_rare_b.js:143",
  "src/sim/batches/essences_common_rare_b.js:158",
  "src/sim/batches/essences_common_rare_b.js:188",
  "src/sim/batches/essences_common_rare_b.js:219",
  "src/sim/batches/essences_common_rare_b.js:236",
  "src/sim/batches/essences_common_rare_b.js:253",
  "src/sim/batches/essences_common_rare_b.js:299",
  "src/sim/batches/essences_common_rare_b.js:309",
  "src/sim/batches/essences_epic_legendary.js:50",
  "src/sim/batches/essences_epic_legendary.js:71",
  "src/sim/batches/essences_epic_legendary.js:92",
  "src/sim/batches/essences_epic_legendary.js:102",
  "src/sim/batches/essences_epic_legendary.js:114",
  "src/sim/batches/essences_epic_legendary.js:148",
  "src/sim/batches/essences_epic_legendary.js:171",
  "src/sim/batches/essences_epic_legendary.js:192",
  "src/sim/batches/essences_epic_legendary.js:230",
  "src/sim/batches/essences_epic_legendary.js:253",
  "src/sim/batches/essences_epic_legendary.js:295",
  "src/sim/batches/essences_epic_legendary.js:327",
  "src/sim/batches/essences_epic_legendary.js:361",
  "src/sim/batches/essences_epic_legendary.js:375",
  "src/sim/batches/essences_epic_legendary.js:392",
  "src/sim/batches/essences_epic_legendary.js:441",
  "src/sim/batches/essences_epic_legendary.js:457",
  "src/sim/batches/essences_epic_legendary.js:480",
  "src/sim/batches/essences_epic_legendary.js:499",
  "src/sim/batches/essences_epic_legendary.js:517",
  "src/sim/batches/essences_epic_legendary.js:552",
  "src/sim/batches/essences_epic_legendary.js:575",
  "src/sim/batches/essences_epic_legendary.js:591",
  "src/sim/batches/essences_epic_legendary.js:613",
  "src/sim/batches/essences_epic_legendary.js:643",
  "src/sim/batches/essences_epic_legendary.js:666",
  "src/sim/batches/essences_epic_legendary.js:688",
  "src/sim/batches/essences_epic_legendary.js:699",
  "src/sim/batches/essences_epic_legendary.js:708",
  "src/sim/batches/essences_epic_legendary.js:739",
  "src/sim/batches/essences_epic_legendary.js:754",
  "src/sim/batches/essences_epic_legendary.js:772",
  "src/sim/batches/essences_epic_legendary.js:791",
  "src/sim/batches/essences_epic_legendary.js:836",
  "src/sim/batches/essences_epic_legendary.js:859",
  "src/sim/batches/essences_epic_legendary.js:902",
  "src/sim/batches/essences_epic_legendary.js:929",
  "src/sim/batches/essences_epic_legendary.js:948",
  "src/sim/batches/essences_epic_legendary.js:976",
  "src/sim/batches/essences_epic_legendary.js:1019",
  "src/sim/batches/essences_epic_legendary.js:1036",
  "src/sim/batches/essences_epic_legendary.js:1066",
  "src/sim/essences.js:118",
  "src/sim/essences.js:142",
  "src/sim/essences.js:168",
  "src/sim/essences.js:181",
  "src/sim/essences.js:193",
  "src/sim/essences.js:251",
  "src/sim/essences.js:282"
 ],
 "gold.gain": [
  "src/sim/batches/essences_common_rare_a.js:142",
  "src/sim/batches/essences_common_rare_b.js:283",
  "src/sim/batches/memories_epic_legendary_a.js:485",
  "src/sim/batches/stars_more.js:228",
  "src/sim/batches/stars_more.js:281",
  "src/sim/batches/stars_more_skill.js:233",
  "src/sim/progression.js:65"
 ],
 "status": [
  "src/sim/batches/essences_common_rare_b.js:126",
  "src/sim/batches/essences_epic_legendary.js:579",
  "src/sim/batches/heroes_more_nachia.js:60",
  "src/sim/batches/heroes_more_nachia.js:104",
  "src/sim/batches/heroes_more_nachia.js:386",
  "src/sim/batches/heroes_more_nachia.js:405",
  "src/sim/batches/memories_common_rare_a_common.js:277",
  "src/sim/batches/memories_common_rare_a_common.js:283",
  "src/sim/batches/memories_epic_legendary_b.js:45",
  "src/sim/batches/memories_epic_legendary_b.js:46",
  "src/sim/batches/stars_more.js:428",
  "src/sim/batches/stars_more.js:557",
  "src/sim/batches/stars_more.js:561",
  "src/sim/batches/stars_more_bismuth.js:96",
  "src/sim/batches/stars_more_skill.js:288",
  "src/sim/batches/zone_despair_kit.js:96",
  "src/sim/batches/zone_special_polaris.js:275",
  "src/sim/batches/zone_special_polaris_holy.js:150",
  "src/sim/batches/zone_special_polaris_kit.js:185",
  "src/sim/batches/zone_special_polaris_kit.js:196",
  "src/sim/batches/zone_special_polaris_kit.js:216",
  "src/sim/batches/zone_special_polaris_kit.js:220",
  "src/sim/batches/zone_special_polaris_kit.js:224",
  "src/sim/batches/zone_special_polaris_kit.js:273",
  "src/sim/batches/zone_special_primus_door.js:38",
  "src/sim/batches/zone_special_primus_ending.js:53",
  "src/sim/batches/zone_special_primus_ending.js:94",
  "src/sim/mirage_skin.js:294",
  "src/sim/mirage_skin.js:301",
  "src/sim/mirage_skin.js:375",
  "src/sim/skills/common_skills.js:219",
  "src/sim/skills/common_skills.js:224",
  "src/sim/stars.js:88",
  "src/sim/stars.js:109",
  "src/sim/statuses.js:41",
  "src/sim/statuses.js:58",
  "src/sim/statuses.js:116"
 ],
 "shield": [
  "src/sim/batches/essences_common_rare_kit.js:78",
  "src/sim/batches/essences_epic_legendary.js:903",
  "src/sim/batches/zone_sky_boss.js:114",
  "src/sim/batches/zone_sky_boss_hard.js:208",
  "src/sim/batches/zone_special_obliviax_charge.js:57",
  "src/sim/combat.js:311"
 ],
 "orb.drop": [
  "src/sim/batches/essences_epic_legendary.js:471",
  "src/sim/progression.js:82"
 ],
 "hit": [
  "src/sim/batches/essences_epic_legendary_kit.js:125",
  "src/sim/batches/essences_epic_legendary_kit.js:166",
  "src/sim/batches/memories_epic_legendary_a.js:339",
  "src/sim/combat.js:165"
 ],
 "dodge": [
  "src/sim/batches/heroes_more_b_extra.js:68",
  "src/sim/batches/heroes_more_b_util.js:166",
  "src/sim/skills/dodge_dash.js:43"
 ],
 "swing": [
  "src/sim/batches/heroes_more_b_extra.js:282",
  "src/sim/batches/heroes_more_b_vesper.js:38",
  "src/sim/skills/melee_basic.js:56"
 ],
 "swing.resolve": [
  "src/sim/batches/heroes_more_b_vesper.js:75",
  "src/sim/skills/melee_basic.js:88"
 ],
 "projectile.end": [
  "src/sim/batches/heroes_more_b_yubar.js:32",
  "src/sim/batches/zone_darkcave_boss.js:538",
  "src/sim/batches/zone_special_maw_kit.js:120",
  "src/sim/miniboss_effects.js:63",
  "src/sim/projectiles.js:44"
 ],
 "shot": [
  "src/sim/batches/heroes_more_bismuth.js:82",
  "src/sim/skills/ranged_basic.js:76"
 ],
 "hero.pay": [
  "src/sim/batches/heroes_more_common.js:130"
 ],
 "summon.spawn": [
  "src/sim/batches/heroes_more_summons.js:58",
  "src/sim/batches/heroes_more_summons.js:134"
 ],
 "cast": [
  "src/sim/batches/memories_common_rare_a_common.js:32",
  "src/sim/batches/memories_common_rare_a_common.js:82",
  "src/sim/batches/memories_common_rare_a_common.js:132",
  "src/sim/batches/memories_common_rare_a_common.js:303",
  "src/sim/batches/memories_common_rare_a_common.js:335",
  "src/sim/batches/memories_common_rare_a_rare.js:99",
  "src/sim/batches/memories_common_rare_a_rare.js:165",
  "src/sim/batches/memories_common_rare_a_rare.js:331",
  "src/sim/batches/memories_common_rare_a_rare.js:411",
  "src/sim/batches/memories_common_rare_a_rare.js:435",
  "src/sim/batches/memories_common_rare_a_rare.js:497",
  "src/sim/batches/memories_epic_legendary_a.js:308",
  "src/sim/batches/memories_epic_legendary_a.js:356",
  "src/sim/batches/memories_epic_legendary_a.js:404",
  "src/sim/batches/memories_epic_legendary_a.js:444",
  "src/sim/batches/memories_epic_legendary_a.js:497",
  "src/sim/batches/memories_epic_legendary_b.js:32",
  "src/sim/batches/memories_epic_legendary_b.js:182",
  "src/sim/batches/memories_epic_legendary_b.js:247",
  "src/sim/batches/memories_epic_legendary_b.js:389",
  "src/sim/batches/memories_epic_legendary_b.js:410",
  "src/sim/batches/memories_rare_b_legendary.js:44",
  "src/sim/batches/memories_rare_b_legendary.js:231",
  "src/sim/batches/memories_rare_b_legendary.js:336",
  "src/sim/batches/memories_rare_b_legendary.js:381",
  "src/sim/batches/memories_rare_b_legendary.js:450",
  "src/sim/batches/memories_rare_b_rare.js:34",
  "src/sim/batches/memories_rare_b_rare.js:177",
  "src/sim/batches/memories_rare_b_rare.js:322",
  "src/sim/batches/memories_rare_b_rare.js:344",
  "src/sim/batches/memories_rare_b_rare.js:399",
  "src/sim/skills/common_skills.js:26",
  "src/sim/skills/common_skills.js:94",
  "src/sim/skills/common_skills.js:197",
  "src/sim/skills/common_skills.js:258",
  "src/sim/skills/common_skills.js:284",
  "src/sim/skills/common_skills.js:330",
  "src/sim/skills/common_skills.js:363",
  "src/sim/skills/fleche.js:50",
  "src/sim/skills/lunge.js:38",
  "src/sim/skills/resolve.js:74",
  "src/sim/skills/riposte.js:30",
  "src/sim/skills/skill_kit.js:32"
 ],
 "gold.spend": [
  "src/sim/batches/memories_rare_b_legendary.js:139"
 ],
 "dust.gain": [
  "src/sim/batches/memories_rare_b_legendary.js:563",
  "src/sim/batches/roommods_more.js:64",
  "src/sim/batches/stars_more.js:236",
  "src/sim/batches/zone_special_primus_ending.js:46",
  "src/sim/lucid_dreams.js:238",
  "src/sim/progression.js:69"
 ],
 "block": [
  "src/sim/batches/memories_rare_b_rare.js:206",
  "src/sim/batches/zone_despair_boss.js:176",
  "src/sim/batches/zone_snowmountain_enemies.js:426",
  "src/sim/skills/riposte.js:46"
 ],
 "death": [
  "src/sim/batches/roommods_more.js:78",
  "src/sim/combat.js:249"
 ],
 "rmm.warp": [
  "src/sim/batches/roommods_more.js:136"
 ],
 "rmm.stardust": [
  "src/sim/batches/roommods_more.js:158",
  "src/sim/batches/zone_sky_boss.js:226",
  "src/sim/batches/zone_sky_boss.js:388",
  "src/sim/batches/zone_sky_boss_hard.js:34",
  "src/sim/batches/zone_sky_boss_hard.js:175"
 ],
 "rmm.starfall": [
  "src/sim/batches/roommods_more.js:171",
  "src/sim/batches/zone_sky_boss.js:297",
  "src/sim/batches/zone_sky_boss.js:318",
  "src/sim/batches/zone_sky_boss.js:386",
  "src/sim/batches/zone_sky_enemies.js:374",
  "src/sim/batches/zone_sky_enemies.js:403"
 ],
 "rmm.dreamBurst": [
  "src/sim/batches/roommods_more.js:213"
 ],
 "rmm.stoneBroken": [
  "src/sim/batches/roommods_more.js:240"
 ],
 "rmm.ambushShot": [
  "src/sim/batches/roommods_more.js:275"
 ],
 "rmm.spawnerBroken": [
  "src/sim/batches/roommods_more.js:284"
 ],
 "rmm.hunterArrive": [
  "src/sim/batches/roommods_more.js:336"
 ],
 "gold.lose": [
  "src/sim/batches/stars_more.js:363"
 ],
 "skill.fx": [
  "src/sim/batches/stars_more_skill.js:187",
  "src/sim/skills/skill_kit.js:26"
 ],
 "enemy.dash": [
  "src/sim/batches/zone_darkcave.js:43",
  "src/sim/batches/zone_despair_boss.js:305",
  "src/sim/batches/zone_despair_kit.js:51",
  "src/sim/batches/zone_lavaland_common.js:146",
  "src/sim/batches/zone_snowmountain_boss.js:252",
  "src/sim/batches/zone_snowmountain_enemies.js:85",
  "src/sim/enemies/basic_enemies.js:87",
  "src/sim/enemies/basic_enemies.js:184",
  "src/sim/enemies/basic_enemies.js:252",
  "src/sim/enemies/ink_bosses.js:166",
  "src/sim/enemies/ink_bosses.js:422",
  "src/sim/enemies/ink_bosses.js:461",
  "src/sim/enemies/ink_bosses_hard.js:137",
  "src/sim/enemies/ink_enemies.js:111",
  "src/sim/enemies/riftcrown.js:70"
 ],
 "stagger": [
  "src/sim/batches/zone_darkcave.js:124",
  "src/sim/batches/zone_darkcave_boss.js:569"
 ],
 "enemy.jump": [
  "src/sim/batches/zone_darkcave.js:182",
  "src/sim/batches/zone_lavaland_enemies.js:190",
  "src/sim/enemies/basic_enemies.js:222"
 ],
 "enemy.land": [
  "src/sim/batches/zone_darkcave.js:188",
  "src/sim/batches/zone_despair_boss.js:80",
  "src/sim/batches/zone_despair_boss.js:247",
  "src/sim/batches/zone_despair_boss.js:384",
  "src/sim/batches/zone_despair_kit.js:78",
  "src/sim/batches/zone_lavaland_enemies.js:196",
  "src/sim/batches/zone_sky_enemies.js:99",
  "src/sim/batches/zone_sky_enemies.js:232",
  "src/sim/batches/zone_sky_enemies.js:337",
  "src/sim/batches/zone_snowmountain_enemies.js:305",
  "src/sim/batches/zone_special_erebos_kit.js:230",
  "src/sim/enemies/basic_enemies.js:229"
 ],
 "enemy.charge": [
  "src/sim/batches/zone_darkcave.js:260",
  "src/sim/batches/zone_darkcave.js:432",
  "src/sim/batches/zone_darkcave_boss.js:140",
  "src/sim/batches/zone_darkcave_boss.js:228",
  "src/sim/batches/zone_darkcave_boss.js:259",
  "src/sim/batches/zone_darkcave_boss.js:338",
  "src/sim/batches/zone_darkcave_boss.js:397",
  "src/sim/batches/zone_despair_enemies.js:285",
  "src/sim/batches/zone_despair_enemies.js:400",
  "src/sim/batches/zone_lavaland_boss.js:259",
  "src/sim/batches/zone_lavaland_boss.js:345",
  "src/sim/batches/zone_lavaland_boss.js:437",
  "src/sim/batches/zone_lavaland_enemies.js:97",
  "src/sim/batches/zone_lavaland_enemies.js:267",
  "src/sim/batches/zone_lavaland_enemies.js:384",
  "src/sim/batches/zone_lavaland_enemies.js:408",
  "src/sim/batches/zone_sky_enemies.js:185",
  "src/sim/batches/zone_sky_enemies.js:392",
  "src/sim/enemies/basic_enemies.js:319",
  "src/sim/enemies/basic_enemies.js:332"
 ],
 "enemy.blink": [
  "src/sim/batches/zone_darkcave.js:301",
  "src/sim/batches/zone_darkcave_boss.js:197",
  "src/sim/batches/zone_darkcave_boss.js:344",
  "src/sim/batches/zone_despair_enemies.js:133",
  "src/sim/batches/zone_lavaland_enemies.js:395",
  "src/sim/batches/zone_sky_boss.js:221",
  "src/sim/batches/zone_sky_boss_hard.js:172",
  "src/sim/batches/zone_sky_enemies.js:96",
  "src/sim/batches/zone_sky_enemies.js:333",
  "src/sim/batches/zone_special_erebos.js:130",
  "src/sim/batches/zone_special_erebos_moves.js:154",
  "src/sim/batches/zone_special_maw_moves.js:50",
  "src/sim/batches/zone_special_obliviax_charge.js:92",
  "src/sim/batches/zone_special_obliviax_charge.js:137",
  "src/sim/batches/zone_special_obliviax_charge.js:278",
  "src/sim/batches/zone_special_obliviax_moves.js:404",
  "src/sim/batches/zone_special_obliviax_moves.js:412",
  "src/sim/batches/zone_special_polaris.js:157",
  "src/sim/batches/zone_special_polaris_holy.js:97",
  "src/sim/batches/zone_special_primus_moves.js:171",
  "src/sim/enemies/ink_bosses.js:119",
  "src/sim/enemies/ink_bosses_hard.js:25",
  "src/sim/enemies/ink_enemies.js:192",
  "src/sim/room_sections.js:156"
 ],
 "enemy.camo": [
  "src/sim/batches/zone_darkcave.js:361"
 ],
 "boss.ultimate": [
  "src/sim/batches/zone_darkcave_boss.js:343",
  "src/sim/batches/zone_darkcave_boss.js:403",
  "src/sim/batches/zone_despair_boss.js:160",
  "src/sim/batches/zone_despair_boss.js:198",
  "src/sim/batches/zone_despair_boss.js:322",
  "src/sim/batches/zone_despair_boss_hard.js:159",
  "src/sim/batches/zone_sky_boss.js:94",
  "src/sim/batches/zone_sky_boss.js:329",
  "src/sim/batches/zone_sky_boss_hard.js:199",
  "src/sim/batches/zone_snowmountain_boss.js:154",
  "src/sim/batches/zone_snowmountain_boss.js:373",
  "src/sim/batches/zone_special_kit.js:221",
  "src/sim/enemies/ink_bosses.js:305",
  "src/sim/enemies/ink_bosses.js:519"
 ],
 "ink.phantom": [
  "src/sim/batches/zone_darkcave_boss.js:366",
  "src/sim/batches/zone_darkcave_boss.js:375",
  "src/sim/batches/zone_darkcave_boss.js:586",
  "src/sim/batches/zone_special_obliviax_charge.js:259",
  "src/sim/enemies/ink_bosses.js:391",
  "src/sim/enemies/ink_bosses.js:451",
  "src/sim/enemies/ink_bosses.js:538",
  "src/sim/enemies/ink_bosses_hard.js:64",
  "src/sim/enemies/ink_bosses_hard.js:225"
 ],
 "lampseer.stage": [
  "src/sim/batches/zone_darkcave_boss.js:621"
 ],
 "boss.jump": [
  "src/sim/batches/zone_despair_boss.js:80",
  "src/sim/batches/zone_despair_kit.js:71",
  "src/sim/batches/zone_lavaland_boss.js:181",
  "src/sim/batches/zone_snowmountain_boss.js:153",
  "src/sim/batches/zone_special_erebos_moves.js:229",
  "src/sim/batches/zone_special_maw_moves_b.js:303",
  "src/sim/batches/zone_special_polaris_monster.js:65",
  "src/sim/batches/zone_special_primus_moves.js:44",
  "src/sim/enemies/ink_bosses.js:488"
 ],
 "boss.land": [
  "src/sim/batches/zone_despair_boss.js:88",
  "src/sim/batches/zone_despair_boss.js:128",
  "src/sim/batches/zone_despair_boss.js:227",
  "src/sim/batches/zone_despair_boss.js:273",
  "src/sim/batches/zone_despair_boss.js:380",
  "src/sim/batches/zone_despair_boss_hard.js:49",
  "src/sim/batches/zone_despair_boss_hard.js:265",
  "src/sim/batches/zone_lavaland_boss.js:64",
  "src/sim/batches/zone_lavaland_boss.js:207",
  "src/sim/batches/zone_lavaland_common.js:107",
  "src/sim/batches/zone_sky_boss.js:105",
  "src/sim/batches/zone_sky_boss.js:341",
  "src/sim/batches/zone_sky_boss_hard.js:41",
  "src/sim/batches/zone_snowmountain_boss.js:129",
  "src/sim/batches/zone_snowmountain_boss.js:200",
  "src/sim/batches/zone_special_erebos.js:164",
  "src/sim/batches/zone_special_erebos_moves.js:167",
  "src/sim/batches/zone_special_maw_moves_b.js:215",
  "src/sim/batches/zone_special_maw_moves_b.js:310",
  "src/sim/batches/zone_special_obliviax_charge.js:150",
  "src/sim/batches/zone_special_polaris.js:203",
  "src/sim/batches/zone_special_polaris_monster.js:145",
  "src/sim/batches/zone_special_primus_moves.js:126",
  "src/sim/batches/zone_special_primus_moves.js:140",
  "src/sim/batches/zone_special_primus_moves.js:625",
  "src/sim/enemies/ink_bosses.js:490",
  "src/sim/enemies/riftcrown.js:313"
 ],
 "boss.charge": [
  "src/sim/batches/zone_despair_boss.js:124",
  "src/sim/batches/zone_despair_boss.js:198",
  "src/sim/batches/zone_despair_boss_hard.js:83",
  "src/sim/batches/zone_despair_boss_hard.js:110",
  "src/sim/batches/zone_despair_boss_hard.js:132",
  "src/sim/batches/zone_despair_boss_hard.js:159",
  "src/sim/batches/zone_sky_boss.js:106",
  "src/sim/batches/zone_snowmountain_boss.js:368",
  "src/sim/batches/zone_special_erebos_moves.js:151",
  "src/sim/batches/zone_special_erebos_moves_b.js:95",
  "src/sim/batches/zone_special_erebos_moves_b.js:144",
  "src/sim/batches/zone_special_light.js:106",
  "src/sim/batches/zone_special_light_moves.js:217",
  "src/sim/batches/zone_special_light_moves.js:242",
  "src/sim/batches/zone_special_light_moves.js:317",
  "src/sim/batches/zone_special_maw_moves.js:107",
  "src/sim/batches/zone_special_maw_moves.js:225",
  "src/sim/batches/zone_special_maw_moves_b.js:41",
  "src/sim/batches/zone_special_obliviax_charge.js:58",
  "src/sim/batches/zone_special_obliviax_moves.js:230",
  "src/sim/batches/zone_special_obliviax_moves.js:372",
  "src/sim/batches/zone_special_polaris.js:148",
  "src/sim/batches/zone_special_polaris.js:194",
  "src/sim/batches/zone_special_polaris_holy.js:112",
  "src/sim/batches/zone_special_polaris_holy.js:148",
  "src/sim/batches/zone_special_polaris_holy.js:167",
  "src/sim/batches/zone_special_polaris_holy.js:298",
  "src/sim/batches/zone_special_polaris_holy.js:366",
  "src/sim/batches/zone_special_polaris_holy.js:424",
  "src/sim/batches/zone_special_polaris_monster.js:91",
  "src/sim/batches/zone_special_polaris_monster.js:190",
  "src/sim/batches/zone_special_polaris_monster.js:247",
  "src/sim/batches/zone_special_polaris_monster.js:285",
  "src/sim/batches/zone_special_primus_moves.js:240",
  "src/sim/batches/zone_special_primus_moves.js:583",
  "src/sim/batches/zone_special_primus_phase.js:178",
  "src/sim/enemies/ink_bosses_hard.js:125",
  "src/sim/enemies/riftcrown.js:146",
  "src/sim/enemies/riftcrown.js:176",
  "src/sim/enemies/riftcrown.js:203",
  "src/sim/enemies/riftcrown.js:262"
 ],
 "enemy.summon": [
  "src/sim/batches/zone_despair_boss.js:144",
  "src/sim/batches/zone_despair_boss_hard.js:93",
  "src/sim/batches/zone_despair_enemies.js:50",
  "src/sim/batches/zone_despair_enemies.js:451",
  "src/sim/batches/zone_sky_boss.js:317",
  "src/sim/batches/zone_sky_enemies.js:284",
  "src/sim/batches/zone_snowmountain_boss.js:316",
  "src/sim/batches/zone_snowmountain_enemies.js:458",
  "src/sim/batches/zone_special_erebos.js:186",
  "src/sim/batches/zone_special_erebos_moves_b.js:106",
  "src/sim/batches/zone_special_light_moves.js:334",
  "src/sim/batches/zone_special_maw_moves_b.js:56",
  "src/sim/batches/zone_special_polaris_holy.js:452",
  "src/sim/batches/zone_special_polaris_kit.js:259",
  "src/sim/enemies/basic_enemies.js:278"
 ],
 "bomb.explode": [
  "src/sim/batches/zone_despair_boss.js:268",
  "src/sim/batches/zone_despair_boss_hard.js:127",
  "src/sim/batches/zone_despair_boss_hard.js:269",
  "src/sim/batches/zone_despair_enemies.js:56",
  "src/sim/batches/zone_despair_enemies.js:362",
  "src/sim/batches/zone_despair_enemies.js:430",
  "src/sim/skills/common_skills.js:35"
 ],
 "boss.blink": [
  "src/sim/batches/zone_despair_boss.js:351",
  "src/sim/enemies/riftcrown.js:113"
 ],
 "enemy.roarPulse": [
  "src/sim/batches/zone_despair_boss_hard.js:209"
 ],
 "enemy.action": [
  "src/sim/batches/zone_despair_enemies.js:75",
  "src/sim/enemies/common.js:194"
 ],
 "lava.shieldBreak": [
  "src/sim/batches/zone_lavaland_boss.js:65"
 ],
 "lava.breath": [
  "src/sim/batches/zone_lavaland_boss.js:238"
 ],
 "lava.shield": [
  "src/sim/batches/zone_lavaland_boss.js:273"
 ],
 "lava.roar": [
  "src/sim/batches/zone_lavaland_boss.js:441"
 ],
 "lava.ground": [
  "src/sim/batches/zone_lavaland_boss.js:495",
  "src/sim/batches/zone_lavaland_common.js:126"
 ],
 "lava.chain": [
  "src/sim/batches/zone_lavaland_enemies.js:67"
 ],
 "windTrail": [
  "src/sim/batches/zone_sky_boss.js:264",
  "src/sim/batches/zone_sky_enemies.js:199"
 ],
 "ink.zone": [
  "src/sim/batches/zone_sky_boss.js:337",
  "src/sim/batches/zone_snowmountain_boss.js:428",
  "src/sim/batches/zone_special_maw_moves.js:237",
  "src/sim/batches/zone_special_polaris_holy.js:342",
  "src/sim/batches/zone_special_polaris_monster.js:311",
  "src/sim/enemies/ink_enemies.js:70"
 ],
 "boss.roar": [
  "src/sim/batches/zone_snowmountain_boss.js:128"
 ],
 "boss.mark": [
  "src/sim/batches/zone_snowmountain_boss.js:178",
  "src/sim/batches/zone_special_erebos_moves_b.js:304",
  "src/sim/batches/zone_special_obliviax_charge.js:112",
  "src/sim/batches/zone_special_obliviax_moves.js:168",
  "src/sim/enemies/ink_bosses.js:432",
  "src/sim/enemies/riftcrown.js:130",
  "src/sim/enemies/riftcrown.js:296"
 ],
 "enemy.whirl": [
  "src/sim/batches/zone_snowmountain_boss.js:374"
 ],
 "enemy.whirlTick": [
  "src/sim/batches/zone_snowmountain_boss.js:382"
 ],
 "enemy.stalk": [
  "src/sim/batches/zone_snowmountain_enemies.js:347"
 ],
 "boss.sealStrike": [
  "src/sim/batches/zone_special_erebos.js:115",
  "src/sim/batches/zone_special_light_moves.js:259",
  "src/sim/batches/zone_special_maw_moves_b.js:275",
  "src/sim/batches/zone_special_polaris.js:202",
  "src/sim/batches/zone_special_polaris.js:259",
  "src/sim/batches/zone_special_polaris_holy.js:194",
  "src/sim/batches/zone_special_polaris_monster.js:151",
  "src/sim/batches/zone_special_polaris_monster.js:235",
  "src/sim/batches/zone_special_polaris_monster.js:255",
  "src/sim/batches/zone_special_primus_moves.js:381",
  "src/sim/batches/zone_special_primus_phase.js:116",
  "src/sim/enemies/ink_bosses.js:326"
 ],
 "boss.beam": [
  "src/sim/batches/zone_special_erebos_moves_b.js:61",
  "src/sim/enemies/riftcrown.js:192"
 ],
 "enemy.beamGrow": [
  "src/sim/batches/zone_special_erebos_moves_b.js:174"
 ],
 "boss.sweep": [
  "src/sim/batches/zone_special_light_moves.js:181",
  "src/sim/enemies/ink_bosses.js:236"
 ],
 "enemy.rage": [
  "src/sim/batches/zone_special_maw.js:110",
  "src/sim/batches/zone_special_maw_moves_b.js:188",
  "src/sim/batches/zone_special_polaris.js:149",
  "src/sim/batches/zone_special_polaris.js:204",
  "src/sim/batches/zone_special_polaris_monster.js:181",
  "src/sim/batches/zone_special_primus_phase.js:210",
  "src/sim/enemies/basic_enemies.js:336",
  "src/sim/enemies/ink_bosses.js:95"
 ],
 "enemy.interrupt": [
  "src/sim/batches/zone_special_obliviax_charge.js:66",
  "src/sim/enemies/common.js:111"
 ],
 "inkStrike.hit": [
  "src/sim/batches/zone_special_obliviax_moves.js:275",
  "src/sim/room_mods.js:103"
 ],
 "mirage.silenced": [
  "src/sim/batches/zone_special_polaris_monster.js:264",
  "src/sim/batches/zone_special_primus_moves.js:611",
  "src/sim/mirage_skin.js:327"
 ],
 "primusDoor.knock": [
  "src/sim/batches/zone_special_primus_door.js:20"
 ],
 "trioath.ending": [
  "src/sim/batches/zone_special_primus_ending.js:75",
  "src/sim/batches/zone_special_primus_ending.js:80",
  "src/sim/batches/zone_special_primus_ending.js:109",
  "src/sim/batches/zone_special_primus_ending.js:115",
  "src/sim/batches/zone_special_primus_ending.js:150",
  "src/sim/batches/zone_special_primus_ending.js:184"
 ],
 "beast.grab": [
  "src/sim/batches/zone_special_primus_moves.js:96",
  "src/sim/enemies/ink_enemies.js:377",
  "src/sim/enemies/ink_enemies.js:389"
 ],
 "hero.bossHeal": [
  "src/sim/boss_heal.js:20",
  "src/sim/boss_heal.js:21"
 ],
 "heal": [
  "src/sim/boss_heal.js:36",
  "src/sim/combat.js:298"
 ],
 "hero.death": [
  "src/sim/combat.js:257",
  "src/sim/knockout.js:37"
 ],
 "boss.partnerDown": [
  "src/sim/combat.js:269"
 ],
 "curse.zap": [
  "src/sim/curses.js:118"
 ],
 "curse.silence": [
  "src/sim/curses.js:126"
 ],
 "curse.anchorDrop": [
  "src/sim/curses.js:185"
 ],
 "curse.anchorSnap": [
  "src/sim/curses.js:193"
 ],
 "curse.smite": [
  "src/sim/curses.js:228"
 ],
 "curse.seal": [
  "src/sim/curses.js:247"
 ],
 "curse.sleepwalk": [
  "src/sim/curses.js:274"
 ],
 "camera.cue": [
  "src/sim/cutscene.js:47"
 ],
 "cutscene.start": [
  "src/sim/cutscene.js:63"
 ],
 "cutscene.vote": [
  "src/sim/cutscene.js:81"
 ],
 "cutscene.skip": [
  "src/sim/cutscene.js:94"
 ],
 "cutscene.end": [
  "src/sim/cutscene.js:99"
 ],
 "door.seal": [
  "src/sim/encounter.js:32",
  "src/sim/room_sections.js:53"
 ],
 "encounter.start": [
  "src/sim/encounter.js:33",
  "src/sim/room_sections.js:54",
  "src/sim/room_sections.js:64"
 ],
 "wave.start": [
  "src/sim/encounter.js:65"
 ],
 "miniboss.spawn": [
  "src/sim/encounter.js:90",
  "src/run/dev_tools.js:59"
 ],
 "exit.open": [
  "src/sim/encounter.js:122",
  "src/sim/tutorial.js:121"
 ],
 "boss.intro": [
  "src/sim/encounter.js:144",
  "src/sim/enemies/ink_bosses.js:59"
 ],
 "room.clear": [
  "src/sim/encounter.js:196"
 ],
 "door.open": [
  "src/sim/encounter.js:197",
  "src/sim/room_sections.js:88"
 ],
 "spawn": [
  "src/sim/enemies/common.js:61"
 ],
 "spawn.done": [
  "src/sim/enemies/index.js:32"
 ],
 "boss.phase": [
  "src/sim/enemies/ink_bosses.js:77"
 ],
 "boss.sealWave": [
  "src/sim/enemies/ink_bosses.js:322"
 ],
 "boss.blades": [
  "src/sim/enemies/ink_bosses.js:499"
 ],
 "enemy.rush": [
  "src/sim/enemies/ink_bosses_hard.js:131"
 ],
 "ink.spear": [
  "src/sim/enemies/ink_bosses_hard.js:247"
 ],
 "ink.volley": [
  "src/sim/enemies/ink_enemies.js:287"
 ],
 "beast.bite": [
  "src/sim/enemies/ink_enemies.js:381",
  "src/sim/enemies/ink_enemies.js:392"
 ],
 "boss.burst": [
  "src/sim/enemies/riftcrown.js:211"
 ],
 "chain": [
  "src/sim/essences.js:321"
 ],
 "hero.spawn": [
  "src/sim/hero.js:109"
 ],
 "hero.rebuild": [
  "src/sim/hero.js:160"
 ],
 "hunter.buff": [
  "src/sim/hunted.js:42"
 ],
 "hunter.welcome": [
  "src/sim/hunted.js:76"
 ],
 "hunter.welcomeDone": [
  "src/sim/hunted.js:94"
 ],
 "hero.down": [
  "src/sim/knockout.js:34"
 ],
 "hero.revive": [
  "src/sim/knockout.js:52"
 ],
 "soul.appear": [
  "src/sim/knockout.js:81"
 ],
 "soul.use": [
  "src/sim/knockout.js:92"
 ],
 "lucid.scales": [
  "src/sim/lucid_dreams.js:101"
 ],
 "lucid.lifeline": [
  "src/sim/lucid_dreams.js:135"
 ],
 "lucid.whispers": [
  "src/sim/lucid_dreams.js:178"
 ],
 "lucid.whispersAnger": [
  "src/sim/lucid_dreams.js:189"
 ],
 "lucid.levelUp": [
  "src/sim/lucid_dreams.js:227"
 ],
 "miniboss.bleed": [
  "src/sim/miniboss_effects.js:90"
 ],
 "miniboss.thornFly": [
  "src/sim/miniboss_effects.js:108"
 ],
 "telegraph.move": [
  "src/sim/miniboss_effects.js:130",
  "src/sim/miniboss_effects.js:172",
  "src/sim/miniboss_effects.js:271"
 ],
 "miniboss.cast": [
  "src/sim/miniboss_effects.js:149",
  "src/sim/miniboss_effects.js:158",
  "src/sim/miniboss_effects.js:200",
  "src/sim/miniboss_effects.js:247",
  "src/sim/miniboss_effects.js:276",
  "src/sim/miniboss_effects.js:282"
 ],
 "miniboss.zone": [
  "src/sim/miniboss_effects.js:181"
 ],
 "miniboss.orb": [
  "src/sim/miniboss_effects.js:223"
 ],
 "mirage.apply": [
  "src/sim/mirage_skin.js:114"
 ],
 "mirage.break": [
  "src/sim/mirage_skin.js:133"
 ],
 "mirage.missile": [
  "src/sim/mirage_skin.js:221"
 ],
 "mirage.charge": [
  "src/sim/mirage_skin.js:260"
 ],
 "mirage.stomp": [
  "src/sim/mirage_skin.js:276"
 ],
 "mirage.protect": [
  "src/sim/mirage_skin.js:295"
 ],
 "mirage.protectedHit": [
  "src/sim/mirage_skin.js:313"
 ],
 "mirage.heroStun": [
  "src/sim/mirage_skin.js:332"
 ],
 "mirage.shieldBreak": [
  "src/sim/mirage_skin.js:344"
 ],
 "mirage.delusional": [
  "src/sim/mirage_skin.js:366",
  "src/sim/mirage_skin.js:376"
 ],
 "mirage.delusionIgnored": [
  "src/sim/mirage_skin.js:370"
 ],
 "mirage.healReduced": [
  "src/sim/mirage_skin.js:402"
 ],
 "hero.oneShotSave": [
  "src/sim/one_shot_protection.js:29"
 ],
 "exp.gain": [
  "src/sim/progression.js:90"
 ],
 "hero.levelUp": [
  "src/sim/progression.js:117"
 ],
 "orb.expire": [
  "src/sim/progression.js:132"
 ],
 "orb.pickup": [
  "src/sim/progression.js:144"
 ],
 "projectile.spawn": [
  "src/sim/projectiles.js:31"
 ],
 "guidance.burst": [
  "src/sim/room_mods.js:30"
 ],
 "smallSoul.hit": [
  "src/sim/room_mods.js:146"
 ],
 "prop.break": [
  "src/sim/room_mods.js:173"
 ],
 "section.clear": [
  "src/sim/room_sections.js:87"
 ],
 "link.warp": [
  "src/sim/room_sections.js:169"
 ],
 "bomb.throw": [
  "src/sim/skills/common_skills.js:33"
 ],
 "wall.slam": [
  "src/sim/skills/common_skills.js:311"
 ],
 "thrust": [
  "src/sim/skills/common_skills.js:344",
  "src/sim/skills/fleche.js:100",
  "src/sim/skills/lunge.js:88"
 ],
 "spin.tick": [
  "src/sim/skills/common_skills.js:386"
 ],
 "spin.end": [
  "src/sim/skills/common_skills.js:399"
 ],
 "pip": [
  "src/sim/skills/passives.js:37",
  "src/sim/skills/passives.js:47",
  "src/sim/skills/passives.js:62",
  "src/sim/skills/passives.js:71"
 ],
 "marks.refill": [
  "src/sim/skills/passives.js:38"
 ],
 "mark": [
  "src/sim/skills/passives.js:87",
  "src/sim/skills/passives.js:105",
  "src/sim/skills/passives.js:116",
  "src/sim/skills/passives.js:122"
 ],
 "vanguard.finish": [
  "src/sim/skills/passives.js:98"
 ],
 "resolve.end": [
  "src/sim/skills/resolve.js:48"
 ],
 "parry": [
  "src/sim/skills/riposte.js:81"
 ],
 "tutorial.step": [
  "src/sim/tutorial.js:74",
  "src/run/tutorial_lessons.js:115"
 ],
 "tutorial.statue": [
  "src/sim/tutorial.js:80"
 ],
 "room.enter": [
  "src/sim/world.js:94"
 ],
 "rmm.curseLifted": [
  "src/run/run_events.js:104",
  "src/run/session.js:239",
  "src/run/session.js:1039"
 ],
 "coop.give": [
  "src/run/session.js:158"
 ],
 "loadout.denied": [
  "src/run/session.js:178",
  "src/run/session.js:206",
  "src/run/session.js:594",
  "src/run/session.js:728",
  "src/run/session.js:748",
  "src/run/session.js:1004"
 ],
 "loadout.change": [
  "src/run/session.js:373"
 ],
 "shrine.use": [
  "src/run/session.js:470",
  "src/run/session.js:485",
  "src/run/session.js:582"
 ],
 "item.drop": [
  "src/run/session.js:471",
  "src/run/session.js:500",
  "src/run/session.js:716",
  "src/run/session.js:734",
  "src/run/session.js:870",
  "src/run/session.js:882",
  "src/run/session.js:1012",
  "src/run/tutorial_lessons.js:157"
 ],
 "bossSoul.burst": [
  "src/run/session.js:472",
  "src/run/session.js:497",
  "src/run/session.js:871"
 ],
 "bossSoul.take": [
  "src/run/session.js:486"
 ],
 "exit.confirm": [
  "src/run/session.js:553"
 ],
 "dreamRift.confirm": [
  "src/run/session.js:558"
 ],
 "item.pickup": [
  "src/run/session.js:567"
 ],
 "well.hint": [
  "src/run/session.js:572",
  "src/run/session.js:616",
  "src/run/session.js:617"
 ],
 "guidance.use": [
  "src/run/session.js:592"
 ],
 "anitya.pray": [
  "src/run/session.js:600"
 ],
 "cat.pet": [
  "src/run/session.js:606"
 ],
 "smallSoul.gain": [
  "src/run/session.js:613"
 ],
 "item.sell": [
  "src/run/session.js:621"
 ],
 "item.dismantle": [
  "src/run/session.js:637"
 ],
 "travel.ready": [
  "src/run/session.js:655"
 ],
 "item.buy": [
  "src/run/session.js:736"
 ],
 "shop.refresh": [
  "src/run/session.js:747"
 ],
 "travel.propose": [
  "src/run/session.js:783"
 ],
 "travel.cancel": [
  "src/run/session.js:803"
 ],
 "travel.go": [
  "src/run/session.js:816"
 ],
 "chaos.appear": [
  "src/run/session.js:881"
 ],
 "shrine.appear": [
  "src/run/session.js:894",
  "src/run/tutorial_lessons.js:147",
  "src/run/tutorial_lessons.js:167"
 ],
 "dreamRift.appear": [
  "src/run/session.js:895"
 ],
 "tutorial.lessonDone": [
  "src/run/tutorial_lessons.js:98"
 ]
};

export const UI_SITES = {
 "hover": [
  "src/ui/dom.js:11",
  "src/ui/edit_panel.js:125",
  "src/ui/mates_panel.js:79"
 ],
 "equip": [
  "src/ui/edit_panel.js:113",
  "src/ui/star_board.js:102"
 ],
 "deny": [
  "src/ui/edit_panel.js:113",
  "src/ui/screen_select.js:155",
  "src/ui/star_board.js:99"
 ],
 "open": [
  "src/ui/lobby_help.js:43",
  "src/ui/screen_lobby.js:186",
  "src/ui/screen_lobby.js:219",
  "src/ui/screen_pause.js:33",
  "src/ui/screen_select.js:162"
 ],
 "click": [
  "src/ui/lobby_help.js:45",
  "src/ui/lobby_help.js:78",
  "src/ui/lucid_window.js:55",
  "src/ui/lucid_window.js:68",
  "src/ui/mates_panel.js:68",
  "src/ui/mates_panel.js:73",
  "src/ui/screen_codex.js:223",
  "src/ui/screen_codex.js:224",
  "src/ui/screen_codex.js:225",
  "src/ui/screen_codex.js:232",
  "src/ui/screen_lobby.js:80",
  "src/ui/screen_lobby.js:81",
  "src/ui/screen_lobby.js:82",
  "src/ui/screen_lobby.js:83",
  "src/ui/screen_lobby.js:85",
  "src/ui/screen_lobby.js:86",
  "src/ui/screen_lobby.js:87",
  "src/ui/screen_lobby.js:88",
  "src/ui/screen_lobby.js:187",
  "src/ui/screen_lobby.js:199",
  "src/ui/screen_lobby.js:220",
  "src/ui/screen_lobby.js:256",
  "src/ui/screen_map.js:167",
  "src/ui/screen_pause.js:37",
  "src/ui/screen_pause.js:42",
  "src/ui/screen_pause.js:51",
  "src/ui/screen_profile.js:115",
  "src/ui/screen_profile.js:116",
  "src/ui/screen_results.js:40",
  "src/ui/screen_results.js:41",
  "src/ui/screen_select.js:97",
  "src/ui/screen_select.js:108",
  "src/ui/screen_select.js:121",
  "src/ui/screen_select.js:122",
  "src/ui/screen_select.js:137",
  "src/ui/screen_select.js:147",
  "src/ui/screen_select.js:165",
  "src/ui/screen_title.js:27",
  "src/ui/screen_title.js:28",
  "src/ui/screen_title.js:29",
  "src/ui/screen_title.js:30"
 ],
 "close": [
  "src/ui/lobby_help.js:75",
  "src/ui/lucid_window.js:64",
  "src/ui/screen_codex.js:243",
  "src/ui/screen_lobby.js:262",
  "src/ui/screen_map.js:197",
  "src/ui/screen_pause.js:34",
  "src/ui/star_board.js:106"
 ],
 "start": [
  "src/ui/lobby_help.js:92",
  "src/ui/screen_lobby.js:223",
  "src/ui/screen_select.js:167"
 ]
};
