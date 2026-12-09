// 樞光庭與三誓斷界者的區域包畫面：主題 "pivotlight"（地面色、場景物件畫法）＋首領流程的畫面＋把首領繪製器 spTrioath 接進來。
// 首領的畫法在 zone_special_primus_sprites.js（新風格，樣板 A；武器模組 greatsword／spells／dual／none 與破甲）。
// 區域色盤照 zone_briefs.json：#282C47 #505D7D #9BABC1 #F4DDAB（無反光方形石板、外框亮線、多面刻度柱、折面門廊、開口環）。
// 另外（OATH_* 流程契約的畫面，特效一律 pixelfx）：拋離的巨刃／雙刃（沿垂直曲線 0→6→0 的高弧）、適應球（讀 world.primusOrbs）、
//   終局的門檻與光柱（讀 world.primusEnding）都在 draws.update（renderer 的更新步驟）用 rc.fx.spawn 生成；白幕（畫面轉場）與光柱提示文字在 draws.overlay。只讀模擬狀態。
// 呼叫者：src/render/zone_packs/zone_special.js → draw_world.js 的 PAINTERS／ZONE_PROJECTILES、ground.js／lighting.js 的主題、renderer.js 的 ZONE_DRAWS。

import { PixelBuffer, hash2 } from "../pixel.js";
import { t as tr } from "../../content/locale.js";
import { paintTrioath, PRIMUS_STYLED } from "./zone_special_primus_sprites.js";

export { paintTrioath };

const PX = 16; // 1 格 = 16 像素（同 ground.js；不 import 以免循環載入）

const OUTLINE = "#0b0c14";

// ---------------------------------------------------------------- 場景物件（theme.props）

/** 多面刻度柱（起點）：六角柱、每面一道亮刻度。寬 w 高 h 格。 */
export function paintPivotPillar(p) {
  const W = Math.round((p.w ?? 1.6) * 16), H = 58;
  const b = new PixelBuffer(W + 4, H);
  for (let y = 6; y < H - 2; y++) for (let x = 2; x < W + 2; x++) {
    const face = Math.floor(((x - 2) / W) * 3);
    b.set(x, y, ["#282C47", "#505D7D", "#3a4466"][face]);
  }
  b.rect(1, 2, W + 2, 5, "#9BABC1"); b.rect(2, H - 4, W, 3, "#282C47");
  for (let y = 12; y < H - 8; y += 6) b.rect(4 + ((y / 6) % 3) * Math.floor(W / 3), y, Math.max(2, Math.floor(W / 3) - 3), 1, "#F4DDAB");
  b.outline(OUTLINE);
  return { buf: b, ax: Math.round((W + 4) / 2), ay: H }; // 錨點：底邊中央（drawProp 畫在矩形底邊中點）
}

/** 折面門廊（途中）：兩片斜折的石牆，外框亮線。 */
export function paintPorchFold(p) {
  const W = Math.round((p.w ?? 2.4) * 16), Hh = Math.round((p.h ?? 4) * 16) + 30;
  const b = new PixelBuffer(W + 2, Hh);
  for (let y = 0; y < Hh; y++) for (let x = 0; x < W; x++) {
    const fold = x < W / 2 ? (x / (W / 2)) : (W - x) / (W / 2);
    const top = 12 - Math.round(fold * 10);
    if (y < top) continue;
    b.set(x, y, fold > 0.6 ? "#505D7D" : "#282C47");
    if (y === top || x === 0 || x === W - 1) b.set(x, y, "#9BABC1");
  }
  b.line(Math.floor(W / 2), 2, Math.floor(W / 2), Hh - 4, "#F4DDAB", 1);
  b.outline(OUTLINE);
  return { buf: b, ax: Math.round((W + 2) / 2), ay: Hh };
}

