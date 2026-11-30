// 無晝引路者與無晝星庭的畫面（原創程式像素圖）：首領 erebosGuideSprite、緩流浮標 erebosSlowBuoySprite、聚光浮標 erebosBeamBuoySprite、黑渦之核 erebosVortexSprite、主題 "erebosnight"。
// 外觀照 portable/art/BOSS_BATCH8_ART.md「enemy.0056｜無晝引路者」：高瘦披袍、面部留空、袖擺如斷裂星軌；煤黑布料、黯紫內光、少量冷白邊線、足點清楚。
//   浮標：緩速型＝低伏的緩流圓盤（地面波紋）、攻擊型＝直立的聚光紡錘（一道直線光）；黑渦：中心暗核旋轉、碎屑內偏；白渦（flags.white）：蒼白核、碎光外偏。
// 階段外觀讀 pose.flags（模擬設 e.drawFlags）：{ phase: 1|2, stagger }；phase 2＝內光轉白、星冠、完整星軌；stagger＝失衡低伏、星軌崩散。
// 呼叫者：src/render/zone_packs/zone_special.js → draw_world.js 的 PAINTERS、ground.js／draw_world.js 的主題。

import { PixelBuffer, mix } from "../pixel.js";

const OUTLINE = "#020106";
const CLOTH = ["#07060c", "#120f1c", "#1d1a2b", "#2b2740", "#3d3858"]; // 煤黑布料（暗→亮）
const VIOLET = ["#2a1544", "#4b2378", "#7440b8", "#a77cf0", "#d8c4ff"]; // 黯紫內光
const WHITE = ["#8f9cc0", "#c8d4f0", "#f2f6ff"]; // 冷白邊線
const VOID = "#030208";

const done = (b, pose, ax, ay, extra = {}) => { b.outline(OUTLINE); return { buf: pose.facingLeft ? b.flipped() : b, ax, ay, ...extra }; };
/** 小四芒星（星軌上的星點）。 */
function star(b, x, y, c, big = false) {
  b.set(x, y, c);
  b.set(x - 1, y, mix(c, VIOLET[1], 0.4)); b.set(x + 1, y, mix(c, VIOLET[1], 0.4));
  b.set(x, y - 1, mix(c, VIOLET[1], 0.4)); b.set(x, y + 1, mix(c, VIOLET[1], 0.4));
  if (big) { b.set(x - 2, y, VIOLET[2]); b.set(x + 2, y, VIOLET[2]); b.set(x, y - 2, VIOLET[2]); b.set(x, y + 2, VIOLET[2]); }
}
/** 可重現的小雜湊（同一個像素永遠同一個值）。 */
const h2 = (x, y) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); };

/**
 * 無晝引路者：64×84，錨點 (32,81)。高瘦披袍、尖兜帽、空白的臉（只有深處一點紫光）、胸前裂開的長縫透出內光、袖口散成斷續的星點軌跡、頭後一道斷裂星軌。
 * 動作：windup＝右袖高舉、指尖聚星；charge＝雙袖張開、星軌加速；stagger＝失衡低伏、星軌崩散。
 */
