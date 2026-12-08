// HD-2D 覆蓋層的「記號表」（接口）：覆蓋層上每一種東西是表裡的一筆——資料怎麼收（純資料，進場景描述）、怎麼畫（畫在後製之後的 2D 畫布上）。
// 呼叫者：hd2d/overlay.js（describe 照表收、paint 照表畫）。之後的票只要在表裡加一筆，不用改 overlay.js：
//   #38 幻膚護盾條／菱形、獵人三角、小頭目特技名稱、靈薄獄…（HEAD_MARKS）；#47 首領名稱字卡、黑邊（若要畫在畫布上：SCREEN_MARKS）。
// 三張表：
//   HEAD_MARKS：每隻敵人頭上的記號，從頭頂往上一格一格疊（互不重疊，同 1.10 draw_world.js 的順序：血條 → 幻膚護盾條 → 幻膚菱形 → 獵人三角）。
//     { key, of(e, env) → null | { room：佔幾像素高, ...畫的時候要的資料 }, paint(ctx, item, x, y, env) }；(x, y)＝這一格的底邊中心（覆蓋層像素）。
//   WORLD_MARKS：釘在世界裡某一點的東西（腳下光圈、頭上小菱形、按住分解的圈、傷害數字、浮空字、準星…）。
//     { key, order, collect(world, env) → [{ at: { x, y, up }, ...資料 }], paint(ctx, item, x, y, env) }；at＝地面點＋沿著立牌往上幾個世界單位；(x, y)＝它投影到畫面的位置。
//   SCREEN_MARKS：固定在畫面上的東西（橫幅…）。{ key, collect(world, env) → [資料], paint(ctx, item, env) }。
// env（收的時候）：{ world, hero, time, headTop(e)＝敵人頭頂離腳下幾個世界單位（待機姿勢，同 1.10 headTopOf）, hold, numbers, markers, noText }；
// env（畫的時候）：{ W, H（覆蓋層像素，寬固定 620＝1.10 的像素大小）, time, project(x, y, up) → { x, y } 覆蓋層像素 }。
// 資料裡只放純資料（數字、字串），不放實體：場景描述要能存成快照。表的 key 不要叫 kind（tools/event_scan.mjs 會把 x.kind === "…" 當成事件）。

import { paintHpBar, paintGuardPips, paintVanguardStacks, paintReticle, paintFloatingText, paintBanner } from "../overlay.js";
import { paintFloatingNumber } from "../vfx.js";
import { interactables, stones, colorOf, paintDiamond, paintHoldRing } from "../interact_marks.js";
import { PX } from "../ground.js";

const rgba = (c, a) => `rgba(${c[0]},${c[1]},${c[2]},${a})`;

/** 頭上的記號（每隻敵人；只收活著、出生完、不是首領的敵人，同 1.10 overlay.js）。照表的順序從頭頂往上疊。 */
export const HEAD_MARKS = [
  { // 血條：受傷才有（頭頂上方 5 像素，同 1.10）
    key: "hp",
    of: (e) => (e.hp < e.maxHp ? { room: 6, hp: e.hp, maxHp: e.maxHp, r: e.r, elite: !!e.elite } : null),
    paint: (ctx, m, x, y) => paintHpBar(ctx, x, y - 5, m),
  },
  { // 守鋒破綻：三把小刀尖
    key: "guardedge",
    of: (e) => (e.marks?.guardedge?.pips !== undefined ? { room: 5, pips: e.marks.guardedge.pips } : null),
    paint: (ctx, m, x, y) => paintGuardPips(ctx, x, y + 1, m.pips),
  },
];

