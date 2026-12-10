// 寂鐘原（Zone_Despair，tier 3，docs/zones/despair.md）：區域路線、規格數值、每種敵人能打 20 秒不出錯且會出招、
// 敵人的關鍵機制（蛋、後跳、毒、死亡爆炸、殘留圈）、首領每一招（直接呼叫）、招式池（普通／困難）、翻滾結束條件、咆哮安全影、正面格擋。
import { newRun, advanceZone, planZones } from "../src/run/run.js";
import { stepWorld } from "../src/sim/world.js";
import { dealDamage } from "../src/sim/combat.js";
import { AZURAK_MOVES } from "../src/sim/batches/zone_despair_boss.js";
import { safeZoneOf } from "../src/sim/batches/zone_despair_boss_hard.js";
import { pointInPoly, hitsArcDonut, arcDonutTelegraph, screenAngle } from "../src/sim/batches/zone_despair_kit.js";
import { shapeHits } from "../src/sim/areas.js";
import { PAINTERS } from "../src/render/sprite_registry.js";
import despairPack from "../src/render/zone_packs/zone_despair.js";
import { sharedContent, idle, enemyArena, bossArena, emptyRoom, placeEnemy } from "./arena.mjs";

const content = sharedContent();
const BOSS = "enemy.despair_azurak";
const REGULAR = ["enemy.despair_displacer", "enemy.despair_dreadbug", "enemy.despair_fly", "enemy.despair_rat", "enemy.despair_artillery"];

/** 英雄站在寂鐘原房間裡，對上指定敵人。 */
function arena(enemyId, { boss = false, hard = false, miniBoss = false, specialSkill = 0.25 } = {}) {
  const scale = { hp: 1, damage: 0.4, hardBoss: hard, specialSkill };
  return boss
    ? bossArena(enemyId, { room: "room.despair_greatbell", seed: 7, scale, log: true })
    : enemyArena({ id: enemyId, miniBoss }, { room: "room.despair_ashfield", seed: 7, scale, log: true });
}
const heal = (w) => { w.hero.hp = w.hero.maxHp; };
const actions = (w) => new Set(w.eventLog.filter((e) => e.kind === "enemy.action").map((e) => e.action));
const heroHits = (w, from = 0) => w.eventLog.filter((e) => e.seq > from && e.kind === "hit" && e.targetType === "hero");

/** 首領房：走進去觸發首領，等登場演出＋鑽地移到中央結束，回傳首領。 */
function bossReady(w) {
  for (let i = 0; i < 60 * 9; i++) { stepWorld(w, idle({ my: i < 50 ? -1 : 0 })); heal(w); }
  const b = w.entities.find((e) => e.contentId === BOSS && e.alive);
  return b;
}
/** 等首領閒下來（沒有動作），最多 seconds 秒；閒下來就鎖住思考，避免自己出招。 */
function untilIdle(w, b, seconds = 30) {
  for (let i = 0; i < 60 * seconds && b.action; i++) { stepWorld(w, idle()); heal(w); }
  b.ai.nextThink = Infinity;
  for (const k of Object.keys(b.cooldowns)) b.cooldowns[k] = Infinity; // 不讓普攻插隊
}
/** 直接施放一招，跑 seconds 秒（英雄在場中走動、補滿血），回傳這段期間的事件。 */
function cast(w, b, name, seconds = 12, input = (i) => idle({ mx: Math.sin(i / 40), my: Math.cos(i / 55) })) {
  const from = w.seq;
  AZURAK_MOVES[name](w, b);
  for (let i = 0; i < 60 * seconds; i++) { stepWorld(w, input(i)); heal(w); b.ai.nextThink = Infinity; }
  return w.eventLog.filter((e) => e.seq > from);
}

