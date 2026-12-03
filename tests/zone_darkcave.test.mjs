// 礦潮穴（tier 1，docs/zones/darkcave.md）：每種敵人在房間裡打 20 秒會出招、規格關鍵數值、首領招式池（含困難池）與生命門檻、planZones 抽得到。
import { createContent } from "../src/content/index.js";
import { newRun, planZones } from "../src/run/run.js";
import { createWorld, stepWorld } from "../src/sim/world.js";
import { dealDamage } from "../src/sim/combat.js";
import { applyElement } from "../src/sim/statuses.js";
import { roundHalfEven, volleyPerWave, outerRingStrike, forkStrike } from "../src/sim/batches/zone_darkcave_boss.js";
import { applyStatus } from "../src/sim/statuses.js";

const content = createContent();
const idle = (o = {}) => ({ mx: 0, my: 0, ax: 0, ay: 0, attack: false, q: false, w: false, e: false, r: false, dodge: false, interact: false, dismantle: false, ...o });

/** 英雄站在礦潮穴房間裡，對上指定敵人。 */
function arena(enemyId, { boss = false, hard = false, miniBoss = false, room } = {}) {
  const eq = newRun(content, { seed: 1, heroId: "hero.verdedge" }).equipment;
  const scale = { hp: 1, damage: 0.3, hardBoss: hard, specialSkill: hard ? 0.5 : 0.25 };
  const encounter = boss
    ? { kind: "boss", boss: enemyId, scale, initialDelay: 0.1 }
    : { kind: "waves", scale, initialDelay: 0.1, waves: [{ enemies: [{ id: enemyId, miniBoss }], nextAtPopulation: 0, timeout: 999, spawnInterval: 0.05 }] };
  const w = createWorld({ content, roomId: room ?? (boss ? "room.cave_shaft" : "room.cave_vein"), roomSeed: 7, nodeType: boss ? "boss" : "combat", depth: 1, encounter, heroSetup: { heroId: "hero.verdedge", equipment: eq, hp: null } });
  w.eventLog = [];
  return w;
}
const actionsOf = (w, id) => new Set(w.eventLog.filter((e) => e.kind === "enemy.action" && (!id || w.entities.find((x) => x.id === e.entityId)?.contentId === id)).map((e) => e.action));
/** 英雄左右晃動（讓遠程敵人與首領的預測有變化），生命鎖滿。 */
const wiggle = (i) => idle({ my: i < 40 ? -1 : 0, mx: i < 40 ? 0 : Math.sin(i / 45) * 0.6 });

