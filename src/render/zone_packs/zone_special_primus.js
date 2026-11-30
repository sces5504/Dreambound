// 樞光庭與三誓斷界者的畫面（原創程式像素圖）：首領繪製器 spTrioath、主題 "pivotlight"（地面色、場景物件畫法）。
// 外觀照 portable/art/BOSS_BATCH8_ART.md「三誓斷界者」：無五官封閉面罩、深石青外甲、暖灰內袍、琥珀裂光；
//   武器模組互斥：巨刃（greatsword）／術式光核（spells）／雙刃（dual）／轉階中空手跪姿（none）；破甲層（armorBroken）只換甲片。
// 區域色盤照 zone_briefs.json：#282C47 #505D7D #9BABC1 #F4DDAB（無反光方形石板、外框亮線、多面刻度柱、折面門廊、開口環）。
// 武器模組讀 pose.flags.form（模擬設 e.drawFlags）、破甲讀 pose.armorBroken（draw_world.js enemyPose 已傳入）；沒有時畫巨刃形態。
// 另外（OATH_* 流程契約的畫面，特效一律 pixelfx）：拋離的巨刃／雙刃（沿垂直曲線 0→6→0 的高弧）、適應球（讀 world.primusOrbs）、
//   終局的門檻與光柱（讀 world.primusEnding）都在 draws.top 用 rc.fx.spawn 生成；白幕（畫面轉場）與光柱提示文字在 draws.overlay。只讀模擬狀態。
// 呼叫者：src/render/zone_packs/zone_special.js → draw_world.js 的 PAINTERS／ZONE_PROJECTILES、ground.js／lighting.js 的主題、renderer.js 的 ZONE_DRAWS。

import { PixelBuffer, mix, hash2 } from "../pixel.js";
import { t as tr } from "../../content/locale.js";

const PX = 16; // 1 格 = 16 像素（同 ground.js；不 import 以免循環載入）

const OUTLINE = "#0b0c14";
const ARMOR = ["#17262b", "#284247", "#3f6764", "#6f9a90"]; // 深石青甲
const ROBE = ["#36312e", "#57504a", "#857b70"]; // 暖灰內袍
const AMBER = ["#9a5a1e", "#e0913a", "#f4ddab", "#fff4d8"]; // 琥珀裂光（含區域色 #F4DDAB）
const MASK = ["#1c1f2a", "#2c3140"];

const done = (b, pose, ax, ay, extra = {}) => { b.outline(OUTLINE); return { buf: pose.facingLeft ? b.flipped() : b, ax, ay, ...extra }; };

/**
 * 三誓斷界者：高大的界域守衛，低而穩的重心、寬肩甲、長袍下擺；面罩只有一道琥珀縫光。72×88，錨點 (36,84)。
 * 武器依 pose.form：greatsword 厚重不對稱巨刃斜扛／壓下、spells 雙掌前收束的多面光核、dual 兩把細長異形刃、none 空手低跪。
 */