/** 開口環四角的直角石稜（首領房外環）。 */
export function paintRingPrism(p) {
  const W = Math.round((p.w ?? 4) * 16), H = Math.round((p.h ?? 4) * 16) + 18;
  const b = new PixelBuffer(W, H);
  b.rect(0, 18, W, H - 18, "#282C47");
  b.rect(0, 6, W, 14, "#505D7D");
  b.rect(0, 6, W, 2, "#9BABC1");
  for (let x = 4; x < W - 4; x += 9) b.rect(x, 12, 4, 2, "#F4DDAB");
  b.outline(OUTLINE);
  return { buf: b, ax: Math.round(W / 2), ay: H };
}

/**
 * 首領房地面：同心石板與 8 塊片塊的接縫。paintFloor(ctx, room, toPx)：地面預繪時畫一次。
 * 原版首領房（ground_grid.js 會呼叫）：中心與片塊角度讀佈局 room.layout.arena（規格 Primus_Pizza；片塊破碎已拿掉，接縫只是裝飾），正圓。
 * 舊的手做開口環（ground.js 不呼叫，提案中的掛點）：房間中心、片塊角度 0。
 */
export function paintPivotFloor(ctx, room, toPx, px = 16) {
  const la = room.layout?.arena;
  if (room.layout && !la) return; // 原版起點／門廊房沒有場地
  const c = la?.slices?.at ?? la?.at ?? [room.w / 2, room.h / 2];
  const off = ((la?.slices?.offsetDeg ?? 0) * Math.PI) / 180, n = la?.slices?.count ?? 8;
  const [cx, cy] = toPx(c[0], c[1]);
  ctx.strokeStyle = "rgba(155,171,193,0.35)"; ctx.lineWidth = 1;
  for (const r of [9.2, 14.24, 20]) { ctx.beginPath(); ctx.arc(cx, cy, r * px, 0, Math.PI * 2); ctx.stroke(); }
  ctx.strokeStyle = "rgba(244,221,171,0.28)"; // 片塊接縫：相鄰兩塊中線的中間
  for (let i = 0; i < n; i++) {
    const a = off + (i + 0.5) * ((Math.PI * 2) / n);
    ctx.beginPath(); ctx.moveTo(cx + Math.cos(a) * 9.2 * px, cy + Math.sin(a) * 9.2 * px); ctx.lineTo(cx + Math.cos(a) * 20 * px, cy + Math.sin(a) * 20 * px); ctx.stroke();
  }
}

/**
 * 原版房間的邊界（取代樹冠，ground_grid.js 沿邊排列）：虛空裡漂浮的折面石板碎塊——深藍灰兩個面、亮線外框，偶爾一道琥珀刻線。
 * size：大小（像素）、variant：形狀種子。回傳 { buf, ax, ay }（同其他主題的 paintCanopy）。
 */
export function paintPivotCanopy(size, variant = 0) {
  const s = Math.round(size);
  const b = new PixelBuffer(s * 2 + 6, s * 2 + 6);
  const cx = s + 3, cy = s + 3;
  const count = 2 + Math.floor(hash2(variant, 1) * 3);
  for (let i = 0; i < count; i++) {
    const w = s * (0.45 + hash2(i, variant + 3) * 0.4), h = w * (0.35 + hash2(variant, i + 7) * 0.25);
    const x0 = cx - w / 2 + (hash2(i, variant + 5) - 0.5) * s * 0.8, y0 = cy - h + (hash2(variant + 9, i) - 0.5) * s * 0.7;
    const skew = (hash2(i, variant + 11) - 0.5) * w * 0.5, depth = Math.max(3, Math.round(h * 0.45));
    for (let y = 0; y < h + depth; y++) {
      const top = y < h, k = top ? y / h : 1;
      const xa = Math.round(x0 + skew * k), xb = Math.round(x0 + w + skew * k);
      for (let x = xa; x <= xb; x++) {
        const edge = x === xa || x === xb || y === 0 || (top && y === Math.ceil(h) - 1);
        b.set(x, Math.round(y0 + y), edge && top ? "#9BABC1" : top ? (x < (xa + xb) / 2 ? "#323a5c" : "#282C47") : "#161a2e");
      }
    }
    if (hash2(variant, i + 21) > 0.55) b.line(Math.round(x0 + w * 0.2), Math.round(y0 + h * 0.5), Math.round(x0 + w * 0.75 + skew * 0.5), Math.round(y0 + h * 0.5), "#F4DDAB", 1);
  }
  b.outline(OUTLINE);
  return { buf: b, ax: cx, ay: cy };
}

