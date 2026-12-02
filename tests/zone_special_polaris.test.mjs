// 晝蝕雙相者（docs/zones/special_polaris.md）：規格數值、晝相／獸相各打 20 秒、18 招逐一施放、致死轉形演出 → 獸相回滿、獸相死亡、召喚物不擋勝利、適應公式。
import { createContent } from "../src/content/index.js";
import { newRun } from "../src/run/run.js";
import { createWorld, stepWorld } from "../src/sim/world.js";
import { dealDamage } from "../src/sim/combat.js";
import { MOVES, adaptationStats, PHASE_CUTSCENE } from "../src/sim/batches/zone_special_polaris.js";
import { SPEAR_PATTERNS, purgatoryPoints, cleanseScore } from "../src/sim/batches/zone_special_polaris_holy.js";
import { secondChance } from "../src/sim/batches/zone_special_polaris_monster.js";
import { shieldOf } from "../src/sim/batches/zone_special_kit.js";
import { paintPolaris, paintBeacon } from "../src/render/zone_packs/zone_special_polaris.js";

const content = createContent();
const idle = (o = {}) => ({ mx: 0, my: 0, ax: 0, ay: 0, attack: false, q: false, w: false, e: false, r: false, dodge: false, interact: false, dismantle: false, ...o });

/** 英雄站進無星之徑，對上晝蝕雙相者（傷害倍率低，不容易死）。 */
function arena({ damage = 0.2, seed = 11 } = {}) {
  const eq = newRun(content, { seed: 1, heroId: "hero.verdedge" }).equipment;
  const encounter = { kind: "boss", boss: "enemy.polaris", scale: { hp: 1, damage, specialSkill: 0.25 }, initialDelay: 0.1 };
  const w = createWorld({ content, roomId: "room.polaris_starless", roomSeed: seed, nodeType: "boss", depth: 1, encounter, heroSetup: { heroId: "hero.verdedge", equipment: eq, hp: null } });
  w.eventLog = [];
  return w;
}
const boss = (w) => w.entities.find((e) => e.alive && e.contentId === "enemy.polaris");
function ready(w) {
  for (let i = 0; i < 60 * 8; i++) { stepWorld(w, idle({ my: i < 40 ? -1 : 0 })); const b = boss(w); if (b?.ai.init && !b.spawning && !w.cutscene && w.tick >= (w.cutsceneAiResume ?? 0)) return b; }
  throw new Error("首領沒有開始");
}
const steps = (w, n, keepAlive = true, cmd = idle()) => { for (let i = 0; i < n; i++) { stepWorld(w, cmd); if (keepAlive) { w.hero.hp = w.hero.maxHp; } } };
const fatal = (w, b) => { b.invulnUntil = 0; b.shields = []; dealDamage(w, { source: w.hero, target: b, base: b.hp + 99999, type: "true" }); };
const near = (t, a, b, eps, msg = "") => t.ok(Math.abs(a - b) <= eps, `${msg} ${a} ≈ ${b}`);
const fromBoss = (w, b, kind) => w.eventLog.filter((ev) => ev.kind === kind && ev.sourceId === b.id);
/** 直接把首領推進獸相（跑完整個轉形）。 */
function toMonster(w, b) {
  fatal(w, b);
  for (let i = 0; i < 60 * 20 && !(b.form === "monster" && b.invulnUntil === 0 && !w.cutscene); i++) { stepWorld(w, idle()); w.hero.hp = w.hero.maxHp; }
  if (b.form !== "monster") throw new Error("沒有進入獸相");
  steps(w, 60);
}

