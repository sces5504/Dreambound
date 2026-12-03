// 靈薄獄（規格 GameMod_Limbo.cs＋assets/by_type/GameMod_Limbo.json；資料 src/content/limbo.js、一局層 src/run/limbo.js、
// 房內 src/sim/limbo.js、大廳 src/ui/limbo_card.js）。
import { createContent } from "../src/content/index.js";
import { LIMBO, LIMBO_MAX_DEPTH, limboMonsterSpeed } from "../src/content/limbo.js";
import { t as tr } from "../src/content/locale.js";
import { NODE_MULTIPLIER } from "../src/content/room_mods.js";
import { MIRAGE_RULES } from "../src/content/mirage_skins.js";
import { DIFFICULTIES, difficultyScale, zoneScaling, cooldownMultByHaste } from "../src/run/difficulty.js";
import { createWorld, stepWorld } from "../src/sim/world.js";
import { dealDamage, addShield } from "../src/sim/combat.js";
import { applyElement } from "../src/sim/statuses.js";
import { createEnemy } from "../src/sim/enemies/common.js";
import { onEnemyKilled } from "../src/sim/progression.js";
import { applyRunEffects } from "../src/sim/batches/roommods_more.js";
import { mirageDefaultOn } from "../src/sim/mirage_skin.js";
import { newRun, heroSetupOf, enterNode } from "../src/run/run.js";
import { validLimboDepth, limboStartError, limboRunOptions, limboCostMult, limboHunterSpread, limboRoomConfig, recordLimbo, limboRecordOf } from "../src/run/limbo.js";
import { guidanceCost } from "../src/run/star_effects.js";
import { editShrineCost } from "../src/run/room_props.js";
import { recordResult } from "../src/run/mastery.js";
import { createSession } from "../src/run/session.js";
import { createMemoryStorage } from "../src/run/save.js";
import { limboPenaltyLines } from "../src/ui/limbo_card.js";
import { badgesHtml } from "../src/ui/run_badges.js";
import { autopilot } from "../src/bot/autopilot.js";

const content = createContent();
const EVIL = ["lucid.fish_scales", "lucid.grievous_wounds", "lucid.mad_life", "lucid.marsh_of_destiny", "lucid.overpopulation", "lucid.prudent_jellyfish"];
const evil = (n) => EVIL.slice(0, n);
const close = (a, b, eps = 1e-9) => Math.abs(a - b) < eps;

/** 沒有遭遇的房間；depth＝0 時不帶靈薄獄。 */
function arena(depth, { heroId = "hero.verdedge", mirage = null } = {}) {
  const run = newRun(content, depth ? { seed: 1, heroId, limbo: depth, lucidDreams: evil(depth) } : { seed: 1, heroId, difficulty: "limbo" });
  const setup = heroSetupOf(run, null);
  const w = createWorld({
    content, roomId: "room.grove_crossing", roomSeed: 3, nodeType: "combat", encounter: { kind: "none", scale: { hp: 1, damage: 1 } }, heroSetup: setup, mirage,
    limbo: limboRoomConfig(run),
  });
  applyRunEffects(w, w.hero, setup.runFx, w.hero.hp);
  return { w, run };
}
const scale = difficultyScale("limbo", 0);
const spawn = (w, id = "enemy.bristlefoot", o = {}) => { const e = createEnemy(w, id, 30, 20, { scale, ...o }); e.spawning = false; return e; };