// ---------------------------------------------------------------- OATH_* 流程的特效（一律 pixelfx：rc.fx.spawn，見 docs/FX_PIPELINE.md）
// 讀模擬狀態（投射物、world.primusOrbs、world.primusEnding），每個物件只生成一次特效（spawn 回傳 null＝還在載入，下一幀再試）。

/** Unity AnimationCurve（Hermite，weightedMode 0）：keys [{ t, v, in, out }]。拋離武器的垂直偏移。 */
export function curveAt(keys, x) {
  if (!keys?.length) return 0;
  if (x <= keys[0].t) return keys[0].v;
  for (let i = 0; i < keys.length - 1; i++) {
    const a = keys[i], b = keys[i + 1];
    if (x > b.t) continue;
    const d = b.t - a.t, s = (x - a.t) / d, s2 = s * s, s3 = s2 * s;
    return (2 * s3 - 3 * s2 + 1) * a.v + (s3 - 2 * s2 + s) * d * a.out + (-2 * s3 + 3 * s2) * b.v + (s3 - s2) * d * b.in;
  }
  return keys[keys.length - 1].v;
}

const AMBER_PAL = ["#2a1606", "#5a3010", "#9a5a1e", "#e0913a", "#f4ddab", "#fff4d8", "#ffffff"]; // 巨刃：琥珀
const WHITE_GOLD = ["#3a3424", "#7a6a44", "#bfae7a", "#e8dcb0", "#fff4d8", "#fffbef", "#ffffff"]; // 雙刃：白金
const CYAN_PAL = ["#0a1a2a", "#12344e", "#1f5a7a", "#3f8cb0", "#7cc8e6", "#c8f0ff", "#ffffff"]; // 門檻：青白
const FX = {
  blade: "projectiles/energy-disc", land: "impacts/hit-spark",
  orb: { hp: "pickups/crystal-shard", damage: "pickups/gem-spin", speed: "pickups/xp-orb" }, orbArrive: "impacts/hit-spark",
  threshold: "arcane/portal", pillarBase: "arcane/rune-circle", pillarGlow: "holy/sunburst",
};
const ORB_PAL = { // 生命：薄綠晶片、傷害：橙紅楔形、速度：淡金雙羽（類型與數值不靠顏色，只是好認）
  hp: ["#06180c", "#0e3a1c", "#1c6a32", "#36a050", "#78e08c", "#c4f8cc", "#ffffff", "#ffffff"],
  damage: ["#1a0604", "#4a120a", "#8a2210", "#d0441c", "#ff7a3a", "#ffb07a", "#ffe0c8", "#ffffff"],
  speed: ["#1a1606", "#3e3410", "#6e5e1e", "#b09a3a", "#e8d47a", "#fff2b8", "#fffbe8", "#ffffff"],
};
const NAMES = [FX.blade, FX.land, ...Object.values(FX.orb), FX.orbArrive, FX.threshold, FX.pillarBase, FX.pillarGlow];
const spawned = new WeakMap(); // 物件 → { 已生成的特效鍵 }
let preloaded = null;

function once(rc, obj, key, make) {
  let rec = spawned.get(obj);
  if (!rec) spawned.set(obj, (rec = {}));
  if (rec[key]) return;
  if (make()) rec[key] = true;
}

