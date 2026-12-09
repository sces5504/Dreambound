// HD-2D 新畫面演得出三誓斷界者的流程畫面（issue #45）：舊畫面靠區域包的 draws（zone_special_primus.js 的 update 生成 pixelfx、overlay 畫白幕與光柱提示），
// 新畫面原本沒接。這裡用真的模擬跑首領房（原版 room.spec_0054，含平移過來的終局區），每一刻交給新畫面（view.js）畫，看場景描述：
//   1. 轉階：過場（運鏡導演）開著、適應球的特效（從首領身上升起，在地面之上）出現；
//   2. 拋離的巨刃：刃的特效跟著投射物飛、有高度（高弧），不再畫暫代的光球；
//   3. 結局：白幕（覆蓋層固定在畫面上的一筆，4.5 秒起變白、傳送後淡掉）、門檻與光柱的特效、光柱可用時英雄在旁邊有提示、用了光柱光變大、演出結束整個白。
// 紅燈時：訊息寫哪一段、少了什麼。

import { DT, drainEvents, stepWorld } from "../src/sim/world.js";
import { dealDamage } from "../src/sim/combat.js";
import { usePillar } from "../src/sim/batches/zone_special_primus_ending.js";
import { ASSETS_DEFAULT } from "../src/content/assets.js";
import { createHd2dView } from "../src/render/hd2d/view.js";
import { loadFxModule } from "../src/render/pixelfx_cores.js";
import { loadFxModules } from "../tools/fx_compare/recorder.mjs";
import { sharedContent, bossArena, bossReady, idle } from "./arena.mjs";
import { FakeCanvas, fakeBackend, installFakeWindow } from "./hd2d_rig.mjs";

const content = sharedContent();
const modules = await loadFxModules(content);
for (const n of ["projectiles/energy-disc", "impacts/hit-spark", "pickups/crystal-shard", "pickups/gem-spin", "pickups/xp-orb", "arcane/portal", "arcane/rune-circle", "holy/sunburst"]) if (!modules.has(n)) modules.set(n, await loadFxModule(n));

const ROOM = "room.spec_0054";
const shield = (b) => b.shields.reduce((s, x) => s + x.amount, 0);
const fatal = (w, b) => { b.invulnUntil = 0; dealDamage(w, { source: w.hero, target: b, base: b.hp + shield(b) + 99999, type: "true" }); };

/** 首領房＋新畫面；step(n) 走 n 個 tick，每一刻把事件交給新畫面、畫一幀，回傳最後一幀的場景描述。 */
function setup() {
  const w = bossArena("enemy.trioath", { room: ROOM, seed: 11, scale: { hp: 1, damage: 0.3, specialSkill: 0.25 }, encounterExtra: { difficulty: "normal" } });
  const fake = installFakeWindow();
  const backend = fakeBackend();
  const view = createHd2dView(new FakeCanvas(), { assets: ASSETS_DEFAULT, content, backend, fxModules: modules, fxHold: false });
  view.setWorld(w);
  const frame = () => { view.tickCamera(w); view.handleEvents(drainEvents(w), w); view.render(w, DT, "game"); return backend.last; };
  const step = (n, cmd = idle()) => { let d = null; for (let i = 0; i < n; i++) { stepWorld(w, cmd); if (w.hero.alive) w.hero.hp = w.hero.maxHp; d = frame(); } return d ?? frame(); };
  const b = bossReady(w, "enemy.trioath", { keepAlive: true, each: () => frame() });
  return { w, b, view, step, frame, done: () => fake.restore() };
}
const fxOf = (d, name) => d.effects.filter((e) => e.fx === name);
const fadeOf = (d) => d.overlay.items.find((i) => i.mark === "primusFade")?.alpha ?? 0;