export default {
  "資料：深度 1–6、數值＝assets 預製值（不是 C# 預設 3/15/50/20/0.2）"(t) {
    t.eq(LIMBO_MAX_DEPTH, 6);
    t.eq([LIMBO.atkMovSpdPerDepth, LIMBO.atkMovSpdPerDepthMax, LIMBO.d1SkillHaste, LIMBO.d1HuntSpeedAmp], [2, 10, 40, 0.2]);
    t.eq([LIMBO.d2DamageAmp, LIMBO.d2Armor, LIMBO.d3GoldPriceAmp, LIMBO.d3ExpReduction, LIMBO.d3ShieldReduction], [0.15, 45, 0.25, 0.2, 0.35]);
    t.eq([LIMBO.d4MirageSkinChance, LIMBO.d4ElementalDurationAmp, LIMBO.d5BossAtkSpd, LIMBO.d5BossMovSpd], [0.1, 0.4, 20, 20]);
    t.eq([LIMBO.d6DelusionMelee, LIMBO.d6DelusionRanged], [30, 90]);
    t.eq([1, 2, 3, 4, 5, 6].map(limboMonsterSpeed), [2, 4, 6, 8, 10, 10], "每層 +2%，上限 10%");
  },

  "難度 diffLimbo：與夢魘相同、只有首領／小頭目護甲 45；每張難度表都有 limbo"(t) {
    const { miniBossArmor, bossArmor, ...rest } = DIFFICULTIES.limbo;
    const { miniBossArmor: _a, bossArmor: _b, ...night } = DIFFICULTIES.nightmare;
    t.eq(rest, night);
    t.eq([miniBossArmor, bossArmor], [45, 45]);
    t.eq(zoneScaling("limbo", 6), zoneScaling("nightmare", 6), "區域縮放係數同夢魘（不是退回普通）");
    t.eq(NODE_MULTIPLIER.limbo, NODE_MULTIPLIER.nightmare);
    t.ok(MIRAGE_RULES.defaultOn.limbo && mirageDefaultOn("limbo"));
    t.eq(content.get("enemy.trioath").params.death.difficultyStardust.limbo, 7);
    t.ok(tr("difficulty.limbo") !== "difficulty.limbo" && tr("ui.difficulty.limbo") !== "ui.difficulty.limbo");
    for (let d = 0; d <= 6; d++) t.ok(tr(`limbo.penalty.${d}`) !== `limbo.penalty.${d}`, `limbo.penalty.${d}`);
    t.eq(limboPenaltyLines(3).length, 5, "第 0 行難度＋攻速移速＋1..3 層");
    t.ok(limboPenaltyLines(6).every((l) => !/\{\w+\}/.test(l)), "佔位都填好了");
  },

  "開局：沒選＝run 不多任何欄位；選了＝難度 limbo、帶深度、不帶既視感、只留惡清醒夢"(t) {
    const a = newRun(content, { seed: 9, heroId: "hero.verdedge" });
    const b = newRun(content, { seed: 9, heroId: "hero.verdedge", limbo: 0 });
    t.eq(JSON.stringify(a), JSON.stringify(b));
    t.ok(!("limbo" in a));
    const dejavu = content.all("skill").find((s) => s.params?.rarity && !s.heroOnly)?.id;
    const r = newRun(content, { seed: 9, heroId: "hero.verdedge", difficulty: "easy", limbo: 3, dejavu, lucidDreams: ["lucid.bon_voyage", ...evil(3), "lucid.wild"] });
    t.eq(r.difficulty, "limbo");
    t.eq(r.limbo, { depth: 3 });
    t.eq(r.lucidDreams, evil(3), "善／混沌被拿掉（規格 EnforceGameRules）");
    t.ok(r.mirageSkin, "靈薄獄預設開幻膚");
    t.ok(!Object.values(r.equipment.slots).some((s) => s && s.id === dejavu), "既視感不帶");
    t.eq(r.hardBossZones.length, 2, "diffLimbo hardVariantBossZones 2");
    t.throws(() => newRun(content, { seed: 9, heroId: "hero.verdedge", limbo: 4, lucidDreams: evil(3) }), /惡清醒夢/, "惡清醒夢數量 ≠ 深度：不能開局");
    t.eq([validLimboDepth(0), validLimboDepth(7), validLimboDepth(2.5), validLimboDepth(6)], [0, 0, 0, 6]);
    t.eq(limboStartError(2, evil(1)), { need: 2, have: 1 });
    t.eq(limboStartError(2, [...evil(2), "lucid.wild"]), null, "非惡的不算");
    t.eq(limboStartError(0, []), null);
    t.eq(limboRunOptions({ seed: 1 }), { seed: 1 });
  },

  "深度 1／3：獵人擴散 ×1.2、金幣花費 ×1.25（商人、指引、末日之口、昇華）"(t) {
    t.eq([0, 1, 6].map((d) => limboHunterSpread({ limbo: d ? { depth: d } : undefined })), [1, 1.2, 1.2]);
    t.eq([0, 2, 3].map((d) => limboCostMult({ limbo: d ? { depth: d } : undefined })), [1, 1, 1.25]);
    const plain = { stars: [] }, deep = { stars: [], limbo: { depth: 3 } };
    t.eq([guidanceCost(content, plain, 40), guidanceCost(content, deep, 40)], [40, 50]);
    const maw = { kind: "maw", uses: 2 };
    t.eq(editShrineCost(content, maw, null, deep), Math.round(editShrineCost(content, maw, null, plain) * 1.25));
    // 商人：同一個種子，深度 2 與 3（金幣倍率之外都一樣）的貨架價格
    const shop = (depth) => {
      const run = newRun(content, { seed: 4, heroId: "hero.verdedge", limbo: depth, lucidDreams: evil(depth) }); // 前 3 個惡清醒夢不影響地圖與貨架
      const idx = run.map.nodes.findIndex((n) => n.type === "merchant");
      run.devTeleport = idx;
      enterNode(content, run, idx);
      return run.shops[idx];
    };
    const s2 = shop(2), s3 = shop(3);
    t.ok(s2.length > 0 && s2.length === s3.length);
    t.eq(s3.map((g) => g.id), s2.map((g) => g.id));
    for (let i = 0; i < s2.length; i++) t.ok(Math.abs(s3[i].price - s2[i].price * 1.25) <= 1, `價格 ${s2[i].price} → ${s3[i].price}`);
  },

  "怪物加成：一般怪攻速移速 +2%×深度（≤10%）、首領 5 層起 +20%；急速 +40 與難度相加；6 層強度 +15%（相加）、護甲 +45"(t) {
    const base = spawn(arena(0).w), baseBoss = spawn(arena(0).w, "enemy.riftcrown");
    for (const d of [1, 2, 5, 6]) {
      const { w } = arena(d);
      const e = spawn(w), boss = spawn(w, "enemy.riftcrown"), mini = spawn(w, "enemy.bristlefoot", { miniBoss: true });
      const sp = limboMonsterSpeed(d) / 100;
      t.ok(close(e.attackSpeed, base.attackSpeed + sp), `深度 ${d} 攻速`);
      t.ok(close(e.speed, base.speed + e.params.speed * sp), `深度 ${d} 移速`);
      const bossSp = d >= 5 ? 0.2 : 0;
      t.ok(close(boss.attackSpeed, baseBoss.attackSpeed + bossSp), `深度 ${d} 首領攻速`);
      t.ok(close(boss.speed, baseBoss.speed + boss.params.speed * bossSp), `深度 ${d} 首領移速`);
      t.ok(close(e.cooldownMult, cooldownMultByHaste(25 + 40)), `深度 ${d} 冷卻＝1/(1+0.65)`);
      t.ok(boss.limboBoss && mini.limboBoss && !e.limboBoss, "首領裝飾：首領與小頭目（IsAnyBoss）");
      if (d >= 2) {
        t.ok(close(e.ad / base.ad, 1.47 / 1.32, 1e-9), "強度：(1+0.32+0.15)/(1+0.32)");
        t.eq([e.armor, boss.armor], [45, 90], "護甲 +45（首領本來就有 diffLimbo 的 45）");
      } else t.eq([e.armor, boss.armor, e.ad], [0, 45, base.ad]);
    }
    t.eq(base.cooldownMult, cooldownMultByHaste(25), "沒選靈薄獄：只有難度的急速");
    // 召喚物常用「母體的 AD」當倍率（沒有難度的 cooldownMult）：不再乘強度比值（母體已含），急速只加 +40
    const bare = { hp: 1, damage: 1.3 };
    const s0 = spawn(arena(0).w, "enemy.bristlefoot", { scale: bare }), s2 = spawn(arena(2).w, "enemy.bristlefoot", { scale: bare });
    t.eq([s2.ad, s2.armor], [s0.ad, 45]);
    t.ok(close(s2.cooldownMult, 1 / 1.4));
  },

  "深度 6：實際的首領戰（範圍／投射物攻擊）也會給迷惘"(t) {
    for (const [heroId, want] of [["hero.verdedge", 30], ["hero.flinttrail", 90]]) {
      const run = newRun(content, { seed: 1, heroId, limbo: 6, lucidDreams: EVIL });
      const w = createWorld({ content, roomId: "room.riftcrown_clearing", roomSeed: 3, nodeType: "boss", encounter: { kind: "boss", boss: "enemy.riftcrown", scale }, heroSetup: heroSetupOf(run, null), limbo: limboRoomConfig(run) });
      const idle = { mx: 0, my: 0, ax: 20, ay: 10, attack: false, q: false, w: false, e: false, r: false, dodge: false, interact: false, dismantle: false };
      let max = 0;
      for (let i = 0; i < 60 * 25 && !max; i++) { stepWorld(w, i < 60 ? { ...idle, my: -1 } : idle); w.hero.hp = w.hero.maxHp; max = w.hero.statuses.delusional?.stacks ?? 0; }
      t.ok(max >= want && max % want === 0, `${heroId}：每次命中 +${want}（同一 tick 可能好幾發一起中；沒有受擊無敵），實際 ${max}`);
      t.ok(w.entities.find((e) => e.boss).limboBoss);
    }
  },

  "深度 3：英雄護盾 ×0.65、經驗 ×0.8"(t) {
    const shield = (d) => { const { w } = arena(d); addShield(w, w.hero, 100, 5); return w.hero.shields.reduce((s, x) => s + x.amount, 0); };
    t.ok(close(shield(3), 65) && close(shield(2), 100), `${shield(2)} → ${shield(3)}`);
    const exp = (d) => {
      let total = 0;
      for (let i = 0; i < 40; i++) { const { w } = arena(d); const e = spawn(w); const before = w.hero.exp + w.hero.level * 1e6; onEnemyKilled(w, e); total += w.hero.exp + w.hero.level * 1e6 - before; }
      return total;
    };
    const r = exp(3) / exp(2);
    t.ok(r > 0.76 && r < 0.84, `經驗比 ${r.toFixed(3)}`);
  },

  "深度 4：元素狀態持續 ×1.4（敵我都是）、房間幻膚機率 +10%"(t) {
    const dur = (d, onHero) => { const { w } = arena(d); const e = onHero ? w.hero : spawn(w); applyElement(w, e, "cold", 1, null); return e.statuses.el_cold.until - w.tick; };
    t.ok(Math.abs(dur(4, false) / dur(3, false) - 1.4) < 0.02 && Math.abs(dur(4, true) / dur(3, true) - 1.4) < 0.02);
    const mirage = { seed: 5, chance: 0.1, pool: ["mirage.armor"] };
    t.ok(close(arena(4, { mirage: { ...mirage } }).w.mirage.chance, 0.2));
    t.ok(close(arena(3, { mirage: { ...mirage } }).w.mirage.chance, 0.1));
    t.eq(arena(4).w.mirage, null, "幻膚關著：不加（規格同）");
  },

  "深度 6：首領／小頭目打到英雄 → 迷惘（近戰 30、遠程 90），燃燒不算、一般怪不算"(t) {
    const hit = (d, srcId, o = {}, heroId) => {
      const { w } = arena(d, { heroId });
      const src = spawn(w, srcId, o.mini ? { miniBoss: true } : {});
      w.hero.invulnUntil = 0;
      dealDamage(w, { source: src, target: w.hero, base: 5, type: "magic", tags: o.tags ?? {} });
      return w.hero.statuses.delusional?.stacks ?? 0;
    };
    t.eq(hit(6, "enemy.riftcrown"), 30);
    t.eq(hit(6, "enemy.bristlefoot", { mini: true }), 30);
    t.eq(hit(6, "enemy.riftcrown", {}, "hero.flinttrail"), 90, "遠程英雄");
    t.eq(hit(6, "enemy.bristlefoot"), 0);
    t.eq(hit(6, "enemy.riftcrown", { tags: { skill: "burn", dot: true } }), 0, "規格：Se_Elm_Fire 除外");
    t.eq(hit(5, "enemy.riftcrown"), 0);
  },

  "紀錄：勝利才更新、只往上；同一局重複結算不重複；舊檔案＝0"(t) {
    const profile = {};
    const fake = (depth, outcome, ticks) => ({ seed: 1, heroId: "hero.verdedge", difficulty: "limbo", limbo: { depth }, zoneIndex: 0, result: { outcome, stats: { ticks, kills: 0 }, level: 1 } });
    t.eq(limboRecordOf(profile, "hero.verdedge"), 0);
    let m = recordResult(profile, fake(3, "victory", 100));
    t.eq(m.limbo, { depth: 3, record: 3, newRecord: true });
    m = recordResult(profile, fake(3, "victory", 100));
    t.eq(m.limbo.newRecord, true, "同一局再顯示一次：還是新紀錄（不重複計算）");
    t.eq(profile.heroes["hero.verdedge"].runs, 1);
    t.eq(recordResult(profile, fake(5, "defeat", 200)).limbo, { depth: 5, record: 3, newRecord: false });
    t.eq(recordResult(profile, fake(2, "victory", 300)).limbo, { depth: 2, record: 3, newRecord: false });
    t.eq(limboRecordOf(profile, "hero.verdedge"), 3);
    t.eq(profile.history[0].limbo, 2);
    t.eq(recordLimbo({}, { result: { outcome: "victory" } }), { depth: 0, record: 0, newRecord: false }, "不是靈薄獄：不記");
  },

  "介面：徽章列有靈薄獄、地圖用的深度文字；session 紀錄與續玩保留深度"(t) {
    t.ok(badgesHtml({ limbo: { depth: 4 } }).includes("limbo"));
    t.eq(badgesHtml({}), "");
    const storage = createMemoryStorage();
    const s = createSession({ content, storage });
    s.newRun({ seed: 12, heroId: "hero.verdedge", limbo: 2, lucidDreams: evil(2) });
    t.eq(s.log.at(-1).limbo, 2);
    const s2 = createSession({ content, storage });
    t.ok(s2.continueRun().ok !== false);
    t.eq([s2.run.limbo, s2.run.difficulty], [{ depth: 2 }, "limbo"]);
  },

  "決定性：深度 5（宿命沼以外的 5 個惡清醒夢）機器人跑兩次完全相同；比夢魘難"(t) {
    const play = (limbo) => {
      const s = createSession({ content, storage: createMemoryStorage() });
      s.newRun(limbo ? { seed: 31, heroId: "hero.verdedge", limbo: 5, lucidDreams: EVIL.filter((id) => id !== "lucid.marsh_of_destiny") } : { seed: 31, heroId: "hero.verdedge", difficulty: "nightmare" });
      const trace = [];
      for (let room = 0; room < 3 && s.view !== "results"; room++) {
        if (s.view === "map") { const ed = s.run.map.nodes[s.run.currentNode].edges.filter((i) => s.run.map.nodes[i].type !== "boss"); s.chooseNode(ed.find((i) => !s.run.visited.includes(i)) ?? ed[0]); }
        for (let i = 0; i < 60 * 90 && s.view === "room"; i++) s.step(autopilot(s.world));
        trace.push(s.view, s.world?.tick ?? 0, s.run.hp, s.run.gold, s.run.exp);
      }
      return JSON.stringify([trace, s.run]);
    };
    const a = play(true);
    t.eq(a, play(true));
    const [trace, run] = JSON.parse(a), [night] = JSON.parse(play(false)); // trace：每房 [view, tick, hp, gold, exp] 攤平
    t.ok(run.stats.rooms >= 1, "至少打完一個房間");
    t.ok(trace[2] < night[2], `第一房後生命 ${trace[2]} < 夢魘 ${night[2]}（魚鱗等）`);
  },
};
