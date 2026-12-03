// 自動產生（node tools/audio/event_sites.mjs）：每個模擬事件在哪個檔案哪一行發出、每個介面音在哪裡呼叫。不要手改。
// 呼叫者：demos/audio_preview（事件對照分頁）、tests/audio_events.test.mjs（檢查有沒有過期）。
export const EVENT_SITES = {
 "telegraph": [
  "src/sim/areas.js:57",
  "src/sim/batches/heroes_more_b_yubar.js:223",
  "src/sim/batches/roommods_more.js:168",
  "src/sim/batches/zone_snowmountain_enemies.js:61",
  "src/sim/batches/zone_special_light_moves.js:116",
  "src/sim/curses.js:225",
  "src/sim/room_mods.js:74"
 ],
 "telegraph.cancel": [
  "src/sim/areas.js:71",
  "src/sim/areas.js:88",
  "src/sim/batches/heroes_more_b_yubar.js:237",
  "src/sim/batches/roommods_more.js:170",
  "src/sim/batches/zone_special_polaris_kit.js:258",
  "src/sim/curses.js:227",
  "src/sim/room_mods.js:76"
 ],
 "area.hit": [
  "src/sim/areas.js:91",
  "src/sim/batches/zone_darkcave_boss.js:89",
  "src/sim/batches/zone_despair_boss.js:273",
  "src/sim/batches/zone_lavaland_boss.js:302",
  "src/sim/batches/zone_lavaland_boss.js:384",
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
  "src/sim/batches/essences_common_rare_a.js:172",
  "src/sim/batches/essences_common_rare_a.js:193",
  "src/sim/batches/essences_common_rare_a.js:222",
  "src/sim/batches/essences_common_rare_a.js:237",
  "src/sim/batches/essences_common_rare_a.js:257",
  "src/sim/batches/essences_common_rare_a.js:272",
  "src/sim/batches/essences_common_rare_a.js:289",
  "src/sim/batches/essences_common_rare_a.js:306",
  "src/sim/batches/essences_common_rare_b.js:24",
  "src/sim/batches/essences_common_rare_b.js:46",
  "src/sim/batches/essences_common_rare_b.js:76",
  "src/sim/batches/essences_common_rare_b.js:88",
  "src/sim/batches/essences_common_rare_b.js:107",
  "src/sim/batches/essences_common_rare_b.js:124",
  "src/sim/batches/essences_common_rare_b.js:138",
  "src/sim/batches/essences_common_rare_b.js:153",
  "src/sim/batches/essences_common_rare_b.js:183",
  "src/sim/batches/essences_common_rare_b.js:214",
  "src/sim/batches/essences_common_rare_b.js:231",
  "src/sim/batches/essences_common_rare_b.js:247",
  "src/sim/batches/essences_common_rare_b.js:293",
  "src/sim/batches/essences_common_rare_b.js:303",
  "src/sim/batches/essences_epic_legendary.js:46",
  "src/sim/batches/essences_epic_legendary.js:66",
  "src/sim/batches/essences_epic_legendary.js:87",
  "src/sim/batches/essences_epic_legendary.js:97",
  "src/sim/batches/essences_epic_legendary.js:109",
  "src/sim/batches/essences_epic_legendary.js:142",
  "src/sim/batches/essences_epic_legendary.js:164",
  "src/sim/batches/essences_epic_legendary.js:185",
  "src/sim/batches/essences_epic_legendary.js:223",
  "src/sim/batches/essences_epic_legendary.js:246",
  "src/sim/batches/essences_epic_legendary.js:287",
  "src/sim/batches/essences_epic_legendary.js:319",
  "src/sim/batches/essences_epic_legendary.js:353",
  "src/sim/batches/essences_epic_legendary.js:366",
  "src/sim/batches/essences_epic_legendary.js:382",
  "src/sim/batches/essences_epic_legendary.js:431",
  "src/sim/batches/essences_epic_legendary.js:447",
  "src/sim/batches/essences_epic_legendary.js:470",
  "src/sim/batches/essences_epic_legendary.js:488",
  "src/sim/batches/essences_epic_legendary.js:506",
  "src/sim/batches/essences_epic_legendary.js:539",
  "src/sim/batches/essences_epic_legendary.js:562",
  "src/sim/batches/essences_epic_legendary.js:578",
  "src/sim/batches/essences_epic_legendary.js:600",
  "src/sim/batches/essences_epic_legendary.js:630",
  "src/sim/batches/essences_epic_legendary.js:653",
  "src/sim/batches/essences_epic_legendary.js:673",
  "src/sim/batches/essences_epic_legendary.js:684",
  "src/sim/batches/essences_epic_legendary.js:693",
  "src/sim/batches/essences_epic_legendary.js:723",
  "src/sim/batches/essences_epic_legendary.js:738",
  "src/sim/batches/essences_epic_legendary.js:756",
  "src/sim/batches/essences_epic_legendary.js:775",
  "src/sim/batches/essences_epic_legendary.js:819",
  "src/sim/batches/essences_epic_legendary.js:841",
  "src/sim/batches/essences_epic_legendary.js:884",
  "src/sim/batches/essences_epic_legendary.js:911",
  "src/sim/batches/essences_epic_legendary.js:930",
  "src/sim/batches/essences_epic_legendary.js:957",
  "src/sim/batches/essences_epic_legendary.js:1000",
  "src/sim/batches/essences_epic_legendary.js:1016",
  "src/sim/batches/essences_epic_legendary.js:1046",
  "src/sim/essences.js:97",
  "src/sim/essences.js:120",
  "src/sim/essences.js:145",
  "src/sim/essences.js:158",
  "src/sim/essences.js:170",
  "src/sim/essences.js:228",
  "src/sim/essences.js:258"
 ],
 "gold.gain": [
  "src/sim/batches/essences_common_rare_a.js:142",
  "src/sim/batches/essences_common_rare_b.js:277",
  "src/sim/batches/memories_epic_legendary_a.js:483",
  "src/sim/batches/stars_more.js:153",
  "src/sim/batches/stars_more.js:201",
  "src/sim/batches/stars_more_skill.js:158",
  "src/sim/progression.js:65"
 ],
 "status": [
  "src/sim/batches/essences_common_rare_b.js:122",
  "src/sim/batches/essences_epic_legendary.js:566",
  "src/sim/batches/heroes_more_nachia.js:60",
  "src/sim/batches/heroes_more_nachia.js:104",
  "src/sim/batches/heroes_more_nachia.js:359",
  "src/sim/batches/memories_common_rare_a_common.js:275",
  "src/sim/batches/memories_common_rare_a_common.js:281",
  "src/sim/batches/memories_epic_legendary_b.js:45",
  "src/sim/batches/memories_epic_legendary_b.js:46",
  "src/sim/batches/stars_more.js:427",
  "src/sim/batches/stars_more.js:431",
  "src/sim/batches/stars_more_skill.js:191",
  "src/sim/batches/zone_despair_kit.js:96",
  "src/sim/batches/zone_special_polaris.js:275",
  "src/sim/batches/zone_special_polaris_holy.js:149",
  "src/sim/batches/zone_special_polaris_kit.js:185",
  "src/sim/batches/zone_special_polaris_kit.js:196",
  "src/sim/batches/zone_special_polaris_kit.js:216",
  "src/sim/batches/zone_special_polaris_kit.js:220",
  "src/sim/batches/zone_special_polaris_kit.js:224",
  "src/sim/batches/zone_special_polaris_kit.js:273",
  "src/sim/batches/zone_special_primus_door.js:38",
  "src/sim/batches/zone_special_primus_ending.js:53",
  "src/sim/batches/zone_special_primus_ending.js:94",
  "src/sim/mirage_skin.js:293",
  "src/sim/mirage_skin.js:300",
  "src/sim/mirage_skin.js:374",
  "src/sim/skills/common_skills.js:219",
  "src/sim/skills/common_skills.js:224",
  "src/sim/statuses.js:41",
  "src/sim/statuses.js:57",
  "src/sim/statuses.js:115"
 ],
 "shield": [
  "src/sim/batches/essences_common_rare_kit.js:78",
  "src/sim/batches/essences_epic_legendary.js:885",
  "src/sim/batches/zone_sky_boss.js:114",
  "src/sim/batches/zone_sky_boss_hard.js:208",
  "src/sim/batches/zone_special_obliviax_charge.js:57",
  "src/sim/combat.js:288"
 ],
 "orb.drop": [
  "src/sim/batches/essences_epic_legendary.js:461",
  "src/sim/progression.js:82"
 ],
 "hit": [
  "src/sim/batches/essences_epic_legendary_kit.js:125",
  "src/sim/batches/essences_epic_legendary_kit.js:166",
  "src/sim/batches/memories_epic_legendary_a.js:338",
  "src/sim/combat.js:158"
 ],
 "dodge": [
  "src/sim/batches/heroes_more_b_extra.js:68",
  "src/sim/batches/heroes_more_b_util.js:160",
  "src/sim/skills/dodge_dash.js:43"
 ],
 "swing": [
  "src/sim/batches/heroes_more_b_extra.js:282",
  "src/sim/batches/heroes_more_b_vesper.js:35",
  "src/sim/skills/melee_basic.js:56"
 ],
 "swing.resolve": [
  "src/sim/batches/heroes_more_b_vesper.js:72",
  "src/sim/skills/melee_basic.js:88"
 ],
 "projectile.end": [
  "src/sim/batches/heroes_more_b_yubar.js:30",
  "src/sim/batches/zone_darkcave_boss.js:538",
  "src/sim/batches/zone_special_maw_kit.js:120",
  "src/sim/miniboss_effects.js:62",
  "src/sim/projectiles.js:36"
 ],
 "shot": [
  "src/sim/batches/heroes_more_bismuth.js:81",
  "src/sim/skills/ranged_basic.js:76"
 ],
 "hero.pay": [
  "src/sim/batches/heroes_more_common.js:120"
 ],
 "summon.spawn": [
  "src/sim/batches/heroes_more_summons.js:53"
 ],
 "cast": [
  "src/sim/batches/memories_common_rare_a_common.js:32",
  "src/sim/batches/memories_common_rare_a_common.js:80",
  "src/sim/batches/memories_common_rare_a_common.js:130",
  "src/sim/batches/memories_common_rare_a_common.js:301",
  "src/sim/batches/memories_common_rare_a_common.js:333",
  "src/sim/batches/memories_common_rare_a_rare.js:99",
  "src/sim/batches/memories_common_rare_a_rare.js:165",
  "src/sim/batches/memories_common_rare_a_rare.js:331",
  "src/sim/batches/memories_common_rare_a_rare.js:411",
  "src/sim/batches/memories_common_rare_a_rare.js:435",
  "src/sim/batches/memories_common_rare_a_rare.js:497",
  "src/sim/batches/memories_epic_legendary_a.js:307",
  "src/sim/batches/memories_epic_legendary_a.js:355",
  "src/sim/batches/memories_epic_legendary_a.js:403",
  "src/sim/batches/memories_epic_legendary_a.js:443",
  "src/sim/batches/memories_epic_legendary_a.js:495",
  "src/sim/batches/memories_epic_legendary_b.js:32",
  "src/sim/batches/memories_epic_legendary_b.js:182",
  "src/sim/batches/memories_epic_legendary_b.js:247",
  "src/sim/batches/memories_epic_legendary_b.js:389",
  "src/sim/batches/memories_epic_legendary_b.js:410",
  "src/sim/batches/memories_rare_b_legendary.js:44",
  "src/sim/batches/memories_rare_b_legendary.js:231",
  "src/sim/batches/memories_rare_b_legendary.js:336",
  "src/sim/batches/memories_rare_b_legendary.js:381",
  "src/sim/batches/memories_rare_b_legendary.js:448",
  "src/sim/batches/memories_rare_b_rare.js:34",
  "src/sim/batches/memories_rare_b_rare.js:177",
  "src/sim/batches/memories_rare_b_rare.js:320",
  "src/sim/batches/memories_rare_b_rare.js:342",
  "src/sim/batches/memories_rare_b_rare.js:397",
  "src/sim/skills/common_skills.js:26",
  "src/sim/skills/common_skills.js:94",
  "src/sim/skills/common_skills.js:197",
  "src/sim/skills/common_skills.js:258",
  "src/sim/skills/common_skills.js:284",
  "src/sim/skills/common_skills.js:330",
  "src/sim/skills/common_skills.js:363",
  "src/sim/skills/fleche.js:46",
  "src/sim/skills/lunge.js:31",
  "src/sim/skills/resolve.js:72",
  "src/sim/skills/riposte.js:30",
  "src/sim/skills/skill_kit.js:31"
 ],
 "gold.spend": [
  "src/sim/batches/memories_rare_b_legendary.js:139"
 ],
 "dust.gain": [
  "src/sim/batches/memories_rare_b_legendary.js:561",
  "src/sim/batches/roommods_more.js:64",
  "src/sim/batches/stars_more.js:161",
  "src/sim/batches/zone_special_primus_ending.js:46",
  "src/sim/lucid_dreams.js:238",
  "src/sim/progression.js:69"
 ],
 "block": [
  "src/sim/batches/memories_rare_b_rare.js:204",
  "src/sim/batches/zone_despair_boss.js:175",
  "src/sim/batches/zone_snowmountain_enemies.js:426",
  "src/sim/skills/riposte.js:46"
 ],
 "death": [
  "src/sim/batches/roommods_more.js:78",
  "src/sim/combat.js:226"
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
  "src/sim/batches/stars_more.js:273"
 ],
 "skill.fx": [
  "src/sim/batches/stars_more_skill.js:125",
  "src/sim/skills/skill_kit.js:25"
 ],
 "enemy.dash": [
  "src/sim/batches/zone_darkcave.js:43",
  "src/sim/batches/zone_despair_boss.js:304",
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
  "src/sim/enemies/ink_enemies.js:110",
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
  "src/sim/batches/zone_despair_boss.js:79",
  "src/sim/batches/zone_despair_boss.js:246",
  "src/sim/batches/zone_despair_boss.js:383",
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
  "src/sim/batches/zone_lavaland_boss.js:258",
  "src/sim/batches/zone_lavaland_boss.js:344",
  "src/sim/batches/zone_lavaland_boss.js:436",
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
  "src/sim/batches/zone_special_polaris_holy.js:96",
  "src/sim/batches/zone_special_primus_moves.js:170",
  "src/sim/enemies/ink_bosses.js:119",
  "src/sim/enemies/ink_bosses_hard.js:25",
  "src/sim/enemies/ink_enemies.js:191",
  "src/sim/room_sections.js:156"
 ],
 "enemy.camo": [
  "src/sim/batches/zone_darkcave.js:361"
 ],
 "boss.ultimate": [
  "src/sim/batches/zone_darkcave_boss.js:343",
  "src/sim/batches/zone_darkcave_boss.js:403",
  "src/sim/batches/zone_despair_boss.js:159",
  "src/sim/batches/zone_despair_boss.js:197",
  "src/sim/batches/zone_despair_boss.js:321",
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
  "src/sim/batches/zone_despair_boss.js:79",
  "src/sim/batches/zone_despair_kit.js:71",
  "src/sim/batches/zone_lavaland_boss.js:180",
  "src/sim/batches/zone_snowmountain_boss.js:153",
  "src/sim/batches/zone_special_erebos_moves.js:229",
  "src/sim/batches/zone_special_maw_moves_b.js:303",
  "src/sim/batches/zone_special_polaris_monster.js:65",
  "src/sim/batches/zone_special_primus_moves.js:43",
  "src/sim/enemies/ink_bosses.js:488"
 ],
 "boss.land": [
  "src/sim/batches/zone_despair_boss.js:87",
  "src/sim/batches/zone_despair_boss.js:127",
  "src/sim/batches/zone_despair_boss.js:226",
  "src/sim/batches/zone_despair_boss.js:272",
  "src/sim/batches/zone_despair_boss.js:379",
  "src/sim/batches/zone_despair_boss_hard.js:49",
  "src/sim/batches/zone_despair_boss_hard.js:265",
  "src/sim/batches/zone_lavaland_boss.js:63",
  "src/sim/batches/zone_lavaland_boss.js:206",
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
  "src/sim/batches/zone_special_primus_moves.js:125",
  "src/sim/batches/zone_special_primus_moves.js:139",
  "src/sim/batches/zone_special_primus_moves.js:624",
  "src/sim/enemies/ink_bosses.js:490",
  "src/sim/enemies/riftcrown.js:313"
 ],
 "boss.charge": [
  "src/sim/batches/zone_despair_boss.js:123",
  "src/sim/batches/zone_despair_boss.js:197",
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
  "src/sim/batches/zone_special_polaris_holy.js:111",
  "src/sim/batches/zone_special_polaris_holy.js:147",
  "src/sim/batches/zone_special_polaris_holy.js:166",
  "src/sim/batches/zone_special_polaris_holy.js:297",
  "src/sim/batches/zone_special_polaris_holy.js:365",
  "src/sim/batches/zone_special_polaris_holy.js:423",
  "src/sim/batches/zone_special_polaris_monster.js:91",
  "src/sim/batches/zone_special_polaris_monster.js:190",
  "src/sim/batches/zone_special_polaris_monster.js:247",
  "src/sim/batches/zone_special_polaris_monster.js:285",
  "src/sim/batches/zone_special_primus_moves.js:239",
  "src/sim/batches/zone_special_primus_moves.js:582",
  "src/sim/batches/zone_special_primus_phase.js:178",
  "src/sim/enemies/ink_bosses_hard.js:125",
  "src/sim/enemies/riftcrown.js:146",
  "src/sim/enemies/riftcrown.js:176",
  "src/sim/enemies/riftcrown.js:203",
  "src/sim/enemies/riftcrown.js:262"
 ],
 "enemy.summon": [
  "src/sim/batches/zone_despair_boss.js:143",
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
  "src/sim/batches/zone_special_polaris_holy.js:451",
  "src/sim/batches/zone_special_polaris_kit.js:259",
  "src/sim/enemies/basic_enemies.js:278"
 ],
 "bomb.explode": [
  "src/sim/batches/zone_despair_boss.js:267",
  "src/sim/batches/zone_despair_boss_hard.js:127",
  "src/sim/batches/zone_despair_boss_hard.js:269",
  "src/sim/batches/zone_despair_enemies.js:56",
  "src/sim/batches/zone_despair_enemies.js:362",
  "src/sim/batches/zone_despair_enemies.js:430",
  "src/sim/skills/common_skills.js:35"
 ],
 "boss.blink": [
  "src/sim/batches/zone_despair_boss.js:350",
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
  "src/sim/batches/zone_lavaland_boss.js:64"
 ],
 "lava.breath": [
  "src/sim/batches/zone_lavaland_boss.js:237"
 ],
 "lava.shield": [
  "src/sim/batches/zone_lavaland_boss.js:272"
 ],
 "lava.roar": [
  "src/sim/batches/zone_lavaland_boss.js:440"
 ],
 "lava.ground": [
  "src/sim/batches/zone_lavaland_boss.js:494",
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
  "src/sim/batches/zone_special_polaris_holy.js:341",
  "src/sim/batches/zone_special_polaris_monster.js:311",
  "src/sim/enemies/ink_enemies.js:69"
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
  "src/sim/batches/zone_special_polaris_holy.js:193",
  "src/sim/batches/zone_special_polaris_monster.js:151",
  "src/sim/batches/zone_special_polaris_monster.js:235",
  "src/sim/batches/zone_special_polaris_monster.js:255",
  "src/sim/batches/zone_special_primus_moves.js:380",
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
  "src/sim/room_mods.js:77"
 ],
 "mirage.silenced": [
  "src/sim/batches/zone_special_polaris_monster.js:264",
  "src/sim/batches/zone_special_primus_moves.js:610",
  "src/sim/mirage_skin.js:326"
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
  "src/sim/batches/zone_special_primus_moves.js:95",
  "src/sim/enemies/ink_enemies.js:376",
  "src/sim/enemies/ink_enemies.js:388"
 ],
 "hero.bossHeal": [
  "src/sim/boss_heal.js:20",
  "src/sim/boss_heal.js:21"
 ],
 "heal": [
  "src/sim/boss_heal.js:36",
  "src/sim/combat.js:275"
 ],
 "hero.death": [
  "src/sim/combat.js:234",
  "src/sim/knockout.js:37"
 ],
 "boss.partnerDown": [
  "src/sim/combat.js:246"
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
  "src/run/dev_tools.js:58"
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
  "src/sim/enemies/ink_enemies.js:286"
 ],
 "beast.bite": [
  "src/sim/enemies/ink_enemies.js:380",
  "src/sim/enemies/ink_enemies.js:391"
 ],
 "boss.burst": [
  "src/sim/enemies/riftcrown.js:211"
 ],
 "chain": [
  "src/sim/essences.js:297"
 ],
 "hero.spawn": [
  "src/sim/hero.js:109"
 ],
 "hero.rebuild": [
  "src/sim/hero.js:159"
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
  "src/sim/miniboss_effects.js:89"
 ],
 "miniboss.thornFly": [
  "src/sim/miniboss_effects.js:107"
 ],
 "telegraph.move": [
  "src/sim/miniboss_effects.js:129",
  "src/sim/miniboss_effects.js:171",
  "src/sim/miniboss_effects.js:270"
 ],
 "miniboss.cast": [
  "src/sim/miniboss_effects.js:148",
  "src/sim/miniboss_effects.js:157",
  "src/sim/miniboss_effects.js:199",
  "src/sim/miniboss_effects.js:246",
  "src/sim/miniboss_effects.js:275",
  "src/sim/miniboss_effects.js:281"
 ],
 "miniboss.zone": [
  "src/sim/miniboss_effects.js:180"
 ],
 "miniboss.orb": [
  "src/sim/miniboss_effects.js:222"
 ],
 "mirage.apply": [
  "src/sim/mirage_skin.js:113"
 ],
 "mirage.break": [
  "src/sim/mirage_skin.js:132"
 ],
 "mirage.missile": [
  "src/sim/mirage_skin.js:220"
 ],
 "mirage.charge": [
  "src/sim/mirage_skin.js:259"
 ],
 "mirage.stomp": [
  "src/sim/mirage_skin.js:275"
 ],
 "mirage.protect": [
  "src/sim/mirage_skin.js:294"
 ],
 "mirage.protectedHit": [
  "src/sim/mirage_skin.js:312"
 ],
 "mirage.heroStun": [
  "src/sim/mirage_skin.js:331"
 ],
 "mirage.shieldBreak": [
  "src/sim/mirage_skin.js:343"
 ],
 "mirage.delusional": [
  "src/sim/mirage_skin.js:365",
  "src/sim/mirage_skin.js:375"
 ],
 "mirage.delusionIgnored": [
  "src/sim/mirage_skin.js:369"
 ],
 "mirage.healReduced": [
  "src/sim/mirage_skin.js:401"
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
  "src/sim/projectiles.js:30"
 ],
 "smallSoul.hit": [
  "src/sim/room_mods.js:120"
 ],
 "prop.break": [
  "src/sim/room_mods.js:147"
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
  "src/sim/skills/fleche.js:76",
  "src/sim/skills/lunge.js:77"
 ],
 "spin.tick": [
  "src/sim/skills/common_skills.js:383"
 ],
 "spin.end": [
  "src/sim/skills/common_skills.js:396"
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
  "src/run/run_events.js:93",
  "src/run/session.js:233",
  "src/run/session.js:989"
 ],
 "coop.give": [
  "src/run/session.js:155"
 ],
 "loadout.denied": [
  "src/run/session.js:172",
  "src/run/session.js:200",
  "src/run/session.js:570",
  "src/run/session.js:577",
  "src/run/session.js:954"
 ],
 "loadout.change": [
  "src/run/session.js:361"
 ],
 "shrine.use": [
  "src/run/session.js:451",
  "src/run/session.js:466",
  "src/run/session.js:563"
 ],
 "item.drop": [
  "src/run/session.js:452",
  "src/run/session.js:481",
  "src/run/session.js:569",
  "src/run/session.js:704",
  "src/run/session.js:825",
  "src/run/session.js:837",
  "src/run/session.js:962",
  "src/run/tutorial_lessons.js:157"
 ],
 "bossSoul.burst": [
  "src/run/session.js:453",
  "src/run/session.js:478",
  "src/run/session.js:826"
 ],
 "bossSoul.take": [
  "src/run/session.js:467"
 ],
 "exit.confirm": [
  "src/run/session.js:534"
 ],
 "dreamRift.confirm": [
  "src/run/session.js:539"
 ],
 "item.pickup": [
  "src/run/session.js:548"
 ],
 "well.hint": [
  "src/run/session.js:553",
  "src/run/session.js:599",
  "src/run/session.js:600"
 ],
 "guidance.use": [
  "src/run/session.js:576"
 ],
 "anitya.pray": [
  "src/run/session.js:583"
 ],
 "cat.pet": [
  "src/run/session.js:589"
 ],
 "smallSoul.gain": [
  "src/run/session.js:596"
 ],
 "shop.refresh": [
  "src/run/session.js:604"
 ],
 "item.sell": [
  "src/run/session.js:610"
 ],
 "item.dismantle": [
  "src/run/session.js:625"
 ],
 "travel.ready": [
  "src/run/session.js:643"
 ],
 "travel.propose": [
  "src/run/session.js:738"
 ],
 "travel.cancel": [
  "src/run/session.js:758"
 ],
 "travel.go": [
  "src/run/session.js:771"
 ],
 "chaos.appear": [
  "src/run/session.js:836"
 ],
 "shrine.appear": [
  "src/run/session.js:849",
  "src/run/tutorial_lessons.js:147",
  "src/run/tutorial_lessons.js:167"
 ],
 "dreamRift.appear": [
  "src/run/session.js:850"
 ],
 "tutorial.lessonDone": [
  "src/run/tutorial_lessons.js:98"
 ]
};

