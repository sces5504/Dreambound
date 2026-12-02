// 空殼巡獵者（docs/zones/special_obliviax.md）：空殼獵巢首領房、決策順序與亂數耗用、10 個 At 配置（含不派送的幻影攻陣與黑曜承影）、繪製器。
import { createContent } from "../src/content/index.js";
import { newRun } from "../src/run/run.js";
import { createWorld, stepWorld, ticks } from "../src/sim/world.js";
import { dealDamage, killEntity } from "../src/sim/combat.js";
import { createRng, nextFloat } from "../src/sim/rng.js";
import { MOVES, decide } from "../src/sim/batches/zone_special_obliviax.js";
import { scatterSeeds, turretPoint } from "../src/sim/batches/zone_special_obliviax_moves.js";
import { chargeTimeline, protectSeconds, ringRadii, startSpawner, spawnPhantom } from "../src/sim/batches/zone_special_obliviax_charge.js";
import { yawToDir, unsignedYaw, roundEven } from "../src/sim/batches/zone_special_obliviax_kit.js";
import { paintObliviaxHunter, paintObliviaxPhantom } from "../src/render/zone_packs/zone_special_obliviax.js";

const content = createContent();
const BOSS = "enemy.obliviax_hunter", CLONE = "enemy.obliviax_phantom";
const idle = (o = {}) => ({ mx: 0, my: 0, ax: 0, ay: 0, attack: false, q: false, w: false, e: false, r: false, dodge: false, interact: false, dismantle: false, ...o });

/** 英雄走進空殼獵巢，對上空殼巡獵者（傷害倍率低，不容易死）。 */
function nest({ damage = 0.3, seed = 11, special = 0.25 } = {}) {
  const eq = newRun(content, { seed: 1, heroId: "hero.verdedge" }).equipment;
  const encounter = { kind: "boss", boss: BOSS, scale: { hp: 1, damage, specialSkill: special }, initialDelay: 0.1 };
  const w = createWorld({ content, roomId: "room.obliviax_nest", roomSeed: seed, nodeType: "boss", depth: 1, encounter, heroSetup: { heroId: "hero.verdedge", equipment: eq, hp: null } });
  w.eventLog = [];
  return w;
}
const boss = (w) => w.entities.find((e) => e.alive && e.contentId === BOSS);
const clones = (w) => w.entities.filter((e) => e.alive && e.contentId === CLONE);
/** 走進房間、跑完登場演出，直到首領初始化（AI 開始）。 */
function ready(w) {
  for (let i = 0; i < 60 * 10; i++) { stepWorld(w, idle({ my: i < 50 ? -1 : 0 })); w.hero.hp = w.hero.maxHp; const b = boss(w); if (b?.ai.init) return b; }
  throw new Error("首領沒有開始");
}
const steps = (w, n, keepAlive = true, cmd = idle()) => { for (let i = 0; i < n; i++) { stepWorld(w, cmd); if (keepAlive) { w.hero.hp = w.hero.maxHp; } } };
/** 讓首領從乾淨狀態直接放招：清動作、解除出生定身、凍住 AI（全部冷卻無限、不週期換位、不連鎖）。 */
function fresh(w, b) {
  b.action = null; b.ai.dazeUntil = 0; b.ai.chainTime = -Infinity; b.ai.lastShadowWalk = Infinity;
  for (const mv of Object.keys(b.moves)) b.cooldowns[mv] = Infinity;
  w.eventLog.length = 0;
}
const tele = (w, b, pred = () => true) => w.eventLog.filter((ev) => ev.kind === "telegraph" && ev.sourceId === b.id && pred(ev));
const near = (a, b, eps = 1e-6) => Math.abs(a - b) <= eps;
/** 找一個種子，讓亂數流的前幾抽符合條件（測試決策分支用）。 */
function seedWhere(pred, n) {
  for (let s = 1; s < 200000; s++) {
    const r = createRng(s), xs = [];
    for (let i = 0; i < n; i++) xs.push(nextFloat(r));
    if (pred(xs)) return createRng(s);
  }
  throw new Error("找不到種子");
}

