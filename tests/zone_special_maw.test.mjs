// 暮顎吞誓者（docs/zones/special_maw.md）：噬誓窟首領房、每場洗牌 8 招的技能表、生命取用數、14 招（含伴獸與兩招不派送的招）、缺血護盾、死亡祭壇需求、繪製器。
import { createContent } from "../src/content/index.js";
import { newRun } from "../src/run/run.js";
import { createWorld, stepWorld } from "../src/sim/world.js";
import { dealDamage } from "../src/sim/combat.js";
import { MOVES, shuffleSkills, skillCount, tickShieldConversion, canCast, mawDevourer } from "../src/sim/batches/zone_special_maw.js";
import { trapCount } from "../src/sim/batches/zone_special_maw_moves_b.js";
import { roundEven } from "../src/sim/batches/zone_special_maw_kit.js";
import { createRng } from "../src/sim/rng.js";
import { paintMawDevourer, paintMawPactBeast } from "../src/render/zone_packs/zone_special_maw.js";

const content = createContent();
const BOSS = "enemy.maw_devourer", BEAST = "enemy.maw_pactbeast";
const idle = (o = {}) => ({ mx: 0, my: 0, ax: 0, ay: 0, attack: false, q: false, w: false, e: false, r: false, dodge: false, interact: false, dismantle: false, ...o });

/** 英雄走進噬誓窟，對上暮顎吞誓者（傷害倍率低，不容易死）。 */
function den({ damage = 0.3, seed = 11, special = 0.25 } = {}) {
  const eq = newRun(content, { seed: 1, heroId: "hero.verdedge" }).equipment;
  const encounter = { kind: "boss", boss: BOSS, scale: { hp: 1, damage, specialSkill: special }, initialDelay: 0.1 };
  const w = createWorld({ content, roomId: "room.maw_den", roomSeed: seed, nodeType: "boss", depth: 1, encounter, heroSetup: { heroId: "hero.verdedge", equipment: eq, hp: null } });
  w.eventLog = [];
  return w;
}
const boss = (w) => w.entities.find((e) => e.alive && e.contentId === BOSS);
/** 走進房間、跑完登場演出，直到首領初始化（AI 開始）。 */
function ready(w) {
  for (let i = 0; i < 60 * 10; i++) { stepWorld(w, idle({ my: i < 50 ? -1 : 0 })); w.hero.hp = w.hero.maxHp; const b = boss(w); if (b?.ai.init) return b; }
  throw new Error("首領沒有開始");
}
const steps = (w, n, keepAlive = true, cmd = idle()) => { for (let i = 0; i < n; i++) { stepWorld(w, cmd); if (keepAlive) w.hero.hp = w.hero.maxHp; } };
const near = (a, b, eps = 1e-6) => Math.abs(a - b) <= eps;
/** 讓首領從乾淨狀態直接放招：清掉動作；freeze＝鎖住 AI 自己的施放（只剩追擊），測試才看得到單一招式的效果。 */
const fresh = (w, b, freeze = true) => { b.action = null; b.ai.castLock = freeze ? Infinity : 0; w.eventLog.length = 0; };