export function paintTrioath(pose) {
  const form = pose.form ?? pose.flags?.form ?? "greatsword";
  const broken = !!pose.armorBroken;
  const b = new PixelBuffer(72, 88);
  const t = pose.frame % 4;
  const wind = pose.action === "windup" || pose.action === "charge";
  const kneel = form === "none" ? 7 : 0;
  const lean = pose.action === "dash" ? 3 : 0;
  const yy = (v) => v + kneel;
  const [a0, a1, a2, a3] = ARMOR, [r0, r1, r2] = ROBE, [m0, m1, m2, m3] = AMBER;

  // 腳（甲靴）＋長袍下擺
  for (const [x, ph] of [[29, 0], [43, 2]]) {
    const s = pose.moving ? [0, 1, 0, -1][(t + ph) % 4] : 0;
    b.rect(x - 4 + s + lean, yy(66), 8, 18 - kneel, a0);
    b.rect(x - 4 + s + lean, yy(66), 8, 3, a1);
  }
  b.ellipse(36 + lean, yy(62), 15, 12, r1, (dx, dy) => (dx < -0.45 ? r0 : dy > 0.55 ? mix(r1, r0, 0.5) : Math.abs(dx) < 0.08 ? r0 : r1));
  // 袍上的琥珀裂光（縫）
  b.line(36 + lean, yy(54), 35 + lean, yy(72), m1, 1);
  // 軀幹甲殼（破甲時缺片、露出內袍與裂光）
  b.ellipse(36 + lean, yy(44), 14, 15, a2, (dx, dy) => {
    if (broken && dx > 0.15 && dy > -0.3 && dy < 0.45 && (Math.floor(dx * 9 + dy * 5) % 2 === 0)) return r1; // 缺片
    if (Math.abs(dy + 0.15) < 0.06 || Math.abs(dx + dy * 0.4) < 0.05) return a0; // 甲片接縫
    return dy < -0.5 ? a3 : dx < -0.45 ? a1 : a2;
  });
  if (broken) { b.line(40 + lean, yy(40), 46 + lean, yy(50), m2, 1); b.line(43 + lean, yy(44), 41 + lean, yy(52), m1, 1); }
  // 寬肩甲（左右不對稱：右肩較高的稜）
  for (const s of [-1, 1]) {
    const sx = 36 + lean + s * 15, sy = yy(32) - (s > 0 ? 2 : 0);
    if (broken && s > 0) { b.ellipse(sx, sy + 2, 6, 4, a1); continue; } // 破甲：右肩甲掉了
    b.ellipse(sx, sy, 9, 6, a2, (dx, dy) => (dy < -0.3 ? a3 : dx * s > 0.5 ? a1 : a2));
    b.line(sx - 6 * s, sy - 4, sx + 5 * s, sy - 7, a3, 2); // 肩稜
  }
  // 頭：封閉面罩，只有一道橫縫光
  b.ellipse(36 + lean, yy(21), 8, 9, MASK[1], (dx, dy) => (dx < -0.4 ? MASK[0] : dy < -0.55 ? mix(MASK[1], a2, 0.5) : MASK[1]));
  b.line(29 + lean, yy(14), 43 + lean, yy(14), a2, 2); // 冠緣
  b.line(31 + lean, yy(22), 41 + lean, yy(22), wind ? m3 : m2, 1); // 面罩縫光
  const lights = [{ x: 36 + lean, y: yy(22), r: wind ? 4 : 2, c: [255, 220, 160] }];

  if (form === "greatsword") {
    // 厚重、略不對稱的巨刃：待機斜扛右肩，蓄力時高舉、刃口亮起
    const up = wind ? -10 : 0;
    const hx = 52 + lean, hy = yy(46);
    b.line(hx - 6, hy + 2, hx + 2, hy - 4, a0, 3); // 握柄
    const tipX = wind ? 64 : 68, tipY = wind ? 8 : 18 + up;
    const bx = hx + 1, by = hy - 8; // 刃根
    const len = Math.hypot(tipX - bx, tipY - by), nx = -(tipY - by) / len, ny = (tipX - bx) / len; // 刃寬方向
    const steel = mix(a3, "#c9d6d0", 0.45);
    for (let k = -3; k <= 3; k++) {
      const taper = Math.abs(k) >= 3 ? 0.8 : 1; // 刃尖收窄
      const ex = Math.round(tipX - (tipX - bx) * (1 - taper) + nx * k * 0.6), ey = Math.round(tipY - (tipY - by) * (1 - taper) + ny * k * 0.6);
      b.line(Math.round(bx + nx * k), Math.round(by + ny * k), ex, ey, k === -3 ? a1 : k === 3 ? (wind ? m3 : m2) : k === 0 ? mix(steel, "#ffffff", 0.25) : steel, 1);
    }
    for (let q = 0.25; q < 0.9; q += 0.22) b.set(Math.round(bx + (tipX - bx) * q - nx), Math.round(by + (tipY - by) * q - ny), m1); // 刃身的琥珀紋
    b.rect(hx - 4, hy - 9, 9, 3, a1); // 護手（不對稱）
    b.set(hx + 5, hy - 10, m2);
    lights.push({ x: tipX - 2, y: tipY + 4, r: wind ? 6 : 3, c: [255, 200, 120] });
  } else if (form === "spells") {
    // 術式：雙掌前收束的多面琥珀光核＋細碎刻線
    const cx = 36 + lean, cy = yy(40) + (wind ? -6 : 0);
    for (const s of [-1, 1]) b.line(cx + s * 13, yy(36), cx + s * 6, cy + 2, a1, 3);
    const R = wind ? 6 : 4;
    b.ellipse(cx, cy, R, R, m1, (dx, dy) => (Math.abs(dx) + Math.abs(dy) < 0.55 ? m3 : dx + dy < 0 ? m2 : m1));
    for (let i = 0; i < 6; i++) {
      const ang = (i / 6) * Math.PI * 2 + t * 0.5, rr = R + 5;
      b.set(Math.round(cx + Math.cos(ang) * rr), Math.round(cy + Math.sin(ang) * rr * 0.7), i % 2 ? m2 : m0);
      b.set(Math.round(cx + Math.cos(ang) * (rr + 1)), Math.round(cy + Math.sin(ang) * (rr + 1) * 0.7), m1);
    }
    lights.push({ x: cx, y: cy, r: wind ? 9 : 6, c: [255, 210, 140] });
  } else if (form === "dual") {
    // 雙刃：兩把細長異形刃，左右交錯
    for (const s of [-1, 1]) {
      const hx = 36 + lean + s * 16, hy = yy(48);
      const tx = hx + s * (wind ? 16 : 12), ty = hy - (wind ? 26 : 18) + (s > 0 ? 0 : 4);
      b.line(hx, hy, tx, ty, mix(a3, "#d8e4de", 0.5), 2);
      b.line(hx + s, hy, tx + s, ty + 1, m2, 1);
      b.line(tx, ty, tx - s * 3, ty - 3, m3, 1); // 鉤尖
      b.rect(hx - 2, hy - 1, 4, 3, a0);
      lights.push({ x: tx, y: ty, r: wind ? 4 : 2, c: [255, 215, 150] });
    }
  } else {
    // 空手跪姿：武器碎落，掌心按地、身上裂光外洩
    for (const s of [-1, 1]) b.line(36 + s * 14, yy(36), 36 + s * 18, yy(60), a1, 3);
    b.line(30, yy(30), 42, yy(58), m1, 1);
    lights.push({ x: 36, y: yy(44), r: 8, c: [255, 190, 110] });
  }
  return done(b, pose, 36, 84, { lights });
}