export function paintErebos(pose) {
  const f = pose.flags ?? {};
  const phase2 = f.phase === 2, stagger = !!f.stagger;
  const b = new PixelBuffer(64, 84);
  const t = pose.frame % 4;
  const wind = pose.action === "windup", charge = pose.action === "charge";
  const cx = 32;
  const drop = stagger ? 7 : 0; // 失衡：上半身往下沉
  const glow = phase2 ? [VIOLET[3], VIOLET[4], WHITE[2]] : [VIOLET[1], VIOLET[2], VIOLET[3]];
  const lights = [];
  const ringY = 14 + drop, ringRx = 16, ringRy = 5;
  const ringDot = (i, n, front) => {
    const a = (i / n) * Math.PI * 2 + t * 0.35 * (charge ? 2 : 1);
    const sy = Math.sin(a);
    if ((sy > 0) !== front) return;
    if (!phase2 && (i % 7 === 2 || i % 7 === 3)) return; // 斷裂處
    if (stagger && i % 3 !== 0) return; // 崩散
    const x = Math.round(cx + Math.cos(a) * (ringRx + (stagger ? (i % 5) - 2 : 0))), y = Math.round(ringY + sy * ringRy + (stagger ? (i % 4) * 2 : 0));
    if (i % 6 === 0) star(b, x, y, WHITE[2], phase2); else b.set(x, y, i % 2 ? WHITE[1] : VIOLET[3]);
  };
  // 1) 頭後的星軌（後半圈）
  for (let i = 0; i < 28; i++) ringDot(i, 28, false);

  // 2) 長袍：肩下到足踝漸寬，下擺參差；左緣一道冷白邊線，胸前長縫透出內光
  const top = 26 + drop, hem = 76;
  for (let y = top; y <= hem; y++) {
    const k = (y - top) / (hem - top);
    const sway = pose.moving ? Math.round(Math.sin(t * Math.PI / 2 + k * 3) * k * 1.5) : Math.round(Math.sin(t * Math.PI / 2) * k);
    const hw = Math.round(8 + 7 * k + (stagger ? 2 * k : 0));
    for (let x = cx - hw + sway; x <= cx + hw + sway; x++) {
      const dx = (x - (cx + sway)) / hw;
      let c = dx < -0.55 ? CLOTH[3] : dx > 0.45 ? CLOTH[1] : CLOTH[2];
      if (y > hem - 3 && h2(x, 7) > 0.55 - (hem - y) * 0.15) continue; // 參差下擺
      if (Math.abs(dx) < 0.12 + k * 0.18 && y > top + 10) { // 長縫
        const in2 = Math.abs(dx) < 0.06 + k * 0.08;
        c = in2 ? glow[1] : glow[0];
        if (in2 && h2(x, y) > 0.86) c = glow[2];
      } else if (h2(x, y) > 0.985) c = WHITE[0]; // 布上的細碎星砂
      b.set(x, y, c);
    }
    b.set(cx - hw + sway, y, k > 0.05 ? WHITE[0] : CLOTH[4]); // 冷白邊線
  }
  lights.push({ x: cx, y: 58, r: phase2 ? 6 : 4, c: phase2 ? [220, 200, 255] : [150, 90, 230] });

  // 3) 足點：兩隻窄靴，前緣一點冷白
  for (const [fx, ph] of [[cx - 6, 0], [cx + 2, 2]]) {
    const s = pose.moving ? [0, 1, 0, -1][(t + ph) % 4] : 0;
    b.rect(fx, 77 + Math.max(0, s), 4, 3, CLOTH[3]);
    b.set(fx + 3, 79 + Math.max(0, s), WHITE[1]);
  }

  // 4) 斗篷肩
  b.ellipse(cx, 29 + drop, 13, 5, CLOTH[3], (dx, dy) => (dy < -0.4 ? CLOTH[4] : dx > 0.5 ? CLOTH[2] : CLOTH[3]));
  b.line(cx - 12, 28 + drop, cx - 4, 25 + drop, WHITE[0], 1);

  // 5) 袖子：寬袖從肩垂下，袖口碎成斷續星點（斷裂星軌）
  const sleeve = (s, ex, ey, trail) => {
    const sx = cx + s * 11, sy = 29 + drop;
    for (let i = 0; i <= 10; i++) {
      const k = i / 10, x = sx + (ex - sx) * k, y = sy + (ey - sy) * k;
      b.ellipse(x, y, 2 + k * 2.5, 2 + k * 1.5, CLOTH[2], (dx) => (dx * s > 0.4 ? CLOTH[1] : CLOTH[2]));
    }
    b.line(sx, sy, ex - s, ey, CLOTH[3], 1);
    b.ellipse(ex, ey + 1, 3.5, 2, glow[0], (ddx, ddy) => (ddx * ddx + ddy * ddy < 0.3 ? VOID : glow[0])); // 袖口：黯紫內襯、裡面是空的
    b.set(ex - s * 3, ey, WHITE[0]);
    // 星點軌跡：沿袖子方向延伸、越遠越稀
    const dx = ex - sx, dy = ey - sy, len = Math.hypot(dx, dy) || 1;
    for (let i = 1; i <= trail; i++) {
      if ((i + t) % 3 === 0 && !phase2) continue;
      const d = 3 + i * 2.6, bend = s * i * i * 0.12;
      const x = Math.round(ex + (dx / len) * d + (-dy / len) * bend * s), y = Math.round(ey + (dy / len) * d + (dx / len) * bend * s * 0.3);
      if (i === trail) star(b, x, y, WHITE[2], phase2 || wind || charge); else b.set(x, y, i % 2 ? WHITE[1] : glow[1]);
    }
    return { x: Math.round(ex + (dx / len) * (3 + trail * 2.6)), y: Math.round(ey + (dy / len) * (3 + trail * 2.6)) };
  };
  let tipL, tipR;
  if (charge) { tipL = sleeve(-1, cx - 22, 30 + drop, 5); tipR = sleeve(1, cx + 22, 30 + drop, 5); }
  else if (wind) { tipL = sleeve(-1, cx - 15, 50 + drop, 4); tipR = sleeve(1, cx + 19, 14 + drop, 4); }
  else if (stagger) { tipL = sleeve(-1, cx - 18, 58, 3); tipR = sleeve(1, cx + 18, 58, 3); }
  else { tipL = sleeve(-1, cx - 15, 51, 5); tipR = sleeve(1, cx + 15, 51, 5); }
  for (const tip of [tipL, tipR]) lights.push({ x: tip.x, y: tip.y, r: wind || charge ? 4 : 2, c: [230, 220, 255] });

  // 6) 尖兜帽＋空白的臉
  const hoodTop = 3 + drop, hoodBot = 27 + drop, lean = stagger ? 2 : 0;
  for (let y = hoodTop; y <= hoodBot; y++) {
    const k = (y - hoodTop) / (hoodBot - hoodTop);
    const hw = Math.round(k < 0.28 ? 1 + k * 18 : 6 + (k - 0.28) * 4);
    const ox = Math.round((1 - k) * (2 + lean)); // 帽尖微微後倒
    for (let x = cx - hw + ox; x <= cx + hw + ox; x++) {
      const dx = (x - cx - ox) / Math.max(1, hw);
      b.set(x, y, dx < -0.4 ? CLOTH[4] : dx > 0.45 ? CLOTH[2] : CLOTH[3]);
    }
    if (k > 0.25) b.set(cx - hw + ox, y, WHITE[0]);
  }
  const fy = 17 + drop + (stagger ? 2 : 0);
  b.ellipse(cx, fy, 4.5, stagger ? 4 : 5.5, VOID);
  b.ellipse(cx, fy + 1, 2.5, 2.5, VOID, (dx, dy) => (dx * dx + dy * dy < 0.25 ? glow[0] : VOID)); // 深處的微光（沒有五官）
  b.set(cx, fy + 1, glow[1]);
  b.line(cx - 5, fy - 5, cx + 5, fy - 5, WHITE[0], 1); // 帽緣冷白線
  lights.push({ x: cx, y: fy + 1, r: phase2 ? 4 : 2, c: phase2 ? [235, 225, 255] : [160, 100, 240] });

  // 7) 頭後星軌的前半圈（從臉下方穿過）
  for (let i = 0; i < 28; i++) ringDot(i, 28, true);

  // 8) 第二階段：兜帽上方的五點星冠
  if (phase2 && !stagger) {
    for (let i = 0; i < 5; i++) {
      const a = Math.PI + (i / 4) * Math.PI;
      const x = Math.round(cx + 1 + Math.cos(a) * 9), y = Math.round(4 + Math.sin(a) * 4) + (i === 2 ? -2 : 0);
      star(b, x, Math.max(1, y), (i + t) % 2 ? WHITE[2] : VIOLET[4], i === 2);
    }
    lights.push({ x: cx, y: 2, r: 5, c: [240, 235, 255] });
  }
  return done(b, pose, 32, 81, { lights });
}