const tests = {
  "區域路線：tier 3 只有寂鐘原，每一局最後一區都是它；進區後換地圖（規格 28 節點、商人 2–3）"(t) {
    t.eq(content.get("zone.hushbell").params.tier, 3);
    for (let seed = 1; seed <= 20; seed++) t.eq(planZones(content, seed).at(-1), "zone.hushbell", `種子 ${seed}`);
    const run = newRun(content, { seed: 4, heroId: "hero.verdedge" });
    run.zonePlan = ["zone.duskhusk", "zone.hushbell"];
    t.ok(advanceZone(content, run), "有下一區");
    t.eq(run.zoneId, "zone.hushbell");
    t.ok(run.map.nodes.length >= 22, `節點數 ${run.map.nodes.length}`);
    const shops = run.map.nodes.filter((n) => n.type === "merchant").length;
    t.ok(shops >= 2 && shops <= 3, `商人 ${shops}`);
    t.ok(run.map.nodes.some((n) => n.type === "boss"), "有首領節點");
  },

  "規格數值：生命、AD／AP、人口、招式係數（despair_enemy_parameters.json／boss_batch8_parameters.json）"(t) {
    const p = (id) => content.get(id).params;
    t.eq(["displacer", "dreadbug", "fly", "rat", "artillery"].map((n) => { const q = p(`enemy.despair_${n}`); return [q.hp, q.ad, q.ap, q.cost]; }),
      [[270, 20, 40, 1], [300, 35, 35, 1], [200, 25, 35, 1], [50, 15, 15, 0.25], [637, 80, 40, 2]]);
    t.eq([p(BOSS).hp, p(BOSS).ad, p(BOSS).speed, p("enemy.despair_spawner").hp, p("enemy.despair_pillar").hp], [13200, 45, 0, 1000, 2000]);
    const d = p("enemy.despair_displacer").moves, a = p("enemy.despair_artillery").moves, f = p("enemy.despair_fly").moves, b = p(BOSS).moves;
    t.eq([d.dash.coef, d.dash.distance, d.egg.coef, d.egg.fuse, d.egg.radius], [2, 13, 1.5, 2, 3]);
    t.eq([a.barrage.waves, a.barrage.perWave, a.barrage.pool.ticks, a.barrage.pool.coef, a.melee.radius], [3, 4, 10, 0.1, 3.85]);
    t.eq([f.attack.venom.coef, f.paralyze.speed, f.paralyze.paralysis.ticks], [0.13, 85, 3]);
    t.eq([b.atk.coef, b.atk.subCoef, b.stompTarget.coef, b.stompTarget.radius, b.roll.coef, b.roarAtk.pulses, b.stompGlobal.patterns.length], [1, 0.5, 2.25, 6.5, 1.3, 12, 14]);
    t.eq(p(BOSS).pools, [["roll", "summonDisplacers", "stompBlock", "stompGlobal", "stompTarget"], ["roll", "spawnMonsters", "doubleStomp", "roarAtk", "stompProjectile"]]);
    t.eq(content.get("zone.hushbell").params.bossDrop, { id: "skill.burrow", chance: 0.1 });
  },

  "裂隙穿行獸：蛋不綁施放者——施放者死了，蛋照樣在 2.3 秒爆炸"(t) {
    const w = arena("enemy.despair_displacer");
    for (let i = 0; i < 60 * 2; i++) stepWorld(w, idle({ my: i < 40 ? -1 : 0 }));
    const d = w.entities.find((e) => e.contentId === "enemy.despair_displacer");
    t.ok(d, "出場");
    const h = w.hero;
    const before = w.seq;
    // 讓穿行獸在英雄附近產蛋（產蛋機率拉滿、其他招鎖住）
    d.spawning = false; d.x = h.x + 6; d.y = h.y;
    d.mods = { ...d.mods, eggChance: 1e9 }; d.cooldowns = { dash: Infinity, blink: Infinity }; d.ai.nextThink = 0;
    stepWorld(w, idle());
    const eggs = w.entities.filter((e) => e.contentId === "enemy.despair_egg" && e.alive);
    t.ok(eggs.length > 0, "產了蛋");
    const e0 = eggs[0];
    h.x = e0.x; h.y = e0.y + 0.5;
    d.invulnUntil = 0;
    dealDamage(w, { source: h, target: d, base: 99999, type: "true" });
    t.ok(!d.alive, "穿行獸死了");
    for (let i = 0; i < 60 * 2.6; i++) { h.x = e0.x; h.y = e0.y + 0.5; h.invulnUntil = 0; stepWorld(w, idle()); }
    t.ok(w.eventLog.some((e) => e.seq > before && e.kind === "hit" && e.targetType === "hero" && e.tag === "despairEgg"), "蛋的爆炸打到英雄");
    t.ok(!e0.alive, "蛋殼移除");
  },

  "躍棘甲蟲：英雄放技能（Q）時會反應後跳；平常距離平方 > 3 就前跳"(t) {
    const w = arena("enemy.despair_dreadbug", { specialSkill: 100 }); // 機率拉滿
    for (let i = 0; i < 60 * 2; i++) stepWorld(w, idle({ my: i < 40 ? -1 : 0 }));
    const bug = w.entities.find((e) => e.contentId === "enemy.despair_dreadbug");
    for (let i = 0; i < 60 * 6; i++) { stepWorld(w, idle({ q: i % 30 === 0, ax: bug.x - w.hero.x, ay: bug.y - w.hero.y })); heal(w); }
    const acts = actions(w);
    t.ok(acts.has("jump"), `前跳：${[...acts].join("、")}`);
    t.ok(acts.has("jumpBack"), `反應後跳：${[...acts].join("、")}`);
  },

  "灰針翅獸：毒彈讓英雄中毒（緩速＋持續傷害）；麻痺射擊暈眩"(t) {
    const w = arena("enemy.despair_fly");
    let venom = false, stunned = false;
    for (let i = 0; i < 60 * 25; i++) {
      stepWorld(w, i < 40 ? idle({ my: -1 }) : idle());
      heal(w);
      if (w.hero.statuses.despairVenom) venom = true;
      if (w.hero.statuses.stun) stunned = true;
      for (const e of w.entities) if (e.type === "enemy") { e.hp = e.maxHp; if (e.ai) e.ai.nextThink = Math.min(e.ai.nextThink, w.enemyClock + 30); }
    }
    t.ok(venom, "中毒");
    t.ok(w.eventLog.some((e) => e.kind === "hit" && e.tag === "despairVenom"), "毒的持續傷害");
    t.ok(actions(w).has("paralyze") ? stunned : true, "麻痺射擊有暈眩");
  },

  "裂囊奔鼠：死後延遲爆炸（施放者已死也不取消）"(t) {
    const w = arena("enemy.despair_rat");
    for (let i = 0; i < 60 * 2; i++) stepWorld(w, idle({ my: i < 40 ? -1 : 0 }));
    const rat = w.entities.find((e) => e.contentId === "enemy.despair_rat");
    const h = w.hero;
    rat.x = h.x + 0.8; rat.y = h.y;
    const before = w.seq;
    rat.invulnUntil = 0;
    dealDamage(w, { source: h, target: rat, base: 99999, type: "true" });
    t.ok(!rat.alive, "死了");
    for (let i = 0; i < 60; i++) { h.invulnUntil = 0; stepWorld(w, idle()); }
    t.ok(w.eventLog.some((e) => e.seq > before && e.kind === "hit" && e.targetType === "hero" && e.tag === "ratBlast"), "爆炸打到英雄");
  },

  "囊砲重獸：砲擊 12 發，每發留下殘留圈（緩速＋傷害）"(t) {
    const w = arena("enemy.despair_artillery");
    for (let i = 0; i < 60 * 1.5; i++) stepWorld(w, idle({ my: i < 40 ? -1 : 0 }));
    const a = w.entities.find((e) => e.contentId === "enemy.despair_artillery");
    a.spawning = false;
    a.x = w.hero.x; a.y = w.hero.y - 9;
    a.cooldowns.melee = Infinity;
    for (let i = 0; i < 60 * 6; i++) { stepWorld(w, idle()); heal(w); }
    t.ok(actions(w).has("barrage"), "放了砲擊");
    t.ok(w.eventLog.filter((e) => e.kind === "bomb.explode").length >= 12, "12 發落地");
    t.ok(w.eventLog.some((e) => e.kind === "hit" && e.tag === "despairPool"), "殘留圈打到人");
  },

  "首領：普通難度只用 pool 0、困難用 pool 1（替換普攻）；招式依生命條件出現"(t) {
    for (const hard of [false, true]) {
      const w = arena(BOSS, { boss: true, hard });
      const b = bossReady(w);
      t.ok(b, "首領出場");
      b.hp = b.maxHp * 0.3; // 全部招式的生命條件都滿足
      for (let i = 0; i < 60 * 70; i++) { stepWorld(w, idle({ mx: Math.sin(i / 60), my: Math.cos(i / 77) })); heal(w); if (b.hp < b.maxHp * 0.25) b.hp = b.maxHp * 0.3; }
      const used = actions(w);
      const pool0 = ["atk", "summonDisplacers", "stompBlock", "stompGlobal", "stompTarget"], pool1 = ["altAtk", "spawnMonsters", "doubleStomp", "roarAtk", "stompProjectile"];
      const mine = hard ? pool1 : pool0, other = hard ? pool0 : pool1;
      t.ok(mine.filter((n) => used.has(n)).length >= 2, `${hard ? "困難" : "普通"}用了：${[...used].join("、")}`);
      t.ok(!other.some((n) => used.has(n)), `沒有用另一池：${[...used].join("、")}`);
    }
  },

  "首領：普通池每一招都會出預警並打得到英雄、不出錯"(t) {
    for (const name of ["atk", "summonDisplacers", "stompBlock", "stompGlobal", "stompTarget"]) {
      const w = arena(BOSS, { boss: true });
      const b = bossReady(w);
      untilIdle(w, b);
      // 英雄站在首領前方 7 格（普攻的圓與鏈、踐踏都會經過）
      const h = w.hero; h.x = b.x; h.y = b.y + 7;
      const evs = cast(w, b, name, 16, () => idle());
      t.ok(evs.some((e) => e.kind === "telegraph"), `${name} 有預警`);
      t.ok(evs.some((e) => e.kind === "hit" && e.targetType === "hero") || name === "summonDisplacers", `${name} 打到英雄`);
      if (name === "summonDisplacers") {
        t.ok(evs.some((e) => e.kind === "status" && e.status === "stun" && e.targetId === h.id), "全體暈眩");
        t.eq(w.entities.filter((e) => e.contentId === "enemy.despair_displacer").length, 6, "兩波各 3 隻穿行獸");
      }
      t.ok(b.alive, "首領還在");
    }
  },

  "首領：強化池每一招都會出預警並打得到英雄、不出錯"(t) {
    for (const name of ["altAtk", "spawnMonsters", "doubleStomp", "roarAtk", "stompProjectile"]) {
      const w = arena(BOSS, { boss: true, hard: true, specialSkill: 0.5 });
      const b = bossReady(w);
      untilIdle(w, b);
      const h = w.hero; h.x = b.x + 6; h.y = b.y + 6;
      const evs = cast(w, b, name, 16);
      t.ok(evs.some((e) => e.kind === "telegraph") || name === "spawnMonsters", `${name} 有預警`);
      if (name === "spawnMonsters") {
        const sp = w.entities.filter((e) => e.contentId === "enemy.despair_spawner" && e.alive);
        t.eq(sp.length, 2, "兩座孵化器");
        t.ok(w.entities.some((e) => e.alive && e.summonerId === b.id && e.contentId !== "enemy.despair_spawner"), "孵化器生出子怪");
        t.ok(b.cooldowns.spawnMonsters > w.enemyClock + 60 * 100, "孵化器還在：冷卻鎖住");
        for (const s of sp) { s.invulnUntil = 0; dealDamage(w, { source: h, target: s, base: 1e7, type: "true" }); }
        for (let i = 0; i < 10; i++) stepWorld(w, idle());
        t.ok(b.cooldowns.spawnMonsters < w.enemyClock + 60 * 31, "兩座都倒了才開始冷卻 30 秒");
      } else {
        t.ok(evs.some((e) => e.kind === "hit" && e.targetType === "hero"), `${name} 打到英雄`);
      }
      t.ok(b.alive, "首領還在");
    }
  },

  "首領：咆哮——站在石柱的安全影裡不受傷；4 根柱（特殊技能倍率 ≥ 0.5）"(t) {
    const w = arena(BOSS, { boss: true, hard: true, specialSkill: 0.5 });
    const b = bossReady(w);
    untilIdle(w, b);
    const h = w.hero;
    const from = w.seq;
    AZURAK_MOVES.roarAtk(w, b);
    let pillars = [];
    for (let i = 0; i < 60 * 12; i++) {
      pillars = w.entities.filter((e) => e.contentId === "enemy.despair_pillar" && e.alive);
      if (pillars.length) { // 一直站在第一根柱的影子中間
        const z = safeZoneOf(b, pillars[0], b.moves.roarAtk.safeZone);
        const cx = z.pts.reduce((s, p) => s + p[0], 0) / z.pts.length, cy = z.pts.reduce((s, p) => s + p[1], 0) / z.pts.length;
        const tx = pillars[0].x + (cx - pillars[0].x) * 0.35, ty = pillars[0].y + (cy - pillars[0].y) * 0.35;
        h.x = Math.min(w.room.w - 1, Math.max(1, tx)); h.y = Math.min(w.room.h - 1, Math.max(1, ty));
        h.invulnUntil = 0;
      }
      stepWorld(w, idle()); heal(w); b.ai.nextThink = Infinity;
      if (i === 60 * 3) t.eq(pillars.length, 4, "4 根柱");
    }
    const roarHits = w.eventLog.filter((e) => e.seq > from && e.kind === "hit" && e.targetId === h.id && e.tag === "azurakRoar");
    t.eq(roarHits.length, 0, "安全影裡沒被咆哮打到");
    t.ok(!w.entities.some((e) => e.contentId === "enemy.despair_pillar" && e.alive), "結束後柱被清掉");
    // 不在影子裡：會被打
    const w2 = arena(BOSS, { boss: true, hard: true, specialSkill: 0.5 });
    const b2 = bossReady(w2);
    untilIdle(w2, b2);
    const evs = cast(w2, b2, "roarAtk", 12, () => idle());
    t.ok(evs.some((e) => e.kind === "hit" && e.targetId === w2.hero.id && e.tag === "azurakRoar"), "站在外面被咆哮打到");
    // 孵化器站在自己的安全影裡：咆哮打不到；咆哮柱屬於英雄方（英雄打不到）
    const w3 = arena(BOSS, { boss: true, hard: true, specialSkill: 0.5 });
    const b3 = bossReady(w3);
    untilIdle(w3, b3);
    cast(w3, b3, "spawnMonsters", 4, () => idle());
    const spawners = w3.entities.filter((e) => e.contentId === "enemy.despair_spawner" && e.alive);
    t.eq(spawners.length, 2, "兩座孵化器");
    AZURAK_MOVES.roarAtk(w3, b3);
    let heroTeamPillar = false;
    for (let i = 0; i < 60 * 12; i++) { stepWorld(w3, idle()); heal(w3); b3.ai.nextThink = Infinity; if (w3.entities.some((e) => e.alive && e.contentId === "enemy.despair_pillar" && e.team === "hero")) heroTeamPillar = true; }
    t.ok(spawners.every((s) => s.alive && s.hp === s.maxHp), "孵化器在自己的影子裡沒受傷");
    t.ok(heroTeamPillar, "咆哮柱屬於英雄方");
  },

  "首領：裂地震鏈不追蹤（使用者指示）：英雄一直橫移，三條鏈的 15 個落點都在起手方向的直線上"(t) {
    const w = arena(BOSS, { boss: true });
    const b = bossReady(w);
    untilIdle(w, b);
    const m = b.moves.atk;
    const from = w.seq;
    AZURAK_MOVES.atk(w, b);
    const dir = b.dir, cx = b.x + Math.cos(dir) * m.offset, cy = b.y + Math.sin(dir) * m.offset;
    for (let i = 0; i < 60 * 3; i++) { stepWorld(w, idle({ mx: 1 })); heal(w); w.hero.invulnUntil = 0; w.hero.cameraInvulnUntil = 0; b.ai.nextThink = Infinity; }
    const quakes = w.eventLog.filter((e) => e.seq > from && e.kind === "area.hit" && e.tag === "azurakQuake");
    t.eq(quakes.length, m.chainAngles.length * m.chainCount, "3 條 × 5 段");
    const onLine = (p) => m.chainAngles.some((ang) => {
      const a = dir + (ang * Math.PI) / 180;
      return Array.from({ length: m.chainCount }, (_, k) => k + 1).some((k) => Math.hypot(cx + Math.cos(a) * m.chainGap * k - p.x, cy + Math.sin(a) * m.chainGap * k - p.y) < 1e-6);
    });
    t.ok(quakes.every((e) => onLine(e.shape)), "每個落點都在起手決定的直線上（不轉向英雄）");
  },
  "首領：翻滾——5 根柱，柱全倒才停，最後鑽地回到場地中央"(t) {
    const w = arena(BOSS, { boss: true });
    const b = bossReady(w);
    untilIdle(w, b);
    const evs0 = w.seq;
    AZURAK_MOVES.roll(w, b);
    t.ok(w.hero.cameraInvulnUntil > w.tick, "翻滾起手推鏡到場地中央：英雄有鏡頭無敵（使用者指示）");
    w.hero.cameraInvulnUntil = 0; // 這個測試看翻滾本身
    for (let i = 0; i < 60 * 1; i++) { stepWorld(w, idle()); heal(w); }
    const own = w.entities.filter((e) => e.contentId === "enemy.despair_pillar" && e.alive);
    t.eq(own.length, 5, "5 根柱");
    t.ok(b.armor >= 100, "翻滾中護甲 +100");
    for (let i = 0; i < 60 * 6; i++) { stepWorld(w, idle({ mx: Math.sin(i / 30) })); heal(w); }
    t.eq(b.action?.name, "roll", "柱還在：繼續滾");
    t.ok(w.eventLog.some((e) => e.seq > evs0 && e.kind === "hit" && e.tag === "azurakRoll"), "滾動打到英雄或柱");
    t.ok(w.eventLog.some((e) => e.seq > evs0 && e.kind === "telegraph" && e.sourceId === b.id && e.shape.kind === "rect" && e.shape.width === b.moves.roll.hitRadius * 2), "每一趟都顯示滾動路線");
    for (const p of own) { p.invulnUntil = 0; dealDamage(w, { source: w.hero, target: p, base: 1e7, type: "true" }); }
    for (let i = 0; i < 60 * 5; i++) { stepWorld(w, idle()); heal(w); }
    t.ok(b.action?.name !== "roll", "柱全倒 → 結束");
    t.ok(Math.abs(b.x - w.room.w / 2) < 0.5 && Math.abs(b.y - w.room.h / 2) < 0.5, "回到場地中央");
    t.ok(b.armor < 100, "護甲恢復");
  },

  "首領：防守踐踏的格擋——正面打不動、背後打得到"(t) {
    const w = arena(BOSS, { boss: true });
    const b = bossReady(w);
    untilIdle(w, b);
    const h = w.hero; h.x = b.x; h.y = b.y + 8;
    AZURAK_MOVES.stompBlock(w, b);
    for (let i = 0; i < 60 * 1.3; i++) { stepWorld(w, idle()); heal(w); }
    t.ok(b.guard && b.guard.until > w.tick, "格擋中");
    b.shields = [];
    const hp0 = b.hp;
    b.invulnUntil = 0;
    dealDamage(w, { source: h, target: b, base: 500, type: "true", origin: { x: b.x + Math.cos(b.dir) * 5, y: b.y + Math.sin(b.dir) * 5 } });
    t.eq(b.hp, hp0, "正面被擋");
    dealDamage(w, { source: h, target: b, base: 500, type: "true", origin: { x: b.x - Math.cos(b.dir) * 5, y: b.y - Math.sin(b.dir) * 5 } });
    t.ok(b.hp < hp0, "背後打得到");
  },

  "畫面：每個敵人／首領的繪製器都已登記、各姿勢畫得出來；主題有自創地標與枯樹灰石"(t) {
    for (const name of ["despairDisplacer", "despairDreadBug", "despairFly", "despairRat", "despairArtillery", "despairSpawner", "despairPillar", "despairEgg", "despairAzurak"]) {
      t.ok(typeof PAINTERS[name] === "function", `${name} 已登記`);
      for (const action of ["idle", "windup", "charge", "dash"]) {
        const r = PAINTERS[name]({ action, moving: true, hover: true, frame: 2, facingLeft: action === "dash" });
        t.ok(r.buf.data.some((v) => v !== 0) && r.ax > 0 && r.ay > 0, `${name}:${action} 有畫面`);
      }
    }
    const theme = despairPack.themes.despair;
    for (const k of ["despairBell", "despairBellFrame", "despairWall", "despairBanner", "despairShard", "despairPost", "tree", "rock"]) {
      const r = theme.props[k]({ kind: k, x: 0, y: 0, w: 3, h: 1.2, r: 0.8, variant: 1 });
      t.ok(r.buf.data.some((v) => v !== 0), `地標 ${k}`);
    }
    t.ok(theme.paintCanopy(30, 1).buf && theme.paintCanopy(50, 2).buf, "樹冠：枯枝與碎牆");
    for (const room of content.get("zone.hushbell").refs.rooms) t.eq(content.get(room).params.theme, "despair", `${room} 用寂鐘原主題`);
  },

  "環弧判定：完整環、扇環、innerRad > outerRad 的原資料（等同 23–29 的環）"(t) {
    const up = -Math.PI / 2;
    t.ok(hitsArcDonut(0, 0, 10, 14, up, 360, 12, 0, 0.3), "環內");
    t.ok(!hitsArcDonut(0, 0, 10, 14, up, 360, 5, 0, 0.3), "環的內洞");
    t.ok(hitsArcDonut(0, 0, 29, 23, up, 360, 0, 26, 0.3), "反向半徑");
    t.ok(hitsArcDonut(0, 0, 8, 23, up, 45, 0, -15, 0.3), "扇環中心角（畫面上方）");
    t.ok(!hitsArcDonut(0, 0, 8, 23, up, 45, 15, 0, 0.3), "扇環外");
    t.ok(pointInPoly(0.5, 0.5, [[0, 0], [1, 0], [1, 1], [0, 1]]) && !pointInPoly(2, 0.5, [[0, 0], [1, 0], [1, 1], [0, 1]]), "多邊形");
  },

  // 票 #57（使用者決定 2026-12-09，跟規格不同）：環弧踐踏的命中把英雄當成一個點；怪物照舊算自己的半徑。
  "環弧踐踏：英雄當成一個點——站在兩圈之間、身體邊緣蓋到環（不到英雄半徑）不會被打，腳進到環裡會"(t) {
    // 圖案 2：環 8–12、14–18、20–24（南邊量），12–14 是兩圈之間的空隙
    const r = sharedContent().get("hero.verdedge").params.radius ?? 0.46;
    const cases = [
      { d: 12 + r * 0.6, hit: false, what: "離內圈外緣 0.6 個英雄半徑（身體蓋到環）" },
      { d: 14 - r * 0.6, hit: false, what: "離外圈內緣 0.6 個英雄半徑（身體蓋到環）" },
      { d: 13, hit: false, what: "空隙正中間" },
      { d: 11.9, hit: true, what: "腳在 8–12 的環裡" },
      { d: 14.1, hit: true, what: "腳在 14–18 的環裡" },
    ];
    for (const c of cases) {
      const evs = stompOnce(2, (w, b) => ({ x: b.x, y: b.y + c.d }));
      const got = evs.some((e) => e.kind === "hit" && e.targetType === "hero" && e.tag === "azurakGlobal");
      t.eq(got, c.hit, `${c.what}（離中心 ${c.d.toFixed(2)}）`);
    }
  },

  "環弧踐踏：怪物照舊算自己的半徑（身體邊緣蓋到環就被打）"(t) {
    let rat = null, boss = null;
    const evs = stompOnce(2, (w, b) => ({ x: b.x - 13, y: b.y }), (w, b) => {
      boss = b;
      rat = placeEnemy(w, "enemy.despair_rat", 0, 0, { scale: { hp: 1000, damage: 0 } });
      rat.spawning = false;
    }, (w, b) => { rat.x = b.x; rat.y = b.y + 12 + rat.r * 0.6; rat.action = null; rat.ai.nextThink = Infinity; });
    const hit = evs.find((e) => e.kind === "hit" && e.targetId === rat.id && e.tag === "azurakGlobal");
    t.ok(hit, `怪物（半徑 ${rat.r}）離環 0.6 個半徑也被打`);
    const d = hit ? Math.hypot(hit.x - boss.x, hit.y - boss.y) : 0;
    t.ok(d > 12.05 && d < 12 + rat.r, `被打的那一刻腳在環外、身體蓋到環（離中心 ${d.toFixed(2)}）`);
  },

  "環弧踐踏的預警＝真正的判定（腳的位置）：圖案 0、1（反向半徑）、4（斜向扇環）、5、10（100° 扇環）、12（30 塊小扇環）"(t) {
    const pats = content.get(BOSS).params.moves.stompGlobal.patterns;
    for (const idx of [0, 1, 4, 5, 10, 12]) {
      const w = emptyRoom({ room: "room.despair_greatbell", seed: 7 });
      const cx = 0, cy = 0;
      const before = new Set(w.entities.map((e) => e.id));
      for (const [base, arc, inner, outer] of pats[idx]) arcDonutTelegraph(w, null, cx, cy, inner, outer, screenAngle(base), arc, 1.2, "boss");
      const shapes = w.entities.filter((e) => e.type === "area" && !before.has(e.id)).map((e) => e.shape);
      const bad = [];
      let checked = 0;
      for (let x = -30; x <= 30; x += 0.5) for (let y = -30; y <= 30; y += 0.5) {
        if (nearArcDonutEdge(pats[idx], cx, cy, x, y, 0.5)) continue; // 小矩形拼圓的鋸齒（±0.2 格內外）
        checked++;
        const drawn = shapes.some((s) => shapeHits(s, x, y, 0));
        const real = pats[idx].some(([base, arc, inner, outer]) => hitsArcDonut(cx, cy, inner, outer, screenAngle(base), arc, x, y, 0));
        if (drawn !== real) bad.push(`(${x}, ${y}) ${real ? "會被打但沒畫" : "畫了但打不到"}`);
      }
      t.ok(checked > 10000, `圖案 ${idx} 量了 ${checked} 點`);
      t.eq(bad.length, 0, `圖案 ${idx}：${bad.slice(0, 4).join("、")}`);
    }
  },
};