const tests = {
  "規格數值：生命／攻擊／移速／人口與招式係數"(t) {
    const p = (id) => content.get(id).params;
    t.eq([p("enemy.ashwing").hp, p("enemy.ashwing").ad, p("enemy.ashwing").speed, p("enemy.ashwing").cost], [40, 15, 7, 0.25]);
    t.eq([p("enemy.cragclaw").hp, p("enemy.cragclaw").ad, p("enemy.cragclaw").armor.amount, p("enemy.cragclaw").armor.breakAt], [263, 35, 35, 0.35]);
    t.eq([p("enemy.gloomshard").hp, p("enemy.gloomshard").ap, p("enemy.gloomshard").cost, p("enemy.gloomshard").moves.bolt.coef, p("enemy.gloomshard").moves.barrage.coef], [380, 30, 1.25, 0.7, 0.5]);
    t.eq([p("enemy.misttail").hp, p("enemy.misttail").ap, p("enemy.misttail").moves.stream.shots, p("enemy.misttail").moves.stream.coef], [220, 36, 15, 0.2]);
    t.eq([p("enemy.bellwarden").hp, p("enemy.bellwarden").ad, p("enemy.bellwarden").cost, p("enemy.bellwarden").moves.hypnotize.radius, p("enemy.bellwarden").moves.hypnotize.range], [600, 34, 1.3, 5, 4]);
    const b = p("enemy.lampseer");
    t.eq([b.hp, b.ad, b.ap, b.speed, content.get("enemy.lampseer").boss], [8800, 50, 50, 5, true]);
    t.eq([b.moves.redFissure.coef, b.moves.redFissure.radius, b.moves.greenOrb.coef, b.moves.attack.coef, b.moves.yellowDiagram.coef, b.moves.purpleOrb.coef, b.moves.tunnelVision.second.coef], [3.4, 6, 2.5, 0.8, 1.5, 2, 2.7]);
    t.eq([p("enemy.echoshade").hp, p("enemy.echoshade").ap, p("enemy.echoshade").cost], [1200, 13, 0]);
  },
  "區域：tier 1、規格資源順序 0、房間池齊全、刷怪表照 spawn_DarkCave_Default"(t) {
    const z = content.get("zone.darkcave").params;
    t.eq([z.tier, z.specOrder, z.specName], [1, 0, "Zone_DarkCave"]);
    t.ok(z.roomPools.start.length >= 1 && z.roomPools.combat.length >= 4 && z.roomPools.merchant.length >= 1 && z.roomPools.boss.length >= 1, "房間池");
    for (const id of Object.values(z.roomPools).flat()) t.eq(content.get(id).params.theme, "darkcave", `${id} 主題`);
    t.eq(z.encounters.combat.pool.map((x) => [x.enemy, x.chance, x.minCleared]), [["enemy.ashwing", 0.5, 0], ["enemy.cragclaw", 0.75, 0], ["enemy.gloomshard", 0.75, 1], ["enemy.misttail", 0.75, 2], ["enemy.bellwarden", 0.5, 3]]);
    t.eq(z.encounters.boss.bosses, ["enemy.lampseer"]);
  },
  "planZones：有些種子在 tier 1 抽到礦潮穴（第二區）"(t) {
    let found = -1;
    for (let seed = 1; seed < 400 && found < 0; seed++) if (planZones(content, seed)[1] === "zone.darkcave") found = seed;
    t.ok(found > 0, "400 個種子內抽得到");
    t.eq(planZones(content, found)[0], "zone.duskhusk");
  },
  "甲殼獸：開場 +35 護甲，生命 ≤35% 破甲一次"(t) {
    const w = arena("enemy.cragclaw");
    for (let i = 0; i < 120; i++) stepWorld(w, wiggle(i));
    const s = w.entities.find((e) => e.contentId === "enemy.cragclaw");
    t.ok(s && s.armor === 35, `護甲 ${s?.armor}`);
    s.hp = s.maxHp * 0.3; stepWorld(w, idle());
    t.eq(s.armor, 0, "破甲");
    t.ok(w.eventLog.some((e) => e.kind === "stagger" && e.entityId === s.id), "破甲硬直");
    s.hp = s.maxHp; stepWorld(w, idle());
    t.eq(s.armor, 0, "回血不重裝");
  },
  "甲殼獸小頭目：跨過 75／50／25% 各召 5 隻灰絨掠翼"(t) {
    const w = arena("enemy.cragclaw", { miniBoss: true });
    for (let i = 0; i < 120; i++) stepWorld(w, wiggle(i));
    const s = w.entities.find((e) => e.contentId === "enemy.cragclaw");
    t.ok(s?.miniBoss, "小頭目");
    s.hp = s.maxHp * 0.2; // 一次大傷跨三條線
    for (let i = 0; i < 5; i++) stepWorld(w, idle());
    t.eq(w.entities.filter((e) => e.alive && e.contentId === "enemy.ashwing").length, 15);
  },
  "鎮壓獸催眠：暗層 ≥5 暈眩（2 秒限流），不足 5 層緩速 60%"(t) {
    const w = arena("enemy.bellwarden");
    let stunned = false, slowed = false;
    for (let i = 0; i < 60 * 20; i++) {
      stepWorld(w, idle({ my: i < 40 ? -1 : 0 }));
      w.hero.hp = w.hero.maxHp;
      if (w.hero.statuses.stun) stunned = true;
      if ((w.hero.statuses.slow?.amount ?? 0) >= 0.59) slowed = true;
      if (i === 60 * 10) for (let k = 0; k < 6; k++) applyElement(w, w.hero, "dark", 1, null);
    }
    t.ok(actionsOf(w).has("hypnotize"), "有催眠");
    t.ok(slowed, "緩速分支");
    t.ok(stunned, "暈眩分支");
  },
  "洞燈司祭：普通池——落燈連射、移燈閃身、逐影青燈；<75% 赤燈裂地與六燈辨影；<40% 熄燈獵場"(t) {
    const w = arena("enemy.lampseer", { boss: true });
    let boss = null;
    const seen = new Set();
    for (let i = 0; i < 60 * 90; i++) {
      stepWorld(w, wiggle(i));
      w.hero.hp = w.hero.maxHp;
      boss = boss ?? w.entities.find((e) => e.contentId === "enemy.lampseer");
      if (!boss) continue;
      if (i === 60 * 8) { boss.hp = boss.maxHp * 0.8; } // 觸發閃身（掉 ≥10%）
      if (i === 60 * 20) { boss.hp = boss.maxHp * 0.7; }
      if (i === 60 * 40) { boss.hp = boss.maxHp * 0.6; }
      if (i === 60 * 55) { boss.hp = boss.maxHp * 0.35; }
      // 打幻軀讓辨影結束
      for (const c of w.entities) if (c.alive && c.contentId === "enemy.echoshade" && i % 30 === 0) { seen.add("clone"); c.invulnUntil = 0; dealDamage(w, { source: w.hero, target: c, base: c.maxHp * 0.25, type: "true" }); }
    }
    const used = actionsOf(w, "enemy.lampseer");
    for (const name of ["attack", "blink", "greenOrb", "redFissure", "hallucination", "tunnelVision"]) t.ok(used.has(name), `用了 ${name}（全部：${[...used].join("、")}）`);
    t.ok(seen.has("clone"), "六燈辨影生成了幻軀");
    t.ok(w.eventLog.some((e) => e.kind === "lampseer.stage" && e.stage === 3), "生命門檻（<40%）");
    t.ok(w.eventLog.some((e) => e.kind === "hit" && e.targetTeam === "hero"), "打到英雄");
    t.ok(!used.has("yellowDiagram") && !used.has("purpleOrb"), "普通難度不用 pool 1");
  },
  "洞燈司祭：困難池——五芒燈陣、紫燈湧域、受擊替燈（不再用赤燈與青燈）"(t) {
    const w = arena("enemy.lampseer", { boss: true, hard: true });
    let boss = null;
    for (let i = 0; i < 60 * 70; i++) {
      stepWorld(w, wiggle(i));
      w.hero.hp = w.hero.maxHp;
      boss = boss ?? w.entities.find((e) => e.contentId === "enemy.lampseer");
      if (!boss) continue;
      if (i === 60 * 6) boss.hp = boss.maxHp * 0.7;
      // 持續打首領（替燈要靠受傷觸發）
      if (i > 60 * 8 && i % 20 === 0 && boss.hittable && boss.hp > boss.maxHp * 0.45) { boss.invulnUntil = 0; dealDamage(w, { source: w.hero, target: boss, base: 30, type: "true" }); }
    }
    const used = actionsOf(w, "enemy.lampseer");
    for (const name of ["yellowDiagram", "purpleOrb", "substitution"]) t.ok(used.has(name), `用了 ${name}（全部：${[...used].join("、")}）`);
    t.ok(!used.has("redFissure") && !used.has("greenOrb"), "不用 pool 0 招式");
  },
  "洞燈司祭：熄燈獵場困難池首輪內圈、次輪外環（安全圈 r5）；結束回到中央"(t) {
    const w = arena("enemy.lampseer", { boss: true, hard: true });
    let boss = null;
    for (let i = 0; i < 60 * 70 && !(boss?.ai.tunnelDone); i++) {
      stepWorld(w, wiggle(i));
      w.hero.hp = w.hero.maxHp;
      boss = boss ?? w.entities.find((e) => e.contentId === "enemy.lampseer");
      if (boss?.ai.tunnel) boss.ai.tunnelSeen = true;
      if (boss?.action?.name === "tunnelVision" && boss.ai.wasHidden && !boss.hidden) boss.ai.reveals = (boss.ai.reveals ?? 0) + 1; // 測試自己記：獵場中從隱身變成現身的次數
      if (boss) boss.ai.wasHidden = !!boss.hidden;
      if (boss?.ai.tunnelSeen && !boss.ai.tunnel && !boss.action) boss.ai.tunnelDone = true;
      if (boss && i === 60 * 5) { boss.hp = boss.maxHp * 0.39; boss.ai.lastBlinkHp = 0.39; boss.cooldowns.hallucination = 1e9; }
    }
    t.ok(actionsOf(w, "enemy.lampseer").has("tunnelVision"), "放了熄燈獵場");
    const tele = w.eventLog.filter((e) => e.kind === "telegraph" && e.sourceId === boss.id);
    t.ok(tele.some((e) => e.shape.kind === "circle" && e.shape.r === 7.5), "內圈 r7.5");
    t.ok(tele.some((e) => e.style === "safe" && e.shape.r === 5), "外環的安全圈 r5");
    t.ok(boss.ai.tunnelDone && !boss.hidden, "結束後現身");
    const c = content.get("room.cave_shaft").params.center;
    t.ok(Math.hypot(boss.x - c.x, boss.y - c.y) < 1.5, `回到中央（${boss.x.toFixed(1)}, ${boss.y.toFixed(1)}）`);
  },
  "多塊判定：叉形子段打得到叉上的英雄、打不到叉外；外環打得到環上、安全圈 r5 內不受傷"(t) {
    const w = arena("enemy.lampseer", { boss: true });
    for (let i = 0; i < 300; i++) stepWorld(w, idle({ my: i < 40 ? -1 : 0 }));
    const boss = w.entities.find((e) => e.contentId === "enemy.lampseer");
    const h = w.hero;
    const hitOnce = (setup) => {
      w.hero.hp = w.hero.maxHp; h.invulnUntil = 0;
      const before = h.hp;
      setup();
      for (let i = 0; i < 30; i++) { stepWorld(w, idle()); }
      return before - h.hp;
    };
    const cx = 23, cy = 20;
    const place = (x, y) => { h.x = x; h.y = y; };
    // 叉形：朝 +x，中叉沿 x 軸 −0.5～9.5；(cx+5, cy) 在中叉上、(cx+5, cy+4) 在叉縫之間
    t.ok(hitOnce(() => { place(cx + 5, cy); forkStrike(w, boss, cx, cy, 0, 0.2, { damage: 50, type: "magic" }); }) > 0, "中叉上受傷");
    t.ok(hitOnce(() => { place(cx + 2, cy + 4.5); forkStrike(w, boss, cx, cy, 0, 0.2, { damage: 50, type: "magic" }); }) === 0, "叉縫之間不受傷");
    const s = content.get("enemy.lampseer").params.moves.tunnelVision.second;
    t.ok(hitOnce(() => { place(cx + 1, cy); outerRingStrike(w, boss, { x: cx, y: cy }, { ...s, outerDelay: 0.2 }, { damage: 50, type: "magic" }); }) === 0, "安全圈內不受傷");
    t.ok(hitOnce(() => { place(cx + 8, cy); outerRingStrike(w, boss, { x: cx, y: cy }, { ...s, outerDelay: 0.2 }, { damage: 50, type: "magic" }); }) > 0, "環上受傷");
  },
  "潛行者：吐流的通道被打斷後，冷卻照常結束（不會永遠鎖住）"(t) {
    const w = arena("enemy.misttail");
    let stunned = false;
    for (let i = 0; i < 60 * 25; i++) {
      stepWorld(w, idle({ my: i < 40 ? -1 : 0 }));
      w.hero.hp = w.hero.maxHp;
      const o = w.entities.find((e) => e.contentId === "enemy.misttail" && e.alive);
      if (o && !stunned && o.action?.name === "stream" && o.action.phaseName === "windup") { stunned = true; applyStatus(w, o, "stun", { duration: 0.5 }); }
    }
    t.ok(stunned, "有在通道中被暈眩");
    t.ok(w.eventLog.filter((e) => e.kind === "enemy.action" && e.action === "stream").length >= 2, "之後還會再吐流");
  },
  "洞燈司祭：普通難度熄燈獵場會跑完並回到中央；沒有假動作，每次現身都真的出爪（使用者指示）"(t) {
    const w = arena("enemy.lampseer", { boss: true });
    let boss = null;
    for (let i = 0; i < 60 * 70 && !(boss?.ai.tunnelDone); i++) {
      stepWorld(w, wiggle(i));
      w.hero.hp = w.hero.maxHp;
      boss = boss ?? w.entities.find((e) => e.contentId === "enemy.lampseer");
      if (boss?.ai.tunnel) boss.ai.tunnelSeen = true;
      if (boss?.action?.name === "tunnelVision" && boss.ai.wasHidden && !boss.hidden) boss.ai.reveals = (boss.ai.reveals ?? 0) + 1; // 測試自己記：獵場中從隱身變成現身的次數
      if (boss) boss.ai.wasHidden = !!boss.hidden;
      if (boss?.ai.tunnelSeen && !boss.ai.tunnel && !boss.action) boss.ai.tunnelDone = true;
      if (boss && i === 60 * 5) { boss.hp = boss.maxHp * 0.39; boss.ai.lastBlinkHp = 0.39; boss.cooldowns.hallucination = 1e9; }
    }
    t.ok(boss.ai.tunnelDone && !boss.hidden && boss.hittable, "跑完、現身、可被打");
    const claws = w.eventLog.filter((e) => e.kind === "telegraph" && e.sourceId === boss.id && e.shape.kind === "rect" && e.shape.width === 4.6).length;
    t.eq(claws, 4, "四輪爪擊");
    t.eq(boss.ai.reveals, 5, "獵場中現身 5 次＝4 次出爪＋最後閃回中央 1 次（沒有現身後又消失的假動作）");
  },
  "落燈連射：波數半整數取偶、每波 4／6／7 發、幻軀 1 發"(t) {
    t.eq([roundHalfEven(2.5), roundHalfEven(3.5), roundHalfEven(4.5), roundHalfEven(2.49), roundHalfEven(4.51)], [2, 4, 4, 2, 5]);
    const m = content.get("enemy.lampseer").params.moves.attack;
    const fake = (hp, behavior = "caveSeeker") => ({ hp, maxHp: 100, behavior, ai: {} });
    t.eq([volleyPerWave(fake(80), m), volleyPerWave(fake(50), m), volleyPerWave(fake(40), m), volleyPerWave(fake(80, "caveEchoshade"), m)], [4, 6, 7, 1]);
  },
};