/** 緩流浮標：28×26，錨點 (14,22)。低伏的石盤，盤心一池緩緩旋轉的藍紫流光，下緣兩道地面波紋。 */
export function paintErebosSlowBuoy(pose) {
  const b = new PixelBuffer(28, 26);
  const t = pose.frame % 4, bob = t === 1 || t === 2 ? -1 : 0;
  // 地面波紋（不受浮動影響）
  for (let i = 0; i < 2; i++) {
    const rx = 11 + i * 2 + (t % 2), ry = 3 + i;
    for (let a = 0; a < 40; a++) {
      if ((a + t * 3 + i * 5) % 5 === 0) continue;
      const th = (a / 40) * Math.PI * 2;
      if (Math.sin(th) < -0.2) continue;
      b.set(Math.round(14 + Math.cos(th) * rx), Math.round(21 + Math.sin(th) * ry), i ? VIOLET[1] : "#3c5aa8");
    }
  }
  // 石盤
  b.ellipse(14, 14 + bob, 10, 5, CLOTH[3], (dx, dy) => (dy > 0.45 ? CLOTH[1] : dx < -0.6 ? CLOTH[4] : CLOTH[2]));
  b.rect(5, 14 + bob, 18, 3, CLOTH[1]);
  b.ellipse(14, 17 + bob, 9, 3, CLOTH[1]);
  // 盤心的流光（漩渦）
  b.ellipse(14, 13 + bob, 7, 3, "#22306a", (dx, dy) => {
    const ang = Math.atan2(dy, dx) + t * 0.8, r = Math.hypot(dx, dy);
    const sw = Math.sin(ang * 2 + r * 6);
    return sw > 0.55 ? "#8aa8f0" : sw > 0 ? "#4a64c0" : r < 0.3 ? VIOLET[2] : "#22306a";
  });
  b.line(5, 13 + bob, 8, 11 + bob, WHITE[0], 1);
  return done(b, pose, 14, 22, { lights: [{ x: 14, y: 13 + bob, r: 4, c: [120, 150, 255] }] });
}

