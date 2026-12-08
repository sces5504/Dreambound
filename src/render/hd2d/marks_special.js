// HD-2D 的特殊記號（issue #38）：幻膚、獵人、小頭目、靈薄獄、詛咒心錨——不是特效，是「這隻怪不一樣」「這裡有東西」的標記。
//   疊在敵人立牌上的：幻膚的染色（剪影立牌，半透明）、獵人的紅色外框（外框立牌）；
//   貼在地上的（ground_marks.js）：幻膚與獵人腳下的細環、靈薄獄首領腳下的暗紅圓片＋旋轉虛線環、心錨腳下的圈；
//   覆蓋層（記號表 overlay_marks.js，這個模組載入時加進去）：頭上的幻膚護盾條 → 幻膚菱形 → 獵人三角 → 小頭目的特技名稱（接在血條、守鋒破綻後面，同 1.10 的順序）、
//   庇護的金色光圈、聖庇連線、心錨的錨與錨鍊、靈薄獄首領往上飄的餘燼、迷惘時畫面邊緣的粉紅。
// 畫法、顏色、大小照舊畫面（mirage_fx.js、hunter_fx.js、miniboss_fx.js、limbo_fx.js、curse_fx.js；共用的小函式從那裡 import），只是地上的圈改成地面上真的圓。
// 呼叫者：scene_desc.js（decorateEnemy：每隻敵人畫完身體後；specialGround：實體之後）、view.js（updateSpecialMarks：更新步驟）、overlay.js（照記號表收與畫）。

import { PX } from "../ground.js";
import { derivedCell } from "./canvas_cell.js";
import { HEAD_MARKS, WORLD_MARKS, SCREEN_MARKS } from "./overlay_marks.js";
import { mirageColor, mirageRgb, paintMirageDiamond, paintMirageShield } from "../mirage_fx.js";
import { paintHunterTriangle, HUNTER_RED } from "../hunter_fx.js";
import { paintMiniBossName } from "../miniboss_fx.js";
import { anchorPulse, paintAnchorChain, paintAnchorBody } from "../curse_fx.js";
import { curseAnchors } from "../../sim/curses.js";
import { mirageShieldLeft } from "../../sim/mirage_skin.js";

const r3 = (n) => Math.round(n * 1000) / 1000;
const LINE = 1 / PX; // 1.10 的 1 像素線（焦點那一排）

/**
 * 敵人身上的記號：畫完身體（cell＝身體那一格、k＝放大、fade＝身體的淡出、offset＝身體的位移）之後呼叫。
 * env＝scene_desc.js 的小工具 { time, atlas, card, ground }。疊上去的立牌跟身體同一個腳底、排在身體前面一點（layer）。
 */
export function decorateEnemy(e, world, { cell, k, fade, offset }, { time, atlas, card, ground }) {
  if (e.mirage) { // 幻膚：身體染上一層幻膚色（1.10 是場景層 0.24–0.34 的染色剪影）＋腳下細色環
    const color = mirageColor(world, e.mirage.id), pulse = 0.5 + 0.5 * Math.sin(time * 3 + e.id);
    const tint = atlas.cell(`${cell.key}|silhouette|${color}`, () => derivedCell(atlas, cell, "silhouette", color));
    card(e.id, "mirageTint", tint, e.x, e.y, { k, fade: r3((0.24 + 0.1 * pulse) * fade), offset, layer: 0.5 });
    ground.push({ shape: "ring", x: e.x, y: e.y, r: e.r * 1.5, w: LINE, color: [...mirageRgb(color), r3(0.55 + 0.25 * pulse)], glow: true });
  }
  if (e.hunter) { // 獵人：紅色外框（1.10 發光層 0.35–0.65）＋腳下暗紅細環
    const pulse = 0.5 + 0.5 * Math.sin(time * 4 + e.id);
    const edge = atlas.cell(`${cell.key}|outline|${HUNTER_RED}`, () => derivedCell(atlas, cell, "outline", HUNTER_RED));
    card(e.id, "hunterEdge", edge, e.x, e.y, { k, fade: r3((0.35 + 0.3 * pulse) * fade), offset, layer: 0.6 });
    ground.push({ shape: "ring", x: e.x, y: e.y, r: e.r * 1.6, w: LINE, color: [255, 60, 40, r3(0.45 + 0.3 * pulse)], glow: true });
  }
  if (e.limboBoss) { // 靈薄獄的首領裝飾：腳下暗紅圓片＋旋轉的虛線環（1.10 limbo_fx.js drawBossAura：虛線 4／3 像素、每秒轉 12 像素）
    const r = e.r * 1.9;
    ground.push({ shape: "disc", x: e.x, y: e.y, r, color: [60, 0, 8, 0.35] });
    ground.push({ shape: "ring", x: e.x, y: e.y, r, w: LINE, color: [255, 70, 60, r3(0.6 + 0.25 * Math.sin(time * 3 + e.id))], glow: true, dash: [4 / PX, 3 / PX, r3((time * 12) / PX)] });
  }
}

