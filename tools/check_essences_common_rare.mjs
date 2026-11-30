// 批次 essences_common_rare 的自我檢查（不在 npm test 裡）：每顆精華裝在真技能下（Q）與空槽（W），品質 0／40／150，
// 在 4 隻敵人前打 600 tick（普攻、施放、定期被打、被上火）、中途重建英雄；檢查不丟例外、沒有 NaN、有特效的會發 proc 事件，
// 另外檢查幾個純數值精華的狀態。用法：node tools/check_essences_common_rare.mjs [id 片段]；DARK=1 先替敵人疊暗層，ONE=1 只留一隻敵人。
import { createContent } from "../src/content/index.js";
import { createWorld, stepWorld, drainEvents } from "../src/sim/world.js";
import { newRun } from "../src/run/run.js";
import { dealDamage } from "../src/sim/combat.js";
import { applyElement } from "../src/sim/statuses.js";
import batch from "../src/content/batches/essences_common_rare.js";

await new Promise((r) => setTimeout(r, 0));
const content = createContent();
const idle = (x = {}) => ({ mx: 0, my: 0, ax: 0, ay: 0, attack: false, q: false, w: false, e: false, r: false, dodge: false, interact: false, dismantle: false, ...x });
const SETUP = {
  "essence.frostledger_wedge": { skill: "skill.frost_fan" }, "essence.rimeplate_link": { skill: "skill.frost_fan" }, "essence.rimegap_awl": { skill: "skill.frost_fan" },
  "essence.meltmark_seal": { skill: "skill.frost_fan", extra: ["essence.ember_vein"] }, "essence.charcoal_shard": { skill: "skill.frost_fan", extra: ["essence.ember_vein"] },
  "essence.lightreturn_channel": { skill: "skill.ink_bolt", extra: ["essence.arc_clasp"] }, "essence.sunkstar_band": { skill: "skill.ink_bolt" }, "essence.gloamtide_hook": { skill: "skill.ink_bolt" },
  "essence.overflow_cup": { skill: "skill.resolve" }, "essence.twinbough_clasp": { skill: "skill.resolve" }, "essence.rimeglass_cup": { skill: "skill.frost_fan", extra: ["essence.snowcast_shuttle"] },
  "essence.aperture_mirror": { skill: "skill.resolve" }, "essence.farpoint_pin": { skill: "skill.ink_bolt" },
};
const procKinds = Object.fromEntries(Object.entries(batch.essenceFx).map(([id, r]) => [id, r.procKind]));
const only = process.argv.slice(2);
const ids = batch.definitions.map((d) => d.id).filter((x) => !only.length || only.some((o) => x.includes(o)));
const report = [];
let failed = 0;
for (const id of ids) {
  for (const where of ["q", "w"]) for (const quality of [0, 40, 150]) {
    const cfg = SETUP[id] ?? { skill: "skill.ink_bolt" };
    const eq = newRun(content, { seed: 1, heroId: "hero.verdedge" }).equipment;
    eq.slots.q = { uid: 99, id: cfg.skill, level: 1 };
    eq.gems.q = [null, null, null]; eq.gems.w = [null, null, null];
    eq.gems[where][0] = { uid: 500, id, quality };
    (cfg.extra ?? []).forEach((x, i) => { eq.gems.q[i + 1] = { uid: 600 + i, id: x, quality: 40 }; });
    let w;
    try {
      w = createWorld({
        content, roomId: "room.grove_crossing", roomSeed: 5, nodeType: "combat", depth: 1,
        encounter: { kind: "waves", scale: { hp: 6, damage: 0 }, initialDelay: 0.1, waves: [{ enemies: [{ id: "enemy.buttonback" }, { id: "enemy.buttonback" }, { id: "enemy.slatepincer" }, { id: "enemy.buttonback" }], nextAtPopulation: 0, timeout: 999, spawnInterval: 0.05 }] },
        heroSetup: { heroId: "hero.verdedge", equipment: eq, hp: null },
      });
      w.eventLog = [];
      for (let i = 0; i < 40; i++) stepWorld(w, idle({ my: -1 }));
      for (let i = 0; i < 90; i++) stepWorld(w, idle());
      const h0 = w.hero;
      w.entities.filter((e) => e.type === "enemy" && e.alive).forEach((e, i) => { e.x = h0.x + (i - 1.5) * 1.3; e.y = h0.y - (i % 2 ? 2.5 : 6); e.spawning = false; });
      const probe = { atkBuff: 0, crit: 0, haste: 0 };
      for (let i = 0; i < 600; i++) {
        const h = w.hero;
        const target = w.entities.find((e) => e.type === "enemy" && e.alive);
        const aim = target ? { ax: target.x, ay: target.y } : { ax: h.x, ay: h.y - 3 };
        stepWorld(w, idle({ ...aim, attack: i % 3 !== 0, q: i % 40 === 0 }));
        if (i % 90 === 45 && target) { h.invulnUntil = 0; dealDamage(w, { source: target, target: h, base: h.maxHp * 0.2, type: "true" }); }
        if (i % 120 === 60) applyElement(w, h, "fire", 1, target);
        if (process.env.DARK && i % 30 === 0) for (const e of w.entities) if (e.type === "enemy" && e.alive) for (let k = 0; k < 3; k++) applyElement(w, e, "dark", 1, h);
        if (process.env.ONE && i === 0) w.entities.filter((e) => e.type === "enemy" && e.alive).forEach((e, k) => { if (k > 0) e.alive = false; else { e.hp = e.maxHp = 1e6; } });
        if (i === 300) { // 中途重建英雄（換配裝）：舊循環要停
          const { rebuildHero } = await import("../src/sim/hero.js");
          rebuildHero(w, { heroId: "hero.verdedge", equipment: eq, level: 1 });
        }
        if (!Number.isFinite(w.hero.hp) || !Number.isFinite(w.hero.maxHp)) throw new Error(`hp NaN at ${i}`);
        for (const e of w.entities) if (e.type === "enemy" && !Number.isFinite(e.hp)) throw new Error(`enemy hp NaN at ${i}`);
        if (w.hero.hp <= 0) { w.hero.hp = w.hero.maxHp; }
        const hh = w.hero;
        probe.atkBuff = Math.max(probe.atkBuff, hh.buffs.filter((b) => b.key?.startsWith("ecrSunkstar") && b.until > w.tick).reduce((a, b) => a + b.amount, 0));
        probe.crit = Math.max(probe.crit, hh.stats.critChance);
        probe.haste = Math.max(probe.haste, hh.skills.q?.haste ?? 0);
        drainEvents(w);
      }
      // emit 的 data.kind 會覆蓋事件 kind（emit 把 data 展開在後面），所以 essence.proc 事件其實叫 data.kind：改查全部事件
      const seen = new Set(w.eventLog.map((e) => e.kind));
      const want = procKinds[id];
      const hits = w.eventLog.filter((e) => e.kind === "hit" && e.tag?.startsWith?.("ecr")).length;
      const gold = w.stats.goldGained ?? 0;
      const timers = w.timers.length;
      const healReasons = new Set(w.eventLog.filter((e) => e.kind === "heal").map((e) => e.reason));
      const extra = id.includes("sunkstar") ? ` atkBuff=${probe.atkBuff.toFixed(2)}` : id.includes("poise") ? ` maxCrit=${probe.crit.toFixed(2)}` : id.includes("feather") ? ` qHaste=${probe.haste.toFixed(1)}` : id.includes("overflow") ? ` cupHeal=${healReasons.has("ecrOverflowCup")}` : "";
      report.push(`${id} ${where} q${quality}:${extra} proc=${want ? (seen.has(want) ? "yes" : "NO") : "-"} ecrHits=${hits} gold=${gold} timers=${timers} hp=${Math.round(w.hero.hp)}/${w.hero.maxHp} shields=${w.hero.shields.length}`);
    } catch (err) {
      failed++;
      report.push(`${id} ${where} q${quality}: THROW ${err.stack.split("\n").slice(0, 3).join(" | ")}`);
    }
  }
}
console.log(report.join("\n"));
console.log(`failed ${failed}`);
