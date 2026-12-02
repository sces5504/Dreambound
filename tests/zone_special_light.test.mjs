// 曙核守望者（docs/zones/special_light.md）：曙光囚庭首領房、規格數值、主 AI 順序（召喚優先、主技能間隔與門檻、定向光束）、
//   四組招式（定向光束、掃射光陣、追跡雷落、環衛召集）、光束判定節奏、召喚冷卻的人口倍率、召喚物不擋勝利、死亡演出、繪製器。
import { createContent } from "../src/content/index.js";
import { newRun } from "../src/run/run.js";
import { createWorld, stepWorld } from "../src/sim/world.js";
import { dealDamage } from "../src/sim/combat.js";
import { createEnemy } from "../src/sim/enemies/common.js";
import { MOVES, decide, mainDue, canCast } from "../src/sim/batches/zone_special_light.js";
import { spawnBeam, beamAtkAngles, barrageSchedule, summonCooldownMult, summonCount, resolveSummon, fieldPopulation, easeInQuad } from "../src/sim/batches/zone_special_light_moves.js";
import { paintLightWarden, paintLightMote, paintLightJailPrism, paintLightShardCluster } from "../src/render/zone_packs/zone_special_light.js";

const content = createContent();
const BOSS = "enemy.light_warden", ROOM = "room.light_jail";
const ELEMENTALS = ["enemy.rimedancer", "enemy.gloomshard", "enemy.cinderwalker"];
const idle = (o = {}) => ({ mx: 0, my: 0, ax: 0, ay: 0, attack: false, q: false, w: false, e: false, r: false, dodge: false, interact: false, dismantle: false, ...o });
const DEG = Math.PI / 180;

/** 英雄走進曙光囚庭，對上曙核守望者（傷害倍率低，不容易死）。 */
function jail({ damage = 0.3, seed = 11, special = 0.25 } = {}) {
  const eq = newRun(content, { seed: 1, heroId: "hero.verdedge" }).equipment;
  const encounter = { kind: "boss", boss: BOSS, scale: { hp: 1, damage, specialSkill: special }, initialDelay: 0.1 };
  const w = createWorld({ content, roomId: ROOM, roomSeed: seed, nodeType: "boss", depth: 1, encounter, heroSetup: { heroId: "hero.verdedge", equipment: eq, hp: null } });
  w.eventLog = [];
  return w;
}
const boss = (w) => w.entities.find((e) => e.alive && e.contentId === BOSS);
/** 走進房間、跑完登場演出，直到首領 AI 開始。hold：首領一出現就把召喚冷卻鎖住（AI 開始那一刻不會先召喚，給單招測試用）。 */
function ready(w, hold = false) {
  for (let i = 0; i < 60 * 10; i++) {
    stepWorld(w, idle({ my: i < 50 ? -1 : 0 })); w.hero.hp = w.hero.maxHp;
    const b = boss(w);
    if (b && hold && !b.ai.held) { b.ai.held = true; b.ai.summonCd = 1e9; }
    if (b?.ai.started) return b;
  }
  throw new Error("首領沒有開始");
}
const steps = (w, n, keepAlive = true, cmd = idle()) => { for (let i = 0; i < n; i++) { stepWorld(w, cmd); if (keepAlive) { w.hero.hp = w.hero.maxHp; w.hero.invulnUntil = 0; } } };
/** 讓首領從乾淨狀態直接放招：清動作與實例；freeze＝把所有冷卻鎖住（AI 自己不放招，只剩單一招式的效果）。 */
function fresh(w, b, freeze = true) {
  b.action = null; b.ai.instances = []; b.ai.pending = null;
  if (freeze) { b.ai.summonCd = 1e9; for (const m of ["beamAtk", "beamBarrage", "lightning"]) b.cooldowns[m] = Infinity; b.ai.lastMain = w.enemyClock + 1e9; }
  w.eventLog.length = 0;
}
const fatal = (w, b) => { b.invulnUntil = 0; b.shields = []; dealDamage(w, { source: w.hero, target: b, base: b.hp + 99999, type: "true" }); };
const teleOf = (w, b) => w.eventLog.filter((ev) => ev.kind === "telegraph" && ev.sourceId === b.id);
const near = (a, b, eps = 1e-6) => Math.abs(a - b) <= eps;
/** 一直走到首領的動作 name 結束，回傳經過的敵方時鐘 tick（英雄被打中的 hitstop 不算時間）。 */
function dazeTicks(w, b, name, from = w.enemyClock) {
  for (let i = 0; i < 60 * 40 && b.action?.name === name; i++) steps(w, 1);
  return w.enemyClock - from;
}