/** 實體之後：不屬於某隻敵人的地面記號（心錨腳下的圈）。env 同 decorateEnemy。 */
export function specialGround(world, { ground }) {
  for (const { anchor } of curseAnchors(world)) ground.push({ shape: "ring", x: anchor.x, y: anchor.y, r: 7 / PX, w: LINE, color: [200, 110, 190, 0.35], glow: true });
}

// ── 迷惘時畫面邊緣的粉紅：強度慢慢跟上層數（1.10 mirage_fx.js update：層數/90×0.5，每秒最多變 0.9）──
const delusion = new WeakMap(); // world → 目前的強度（畫面狀態；換房間就是新的 world）
/** 更新步驟（view.js 每幀）：dt＝畫面經過的秒數。 */
export function updateSpecialMarks(world, dt) {
  if (!world) return;
  const d = world.hero?.statuses?.delusional, target = d ? (d.stacks / 90) * 0.5 : 0;
  const cur = delusion.get(world) ?? 0, step = Math.min(0.1, Math.max(0, dt));
  delusion.set(world, cur + Math.sign(target - cur) * Math.min(Math.abs(target - cur), 0.3 * step * 3));
}

const enemyById = (world, id) => world.entities.find((x) => x.id === id);

// ── 頭上的記號：接在血條、守鋒破綻後面（同 1.10 draw_world.js：血條 → 幻膚護盾條 → 幻膚菱形 → 獵人三角；小頭目的特技名稱最上面）──
HEAD_MARKS.push(
  { // 幻膚護盾條（幻膚顏色；護盾破了就沒有）
    key: "mirageShield",
    of: (e, env) => (e.mirage && e.shields?.some((s) => s.mirage) ? { room: 4, left: r3(mirageShieldLeft(e)), max: e.mirage.shieldMax, r: e.r, color: mirageColor(env.world, e.mirage.id) } : null),
    paint: (ctx, m, x, y) => paintMirageShield(ctx, x, y - 3, { r: m.r, mirage: { shieldMax: m.max } }, m.left, m.color),
  },
  { // 幻膚菱形
    key: "mirageDiamond",
    of: (e, env) => (e.mirage ? { room: 7, color: mirageColor(env.world, e.mirage.id) } : null),
    paint: (ctx, m, x, y, env) => paintMirageDiamond(ctx, ctx, x, y - 4 - Math.round((0.5 + 0.5 * Math.sin(env.time * 3 + m.id)) * 1.5), mirageRgb(m.color)),
  },
  { // 獵人的小紅三角（朝下）
    key: "hunter",
    of: (e) => (e.hunter ? { room: 7 } : null),
    paint: (ctx, m, x, y, env) => paintHunterTriangle(ctx, ctx, Math.round(x), Math.round(y - 6 - (0.5 + 0.5 * Math.sin(env.time * 4 + m.id)) * 1.5)),
  },
  { // 小頭目的特技名稱
    key: "minibossName",
    of: (e) => (e.mbEffect ? { room: 12, effect: e.mbEffect.id } : null),
    paint: (ctx, m, x, y) => paintMiniBossName(ctx, { mbEffect: { id: m.effect } }, x, y + 1),
  },
);

