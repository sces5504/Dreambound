// 清醒夢（規格 LucidDream_*.cs＋official_parameter_overrides.json；資料 src/content/batches/lucid_dreams.js、
// 房內 src/sim/lucid_dreams.js、一局層 src/run/lucid_run.js、大廳 src/ui/lucid_window.js）。
import { createContent } from "../src/content/index.js";
import { LUCID_DREAMS, LUCID_BY_ID } from "../src/content/batches/lucid_dreams.js";
import { t as tr } from "../src/content/locale.js";
import { createWorld, stepWorld } from "../src/sim/world.js";
import { dealDamage, heal, addShield } from "../src/sim/combat.js";
import { applyStatus } from "../src/sim/statuses.js";
import { createEnemy, cdTicks } from "../src/sim/enemies/common.js";
import { spawnArea } from "../src/sim/areas.js";
import { applyMirageSkin } from "../src/sim/mirage_skin.js";
import { cooldownMultiplier, cutCooldown } from "../src/sim/skills/skill_common.js";
import { predictionStrength } from "../src/sim/enemies/ink_enemies.js";
import { dropRegenOrb } from "../src/sim/progression.js";
import { applyRunEffects } from "../src/sim/batches/roommods_more.js";
import { newRun, heroSetupOf, heroMaxHp, advanceZone, roomSetup } from "../src/run/run.js";
import { lucidRoomConfig, validLucid, killTimePerMonster, marshChoices } from "../src/run/lucid_run.js";
import { useRoomProp } from "../src/run/room_props.js";
import { applyMarshChoice } from "../src/run/lucid_run.js";
import { createSession } from "../src/run/session.js";
import { createMemoryStorage } from "../src/run/save.js";
import { createRng } from "../src/sim/rng.js";
import { lucidInfo, marshChoiceText } from "../src/ui/run_badges.js";
import { autopilot } from "../src/bot/autopilot.js";

const content = createContent();
const idle = (o = {}) => ({ mx: 0, my: 0, ax: 20, ay: 10, attack: false, q: false, w: false, e: false, r: false, dodge: false, interact: false, dismantle: false, ...o });
const L = (...keys) => keys.map((k) => `lucid.${k}`);
const applyMarshChoiceT = (run, prop) => applyMarshChoice(content, run, prop);

/** 沒有遭遇的房間，勾了這些清醒夢。cfg：lucidRoomConfig 的覆寫（fresh、fishScales…）。 */
function arena(keys, cfg = {}, { heroId = "hero.verdedge", mirage = null } = {}) {
  const run = newRun(content, { seed: 1, heroId, lucidDreams: L(...keys) });
  const setup = heroSetupOf(run, null);
  const w = createWorld({
    content, roomId: "room.grove_crossing", roomSeed: 3, nodeType: "combat", encounter: { kind: "none", scale: { hp: 1, damage: 1 } }, heroSetup: setup, mirage,
    lucid: { ...lucidRoomConfig(content, run, run.map.nodes[1], false), ...cfg },
  });
  applyRunEffects(w, w.hero, setup.runFx, w.hero.hp);
  return { w, run };
}
function enemy(w, id = "enemy.bristlefoot", x = 30, y = 20, stun = true) {
  const e = createEnemy(w, id, x, y);
  e.spawning = false;
  if (stun) { e.unstoppable = false; applyStatus(w, e, "stun", { duration: 9999 }); }
  return e;
}
const hitHero = (w, src, base = 100, o = {}) => { w.hero.invulnUntil = 0; const r = dealDamage(w, { source: src, target: w.hero, base, type: "true", ...o }); if (o.refill !== false) w.hero.hp = w.hero.maxHp; return r; };