const tests = {
  "規格數值：生命 13200、AD／AP 55、人口 2、不會走、不可阻擋；主技能 12／35、門檻 0.85／0.66；招式數值照 light_elemental_parameters.json"(t) {
    const d = content.get(BOSS), p = d.params, m = p.moves;
    t.ok(d.boss && p.hiddenBoss, "隱藏首領");
    t.eq([p.hp, p.ad, p.ap, p.armor, p.cost, p.speed, p.radius, p.unstoppable], [13200, 55, 55, 0, 2, 0, 1.5, true]);
    t.eq([p.startMainSkillDelayTime, p.mainSkillIntervalTime, p.mainSkillSpecialScale, p.barrageChance, p.barrageSpecialBonus], [12, 35, 12, 0.75, 0.1]);
    t.ok(near(p.lightningHpThreshold, 0.85, 1e-6) && near(p.beamBarrageHpThreshold, 0.66, 1e-6), "門檻");
    t.eq([p.beam.coef, p.beam.stat, p.beam.element, p.beam.front, p.beam.length, p.beam.width, p.beam.checkInterval, p.beam.hitInterval], [0.85, "ap", "light", 1.25, 40, 1.35, 0.025, 0.25]);
    t.eq([m.beamAtk.cooldown, m.beamAtk.telegraph, m.beamAtk.daze, m.beamAtk.duration, m.beamAtk.mult, m.beamAtk.range], [3, 0.75, 1.65, 0.15, 1.35, 40]);
    t.eq(m.beamAtk.attacks.map((a) => a.angles), [[10, -10, 0, 20, -20], [10, -10, 0]]);
    t.eq(m.beamAtk.attacks[1].hp, Infinity);
    t.eq([m.beamBarrage.cooldown, m.beamBarrage.postDelay, m.beamBarrage.phases.length, m.beamBarrage.phases[3].angles.length], [4, 1.5, 4, 8]);
    t.eq(m.beamBarrage.phases[0].angles, [[6, 160], [3, 140], [-3, -140], [-6, -160]]);
    t.eq([m.lightning.count, m.lightning.interval, m.lightning.spread, m.lightning.predictDelay, m.lightning.delay, m.lightning.radius, m.lightning.coef, m.lightning.channel, m.lightning.postDelay], [10, 1, 3, 0.8, 1.25, 3, 1.2, 0.25, 1]);
    t.eq([m.summon.cooldown, m.summon.post, m.summon.maxPopulation, m.summon.cdMultFull, m.summon.bonusLevel, m.summon.distance], [20, 6.5, 6, 4, 3, [3, 5.5]]);
    t.ok(near(m.summon.interval, 0.35, 1e-6) && near(m.summon.selfShield, 0.075, 1e-6) && near(m.summon.cdMultEmpty, 0.7, 1e-6) && m.summon.summonShield === 0, "召喚間隔／自盾／冷卻倍率");
    t.eq(m.summon.entries, ELEMENTALS, "冰、暗、火元素（summonEntryTypes 順序）");
    t.eq(p.bossDrop, { id: "skill.world_cracker", chance: 1 }, "獨特獎勵 St_U_WorldCracker、隱藏首領機率 1");
    t.ok(content.has("skill.world_cracker"), "獨特獎勵的記憶存在");
    const room = content.get(ROOM).params;
    t.eq([room.type, room.theme, room.specialBoss, room.arena.radius, room.arena.center], ["boss", "lightJail", BOSS, 17, { x: 22, y: 22 }]);
    t.ok(!content.get("enemy.light_mote").boss, "備援召喚物不是 boss");
  },
  "掃射光陣時間表：名目 17.55 秒、Daze 19.05 秒；定向光束偏角組：生命 > 0.6 三道、= 0.6 與以下五道"(t) {
    const m = content.get(BOSS).params.moves;
    const s = barrageSchedule(m.beamBarrage);
    t.ok(near(s.nominal, 17.55, 1e-5) && near(s.daze, 19.05, 1e-5), `${s.nominal} / ${s.daze}`);
    const e = { moves: m, maxHp: 100 };
    t.eq([beamAtkAngles({ ...e, hp: 100 }).length, beamAtkAngles({ ...e, hp: 60.5 }).length, beamAtkAngles({ ...e, hp: 60.00000238418579 }).length, beamAtkAngles({ ...e, hp: 30 }).length], [3, 3, 5, 5]);
  },
  "房間裡打 20 秒：首領移到場中、不會走；先召喚、之後定向光束（預警的 sourceId 是首領）、打到英雄"(t) {
    const w = jail();
    const b = ready(w);
    t.eq([b.x, b.y], [22, 22], "場地中心");
    for (let i = 0; i < 60 * 20; i++) { stepWorld(w, idle({ mx: Math.sin(i / 70) * 0.5 })); w.hero.hp = w.hero.maxHp; }
    t.eq([b.x, b.y], [22, 22], "不會走");
    const acts = w.eventLog.filter((ev) => ev.kind === "enemy.action" && ev.entityId === b.id).map((ev) => ev.action);
    t.eq(acts[0], "summon", "召喚優先");
    t.ok(acts.filter((a) => a === "beamAtk").length >= 2, `定向光束 ${acts.join(",")}`);
    t.ok(!acts.includes("lightning") && !acts.includes("beamBarrage"), "滿血沒有主技能");
    t.ok(teleOf(w, b).length >= 6, `預警 ${teleOf(w, b).length}`);
    t.ok(w.eventLog.some((ev) => ev.kind === "hit" && ev.targetType === "hero" && ev.sourceId === b.id), "打到英雄");
    t.eq(w.entities.filter((e) => e.alive && e.summonerId === b.id).length, 4, "召喚 4 隻（3 種＋1 位英雄）");
  },
  "四組招式都能直接施放、有預警、跑 22 秒不出錯"(t) {
    for (const name of ["beamAtk", "beamBarrage", "lightning", "summon"]) {
      const w = jail();
      const b = ready(w, true);
      fresh(w, b);
      w.hero.x = b.x; w.hero.y = b.y + 6;
      MOVES[name](w, b);
      steps(w, 60 * 22);
      const tele = teleOf(w, b).length;
      t.ok(tele > 0, `${name}：預警 ${tele}`);
      t.ok(w.eventLog.some((ev) => ev.kind === "enemy.action" && ev.entityId === b.id && ev.action === name), `${name} 動作`);
      t.ok(b.alive && !b.action, `${name} 結束`);
      if (name === "summon") t.eq(w.eventLog.filter((ev) => ev.kind === "enemy.summon").length, 4);
    }
  },
  "定向光束：預警 0.75 秒 → 每角一道光束；三道（滿血）／五道（≤ 0.6）；每道只打一次、1.1475×AP 光；Daze 1.65"(t) {
    for (const [hp, n] of [[1, 3], [0.5, 5]]) {
      const w = jail();
      const b = ready(w, true);
      fresh(w, b);
      b.hp = b.maxHp * hp;
      w.hero.x = b.x; w.hero.y = b.y + 4; // 近距：多道光束重疊
      w.hero.moving = false;
      MOVES.beamAtk(w, b);
      const warns = teleOf(w, b).filter((ev) => ev.shape.kind === "rect" && near(ev.shape.width, 1.35) && near(ev.shape.length, 40));
      t.eq(warns.length, n, `預警 ${warns.length}`);
      t.eq(warns[0].hitTick - warns[0].startTick, 45, "0.75 秒");
      t.ok(near(b.dir, Math.PI / 2 + 10 * DEG, 1e-6), "轉向第一角（預測角＋10°）");
      const hp0 = w.hero.hp;
      steps(w, 44, false);
      t.eq(w.hero.hp, hp0, "預警中沒有傷害");
      steps(w, 40, false);
      const hits = w.eventLog.filter((ev) => ev.kind === "hit" && ev.targetType === "hero" && ev.sourceId === b.id);
      t.ok(hits.length >= 1 && hits.length <= n, `命中 ${hits.length}`);
      t.ok(b.action?.name === "beamAtk", "還在 Daze");
      steps(w, 30);
      t.ok(!b.action, "Daze 結束");
    }
  },
  "傷害倍率：定向光束的光束（×1.35）是掃射光束（×1）的 1.35 倍；光屬性"(t) {
    const w = jail();
    const b = ready(w, true);
    fresh(w, b);
    w.hero.x = b.x + 6; w.hero.y = b.y;
    const hitOf = (tag) => w.eventLog.find((ev) => ev.kind === "hit" && ev.targetType === "hero" && ev.tag === tag);
    spawnBeam(w, b, 0, 0, 0, 0.1, 1.35, "lightA");
    w.hero.invulnUntil = 0;
    spawnBeam(w, b, 0, 0, 0, 0.1, 1, "lightB");
    const a = hitOf("lightA"), c = hitOf("lightB");
    t.ok(a && c, "兩道都打到");
    t.ok(near(a.amount / c.amount, 1.35, 0.02), `比例 ${(a.amount / c.amount).toFixed(3)}`);
    t.eq([a.element, a.dmgType], ["light", "magic"]);
  },
  "首領釘在原地：英雄貼身推擠、擊退攻擊 5 秒後仍在場地中心"(t) {
    const w = jail();
    const b = ready(w, true);
    fresh(w, b);
    for (let i = 0; i < 60 * 5; i++) {
      const dx = b.x - w.hero.x, dy = b.y - w.hero.y, d = Math.hypot(dx, dy) || 1;
      stepWorld(w, idle({ mx: dx / d, my: dy / d, attack: i % 20 === 0, ax: b.x, ay: b.y }));
      w.hero.hp = w.hero.maxHp;
      if (i % 30 === 0) dealDamage(w, { source: w.hero, target: b, base: 10, type: "physical", knockback: { dist: 3, time: 0.2 } });
    }
    t.ok(Math.hypot(w.hero.x - b.x, w.hero.y - b.y) < 4, "英雄貼身");
    t.ok(Math.hypot(b.x - 22, b.y - 22) < 0.05, `首領位置 (${b.x.toFixed(3)}, ${b.y.toFixed(3)})`);
  },
  "光束子體：固定光束對站在上面的人每 ≥ 0.25 秒打一次（每 0.025 秒查）；旋轉光束照 EaseInQuad 從 x 轉到 y（不取最短弧）"(t) {
    const w = jail();
    const b = ready(w, true);
    fresh(w, b);
    w.hero.x = b.x + 6; w.hero.y = b.y;
    const inst = spawnBeam(w, b, 0, 0, 0, 2, 1, "lightTest");
    const ticksOf = [];
    for (let i = 0; i < 60 * 2.2; i++) {
      const n0 = w.eventLog.length;
      stepWorld(w, idle()); w.hero.hp = w.hero.maxHp; w.hero.invulnUntil = 0;
      if (w.eventLog.slice(n0).some((ev) => ev.kind === "hit" && ev.targetType === "hero" && ev.sourceId === b.id)) ticksOf.push(w.tick);
    }
    t.ok(ticksOf.length >= 7 && ticksOf.length <= 9, `命中 ${ticksOf.length} 次`);
    for (let i = 1; i < ticksOf.length; i++) t.ok(ticksOf[i] - ticksOf[i - 1] >= 15, "間隔 ≥ 0.25 秒");
    t.ok(inst.done, "時間到就銷毀");
    // 旋轉：315 → 405（跨 360，照數值 Lerp）
    fresh(w, b);
    const r = spawnBeam(w, b, 0, 315, 405, 2, 1, "lightTest");
    steps(w, 60);
    const want = (315 + 90 * easeInQuad(r.beam.age / 2)) * DEG;
    t.ok(near(r.beam.vis.shape.dir, want, 1e-9), "半程角度＝EaseInQuad");
    t.ok(r.beam.vis.shape.dir > 315 * DEG && r.beam.vis.shape.dir < 340 * DEG, "前半慢（ease in）");
  },
  "掃射光陣：放招前鎖定過場，過場後才開始；四段預警（只標起始角）→ 旋轉光束；Daze 19.05 秒；站在起始角上會被打"(t) {
    let found = false;
    for (let seed = 1; seed <= 20 && !found; seed++) {
      const w = jail({ seed });
      const b = ready(w, true);
      fresh(w, b, false);
      b.ai.summonCd = 1e9;
      b.hp = b.maxHp * 0.5;
      b.ai.lastMain = w.enemyClock - 60 * 40;
      const got = decide(w, b);
      if (got !== "beamBarrage") continue;
      found = true;
      t.ok(w.cutscene && b.ai.pending === "beamBarrage" && !b.action, "先開過場、還沒施放");
      t.ok(!canCast(w, b, "beamAtk"), "等待中不放別的招");
      let castTick = null, castClock = 0;
      for (let i = 0; i < 60 * 5 && castTick === null; i++) { steps(w, 1); if (b.action?.name === "beamBarrage") { castTick = w.tick; castClock = w.enemyClock; } }
      t.ok(castTick !== null && !w.cutscene, "過場結束後施放");
      const warns = teleOf(w, b).filter((ev) => ev.shape.kind === "rect" && !ev.beam);
      t.eq(warns.length, 4, "第一段 4 道預警");
      t.eq(warns[0].hitTick - warns[0].startTick, 72, "1.2 秒");
      // 站在第一道的起始角上（base＋6°，距離 8）
      const base = b.ai.instances.find((x) => x.kind === "barrage").base;
      w.hero.x = b.x + Math.cos(base + 6 * DEG) * 8; w.hero.y = b.y + Math.sin(base + 6 * DEG) * 8;
      let hit = false;
      for (let i = 0; i < 80; i++) { stepWorld(w, idle()); w.hero.invulnUntil = 0; w.hero.hp = w.hero.maxHp; if (w.eventLog.some((ev) => ev.kind === "hit" && ev.targetType === "hero" && ev.sourceId === b.id)) hit = true; }
      t.ok(hit, "被起始光束打到");
      const dz = dazeTicks(w, b, "beamBarrage", castClock);
      t.ok(Math.abs(dz - Math.round(60 * 19.05)) <= 1, `Daze 19.05 秒（${dz} tick）`);
      const beams = w.eventLog.filter((ev) => ev.kind === "telegraph" && ev.beam && ev.sourceId === b.id).length;
      t.eq(beams, 4 + 4 + 4 + 8, "20 道光束");
    }
    t.ok(found, "某個種子抽到掃射光陣");
  },
  "主技能：建立後要等 12−12×M 秒；滿血不放；生命 0.7 → 追跡雷落（掃射門檻 0.66＋0.1×M）；到期時一定先抽一次亂數"(t) {
    const w = jail({ special: 0.25 });
    const b = ready(w);
    const since = (w.enemyClock - b.ai.lastMain) / 60 - 23;
    t.ok(since >= 0 && since < 12 - 3, `建立後 ${since.toFixed(2)} 秒`);
    fresh(w, b, false);
    b.ai.summonCd = 1e9;
    b.ai.lastMain = w.enemyClock - 60 * 32 + 1; // 35 − 3 − 1 tick：還沒到期
    t.ok(!mainDue(w, b), "還沒到期");
    b.ai.lastMain -= 1;
    t.ok(!mainDue(w, b), "等號不算（嚴格大於）");
    b.ai.lastMain -= 1;
    t.ok(mainDue(w, b), "到期");
    const d0 = w.rng.draws;
    b.cooldowns.beamAtk = Infinity;
    t.eq(decide(w, b), null, "滿血：沒有主技能、定向光束冷卻中");
    t.eq(w.rng.draws - d0, 1, "抽一次 Random.value");
    b.hp = b.maxHp * 0.7;
    t.eq(decide(w, b), "lightning", "0.7 → 追跡雷落");
    t.eq(b.ai.lastMain, w.enemyClock, "成功才記 lastMain");
  },
  "追跡雷落：施法 0.25 → 10 發、每 1 秒；每發圓 r3 預警 1.25、1.2×AP 光；沒有目標時沿用前方 3 格；Daze 11.25"(t) {
    const w = jail();
    const b = ready(w, true);
    fresh(w, b);
    b.dir = 0;
    w.hero.hittable = false; // 沒有可選目標：全部落在初始點（首領前方 3）
    const c0 = w.enemyClock;
    MOVES.lightning(w, b);
    steps(w, 60 * 11);
    const bolts = teleOf(w, b).filter((ev) => ev.shape.kind === "circle" && near(ev.shape.r, 3));
    t.eq(bolts.length, 10);
    t.ok(bolts.every((ev) => near(ev.shape.x, b.x + 3, 1e-6) && near(ev.shape.y, b.y, 1e-6)), "沿用前方 3 格");
    t.eq(bolts[0].hitTick - bolts[0].startTick, 75, "1.25 秒");
    t.eq(bolts[1].startTick - bolts[0].startTick, 60, "間隔 1 秒");
    const dz = dazeTicks(w, b, "lightning", c0);
    t.ok(Math.abs(dz - Math.round(60 * 11.25)) <= 1, `施法 0.25＋Daze 11（${dz} tick）`);
    // 有目標：落在英雄附近（預測＋半徑 3 內）
    w.hero.hittable = true;
    fresh(w, b);
    w.hero.x = b.x + 8; w.hero.y = b.y + 2;
    MOVES.lightning(w, b);
    steps(w, 60 * 4);
    const near3 = teleOf(w, b).filter((ev) => ev.shape.kind === "circle" && near(ev.shape.r, 3));
    t.ok(near3.length >= 3 && near3.every((ev) => Math.hypot(ev.shape.x - w.hero.x, ev.shape.y - w.hero.y) <= 3.01), "瞄準英雄");
    t.ok(w.eventLog.some((ev) => ev.kind === "hit" && ev.targetType === "hero" && ev.sourceId === b.id), "打到英雄");
  },
  "環衛召集：冰／暗／火／冰 四隻、在英雄身旁 3–5.5 格、summonerId＝首領、不是 boss；首領自盾 4 面 7.5%；Daze 7.9"(t) {
    const w = jail();
    const b = ready(w, true);
    fresh(w, b);
    t.eq(summonCount(w, b), 4);
    b.shields = [];
    const hx = w.hero.x, hy = w.hero.y, c0 = w.enemyClock;
    MOVES.summon(w, b);
    steps(w, 60 * 1.5);
    const adds = w.entities.filter((e) => e.alive && e.summonerId === b.id);
    t.eq(adds.map((e) => e.contentId), [...ELEMENTALS, ELEMENTALS[0]]);
    t.ok(adds.every((e) => !e.boss && Math.hypot(e.x - hx, e.y - hy) <= 5.6), "英雄身旁");
    t.eq(b.shields.length, 4, "自盾各自一面");
    t.ok(b.shields.every((s) => near(s.amount, b.maxHp * 0.075, 1e-3)), "0.075×最大生命");
    const dz = dazeTicks(w, b, "summon", c0);
    t.ok(Math.abs(dz - Math.round(60 * 7.9)) <= 1, `Daze 7.9 秒（${dz} tick）`);
  },
  "召喚冷卻：人口倍率 Lerp(0.7, 4)（有 clamp）；召喚物活著時冷卻變慢、清掉後變快"(t) {
    const w = jail();
    const b = ready(w, true);
    fresh(w, b);
    t.eq(fieldPopulation(w), 2, "只有首領");
    t.ok(near(summonCooldownMult(w, b), 0.7, 1e-6), "空場 0.7");
    MOVES.summon(w, b);
    steps(w, 60 * 2);
    t.ok(fieldPopulation(w) > 6, `人口 ${fieldPopulation(w)}`);
    t.ok(near(summonCooldownMult(w, b), 4), "超過上限夾在 4");
    const cd0 = b.ai.summonCd, k0 = w.enemyClock;
    steps(w, 60 * 4);
    const sec = (w.enemyClock - k0) / 60;
    t.ok(near(cd0 - b.ai.summonCd, sec / 4, 0.01), `${sec.toFixed(2)} 秒只走 1/4（${(cd0 - b.ai.summonCd).toFixed(3)}）`);
    for (const e of w.entities.filter((x) => x.alive && x.summonerId === b.id)) { e.invulnUntil = 0; e.shields = []; dealDamage(w, { source: w.hero, target: e, base: 99999, type: "true" }); }
    const cd1 = b.ai.summonCd, k1 = w.enemyClock;
    steps(w, 60);
    t.ok(near(cd1 - b.ai.summonCd, (w.enemyClock - k1) / 60 / 0.7, 0.03), "空場時 1 秒走 1.43 秒");
  },
  "三種外區元素在囚庭裡活動 10 秒不出錯、會出招；找不到內容時改召曙塵"(t) {
    for (const id of ELEMENTALS) {
      const w = jail();
      const b = ready(w, true);
      fresh(w, b);
      const s = createEnemy(w, id, w.hero.x + 3, w.hero.y - 3, { scale: w.encounter.scale, mirage: false });
      s.summonerId = b.id;
      steps(w, 60 * 10);
      t.ok(w.eventLog.some((ev) => (ev.kind === "telegraph" && ev.sourceId === s.id) || (ev.kind === "projectile.spawn") || (ev.kind === "enemy.action" && ev.entityId === s.id)), `${id} 會出招`);
    }
    const w = jail();
    t.eq(resolveSummon(w, "enemy.nope", "enemy.light_mote"), "enemy.light_mote");
    t.eq(resolveSummon(w, ELEMENTALS[1], "enemy.light_mote"), ELEMENTALS[1]);
    const b = ready(w, true);
    fresh(w, b);
    const mote = createEnemy(w, "enemy.light_mote", w.hero.x + 4, w.hero.y, { scale: w.encounter.scale, mirage: false });
    steps(w, 60 * 6);
    t.ok(teleOf(w, mote).length > 0, "曙塵會脈衝");
  },
  "首領倒下：召喚物一起倒、算勝利；光牢消融（旗標、字卡、推鏡）、判定與實例全部收掉"(t) {
    const w = jail();
    const b = ready(w, true);
    fresh(w, b);
    MOVES.summon(w, b);
    steps(w, 60 * 2);
    MOVES.lightning(w, b);
    steps(w, 60 * 2);
    t.ok(w.entities.some((e) => e.alive && e.summonerId === b.id), "有召喚物");
    fatal(w, b);
    t.ok(!b.alive && !w.entities.some((e) => e.alive && e.summonerId === b.id), "一起倒下");
    t.ok(w.flags.bossDefeated, "勝利");
    t.ok(w.flags.lightJailFade && w.flags.lightJailFade.fadeDuration === 3 && w.flags.lightJailFade.decalTarget === 0.9, "光牢淡出旗標");
    t.ok(w.eventLog.some((ev) => ev.kind === "boss.ultimate" && ev.subKind === "lightDawn"), "字卡");
    t.ok(!w.entities.some((e) => e.alive && e.type === "area" && e.sourceId === b.id), "判定收掉");
    t.eq(b.ai.instances.length, 0);
    steps(w, 60 * 4);
    t.ok(w.flags.cleared, "清房");
  },
  "實戰：低血量 150 秒（3 個種子）四招都會出、沒有錯誤"(t) {
    for (const seed of [3, 7, 19]) {
      const w = jail({ seed, damage: 0.2 });
      const b = ready(w);
      b.hp = b.maxHp * 0.5;
      for (let i = 0; i < 60 * 150; i++) { stepWorld(w, idle({ mx: Math.sin(i / 90) * 0.7, my: Math.cos(i / 130) * 0.5 })); w.hero.hp = w.hero.maxHp; if (b.hp < b.maxHp * 0.3) b.hp = b.maxHp * 0.5; }
      const acts = new Set(w.eventLog.filter((ev) => ev.kind === "enemy.action" && ev.entityId === b.id).map((ev) => ev.action));
      t.ok(acts.has("summon") && acts.has("beamAtk") && (acts.has("lightning") || acts.has("beamBarrage")), `種子 ${seed}：${[...acts].join(",")}`);
      t.ok(b.alive, "首領還在");
    }
  },
  "繪製器：六種姿態都畫得出來、首領尺寸、有光點；浮動影格；曙塵與場景物件"(t) {
    const seen = new Set();
    for (const mode of ["idle", "aim", "fire", "barrage", "storm", "summon"]) for (const action of ["idle", "windup", "charge"]) {
      const s = paintLightWarden({ action, moving: false, hover: true, frame: 1, facingLeft: action === "windup", flags: { mode } });
      // 新風格（樣板 A）的圖會裁掉四周空白，尺寸隨姿態變：檢查落在首領的合理範圍、錨點在圖內、沒有碰到畫布邊
      t.ok(s.buf.w >= 60 && s.buf.w <= 176 && s.buf.h >= 88 && s.buf.h <= 176 && s.lights.length >= 2 && s.ax > 0 && s.ax < s.buf.w && s.ay > 80 && !s.clipped, `${mode}/${action}`);
      if (action === "idle") seen.add(s.buf.w + "x" + s.buf.h + ":" + Array.from(s.buf.data).reduce((h, v) => (h * 31 + v) >>> 0, 0));
    }
    t.eq(seen.size, 6, "六種姿態六張不同的圖");
    // 新風格的浮動看循環格 cycle（src/render/enemy_anim.js），不看舊的 frame
    const a = paintLightWarden({ action: "idle", state: "idle", t: 0, cycle: 0, hover: true, frame: 0, facingLeft: false, flags: { mode: "idle" } });
    const c = paintLightWarden({ action: "idle", state: "idle", t: 0, cycle: 4, hover: true, frame: 2, facingLeft: false, flags: { mode: "idle" } });
    t.ok(a.ay !== c.ay || a.buf.w !== c.buf.w || a.buf.data.some((v, i) => v !== c.buf.data[i]), "浮動影格");
    const st = paintLightWarden({ action: "idle", hover: true, frame: 0, facingLeft: false, flags: { mode: "storm" } });
    t.ok(st.buf.w !== a.buf.w || st.buf.h !== a.buf.h || st.buf.data.some((v, i) => v !== a.buf.data[i]), "姿態改變外觀");
    const noFlags = paintLightWarden({ action: "windup", moving: false, frame: 0, facingLeft: false });
    t.ok(noFlags.buf.w >= 60 && noFlags.buf.data.some((v) => v), "沒有 flags 也能畫");
    const m = paintLightMote({ action: "idle", frame: 0, hover: true, facingLeft: false });
    t.ok(m.buf.w >= 12 && m.buf.w <= 32 && m.lights.length === 1, "曙塵");
    const pr = paintLightJailPrism({ w: 1.6, h: 1.6 }), sh = paintLightShardCluster({ w: 3, h: 2.4 });
    t.ok(pr.buf.data.some((v) => v) && sh.buf.data.some((v) => v), "場景物件");
  },
};

export default tests;
