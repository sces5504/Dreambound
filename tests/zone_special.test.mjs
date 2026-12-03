// 特殊首領與樞光庭（docs/zones/special.md）：樞光庭區域（tier −1、3 節點特殊生成）、三誓斷界者的 18 招、三相轉階、適應、場地片塊、結局。
import { createContent } from "../src/content/index.js";
import { newRun, planZones } from "../src/run/run.js";
import { generateMap, arriveAt } from "../src/run/mapgen.js";
import { generateEncounter } from "../src/run/encounters.js";
import { createWorld, stepWorld } from "../src/sim/world.js";
import { dealDamage } from "../src/sim/combat.js";
import { MOVES } from "../src/sim/batches/zone_special_primus_moves.js";
import { adaptationPlan } from "../src/sim/batches/zone_special_primus.js";
import { paintTrioath } from "../src/render/zone_packs/zone_special_primus.js";

const content = createContent();
const idle = (o = {}) => ({ mx: 0, my: 0, ax: 0, ay: 0, attack: false, q: false, w: false, e: false, r: false, dodge: false, interact: false, dismantle: false, ...o });

/** 英雄站進開口環，對上三誓斷界者（傷害倍率低，不容易死）。 */
function ring({ damage = 0.3 } = {}) {
  const eq = newRun(content, { seed: 1, heroId: "hero.verdedge" }).equipment;
  const encounter = { kind: "boss", boss: "enemy.trioath", scale: { hp: 1, damage, specialSkill: 0.25 }, initialDelay: 0.1 };
  const w = createWorld({ content, roomId: "room.pivot_ring", roomSeed: 11, nodeType: "boss", depth: 1, encounter, heroSetup: { heroId: "hero.verdedge", equipment: eq, hp: null } });
  w.eventLog = [];
  return w;
}
const boss = (w) => w.entities.find((e) => e.alive && e.contentId === "enemy.trioath");
/** 走進房間、跑完登場演出，直到首領初始化（AI 開始）。 */
function ready(w) {
  for (let i = 0; i < 60 * 8; i++) { stepWorld(w, idle({ my: i < 50 ? -1 : 0 })); const b = boss(w); if (b?.ai.init) return b; }
  throw new Error("首領沒有開始");
}
const steps = (w, n, keepAlive = true, cmd = idle()) => { for (let i = 0; i < n; i++) { stepWorld(w, cmd); if (keepAlive) w.hero.hp = w.hero.maxHp; } };
const fatal = (w, b) => { b.invulnUntil = 0; dealDamage(w, { source: w.hero, target: b, base: b.hp + 99999, type: "true" }); };
const from = (w, b, kind) => w.eventLog.filter((ev) => ev.kind === kind && (ev.sourceId === undefined || ev.sourceId === b.id));

