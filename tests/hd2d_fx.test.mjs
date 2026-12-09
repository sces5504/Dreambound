// HD-2D 的特效擺法（票 #34）：特效照特效事實的擺法放進場景——貼地的平鋪在地上、大小與方向對上判定、沒有假斜視的壓扁；
// 立起來的腳底在原點；持續型增益跟著英雄；沒在動就不重畫（不上傳）；大特效不會被切掉。
// 看的是對外的接縫：事件（真的模擬或事件目錄裡的事件）→ 真的新畫面（src/render/hd2d/view.js＋假的後端，特效模組先載好）→
// 場景描述的 effects＋特效頁的像素（每個亮著的像素換算回世界座標，跟判定形狀比）。施工筆記：docs/hd2d/S6_FX_PLACEMENT.md。

import { DT, drainEvents } from "../src/sim/world.js";
import { ASSETS_DEFAULT } from "../src/content/assets.js";
import { createHd2dView } from "../src/render/hd2d/view.js";
import { paintScaleOf, groundStretch } from "../src/render/hd2d/fx_paint.js";
import { fxGround } from "../src/content/fx_facts.js";
import { FX_SPLIT } from "../src/content/fx_placement.js";
import { loadFxModules, withFixedRandom } from "../tools/fx_compare/recorder.mjs";
import { castWorld, castTick } from "./fx_snapshot.mjs";
import { sharedContent, skillArena, idle, advance } from "./arena.mjs";
import { FakeCanvas, fakeBackend, installFakeWindow } from "./hd2d_rig.mjs";

const content = sharedContent();
const modules = await loadFxModules(content);

/**
 * 新畫面（特效模組已載好）接上一個世界；frame(events) 把事件交給畫面、更新、畫一幀，回傳場景描述。
 * 一次性特效照 30 fps 畫（hold，票 #53）在這裡關掉：這些測試逐幀比特效頁的像素跟判定，要看「這一幀」畫出來的樣子；hold 自己的測試在 hd2d_fx_hold.test.mjs。
 */
function hd2d(world) {
  const fake = installFakeWindow();
  const backend = fakeBackend();
  const view = createHd2dView(new FakeCanvas(), { assets: ASSETS_DEFAULT, content, backend, fxModules: modules, fxHold: false });
  view.setWorld(world);
  const frame = (events = drainEvents(world), dt = DT) => { view.tickCamera(world); view.handleEvents(events, world); view.render(world, dt, "game"); return backend.last; };
  return { view, backend, frame, done: () => fake.restore() };
}

/**
 * 一個特效在特效頁上亮著的像素 → 世界座標（只看描述的欄位，換算照 three_scene 的做法：貼地＝平鋪，1 格 16 像素）。
 * 回傳 [{ x, y }]（貼地＝地面上的點）或 [{ x, up }]（立起來＝沿立牌的高度）。light: false＝只看顏色層（光層的柔光會往外暈開一兩格）。
 */
function litPoints(view, e, { light = true } = {}) {
  const page = view.effects.page, s = page.slots.get(e.id), px = [];
  for (let j = 0; j < s.h; j++) for (let i = 0; i < s.w; i++) {
    const o = ((s.y + j) * page.width + s.x + i) * 4;
    const lit = page.data[o + 3] > 0 || (light && page.data[o + page.width / 2 * 4 + 3] > 0);
    if (!lit) continue;
    const u = ((i + 0.5) / s.w - e.anchor.x) * e.size.w, v = ((j + 0.5) / s.h - e.anchor.y) * e.size.h;
    px.push(e.place === "ground" ? { x: e.foot.x + u, y: e.foot.y + v } : { x: e.foot.x + u, up: (e.offset?.y ?? 0) - v });
  }
  return px;
}
const ext = (pts, f) => { let lo = Infinity, hi = -Infinity; for (const p of pts) { const v = f(p); if (v < lo) lo = v; if (v > hi) hi = v; } return { lo, hi, span: hi - lo }; };
/** 一份有名字的事件（事件目錄裡的欄位；模擬發的事件都長這樣）。 */
const ev = (kind, fields) => ({ kind, tick: 0, ...fields });