// 每種一般敵人：放進房間打 20 秒，要出招、打到英雄、不出錯
for (const id of ["enemy.ashwing", "enemy.cragclaw", "enemy.gloomshard", "enemy.misttail", "enemy.bellwarden"]) {
  tests[`${id}：20 秒內會出招並打到英雄`] = (t) => {
    const w = arena(id);
    for (let i = 0; i < 60 * 20; i++) {
      stepWorld(w, idle({ my: i < 40 ? -1 : 0 })); // 站著不動（潛行者的暗流方向固定，橫移就閃得掉）
      w.hero.hp = w.hero.maxHp;
      for (const e of w.entities) if (e.type === "enemy") e.hp = Math.max(e.hp, e.maxHp * 0.9); // 保持在 90% 以上（浮游體 <80% 才傳送）
    }
    const actions = actionsOf(w, id);
    t.ok(actions.size > 0, `${id} 有出招：${[...actions].join("、")}`);
    t.ok(w.eventLog.some((e) => e.kind === "hit" && e.targetTeam === "hero"), `${id} 打到英雄`);
  };
}
// 特殊招式：衝刺、跳躍、彈幕、傳送、暗流
tests["特殊招式：掠翼衝刺、伏爪跳躍、碎核彈幕與傳送、潛行者暗流"] = (t) => {
  const want = { "enemy.ashwing": "dash", "enemy.cragclaw": "jump", "enemy.gloomshard": "barrage", "enemy.misttail": "stream" };
  for (const [id, move] of Object.entries(want)) {
    const w = arena(id, { room: "room.cave_columns" });
    for (let i = 0; i < 60 * 30 && !actionsOf(w, id).has(move); i++) {
      // 英雄繞圈跑（拉開距離，觸發跳躍與遠程招）
      stepWorld(w, idle({ my: i < 40 ? -1 : Math.sin(i / 70), mx: i < 40 ? 0 : Math.cos(i / 70) }));
      w.hero.hp = w.hero.maxHp;
    }
    t.ok(actionsOf(w, id).has(move), `${id} 用了 ${move}（全部：${[...actionsOf(w, id)].join("、")}）`);
  }
  const w = arena("enemy.gloomshard");
  for (let i = 0; i < 60 * 15 && !actionsOf(w).has("teleport"); i++) {
    stepWorld(w, wiggle(i));
    w.hero.hp = w.hero.maxHp;
    const g = w.entities.find((e) => e.contentId === "enemy.gloomshard" && e.alive);
    if (g && !g.spawning && i % 40 === 0) { g.invulnUntil = 0; g.hp = Math.min(g.hp, g.maxHp * 0.7); dealDamage(w, { source: w.hero, target: g, base: 1, type: "true" }); }
  }
  t.ok(actionsOf(w).has("teleport"), "碎核受傷且 <80% 時傳送");
};

export default tests;