const tests = {
  "規格數值：生命 15000、AD／AP 70、移速 5.83、不可阻擋；招式冷卻／通道／係數照 obliviax_parameters.json；幻軀不是 boss"(t) {
    const p = content.get(BOSS).params, m = p.moves;
    t.eq([p.hp, p.ad, p.ap, p.armor, p.speed, p.radius, p.unstoppable, p.skillChance], [15000, 70, 70, 0, 5.83, 1, true, 0.2]);
    t.eq([p.shadowWalkInterval, p.shadowWalkCloseChance, p.shadowWalkFarChance, p.shadowWalkThresholdOffset, p.spawnDaze], [[1.5, 6], 0.35, 0.75, 1, 3.5]);
    t.eq([m.atk.cooldown, m.atk.channel, m.atk.post, m.atk.coef, m.atk.dash, m.atk.dashTime, m.atk.knockback, m.atk.range], [1.6, 0.45, 0.55, 1.2, 5, 0.25, 2, 5]);
    t.eq([m.dashAtk.cooldown, m.dashAtk.coef, m.dashAtk.telegraph, m.dashAtk.dashTime, m.dashAtk.width, m.dashAtk.length, m.dashAtk.range], [12, 2, 0.8, 0.3, 5.5, 16, 11]);
    t.eq([m.turnAtk.cooldown, m.turnAtk.channel, m.turnAtk.coef, m.turnAtk.radius, m.turnAtk.seedCoef, m.turnAtk.seedRadius, m.turnAtk.count, m.turnAtk.minCount], [15, 1, 1.8, 6, 2, 3.5, 12, 8]);
    t.eq([m.turretMode.cooldown, m.turretMode.shots, m.turretMode.interval, m.turretMode.coef, m.turretMode.delay, m.turretMode.radius], [20, 20, 0.125, 1.3, 0.75, 1.5]);
    t.eq([m.needleAtk.cooldown, m.needleAtk.stance, m.needleAtk.count, m.needleAtk.armor, m.needleAtk.coef, m.needleAtk.hpCap, m.needleAtk.stun, m.needleAtk.hpMin, m.needleAtk.hpMax], [60, 4.5, 4, 200, 2.5, 0.5, 2, 0.125, 0.6666]);
    t.eq([m.artillery.cooldown, m.artillery.channel, m.artillery.count, m.artillery.interval, m.artillery.coef, m.artillery.targeting, m.artillery.hp], [18, 0.65, 40, 0.075, 0.8, 0.24, 0.7111]);
    t.eq([m.backStep.cooldown, m.backStep.coef, m.backStep.element, m.backStep.radius, m.backStep.near, m.backStep.distance, m.backStep.stun, m.backStep.hp], [12, 2.8, "dark", 24, 8, 9, 1.25, 0.4555]);
    t.eq([m.shadowWalk.appearDistance, m.shadowWalk.disappear, m.shadowWalk.appear, m.shadowWalk.post, m.shadowWalk.range], [4, 0.35, 0.1, 0.35, 20]);
    t.eq([m.chargeSequence.cooldown, m.chargeSequence.shieldRatio, m.chargeSequence.lineCoef, m.chargeSequence.firstCoef, m.chargeSequence.ringCoef, m.chargeSequence.missileCoef], [30, 0.15, 2, 2.5, 2, 0.3]);
    t.eq([m.laugh.cooldown, m.laugh.duration], [36000, 3]);
    t.eq([p.death.uniqueReward, p.death.uniqueChance], ["skill.shout_of_oblivion", 1]);
    t.ok(content.get("skill.shout_of_oblivion"), "獨特獎勵記憶存在");
    const c = content.get(CLONE);
    t.eq([c.params.hp, c.params.ad, c.params.ap, c.params.speed, c.params.radius], [100, 60, 80, 5, 0.45]);
    t.ok(!c.boss, "幻軀不能標 boss");
    const room = content.get("room.obliviax_nest").params;
    t.eq([room.type, room.theme, room.specialBoss, room.arena.radius, room.w, room.h], ["boss", "obliviaxNest", BOSS, 22, 50, 50]);
  },
  "房間裡打 20 秒：會出招（預警的 sourceId 是首領）、打到英雄、普攻左右突斬"(t) {
    const w = nest();
    const b = ready(w);
    for (let i = 0; i < 60 * 20; i++) { stepWorld(w, idle({ mx: Math.sin(i / 70) * 0.5 })); w.hero.hp = w.hero.maxHp; }
    t.ok(tele(w, b).length >= 3, `預警 ${tele(w, b).length}`);
    t.ok(w.eventLog.some((ev) => ev.kind === "hit" && ev.targetType === "hero" && ev.sourceId === b.id), "打到英雄");
    t.ok(w.eventLog.some((ev) => ev.kind === "enemy.action" && ev.entityId === b.id && ev.action === "atk"), "普攻");
    t.ok(b.alive && !w.flags.bossDefeated);
  },
  "低血長戰：90 秒內出過大部分招式（陣針、落砲、退步只在低血解鎖）"(t) {
    const w = nest({ seed: 5 });
    const b = ready(w);
    b.hp = Math.round(b.maxHp * 0.4);
    for (let i = 0; i < 60 * 90; i++) { stepWorld(w, idle({ mx: Math.sin(i / 90) * 0.6, my: Math.cos(i / 130) * 0.4 })); w.hero.hp = w.hero.maxHp; }
    const seen = new Set(w.eventLog.filter((ev) => ev.kind === "enemy.action" && ev.entityId === b.id).map((ev) => ev.action));
    for (const mv of ["atk", "shadowWalk", "dashAtk", "turretMode"]) t.ok(seen.has(mv), `${mv}（看到 ${[...seen]}）`);
    t.ok(seen.size >= 6, `招式種類 ${[...seen]}`);
    t.ok(!seen.has("chargeSequence"), "幻影攻陣不在主 AI 派送鏈（規格未證實）");
  },
  "10 個 At 配置都能直接施放：有預警或彈體、跑完不出錯（笑沒有傷害，看動作事件）"(t) {
    for (const name of Object.keys(MOVES)) {
      const w = nest();
      const b = ready(w);
      fresh(w, b);
      w.hero.x = b.x; w.hero.y = b.y + 6;
      if (name === "laugh") { MOVES.laugh(w, b); steps(w, 60 * 4); t.ok(w.eventLog.some((ev) => ev.kind === "enemy.action" && ev.action === "laugh"), "笑"); continue; }
      MOVES[name](w, b);
      steps(w, 60 * (name === "chargeSequence" ? 24 : 9));
      const tl = tele(w, b).length, pr = w.eventLog.filter((ev) => ev.kind === "projectile.spawn").length;
      t.ok(tl + pr > 0, `${name}：預警 ${tl}、彈體 ${pr}`);
      t.ok(b.alive, `${name} 後首領還在`);
      t.ok(!b.ai.needle && (b.armor ?? 0) === 0, `${name}：護甲還原`);
    }
  },
  "決策：p＝0.2×0.25；未解鎖的段落不抽亂數（滿血 3 抽、<0.7111 4 抽、<0.6666 5 抽、<0.4555 6 抽）；定點獵射分支沒目標也 return；週期換位到期多抽 2 次並重設"(t) {
    const w = nest();
    const b = ready(w);
    fresh(w, b);
    w.hero.x = b.x; w.hero.y = b.y + 3;
    const draws = (hp) => { b.hp = b.maxHp * hp; const d0 = w.rng.draws; const r = decide(w, b); return [w.rng.draws - d0, r.cast, r.consumed]; };
    t.eq(draws(1), [3, null, false]);
    t.eq(draws(0.7), [4, null, false]); // 0.7 < 0.7111 落砲解鎖；0.7 ≥ 0.6666 陣針不抽
    t.eq(draws(0.6), [5, null, false]);
    t.eq(draws(0.4), [6, null, false]);
    t.eq(draws(0.1), [6, null, false], "陣針低於 0.125 仍先抽亂數（下界在最後才檢查）");
    // 週期換位：到期 → 抽間隔＋機率（耗 2 抽），不論成敗這輪都不追擊，時鐘重設
    b.hp = b.maxHp; b.ai.lastShadowWalk = w.enemyClock - ticks(10);
    const d0 = w.rng.draws, r = decide(w, b);
    t.eq([w.rng.draws - d0, r.consumed], [5, true]);
    t.eq(b.ai.lastShadowWalk, w.enemyClock);
    t.ok(b.ai.shadowInterval >= 1.5 && b.ai.shadowInterval <= 6);
    // 定點獵射：第三抽 < p 且可施放 → 選最遠英雄；英雄不在 → 不施放但仍 return（不抽後面的）
    b.cooldowns.turretMode = 0;
    w.rng = seedWhere((x) => x[0] >= 0.05 && x[1] >= 0.05 && x[2] < 0.05, 3);
    t.eq(decide(w, b).cast, "turretMode");
    w.rng = seedWhere((x) => x[0] >= 0.05 && x[1] >= 0.05 && x[2] < 0.05, 3);
    w.hero.alive = false;
    b.hp = b.maxHp * 0.3;
    const d1 = w.rng.draws, r2 = decide(w, b);
    w.hero.alive = true;
    t.eq([w.rng.draws - d1, r2.cast, r2.consumed], [3, null, true]);
  },
  "連鎖暗隙換位：普攻結束後的請求 1.5 秒內（嚴格）→ 重設普攻冷卻、換位、不抽亂數"(t) {
    const w = nest();
    const b = ready(w);
    fresh(w, b);
    w.hero.x = b.x; w.hero.y = b.y + 5; // 在暗隙換位射程 20 內
    b.cooldowns.shadowWalk = 0;
    b.cooldowns.atk = w.enemyClock + 999;
    b.ai.chainTime = w.enemyClock - ticks(1.5);
    t.eq(decide(w, b).cast === "shadowWalk", false, "剛好 1.5 秒不算");
    b.ai.chainTime = w.enemyClock - ticks(1.4);
    const d0 = w.rng.draws, r = decide(w, b);
    t.eq([r.cast, w.rng.draws - d0, b.cooldowns.atk, b.ai.chainTime], ["shadowWalk", 0, 0, -Infinity]);
    // 普攻結束時擲連鎖請求：特殊技能倍率 1 必定記下
    const w2 = nest({ special: 1 });
    const b2 = ready(w2);
    fresh(w2, b2);
    MOVES.atk(w2, b2);
    steps(w2, ticks(0.45 + 0.25) + 2);
    t.ok(b2.ai.chainTime > -Infinity, "請求已記");
    const at = tele(w2, b2)[0];
    t.eq([at.shape.kind, near(at.shape.width, 2.1), near(at.shape.length, 9.1)], ["rect", true, true]);
    t.eq(at.hitTick - at.startTick, ticks(0.45 + 0.075), "grace 0.075 後判定");
  },
  "直線貫衝：高血一衝、中血兩衝、低血三衝；預警 0.8／0.615／0.5；擊退＝到終點距離＋3"(t) {
    const count = (hp) => {
      const w = nest();
      const b = ready(w);
      fresh(w, b);
      w.hero.x = b.x + 9; w.hero.y = b.y + 9;
      b.hp = b.maxHp * hp;
      MOVES.dashAtk(w, b);
      steps(w, 60 * 4);
      return tele(w, b, (ev) => ev.shape.kind === "rect" && near(ev.shape.width, 5.5)).map((ev) => ev.hitTick - ev.startTick);
    };
    t.eq(count(1), [ticks(0.8)]);
    t.eq(count(0.6), [ticks(0.8), ticks(0.8 / 1.3)]);
    t.eq(count(0.2), [ticks(0.8), ticks(0.8 / 1.3), ticks(0.8 / 1.6)]);
    t.eq(count(1 - 0.3333), [ticks(0.8), ticks(0.8 / 1.3)], "等號可續");
    // 擊退：英雄站在衝刺路線上，命中後被推到終點外 3 格
    const w = nest();
    const b = ready(w);
    fresh(w, b);
    w.hero.x = b.x; w.hero.y = b.y + 4;
    MOVES.dashAtk(w, b);
    steps(w, 2);
    const dest = b.action.data.dash.dest, dir = b.action.data.dash.dir;
    let k = null, expect = 0;
    for (let i = 0; i < ticks(1) && !k; i++) {
      stepWorld(w, idle()); w.hero.hp = w.hero.maxHp;
      if (w.eventLog.some((ev) => ev.kind === "hit" && ev.targetType === "hero" && ev.tag === "obliviaxDash")) { k = w.hero.knock; expect = Math.hypot(w.hero.x - dest.x, w.hero.y - dest.y) + 3; }
    }
    t.ok(k, "命中並擊退");
    t.ok(near(k.dir, dir, 1e-9), "沿衝刺方向擊退");
    t.ok(near(k.remaining, expect, 1e-6), `擊退距離＝到終點距離＋3（${k.remaining.toFixed(3)} vs ${expect.toFixed(3)}）`);
    t.ok(near(k.speed, expect / 0.5, 1e-6), "0.5 秒");
  },
  "環掃散種：先 r6 1.8×AD；種子數 max(8, ceil(12×倍率))、步角取整數；每顆落地 1 秒後 r3.5"(t) {
    for (const [special, n] of [[0.25, 8], [1, 12]]) {
      const w = nest({ special });
      const b = ready(w);
      fresh(w, b);
      w.hero.x = b.x; w.hero.y = b.y + 3;
      MOVES.turnAtk(w, b);
      steps(w, 60 * 4);
      const first = tele(w, b, (ev) => ev.shape.kind === "circle" && ev.shape.r === 6);
      t.eq(first.length, 1);
      t.eq(first[0].hitTick - first[0].startTick, ticks(1));
      const seeds = tele(w, b, (ev) => ev.shape.kind === "circle" && ev.shape.r === 3.5).length;
      t.ok(seeds <= n && seeds >= 1, `種子 ${seeds}／${n}`);
      t.eq(w.eventLog.filter((ev) => ev.kind === "projectile.spawn" && ev.style === "inkBolt").length, seeds);
    }
    // 平方差篩選照原樣：同一組亂數，數量＝ok 的數量
    const w = nest();
    const b = ready(w);
    fresh(w, b);
    const list = scatterSeeds(w, b);
    t.eq(list.length, 8);
    t.eq(Math.trunc(360 / 13), 27, "13 發步角 27（整數截斷）");
  },
  "定點獵射：20 發 bossBolt、20 個 r1.5 落點（不擊退）；落點離首領 ≥4、<25"(t) {
    const w = nest();
    const b = ready(w);
    fresh(w, b);
    w.hero.x = b.x + 12; w.hero.y = b.y + 6;
    MOVES.turretMode(w, b);
    steps(w, 60 * 5);
    t.eq(w.eventLog.filter((ev) => ev.kind === "projectile.spawn" && ev.style === "bossBolt").length, 20);
    t.eq(tele(w, b, (ev) => ev.shape.kind === "circle" && ev.shape.r === 1.5).length, 20);
    for (let i = 0; i < 40; i++) {
      w.hero.x = b.x + (i % 2 ? 0.5 : 30); w.hero.y = b.y + 0.3;
      const p = turretPoint(w, b, w.hero, i % 20);
      const d = Math.hypot(p.x - b.x, p.y - b.y);
      t.ok(d >= 4 - 1e-6, `太近 ${d}`);
      t.ok(d < 25 + 1e-6, `太遠 ${d}`);
    }
  },
  "陣針反擊：蓄勢護甲 +200；0.2 秒內與 0.175 秒內的受擊不算；打滿 4 次 → 全場 min(2.5AP, 生命×0.5)、暈眩 2、重設其他冷卻；沒打滿 → 還原、不反擊"(t) {
    const w = nest();
    const b = ready(w);
    fresh(w, b);
    w.hero.x = b.x + 15; w.hero.y = b.y; // 遠處也會被打（全場）
    b.cooldowns.dashAtk = w.enemyClock + 9999;
    MOVES.needleAtk(w, b);
    steps(w, ticks(1) + 1);
    t.eq(b.armor, 200);
    const poke = () => { b.invulnUntil = 0; dealDamage(w, { source: w.hero, target: b, base: 10, type: "true" }); };
    poke(); // 建立 <0.2 秒：不算
    t.eq(b.ai.needle.count, 0);
    steps(w, ticks(0.25));
    poke(); poke(); // 第二下 <0.175：不算
    t.eq(b.ai.needle.count, 1);
    for (let i = 0; i < 3; i++) { steps(w, ticks(0.2)); poke(); }
    steps(w, 2);
    t.eq(b.armor, 0, "護甲還原");
    t.eq(b.action?.name, "needleBurst");
    w.hero.hp = w.hero.maxHp; w.hero.invulnUntil = 0;
    const hp0 = w.hero.hp;
    t.ok(w.hero.cameraInvulnUntil > w.tick, "推鏡拉到 15 格外的首領：英雄有鏡頭無敵（cutscene.js cameraCue，使用者指示）");
    // 這裡只驗反擊本身：拿掉鏡頭無敵（遊戲裡英雄在 4 格外時這一下會被鏡頭無敵擋掉）
    for (let i = 0; i < ticks(0.85); i++) { w.hero.cameraInvulnUntil = 0; stepWorld(w, idle()); w.hero.invulnUntil = Math.min(w.hero.invulnUntil, w.tick); }
    const hitEv = w.eventLog.find((ev) => ev.kind === "hit" && ev.targetType === "hero" && ev.tag === "obliviaxNeedle");
    t.ok(hitEv, "反擊命中（不看距離）");
    t.ok(hitEv.amount <= Math.ceil(Math.max(b.ap * 2.5, hp0 * 0.5)), "原始傷害有上限");
    t.ok(w.hero.statuses.stun, "暈眩");
    steps(w, 2);
    t.eq(b.cooldowns.dashAtk, 0, "其他招式冷卻重設");
    t.ok(b.cooldowns.needleAtk > w.enemyClock, "自己的冷卻不重設");
    // 沒打滿
    const w2 = nest();
    const b2 = ready(w2);
    fresh(w2, b2);
    MOVES.needleAtk(w2, b2);
    steps(w2, ticks(1 + 4.5) + 3);
    t.eq([b2.armor, b2.action?.name, b2.action?.phaseName], [0, "needleAtk", "recover"]);
    steps(w2, ticks(1.2));
    t.ok(!w2.eventLog.some((ev) => ev.kind === "enemy.action" && ev.action === "needleBurst"), "沒有反擊");
  },
  "追跡落砲：3 秒 40 發（RoundToInt 取偶補發），落點 r1.5、預警 0.75＋0.05"(t) {
    t.eq([roundEven(0.5), roundEven(1.5), roundEven(2.5), roundEven(2.51)], [0, 2, 2, 3]);
    const w = nest();
    const b = ready(w);
    fresh(w, b);
    w.hero.x = b.x + 4; w.hero.y = b.y;
    MOVES.artillery(w, b);
    steps(w, 60 * 5);
    const list = tele(w, b, (ev) => ev.shape.kind === "circle" && ev.shape.r === 1.5);
    t.eq(list.length, 40);
    t.ok(list.every((ev) => ev.hitTick - ev.startTick === ticks(0.8)));
  },
  "退步暗震：目標 <8 格先後退 9 格再施法；≥8 格原地；扇形 r24 在子效果 0.2 秒後預警、1 秒後命中；冷卻在 0.5 秒後才開始"(t) {
    for (const [d, retreat] of [[5, true], [10, false]]) {
      const w = nest();
      const b = ready(w);
      fresh(w, b);
      w.hero.x = b.x; w.hero.y = b.y + d;
      const x0 = b.x, y0 = b.y;
      MOVES.backStep(w, b);
      t.eq(b.cooldowns.backStep, Infinity, "鎖冷卻");
      steps(w, 60 * 1);
      const moved = Math.hypot(b.x - x0, b.y - y0);
      t.ok(retreat ? moved > 5 : moved < 0.5, `位移 ${moved}`);
      t.ok(b.cooldowns.backStep < Infinity, "父 Ai 銷毀後開始冷卻");
      steps(w, 60 * 2);
      const arcs = tele(w, b, (ev) => ev.shape.kind === "arc" && ev.shape.r === 24);
      t.eq(arcs.length, 1);
      t.eq(arcs[0].hitTick - arcs[0].startTick, ticks(1));
      t.ok(near(arcs[0].shape.halfArc, 37.5 * Math.PI / 180), "半角 37.5°");
    }
  },
  "暗隙換位：目的地在英雄另一側 4 格；換位中隱藏模型但仍可被打（規格沒有無敵）"(t) {
    const w = nest();
    const b = ready(w);
    fresh(w, b);
    w.hero.x = b.x + 6; w.hero.y = b.y; b.ai.chasedTick = -Infinity; // 首領沒在追 → 自身預測＝原地
    MOVES.shadowWalk(w, b);
    steps(w, 4);
    t.ok(b.hidden && b.hittable, "隱藏但可被打");
    const hp = b.hp;
    b.invulnUntil = 0;
    dealDamage(w, { source: w.hero, target: b, base: 50, type: "true" });
    t.ok(b.hp < hp, "受到傷害");
    steps(w, ticks(0.6));
    t.ok(!b.hidden, "現身");
    t.ok(Math.abs(b.x - (w.hero.x + 4)) < 0.6 && Math.abs(b.y - w.hero.y) < 0.6, `落在另一側 (${b.x.toFixed(2)},${b.y.toFixed(2)})`);
    t.ok(tele(w, b, (ev) => ev.shape.kind === "circle" && ev.shape.r === 1.2).length === 1, "落點標記");
  },
  "幻影攻陣：保護期公式 12.58、時間表同參考；盾 15%，被打破就收勢、不生成幻軀"(t) {
    const m = content.get(BOSS).params.moves.chargeSequence;
    t.ok(near(protectSeconds(m), 12.58, 1e-9), `${protectSeconds(m)}`);
    const T = chargeTimeline(m, 1);
    t.eq([T.perWave, T.missiles, T.secondStage].map((x) => +x.toFixed(4)), [4, 2.5, 3.5]);
    t.eq([T.landing, T.firstRing, T.lastRing, T.destroy, T.busy].map((x) => +x.toFixed(4)), [13.3, 15.65, 16.05, 16.15, 17.3]);
    t.eq([ringRadii(m, 0), ringRadii(m, 4)], [[7, 10], [19, 22]]);
    const w = nest();
    const b = ready(w);
    fresh(w, b);
    MOVES.chargeSequence(w, b);
    steps(w, ticks(1) + 2);
    const sh = b.shields.find((s) => s.obliviaxCharge);
    t.eq(Math.round(sh.amount), Math.round(b.maxHp * 0.15));
    b.invulnUntil = 0;
    dealDamage(w, { source: w.hero, target: b, base: sh.amount + 10, type: "true" });
    steps(w, 2);
    t.eq(b.action?.name, "chargeBroken");
    steps(w, 60 * 6);
    t.eq(clones(w).length, 0);
    t.ok(!b.ai.charge && !b.hidden);
  },
  "幻影攻陣：隱身無敵、追逐標記、12 道幻軀（summonerId＝首領、不是 boss、2.2 秒後 4×40 直衝然後消失）、落地 r7、5 道環；戰鬥不會因幻軀結束"(t) {
    const w = nest();
    const b = ready(w);
    fresh(w, b);
    w.hero.x = b.x + 3; w.hero.y = b.y + 3;
    startSpawner(w, b);
    steps(w, 2);
    t.ok(b.hidden && !b.hittable && b.invulnUntil > w.tick, "隱身、不可選取、無敵");
    t.ok(w.cutscene?.id === "obliviax.phantom", "過場演出");
    let maxClones = 0, spawned = new Set();
    for (let i = 0; i < ticks(12); i++) {
      stepWorld(w, idle()); w.hero.hp = w.hero.maxHp;
      for (const c of clones(w)) { spawned.add(c.id); t.ok(c.summonerId === b.id && !c.boss && !c.hittable, "幻軀屬性"); }
      maxClones = Math.max(maxClones, clones(w).length);
    }
    t.eq(spawned.size, 12);
    t.eq(clones(w).length, 0, "全部衝完消失");
    t.ok(!w.flags.bossDefeated && b.alive, "幻軀消失不結束戰鬥");
    t.eq(tele(w, b, (ev) => ev.shape.kind === "rect" && ev.shape.length === 40 && ev.shape.width === 4).length, 12);
    t.ok(w.eventLog.some((ev) => ev.kind === "projectile.spawn" && ev.style === "inkBolt"), "追逐標記");
    t.ok(tele(w, b, (ev) => ev.shape.kind === "circle" && ev.shape.r === 7).length === 1, "落地預警");
    // 保護期 12.58 後可被打、13.3 現身
    steps(w, ticks(1.0));
    t.ok(b.hittable && b.invulnUntil <= w.tick, "保護期結束");
    steps(w, ticks(0.4));
    t.ok(!b.hidden, "落地現身");
    // 環：把英雄放在第 1 道環的中線上 → 吃到 obliviaxRing
    const at = { x: b.x, y: b.y };
    w.hero.x = at.x + 8.5; w.hero.y = at.y;
    for (let i = 0; i < ticks(3); i++) { stepWorld(w, idle()); w.hero.hp = w.hero.maxHp; w.hero.invulnUntil = 0; w.hero.x = at.x + 8.5; w.hero.y = at.y; }
    t.ok(w.eventLog.some((ev) => ev.kind === "hit" && ev.targetType === "hero" && ev.tag === "obliviaxRing"), "環命中");
    t.ok(tele(w, b, (ev) => ev.shape.kind === "circle" && ev.shape.r === 1.5 && ev.style === "ink").length > 100, "環預警（沿中線一圈小圓）");
    steps(w, ticks(2));
    t.ok(!b.ai.charge, "Daze 4 結束、回到主 AI");
  },
  "首領倒下時幻軀一起消失、戰鬥結束；幻軀單獨消失不結束"(t) {
    const w = nest();
    const b = ready(w);
    fresh(w, b);
    startSpawner(w, b);
    steps(w, ticks(4));
    t.ok(clones(w).length > 0, "有幻軀");
    killEntity(w, b, w.hero);
    t.eq(clones(w).length, 0);
    t.ok(w.flags.bossDefeated, "首領倒下＝勝利");
  },
  "Unity 偏航換算：yaw 0＝畫面上方、90＝右；Vector3.Angle 沒有正負號 → 瞄準的幻軀（第 0 道）在英雄位於左半邊時鏡像；其他道往中心 ±20°"(t) {
    t.ok(near(yawToDir(0), -Math.PI / 2) && near(yawToDir(90), 0));
    t.ok(near(unsignedYaw(yawToDir(-60)), 60) && near(unsignedYaw(yawToDir(120)), 120));
    const w = nest();
    const b = ready(w);
    fresh(w, b);
    const center = { x: 25, y: 25 };
    let mirrored = 0;
    for (let i = 0; i < 12; i++) {
      w.hero.x = 10 + i * 2.5; w.hero.y = 25 + (i % 3); w.hero.moving = false;
      const list = Array.from({ length: 16 }, (_, j) => j);
      w.eventLog.length = 0;
      const c = spawnPhantom(w, b, center, list, 0);
      const ev = tele(w, b, (x) => x.shape.kind === "rect" && x.shape.length === 40)[0];
      const trueDir = Math.atan2(w.hero.y - c.y, w.hero.x - c.x);
      t.ok(near(ev.shape.dir, yawToDir(unsignedYaw(trueDir)), 1e-9), "旋轉＝AngleAxis(Vector3.Angle)");
      if (Math.abs(Math.cos(ev.shape.dir - trueDir) - 1) > 1e-6) mirrored++;
      t.eq(list.length, 15, "每道從清單移除一個");
      c.alive = false;
    }
    t.ok(mirrored > 0, "英雄在左半邊時鏡像");
    // 非瞄準（l ≥ 人數）：朝場中心 ±20°（LookRotation，方向正確）
    w.eventLog.length = 0;
    const c2 = spawnPhantom(w, b, center, Array.from({ length: 16 }, (_, j) => j), 1);
    const ev2 = tele(w, b, (x) => x.shape.kind === "rect" && x.shape.length === 40)[0];
    const toCenter = Math.atan2(center.y - c2.y, center.x - c2.x);
    t.ok(Math.acos(Math.max(-1, Math.min(1, Math.cos(ev2.shape.dir - toCenter)))) <= 20 * Math.PI / 180 + 1e-9, "朝中心 ±20°");
  },
  "收尾：英雄倒下後首領自動笑（通道 0.5、Daze 3），沒有傷害"(t) {
    const w = nest();
    const b = ready(w);
    fresh(w, b);
    b.cooldowns.laugh = 0;
    w.hero.alive = false;
    steps(w, 3, false);
    t.eq(b.action?.name, "laugh");
    t.eq(b.drawFlags?.mode, "laugh");
  },
  "繪製器：首領 15 種姿勢都畫得出來、彼此不同；幻軀剪影不同於首領"(t) {
    const modes = [null, { mode: "atk", side: "R" }, { mode: "atk", side: "L" }, { mode: "dash" }, { mode: "spin" }, { mode: "turret" }, { mode: "needle" }, { mode: "needle", burst: true },
      { mode: "artillery" }, { mode: "backstep" }, { mode: "backstep", cast: true }, { mode: "shadow" }, { mode: "shadow", appear: true }, { mode: "charge" }, { mode: "land" }, { mode: "laugh" }, { mode: "vanish" }];
    const keys = new Set();
    for (const flags of modes) for (const action of ["idle", "windup", "dash"]) {
      const s = paintObliviaxHunter({ action, moving: action === "idle", frame: 1, facingLeft: action === "dash", flags });
      // 新風格（樣板 A）的圖會裁掉四周空白，尺寸隨姿勢變：檢查落在首領的合理範圍、錨點在圖內、沒有碰到畫布邊
      t.ok(s.buf.w >= 40 && s.buf.w <= 220 && s.buf.h >= 40 && s.buf.h <= 170 && s.ax > 0 && s.ax < s.buf.w && s.ay > 30 && !s.clipped && s.lights.length > 0, `${flags?.mode}/${action}`);
      if (action === "windup") keys.add(s.buf.w + "x" + s.buf.h + ":" + Array.from(s.buf.data).join(","));
    }
    t.ok(keys.size >= 13, `不同姿勢 ${keys.size}`);
    const a = paintObliviaxPhantom({ action: "idle", frame: 0, facingLeft: false, flags: { mode: "rise" } });
    const d = paintObliviaxPhantom({ action: "idle", frame: 0, facingLeft: false, flags: { mode: "dash" } });
    t.ok(a.buf.w >= 30 && a.buf.w <= 110 && a.buf.h >= 24 && a.buf.h <= 70 && (a.buf.w !== d.buf.w || a.buf.h !== d.buf.h || a.buf.data.some((v, i) => v !== d.buf.data[i])), "幻軀兩種姿勢");
  },
};

export default tests;