export default {
  "貼地的特效平鋪在地上：持續區域的地面＝判定的圓（左右與前後一樣大，沒有假斜視的壓扁）"(t) {
    const world = skillArena({ heroId: "hero.verdedge" });
    const h = world.hero, r = 3;
    const v = hd2d(world);
    try {
      let desc = null;
      withFixedRandom(() => { desc = v.frame([ev("ink.zone", { x: h.x + 2, y: h.y - 1, r, seconds: 3, style: "ink" })]); for (let i = 0; i < 40; i++) desc = v.frame([]); });
      const e = desc.effects.find((x) => x.fx === "custom/ground-zone");
      t.ok(e, `持續區域的地面要在 effects 裡：${desc.effects.map((x) => x.fx)}`);
      t.eq(e.place, "ground");
      t.eq([e.foot.x, e.foot.y], [Math.round((h.x + 2) * 1000) / 1000, Math.round((h.y - 1) * 1000) / 1000], "腳底＝事件的位置");
      const pts = litPoints(v.view, e), X = ext(pts, (p) => p.x - (h.x + 2)), Y = ext(pts, (p) => p.y - (h.y - 1));
      t.ok(X.hi > r * 0.85 && X.hi < r * 1.25 && -X.lo > r * 0.85 && -X.lo < r * 1.25, `左右的半徑 ${X.lo.toFixed(2)}…${X.hi.toFixed(2)}，判定 ${r}`);
      t.ok(Y.span / X.span > 0.88 && Y.span / X.span < 1.12, `前後 ÷ 左右＝${(Y.span / X.span).toFixed(2)}（舊畫面畫成 0.8 的橢圓；新畫面要拉回真的圓）`);
    } finally { v.done(); }
  },

  "有方向的特效：首領光束的方向與長度對上（四個方向）"(t) {
    for (const dir of [0, Math.PI / 2, Math.PI, -Math.PI / 2 + 0.4]) {
      const world = skillArena({ heroId: "hero.verdedge" });
      const h = world.hero, L = 8, ox = h.x, oy = h.y;
      const v = hd2d(world);
      try {
        let desc = null;
        withFixedRandom(() => { desc = v.frame([ev("boss.beam", { x: ox, y: oy, dir, length: L })]); for (let i = 0; i < 8; i++) desc = v.frame([]); });
        const e = desc.effects.find((x) => x.fx === "custom/energy-beam");
        t.ok(e, `光束要在 effects 裡（dir ${dir.toFixed(2)}）`);
        t.eq(e.place, "ground");
        const pts = litPoints(v.view, e, { light: false }), c = Math.cos(dir), s = Math.sin(dir);
        const along = ext(pts, (p) => (p.x - ox) * c + (p.y - oy) * s), across = ext(pts, (p) => -(p.x - ox) * s + (p.y - oy) * c);
        t.ok(along.lo > -0.8 && along.hi > L * 0.85 && along.hi < L * 1.2, `dir ${dir.toFixed(2)}：沿著方向 ${along.lo.toFixed(2)}…${along.hi.toFixed(2)}，判定 0…${L}`);
        t.ok(across.span < 2, `dir ${dir.toFixed(2)}：橫向寬 ${across.span.toFixed(2)}（光束是細的；方向錯了會很寬）`);
      } finally { v.done(); }
    }
  },

  "投射物：本體是真的特效、貼地、朝飛行的方向，暫代的光球不見了"(t) {
    const world = skillArena({ heroId: "hero.verdedge" });
    const h = world.hero, dir = 2.2;
    const p = { id: 990001, type: "projectile", alive: true, team: "hero", style: "heroDefault", x: h.x + 1, y: h.y - 2, dir, r: 0.3, vx: 0, vy: 0 };
    world.entities.push(p);
    const v = hd2d(world);
    try {
      let desc = null;
      withFixedRandom(() => { for (let i = 0; i < 6; i++) desc = v.frame([], DT); });
      const e = desc.effects.find((x) => x.fx === "projectiles/laser-bolt");
      t.ok(e, `投射物本體：${desc.effects.map((x) => x.fx)}`);
      t.eq(e.place, "ground");
      t.ok(!desc.billboards.some((b) => b.kind === "projectile"), "有特效本體就不畫暫代的光球");
      t.ok(Math.abs(e.foot.x - p.x) < 0.01 && Math.abs(e.foot.y - p.y) < 0.01, `本體的腳底在投射物上：${JSON.stringify(e.foot)} vs ${p.x},${p.y}`);
      t.ok(e.height > 0.2 && e.height < 0.6, `飛在離地一點的高度：${e.height}`);
      const pts = litPoints(v.view, e);
      // 主軸方向：亮著的像素的共變異
      let sxx = 0, syy = 0, sxy = 0, mx = 0, my = 0;
      for (const q of pts) { mx += q.x; my += q.y; } mx /= pts.length; my /= pts.length;
      for (const q of pts) { sxx += (q.x - mx) ** 2; syy += (q.y - my) ** 2; sxy += (q.x - mx) * (q.y - my); }
      const axis = 0.5 * Math.atan2(2 * sxy, sxx - syy), diff = Math.abs(((axis - dir) % Math.PI + Math.PI * 1.5) % Math.PI - Math.PI / 2);
      t.ok(diff < 0.15, `本體的主軸 ${axis.toFixed(2)} 要跟飛行方向 ${dir}（或反方向）一致，差 ${diff.toFixed(2)}`);
    } finally { v.done(); }
  },

  "持續型增益的身上特效跟著英雄（立起來、腳底在英雄腳下）"(t) {
    const world = castWorld("skill.fire_load");
    const v = hd2d(world);
    try {
      let desc = null;
      withFixedRandom(() => { for (let i = 0; i < 30; i++) desc = v.frame(castTick(world, { q: i === 0 })); });
      const auras = () => desc.effects.filter((x) => x.fx === "custom/buff-aura");
      t.ok(auras().length >= 2, `火芯裝填的繞身光點（身後半圈＋身前半圈）：${desc.effects.map((x) => x.fx)}`);
      for (const e of auras()) { t.eq(e.place, "stand"); t.ok(Math.hypot(e.foot.x - world.hero.x, e.foot.y - world.hero.y) < 0.25, `腳底在英雄腳下：${JSON.stringify(e.foot)}`); }
      t.eq(auras().map((e) => e.layer).sort(), [-1, 1], "身後半圈排在英雄後面、身前半圈排在前面");
      world.hero.x += 3; world.hero.y -= 2;
      withFixedRandom(() => { desc = v.frame(castTick(world, {})); desc = v.frame([]); });
      for (const e of auras()) t.ok(Math.hypot(e.foot.x - world.hero.x, e.foot.y - world.hero.y) < 0.25, `英雄移動後還在腳下：${JSON.stringify(e.foot)} vs ${world.hero.x},${world.hero.y}`);
    } finally { v.done(); }
  },

  "立起來的特效：腳底在事件的位置，圖樣在立牌上往上長"(t) {
    const world = skillArena({ heroId: "hero.verdedge" });
    const h = world.hero;
    const v = hd2d(world);
    try {
      let desc = null;
      withFixedRandom(() => { desc = v.frame([ev("boss.roar", { x: h.x + 1, y: h.y - 1, entityId: h.id })]); for (let i = 0; i < 6; i++) desc = v.frame([]); });
      const e = desc.effects.find((x) => x.place === "stand");
      t.ok(e, `要有立起來的特效：${desc.effects.map((x) => `${x.fx}:${x.place}`)}`);
      const pts = litPoints(v.view, e), up = ext(pts, (p) => p.up);
      t.ok(up.hi > 0.3, `圖樣往上長（最高 ${up.hi.toFixed(2)} 格）`);
    } finally { v.done(); }
  },

  "沒在動就不重畫：暫停（dt＝0）時特效頁不變，時間前進才重畫"(t) {
    const world = skillArena({ heroId: "hero.verdedge" });
    const h = world.hero;
    const v = hd2d(world);
    try {
      withFixedRandom(() => { v.frame([ev("ink.zone", { x: h.x, y: h.y - 2, r: 2, seconds: 5, style: "ink" })]); v.frame([]); });
      const page = v.view.effects.page, v0 = page.version;
      for (let i = 0; i < 10; i++) v.frame([], 0);
      t.eq(page.version, v0, "暫停時不重畫（後端看 version 決定要不要上傳）");
      v.frame([], DT);
      t.ok(page.version > v0, "時間前進就重畫");
    } finally { v.done(); }
  },

  "大特效不會被切掉：20 格的扇形衝擊波整個畫進頁裡"(t) {
    const world = castWorld("skill.shout_of_oblivion");
    const v = hd2d(world);
    try {
      let desc = null, best = 0;
      withFixedRandom(() => { for (let i = 0; i < 160; i++) { desc = v.frame(castTick(world, { q: i === 0 })); const e = desc.effects.find((x) => x.fx === "custom/cone-wave"); if (e) best = Math.max(best, e.size.w, e.size.h); } });
      t.ok(best > 15, `扇形衝擊波畫到 ${best.toFixed(1)} 格寬（判定 20 格的扇形）`);
      t.ok(best < 64, "沒有超出草稿（被切掉的會剛好等於草稿大小 64 格）");
    } finally { v.done(); }
  },

  "貼地不套用舊畫面的假斜視：腳下圓環的前後拉開（band）拿掉、自製模組的壓扁（tilt）拉回來；立起來的照舊"(t) {
    const fake = { fx: { options: { reach: 40 } } };
    const g = fxGround("lightning/thunderclap", { reach: 40 });
    t.ok(g && g.ky > 1, "雷鳴爆的腳下圓環在舊畫面有前後拉開");
    t.eq(paintScaleOf({ ...fake, name: "lightning/thunderclap", place: "ground", scale: 1, scaleY: g.ky, band: g.band }), { k: 1, ky: 1 });
    t.eq(paintScaleOf({ ...fake, name: "custom/toxic-pool", place: "ground", scale: 2, scaleY: 2, band: 0 }), { k: 2, ky: 2 }, "壓扁（tilt）不在畫的時候拉（會留空行），由貼地的那一塊拉長");
    t.eq(groundStretch({ name: "custom/toxic-pool", place: "ground" }), 1 / 0.6);
    t.eq(groundStretch({ name: "custom/toxic-pool", place: "stand" }), 1);
    t.eq(groundStretch({ name: "melee/sword-slash", place: "ground" }), 1);
    t.eq(paintScaleOf({ ...fake, name: "custom/earth-spike", place: "stand", scale: 1, scaleY: 1, band: 0 }), { k: 1, ky: 1 }, "立起來的不拉");
  },

  // ---- 拆成兩層（票 #35，docs/hd2d/S12_FX_COMPARE.md）----
  "拆兩層（特效庫、band）：雷鳴爆的衝擊波環貼地成真的圓、閃電那一層立起來；兩層都有像素"(t) {
    const world = skillArena({ heroId: "hero.verdedge" });
    const h = world.hero, r = 3, cx = h.x + 1, cy = h.y - 2;
    const v = hd2d(world);
    try {
      let desc = null;
      withFixedRandom(() => { v.view.effects.rc.fxp.play([{ fx: "lightning/thunderclap", fit: true }], { x: cx, y: cy, r }, world); for (let i = 0; i < 24; i++) desc = v.frame([]); });
      const mine = desc.effects.filter((x) => x.fx === "lightning/thunderclap");
      t.eq(mine.map((e) => `${e.part}:${e.place}`).sort(), ["ground:ground", "rise:stand"], `兩筆、各擺各的：${mine.map((e) => `${e.id}:${e.part}:${e.place}`)}`);
      const g = mine.find((e) => e.place === "ground"), up = mine.find((e) => e.place === "stand");
      t.ok(g.id !== up.id && v.view.effects.page.slots.has(g.id) && v.view.effects.page.slots.has(up.id), "兩層各自一塊特效頁");
      for (const e of mine) t.eq([e.foot.x, e.foot.y], [Math.round(cx * 1000) / 1000, Math.round(cy * 1000) / 1000], `${e.part} 的腳底＝特效的原點`);
      const gp = litPoints(v.view, g), X = ext(gp, (p) => p.x - cx), Y = ext(gp, (p) => p.y - cy);
      t.ok(gp.length > 50, `地上那一層有像素（${gp.length}）`);
      t.ok(Y.span / X.span > 0.6, `地上那一層前後 ÷ 左右＝${(Y.span / X.span).toFixed(2)}（特效庫畫成 0.18 的扁環；貼地要拉回接近真的圓）`);
      t.ok(X.hi < r * 2.2 && -X.lo < r * 2.2, `地上那一層在判定附近：左右 ${X.lo.toFixed(2)}…${X.hi.toFixed(2)}，判定 ${r}`);
      const upPts = litPoints(v.view, up, { light: false }), U = ext(upPts, (p) => p.up);
      const above = upPts.filter((p) => p.up > 0).length / upPts.length;
      t.ok(upPts.length > 20 && above > 0.9 && U.lo > -0.75, `立起來那一層幾乎都在地面之上（${(above * 100).toFixed(0)}%；最低 ${U.lo.toFixed(2)} 格＝貼著地的煙，半透明的煙塵一律立起來）`);
    } finally { v.done(); }
  },

  "拆兩層（自製模組、part）：冰刺環＝地上的霜光貼地、身後的冰刺排在英雄後面、身前的排在前面"(t) {
    const world = skillArena({ heroId: "hero.verdedge" });
    const h = world.hero, r = 3;
    const v = hd2d(world);
    try {
      let desc = null;
      withFixedRandom(() => { v.view.effects.rc.fxp.play([{ fx: "custom/ice-spike-ring", fit: true }], { x: h.x, y: h.y, r }, world); for (let i = 0; i < 14; i++) desc = v.frame([]); });
      const mine = desc.effects.filter((x) => x.fx === "custom/ice-spike-ring");
      t.eq(mine.map((e) => `${e.part}:${e.place}:${e.layer}`).sort(), ["back:stand:-1", "front:stand:1", "ground:ground:1"], `三筆：${mine.map((e) => `${e.part}:${e.place}:${e.layer}`)}`);
      const by = Object.fromEntries(mine.map((e) => [e.part, e]));
      const B = ext(litPoints(v.view, by.back, { light: false }), (p) => p.up), F = ext(litPoints(v.view, by.front, { light: false }), (p) => p.up);
      t.ok(B.lo > -0.2, `身後的冰刺長在腳底之上（地上的位置在北邊，最低 ${B.lo.toFixed(2)}）`);
      t.ok(F.lo < -r * 0.5, `身前的冰刺有長在腳底以下的（地上的位置在南邊，最低 ${F.lo.toFixed(2)}；判定 ${r}）`);
      t.ok(-F.lo < r * 1.2, `身前冰刺的根照鏡頭看到的比例（sin 俯角）壓，不是 0.6：最低 ${F.lo.toFixed(2)}`);
      t.ok(litPoints(v.view, by.ground).length > 0, "地上那一層有像素（霜光）");
    } finally { v.done(); }
  },

  "沒拆的混合型照暫時的擺法整張擺（冰錐落下立起來、一筆）"(t) {
    const world = skillArena({ heroId: "hero.verdedge" });
    const h = world.hero;
    const v = hd2d(world);
    try {
      let desc = null;
      withFixedRandom(() => { v.view.effects.rc.fxp.play([{ fx: "custom/icicle-drop", fit: true }], { x: h.x, y: h.y - 2, r: 2 }, world); for (let i = 0; i < 30; i++) desc = v.frame([]); });
      const mine = desc.effects.filter((x) => x.fx === "custom/icicle-drop");
      t.eq(mine.map((e) => e.place), ["stand"]);
      t.eq(mine[0].part, undefined, "沒拆的沒有 part");
    } finally { v.done(); }
  },

  "每個拆兩層的特效都畫出該有的每一層：地上那一層有像素、立起來的身後那一層在腳底之上"(t) {
    for (const [name, { how }] of Object.entries(FX_SPLIT)) {
      const world = skillArena({ heroId: "hero.verdedge" });
      const h = world.hero;
      const v = hd2d(world);
      try {
        const seen = new Map(); // part → 亮過的像素（整段播放裡最多的那一幀）
        withFixedRandom(() => {
          v.view.effects.rc.fxp.play([{ fx: name, fit: true, hold: 1 }], { x: h.x, y: h.y - 1, r: 2.5, dir: -Math.PI / 2, shape: { kind: "arc", x: h.x, y: h.y - 1, r: 2.5, dir: -Math.PI / 2, halfArc: 1.2 } }, world);
          for (let i = 0; i < 50; i++) for (const e of v.frame([]).effects.filter((x) => x.fx === name)) {
            const pts = litPoints(v.view, e, { light: false });
            if (pts.length > (seen.get(e.part)?.pts.length ?? -1)) seen.set(e.part, { e, pts });
          }
        });
        const want = how === "band" ? ["ground", "rise"] : ["back", "front", "ground"];
        t.eq([...seen.keys()].sort(), want, `${name}：每一層都出現`);
        t.ok(seen.get("ground").e.place === "ground", `${name}：地上那一層貼地`);
        const top = how === "band" ? seen.get("rise") : seen.get("back");
        const floor = how === "band" ? -0.75 : -0.3; // band：半透明的煙塵一律在立起來那一層，可以貼著地面一點；part：身後的碎石落在腳底附近，粒子有一兩像素大
        t.ok(top.pts.length > 0 && ext(top.pts, (p) => p.up).lo > floor, `${name}：${top.e.part} 那一層在腳底之上（最低 ${ext(top.pts, (p) => p.up).lo.toFixed(2)}）`);
      } finally { v.done(); }
    }
  },

  "地裂（quake-ring）真的貼在地上：地上的圓不靠拉長（像素不變高）、震起來的石塊不往北飄"(t) {
    const world = skillArena({ heroId: "hero.verdedge" });
    const h = world.hero, r = 3, cx = h.x + 2, cy = h.y + 0.5;
    const v = hd2d(world);
    try {
      let worst = { off: 0, at: -1 }, stretched = [], widest = null;
      withFixedRandom(() => {
        v.view.effects.rc.fxp.play([{ fx: "custom/quake-ring", fit: true, speed: 1.5, light: 0.3 }], { x: cx, y: cy, r, shape: { kind: "circle", x: cx, y: cy, r } }, world);
        for (let i = 0; i < 45; i++) for (const e of v.frame([]).effects.filter((x) => x.fx === "custom/quake-ring")) {
          const s = v.view.effects.page.slots.get(e.id);
          if (Math.abs(e.size.h * 16 - s.h) > 1e-6) stretched.push(i);
          const pts = litPoints(v.view, e, { light: false });
          if (pts.length < 40) continue;
          const off = pts.reduce((a, p) => a + p.y - cy, 0) / pts.length / r; // 像素的重心離原點多遠（前後，÷ 判定半徑；負的＝偏北）
          if (i >= 5 && Math.abs(off) > Math.abs(worst.off)) worst = { off, at: i }; // 前幾幀裂縫還很短、像素少，重心看不準
          const X = ext(pts, (p) => p.x - cx), Y = ext(pts, (p) => p.y - cy);
          if (!widest || X.span > widest.X.span) widest = { X, Y, i };
        }
      });
      t.ok(Math.abs(worst.off) < 0.08, `像素的重心前後偏了判定半徑的 ${worst.off.toFixed(3)}（第 ${worst.at} 幀；震起來的石塊畫成往北移就會偏北，改之前 −0.13）`);
      t.ok(widest.Y.span / widest.X.span > 0.85 && widest.Y.span / widest.X.span < 1.15, `最大那一幀前後 ÷ 左右＝${(widest.Y.span / widest.X.span).toFixed(2)}（真的圓）`);
      t.eq(stretched, [], "貼地那一塊不前後拉長（模組直接畫成真的圓；拉長的像素看起來像立著的方塊）");
    } finally { v.done(); }
  },
};