/** 釘在世界裡的東西（order 小的先畫）。 */
export const WORLD_MARKS = [
  { // 可互動東西腳下的呼吸光圈：真的地面上的圓（投影過去，不是 1.10 壓扁的橢圓）
    key: "halo", order: 10,
    collect: (world) => [
      ...interactables(world).map((it) => ({ at: { x: it.x, y: it.y + 1 / PX, up: 0 }, r: (13 * it.size) / PX, color: colorOf(it.kind), phase: it.x })),
      ...stones(world).map((e) => ({ at: { x: e.x, y: e.y + 1 / PX, up: 0 }, r: 11 / PX, color: colorOf(e.kind), phase: e.id })),
    ],
    paint: (ctx, m, x, y, env) => {
      const k = 0.5 + 0.5 * Math.sin(env.time * 2.4 + m.phase);
      const ring = (r) => {
        ctx.beginPath();
        for (let i = 0; i <= 32; i++) {
          const a = (i / 32) * Math.PI * 2, p = env.project(m.at.x + Math.cos(a) * r, m.at.y + Math.sin(a) * r, 0);
          if (i) ctx.lineTo(p.x, p.y); else ctx.moveTo(p.x, p.y);
        }
        ctx.closePath();
      };
      ctx.strokeStyle = rgba(m.color, 0.28 + 0.22 * k);
      ctx.lineWidth = 1;
      ring(m.r + (k * 2) / PX); ctx.stroke();
      ctx.fillStyle = rgba(m.color, 0.07 + 0.05 * k);
      ring(m.r * 0.8); ctx.fill();
    },
  },
  { // 按住 G 分解的進度圈（main.js 每幀設 setHoldMarker）
    key: "hold", order: 20,
    collect: (world, env) => (env.hold ? [{ at: { x: env.hold.x, y: env.hold.y, up: 0 }, p: env.hold.p }] : []),
    paint: (ctx, m, x, y, env) => paintHoldRing(ctx, x, y - 4, m.p, env.time),
  },
  { // 沒用過的祭壇／道具頭上的小菱形（站在旁邊時淡一點；選項珠本身就是發光球，不畫）
    key: "diamond", order: 40,
    collect: (world, env) => interactables(world).filter((it) => it.kind !== "choice").map((it) => ({
      at: { x: it.x, y: it.y, up: (it.vortex ? 62 : 30 * it.size) / PX }, color: colorOf(it.kind), phase: it.x,
      a: env.hero && Math.hypot(env.hero.x - it.x, env.hero.y - it.y) < 2.6 ? 0.35 : 0.95,
    })),
    paint: (ctx, m, x, y, env) => paintDiamond(ctx, x, y - 3 * Math.sin(env.time * 3 + m.phase), m.color, m.a),
  },
  { // 先鋒權：目標頭上 12 像素的六格進度
    key: "vanguard", order: 50,
    collect: (world, env) => {
      const id = env.hero?.skills.identity;
      const van = id?.def.behavior === "vanguard" ? id.state : null;
      const t = van?.targetId ? world.entities.find((e) => e.id === van.targetId && e.alive) : null;
      return t ? [{ at: { x: t.x, y: t.y, up: env.headTop(t) }, id: t.id, stacks: van.stacks }] : [];
    },
    paint: (ctx, m, x, y) => paintVanguardStacks(ctx, x, y - 12, m.stacks),
  },
  { // 準星（首領標記的目標；沒有 id＝固定位置，例：幻象現身點）
    key: "reticle", order: 60,
    collect: (world, env) => (env.noText ? [] : env.markers.filter((mk) => mk.kind === "reticle").flatMap((mk) => {
      const t = mk.id ? world.entities.find((e) => e.id === mk.id) : mk;
      return t ? [{ at: { x: t.x, y: t.y, up: 0 }, k: mk.t / mk.life }] : [];
    })),
    paint: (ctx, m, x, y, env) => paintReticle(ctx, x, y, m.k, env.time),
  },
  { // 浮空的字（格擋、破防、首領狂暴…）
    key: "text", order: 70,
    collect: (world, env) => (env.noText ? [] : env.markers.filter((mk) => mk.kind === "text").map((mk) => ({ at: { x: mk.x, y: mk.y, up: 0 }, text: mk.text, color: mk.color, big: !!mk.big, k: mk.t / mk.life }))),
    paint: (ctx, m, x, y) => paintFloatingText(ctx, m, x, y - 30 - m.k * 10, m.k),
  },
  { // 傷害數字（打中那一點；往上浮）
    key: "number", order: 80,
    collect: (world, env) => env.numbers.map((n) => ({ at: { x: n.x, y: n.y, up: 0 }, text: n.text, t: n.t, life: n.life, crit: n.crit, color: n.color, scale: n.scale })),
    paint: (ctx, m, x, y) => { paintFloatingNumber(ctx, m, x, y); ctx.globalAlpha = 1; },
  },
];

/** 固定在畫面上的東西。 */
export const SCREEN_MARKS = [
  { // 畫面上方的橫幅（清房…）
    key: "banner",
    collect: (world, env) => (env.noText ? [] : env.markers.filter((mk) => mk.kind === "banner" && mk.text).map((mk) => ({ text: mk.text, color: mk.color ?? null, k: mk.t / mk.life }))),
    paint: (ctx, m, env) => paintBanner(ctx, { text: m.text, color: m.color ?? undefined }, env.W, env.H, m.k),
  },
];

/** 頭上記號整組在 WORLD_MARKS 之間的順序（光圈、進度圈之後、小菱形之前）。 */
export const HEAD_ORDER = 30;