/** 點 (x, y) 離圖案裡任何一塊扇環的邊（內外圈、扇形兩側）不到 margin 格。 */
function nearArcDonutEdge(pattern, cx, cy, x, y, margin) {
  const d = Math.hypot(x - cx, y - cy);
  return pattern.some(([base, arc, inner, outer]) => {
    const lo = Math.min(inner, outer), hi = Math.max(inner, outer);
    if (Math.abs(d - hi) < margin || (lo > 0.01 && Math.abs(d - lo) < margin)) return true;
    if (arc >= 359 || d > hi + margin || d < lo - margin) return false;
    const off = Math.abs(Math.atan2(Math.sin(Math.atan2(y - cy, x - cx) - screenAngle(base)), Math.cos(Math.atan2(y - cy, x - cx) - screenAngle(base))));
    return Math.abs(Math.sin(Math.abs(off - (arc / 2) * Math.PI / 180)) * d) < margin && Math.abs(off - (arc / 2) * Math.PI / 180) < Math.PI / 2;
  });
}

/**
 * 首領房：放一次環弧踐踏、固定第 idx 個圖案、只打一波（同對照頁 demos/hd2d_despair/scene.js 的做法），英雄每個 tick 釘在 place(w, 首領) 的位置。
 * setup(w, 首領)＝施放前做的事；each(w, 首領)＝每個 tick 做的事。拿掉這一招開頭推鏡給英雄的無敵（不然第一波落在無敵裡）。回傳這一招期間的事件。
 */