/** 聚光浮標：22×42，錨點 (11,38)。直立的黑紫紡錘水晶，上段一枚白金色聚光鏡，中軸一道直線光，三片小鰭；下方一點懸浮光。 */
export function paintErebosBeamBuoy(pose) {
  const b = new PixelBuffer(22, 42);
  const t = pose.frame % 4, bob = [0, -1, -2, -1][t];
  const lit = pose.action === "charge" || t === 2;
  // 懸浮光點（地面）
  b.ellipse(11, 38, 3, 1, VIOLET[1]);
  b.set(11, 38, VIOLET[3]);
  // 紡錘
  for (let y = 3; y <= 32; y++) {
    const k = (y - 3) / 29;
    const hw = Math.round(k < 0.35 ? 1 + k * 14 : 6 - (k - 0.35) * 8.5);
    for (let x = 11 - hw; x <= 11 + hw; x++) {
      const dx = (x - 11) / Math.max(1, hw);
      b.set(x, y + bob, dx < -0.45 ? CLOTH[4] : dx > 0.35 ? CLOTH[1] : CLOTH[2]);
    }
    b.set(11 - hw, y + bob, WHITE[0]);
  }
  b.line(11, 6 + bob, 11, 30 + bob, lit ? WHITE[1] : VIOLET[2], 1); // 中軸光
  // 鰭
  for (const s of [-1, 1]) b.line(11 + s * 5, 18 + bob, 11 + s * 9, 24 + bob, CLOTH[3], 2);
  b.line(11, 31 + bob, 11, 35 + bob, CLOTH[3], 2);
  // 聚光鏡
  b.ellipse(11, 11 + bob, 3.5, 3.5, "#c8a04a", (dx, dy) => (dx * dx + dy * dy < 0.3 ? (lit ? WHITE[2] : "#fff0c0") : dx + dy < 0 ? "#f0d080" : "#a07a30"));
  return done(b, pose, 11, 38, { lights: [{ x: 11, y: 11 + bob, r: lit ? 5 : 3, c: [255, 235, 170] }, { x: 11, y: 22 + bob, r: 2, c: [200, 180, 255] }] });
}

/** 黑渦之核：48×36，錨點 (24,28)。黑渦＝中心暗核＋紫色吸積環＋向內旋的碎屑；白渦（flags.white）＝蒼白核＋向外偏折的碎光。 */
export function paintErebosVortex(pose) {
  const white = !!pose.flags?.white;
  const b = new PixelBuffer(48, 36);
  const t = pose.frame % 4, cx = 24, cy = 22;
  const ring = white ? ["#7a86b8", "#b8c4f0", "#f2f6ff"] : [VIOLET[0], VIOLET[1], VIOLET[2]];
  // 吸積環（扁橢圓）
  b.ellipse(cx, cy, 14, 6, ring[0], (dx, dy) => {
    const r = Math.hypot(dx, dy), ang = Math.atan2(dy, dx) + t * (white ? -0.5 : 0.5);
    const sw = Math.sin(ang * 3 + r * 7);
    if (r < 0.45) return white ? "#e8ecff" : VOID;
    return sw > 0.5 ? ring[2] : sw > -0.2 ? ring[1] : ring[0];
  });
  // 核
  b.ellipse(cx, cy - 1, 5, 4, white ? WHITE[2] : VOID, (dx, dy) => (white ? (dx * dx + dy * dy < 0.35 ? "#ffffff" : "#dfe6ff") : dx * dx + dy * dy > 0.7 ? VIOLET[1] : VOID));
  // 碎屑：黑渦向內螺旋、白渦向外偏折
  for (let i = 0; i < 14; i++) {
    const base = (i / 14) * Math.PI * 2 + t * (white ? -0.4 : 0.4);
    const r = white ? 15 + ((i * 3 + t * 2) % 7) : 20 - ((i * 3 + t * 2) % 9);
    const a = base + (white ? 0.2 : -0.35) * (r / 20);
    const x = Math.round(cx + Math.cos(a) * r), y = Math.round(cy + Math.sin(a) * r * 0.45);
    if (white) { b.set(x, y, WHITE[2]); b.set(x + Math.sign(Math.cos(a)), y, WHITE[1]); }
    else { b.set(x, y, i % 3 ? CLOTH[4] : VIOLET[3]); }
  }
  return done(b, pose, 24, 28, { lights: [{ x: cx, y: cy - 1, r: 7, c: white ? [235, 240, 255] : [150, 80, 230] }] });
}

