// 星座「改技能處理器」的掛點（skill.params.star，src/sim/batches/stars_more_skill.js 的 flags）與 2026-11-27 開放的系統星：
// 每顆星裝上後技能行為照規格改變；沒裝時同一個技能維持原樣。另含召喚物星（叼金、護群、分光）、地圖迷霧（預見、晶視）、白金幣（刷新貨架）。
import { createContent } from "../src/content/index.js";
import { createWorld, stepWorld } from "../src/sim/world.js";
import { dealDamage, heal } from "../src/sim/combat.js";
import { newRun, refreshShop, enterNode } from "../src/run/run.js";
import { starsOnBossKill } from "../src/run/star_effects.js";
import { nodeRevealed, hiddenNodes } from "../src/run/map_fog.js";
import { notifyBenefit, buffSum } from "../src/sim/batches/heroes_more_common.js";
import { summonsOf } from "../src/sim/batches/heroes_more_summons.js";
import { createSession } from "../src/run/session.js";
import { createMemoryStorage } from "../src/run/save.js";
import { autopilot } from "../src/bot/autopilot.js";

const content = createContent();
const idle = (x = {}) => ({ mx: 0, my: 0, ax: 0, ay: 0, attack: false, q: false, w: false, e: false, r: false, dodge: false, interact: false, dismantle: false, ...x });
const full = (ids) => ids.map((id) => ({ id, level: content.get(id).params.values.length }));

/** 英雄（q／r 指定技能、帶星座）站在三隻鈕甲前 dist 格（敵人不動、不打人）。 */
function arena(heroId, { q, r } = {}, stars = [], dist = 3) {
  const eq = newRun(content, { seed: 1, heroId }).equipment;
  if (q) eq.slots.q = { uid: 91, id: q, level: 1 };
  if (r) eq.slots.r = { uid: 92, id: r, level: 1 };
  const w = createWorld({
    content, roomId: "room.grove_crossing", roomSeed: 5, nodeType: "combat", depth: 1,
    encounter: { kind: "waves", scale: { hp: 20, damage: 0 }, initialDelay: 0.1, waves: [{ enemies: [{ id: "enemy.buttonback" }, { id: "enemy.buttonback" }, { id: "enemy.slatepincer" }], nextAtPopulation: 0, timeout: 999, spawnInterval: 0.05 }] },
    heroSetup: { heroId, equipment: eq, hp: null, stars: full(stars) },
  });
  w.eventLog = [];
  for (let i = 0; i < 40; i++) stepWorld(w, idle({ my: -1 }));
  for (let i = 0; i < 90; i++) stepWorld(w, idle());
  pin(w, dist);
  return w;
}
/** 把敵人固定在英雄前方（每 tick 呼叫，讓牠們不亂跑）。 */
function pin(w, d = 3) {
  const h = w.hero;
  w.entities.filter((e) => e.type === "enemy" && e.alive).forEach((e, i) => { e.x = h.x + (i - 1) * 1.2; e.y = h.y - d; e.spawning = false; e.action = null; e.hp = Math.max(e.hp, e.maxHp * 0.5); });
}
const foe = (w) => w.entities.find((e) => e.type === "enemy" && e.alive);
/** 跑 n tick；press＝{ tick: { q: true, ... } }。 */
function run(w, n, press = {}, aim = null, keepPinned = true) {
  for (let i = 0; i < n; i++) {
    const a = aim ?? { ax: foe(w)?.x ?? w.hero.x, ay: foe(w)?.y ?? w.hero.y - 3 };
    stepWorld(w, idle({ ...a, ...(press[i] ?? {}) }));
    if (keepPinned) for (const e of w.entities) if (e.type === "enemy" && e.alive) { e.action = null; e.hp = Math.max(e.hp, e.maxHp * 0.5); }
  }
}
const fxOf = (w, skillId, phase) => w.eventLog.filter((e) => e.kind === "skill.fx" && e.skillId === skillId && (!phase || e.phase === phase));