export const UI_SITES = {
 "hover": [
  "src/ui/dom.js:11",
  "src/ui/edit_panel.js:117",
  "src/ui/mates_panel.js:79"
 ],
 "equip": [
  "src/ui/edit_panel.js:105",
  "src/ui/star_board.js:91"
 ],
 "deny": [
  "src/ui/edit_panel.js:105",
  "src/ui/star_board.js:88"
 ],
 "open": [
  "src/ui/lobby_help.js:40",
  "src/ui/screen_lobby.js:181",
  "src/ui/screen_lobby.js:214",
  "src/ui/screen_pause.js:30",
  "src/ui/screen_select.js:133"
 ],
 "click": [
  "src/ui/lobby_help.js:42",
  "src/ui/lobby_help.js:75",
  "src/ui/lucid_window.js:55",
  "src/ui/lucid_window.js:68",
  "src/ui/mates_panel.js:68",
  "src/ui/mates_panel.js:73",
  "src/ui/screen_codex.js:223",
  "src/ui/screen_codex.js:224",
  "src/ui/screen_codex.js:225",
  "src/ui/screen_codex.js:232",
  "src/ui/screen_lobby.js:79",
  "src/ui/screen_lobby.js:80",
  "src/ui/screen_lobby.js:81",
  "src/ui/screen_lobby.js:82",
  "src/ui/screen_lobby.js:84",
  "src/ui/screen_lobby.js:85",
  "src/ui/screen_lobby.js:86",
  "src/ui/screen_lobby.js:87",
  "src/ui/screen_lobby.js:182",
  "src/ui/screen_lobby.js:194",
  "src/ui/screen_lobby.js:215",
  "src/ui/screen_lobby.js:244",
  "src/ui/screen_map.js:167",
  "src/ui/screen_pause.js:34",
  "src/ui/screen_pause.js:43",
  "src/ui/screen_results.js:40",
  "src/ui/screen_results.js:41",
  "src/ui/screen_select.js:91",
  "src/ui/screen_select.js:102",
  "src/ui/screen_select.js:117",
  "src/ui/screen_select.js:127",
  "src/ui/screen_select.js:137",
  "src/ui/screen_title.js:26",
  "src/ui/screen_title.js:27",
  "src/ui/screen_title.js:28"
 ],
 "close": [
  "src/ui/lobby_help.js:72",
  "src/ui/lucid_window.js:64",
  "src/ui/screen_codex.js:243",
  "src/ui/screen_lobby.js:250",
  "src/ui/screen_map.js:197",
  "src/ui/screen_pause.js:31",
  "src/ui/star_board.js:95"
 ],
 "start": [
  "src/ui/lobby_help.js:89",
  "src/ui/screen_lobby.js:218",
  "src/ui/screen_select.js:139"
 ]
};