// ---------------------------------------------------------------- 場景物件（theme.props）

/** 星軌碑（四角）：斷成兩截的黑曜石碑，碑面一道冷白星軌刻線、斷口透紫光。w×h 格。 */
function paintMonolith(p) {
  const W = Math.round((p.w ?? 3) * 16), H = Math.round((p.h ?? 3) * 16) + 34;
  const b = new PixelBuffer(W, H);
  const x0 = Math.round(W * 0.2), x1 = Math.round(W * 0.8);
  for (let y = 6; y < H - 2; y++) for (let x = x0; x <= x1; x++) {
    const face = (x - x0) / (x1 - x0);
    if (y < 18 && x > x0 + (y - 6) * 1.6 + (x1 - x0) * 0.4) continue; // 斷口斜面
    b.set(x, y, face < 0.3 ? CLOTH[4] : face > 0.75 ? CLOTH[1] : CLOTH[2]);
  }
  b.line(x0 + 3, H - 8, x0 + 6, 16, WHITE[0], 1);
  for (let y = 22; y < H - 10; y += 7) b.set(x0 + 4 + ((y / 7) % 2), y, WHITE[2]);
  b.line(x0 + 2, 12, x1 - 4, 9, VIOLET[2], 1); // 斷口內光
  // 落在一旁的碎塊
  b.ellipse(W * 0.85, H - 5, 5, 3, CLOTH[3]);
  b.outline(OUTLINE);
  return { buf: b, ax: W / 2, ay: H };
}
/** 星晶殘片（兩側）：細長傾斜的晶柱，內部一點紫白光。 */
function paintShard(p) {
  const W = Math.round((p.w ?? 1.6) * 16) + 8, H = Math.round((p.h ?? 5) * 16) + 20;
  const b = new PixelBuffer(W, H);
  for (let y = 4; y < H - 2; y++) {
    const k = (y - 4) / (H - 6), hw = Math.max(1, Math.round((W / 2 - 2) * Math.min(1, k * 3)));
    const ox = Math.round((1 - k) * 4);
    for (let x = W / 2 - hw + ox; x <= W / 2 + hw + ox; x++) b.set(x, y, x < W / 2 + ox ? "#2b2740" : "#1a1628");
    b.set(W / 2 - hw + ox, y, WHITE[0]);
  }
  b.ellipse(W / 2 + 1, H * 0.45, 2, 4, VIOLET[3]);
  b.set(W / 2 + 1, H * 0.45, WHITE[2]);
  b.outline(OUTLINE);
  return { buf: b, ax: W / 2, ay: H };
}

export default {
  painters: { erebosGuideSprite: paintErebos, erebosSlowBuoySprite: paintErebosSlowBuoy, erebosBeamBuoySprite: paintErebosBeamBuoy, erebosVortexSprite: paintErebosVortex },
  themes: {
    // 本作設計（規格沒有這個房間的美術簡報）：煤黑星砂地、黯紫星脈、冷白刻線；不鋪石板縫。
    erebosnight: {
      floor: ["#06050b", "#0b0912", "#100e1a", "#161323", "#1e1a2f"],
      dirt: ["#14111f", "#1b1729", "#231e35", "#2c2642", "#373052"],
      litter: [WHITE[1], VIOLET[2], CLOTH[4], WHITE[2]], grass: ["#151223", "#1c182c", "#0f0d1a"], flowers: [WHITE[1], VIOLET[3], WHITE[2]],
      tiles: false,
      canopy: ["#07060c", "#0e0b18", "#161226", "#201a36", "#2e2550", "#4b3a78"],
      ambient: "rgb(46,40,70)", ambientBoss: "rgb(38,32,62)",
      props: { erebosMonolith: paintMonolith, erebosShard: paintShard },
    },
  },
};