// ── 釘在世界裡的記號 ──
WORLD_MARKS.push(
  { // 庇護中的怪物：身上的金色光圈（立牌平面上的橢圓；1.10 發光層）
    key: "mirageAura", order: 25,
    collect: (world, env) => world.entities.filter((e) => e.alive && e.type === "enemy" && e.statuses?.mirageProtected && !e.spawning).map((e) => {
      const top = env.headTop(e);
      return { at: { x: e.x, y: e.y, up: top * 0.5 }, id: e.id, rx: r3(e.r * 1.3), ry: r3(top * 0.6) };
    }),
    paint: (ctx, m, x, y, env) => {
      const k = 0.5 + 0.5 * Math.sin(env.time * 5 + m.id);
      ctx.strokeStyle = `rgba(255,230,150,${0.45 + 0.3 * k})`; ctx.lineWidth = 1;
      ctx.beginPath();
      for (let i = 0; i <= 32; i++) {
        const a = (i / 32) * Math.PI * 2, p = env.project(m.at.x + Math.cos(a) * m.rx, m.at.y, m.at.up + Math.sin(a) * m.ry);
        if (i) ctx.lineTo(p.x, p.y); else ctx.moveTo(p.x, p.y);
      }
      ctx.stroke();
    },
  },
  { // 聖庇：施放者與被庇護的怪物之間的淡金色連線（1.10 mirage_fx.js drawTop：施放者身上 12 像素、怪物身上 10 像素）
    key: "sanctifyLink", order: 26,
    collect: (world) => world.entities.flatMap((e) => {
      const s = e.alive && e.statuses?.mirageProtected, src = s && enemyById(world, s.sourceId);
      return src?.alive ? [{ at: { x: e.x, y: e.y, up: 10 / PX }, from: { x: src.x, y: src.y, up: 12 / PX }, id: e.id }] : [];
    }),
    paint: (ctx, m, x, y, env) => {
      const a = 0.3 + 0.15 * Math.sin(env.time * 6 + m.id), p = env.project(m.from.x, m.from.y, m.from.up);
      ctx.strokeStyle = `rgba(255,225,140,${a})`; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(x, y); ctx.stroke();
    },
  },
  { // 心錨：地上的錨＋連到英雄身上的錨鍊（多人：每位英雄一個；1.10 curse_fx.js）
    key: "curseAnchor", order: 27,
    collect: (world) => curseAnchors(world).filter(({ hero }) => hero?.alive).map(({ hero, anchor }) => ({ at: { x: anchor.x, y: anchor.y, up: 0 }, hero: { x: hero.x, y: hero.y } })),
    paint: (ctx, m, x, y, env) => {
      const { k, pulse } = anchorPulse(m.at, m.hero, env.time);
      const from = env.project(m.at.x, m.at.y, 6 / PX), to = env.project(m.hero.x, m.hero.y, 10 / PX);
      paintAnchorChain(ctx, from.x, from.y, to.x, to.y, k, pulse);
      paintAnchorBody(ctx, ctx, x, y, pulse);
    },
  },
  { // 靈薄獄的首領裝飾：往上飄的三顆餘燼（1.10 limbo_fx.js drawBossAura）
    key: "limboEmbers", order: 28,
    collect: (world, env) => world.entities.filter((e) => e.alive && e.type === "enemy" && e.limboBoss && !e.spawning).map((e) => ({ at: { x: e.x, y: e.y, up: 0 }, id: e.id, rx: r3(e.r * 1.9), top: r3(env.headTop(e)) })),
    paint: (ctx, m, x, y, env) => {
      for (let i = 0; i < 3; i++) {
        const k = (env.time * 0.45 + i / 3 + m.id * 0.137) % 1;
        const p = env.project(m.at.x + Math.sin((k + i) * 6.28) * m.rx * 0.7, m.at.y, k * (m.top + 10 / PX));
        ctx.fillStyle = `rgba(255,90,70,${0.75 * (1 - k)})`;
        ctx.fillRect(Math.round(p.x), Math.round(p.y), 1, 2);
      }
    },
  },
);

// ── 固定在畫面上的記號 ──
SCREEN_MARKS.push({ // 英雄迷惘時畫面邊緣泛粉紅（1.10 mirage_fx.js drawOverlay）
  key: "delusionEdge",
  collect: (world) => { const level = delusion.get(world) ?? 0; return level > 0.01 ? [{ level: r3(level) }] : []; },
  paint: (ctx, m, env) => {
    const { W, H } = env;
    const g = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.32, W / 2, H / 2, Math.max(W, H) * 0.62);
    g.addColorStop(0, "rgba(255,90,170,0)");
    g.addColorStop(1, `rgba(255,90,170,${m.level * 0.7})`);
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  },
});