/** 拋離的巨刃／雙刃：旋轉的刃（energy-disc）沿高弧跟著投射物飛，飛完落點短促火花。 */
function bladeFx(world, rc) {
  for (const p of world.entities) {
    if (p.type !== "projectile" || (p.style !== "trioathGreatBlade" && p.style !== "trioathTwinBlade")) continue;
    const great = p.style === "trioathGreatBlade", pal = great ? AMBER_PAL : WHITE_GOLD;
    once(rc, p, "body", () => rc.fx.spawn(FX.blade, p.x * PX, p.y * PX, { palette: pal, size: great ? 8 : 5, teeth: great ? 5 : 3, angle: p.dir }, {
      projectileId: p.id, // 新畫面認得這是投射物的本體（不再畫暫代的光球）；舊畫面不讀
      follow: () => {
        if (!p.alive) return null;
        const k = p.maxDist > 0 ? Math.min(1, p.traveled / p.maxDist) : 1, lift = -6 - curveAt(p.arc, k) * PX * 0.75; // 垂直偏移 0→6→0（畫面上移）
        return { x: p.x * PX, y: p.y * PX + lift, angle: p.dir, lift };
      },
    }));
    if (p.land) once(rc, p.land, "land", () => !p.alive && rc.fx.spawn(FX.land, p.land.x * PX, p.land.y * PX - 2, { palette: pal }, { lift: -2 }));
  }
}

/** 適應球：生成時從首領身上升起並跟著首領（1 秒），抵達（加值生效）時在首領身上閃一下。 */
function orbFx(world, rc) {
  for (const o of world.primusOrbs ?? []) {
    const boss = () => world.entities.find((e) => e.id === o.entityId);
    once(rc, o, "body", () => rc.fx.spawn(FX.orb[o.type], o.x * PX, o.y * PX - 24, { palette: ORB_PAL[o.type] }, {
      lift: -24,
      follow: () => {
        if (world.tick >= o.arrive) return null;
        const b = boss(), k = (world.tick - o.born) / Math.max(1, o.arrive - o.born), a = (o.born % 97) * 0.37 + k * 5, r = Math.sin(Math.PI * k) * 2.4 * PX;
        const lift = -20 - Math.sin(Math.PI * k) * 26; // 往上飄的那一段（新畫面當高度）；繞圈的那一段在地上
        return { x: (b?.x ?? o.x) * PX + Math.cos(a) * r, y: (b?.y ?? o.y) * PX + Math.sin(a) * r * 0.5 + lift, lift };
      },
    }));
    if (o.arrived) once(rc, o, "arrive", () => { const b = boss(); return rc.fx.spawn(FX.orbArrive, (b?.x ?? o.x) * PX, (b?.y ?? o.y) * PX - 22, { palette: ORB_PAL[o.type] }, { lift: -22 }); });
  }
}

const SHOWN = new Set(["threshold", "walk", "pillar", "director", "done"]);

/** 終局：青白門檻（portal）、光柱（地面符文圈＋光芒；使用後一次光柱）。 */
function endingFx(world, rc) {
  const st = world.primusEnding;
  if (!st || !SHOWN.has(st.stage) || !st.pillar) return;
  const alive = () => world.primusEnding === st && st.stage !== "done";
  once(rc, st, "threshold", () => rc.fx.spawn(FX.threshold, st.threshold.x * PX, st.threshold.y * PX, { palette: CYAN_PAL }, { until: () => !alive(), layer: "back", behind: 3 })); // behind：新畫面排前後時當成往北 3 單位（剛傳送到門檻 1.5 單位內的英雄排在門前；舊畫面的 back 層本來就在角色後面）
  once(rc, st, "pillarBase", () => rc.fx.spawn(FX.pillarBase, st.pillar.x * PX, st.pillar.y * PX, { palette: CYAN_PAL }, { until: () => !alive(), layer: "back" }));
  once(rc, st, "pillarGlow", () => rc.fx.spawn(FX.pillarGlow, st.pillar.x * PX, st.pillar.y * PX - 40, {}, { until: () => !alive(), lift: -40 }));
  if (st.pillarUsed) once(rc, st, "pillarUse", () => { const fx = rc.fx.spawn(FX.pillarGlow, st.pillar.x * PX, st.pillar.y * PX - 40, { rays: 14 }, { until: () => !alive(), lift: -40 }); if (fx) { rc.flash?.(0.7, [1, 0.96, 0.85]); rc.shake?.(0.4); } return fx; }); // 使用：再疊一層光芒＋閃光（不用柱狀光，FX_PIPELINE 禁用）
  rc.addLight?.(st.pillar.x, st.pillar.y - 1, st.pillarUsed ? 7 : 4.5, [1, 0.93, 0.75], st.pillarUsed ? 1.4 : 0.9, 0.05); // 光源（畫面回饋，非特效）
}