// ---------------------------------------------------------------- 場景物件（theme.props）

/** 多面刻度柱（起點）：六角柱、每面一道亮刻度。寬 w 高 h 格。 */
function paintPivotPillar(p) {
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
function paintPorchFold(p) {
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
function paintRingPrism(p) {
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
function paintPivotCanopy(size, variant = 0) {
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
      follow: () => {
        if (!p.alive) return null;
        const k = p.maxDist > 0 ? Math.min(1, p.traveled / p.maxDist) : 1;
        return { x: p.x * PX, y: p.y * PX - 6 - curveAt(p.arc, k) * PX * 0.75, angle: p.dir }; // 垂直偏移 0→6→0（畫面上移）
      },
    }));
    if (p.land) once(rc, p.land, "land", () => !p.alive && rc.fx.spawn(FX.land, p.land.x * PX, p.land.y * PX - 2, { palette: pal }));
  }
}

/** 適應球：生成時從首領身上升起並跟著首領（1 秒），抵達（加值生效）時在首領身上閃一下。 */
function orbFx(world, rc) {
  for (const o of world.primusOrbs ?? []) {
    const boss = () => world.entities.find((e) => e.id === o.entityId);
    once(rc, o, "body", () => rc.fx.spawn(FX.orb[o.type], o.x * PX, o.y * PX - 24, { palette: ORB_PAL[o.type] }, {
      follow: () => {
        if (world.tick >= o.arrive) return null;
        const b = boss(), k = (world.tick - o.born) / Math.max(1, o.arrive - o.born), a = (o.born % 97) * 0.37 + k * 5, r = Math.sin(Math.PI * k) * 2.4 * PX;
        return { x: (b?.x ?? o.x) * PX + Math.cos(a) * r, y: (b?.y ?? o.y) * PX - 20 + Math.sin(a) * r * 0.5 - Math.sin(Math.PI * k) * 26 };
      },
    }));
    if (o.arrived) once(rc, o, "arrive", () => { const b = boss(); return rc.fx.spawn(FX.orbArrive, (b?.x ?? o.x) * PX, (b?.y ?? o.y) * PX - 22, { palette: ORB_PAL[o.type] }); });
  }
}

const SHOWN = new Set(["threshold", "walk", "pillar", "director", "done"]);

