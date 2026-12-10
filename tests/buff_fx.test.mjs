// 持續型增益的身上特效（使用者指示 2026-12-03：持續型增益期間身上要有特效；docs/CONTENT_RULES.md）：
// 配方「看的模擬狀態」真的存在（技能施放後條件會成立、之後會結束），播放器的保證成立（不疊兩份、增益沒了就收、英雄倒下就收、等不到就收）。
// 模擬照常跑，畫面只用播放器 src/render/fx_player.js＋假的 pixelfx（只記實例的生死，流程同特效橋接的 update，hd2d/fx_store.js）。
import { stepWorld } from "../src/sim/world.js";
import { createFxPlayer, heroBuffActive } from "../src/render/fx_player.js";
import { orbitAura, onState, onBuff, ON_SECONDS } from "../src/content/buff_fx.js";
import { withHero } from "../src/sim/heroes.js";
import { drawsDummy } from "../src/content/fx_facts.js";
import * as RECIPES from "../src/content/fx_recipes.js";
import { multiWorld } from "./multi_harness.mjs";
import { sharedContent, idle, startingGear, skillArena } from "./arena.mjs";

const content = sharedContent();
const WATCHED = ["state", "buff", "override"];
const ownerOf = (skillId) => content.all("hero").find((h) => Object.values(h.slots).some((list) => list.includes(skillId))) ?? content.get("hero.verdedge");

/** 測試房：技能裝在它的槽（可替換的裝 Q），Q 槽可帶精華；三隻敵人排在英雄前面。 */
function arena(skillId, gems = []) {
  const def = content.get(skillId), hero = ownerOf(skillId);
  const eq = startingGear(hero.id);
  if (def.slot === "identity") eq.identity = skillId; else if (def.slot === "movement") eq.movement = skillId; else if (def.slot === "basic") eq.basic = skillId; else eq.slots.q = { uid: 99, id: skillId, level: 1 };
  if (def.behavior === "epRewind" || def.slot === "identity") eq.slots.w = { uid: 98, id: "skill.mystic_dagger", level: 1 }; // 回溯刻度、「施放記憶後」的被動要先放別的記憶
  eq.gems.q = [0, 1, 2].map((i) => (gems[i] ? { uid: 800 + i, id: gems[i], quality: 50 } : null));
  return skillArena({ heroId: hero.id, equipment: eq, scale: { hp: 4, damage: 1 }, line: 2.5, log: true });
}

/** 走一 tick（英雄與敵人都不會死），回傳這一 tick 新發的事件。 */
function tick(w, cmd) {
  const n0 = w.eventLog.length;
  const target = w.entities.find((e) => e.type === "enemy" && e.alive);
  stepWorld(w, idle({ ax: target?.x ?? w.hero.x, ay: target?.y ?? w.hero.y - 3, ...cmd }));
  for (const e of w.entities) if (e.type === "enemy" && e.alive) e.hp = Math.max(e.hp, e.maxHp * 0.5);
  w.hero.hp = Math.max(w.hero.hp, w.hero.maxHp * 0.6);
  return w.eventLog.slice(n0);
}

/** 假的 pixelfx＋真的播放器。step(dt)＝fx_bridge.update 的流程；held()＝還沒被收掉的循環特效。 */
function stage() {
  const live = [], juice = { time: 0 }, looping = new Map();
  const fx = {
    meta: () => ({ loop: true, duration: 2, options: { palette: Array(6).fill("#ffffff") } }), paletteSize: () => 6,
    spawn(name, x, y, opts, extra = {}) {
      let t = 0, stopAt = Infinity;
      const inst = { name, layer: extra.layer, follow: extra.follow, until: extra.until, stopped: false, fx: { options: opts, stop() { if (stopAt === Infinity) { stopAt = t; inst.stopped = true; } }, done: () => t - stopAt >= 0.3, update(dt) { t += dt; } } };
      live.push(inst);
      return inst;
    },
  };
  const fxp = createFxPlayer({ fx, juice, looping });
  const step = (dt = 1 / 60) => {
    juice.time += dt;
    for (let i = live.length - 1; i >= 0; i--) { const inst = live[i]; if (inst.until?.()) inst.fx.stop(); inst.fx.update(dt); if (inst.fx.done()) live.splice(i, 1); }
  };
  return { fxp, step, held: () => live.filter((x) => !x.stopped).length };
}