/**
 * 「初始之夢」裂隙（樞光庭的入口：寂鐘原首領房清房後出口旁；位置 world.loot.dreamRift，src/run/session.js）：
 * 白金門（arcane/portal）＋地面符文圈，按過一次 F（等確認）時再疊一圈光芒。
 */
function dreamRiftFx(world, rc) {
  const r = world.loot?.dreamRift;
  if (!r) return;
  const alive = () => !!world.loot?.dreamRift;
  once(rc, world, "dreamRift", () => rc.fx.spawn(FX.threshold, r.x * PX, r.y * PX, { palette: WHITE_GOLD }, { until: () => !alive(), layer: "back" }));
  once(rc, world, "dreamRiftBase", () => rc.fx.spawn(FX.pillarBase, r.x * PX, r.y * PX, { palette: CYAN_PAL }, { until: () => !alive(), layer: "back" }));
  if (r.confirm) once(rc, r, "confirm", () => rc.fx.spawn(FX.pillarGlow, r.x * PX, r.y * PX - 24, { rays: 10 }, { lift: -24 })); // r 每次同步都是新物件：每按一次 F 播一次
  rc.addLight?.(r.x, r.y, 4.5, [0.95, 0.92, 1], 0.9, 0.06); // 光源（畫面回饋，非特效）
}

/** 神器給予者（樞光庭起點房，src/run/room_props.js）：祭壇上方浮著一枚琥珀晶片（pickups/crystal-shard），拿走後消失。 */
function artifactFx(world, rc) {
  for (const p of world.loot?.props ?? []) {
    if (p.kind !== "artifactGiver" || p.used) continue;
    const i = p.index, alive = () => world.loot?.props?.some((q) => q.index === i && !q.used);
    once(rc, world, `artifact${i}`, () => rc.fx.spawn(FX.orb.hp, p.x * PX, p.y * PX - 26, { palette: AMBER_PAL }, { until: () => !alive(), lift: -26 }));
  }
}

/** 更新步驟（renderer.update 每幀呼叫）：照模擬狀態生成特效、加光源；不畫任何東西。 */
function updateFx(world, rc) {
  if (!rc?.fx) return;
  if (!preloaded) preloaded = rc.fx.preload?.(NAMES) ?? true;
  bladeFx(world, rc);
  orbFx(world, rc);
  endingFx(world, rc);
  dreamRiftFx(world, rc);
  artifactFx(world, rc);
}

/** 白幕的不透明度（0–1；畫面轉場，同閃光；4.5 秒起淡入、12 秒淡出，結局演出尾段轉白、演完整個白）。兩套畫面共用（舊畫面 drawEndingOverlay、新畫面覆蓋層的 primusFade）。 */
export function endingFade(world) {
  const st = world.primusEnding;
  if (!st) return 0;
  const now = world.tick;
  let a = 0;
  if (st.fade) {
    a = Math.min(1, (now - st.fade.on) / 60 / 1.5);
    if (st.fade.off !== null) a *= 1 - Math.min(1, (now - st.fade.off) / 60 / 1.2);
  }
  if (st.director) a = Math.max(a, Math.min(1, ((now - st.director.start) / 60 - (st.director.seconds - 2.5)) / 2));
  if (st.done) a = 1;
  return a;
}