export default {
  "掛點只在裝星時出現：沒裝星的技能 params.star 是 undefined"(t) {
    const w = arena("hero.rimeforge", { q: "skill.frost_dome" });
    t.eq(w.hero.skills.q.params.star, undefined);
    const w2 = arena("hero.rimeforge", { q: "skill.frost_dome" }, ["star.cet_dome_chase"]);
    t.eq(w2.hero.skills.q.params.star, { chaseSpeed: 2.5, chaseRadius: 15 }); // 規格 chasingSpeed 2.5（.cs 預設值 5 是陷阱）
  },

  "追霜：霜穹的中心追著敵人移動（沒裝星時不動）"(t) {
    const centers = (stars) => {
      const w = arena("hero.rimeforge", { q: "skill.frost_dome" }, stars, 6);
      const h = w.hero;
      run(w, 150, { 0: { q: true } }, { ax: h.x + 4, ay: h.y }); // 往旁邊放，敵人在上方 6 格
      const zones = fxOf(w, "skill.frost_dome", "zone").map((e) => e.shape);
      const near = (z) => Math.min(...w.entities.filter((e) => e.type === "enemy" && e.alive).map((e) => Math.hypot(z.x - e.x, z.y - e.y)));
      return { first: zones[0], last: zones.at(-1), d0: near({ x: h.x + 4, y: h.y }), d1: near(zones.at(-1)) };
    };
    const base = centers([]);
    t.ok(Math.abs(base.first.x - base.last.x) < 1e-6 && Math.abs(base.first.y - base.last.y) < 1e-6, "沒裝星：中心固定");
    const c = centers(["star.cet_dome_chase"]);
    t.ok(c.d0 > 3 && c.d1 < 0.5, `中心應追上敵人：${c.d0.toFixed(2)} → ${c.d1.toFixed(2)}`);
  },

  "宿印：墨釘每次命中只 +4%、記在 starAmp 並設 persistKeys；落空就歸零"(t) {
    const w = arena("hero.rivetshade", { q: "skill.ink_nail" }, ["star.husk_mark_persist"]);
    const sk = w.hero.skills.q;
    t.eq(sk.params.ampPerHit, 0.04);
    t.eq(sk.params.persistKeys, ["starAmp"]);
    run(w, 40, { 0: { q: true } });
    t.ok(Math.abs((sk.state.starAmp ?? 0) - 0.04) < 1e-9, `命中後 starAmp=${sk.state.starAmp}`);
    t.eq(sk.state.amp, undefined, "原本的 amp 不再使用");
    sk.cooldownUntil = 0;
    sk.state.recastUntil = 0; // 不要觸發「瞬移到標記」
    const h = w.hero;
    run(w, 40, { 0: { q: true } }, { ax: h.x, ay: h.y + 8 }); // 往背後射：落空
    t.eq(sk.state.starAmp, 0, "落空後歸零");
  },

  "宿印：增幅經 session 寫回 run.itemState、下一個房間帶回；沒裝星時不寫 itemState"(t) {
    const playRoom = (stars) => {
      const s = createSession({ content, storage: createMemoryStorage() });
      s.newRun({ seed: 16, heroId: "hero.rivetshade", picks: { q: "skill.ink_nail" }, stars: full(stars) });
      s.chooseNode(s.run.map.nodes[s.run.currentNode].edges.find((e) => s.run.map.nodes[e].type === "combat"));
      const ready = () => s.world.entities.find((e) => e.type === "enemy" && e.alive && !e.spawning);
      for (let i = 0; i < 900 && !ready(); i++) s.step(autopilot(s.world, { passive: true })); // 走進戰鬥區段觸發封門與刷怪（原版房間不再是「往北走 40 tick」）
      const e = ready(), h = s.world.hero;
      h.x = e.x; h.y = e.y + 4;
      s.step(idle({ q: true, ax: e.x, ay: e.y }));
      for (let i = 0; i < 30; i++) s.step(idle({ ax: e.x, ay: e.y }));
      const node = s.run.currentNode;
      for (let i = 0; i < 60 * 120 && !s.run.cleared.includes(node); i++) { if (s.world.hero.skills.q) s.world.hero.skills.q.cooldownUntil = 1e9; s.step(autopilot(s.world)); }
      t.ok(s.run.cleared.includes(node), "清完房間");
      return s;
    };
    const s = playRoom(["star.husk_mark_persist"]);
    const uid = s.run.equipment.slots.q.uid;
    t.ok(Math.abs((s.run.itemState?.[uid]?.starAmp ?? 0) - 0.04) < 1e-9, `寫回 itemState：${JSON.stringify(s.run.itemState)}`);
    const n = playRoom([]);
    t.eq(n.run.itemState?.[n.run.equipment.slots.q.uid], undefined, "沒裝星：墨釘不寫 itemState");

    // 下一個房間：createWorld 用 itemState 帶回增幅，第一發就有 +12% 再 +4%
    const eq = newRun(content, { seed: 1, heroId: "hero.rivetshade" }).equipment;
    eq.slots.q = { uid: 91, id: "skill.ink_nail", level: 1 };
    const w = createWorld({
      content, roomId: "room.grove_crossing", roomSeed: 5, nodeType: "combat", depth: 1,
      encounter: { kind: "waves", scale: { hp: 1, damage: 0 }, initialDelay: 0.1, waves: [] },
      heroSetup: { heroId: "hero.rivetshade", equipment: eq, hp: null, stars: full(["star.husk_mark_persist"]), itemState: { 91: { starAmp: 0.12 } } },
    });
    t.ok(Math.abs(w.hero.skills.q.state.starAmp - 0.12) < 1e-9, "帶回 starAmp");
  },

  "藍之型：交鋒只剩旋轉型、改為蓄力，蓄越久範圍越大"(t) {
    const radiusAfter = (hold) => {
      const w = arena("hero.rivetshade", { q: "skill.cross_edge" }, ["star.husk_cross_blue"], 4.6);
      run(w, 2, { 0: { attack: false, q: true } });
      t.ok(w.hero.action?.crossBlue, "按下後進入蓄力");
      t.ok(w.hero.invulnUntil > w.tick, "蓄力時無敵");
      run(w, hold, { [hold - 1]: { q: true } });
      const s = fxOf(w, "skill.cross_edge", "strike").at(-1)?.shape;
      t.ok(s?.kind === "circle", "放開後旋斬（不是衝刺）");
      return s.r;
    };
    const quick = radiusAfter(5), long = radiusAfter(55);
    t.ok(long > quick + 0.5, `蓄力久範圍大：${quick.toFixed(2)} → ${long.toFixed(2)}`);
    t.ok(long <= content.get("skill.cross_edge").params.spinRadius * 1.2 + 1e-9, "最多 +20%");
  },

  "蓄印：迴響圈改為蓄力、在自己腳下展開，範圍隨蓄力變大；遍照：圈外也有 70% 治療"(t) {
    const w = arena("hero.iren", { r: "skill.echo_ring" }, ["star.aur_chain_charged"]);
    run(w, 2, { 0: { r: true } });
    t.ok(w.hero.action?.echoCharge, "按下後蓄力");
    run(w, 260); // 3 秒蓄滿、4 秒自動施放
    const z = fxOf(w, "skill.echo_ring", "zone")[0]?.shape;
    t.ok(z && Math.abs(z.r - 5.5 * 1.25) < 1e-6, `蓄滿範圍 ×1.25：${z?.r}`);

    const g = arena("hero.iren", { r: "skill.echo_ring" }, ["star.aur_chain_global"], 9);
    g.hero.hp = g.hero.maxHp * 0.3;
    const h = g.hero, e = foe(g);
    run(g, 120, { 0: { r: true } }, { ax: e.x, ay: e.y }); // 圈放在 9 格外的敵人身上，自己不在圈內
    t.ok(g.eventLog.some((x) => x.kind === "heal" && x.targetId === h.id && x.reason === "echoRing"), "圈外的自己也被治療");
    const n = arena("hero.iren", { r: "skill.echo_ring" }, [], 9);
    n.hero.hp = n.hero.maxHp * 0.3;
    run(n, 120, { 0: { r: true } }, { ax: foe(n).x, ay: foe(n).y });
    t.ok(!n.eventLog.some((x) => x.kind === "heal" && x.reason === "echoRing"), "沒裝星：圈外不治療");
  },

  "雙重理論：迫脈只能在低血時施放，強化 2 次普攻"(t) {
    const w = arena("hero.iren", { r: "skill.pressing_pulse" }, ["star.aur_theory_twice"]);
    run(w, 30, { 0: { r: true } });
    t.ok(w.hero.skills.r.cooldownUntil <= w.tick, "滿血時不能施放");
    w.hero.hp = w.hero.maxHp * 0.4;
    run(w, 30, { 0: { r: true } });
    t.ok(w.hero.skills.r.cooldownUntil > w.tick, "低血時可以施放");
    t.eq(w.hero.skills.r.state.empowered, true);
    t.eq(w.hero.skills.r.params.empowerCount, 2);
  },

  "閃金／淨金：條件成立時暖裂不付生命"(t) {
    const paid = (stars, dodge) => {
      const w = arena("hero.iren", { q: "skill.warm_rift" }, stars);
      if (dodge) run(w, 30, { 0: { dodge: true } });
      const before = w.hero.hp;
      run(w, 10, { 0: { q: true } });
      return before - w.hero.hp;
    };
    t.ok(paid([], false) > 0, "沒裝星要付生命");
    t.eq(paid(["star.aur_burst_clean"], false), 0, "淨金：沒有枯竭層數時免付");
    t.ok(paid(["star.aur_burst_dodge"], false) > 0, "閃金：沒迴避仍要付");
    t.eq(paid(["star.aur_burst_dodge"], true), 0, "閃金：迴避後 3 秒內免付");
  },

  "芬里爾之誓：不能施放月契躍，但月獸護甲 +60、普攻係數 ×1.3"(t) {
    const base = arena("hero.mosswhisper", { q: "skill.moon_pact_leap" });
    const w = arena("hero.mosswhisper", { q: "skill.moon_pact_leap" }, ["star.nac_pact_strong"]);
    const f0 = summonsOf(base, "fenrir")[0], f1 = summonsOf(w, "fenrir")[0];
    t.ok(f0 && f1, "兩邊都有月獸");
    t.eq(f1.baseArmor - f0.baseArmor, 60);
    t.ok(Math.abs(f1.attack.dmg.ap / f0.attack.dmg.ap - 1.3) < 1e-9, "普攻 +30%");
    run(w, 20, { 0: { q: true } });
    t.ok(w.hero.skills.q.cooldownUntil <= w.tick, "按 Q 沒有反應");
  },

  "召返：林息令把召喚物瞬移到施放點；葉犬咒牙：葉犬普攻帶 0.3 攻擊效果"(t) {
    const w = arena("hero.mosswhisper", { q: "skill.leaf_hound_call", r: "skill.grove_command" }, ["star.nac_whisper_tp", "star.nac_call_effect"]);
    const h = w.hero;
    run(w, 30, { 0: { q: true } }, { ax: h.x + 3, ay: h.y });
    const hound = summonsOf(w, "leafHound")[0];
    t.ok(hound, "召喚了葉犬");
    t.eq(hound.attack.dmg.attackEffect, 0.3);
    const to = { ax: h.x - 6, ay: h.y + 4 };
    run(w, 2, { 0: { r: true } }, to);
    t.ok(Math.hypot(hound.x - to.ax, hound.y - to.ay) < 1.5, `葉犬在施放點附近（距離 ${Math.hypot(hound.x - to.ax, hound.y - to.ay).toFixed(2)}）`);
  },

  "獨舞／鐵步舞／長舞：葉旋步給自己護盾與攻速、目標護甲 +50、充能 −1 但持續 ×1.5"(t) {
    const w = arena("hero.mosswhisper", { q: "skill.leaf_hound_call" }, ["star.nac_self_waltz", "star.nac_waltz_armor", "star.nac_waltz_long"]);
    const mv = w.hero.skills.movement, base = content.get("skill.leaf_waltz").params;
    t.eq(mv.maxCharges, base.charges - 1, "充能 −1");
    t.ok(Math.abs(mv.params.buffTime - base.buffTime * 2) < 1e-9, "最高等級持續 ×2");
    t.ok(Math.abs(mv.params.buffRadius - base.buffRadius * 1.25) < 1e-9, "範圍 +25%");
    t.ok(Math.abs(mv.params.rechargeTime - (base.rechargeTime + 1)) < 1e-9, "冷卻 +1 秒（最高等級）");
    run(w, 30, { 0: { q: true } });
    const hound = summonsOf(w, "leafHound")[0];
    hound.x = w.hero.x + 1; hound.y = w.hero.y;
    const armor0 = w.hero.armor;
    run(w, 30, { 0: { dodge: true } }, { ax: w.hero.x + 1, ay: w.hero.y });
    t.ok(w.hero.shields.some((s) => s.amount > 0), "自己得到護盾");
    t.ok(w.hero.armor >= armor0 + 50 - 1e-9, "自己也得到護甲（×1）");
    t.ok(buffSum(w, hound, "armor") === 50 && hound.armor >= hound.baseArmor + 50, "葉犬護甲 +50");
  },

  "鐵步舞＋獨舞＋群護：條件護甲切換時，自己的舞步護甲到期後回到原值"(t) {
    const w = arena("hero.mosswhisper", { q: "skill.leaf_hound_call" }, ["star.nac_self_waltz", "star.nac_waltz_armor", "star.nac_summon_armor"]);
    run(w, 30, { 0: { q: true } });
    const hound = summonsOf(w, "leafHound")[0];
    hound.x = w.hero.x + 1; hound.y = w.hero.y;
    run(w, 30);
    const before = w.hero.armor;
    t.ok(before >= 15, `群護生效（召喚物用 ownerId）：護甲 ${before}`);
    run(w, 20, { 0: { dodge: true } }, { ax: w.hero.x + 1, ay: w.hero.y });
    hound.x = w.hero.x + 30; hound.stationary = true; // 移出群護範圍（條件護甲關掉）
    run(w, 30);
    hound.x = w.hero.x + 1; hound.y = w.hero.y;
    run(w, 400);
    t.ok(Math.abs(w.hero.armor - before) < 1e-6, `護甲回到原值：${before} → ${w.hero.armor}`);
  },

  "星墜之力：墜星劫改加攻擊力（法力不變）並加攻速"(t) {
    const w = arena("hero.cinderloom", { r: "skill.star_cataclysm" }, ["star.yub_meteor_ad"]);
    const ad = w.hero.stats.attackDamage, ap = w.hero.stats.abilityPower;
    run(w, 10, { 0: { r: true } });
    t.ok(w.hero.stats.attackDamage > ad * 1.2, `攻擊力上升 ${ad} → ${w.hero.stats.attackDamage}`);
    t.ok(Math.abs(w.hero.stats.abilityPower - ap) < 1e-9, "法力不變");
    t.ok(w.hero.buffs.some((b) => b.key === "cataclysmHaste"), "攻速加成");
  },

  "以太突進：迴乙光改為衝刺 9 格、打到路上的敵人，再按在終點爆炸"(t) {
    const w = arena("hero.cinderloom", { q: "skill.ether_loop" }, ["star.yub_ether_dash"], 4);
    const h = w.hero, x0 = h.x, y0 = h.y;
    run(w, 30, { 0: { q: true } }, { ax: h.x, ay: h.y - 10 }, false);
    t.ok(Math.hypot(h.x - x0, h.y - y0) > 6, `衝刺了 ${Math.hypot(h.x - x0, h.y - y0).toFixed(2)} 格`);
    t.ok(!w.entities.some((e) => e.type === "projectile" && e.skillId === "skill.ether_loop" && e.alive), "沒有乙太投射物");
    t.ok(w.eventLog.some((e) => e.kind === "hit" && e.targetTeam === "enemy" && e.slot === "q"), "路上的敵人受傷");
    t.ok(w.hero.skills.q.state.orb, "等待引爆");
    run(w, 5, { 0: { q: true } }, null, false);
    t.eq(w.hero.skills.q.state.orb, null, "再按引爆");
  },

  "自爆星：新星爆沒有吟唱、蓄滿自動爆炸"(t) {
    const w = arena("hero.cinderloom", { q: "skill.nova_burst" }, ["star.yub_nova_auto"]);
    run(w, 2, { 0: { q: true } });
    t.ok(w.hero.skills.q.state.star, "星體出現");
    t.ok(!w.hero.action, "沒有吟唱動作（可以普攻）");
    run(w, 90);
    t.eq(w.hero.skills.q.state.star, null, "蓄滿（1.25 秒）自動爆炸");
    t.ok(fxOf(w, "skill.nova_burst", "strike").length > 0, "有爆炸");
  },

  "奔火：燼環存在時可再按 2 次衝刺 4 格；沒裝星時再按沒有作用"(t) {
    const dashOnRecast = (stars) => {
      const w = arena("hero.leafstitch", { q: "skill.ember_ring" }, stars, 8);
      const h = w.hero;
      run(w, 10, { 0: { q: true } }, { ax: h.x + 10, ay: h.y }, false);
      const x0 = h.x;
      run(w, 30, { 0: { q: true } }, { ax: h.x + 10, ay: h.y }, false);
      const x1 = h.x;
      run(w, 30, { 0: { q: true } }, { ax: h.x + 10, ay: h.y }, false);
      const x2 = h.x;
      run(w, 30, { 0: { q: true } }, { ax: h.x + 10, ay: h.y }, false);
      return [x1 - x0, x2 - x1, h.x - x2];
    };
    const d = dashOnRecast(["star.bis_tale_dash"]);
    t.ok(Math.abs(d[0] - 4) < 0.3 && Math.abs(d[1] - 4) < 0.3, `兩次衝刺：${d.map((x) => x.toFixed(2))}`);
    t.ok(Math.abs(d[2]) < 0.1, "第三次沒有衝刺");
    { const n = dashOnRecast([]); t.ok(n.every((x) => Math.abs(x) < 1), `沒裝星：不衝刺 ${n.map((x) => x.toFixed(2))}`); }
  },

  "叼金：召喚物普攻打死敵人時有機率得金幣；不是召喚物打的不算"(t) {
    const w = arena("hero.mosswhisper", { q: "skill.leaf_hound_call" }, ["star.nac_summon_gold"]);
    const kill = (summon) => {
      const e = foe(w); if (!e) return;
      e.hp = 1;
      dealDamage(w, { source: w.hero, target: e, base: 50, type: "true", tags: summon ? { summon: true } : {} });
    };
    let gold = 0;
    for (let i = 0; i < 30; i++) { kill(true); w.entities.filter((e) => e.type === "enemy").forEach((e) => { e.alive = true; e.hp = e.maxHp; e.starSummonGoldPaid = false; }); }
    gold = w.eventLog.filter((e) => e.kind === "gold.gain" && e.star).length;
    t.ok(gold > 0 && gold < 30, `30 次召喚物擊殺得到 ${gold} 次金幣（25%）`);
    const before = w.eventLog.length;
    for (let i = 0; i < 30; i++) { kill(false); w.entities.filter((e) => e.type === "enemy").forEach((e) => { e.alive = true; e.hp = e.maxHp; e.starSummonGoldPaid = false; }); }
    t.ok(!w.eventLog.slice(before).some((e) => e.kind === "gold.gain" && e.star), "英雄自己打死的不算");
  },

  "護群：給召喚物有益效果時牠不可阻擋（召喚物 ×1.7），每個目標 5 秒一次；分光：自己被治療時分給召喚物"(t) {
    const w = arena("hero.mosswhisper", { q: "skill.leaf_hound_call" }, ["star.nac_ally_unstoppable"]);
    run(w, 30, { 0: { q: true } });
    const hound = summonsOf(w, "leafHound")[0];
    t.ok(!hound.unstoppable, "原本不是不可阻擋");
    notifyBenefit(w, w.hero, hound);
    t.ok(hound.unstoppable, "得到增益後不可阻擋");
    run(w, Math.round(2.5 * 1.7 * 60) + 5);
    t.ok(!hound.unstoppable, "時間到恢復");

    const a = arena("hero.iren", {}, ["star.aur_share_heal"]);
    const pet = { type: "summon", team: a.hero.team, alive: true, x: a.hero.x + 1, y: a.hero.y, r: 0.5, hp: 10, maxHp: 100, statuses: {}, shields: [] };
    a.entities.push(pet);
    a.hero.hp = a.hero.maxHp - 100;
    heal(a, a.hero, 50, "test");
    t.ok(Math.abs(pet.hp - (10 + 50 * 0.4)) < 1e-6, `召喚物回復 40%（最高等級）：${pet.hp}`);
  },

  "地圖迷霧：只看得到走過的與相鄰的節點、首領；預見／晶視進區域時多揭露幾個"(t) {
    const r0 = newRun(content, { seed: 7, heroId: "hero.iren" });
    for (const n of r0.map.nodes) {
      const adj = n.index === 0 || r0.map.nodes[0].edges.includes(n.index) || n.edges.includes(0);
      t.eq(nodeRevealed(r0, n.index), adj || n.type === "boss", `節點 ${n.index}（${n.type}）`);
    }
    t.eq(r0.revealed, undefined, "沒帶星：沒有額外揭露");
    const hidden = hiddenNodes(r0).length;
    const r1 = newRun(content, { seed: 7, heroId: "hero.iren", stars: full(["star.aur_reveal"]) });
    t.eq(r1.revealed.nodes.length, Math.min(5, hidden), "預見最高等級揭露 5 個");
    t.eq(hiddenNodes(r1).length, hidden - r1.revealed.nodes.length);
    t.ok(r1.revealed.nodes.every((i) => r1.map.nodes[i].type !== "boss"), "不含首領");
    const r2 = newRun(content, { seed: 7, heroId: "hero.leafstitch", stars: full(["star.bis_reveal"]) });
    t.eq(r2.revealed.nodes.length, Math.min(4, hidden), "晶視最高等級揭露 4 個");
  },

  "白金幣：開局得幣、在商人刷新貨架；白金戰利擊敗首領有機率得幣"(t) {
    const r0 = newRun(content, { seed: 7, heroId: "hero.verdedge" });
    t.eq(r0.platinum, undefined, "沒帶星沒有白金幣");
    const run1 = newRun(content, { seed: 7, heroId: "hero.verdedge", stars: full(["star.refresh_token"]) });
    t.eq(run1.platinum, 3, "最高等級開局 3 枚（上限 3）");
    const shopNode = run1.map.nodes.find((n) => n.type === "merchant");
    t.ok(shopNode, "地圖上有商人");
    run1.currentNode = shopNode.index;
    run1.shops[shopNode.index] = [{ uid: 900, kind: "skill", id: content.all("skill").find((d) => d.slot === "any").id, level: 1, price: 100, sold: false }, { uid: 901, kind: "essence", id: content.all("essence")[0].id, quality: 30, price: 80, sold: true }];
    const r = refreshShop(content, run1);
    t.ok(r.ok, "刷新成功");
    t.eq(run1.platinum, 2);
    t.ok(run1.shops[shopNode.index][0].uid !== 900, "沒賣出的換新貨");
    t.eq(run1.shops[shopNode.index][1].uid, 901, "賣掉的不動");
    run1.platinum = 0;
    t.eq(refreshShop(content, run1).ok, false, "沒有白金幣不能刷新");

    // session：商店選單的「刷新貨架」（edit op refreshShop；2026-12-05 起商人旁按 F 改成打開選單）用 1 枚刷新，房裡的貨架跟著換
    const ss = createSession({ content, storage: createMemoryStorage() });
    ss.newRun({ seed: 16, heroId: "hero.verdedge", stars: full(["star.refresh_token"]) });
    const e = ss.run.map.nodes[0].edges[0];
    Object.assign(ss.run.map.nodes[e], { type: "merchant", roomId: null, mods: [] }); // 測試用：把相鄰節點改成商人
    ss.chooseNode(e);
    const old = ss.world.loot.shop.map((g) => g.uid), m = ss.world.loot.merchant;
    ss.world.hero.x = m.x; ss.world.hero.y = m.y + 1;
    ss.step(idle({ interact: true }));
    t.ok(ss.requestEdit && ss.run.platinum === 3, "按 F＝打開商店選單，不直接花白金幣");
    t.ok(ss.edit({ type: "refreshShop" }).ok, "選單的刷新");
    for (let i = 0; i < 5; i++) ss.step(idle());
    t.eq(ss.run.platinum, 2, "用掉 1 枚");
    t.ok(ss.world.loot.shop.every((g) => !old.includes(g.uid)), "房裡的貨架換新");

    let got = 0;
    for (let k = 0; k < 40; k++) {
      const h = newRun(content, { seed: 11, heroId: "hero.rivetshade", stars: full(["star.husk_platinum"]) });
      starsOnBossKill(content, h, k);
      got += h.platinum ?? 0;
    }
    t.ok(got > 10 && got < 40, `40 次首領擊殺得到 ${got} 枚（60%）`);
    void enterNode;
  },
};