const tests = {
  "規格數值：生命 18000、AD／AP 44、晝相移速 5／獸相 7.5、護盾 50%、首次受傷護甲 60/50 × 32/16/8、自適應 0.04/0.08/0.2"(t) {
    const p = content.get("enemy.polaris").params, m = p.moves;
    t.eq([p.hp, p.ad, p.ap, p.speed, p.monsterSpeed, p.cost], [18000, 44, 44, 5, 7.5, 1]);
    t.eq([p.initialShield.ratio, p.armorBoost.holy, p.armorBoost.other, p.armorBoost.durations], [0.5, 60, 50, [32, 16, 8]]);
    t.eq([p.adaptiveDamage.maxHp, p.adaptiveDamage.currentHp, p.adaptiveDamage.currentShield], [0.04, 0.08, 0.2]);
    t.eq([p.adaptation.desiredCombatTime, p.adaptation.hpPctMin, p.adaptation.hpPctMax, p.adaptation.hpScale], [160, 10, 600, 0.8], "canonical 覆寫 C# 預設");
    t.eq([p.phaseChange.initialDelay, p.phaseChange.explodeDelay, p.phaseChange.healTicks, p.phaseChange.postDaze], [3.5, 7, 8, 0.75]);
    t.eq([m.holyAtk.coef, m.holyAtk.cooldown, m.holyAtk.radius, m.holyScatter.coef, m.holyGoldenSpear.coef, m.holyPurgatory.coef, m.holyPurgatory.floorCoef], [0.4, 2.5, 1.6, 0.7, 0.7, 1.25, 0.15]);
    t.eq([m.holyRainFire.cooldown, m.holyRainFire.waves, m.holySummon.cooldown, m.holyCounter.cooldown, m.holyCleanse.cooldown, m.holyDash.charges], [75, 9, 70, 50, 40, 2]);
    t.eq([m.monsterAtk.firstCoef, m.monsterAtk.secondCoef, m.monsterSlashDash.coef, m.monsterCircularSwipe.coef, m.monsterJumpStomp.bigCoef, m.monsterJumpStomp.starCount], [1.3, 1.4, 1.5, 1.2, 1.6, 120]);
    t.eq([m.monsterPizzaLightning.coef, m.monsterPizzaLightning.cooldown, m.monsterScream.lock, m.monsterSmite.coef, m.monsterSmite.tickCoef, m.monsterSmite.ticks], [1.35, 70, 9.5, 1, 0.25, 27]);
    t.eq(SPEAR_PATTERNS.map((p2) => [p2.length, Math.max(...p2.map((x) => x[0]))]), [[14, 3], [13, 2], [17, 16], [21, 4]], "群槍四圖案節點數與序號上限");
  },
  "建立：50% 最大生命護盾；首次受傷給三份護甲 60（共 180），分段到期"(t) {
    const w = arena();
    const b = ready(w);
    near(t, shieldOf(b), b.maxHp * 0.5, 1);
    t.eq(b.armor, 0);
    b.invulnUntil = 0;
    dealDamage(w, { source: w.hero, target: b, base: 10, type: "physical" });
    steps(w, 1);
    t.eq(b.armor, 180, "三份 60");
    steps(w, 60 * 9);
    t.eq(b.armor, 120, "8 秒那份到期");
  },
  "晝相：20 秒內會出招（預警來源＝首領）且打到英雄；自適應：首領的傷害多加英雄生命百分比"(t) {
    const w = arena();
    const b = ready(w);
    for (let i = 0; i < 60 * 20; i++) { stepWorld(w, idle({ mx: Math.sin(i / 70) * 0.6 })); w.hero.hp = w.hero.maxHp; }
    t.ok(b.form === "holy" && b.alive);
    t.ok(fromBoss(w, b, "telegraph").length >= 5, `預警 ${fromBoss(w, b, "telegraph").length}`);
    t.ok(w.eventLog.some((ev) => ev.kind === "hit" && ev.targetType === "hero" && ev.sourceId === b.id), "打到英雄");
    w.hero.invulnUntil = 0; w.hero.hp = w.hero.maxHp;
    const before = w.hero.hp;
    dealDamage(w, { source: b, target: w.hero, base: b.ap, type: "magic" });
    const plain = Math.max(1, Math.round((b.ap * 100) / (100 + (w.hero.armor ?? 0))));
    t.ok(before - w.hero.hp > plain, `含自適應 ${before - w.hero.hp} > ${plain}`);
  },
  "18 招都能直接施放（AI 凍結）：首領自己的預警／彈體／位移事件；跑 25 秒不出錯，結束後狀態乾淨（不無敵、現形、可打、沒有動作）"(t) {
    const holy = ["holyAtk", "holyDash", "holyShortGuard", "holyScatter", "holyCleanse", "holyCounter", "holyGoldenSpear", "holyPurgatory", "holyRainFire", "holySummon"];
    const monster = ["monsterAtk", "monsterDash", "monsterSlashDash", "monsterCircularSwipe", "monsterJumpStomp", "monsterPizzaLightning", "monsterScream", "monsterSmite"];
    t.eq(Object.keys(MOVES).length, 18);
    for (const name of [...holy, ...monster]) {
      const w = arena();
      const b = ready(w);
      if (name.startsWith("monster")) toMonster(w, b);
      b.action = null;
      w.eventLog.length = 0;
      const freeze = () => { b.ai.abilityLockUntil = Infinity; b.cooldowns.holyAtk = Infinity; b.cooldowns.monsterAtk = Infinity; };
      MOVES[name](w, b);
      for (let i = 0; i < 60 * 25; i++) { freeze(); stepWorld(w, idle()); w.hero.hp = w.hero.maxHp; }
      const tele = fromBoss(w, b, "telegraph").length, proj = w.eventLog.filter((ev) => ev.kind === "projectile.spawn").length;
      const moved = w.eventLog.some((ev) => (ev.kind === "boss.jump" || ev.kind === "enemy.blink") && ev.entityId === b.id);
      t.ok(tele + proj > 0 || moved, `${name}：預警 ${tele}、彈體 ${proj}`);
      t.ok(b.alive && b.invulnUntil === 0 && !b.hidden && b.hittable && b.action == null, `${name}：結束狀態 inv=${b.invulnUntil} hidden=${b.hidden} hittable=${b.hittable} action=${b.action?.name}`);
    }
  },
  "隨機分支：三個召喚池（用其他區域包的怪）、四種群槍圖案、三種落擊圖案都能跑"(t) {
    for (let i = 0; i < 3; i++) {
      const w = arena();
      const b = ready(w);
      b.action = null;
      MOVES.holySummon(w, b, i);
      steps(w, 60 * 8);
      const ids = new Set(w.entities.filter((e) => e.summonerId === b.id).map((e) => e.contentId));
      t.ok(ids.size >= 1 && [...ids].every((id) => b.params.summonPools[i].includes(id) || b.params.summonFallback.includes(id)), `池 ${i}：${[...ids].join(",")}`);
    }
    for (let i = 0; i < 4; i++) {
      const w = arena();
      const b = ready(w);
      b.action = null; w.eventLog.length = 0;
      MOVES.holyGoldenSpear(w, b, i);
      steps(w, 60 * 6);
      const spears = w.eventLog.filter((ev) => ev.kind === "projectile.spawn" && ev.style === "blade").length;
      t.eq(spears, SPEAR_PATTERNS[i].length, `圖案 ${i}`);
    }
    for (let i = 0; i < 3; i++) {
      const w = arena();
      const b = ready(w);
      b.action = null; w.eventLog.length = 0;
      MOVES.monsterSmite(w, b, i);
      steps(w, 60 * 10);
      t.ok(fromBoss(w, b, "telegraph").length > 0, `落擊圖案 ${i}`);
    }
  },
  "完整戰鬥（逐步扣血）：AI 鏈會派出晝相與獸相的招式，最後死亡、勝利"(t) {
    const w = arena({ seed: 3 });
    let b = null;
    for (let i = 0; i < 60 * 300; i++) {
      stepWorld(w, idle({ my: i < 40 ? -1 : 0, mx: i < 40 ? 0 : Math.sin(i / 70) * 0.6 }));
      w.hero.hp = w.hero.maxHp;
      b = boss(w) ?? b;
      if (b?.ai?.init && b.alive && i % 30 === 0) { const inv = b.invulnUntil; if (inv <= w.tick) dealDamage(w, { source: w.hero, target: b, base: b.maxHp * 0.01, type: "true" }); }
      if (b && !b.alive) break;
    }
    const used = new Set(w.eventLog.filter((ev) => ev.kind === "enemy.action" && ev.entityId === b.id).map((ev) => ev.action));
    const expect = ["holyAtk", "holyDash", "holyPurgatory", "holyScatter", "holySummon", "holyRainFire", "monsterAtk", "monsterCircularSwipe", "monsterScream", "monsterPizzaLightning", "monsterJumpStomp", "monsterSlashDash"];
    const missing = expect.filter((m) => !used.has(m));
    t.eq(missing, [], `沒出現：${missing.join(",")}（出現：${[...used].join(",")}）`);
    t.ok(!b.alive && w.flags.bossDefeated && w.flags.polarisAfterFight, "死亡與戰後標記");
  },
  "環軌火雨：無敵、移到場中心、9 波 × 8 方向 × 8 層（可走才建）、判定圈繞首領旋轉"(t) {
    const w = arena();
    const b = ready(w);
    b.action = null; w.eventLog.length = 0;
    MOVES.holyRainFire(w, b);
    steps(w, 60 * 2.2);
    t.ok(b.invulnUntil > w.tick, "無敵");
    t.ok(Math.hypot(b.x - 26, b.y - 26) < 0.6, "到場中心");
    steps(w, 60 * 10.8); // 主序列共 13.125 秒
    const n = fromBoss(w, b, "telegraph").length;
    t.ok(n > 300 && n <= 9 * 64, `火雨 ${n}`);
    steps(w, 60 * 2.5);
    t.eq(b.invulnUntil, 0, "結束解除無敵");
  },
  "裂隙召集：6 批（單人人口 1 → 6 隻），召喚物 summonerId＝首領、不是 boss；首領死亡時一起倒下、勝利不被擋"(t) {
    const w = arena();
    const b = ready(w);
    b.action = null;
    MOVES.holySummon(w, b);
    steps(w, 60 * 4);
    const summons = w.entities.filter((e) => e.alive && e.summonerId === b.id);
    t.eq(summons.length, 6);
    t.ok(summons.every((s) => !s.boss && s.type === "enemy"));
    t.ok(b.ai.abilityLockUntil > w.enemyClock, "之後 10 秒不放技能");
    toMonster(w, b);
    t.eq(w.entities.filter((e) => e.alive && e.summonerId === b.id).length, 0, "轉形清場殺掉召喚物");
    MOVES.holySummon(w, b); // 獸相也能直接呼叫（測試）：再召一批，確認不擋勝利
    steps(w, 60 * 4);
    t.ok(w.entities.some((e) => e.alive && e.summonerId === b.id));
    fatal(w, b);
    t.ok(!b.alive);
    t.ok(w.flags.bossDefeated, "勝利");
    t.eq(w.entities.filter((e) => e.alive && e.summonerId === b.id).length, 0);
  },
  "致死轉形：生命鎖 1、無敵、3.5 秒後演出（cutscene.start）→ 7.35 秒爆發換獸相（drawFlags）→ 回滿、解除無敵；轉場中再致死不會重來"(t) {
    const w = arena();
    const b = ready(w);
    for (let i = 0; i < 60 * 5; i++) { stepWorld(w, idle()); w.hero.hp = w.hero.maxHp; b.invulnUntil = Math.min(b.invulnUntil, w.tick); }
    w.eventLog.length = 0;
    fatal(w, b);
    t.ok(b.alive && b.hp === 1, "致死攔截");
    stepWorld(w, idle());
    t.eq(b.form, "transition");
    t.ok(b.invulnUntil > w.tick);
    fatal(w, b); // 再次致死：仍鎖 1、不重開
    t.ok(b.alive && b.hp === 1);
    steps(w, 60 * 3.6);
    const cs = w.eventLog.filter((ev) => ev.kind === "cutscene.start" && ev.id === PHASE_CUTSCENE);
    t.eq(cs.length, 1, "一段轉形演出");
    t.ok(cs[0].title?.nameKey === "enemy.polaris.form.monster" && cs[0].shots.length >= 3, "字卡＋運鏡");
    t.ok(w.cutscene?.id === PHASE_CUTSCENE && !b.hittable);
    t.eq(b.drawFlags.form, "holy");
    steps(w, 60 * 7.5);
    t.eq(b.form, "monster");
    t.eq(b.drawFlags.form, "monster");
    t.ok(b.ai.adaptationResult && b.maxHp > 18000, `適應最大生命 ${b.maxHp}`);
    steps(w, 60 * 3);
    t.ok(!w.cutscene, "演出結束");
    t.eq(b.hp, b.maxHp, "回滿到新的最大生命");
    t.eq(b.invulnUntil, 0, "回滿後解除無敵");
    t.ok(b.hittable && b.alive);
    near(t, b.speed, 7.5 * (1 + b.ai.adaptationResult.speed / 100), 0.01);
  },
  "略過轉形演出也會換成獸相並回滿"(t) {
    const w = arena();
    const b = ready(w);
    fatal(w, b);
    steps(w, 60 * 3.6);
    t.ok(w.cutscene?.id === PHASE_CUTSCENE);
    stepWorld(w, idle({ dodge: true }));
    steps(w, 60 * 3);
    t.eq(b.form, "monster");
    t.eq(b.hp, b.maxHp);
  },
  "獸相：20 秒內會出招（預警來源＝首領）；獸相致死＝真的死亡、勝利、戰後標記 polarisAfterFight（結局 starlessPath 由出口互動決定）"(t) {
    const w = arena();
    const b = ready(w);
    toMonster(w, b);
    w.eventLog.length = 0;
    for (let i = 0; i < 60 * 20; i++) { stepWorld(w, idle({ mx: Math.sin(i / 90) * 0.5 })); w.hero.hp = w.hero.maxHp; }
    t.ok(b.alive && b.form === "monster");
    t.ok(fromBoss(w, b, "telegraph").length >= 5, `預警 ${fromBoss(w, b, "telegraph").length}`);
    fatal(w, b);
    t.ok(!b.alive, "死亡");
    t.ok(w.flags.bossDefeated);
    t.eq(w.flags.polarisAfterFight?.ending, "starlessPath");
    t.ok(!w.flags.ending, "沒有直接結算（要互動出口裂隙）");
    t.ok(w.eventLog.some((ev) => ev.kind === "cutscene.start" && ev.id === "polaris.defeat"), "死亡演出");
  },
  "適應公式：HP% 160/80/40/0 秒 → 8/80/240/480%；低 factor 提高速度、高 factor 提高傷害"(t) {
    const A = content.get("enemy.polaris").params.adaptation;
    near(t, adaptationStats(A, 160, 0).hp, 8, 1e-9);
    near(t, adaptationStats(A, 80, 0).hp, 80, 1e-9);
    near(t, adaptationStats(A, 40, 0).hp, 240, 1e-9);
    near(t, adaptationStats(A, 0, 0).hp, 480, 1e-9);
    t.eq([adaptationStats(A, 100, 0).speed, adaptationStats(A, 100, 6).speed, adaptationStats(A, 100, 3.5).speed], [15, 0, 7.5]);
    t.eq([adaptationStats(A, 100, 12).damage, adaptationStats(A, 100, 16).damage, adaptationStats(A, 100, 30).damage], [0, 75, 150]);
  },
  "晝相條件：灼域數 1／3／4／6；自淨分數（火＋光＋暗＋寒冷 2）；獸相第二擊機率"(t) {
    const w = arena();
    const b = ready(w);
    t.eq(purgatoryPoints(w, b).length, 1, "滿血有盾");
    b.shields = [];
    t.eq(purgatoryPoints(w, b).length, 3, "破盾");
    b.hp = b.maxHp * 0.4;
    t.eq(purgatoryPoints(w, b).length, 6, "破盾＋半血");
    b.statuses.el_fire = { stacks: 5, until: w.tick + 600 }; b.statuses.el_light = { stacks: 2, until: w.tick + 600 }; b.statuses.el_cold = { stacks: 1, until: w.tick + 600 };
    t.eq(cleanseScore(b), 9);
    b.hp = b.maxHp * 0.5;
    near(t, secondChance(w, b), 2 * 0.5 * 0.25, 1e-9);
    b.ai.rage = true;
    near(t, secondChance(w, b), 2 * 0.5 * 0.25 * 2, 1e-9);
  },
  "全域咆哮：英雄暈眩、緩速、Q/W/E/R 鎖 2 槽 9.5 秒"(t) {
    const w = arena();
    const b = ready(w);
    toMonster(w, b);
    b.action = null;
    MOVES.monsterScream(w, b);
    steps(w, Math.ceil(60 * 2.6));
    t.ok(w.hero.statuses.slow, "緩速");
    const locked = ["q", "w", "e", "r"].filter((s) => w.hero.skills[s] && w.hero.skills[s].cooldownUntil > w.tick + 60 * 8);
    t.eq(locked.length, Math.min(2, ["q", "w", "e", "r"].filter((s) => w.hero.skills[s]).length));
    steps(w, 60 * 10);
    t.eq(["q", "w", "e", "r"].filter((s) => w.hero.skills[s] && w.hero.skills[s].cooldownUntil > w.tick + 60).length, 0, "解鎖");
  },
  "淨焰：散焰命中附淨焰（治療 ×0.5、每 1/3 秒百分比傷害），4 秒後解除並還原治療倍率"(t) {
    const w = arena();
    const b = ready(w);
    b.action = null;
    const h = w.hero;
    h.x = b.x + 4; h.y = b.y; h.invulnUntil = 0;
    MOVES.holyScatter(w, b);
    let flamed = false;
    for (let i = 0; i < 60 && !flamed; i++) { h.x = b.x + 4; h.y = b.y; stepWorld(w, idle()); flamed = !!h.statuses.polarisFlame; }
    t.ok(flamed, "附上淨焰");
    near(t, h.healAmp, 0.5, 1e-9, "治療 −50%");
    h.hp = h.maxHp; h.invulnUntil = 0;
    const hp0 = h.hp;
    for (let i = 0; i < 30; i++) { stepWorld(w, idle()); h.invulnUntil = 0; }
    t.ok(h.hp < hp0, "淨焰跳傷");
    for (let i = 0; i < 60 * 5; i++) { b.ai.abilityLockUntil = Infinity; b.cooldowns.holyAtk = Infinity; stepWorld(w, idle()); h.hp = h.maxHp; } // 凍結 AI，免得再被附上
    t.ok(!h.statuses.polarisFlame);
    near(t, h.healAmp, 1, 1e-9, "還原");
  },
  "受擊反制：反制中被技能打到 → 拆解彈命中暈 2 秒、該槽被鎖，走到落點撿回解鎖"(t) {
    const w = arena();
    const b = ready(w);
    b.action = null;
    const h = w.hero;
    MOVES.holyCounter(w, b);
    steps(w, 30);
    t.ok(b.ai.counter?.active, "反制姿態");
    b.invulnUntil = 0;
    dealDamage(w, { source: h, target: b, base: 5, type: "physical", tags: { slot: "q", skill: "test" } });
    t.ok(b.ai.counter.did, "反制成功");
    h.invulnUntil = 0;
    let stunned = false;
    for (let i = 0; i < 90 && !stunned; i++) { stepWorld(w, idle()); h.hp = h.maxHp; h.invulnUntil = Math.min(h.invulnUntil, w.tick); stunned = !!h.statuses.stun; }
    t.ok(stunned, "暈眩");
    t.ok(w.flags.polarisDisarm?.length === 1, "卸下標記（session 掛點）");
    const d = b.ai.disarms[0];
    t.ok(d && h.skills.q.cooldownUntil > w.tick + 60 * 5, "Q 槽被鎖");
    steps(w, 60 * 5);
    t.ok(d.landed, "技能落地");
    h.x = d.x; h.y = d.y;
    steps(w, 2);
    t.ok(h.skills.q.cooldownUntil <= w.tick, "撿回解鎖");
  },
  "畫面：兩種形態的精靈都畫得出來且不同（48–88 px），信標也是"(t) {
    const pose = (form, action = "idle") => ({ action, moving: false, hover: false, frame: 1, facingLeft: false, armorBroken: false, flags: form ? { form } : null });
    const h = paintPolaris(pose("holy")), m = paintPolaris(pose("monster")), d = paintPolaris(pose(null));
    // 新風格（樣板 A）的圖會裁掉四周空白：修長的人形站姿寬 24–80、高 60–90，兩相同一副骨架
    t.ok(h.buf.w >= 24 && h.buf.w <= 80 && m.buf.w >= 24 && m.buf.w <= 80 && h.buf.h >= 60 && h.buf.h <= 90 && m.buf.h >= 60 && m.buf.h <= 90 && !h.clipped && !m.clipped, "寬 24–80、高 60–90");
    t.ok(h.buf.w !== m.buf.w || h.buf.h !== m.buf.h, "剪影尺寸不同");
    t.eq([d.buf.w, d.buf.h], [h.buf.w, h.buf.h], "沒有旗標畫晝相");
    for (const a of ["windup", "charge", "dash"]) { t.ok(paintPolaris(pose("holy", a)).buf); t.ok(paintPolaris(pose("monster", a)).buf); }
    const filled = (r) => r.buf.data.reduce((s, v) => s + (v ? 1 : 0), 0);
    t.ok(filled(h) > 900 && filled(m) > 900, `像素 ${filled(h)}／${filled(m)}`);
    t.ok(paintBeacon(pose(null)).buf.w > 0);
  },
};

export default tests;