function stompOnce(idx, place, setup = null, each = null) {
  const w = arena(BOSS, { boss: true });
  const b = bossReady(w);
  untilIdle(w, b);
  setup?.(w, b);
  const m = b.moves.stompGlobal;
  b.moves = { ...b.moves, stompGlobal: { ...m, patterns: [m.patterns[idx], m.patterns[idx]], waveCount: 1, waveCountMagnitude: 0 } }; // 複本：共用的內容資料不動
  const from = w.seq;
  AZURAK_MOVES.stompGlobal(w, b);
  for (const h of w.heroes) h.cameraInvulnUntil = 0;
  for (let i = 0; i < 60 * 6; i++) {
    const p = place(w, b);
    w.hero.x = p.x; w.hero.y = p.y;
    each?.(w, b);
    stepWorld(w, idle());
    heal(w);
    b.ai.nextThink = Infinity;
  }
  return w.eventLog.filter((e) => e.seq > from);
}

// 每種一般敵人（含小頭目版本）：放進房間打 20 秒，要出招、打到英雄、不出錯
for (const id of REGULAR) {
  for (const miniBoss of [false, true]) {
    if (miniBoss && !content.get("zone.hushbell").params.encounters.combat.miniBossCandidates.includes(id)) continue;
    tests[`${id}${miniBoss ? "（小頭目）" : ""}：打 20 秒會出招並打到英雄`] = (t) => {
      const w = arena(id, { miniBoss });
      for (let i = 0; i < 60 * 20; i++) {
        stepWorld(w, i < 40 ? idle({ my: -1 }) : idle({ mx: Math.sin(i / 90) * 0.4 }));
        heal(w);
        for (const e of w.entities) if (e.type === "enemy") e.hp = e.maxHp;
      }
      const acts = actions(w);
      t.ok(acts.size > 0, `${id} 有出招：${[...acts].join("、")}`);
      t.ok(heroHits(w).length > 0, `${id} 打到英雄`);
    };
  }
}

export default tests;