/** 內容裡所有「看模擬狀態」的持續項目：[{ def, phase, keyBase, list, items }]。 */
function watchedRecipes() {
  const out = [];
  for (const def of content.all("skill")) for (const [phase, list] of Object.entries(def.fx?.pfx ?? {})) { const items = list.filter((it) => WATCHED.includes(it.hold)); if (items.length) out.push({ def, phase, list, items }); }
  for (const def of content.all("essence")) { const list = def.fx?.proc ?? [], items = list.filter((it) => WATCHED.includes(it.hold)); if (items.length) out.push({ def, phase: "proc", list, items }); }
  return out;
}
// 精華要裝在會觸發它的記憶上（連枝扣要有治療或護盾）
const GEM_HOST = { "essence.twinbough_clasp": "skill.mass_protection" };
// 這些記憶的增益靠普攻疊出來，會一直被刷新：不檢查「最後會結束」
const KEEPS_REFRESHING = new Set(["skill.death_quartet", "skill.mercy_hammer"]);

export default {
  "配方寫法：看狀態的持續項目都跟著英雄、有寫要看的欄位"(t) {
    const all = watchedRecipes();
    t.ok(all.length >= 20, `看狀態的配方只有 ${all.length} 份`);
    for (const { def, items } of all) for (const it of items) {
      t.ok(it.at === "hero" && it.follow === true, `${def.id}：${it.fx} 要 at: "hero"、follow: true`);
      t.ok(it.hold !== "state" || typeof it.state === "string", `${def.id}：hold "state" 要寫 state 欄位`);
      t.ok(it.hold !== "buff" || [].concat(it.buff ?? []).length > 0, `${def.id}：hold "buff" 要寫 buff 的 key`);
      t.ok(!it.once && !it.sustain, `${def.id}：持續型增益不能同時寫 once／sustain`);
    }
  },

  "每個看狀態的配方：事件發出後條件真的成立，增益結束後條件消失、特效收掉，全程每個項目最多一份"(t) {
    for (const { def, phase, list, items } of watchedRecipes()) {
      const gem = def.kind === "essence" || def.id.startsWith("essence.");
      const skillId = gem ? GEM_HOST[def.id] ?? "skill.mystic_dagger" : def.id;
      const w = arena(skillId, gem ? [def.id] : []);
      const s = stage();
      const rew = content.get(skillId).behavior === "epRewind", ident = content.get(skillId).slot === "identity";
      let fired = -1, seenAt = -1, maxHeld = 0, lateHeld = 0;
      const N = 60 * 20;
      for (let i = 0; i < N; i++) {
        const attack = KEEPS_REFRESHING.has(def.id) ? i > 5 && i < 60 * 8 : i > 5 && i < 60 * 3;
        const evs = tick(w, { q: i === 0 || (rew && i === 30), w: (rew && i === 0) || (ident && i === 20), attack, dodge: i === 60 });
        for (const ev of evs) {
          const mine = gem ? ev.kind === "essence.proc" && ev.subKind === def.fx.procKind : ev.kind === "skill.fx" && ev.skillId === def.id && ev.phase === phase;
          if (!mine) continue;
          if (fired < 0) fired = i;
          s.fxp.play(items, gem ? { phase: "proc", x: ev.x, y: ev.y } : ev, w, null, `${def.id}:${phase}`);
        }
        s.step();
        const on = items.some((it) => heroBuffActive(w, w.hero, it, gem ? undefined : def.id));
        if (on && seenAt < 0) seenAt = i;
        maxHeld = Math.max(maxHeld, s.held());
        if (i >= N - 5) lateHeld = Math.max(lateHeld, s.held());
      }
      t.ok(fired >= 0, `${def.id}：測試情境沒有發出 ${phase} 事件`);
      t.ok(seenAt >= 0 && seenAt - fired <= 90, `${def.id}：${phase} 事件後 1.5 秒內條件沒有成立（${items.map((it) => it.state ?? it.buff ?? it.hold).join("、")}）——模擬的欄位改名了？`);
      t.ok(maxHeld <= items.length, `${def.id}：同時有 ${maxHeld} 份持續特效（配方只有 ${items.length} 項）`);
      t.ok(!items.some((it) => heroBuffActive(w, w.hero, it, gem ? undefined : def.id)), `${def.id}：20 秒後條件還成立（增益不會結束？）`);
      t.eq(lateHeld, 0, `${def.id}：增益結束後特效沒有收掉`);
      t.ok(list.length > 0);
    }
  },

  "用掉就收：火芯裝填第三發打完、霜噬印記兩次普攻用完，特效馬上收（不等原本的時間）"(t) {
    for (const [id, limit] of [["skill.fire_load", 60 * 3], ["skill.frostbite", 60 * 3]]) {
      const def = content.get(id), items = def.fx.pfx.buff.filter((it) => WATCHED.includes(it.hold));
      const w = arena(id), s = stage();
      let endedAt = -1, started = false;
      for (let i = 0; i < 60 * 6; i++) {
        for (const ev of tick(w, { q: i === 0, attack: i > 5 })) if (ev.kind === "skill.fx" && ev.skillId === id && ev.phase === "buff") s.fxp.play(items, ev, w, null, `${id}:buff`);
        s.step();
        if (s.held()) started = true; else if (started && endedAt < 0) endedAt = i;
      }
      t.ok(started, `${id}：特效沒有出現`);
      t.ok(endedAt > 0 && endedAt < limit, `${id}：強化用完後特效沒有提早收（結束在 tick ${endedAt}）`);
    }
  },

  "播放器：重複施放不疊兩份；英雄倒下就收；增益一直沒出現就在寬限後收掉"(t) {
    const w = arena("skill.multishot"), hero = w.hero;
    const sk = Object.values(hero.skills).find((x) => x?.id === "skill.multishot");
    const ev = { skillId: "skill.multishot", phase: "buff", x: hero.x, y: hero.y, seconds: 6 };
    // 看狀態的：條件成立期間事件再來，沿用原本那一份
    let s = stage();
    const watched = orbitAura(onState("until"));
    sk.state.until = w.tick + 600;
    s.fxp.play(watched, ev, w, null, "k"); s.step(); s.fxp.play(watched, ev, w, null, "k"); s.step();
    t.eq(s.held(), 2, "繞身光點＝身後＋身前兩項，重複施放不會變四份");
    hero.alive = false; s.step();
    t.eq(s.held(), 0, "英雄倒下就收");
    hero.alive = true; sk.state.until = 0;
    // 看秒數的：事件再來 → 舊的收掉換新的
    s = stage();
    const timed = orbitAura(ON_SECONDS);
    s.fxp.play(timed, ev, w, null, "k"); s.step(); s.fxp.play(timed, ev, w, null, "k"); s.step();
    t.eq(s.held(), 2, "看秒數的重複施放：舊的收掉、換新的，不疊加");
    for (let i = 0; i < 60 * 6 + 5; i++) s.step();
    t.eq(s.held(), 0, "事件的秒數到了就收");
    // 條件一直沒成立（多人客端預演的事件、房主沒放成功）
    s = stage();
    s.fxp.play(watched, ev, w, null, "k");
    for (let i = 0; i < 60; i++) s.step();
    t.eq(s.held(), 2, "寬限內先播著等");
    for (let i = 0; i < 40; i++) s.step();
    t.eq(s.held(), 0, "等超過 1.5 秒就收，不會永遠留著");
    // self：事件指明受益者不是這位英雄就不播
    s = stage();
    s.fxp.play(orbitAura({ ...onState("until"), self: true }), { ...ev, targetId: hero.id + 9999 }, w, null, "k");
    t.eq(s.held(), 0, "增益給了別人（召喚物）：英雄身上不播");
  },

  "替身人形：會畫出身體的 pixelfx（status/rage、burning、haste、瞬移的消散…）每一筆配方都指定了用誰的精靈"(t) {
    const bad = [];
    const walk = (node, path) => {
      if (!node || typeof node !== "object") return;
      if (typeof node.fx === "string") { if (drawsDummy(node)) bad.push(`${path} ${node.fx}`); return; }
      for (const [k, v] of Object.entries(node)) walk(v, `${path}.${k}`);
    };
    for (const name of ["HERO_FX", "EVENT_FX", "PROJECTILE_FX", "AREA_FX", "ZONE_FX", "ENEMY_FX", "MIRAGE_FX", "SKILL_FALLBACK_FX"]) walk(RECIPES[name], name);
    for (const kind of ["skill", "essence"]) for (const def of content.all(kind)) walk(def.fx?.pfx, def.id); // 記憶／精華的配方（載入時 content_rules.js 也會檢查）
    t.eq(bad, [], "沒有會畫出替身人形的配方");
  },

  "多人：兩位英雄放同一招各有一份、各看各的狀態；其中一位的增益結束或倒地只收他那一份"(t) {
    const w = multiWorld({ heroIds: ["hero.verdedge", "hero.verdedge"] }); // 嚴格模式：沒指定英雄就讀 world.hero 會丟錯誤（每幀的檢查不能讀它）
    const [a, b] = w.heroes, s = stage();
    const items = orbitAura(onBuff("testAura"));
    const give = (h, ticks) => h.buffs.push({ key: "testAura", stat: "moveSpeed", amount: 0, until: w.tick + ticks });
    const cast = (h) => withHero(w, h, () => s.fxp.play(items, { phase: "buff", x: h.x, y: h.y, heroId: h.id }, w, null, "skill.test:buff")); // 同 mp_session.drawEvents：以那位英雄為焦點
    give(a, 600); give(b, 600);
    cast(a); s.step(); cast(b); s.step();
    t.eq(s.held(), 4, "兩位英雄各一份（身後＋身前），隊友的不會被自己的擋掉");
    cast(a); cast(b); s.step();
    t.eq(s.held(), 4, "再施放不疊加");
    b.buffs.length = 0; s.step();
    t.eq(s.held(), 2, "隊友的增益結束：只收隊友那一份");
    a.knockedOut = true; s.step();
    t.eq(s.held(), 0, "倒地（多人的 knockedOut）就收");
  },

  "格擋的範圍由配方的盾牆畫（票 #15）：格擋中才有、格擋結束就收；兩位英雄各有一份、方向與張角是各自的"(t) {
    for (const id of ["skill.riposte", "skill.repulsive_shield", "skill.parry_guard"]) {
      const walls = Object.values(content.get(id).fx.pfx).flat().filter((it) => it.fx === "custom/guard-wall");
      t.eq(walls.length, 1, `${id} 的格擋範圍＝一道盾牆`);
      t.ok(walls[0].hold === "action" && walls[0].follow && walls[0].fit === true, `${id}：跟著英雄、看格擋的動作結束、大小跟著事件`);
    }
    const w = multiWorld({ heroIds: ["hero.verdedge", "hero.verdedge"] });
    const [a, b] = w.heroes, s = stage();
    const items = content.get("skill.riposte").fx.pfx.cast, made = [];
    // 同模擬的 riposte.js：英雄進入 guard 動作、事件帶方向與真正的格擋角度；同 mp_session.drawEvents：以那位英雄為焦點
    const guard = (h, dir, halfArc) => { h.action = { kind: "guard", t: 0 }; withHero(w, h, () => made.push(...s.fxp.play(items, { phase: "cast", x: h.x, y: h.y, dir, halfArc }, w, null, "skill.riposte:cast"))); };
    guard(a, 0.5, Math.PI / 2); s.step(); guard(b, -2, 1); s.step();
    t.eq(s.held(), 2, "兩位英雄各一份");
    t.eq(made.map((m) => [m.name, m.fx.options.aim, m.fx.options.halfArc, m.fx.options.radius]), [["custom/guard-wall", 0.5, Math.PI / 2, 32], ["custom/guard-wall", -2, 1, 32]], "各自的方向、張角，半徑 2 格");
    // 「格擋中再放一次」在模擬裡不會發生（格擋飛刃在冷卻、震退屏障再按＝收盾、截刃步是位移），所以不測疊加
    b.action = null; s.step();
    t.eq(s.held(), 1, "隊友的格擋結束：只收隊友那一份");
    a.action = { kind: "attack", t: 0 }; s.step();
    t.eq(s.held(), 0, "換成別的動作（格擋成功後反擊、時間到）就收");
  },
};