/** 終局：青白門檻（portal）、光柱（地面符文圈＋光芒；使用後一次光柱）。 */
function endingFx(world, rc) {
  const st = world.primusEnding;
  if (!st || !SHOWN.has(st.stage) || !st.pillar) return;
  const alive = () => world.primusEnding === st && st.stage !== "done";
  once(rc, st, "threshold", () => rc.fx.spawn(FX.threshold, st.threshold.x * PX, st.threshold.y * PX, { palette: CYAN_PAL }, { until: () => !alive(), layer: "back" }));
  once(rc, st, "pillarBase", () => rc.fx.spawn(FX.pillarBase, st.pillar.x * PX, st.pillar.y * PX, { palette: CYAN_PAL }, { until: () => !alive(), layer: "back" }));
  once(rc, st, "pillarGlow", () => rc.fx.spawn(FX.pillarGlow, st.pillar.x * PX, st.pillar.y * PX - 40, {}, { until: () => !alive() }));
  if (st.pillarUsed) once(rc, st, "pillarUse", () => { const fx = rc.fx.spawn(FX.pillarGlow, st.pillar.x * PX, st.pillar.y * PX - 40, { rays: 14 }, { until: () => !alive() }); if (fx) { rc.flash?.(0.7, [1, 0.96, 0.85]); rc.shake?.(0.4); } return fx; }); // 使用：再疊一層光芒＋閃光（不用柱狀光，FX_PIPELINE 禁用）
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
  if (r.confirm) once(rc, r, "confirm", () => rc.fx.spawn(FX.pillarGlow, r.x * PX, r.y * PX - 24, { rays: 10 })); // r 每次同步都是新物件：每按一次 F 播一次
  rc.addLight?.(r.x, r.y, 4.5, [0.95, 0.92, 1], 0.9, 0.06); // 光源（畫面回饋，非特效）
}

/** 神器給予者（樞光庭起點房，src/run/room_props.js）：祭壇上方浮著一枚琥珀晶片（pickups/crystal-shard），拿走後消失。 */
function artifactFx(world, rc) {
  for (const p of world.loot?.props ?? []) {
    if (p.kind !== "artifactGiver" || p.used) continue;
    const i = p.index, alive = () => world.loot?.props?.some((q) => q.index === i && !q.used);
    once(rc, world, `artifact${i}`, () => rc.fx.spawn(FX.orb.hp, p.x * PX, p.y * PX - 26, { palette: AMBER_PAL }, { until: () => !alive() }));
  }
}

function drawTop(sctx, ectx, c, world, rc) {
  if (!rc?.fx) return;
  if (!preloaded) preloaded = rc.fx.preload?.(NAMES) ?? true;
  bladeFx(world, rc);
  orbFx(world, rc);
  endingFx(world, rc);
  dreamRiftFx(world, rc);
  artifactFx(world, rc);
}

/** 白幕（畫面轉場，同閃光；4.5 秒起淡入、12 秒淡出）、結局演出尾段轉白、光柱的互動提示（文字）。 */
function drawEndingOverlay(octx, world, rc) {
  const st = world.primusEnding;
  if (!st) return;
  const W = rc.W, H = rc.H, now = world.tick;
  let a = 0;
  if (st.fade) {
    a = Math.min(1, (now - st.fade.on) / 60 / 1.5);
    if (st.fade.off !== null) a *= 1 - Math.min(1, (now - st.fade.off) / 60 / 1.2);
  }
  if (st.director) a = Math.max(a, Math.min(1, ((now - st.director.start) / 60 - (st.director.seconds - 2.5)) / 2));
  if (st.done) a = 1;
  if (a > 0.001) { octx.fillStyle = `rgba(250,248,240,${a})`; octx.fillRect(0, 0, W, H); }
  const h = world.hero;
  if (st.pillar?.ready && !st.pillarUsed && h && Math.hypot(h.x - st.pillar.x, h.y - st.pillar.y) < 6) {
    const x = st.pillar.x * PX - rc.cam.x, y = st.pillar.y * PX - rc.cam.y + 30; // 光柱底座下方（不和光芒重疊）
    octx.font = `11px "PingFang TC","Noto Sans TC",sans-serif`; octx.textAlign = "center";
    octx.fillStyle = "rgba(10,14,30,0.75)"; octx.fillText(tr("enemy.trioath.pillar"), x + 1, y + 1);
    octx.fillStyle = "#fff4d8"; octx.fillText(tr("enemy.trioath.pillar"), x, y);
    octx.textAlign = "start";
  }
}

export default {
  painters: { spTrioath: paintTrioath },
  // 拋離的刃不用幾何圖形畫（draw_world 跳過這兩種 style），本體是 drawTop 生成的 pixelfx
  projectiles: { trioathGreatBlade: () => {}, trioathTwinBlade: () => {} },
  draws: [{ top: drawTop, overlay: drawEndingOverlay }],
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