const tests = {
  "規格數值：生命 12400、AD／AP 50、移速 5、不可阻擋；技能表十項的 chance／checkRange／customRange；招式係數照 maw_parameters.json"(t) {
    const p = content.get(BOSS).params, m = p.moves;
    t.eq([p.hp, p.ad, p.ap, p.speed, p.unstoppable, p.radius], [12400, 50, 50, 5, true, 0.65]);
    t.eq(p.skillList.map((s) => s.move), ["annihilation", "moonlightPact", "purgatory", "cataclysm", "scatterShot", "pillarOfFlame", "darkSpear", "precisionShot", "shadowOverdrive", "chainReaction"]);
    t.eq(p.skillList.map((s) => s.chance), [0.2, 0.4, 0.45, 0.15, 0.45, 0.3, 0.65, 0.25, 0.35, 0.2]);
    t.eq(p.skillList.map((s) => s.checkRange), [false, false, false, false, true, true, true, true, false, true]);
    t.eq(p.skillList.find((s) => s.move === "shadowOverdrive").customRange, 10);
    t.eq([p.maxSkills, p.tiers.counts, p.tiers.phase1, p.tiers.phase2, p.shadowWalkChance], [8, [4, 6, 8], 0.75, 0.35, 0.4]);
    t.eq([m.atk.firstCoef, m.atk.secondCoef, m.atk.cooldown, m.atk.first, m.atk.second, m.atk.knockback], [1, 1.5, 3, 0.7, 0.3, 2.5]);
    t.eq([m.shadowWalk.coef, m.shadowWalk.type, m.shadowWalk.count, m.shadowWalk.charges, m.darkSpear.coef, m.darkSpear.stun], [0.8, "physical", 7, 2, 1.8, 0.55]);
    t.eq([m.pillarOfFlame.coef, m.pillarOfFlame.radius, m.scatterShot.short.coef, m.scatterShot.long.coef, m.scatterShot.shortCooldown], [2.25, 3.125, 1.5, 2, 8.5]);
    t.eq([m.precisionShot.coef, m.precisionShot.stat, m.precisionShot.cooldown, m.chainReaction.coef, m.chainReaction.ticks, m.chainReaction.radius], [2.5, "ap", 24, 0.35, 15, 5.5]);
    t.eq([m.annihilation.coef, m.annihilation.count, m.annihilation.channel, m.purgatory.coef, m.purgatory.duration, m.cataclysm.coef, m.cataclysm.delay], [2, 6, 2.2, 1.8, 12, 2.5, 2]);
    t.eq([m.shadowOverdrive.coef, m.shadowOverdrive.count, m.chomp.coef, m.chomp.heal, m.sliceThroat.outerAmp, m.sliceThroat.second.amp], [1, 10, 2.5, 0.1, 1.35, 2]);
    t.eq([p.shieldConversion.ratio, p.shieldConversion.recharge, p.shieldConversion.perSecond], [0.15, 6, 0.01]);
    t.eq([p.death.uniqueReward, p.death.uniqueChance, p.death.shrineDelay, p.skipBossSoul], ["skill.big_chomp", 1, 3.5, true]);
    const beast = content.get(BEAST).params;
    t.eq([beast.hp, beast.ad, beast.ap, beast.speed, beast.moves.atk.coef, beast.moves.atk.cooldown], [1000, 0, 0, 5.5, 1, 2.5]);
    t.ok(!content.get(BEAST).boss, "伴獸不能標 boss");
    const room = content.get("room.maw_den").params;
    t.eq([room.type, room.theme, room.specialBoss, room.arena.radius], ["boss", "mawden", BOSS, 17]);
  },
  "技能表：每場洗牌取 8 個不重複、隨種子不同；生命取用數 >0.75→4、=0.75→4、<0.75→6、=0.35→6、<0.35→8"(t) {
    const list = content.get(BOSS).params.skillList;
    const seen = new Set();
    for (let s = 1; s <= 12; s++) {
      const out = shuffleSkills({ rng: createRng(s) }, list, 8);
      t.eq(out.length, 8);
      t.eq(new Set(out.map((x) => x.move)).size, 8, "不重複");
      seen.add(out.map((x) => x.move).join(","));
    }
    t.ok(seen.size > 6, `不同種子抽到不同列表（${seen.size} 種）`);
    const e = { params: content.get(BOSS).params, ai: { skills: list.slice(0, 8) }, maxHp: 100 };
    const n = (hp) => skillCount({ ...e, hp });
    t.eq([n(100), n(75), n(74.9), n(35), n(34.9), n(1)], [4, 4, 6, 6, 8, 8]);
  },
  "房間裡打 20 秒：會出招（預警的 sourceId 是首領）、打到英雄、普攻雙段裂擊"(t) {
    const w = den();
    const b = ready(w);
    t.ok(b.ai.skills.length === 8, "技能表已抽好");
    for (let i = 0; i < 60 * 20; i++) { stepWorld(w, idle({ mx: Math.sin(i / 70) * 0.5 })); w.hero.hp = w.hero.maxHp; }
    const tele = w.eventLog.filter((ev) => ev.kind === "telegraph" && ev.sourceId === b.id);
    t.ok(tele.length >= 3, `預警 ${tele.length}`);
    t.ok(w.eventLog.some((ev) => ev.kind === "hit" && ev.targetType === "hero" && ev.sourceId === b.id), "打到英雄");
    t.ok(w.eventLog.some((ev) => ev.kind === "enemy.action" && ev.entityId === b.id && ev.action === "atk"), "普攻");
  },
  "14 招都能直接施放、有預警或彈體、跑 12 秒不出錯"(t) {
    const list = ["atk", "shadowWalk", "darkSpear", "pillarOfFlame", "scatterShot", "precisionShot", "chainReaction", "annihilation", "moonlightPact", "purgatory", "cataclysm", "shadowOverdrive", "chomp", "sliceThroat"];
    t.eq(Object.keys(MOVES).sort(), list.slice().sort());
    for (const name of list) {
      const w = den();
      const b = ready(w);
      fresh(w, b);
      w.hero.x = b.x; w.hero.y = b.y + 5; // 在大部分招式的射程內
      MOVES[name](w, b);
      steps(w, 60 * 12);
      const tele = w.eventLog.filter((ev) => ev.kind === "telegraph" && ev.sourceId === b.id).length, proj = w.eventLog.filter((ev) => ev.kind === "projectile.spawn").length;
      t.ok(tele + proj > 0, `${name}：預警 ${tele}、彈體 ${proj}`);
      t.ok(b.alive, `${name} 後首領還在`);
    }
  },
  "暗羽換位：位移中無碰撞但仍可被打（規格沒有無敵）；7 根暗羽、物理暗"(t) {
    const w = den();
    const b = ready(w);
    fresh(w, b);
    MOVES.shadowWalk(w, b);
    steps(w, 5);
    t.ok(b.phasing && b.hittable && !b.hidden, "不可碰撞、可被打");
    const hp = b.hp + b.shields.reduce((s, x) => s + x.amount, 0);
    dealDamage(w, { source: w.hero, target: b, base: 50, type: "true" });
    t.ok(b.hp + b.shields.reduce((s, x) => s + x.amount, 0) < hp, "受到傷害");
    steps(w, 60 * 2);
    const feathers = w.eventLog.filter((ev) => ev.kind === "telegraph" && ev.sourceId === b.id && ev.shape.kind === "circle" && near(ev.shape.r, 1.5)).length;
    t.eq(feathers, 7);
    t.eq(b.charges.shadowWalk.count, 1, "用掉一格充能");
  },
  "派送：每步前 N 項都先擲骰（滿血 4 抽、<0.75 6 抽、<0.35 8 抽；暗羽換位不能施放時不抽）、成功也不中斷；射程與 customRange 擋住施放"(t) {
    const w = den();
    const b = ready(w);
    fresh(w, b); // 施放鎖住：canCast 全部 false，只剩擲骰
    const draws = (hp) => { b.hp = b.maxHp * hp; const d0 = w.rng.draws; mawDevourer.think(w, b); return w.rng.draws - d0; };
    t.eq([draws(1), draws(0.75), draws(0.5), draws(0.35), draws(0.2)], [4, 4, 6, 6, 8]);
    // 射程：散羽（checkRange、半徑 10）與過載（customRange 10）在 11 格外永遠不施放；8 格內會
    const list = content.get(BOSS).params.skillList;
    b.ai.skills = [list.find((x) => x.move === "scatterShot"), list.find((x) => x.move === "shadowOverdrive")];
    b.hp = b.maxHp;
    const tryCasts = (d) => {
      let cast = 0;
      for (let i = 0; i < 400; i++) {
        b.action = null; b.ai.castLock = 0; b.cooldowns = {}; b.ai.cdLocks = {}; b.charges.shadowWalk.count = 0; b.charges.shadowWalk.next = Infinity;
        w.hero.x = b.x + d; w.hero.y = b.y;
        mawDevourer.think(w, b);
        if (b.action || b.ai.castLock > w.enemyClock) cast++;
        b.ai.timed?.forEach((x) => x.undo()); b.ai.timed = []; b.ai.overdrive = null;
      }
      return cast;
    };
    t.eq(tryCasts(11.2), 0, "11 格外不施放");
    t.ok(tryCasts(8) > 10, "8 格內會施放");
    // 出招中其他技能不能施放；落星災陣只封技能（不是動作）
    fresh(w, b, false);
    MOVES.darkSpear(w, b);
    t.ok(!canCast(w, b, "pillarOfFlame"), "出招中不能施放");
    b.action = null;
    MOVES.cataclysm(w, b);
    t.ok(!b.action && !canCast(w, b, "darkSpear"), "落星災陣只封技能（不是動作）");
    t.ok(b.ai.castLock - w.enemyClock === Math.round(5.5 * 60), "封 5.5 秒");
    t.ok(b.speed < b.ai.baseSpeed, `移速降低 ${b.speed}`);
  },
  "缺血護盾：上限＝缺少生命×0.15；6 秒沒受傷才回、每秒 最大生命×1%；被打就重新計時"(t) {
    const w = den();
    const b = ready(w);
    b.hp = b.maxHp - 4000;
    b.ai.sc.lastHp = b.hp;
    b.ai.sc.lastDamage = w.enemyClock; // 剛受傷
    const sc = b.ai.sc;
    for (let i = 0; i < 60 * 5; i++) { w.enemyClock++; w.tick++; tickShieldConversion(w, b); }
    t.ok(near(sc.max, 600, 1), `上限 ${sc.max}`);
    t.eq(sc.shield.amount, 0, "6 秒內不回");
    for (let i = 0; i < 60 * 2; i++) { w.enemyClock++; w.tick++; tickShieldConversion(w, b); }
    t.ok(sc.shield.amount > 0 && sc.shield.amount < 124 * 1.1 + 1, `開始回盾 ${sc.shield.amount.toFixed(1)}`);
    for (let i = 0; i < 60 * 10; i++) { w.enemyClock++; w.tick++; tickShieldConversion(w, b); }
    t.ok(near(sc.shield.amount, 600, 0.01), `夾在上限 ${sc.shield.amount}`);
    t.ok(b.shields.includes(sc.shield), "掛在首領身上");
    b.invulnUntil = 0;
    dealDamage(w, { source: w.hero, target: b, base: 100, type: "true" });
    w.enemyClock++; w.tick++; tickShieldConversion(w, b);
    t.eq(sc.lastDamage, w.enemyClock, "受傷重新計時");
  },
  "棘契伴獸：召喚（AD／AP 同步首領、不是 boss）、伴獸活著時不能再召喚、會出爪擊；首領倒下時伴獸一起倒、仍算勝利"(t) {
    const w = den();
    const b = ready(w);
    fresh(w, b);
    MOVES.moonlightPact(w, b);
    steps(w, 60 * 3);
    const beast = w.entities.find((e) => e.alive && e.contentId === BEAST);
    t.ok(beast, "召喚出伴獸");
    t.eq([beast.ad, beast.ap, beast.boss, beast.summonerId], [b.ad, b.ap, false, b.id]);
    t.ok(!canCast(w, b, "moonlightPact"), "伴獸活著時鎖住");
    w.hero.x = beast.x + 1.5; w.hero.y = beast.y;
    w.eventLog.length = 0;
    steps(w, 60 * 4);
    t.ok(w.eventLog.some((ev) => ev.kind === "telegraph" && ev.sourceId === beast.id), "伴獸爪擊有預警");
    b.invulnUntil = 0; b.shields = [];
    dealDamage(w, { source: w.hero, target: b, base: b.hp + 99999, type: "true" });
    t.ok(!b.alive && !beast.alive, "一起倒下");
    t.ok(w.flags.bossDefeated, "勝利");
    t.eq(w.flags.specialBossShrine?.kind, "mawRemnantCore", "留下噬願餘核的需求");
    t.eq(w.flags.specialBossShrine.uniqueReward, "skill.big_chomp");
  },
  "伴獸死亡後才開始 20 秒冷卻"(t) {
    const w = den();
    const b = ready(w);
    fresh(w, b);
    MOVES.moonlightPact(w, b);
    steps(w, 60 * 3);
    const beast = w.entities.find((e) => e.alive && e.contentId === BEAST);
    beast.invulnUntil = 0;
    dealDamage(w, { source: w.hero, target: beast, base: 99999, type: "true" });
    steps(w, 8); // 擊殺的打擊停頓（hitstop）期間實體不更新
    t.ok(!b.ai.pact, "解除伴獸鎖");
    const left = (b.cooldowns.moonlightPact - w.enemyClock) / 60;
    t.ok(left > 19.5 && left <= 20, `冷卻 ${left.toFixed(2)} 秒`);
  },
  "噬回燼場：陷阱數（單人、倍率 0.25 → 5＋1＋RoundToInt(0.5)=6；倍率 1 → 8）、首領移到中心、陷阱感應爆炸、回復球回血"(t) {
    t.eq([roundEven(0.5), roundEven(1.5), roundEven(2.5), roundEven(0.6)], [0, 2, 2, 1]);
    const w = den();
    const b = ready(w);
    t.eq(trapCount(w, b), 6);
    t.eq(trapCount(den({ special: 1 }), b), 8);
    fresh(w, b);
    b.hp = Math.round(b.maxHp * 0.5);
    MOVES.purgatory(w, b);
    steps(w, 60 * 1.6);
    t.ok(Math.hypot(b.x - 22, b.y - 22) < 1.2, `移到中心 (${b.x.toFixed(1)}, ${b.y.toFixed(1)})`);
    steps(w, 60);
    t.eq(w.eventLog.filter((ev) => ev.kind === "telegraph" && ev.sourceId === b.id && ev.shape.r === 0.7).length, 6, "6 個陷阱");
    // 英雄站到第一個陷阱上
    const trapThing = b.ai.things[0];
    let blasted = false;
    const hp0 = b.hp;
    for (let i = 0; i < 60 * 4; i++) {
      const tr = w.entities.find((e) => e.type === "area" && e.alive && e.sourceId === b.id && e.shape.r === 0.7);
      if (tr && !blasted) { w.hero.x = tr.shape.x; w.hero.y = tr.shape.y; }
      w.hero.invulnUntil = 0;
      stepWorld(w, idle());
      w.hero.hp = w.hero.maxHp;
      if (w.eventLog.some((ev) => ev.kind === "hit" && ev.tag === "mawPurgatory")) blasted = true;
    }
    void trapThing;
    t.ok(blasted, "陷阱炸到英雄");
    t.ok(w.eventLog.some((ev) => ev.kind === "heal" && ev.reason === "mawPurgatory"), "回復球回血");
    t.ok(b.hp > hp0, `首領回血 ${hp0}→${b.hp}`);
    steps(w, 60 * 14);
    t.eq(b.ai.things.length, 0, "陷阱與回復球都收掉了");
  },
  "落星災陣：第一次施放有電影運鏡；5 顆星（預警 2 秒、r4）、護盾 15%、AP +20%（6 秒後還原）、移速 3.75 → 結束還原"(t) {
    const w = den();
    const b = ready(w);
    fresh(w, b);
    const ap = b.ap, maxHp = b.maxHp;
    MOVES.cataclysm(w, b);
    t.ok(w.eventLog.some((ev) => ev.kind === "cutscene.start" && ev.id === "maw.cataclysm"), "電影運鏡");
    t.ok(near(b.ap, ap * 1.2), "AP +20%");
    t.ok(near(b.speed, 3.75), `移速 ${b.speed}`);
    t.ok(b.shields.some((s) => near(s.amount, maxHp * 0.15, 1)), "護盾 15%");
    steps(w, 60 * 6.5);
    const stars = w.eventLog.filter((ev) => ev.kind === "telegraph" && ev.sourceId === b.id && ev.shape.kind === "circle" && near(ev.shape.r, 4));
    t.eq(stars.length, 5);
    t.ok(stars.every((ev) => near((ev.hitTick - ev.startTick) / 60, 2, 0.02)), "每顆 2 秒");
    t.ok(near(b.ap, ap), "AP 還原");
    t.ok(near(b.speed, b.ai.baseSpeed), "移速還原");
    t.eq(b.form, "maw", "變回本相");
  },
  "暗羽過載：0.85 秒內護甲 +100、移速降到 10%；之後 10 枚飛彈（r1.25）"(t) {
    const w = den();
    const b = ready(w);
    fresh(w, b);
    MOVES.shadowOverdrive(w, b);
    steps(w, 50);
    t.eq(b.armor, 100);
    t.ok(b.speed < b.ai.baseSpeed * 0.3, `移速 ${b.speed.toFixed(2)}`);
    steps(w, 60 * 3);
    t.eq(b.armor, 0, "護甲還原");
    t.ok(near(b.speed, b.ai.baseSpeed), "移速還原");
    const n = w.eventLog.filter((ev) => ev.kind === "telegraph" && ev.sourceId === b.id && near(ev.shape.r ?? 0, 1.25)).length;
    t.eq(n, 10);
  },
  "交錯裂弧：6 道路徑預警、6 道裂弧（只打前方半空間）；遠近散羽：5 發；聚束獵射：瞄準 2.5 秒後一次判定並暈眩"(t) {
    {
      const w = den();
      const b = ready(w);
      fresh(w, b);
      w.hero.x = b.x + 4; w.hero.y = b.y;
      MOVES.annihilation(w, b);
      t.eq(b.form, "stance");
      steps(w, 60 * 4);
      t.eq(w.eventLog.filter((ev) => ev.kind === "telegraph" && ev.sourceId === b.id && ev.shape.kind === "rect").length, 6);
      t.eq(w.eventLog.filter((ev) => ev.kind === "projectile.spawn" && ev.style === "inkBolt").length, 6);
      t.eq(b.form, "maw");
    }
    {
      const w = den();
      const b = ready(w);
      fresh(w, b);
      MOVES.scatterShot(w, b);
      steps(w, 60 * 2.5);
      t.eq(w.eventLog.filter((ev) => ev.kind === "projectile.spawn" && ev.style === "blade").length, 5);
    }
    {
      const w = den();
      const b = ready(w);
      fresh(w, b);
      w.hero.x = b.x; w.hero.y = b.y + 6;
      MOVES.precisionShot(w, b);
      t.eq(b.form, "hunter");
      let stunned = false;
      for (let i = 0; i < 60 * 3.2; i++) { w.hero.invulnUntil = 0; stepWorld(w, idle()); w.hero.hp = w.hero.maxHp; if (w.hero.statuses.stun) stunned = true; }
      t.ok(stunned, "命中暈眩 1 秒");
    }
  },
  "連鎖曜爆：15 跳光爆；首領在圈內時回血"(t) {
    const w = den();
    const b = ready(w);
    fresh(w, b);
    w.hero.x = b.x; w.hero.y = b.y + 2; // 首領與英雄都在落點附近
    b.hp = Math.round(b.maxHp * 0.5);
    MOVES.chainReaction(w, b);
    for (let i = 0; i < 60 * 9; i++) { w.hero.invulnUntil = 0; stepWorld(w, idle()); w.hero.hp = w.hero.maxHp; }
    t.eq(w.eventLog.filter((ev) => ev.kind === "area.hit" && ev.tag === "mawChain").length, 15);
    t.ok(w.eventLog.some((ev) => ev.kind === "heal" && ev.reason === "mawChain"), "首領在圈內回血");
  },
  "生命門檻演出：第一次跌破 75%／35% 打字卡（只演一次）"(t) {
    const w = den();
    const b = ready(w);
    b.hp = b.maxHp * 0.7; steps(w, 2);
    b.hp = b.maxHp * 0.9; steps(w, 2);
    b.hp = b.maxHp * 0.7; steps(w, 2);
    b.hp = b.maxHp * 0.3; steps(w, 2);
    const ults = w.eventLog.filter((ev) => ev.kind === "boss.ultimate").map((ev) => ev.subKind).filter((k) => k.startsWith("mawTier"));
    t.eq(ults, ["mawTier1", "mawTier2"]);
  },
  "繪製器：七種形態 × 四種姿勢都畫得出來；伴獸會浮動"(t) {
    for (const form of ["maw", "stance", "hunter", "radiant", "pact", "star", "overdrive", undefined]) for (const action of ["idle", "windup", "dash", "charge"]) {
      const s = paintMawDevourer({ form, action, moving: action === "idle", frame: 2, facingLeft: action === "dash" });
      // 新風格（樣板 A）的圖會裁掉四周空白，尺寸隨形態變：檢查落在首領的合理範圍、沒有碰到畫布邊
      t.ok(s.buf.w >= 24 && s.buf.w <= 130 && s.buf.h >= 60 && s.buf.h <= 120 && !s.clipped && s.lights.length > 0, `${form}/${action}`);
    }
    const viaFlags = paintMawDevourer({ action: "idle", moving: false, frame: 0, facingLeft: false, flags: { form: "star" } });
    t.ok(viaFlags.lights.some((l) => l.c[0] === 255 && l.c[1] === 230), "pose.flags.form 也能切形態");
    // 新風格的待機起伏看循環格 cycle（src/render/enemy_anim.js），不看舊的 frame
    const a = paintMawPactBeast({ action: "idle", state: "idle", t: 0, cycle: 0, frame: 0, hover: true, facingLeft: false }), b2 = paintMawPactBeast({ action: "idle", state: "idle", t: 0, cycle: 4, frame: 2, hover: true, facingLeft: false });
    t.ok(a.buf.w >= 36 && a.buf.w <= 80 && (a.buf.h !== b2.buf.h || a.ay !== b2.ay || a.buf.data.some((v, i) => v !== b2.buf.data[i])), "待機起伏影格");
  },
};

export default tests;