export default {
  "資料：15 種（規格 _availableLucidDreams）、善惡混沌照 assets、數值照覆寫；名稱說明齊全"(t) {
    t.eq(LUCID_DREAMS.length, 15);
    t.eq(LUCID_DREAMS.map((d) => d.spec).sort(), ["LucidDream_BlandStarSoup", "LucidDream_BonVoyage", "LucidDream_EmbraceMortality", "LucidDream_FalseLifeline", "LucidDream_FishScales", "LucidDream_GrievousWounds", "LucidDream_HarmlessWhispers", "LucidDream_KindArmadillo", "LucidDream_MadLife", "LucidDream_MarshOfDestiny", "LucidDream_Overpopulation", "LucidDream_PrudentJellyfish", "LucidDream_SparklingDreamFlask", "LucidDream_TheDarkestUrge", "LucidDream_WILD"]);
    const byType = (type) => LUCID_DREAMS.filter((d) => d.type === type).map((d) => d.key).sort();
    t.eq(byType("good"), ["bland_star_soup", "bon_voyage", "false_lifeline", "kind_armadillo"]);
    t.eq(byType("evil"), ["fish_scales", "grievous_wounds", "mad_life", "marsh_of_destiny", "overpopulation", "prudent_jellyfish"]);
    t.eq(byType("chaotic"), ["darkest_urge", "embrace_mortality", "harmless_whispers", "sparkling_dream_flask", "wild"]);
    const p = (k) => LUCID_BY_ID[`lucid.${k}`].params;
    t.eq([p("prudent_jellyfish").hasteFloor, p("prudent_jellyfish").levelFloor, p("prudent_jellyfish").reductionStrength], [0.5, 0.5, 0.5], "覆寫值（不是 C# 預設 0.4/0.4/0.6）");
    t.eq([p("fish_scales").meleeMultiplier, p("fish_scales").guidanceRestore, p("fish_scales").blessedGuidanceRestore], [0.7, 0.2, 0.6]);
    t.eq([p("embrace_mortality").damageAmp, p("overpopulation").popMultiplier, p("false_lifeline").missingHealthHealRatio], [1, 1.5, 0.25]);
    for (const d of LUCID_DREAMS) {
      const info = lucidInfo(d.id);
      t.ok(tr(d.nameKey) !== d.nameKey && !/[{}]/.test(info.desc), `${d.key}：${info.desc}`);
    }
  },

  "開局：沒選＝run 沒有任何清醒夢欄位（存檔與重播不變）；有選＝去重複、照規格順序、存檔讀檔保留"(t) {
    const plain = newRun(content, { seed: 9, heroId: "hero.verdedge" });
    t.eq(JSON.stringify(newRun(content, { seed: 9, heroId: "hero.verdedge", lucidDreams: [] })), JSON.stringify(plain), "空陣列＝沒選");
    t.ok(!("lucidDreams" in plain) && !("lucidState" in plain));
    t.eq(validLucid(["lucid.wild", "x", "lucid.bon_voyage", "lucid.wild"]), ["lucid.bon_voyage", "lucid.wild"]);
    const storage = createMemoryStorage();
    const s = createSession({ content, storage });
    s.newRun({ seed: 9, heroId: "hero.verdedge", lucidDreams: L("wild", "fish_scales") });
    const again = createSession({ content, storage });
    t.ok(again.continueRun().ok);
    t.eq(again.run.lucidDreams, L("fish_scales", "wild"));
  },

  "淡星湯：怪物的傷害不帶元素（英雄的照舊）"(t) {
    const { w } = arena(["bland_star_soup"]);
    const e = enemy(w);
    w.eventLog = [];
    hitHero(w, e, 10, { element: "fire" });
    t.eq(w.eventLog.find((x) => x.kind === "hit").element, null);
    t.eq(dealDamage(w, { source: w.hero, target: e, base: 10, type: "physical", element: "cold" }).element, "cold");
  },

  "一路順風：獵人不會出現（走了好幾間也沒有佔領）；狂野：獵人一開始就起步"(t) {
    const run = newRun(content, { seed: 12, heroId: "hero.verdedge", lucidDreams: L("bon_voyage") });
    t.ok(run.map.hunter.disabled);
    const s = createSession({ content, storage: createMemoryStorage() });
    s.newRun({ seed: 12, heroId: "hero.verdedge", lucidDreams: L("bon_voyage") });
    for (let k = 0; k < 6; k++) { const next = s.run.map.nodes[s.run.currentNode].edges.find((i) => s.run.map.nodes[i].type !== "boss"); s.chooseNode(next); s.dev({ type: "butcher" }); for (let i = 0; i < 600 && s.view === "room"; i++) s.step(autopilot(s.world)); if (s.view !== "map") break; }
    t.ok(s.run.map.hunter.statuses.every((v) => v === 0), "沒有任何節點被佔領");
    const wild = newRun(content, { seed: 12, heroId: "hero.verdedge", lucidDreams: L("wild") }), plain = newRun(content, { seed: 12, heroId: "hero.verdedge" });
    t.ok(plain.map.hunter.skippedTurns > 0, "一般：獵人先跳過幾回合");
    t.eq([wild.map.hunter.skippedTurns, wild.map.hunter.statuses[wild.map.hunter.startIndex]], [0, 1], "狂野：起點已標記");
  },

  "虛命繩：第一次清房 0.4 秒後回復已損失生命 25%；已清過的房間不會"(t) {
    const { w } = arena(["false_lifeline"], { fresh: true });
    w.hero.hp = w.hero.maxHp - 400;
    w.flags.cleared = true;
    for (let i = 0; i < 23; i++) stepWorld(w, idle());
    t.eq(Math.round(w.hero.hp), w.hero.maxHp - 400, "0.4 秒前還沒");
    for (let i = 0; i < 3; i++) stepWorld(w, idle());
    t.eq(Math.round(w.hero.hp), w.hero.maxHp - 300);
    const again = arena(["false_lifeline"], { fresh: false }).w;
    again.hero.hp = 100; again.flags.cleared = true;
    for (let i = 0; i < 60; i++) stepWorld(again, idle());
    t.eq(again.hero.hp, 100, "回訪的房間不回血");
  },

  "溫甲犰狳：幻膚一律換成堅殼，護盾量不變、生命上限不降"(t) {
    const { w } = arena(["kind_armadillo"]);
    const e = enemy(w, "enemy.slatepincer", 30, 20, false), max = e.maxHp;
    applyMirageSkin(w, e, "mirage.delusion");
    t.eq(e.mirage.id, "mirage.armor");
    t.eq(e.maxHp, max, "生命上限不變");
    t.ok(Math.abs(e.shields[0].amount - max * 1.75) < 1e-6, "護盾＝原本的 1.75 倍");
  },

  "魚鱗：被怪物打傷，最大生命少 傷害×0.3（近戰 ×0.7；首領 0.4）；護盾上限＝最大生命；指引恢復；進下一區歸零；run 的最大生命一致"(t) {
    const { w, run } = arena(["fish_scales"]);
    const e = enemy(w), max0 = w.hero.maxHp;
    hitHero(w, e, 100);
    t.eq(w.hero.maxHp, Math.round(max0 - 100 * 0.3 * 0.7), "女武神是近戰");
    const boss = enemy(w, "enemy.riftcrown", 10, 10);
    hitHero(w, boss, 100);
    t.ok(Math.abs(w.lucidFx.fishScales.amount - (21 + 28)) < 1e-6, "首領 0.4×0.7");
    hitHero(w, null, 100); // 環境傷害不算
    t.ok(Math.abs(w.lucidFx.fishScales.amount - 49) < 1e-6);
    addShield(w, w.hero, 99999, 10);
    t.eq(Math.round(w.hero.shields.reduce((s, x) => s + x.amount, 0)), w.hero.maxHp, "護盾不超過最大生命");
    // 寫回 run → run 層的最大生命也少了
    run.lucidState.fishScales = w.lucidFx.fishScales.amount;
    t.eq(heroMaxHp(content, run), Math.round(newRun(content, { seed: 1, heroId: "hero.verdedge" }).hp - 49));
    advanceZone(content, run);
    t.eq(run.lucidState.fishScales, 0, "進下一區歸零");
    const ranged = arena(["fish_scales"], {}, { heroId: "hero.flinttrail" }).w;
    hitHero(ranged, enemy(ranged), 100);
    t.ok(Math.abs(ranged.lucidFx.fishScales.amount - 30) < 1e-6, "遠程角色不乘 0.7");
  },

  "深創：受到的治療與護盾 ×0.5"(t) {
    const { w } = arena(["grievous_wounds"]);
    w.hero.hp = 100;
    t.ok(Math.abs(heal(w, w.hero, 100) - 50) < 1e-6);
    addShield(w, w.hero, 100, 5);
    t.ok(Math.abs(w.hero.shields[0].amount - 50) < 1e-6);
  },

  "狂命：敵人預判強度 80–100%（一般曲線常常是 0）"(t) {
    const { w } = arena(["mad_life"]);
    for (let i = 0; i < 200; i++) { const k = predictionStrength(w); t.ok(k >= 0.8 && k <= 1, `${k}`); }
    const plain = arena([]).w;
    t.ok(Array.from({ length: 200 }, () => predictionStrength(plain)).some((k) => k === 0), "沒選時照規格曲線");
  },

  "繁殖過盛：每波人口 ×1.5（同一個房間比較）、同時在場上限 ×1.5"(t) {
    const total = (setup) => (setup.encounter.sections ?? [setup.encounter]).flatMap((s) => s.waves ?? []).reduce((sum, wv) => sum + (wv.enemies ?? wv.monsters ?? []).length, 0);
    let more = 0, cmp = 0;
    for (let seed = 1; seed <= 8; seed++) {
      const a = newRun(content, { seed, heroId: "hero.verdedge" }), b = newRun(content, { seed, heroId: "hero.verdedge", lucidDreams: L("overpopulation") });
      const idx = a.map.nodes[0].edges.find((i) => a.map.nodes[i].type === "combat" && !(a.map.nodes[i].mods ?? []).length);
      if (idx === undefined) continue;
      for (const r of [a, b]) { r.phase = "room"; r.currentNode = idx; r.map.nodes[idx].roomId = r.map.nodes[idx].roomId ?? "room.grove_crossing"; r.roomEntry = { nodeIndex: idx, roomSeed: 77, hp: r.hp, clearedCount: 0 }; }
      b.map.nodes[idx].roomId = a.map.nodes[idx].roomId;
      const na = total(roomSetup(content, a)), nb = total(roomSetup(content, b));
      cmp++; if (nb > na) more++;
    }
    t.ok(cmp >= 3 && more >= cmp - 1, `人口變多 ${more}/${cmp}`);
    t.eq(arena(["overpopulation"]).w.lucidFx.popMultiplier, 1.5);
  },

  "慎水母：急速與等級的冷卻縮減下限 50%；減少冷卻的量減半（比例減冷卻不變）；敵人的急速也有下限"(t) {
    const { w } = arena(["prudent_jellyfish"]);
    const q = w.hero.skills.q;
    q.haste = 100; q.level = 1;
    t.ok(Math.abs(cooldownMultiplier(q) - 0.75) < 1e-9, "急速 100：0.5+0.5×0.5");
    q.haste = 0; q.level = 11;
    t.ok(Math.abs(cooldownMultiplier(q) - (0.5 + 0.5 / 1.6)) < 1e-9, "等級 11：0.5+0.5/(1+0.6)");
    q.level = 1; q.cooldownUntil = w.tick + 600;
    cutCooldown(w, q, 4);
    t.eq(q.cooldownUntil - w.tick, 600 - 120, "減 4 秒只減 2 秒");
    const e = enemy(w);
    e.cooldownMult = 0.5;
    t.eq(cdTicks(e, 10), 450, "敵人急速 100：0.5+0.5×0.5");
  },

  "擁抱凡軀：實體打別的實體 ×2（英雄與怪物都一樣），打自己與環境傷害不變"(t) {
    const { w } = arena(["embrace_mortality"]);
    const e = enemy(w);
    e.armor = 0;
    t.eq(dealDamage(w, { source: w.hero, target: e, base: 50, type: "true" }).amount, 100);
    t.eq(hitHero(w, e, 50).amount, 100);
    t.eq(hitHero(w, null, 50).amount, 50, "環境");
    t.eq(hitHero(w, w.hero, 50).amount, 50, "自己");
  },

  "無害低語：出生完的首領失去不可阻擋、生命 +15%、AD +10%、韌性 50（暈眩 ÷1.5）；被控場 7 次以上 → 1.35 秒後用 14% 生命換一層堅殼護盾"(t) {
    const { w } = arena(["harmless_whispers"]);
    const boss = createEnemy(w, "enemy.riftcrown", 30, 20);
    const hp = boss.maxHp, ad = boss.ad;
    boss.spawning = false;
    stepWorld(w, idle());
    t.ok(!boss.unstoppable, "可以被控");
    t.eq(boss.maxHp, Math.round(hp * 1.15)); t.ok(Math.abs(boss.ad - ad * 1.1) < 1e-9);
    applyStatus(w, boss, "stun", { duration: 3 });
    t.eq(boss.statuses.stun.until - w.tick, 120, "3 秒 ÷ 1.5");
    for (let i = 0; i < 60 * 8 && !boss.mirage; i++) { applyStatus(w, boss, "stun", { duration: 1 }); stepWorld(w, idle()); }
    t.eq(boss.mirage?.id, "mirage.armor", "換到護盾");
    t.ok(Math.abs(boss.shields.find((s) => s.mirage).amount - boss.maxHp * 0.14) < 1, "護盾＝14% 生命");
  },

  "閃夢瓶：回復球不回血改給夢塵（特殊夢塵 ×0.4±10%）；指引祭壇改給夢塵（×1.2）"(t) {
    const { w, run } = arena(["sparkling_dream_flask"]);
    w.hero.hp = 100;
    const orb = dropRegenOrb(w, w.hero.x, w.hero.y);
    orb.bornTick = -999;
    for (let i = 0; i < 60; i++) stepWorld(w, idle());
    t.eq(w.hero.hp, 100, "沒有回血");
    const sd = w.lucidFx.flask.specialDust;
    t.ok(w.stats.dustGained >= Math.floor(sd * 0.4 * 0.9) && w.stats.dustGained <= Math.ceil(sd * 0.4 * 1.1), `夢塵 ${w.stats.dustGained}（特殊夢塵 ${sd}）`);
    const s = createSession({ content, storage: createMemoryStorage() });
    s.newRun({ seed: 3, heroId: "hero.verdedge", lucidDreams: L("sparkling_dream_flask") });
    const idx = s.run.map.nodes[0].edges.find((i) => s.run.map.nodes[i].type === "combat");
    s.run.map.nodes[idx].mods = ["roommod.spawn_guidance"];
    s.chooseNode(idx);
    for (let i = 0; i < 60 * 60 && !s.run.cleared.includes(idx); i++) { if (i % 30 === 0) s.dev({ type: "butcher" }); s.step(idle()); }
    const gi = s.run.roomProps[idx].findIndex((p) => p.kind === "guidance");
    const g = s.run.roomProps[idx][gi];
    s.run.gold = 999; s.world.hero.hp = 50;
    const dust = s.run.dust;
    s.world.hero.x = g.x; s.world.hero.y = g.y; s.step(idle({ interact: true }));
    t.ok(g.used, "用了指引祭壇");
    t.eq(Math.round(s.world.hero.hp), 50, "沒有回血");
    t.ok(s.run.dust - dust >= Math.floor(w.lucidFx.flask.specialDust * 1.2 * 0.9), "給了夢塵");
  },

  "至暗衝動：怪物的範圍攻擊打到別的怪物；怪物殺了怪物就升級（135% 基礎生命、+25% AD、回滿）"(t) {
    const { w } = arena(["darkest_urge"]);
    const a = enemy(w, "enemy.slatepincer", 20, 20), b = enemy(w, "enemy.bristlefoot", 21, 20);
    a.statuses = {}; // 讓 a 活動（範圍攻擊的來源）
    const adA = a.ad, hpA = a.maxHp, baseB = b.baseMaxHp;
    spawnArea(w, { source: a, shape: { kind: "circle", x: 21, y: 20, r: 1.5 }, delay: 0.05, damage: 99999, type: "true", tags: {} });
    for (let i = 0; i < 10; i++) stepWorld(w, idle({ ax: 0, ay: 0 }));
    t.ok(!b.alive, "b 被 a 的範圍攻擊打死");
    t.ok(a.alive, "不打自己");
    t.eq(a.maxHp, Math.round(hpA + baseB * 1.35));
    t.ok(Math.abs(a.ad - adA * 1.25) < 1e-6 && a.hp === a.maxHp, "攻擊 +25%、回滿");
    const plain = arena([]).w, c = enemy(plain, "enemy.slatepincer", 20, 20), d = enemy(plain, "enemy.bristlefoot", 21, 20);
    c.statuses = {};
    spawnArea(plain, { source: c, shape: { kind: "circle", x: 21, y: 20, r: 1.5 }, delay: 0.05, damage: 99999, type: "true", tags: {} });
    for (let i = 0; i < 10; i++) stepWorld(plain, idle({ ax: 0, ay: 0 }));
    t.ok(d.alive, "沒選時怪物不互傷");
  },

  "狂野：一般怪物都帶獵人增益（仍掉金幣經驗），首領與小頭目沒有"(t) {
    const { w } = arena(["wild"]);
    const e = createEnemy(w, "enemy.bristlefoot", 20, 20), boss = createEnemy(w, "enemy.riftcrown", 30, 20);
    t.ok(e.hunter && !e.noDrops, "獵人增益、照樣掉落");
    t.ok(!boss.hunter, "首領沒有");
  },

  "宿命沼：每區第一個房間有苦難之種（3 個選項：強／極強、中、弱，一個本區限定）；清房後選一個 → 懲罰與獎勵；選完才能離開；本區懲罰在下一區清掉"(t) {
    const s = createSession({ content, storage: createMemoryStorage() });
    s.newRun({ seed: 3, heroId: "hero.verdedge", lucidDreams: L("marsh_of_destiny") });
    const idx = s.run.map.nodes[0].edges.find((i) => s.run.map.nodes[i].type === "combat");
    s.run.map.nodes[idx].mods = [];
    s.chooseNode(idx);
    const orbs = s.run.roomProps[idx].filter((p) => p.kind === "choice" && p.source === "marsh");
    t.eq(orbs.length, 3, "三個選項");
    t.eq(orbs.map((o) => o.option.strength).sort().slice(0, 2), [0, 1]);
    t.ok(orbs[0].option.strength >= 2, "第一個是強或極強");
    t.eq(orbs.filter((o) => o.option.temp).length, 1, "一個本區限定");
    t.ok(orbs.every((o) => o.locked), "清房後才能選");
    for (const o of orbs) t.ok(!/[{}]/.test(marshChoiceText(content, o.option)), marshChoiceText(content, o.option));
    for (let i = 0; i < 60 * 120 && !s.run.cleared.includes(idx); i++) { if (i % 30 === 0) s.dev({ type: "butcher" }); s.step(autopilot(s.world)); }
    t.ok(s.run.cleared.includes(idx), "清房");
    s.step(idle());
    t.ok(s.world.flags.exitLocked, "還沒選：出口鎖住");
    const pick = orbs.find((o) => ["atkSpd", "movSpd", "armor", "maxHp"].includes(o.option.penalty)) ?? orbs[0];
    const k = s.run.roomProps[idx].indexOf(pick);
    s.world.hero.x = pick.x; s.world.hero.y = pick.y;
    s.step(idle({ interact: true }));
    t.ok(s.run.roomProps[idx].filter((p) => p.source === "marsh").every((p) => p.used), `選了（${k}）`);
    s.step(idle());
    t.ok(!s.world.flags.exitLocked, "選完出口打開");
    const m = s.run.lucidState.marsh;
    if (["atkSpd", "movSpd", "armor", "maxHp"].includes(pick.option.penalty)) {
      const bag = pick.option.temp ? m.zone : m.perm;
      t.eq(bag[pick.option.penalty], pick.option.n, "懲罰記下來");
      const cfg = lucidRoomConfig(content, s.run, s.run.map.nodes[idx], false);
      t.eq(cfg.marsh[pick.option.penalty], pick.option.n, "下個房間的怪物會套用");
      const w2 = createWorld({ content, roomId: "room.grove_crossing", roomSeed: 5, nodeType: "combat", encounter: { kind: "none", scale: { hp: 1, damage: 1 } }, heroSetup: heroSetupOf(s.run, null), lucid: cfg });
      const e0 = createEnemy(arena([]).w, "enemy.bristlefoot", 20, 20), e1 = createEnemy(w2, "enemy.bristlefoot", 20, 20);
      if (pick.option.penalty === "maxHp") t.eq(e1.maxHp, Math.round(e0.maxHp * (1 + pick.option.n / 100)));
      if (pick.option.penalty === "armor") t.eq(e1.armor, e0.armor + pick.option.n);
      if (pick.option.penalty === "movSpd") t.ok(Math.abs(e1.speed - e0.speed * (1 + pick.option.n / 100)) < 1e-9);
      if (pick.option.penalty === "atkSpd") t.ok(Math.abs(e1.attackSpeed - e0.attackSpeed - pick.option.n / 100) < 1e-9);
    }
    advanceZone(content, s.run);
    t.eq([m.zone, m.randomCurseZone], [{}, false], "本區懲罰清掉");
  },

  "宿命沼的數值：擊殺時間（去頭尾 20% 平均×0.5＋中位數×0.5）、生命懲罰＝(clamp(5/時間,1.4,21)−1)×100×強度係數，取 5 的倍數"(t) {
    t.eq(killTimePerMonster([]), 60);
    t.eq(killTimePerMonster([2, 4, 6]), (4 * 0.5) + 4 * 0.5);
    const run = newRun(content, { seed: 2, heroId: "hero.verdedge", lucidDreams: L("marsh_of_destiny") });
    const m = { perm: {}, zone: {}, mirageAny: 0, mirageAnyZone: 0, miragePerm: {}, mirageZone: {}, randomCurseZone: false, seeded: [], kills: [1, 1, 1], killIndex: 0 };
    for (let seed = 1; seed < 60; seed++) {
      for (const o of marshChoices(content, run, m, createRng(seed))) {
        if (o.penalty === "maxHp") t.eq(o.n, (Math.round(((5 / 1 - 1) * 100 * [0.25, 0.5, 1, 1.25][o.strength]) / 5) * 5) * (o.temp ? 2 : 1), `強度 ${o.strength}`);
        if (o.penalty === "mirageAny") t.ok(false, "幻膚關著時不會出「幻膚機率」");
        if (o.penalty === "heroicBoss") t.ok(false, "本作沒有小頭目特技");
        if (o.temp) t.ok(["armor", "maxHp", "atkSpd", "movSpd", "mirageAny", "mirageSpecific"].includes(o.penalty), "本區限定只有屬性與幻膚");
        if (o.strength <= 1) t.ok(!["randomCurseTravel", "curseZone"].includes(o.penalty), "弱／中沒有詛咒");
        if (o.reward === "dust") t.ok(o.rewardValue.n > 0);
      }
    }
  },

  "宿命沼的詛咒懲罰：本區每房隨機詛咒（每次進房換一個、下一房消失）；本區詛咒（離開這一區解除並提示）"(t) {
    const s = createSession({ content, storage: createMemoryStorage() });
    s.newRun({ seed: 6, heroId: "hero.verdedge", lucidDreams: L("marsh_of_destiny") });
    const run = s.run;
    run.lucidState.marsh = { perm: {}, zone: {}, mirageAny: 0, mirageAnyZone: 0, miragePerm: {}, mirageZone: {}, randomCurseZone: false, seeded: [0], kills: [], killIndex: 0 };
    const prop = { kind: "choice", source: "marsh", x: 10, y: 10, option: { strength: 3, penalty: "randomCurseTravel", temp: false, reward: "platinum", rewardValue: { n: 4 } } };
    run.currentNode = 0;
    t.ok(applyMarshChoiceT(run, prop).ok && run.platinum === 4, "白金幣 +4");
    const seen = [];
    for (let k = 0; k < 3; k++) {
      const next = run.map.nodes[run.currentNode].edges.find((i) => run.map.nodes[i].type !== "boss");
      s.chooseNode(next);
      const tr = run.curses.filter((c) => c.type === "transient");
      t.eq(tr.length, 1, "每房一個暫時詛咒");
      seen.push(tr[0].id);
      s.world.flags.exitReached = true; s.run.phase = "room"; s.step(idle());
      if (s.view !== "map") { s.run.phase = "map"; s.view = "map"; }
    }
    t.ok(seen.every((id) => id), `詛咒 ${seen.join("、")}`);
    const zoneProp = { kind: "choice", source: "marsh", x: 10, y: 10, option: { strength: 2, penalty: "curseZone", curse: "electrified", temp: false, reward: "gold", rewardValue: { n: 77 }, ...{} } };
    zoneProp.option.strength = 2;
    run.curses = [];
    const gold = run.gold;
    applyMarshChoiceT(run, zoneProp);
    t.eq(run.curses.map((c) => [c.id, c.type, c.strength]), [["electrified", "travelZone", 2]]);
    t.eq(run.gold - gold, 77);
    run.phase = "map";
    advanceZone(content, run);
    t.eq(run.curses.filter((c) => c.type === "travelZone").length, 0, "進下一區解除");
    t.ok(run.liftedCurses.some((c) => c.id === "electrified"), "會提示解除");
    t.eq(run.lucidState.marsh.randomCurseZone, false, "每房詛咒只到這一區");
  },

  "宿命沼的獎勵經過 session：混沌祭壇（同稀有度三選一）／記憶掉在地上"(t) {
    for (const reward of ["chaos", "memory"]) {
      const s = createSession({ content, storage: createMemoryStorage() });
      s.newRun({ seed: 3, heroId: "hero.verdedge", lucidDreams: L("marsh_of_destiny") });
      const idx = s.run.map.nodes[0].edges.find((i) => s.run.map.nodes[i].type === "combat");
      s.run.map.nodes[idx].mods = [];
      s.chooseNode(idx);
      for (let i = 0; i < 60 * 120 && !s.run.cleared.includes(idx); i++) { if (i % 30 === 0) s.dev({ type: "butcher" }); s.step(autopilot(s.world)); }
      const orb = s.run.roomProps[idx].find((p) => p.source === "marsh");
      orb.option = { ...orb.option, penalty: "atkSpd", n: 10, reward, rewardValue: { rarity: "epic" } };
      const items = (s.run.items[idx] ?? []).length;
      s.world.hero.x = orb.x; s.world.hero.y = orb.y;
      s.step(idle({ interact: true }));
      t.ok(orb.used, `${reward}：選了`);
      if (reward === "chaos") {
        const chaos = s.run.roomProps[idx].filter((p) => p.source === "chaos");
        t.eq(chaos.length, 3, "三個混沌選項"); t.ok(chaos.every((c) => c.option.rarity === "epic"), "都是史詩");
      } else t.eq((s.run.items[idx] ?? []).length, items + 1, "掉了一個記憶");
    }
  },

  "宿命沼「指定幻膚」：幻膚模式關著也會披上（本區表先擲、沒中再擲永久表）"(t) {
    const { w } = arena(["marsh_of_destiny"], { marsh: { mirageTables: [{ "mirage.oppression": 1 }] } });
    t.eq(w.mirage, null, "幻膚模式沒開");
    const e = createEnemy(w, "enemy.bristlefoot", 20, 20);
    stepWorld(w, idle());
    t.eq(e.mirage?.id, "mirage.oppression");
    const boss = createEnemy(w, "enemy.riftcrown", 25, 20);
    stepWorld(w, idle());
    t.ok(!boss.mirage, "首領不會");
  },

  "決定性：同一局（勾了全部清醒夢）機器人跑兩次，房間、事件、存檔完全相同"(t) {
    const all = LUCID_DREAMS.map((d) => d.id);
    const play = () => {
      const s = createSession({ content, storage: createMemoryStorage() });
      s.newRun({ seed: 21, heroId: "hero.verdedge", lucidDreams: all });
      const trace = [];
      for (let room = 0; room < 3 && s.view !== "results"; room++) {
        if (s.view === "map") { const n = s.run.map.nodes[s.run.currentNode].edges.find((i) => s.run.map.nodes[i].type !== "boss"); s.chooseNode(n); }
        for (let i = 0; i < 60 * 90 && s.view === "room"; i++) {
          s.step(autopilot(s.world));
          if (s.world && s.run.cleared.includes(s.run.currentNode)) { // 苦難之種：選第一個（機器人不會選）
            const o = (s.run.roomProps[s.run.currentNode] ?? []).findIndex((p) => p.source === "marsh" && !p.used);
            if (o >= 0) useRoomProp(content, s.run, o, s.world.hero);
          }
        }
        trace.push(s.view, s.world?.tick ?? 0, s.run.hp, s.run.dust, JSON.stringify(s.run.curses ?? []));
      }
      return JSON.stringify([trace, s.run]);
    };
    t.eq(play(), play());
  },
};