const tests = {
  "規格數值：生命 7000、AD／AP 50、移速 3；招式係數與冷卻照 primus_parameters.json"(t) {
    const p = content.get("enemy.trioath").params, m = p.moves;
    t.eq([p.hp, p.ad, p.ap, p.speed], [7000, 50, 50, 3]);
    t.eq([m.forceAtk.coef, m.forceAtk.cooldown, m.forceAtk.channel], [1, 3, 0.75]);
    t.eq([m.swipe.coef, m.swipe.cooldown, m.jump.coneCoef, m.jump.coef, m.drop.coef, m.drop.cooldown], [1, 5, 1.6, 1, 1.65, 18]);
    t.eq([m.goldRain.cooldown, m.goldRain.atkCoef, m.goldRain.subCoef, m.goldRain.rainCoef], [50, 1, 0.65, 0.65]);
    t.eq([m.adaptAtk.coef, m.adaptAtk.repeat, m.adaptAtk.hits, m.arbalest.coef, m.arbalest.stat], [0.5, 0.15, 6, 1, "ap"]);
    t.eq([m.doom.coef, m.doom.stat, m.doom.cooldown, m.smiteStorm.waves, m.smiteStorm.count, m.starfall.coef], [4, "ap", 110, 7, 10, 0.4]);
    t.eq([m.rageAtk.firstCoef, m.rageAtk.secondCoef, m.dashAttack.coef, m.massSilence.coef, m.massDelusion.cooldown, m.massSilence.silence], [0.4, 0.8, 0.5, 0.2, 60, 5]);
    t.eq([p.adaptation.speedPct[1], p.adaptation.damagePerOrb, p.rageShield.bonusHp, p.rageShield.duration], [20, 8, 0.8, 70], "canonical 覆寫 C# 預設值");
  },
  "樞光庭：tier −1、3 節點特殊生成（起點→門廊→首領）、一般選區永遠抽不到"(t) {
    const z = content.get("zone.pivotlight");
    t.eq(z.params.tier, -1);
    for (let seed = 1; seed <= 30; seed++) t.ok(!planZones(content, seed).includes("zone.pivotlight"), `種子 ${seed}`);
    const map = generateMap(1234, z, {});
    t.eq(map.nodes.length, 3);
    t.eq(map.nodes.map((n) => n.type), ["start", "combat", "boss"]);
    t.eq(map.nodes[2].roomId, "room.spec_0054", "原版首領房（規格 room.0054）");
    arriveAt(map, z, 1, { firstVisit: true });
    t.eq(map.nodes[1].roomId, "room.spec_0055", "原版門廊（規格 room.0055）");
    t.eq(map.nodes[0].roomId, "room.spec_0057", "原版起點（規格 room.0057）");
    arriveAt(map, z, 2, { firstVisit: true });
    const enc = generateEncounter(content, z, { nodeType: "boss", roomSeed: 5 });
    t.eq([enc.kind, enc.boss], ["boss", "enemy.trioath"]);
    t.eq(generateEncounter(content, z, { nodeType: "combat", roomSeed: 5 }).kind, "none", "門廊沒有刷怪");
  },
  "Force：20 秒內會出招（預警）並打到英雄；適應：首領的傷害多加英雄生命百分比"(t) {
    const w = ring();
    const b = ready(w);
    const hp0 = w.hero.hp;
    w.hero.hp = w.hero.maxHp;
    let taken = 0;
    for (let i = 0; i < 60 * 20; i++) {
      stepWorld(w, idle({ mx: Math.sin(i / 70) * 0.5 }));
      taken += Math.max(0, w.hero.maxHp - w.hero.hp);
      w.hero.hp = w.hero.maxHp;
    }
    t.ok(from(w, b, "telegraph").length >= 3, `預警 ${from(w, b, "telegraph").length}`);
    t.ok(w.eventLog.some((ev) => ev.kind === "hit" && ev.targetType === "hero" && ev.sourceId === b.id), "打到英雄");
    t.ok(b.ai.dealtFactor > 0, "Force 累計造成傷害係數");
    t.ok(taken > 0 && hp0 > 0);
    // 適應 flat：一次 1×AD 的命中，扣血要比 AD×護甲倍率多
    w.hero.invulnUntil = 0; w.hero.hp = w.hero.maxHp;
    const before = w.hero.hp;
    dealDamage(w, { source: b, target: w.hero, base: b.ad, type: "physical" });
    const plain = Math.max(1, Math.round(b.ad * 100 / (100 + (w.hero.armor ?? 0))));
    t.ok(before - w.hero.hp > plain, `含適應 ${before - w.hero.hp} > ${plain}`);
  },
  "18 招都能直接施放、有預警或彈體、跑 15 秒不出錯"(t) {
    const list = ["dash", "forceAtk", "swipe", "grab", "jump", "castDrop", "goldRain", "adaptAtk", "arbalest", "iceBlock", "iceClaw", "smiteStorm", "starfall", "doom", "rageAtk", "dashAttack", "massDelusion", "massSilence"];
    t.eq(list.length, 18);
    for (const name of list) {
      const w = ring();
      const b = ready(w);
      b.action = null;
      w.eventLog.length = 0;
      if (name === "adaptAtk" || name === "arbalest") b.ai.phase = "adapt";
      MOVES[name](w, b);
      steps(w, 60 * 15);
      const tele = w.eventLog.filter((ev) => ev.kind === "telegraph").length, proj = w.eventLog.filter((ev) => ev.kind === "projectile.spawn").length;
      if (name === "dash") t.ok(w.eventLog.some((ev) => ev.kind === "boss.jump"), "斷步");
      else t.ok(tele + proj > 0, `${name}：預警 ${tele}、彈體 ${proj}`);
    }
  },
  "裂空刃雨：消失 → 4 波現身斬（含沿線子判定）＋全程刃雨 → 最後向場中心躍刃震陣"(t) {
    const w = ring();
    const b = ready(w);
    b.action = null; w.eventLog.length = 0;
    MOVES.goldRain(w, b);
    steps(w, 30);
    t.ok(b.hidden && !b.hittable, "消失中不可選取");
    steps(w, 60 * 16);
    const blinks = w.eventLog.filter((ev) => ev.kind === "enemy.blink" && ev.entityId === b.id).length;
    t.eq(blinks, 4, "單人 3＋1 波");
    t.ok(w.eventLog.filter((ev) => ev.kind === "telegraph").length > 40, "刃雨");
    t.ok(w.eventLog.some((ev) => ev.kind === "boss.land"), "收尾躍擊");
    t.ok(!b.hidden && b.hittable, "現形");
  },
  "斷域墜刃：落在英雄位置（圓 r4、預警 1.5 秒）；沒有片塊破碎（使用者指示）：外圈的英雄不會被救回、不扣半血"(t) {
    const w = ring();
    const b = ready(w);
    b.action = null;
    const h = w.hero;
    h.x = 23; h.y = 23 + 14; // 外圈（規格的片塊 i=2）
    w.eventLog.length = 0;
    MOVES.castDrop(w, b);
    const tele = w.eventLog.find((ev) => ev.kind === "telegraph" && ev.sourceId === b.id);
    t.ok(tele && tele.shape.kind === "circle" && tele.shape.r === 4 && Math.hypot(tele.shape.x - 23, tele.shape.y - 37) < 0.5, "落點＝英雄位置");
    h.invulnUntil = 0; h.hp = h.maxHp;
    for (let i = 0; i < 150; i++) { h.x = 23.1; h.y = 42.4; stepWorld(w, idle()); } // 移出落刃圈，還在外圈
    t.ok(w.eventLog.some((ev) => ev.kind === "boss.land"), "落下");
    t.eq(h.hp, h.maxHp, "沒被打到也沒被救回扣血");
    t.ok(!w.eventLog.some((ev) => ev.kind === "enemy.blink" && ev.entityId === h.id), "沒有被移回中央");
    t.ok(!w.primusArena, "沒有片塊狀態");
  },
  "轉階 Force→Adapt：致死鎖 1、爆震與運鏡、適應球、回滿、換術式（沒有片塊破碎）"(t) {
    const w = ring();
    const b = ready(w);
    for (let i = 0; i < 60 * 6; i++) { stepWorld(w, idle()); w.hero.hp = w.hero.maxHp; b.hp = Math.max(b.hp, 1000); } // 累計一點戰鬥時間
    fatal(w, b);
    t.ok(b.alive && b.hp >= 1, "致死攔截");
    stepWorld(w, idle());
    t.eq(b.ai.phase, "transition");
    t.ok(w.eventLog.some((ev) => ev.kind === "cutscene.start" && ev.id === "trioath.phase.adapt"), "轉階演出");
    t.ok(b.armorBroken && b.form === "none");
    steps(w, 60 * 16);
    t.eq(b.ai.phase, "adapt");
    t.eq(b.form, "spells");
    const plan = b.ai.adaptationResult;
    t.ok(plan.hp > 0 && plan.orbs.length > 0, `適應：最大生命 +${plan.hp.toFixed(0)}%`);
    t.ok(b.maxHp > b.ai.base.maxHp, "最大生命變多");
    t.ok(b.hp >= b.maxHp * 0.99, `回滿 ${b.hp}/${b.maxHp}`);
    t.ok(!b.ai.inTransition && b.invulnUntil <= w.tick, "解除無敵");
    t.eq(b.charges.dash?.max, 2, "斷步 2 充能");
  },
  "轉階 Adapt→Rage：生命 5%、最大生命 +80%、缺少的生命變成衰減護盾；Rage 用 (生命＋護盾) 比例選招"(t) {
    const w = ring();
    const b = ready(w);
    fatal(w, b); steps(w, 60 * 16);
    t.eq(b.ai.phase, "adapt");
    const maxBefore = b.maxHp;
    fatal(w, b); steps(w, 60 * 10);
    t.eq(b.ai.phase, "rage");
    t.eq(b.form, "dual");
    t.eq(b.maxHp, Math.round(b.ai.base.maxHp * (1 + (b.ai.bonus.hp + 80) / 100)), `最大生命 ${maxBefore}→${b.maxHp}（加成百分比相加）`);
    t.ok(b.hp <= maxBefore * 0.06, `生命 ${b.hp}`);
    const shield = b.shields.reduce((s, x) => s + x.amount, 0);
    t.ok(shield > b.maxHp * 0.8, `護盾 ${shield.toFixed(0)}`);
    steps(w, 60 * 5);
    t.ok(b.shields.reduce((s, x) => s + x.amount, 0) < shield, "護盾衰減");
    w.eventLog.length = 0;
    steps(w, 60 * 15);
    t.ok(from(w, b, "telegraph").length > 0, "Rage 會出招");
  },
  "聚式光彈（使用者指示：躲得掉、連射三發、三發各自 100% 而且會彈跳）：站著不動三發都吃全額、彈回來的只吃 15%；每發都重新對準英雄；一直橫移躲得掉；迴避無敵中穿過去"(t) {
    const run = (setup, each) => {
      const w = ring({ damage: 1 });
      const b = ready(w);
      b.action = null; b.ai.phase = "adapt";
      b.x = 23; b.y = 15; w.hero.x = 23; w.hero.y = 23; // 正下方 8 格
      w.hero.hp = w.hero.maxHp; w.hero.invulnUntil = 0;
      setup?.(w, b);
      w.eventLog.length = 0;
      MOVES.adaptAtk(w, b);
      b.cooldowns.adaptAtk = Infinity; b.ai.nextThink = Infinity; // 只看這一次施放
      const hits = [];
      const bx = b.x, by = b.y, t0 = w.tick;
      for (let i = 0; i < 60 * 9; i++) {
        b.x = bx; b.y = by;
        stepWorld(w, each?.(w, i) ?? idle());
      }
      for (const ev of w.eventLog) if (ev.kind === "hit" && ev.targetId === w.hero.id && ev.tag === "trioathBolt") hits.push(ev);
      return { w, b, hits, t0 };
    };
    const still = run(null, (w) => { w.hero.hp = w.hero.maxHp; return idle(); });
    const m = still.b.moves.adaptAtk;
    t.eq([m.bolts, m.boltGap], [3, 0.4], "連射 3 發、間隔 0.4 秒");
    const full = (r) => r.hits.filter((x) => x.amount >= r.hits[0].amount * 0.8); // 全額命中（每一發第一次打到人；傷害有一點浮動）
    const weak = (r) => r.hits.filter((x) => x.amount < r.hits[0].amount * 0.5); // 彈回來再打到同一人：×0.15
    t.eq(full(still).length, 3, `不動：三發都吃全額（${still.hits.map((x) => x.amount)}）`);
    t.ok(weak(still).length >= 1 && still.hits.length === full(still).length + weak(still).length, `每一發都會彈回來，彈回來的只吃 15%（${weak(still).length} 次）`);
    t.ok(still.hits.length <= m.bolts * m.hits, `總次數不超過 3 發 × 每發 ${m.hits} 次（${still.hits.length}）`);
    const gaps = [full(still)[1].tick - full(still)[0].tick, full(still)[2].tick - full(still)[1].tick];
    t.ok(gaps.every((g) => Math.abs(g - m.boltGap * 60) <= 2), `三發的間隔 ${gaps}`);
    const lanes = (r) => r.w.eventLog.filter((ev) => ev.kind === "telegraph" && ev.style === "aim" && ev.shape.kind === "rect");
    t.ok(lanes(still).length >= 3 + weak(still).length, "三發與每次彈跳都有自己的瞄準線");
    const shots = (r) => r.w.eventLog.filter((ev) => ev.kind === "projectile.end" && ev.style === "bossBolt");
    const lockAt = Math.round((0.9 - 0.3) * 60); // 瞄準線鎖定後才開始橫移
    // 鎖定後橫移一小段就停：第一發躲掉（它飛到底、在終點附近找到英雄才彈回來）；第二、三發是對著「停下來的位置」重新瞄準的，所以直接打得到
    const stop = run(null, (w, i) => idle({ mx: i >= lockAt && i < lockAt + 18 ? 1 : 0 }));
    t.ok(shots(stop)[0].reason === "range" && full(stop).length === 3, `第一發打空（飛到底才在終點附近找到人、彈回來打中）；後兩發重新對準、直接打中（${stop.hits.map((x) => x.amount)}）`);
    t.ok(lanes(stop)[1].shape.dir !== lanes(stop)[0].shape.dir, "第二發的瞄準線方向跟第一發不一樣（重新對準）");
    // 一直橫移：三發都躲掉
    const side = run(null, (w, i) => idle({ mx: i >= lockAt && i < lockAt + 130 ? 1 : 0 }));
    t.eq(side.hits.length, 0, "鎖定後一直橫移就三發都躲掉");
    t.ok(shots(side).length === 3 && shots(side).every((ev) => ev.reason === "range"), "三發都飛完（附近沒人，不彈跳）");
    const roll = run(null, (w, i) => { if (i >= 60 && i < 60 * 3) { w.hero.invulnUntil = w.tick + 2; w.hero.dodgeInvuln = true; } return idle(); });
    t.ok(roll.hits.every((ev) => ev.tick >= roll.t0 + 60 * 3), "迴避無敵期間（第 1–3 秒）沒有被打");
    t.ok(shots(roll).slice(0, 3).every((ev) => ev.reason === "range"), "三發都穿過去飛完（之後在終點附近找到人才彈回來）");
  },
  "映界擾視：迷惘 90 層 16 秒；封式脈衝：封式 5 秒"(t) {
    const w = ring();
    const b = ready(w);
    b.action = null;
    MOVES.massDelusion(w, b);
    steps(w, 60 * 2.5);
    const d = w.hero.statuses.delusional;
    t.ok(d && d.stacks === 90, `迷惘 ${d?.stacks}`);
    t.ok(Math.abs((d.until - w.tick) / 60 - (16 - 0.3)) < 0.6, "16 秒");
    b.action = null;
    w.hero.x = 23; w.hero.y = 23;
    let silenced = false;
    MOVES.massSilence(w, b);
    for (let i = 0; i < 60 * 12; i++) { const p = w.entities.find((e) => e.type === "area" && e.alive && e.tags?.skill === "trioathSilence"); if (p) { w.hero.x = p.shape.x; w.hero.y = p.shape.y; } w.hero.invulnUntil = 0; stepWorld(w, idle()); w.hero.hp = w.hero.maxHp; if (w.hero.statuses.silenced) silenced = true; }
    t.ok(silenced, "封式");
  },
  "結局：Rage 倒下＝真正死亡 → 終局（白幕、門檻、光柱）→ 光柱演出完成才標記 world.flags.ending（詳細時間點見 oath_flow.test.mjs）"(t) {
    const w = ring();
    const b = ready(w);
    fatal(w, b); steps(w, 60 * 16);
    fatal(w, b); steps(w, 60 * 12);
    t.eq(b.ai.phase, "rage");
    b.shields = [];
    fatal(w, b);
    t.ok(!b.alive && w.flags.bossDefeated, "倒下");
    t.eq(w.primusEnding?.stage, "death");
    steps(w, 60 * 13.2); // 12 秒可用光柱、13 秒 Daze 結束
    t.ok(!w.flags.ending, "還沒用光柱");
    w.hero.x = w.primusEnding.pillar.x; w.hero.y = w.primusEnding.pillar.y + 1;
    stepWorld(w, idle({ interact: true }));
    t.ok(w.primusEnding.pillarUsed, "按 F 用光柱");
    steps(w, 60 * 12);
    t.eq(w.flags.ending, "pureWhiteDream");
  },
  "適應球公式：戰鬥 30 秒、造成係數 3 → 最大生命 +160%、速度、傷害"(t) {
    const p = content.get("enemy.trioath").params;
    const e = { params: p, ai: { combatTime: 30, dealtFactor: 3 } };
    const r = adaptationPlan(e);
    t.ok(Math.abs(r.hp - 160) < 1e-6, `hp ${r.hp}`);
    t.ok(Math.abs(r.speed - (20 + (5 - 20) * 0.4)) < 1e-6, `speed ${r.speed}`);
    t.ok(Math.abs(r.damage - 5) < 1e-6, `damage ${r.damage}`);
    t.eq(r.orbs.filter((o) => o.type === "hp").length, Math.ceil(160 / 15));
  },
  "繪製器：四種武器模組與破甲都畫得出來"(t) {
    for (const form of ["greatsword", "spells", "dual", "none"]) for (const armorBroken of [false, true]) {
      const s = paintTrioath({ form, armorBroken, action: "idle", frame: 0, facingLeft: false });
      // 新風格（樣板 A）的圖會裁掉四周空白，尺寸隨武器模組變：檢查落在首領的合理範圍、沒有碰到畫布邊
      t.ok(s.buf.w >= 30 && s.buf.w <= 130 && s.buf.h >= 60 && s.buf.h <= 130 && !s.clipped && s.lights.length > 0, form);
    }
  },
};

export default tests;