/** 光柱的互動提示：光柱可用、還沒用過、英雄在 6 格內 → { x, y, text }（光柱底座的位置），否則 null。兩套畫面共用。 */
export function pillarPrompt(world) {
  const st = world.primusEnding, h = world.hero;
  if (!st?.pillar?.ready || st.pillarUsed || !h || Math.hypot(h.x - st.pillar.x, h.y - st.pillar.y) >= 6) return null;
  return { x: st.pillar.x, y: st.pillar.y, text: tr("enemy.trioath.pillar") };
}

/** 光柱提示的字（底座下方 30 像素、帶影子）。(x, y)＝光柱底座在畫面上的位置。 */
function paintPillarText(octx, text, x, y) {
  octx.font = `11px "PingFang TC","Noto Sans TC",sans-serif`; octx.textAlign = "center";
  octx.fillStyle = "rgba(10,14,30,0.75)"; octx.fillText(text, x + 1, y + 31);
  octx.fillStyle = "#fff4d8"; octx.fillText(text, x, y + 30); // 光柱底座下方（不和光芒重疊）
  octx.textAlign = "start";
}

/** 白幕、光柱的互動提示（舊畫面的覆蓋層）。 */
function drawEndingOverlay(octx, world, rc) {
  if (!world.primusEnding) return;
  const a = endingFade(world);
  if (a > 0.001) { octx.fillStyle = `rgba(250,248,240,${a})`; octx.fillRect(0, 0, rc.W, rc.H); }
  const p = pillarPrompt(world);
  if (p) paintPillarText(octx, p.text, p.x * PX - rc.cam.x, p.y * PX - rc.cam.y);
}

/** 新畫面（HD-2D）的覆蓋層記號（src/render/hd2d/zone_marks.js 加進記號表；資料只放數字與字串）。 */
const HD2D_MARKS = {
  screen: [{
    key: "primusFade",
    collect: (world) => { const a = endingFade(world); return a > 0.001 ? [{ alpha: Math.round(a * 1000) / 1000 }] : []; },
    paint: (ctx, m, env) => { ctx.fillStyle = `rgba(250,248,240,${m.alpha})`; ctx.fillRect(0, 0, env.W, env.H); },
  }],
  world: [{
    key: "primusPillar", order: 75,
    collect: (world) => { const p = pillarPrompt(world); return p ? [{ at: { x: p.x, y: p.y, up: 0 }, text: p.text }] : []; },
    paint: (ctx, m, x, y) => paintPillarText(ctx, m.text, x, y),
  }],
};

export default {
  painters: { spTrioath: paintTrioath },
  styled: PRIMUS_STYLED,
  // 拋離的刃不用幾何圖形畫（draw_world 跳過這兩種 style），本體是 updateFx 生成的 pixelfx
  projectiles: { trioathGreatBlade: () => {}, trioathTwinBlade: () => {} },
  draws: [{ update: updateFx, overlay: drawEndingOverlay, marks: HD2D_MARKS }], // marks＝新畫面的覆蓋層記號（白幕、光柱提示）
  themes: {
    pivotlight: {
      // 色盤 #282C47 #505D7D #9BABC1 #F4DDAB（暗→亮 5 階，石板縫開）
      floor: ["#0f1120", "#161a2e", "#1d2238", "#282C47", "#323a5c"],
      dirt: ["#2a3150", "#343d62", "#3f4a72", "#505D7D", "#5f6d8e"],
      litter: ["#9BABC1", "#F4DDAB", "#6f7fa0", "#3a4466"], grass: ["#2a3150", "#343d62", "#1f2540"], flowers: ["#F4DDAB", "#9BABC1", "#d8c08a"],
      tiles: true,
      canopy: ["#141729", "#1c2138", "#262c47", "#323a5c", "#505D7D", "#9BABC1"],
      ambient: "rgb(64,68,100)", ambientBoss: "rgb(58,60,92)",
      props: { pivotPillar: paintPivotPillar, porchFold: paintPorchFold, ringPrism: paintRingPrism },
      paintFloor: paintPivotFloor,
      paintCanopy: paintPivotCanopy, // 原版房間邊界：漂浮的折面石板（不是樹）
      glow: null, // 不長發光菇
    },
  },
};