export default {
  "轉階：過場開著（運鏡導演）、適應球從首領身上升起（特效在地面之上）"(t) {
    const s = setup();
    try {
      fatal(s.w, s.b);
      let d = null, cut = false, orbs = 0;
      for (let i = 0; i < 60 * 16; i++) {
        d = s.step(1);
        cut ||= s.view.director.active;
        const o = ["pickups/crystal-shard", "pickups/gem-spin", "pickups/xp-orb"].flatMap((n) => fxOf(d, n));
        if (o.length) { orbs = Math.max(orbs, o.length); t.ok(o.every((e) => (e.offset?.y ?? 0) > 0.5), `適應球在地面之上（${o.map((e) => e.offset?.y).join(", ")}）`); break; }
      }
      t.ok(cut, "轉階的過場有開（黑邊、推鏡）");
      t.ok(orbs > 0, `適應球的特效（${orbs} 個）`);
    } finally { s.done(); }
  },

  "拋離的巨刃：刃的特效跟著投射物飛、有高度（高弧），不畫暫代的光球"(t) {
    const s = setup();
    try {
      fatal(s.w, s.b);
      let seen = null;
      for (let i = 0; i < 60 * 16 && !seen; i++) {
        const d = s.step(1);
        const p = s.w.entities.find((e) => e.type === "projectile" && e.alive && e.style === "trioathGreatBlade");
        if (!p || p.traveled < p.maxDist * 0.4) continue;
        const blade = fxOf(d, "projectiles/energy-disc");
        seen = { blade, p, card: d.billboards.find((c) => c.id === p.id) };
      }
      t.ok(seen, "巨刃有拋出來");
      t.ok(seen.blade.length === 1, `刃的特效 ${seen.blade.length} 個`);
      const e = seen.blade[0];
      t.ok(Math.hypot(e.foot.x - seen.p.x, e.foot.y - seen.p.y) < 0.3, `刃的腳底在投射物那一點（${e.foot.x}, ${e.foot.y}）↔（${seen.p.x.toFixed(2)}, ${seen.p.y.toFixed(2)}）`);
      t.ok((e.height ?? 0) > 1.5, `刃飛在空中（高 ${e.height}）`);
      t.ok(!seen.card, "沒有暫代的光球");
    } finally { s.done(); }
  },

  "結局：白幕、門檻與光柱、光柱提示、用了光柱光變大、演出結束整個白"(t) {
    const s = setup();
    try {
      fatal(s.w, s.b); s.step(60 * 16);
      fatal(s.w, s.b); s.step(60 * 12);
      s.b.shields = []; fatal(s.w, s.b);
      const st = s.w.primusEnding;
      t.ok(st?.stage === "death", "終局開始");
      let d = s.step(60 * 4.4);
      t.ok(fadeOf(d) === 0, `死亡演出時還沒白（${fadeOf(d)}）`);
      d = s.step(60 * 2);
      t.ok(fadeOf(d) > 0.9, `4.5 秒後白幕（${fadeOf(d)}）`);
      while (st.stage !== "walk") d = s.step(1);
      d = s.step(60 * 1.5);
      t.ok(fadeOf(d) < 0.05, `傳送到門檻後白幕淡掉（${fadeOf(d)}）`);
      const near = (list, p, r) => list.some((e) => Math.hypot(e.foot.x - p.x, e.foot.y - p.y) < r);
      t.ok(near(fxOf(d, "arcane/portal"), st.threshold, 1), "門檻（傳送門）在終局區的門檻");
      const portal = fxOf(d, "arcane/portal")[0];
      t.ok(portal.sortY < s.w.hero.y - 0.5 && portal.shift >= 1.5, `剛傳送到門檻的英雄排在傳送門前面（門 sortY ${portal.sortY}、英雄 y ${s.w.hero.y.toFixed(2)}；舊畫面門在角色後面）`);
      s.w.hero.x = st.pillar.x; s.w.hero.y = st.pillar.y + 2; // 光柱在終局區的另一頭（離門檻 50 單位）：走過去才看得到（鏡頭跟過去要一點時間）
      d = s.step(120);
      t.ok(near(fxOf(d, "arcane/rune-circle"), st.pillar, 1), "光柱底座的符文圈");
      const glow = fxOf(d, "holy/sunburst");
      t.ok(near(glow, st.pillar, 1) && glow.every((e) => (e.offset?.y ?? 0) > 1.5), `光柱的光芒在底座上方（${glow.map((e) => e.offset?.y)}）`);
      const lightOf = (dd) => dd.lights.filter((l) => Math.hypot(l.x - st.pillar.x, l.y - (st.pillar.y - 1)) < 0.2).reduce((m, l) => Math.max(m, l.r), 0);
      const r0 = lightOf(d);
      t.ok(r0 > 3, `光柱的光（半徑 ${r0}）`);
      const prompt = d.overlay.items.find((i) => i.mark === "primusPillar");
      t.ok(prompt && typeof prompt.text === "string" && prompt.text.length > 0 && Math.abs(prompt.at.x - st.pillar.x) < 0.01, "站在光柱旁有提示");
      t.ok(usePillar(s.w, s.b), "用光柱");
      d = s.step(3);
      t.ok(!d.overlay.items.some((i) => i.mark === "primusPillar"), "用過之後沒有提示");
      t.ok(lightOf(d) > r0, `用了光柱光變大（${r0} → ${lightOf(d)}）`);
      while (!st.done && s.w.tick < st.start + 60 * 40) d = s.step(1);
      d = s.step(2);
      t.ok(fadeOf(d) === 1, `演出結束整個白（${fadeOf(d)}）`);
    } finally { s.done(); }
  },
};
