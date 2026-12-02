// 區域包：寂鐘原（Zone_Despair，tier 3）的畫面——敵人繪製器（painters，素材清單的 painter 名稱）與地面主題（themes，房間 params.theme）。
// 主題 despair：乾灰泥與露出的石片、灰粉色塊的路面，低矮碎牆圍出外緣（色盤 zone_briefs.json zone.0007：#292836 #4E4657 #8A7379 #D3AE9D）。
//   樹冠換成「碎牆與灰堆」（邊界前景）與房內枯樹的光禿枝枒；撒點的樹／石畫成焦黑枯樹與灰石；
//   自創地標：無舌巨鐘（首領房）、歪斜小鐘架（起點）、低矮碎牆、商人白布旗、碎鐘片、鐘柱。
// 敵人繪製器在 zone_despair_sprites.js。規則見 docs/ZONE_PACK_GUIDE.md。

import { PixelBuffer, hash2 } from "../pixel.js";
import { paintDisplacer, paintDreadBug, paintFly, paintRat, paintArtillery, paintSpawner, paintPillar, paintEgg, paintAzurak, DESPAIR_STYLED } from "./zone_despair_sprites.js";

const OUTLINE = "#0d0b12";
const ASH = ["#1b1a22", "#292836", "#3a3746", "#4e4657", "#6a5d6a", "#8a7379", "#b0908a", "#d3ae9d"]; // 暗 → 亮（區域色盤延伸）
const BRONZE = ["#2a2228", "#4a3a38", "#6e5848", "#957a62", "#b89a7c", "#d8bea0"];
const VERDIGRIS = ["#3e5a56", "#5f7f78", "#8aa8a0"];
const WOOD = ["#1e1816", "#33282a", "#4c3c38", "#6a5650"];
const tone = (dx, dy, n = 0) => { const l = -dx * 0.45 - dy * 0.85 + n; return l > 0.7 ? 3 : l > 0.15 ? 2 : l > -0.45 ? 1 : 0; };
const fin = (b, ax, ay) => { b.outline(OUTLINE); return { buf: b, ax, ay }; };

/** 石塊牆面（矩形），頂端參差不齊（碎牆）。 */
function stoneFace(b, x0, y0, w, h, variant, jag = 4) {
  for (let x = 0; x < w; x++) {
    const cut = Math.floor(hash2(Math.floor(x / 5), variant, 3) * jag + (x % 7 === 0 ? 1 : 0));
    for (let y = cut; y < h; y++) {
      const row = Math.floor(y / 5), brick = Math.floor((x + (row % 2) * 4) / 8);
      const seam = y % 5 === 0 || (x + (row % 2) * 4) % 8 === 0;
      const n = hash2(brick, row, variant);
      let c = seam ? ASH[1] : n > 0.66 ? ASH[4] : n > 0.3 ? ASH[3] : ASH[2];
      if (y === cut) c = ASH[5]; // 斷口受光
      if (x === 0 || x === w - 1) c = ASH[1];
      b.set(x0 + x, y0 + y, c);
    }
  }
}

// ---------------------------------------------------------------- 場景物件（theme.props：p＝{ kind, x, y, w, h, r, variant }，錨點在腳底）

/** 無舌巨鐘：傾倒在斷裂木架上的巨大銅鐘，鐘口朝外、裡面空無一物（失去鐘舌）；鐘緣缺口與銅綠。 */
function paintGreatBell(p) {
  const W = Math.round(p.w * 16), D = Math.round(p.h * 16);
  const b = new PixelBuffer(W + 12, D + 104);
  const cx = Math.round((W + 12) / 2), ground = D + 98;
  // 斷裂的木架（後方兩根歪柱＋落下的橫樑）
  b.line(cx - W * 0.42, ground, cx - W * 0.36, ground - 92, WOOD[1], 6);
  b.line(cx + W * 0.4, ground, cx + W * 0.3, ground - 70, WOOD[1], 6);
  b.line(cx + W * 0.3, ground - 70, cx + W * 0.18, ground - 78, WOOD[2], 3); // 折斷的頂端
  b.line(cx - W * 0.4, ground - 88, cx + W * 0.1, ground - 100, WOOD[2], 5); // 歪斜的橫樑
  b.line(cx - W * 0.38, ground - 90, cx + W * 0.08, ground - 101, WOOD[3], 1);
  // 鐘身（側倒，鐘口朝右下）：上窄下寬的鐘形
  const by = ground - 12;
  for (let y = -70; y <= 0; y++) {
    const k = (y + 70) / 70; // 0 頂 → 1 口
    const half = 18 + k * k * 34;
    for (let x = -half; x <= half; x++) {
      const dx = x / half, n = hash2(Math.floor(x / 3), Math.floor(y / 3), p.variant ?? 0);
      let c = BRONZE[1 + tone(dx, k * 1.6 - 0.8, (n - 0.5) * 0.4)];
      if ((y + 70) % 18 < 2) c = BRONZE[0]; // 鐘身環紋
      if (n > 0.93) c = VERDIGRIS[Math.floor(n * 30) % 3]; // 銅綠
      b.set(cx + x, by + y, c);
    }
  }
  b.ellipse(cx, by - 72, 14, 5, BRONZE[3]); // 鐘頂
  b.rect(cx - 5, by - 82, 10, 9, BRONZE[2]); b.rect(cx - 3, by - 84, 6, 2, BRONZE[4]); // 鐘紐
  // 鐘口：深色的空洞（沒有鐘舌）
  b.ellipse(cx, by + 2, 50, 11, BRONZE[2]);
  b.ellipse(cx, by + 3, 44, 8, "#0a080c", (dx, dy) => (dy < -0.5 ? "#1a1418" : "#08060a"));
  // 鐘緣的缺口
  for (const [x, w] of [[-30, 7], [12, 5], [36, 4]]) b.rect(cx + x, by - 2, w, 6, "#08060a");
  // 地上的碎片與灰
  for (let i = 0; i < 10; i++) { const x = cx - W / 2 + hash2(i, 9) * W, y = ground - 4 + hash2(i, 10) * 6; b.rect(x, y, 3, 2, i % 3 ? ASH[4] : BRONZE[3]); }
  return fin(b, cx, ground + 2);
}

/** 歪斜的小鐘架（起點）：兩根木柱、斜掛的橫樑與一口小鐘。 */
function paintBellFrame(p) {
  const W = Math.round(p.w * 16), D = Math.round(p.h * 16);
  const b = new PixelBuffer(W + 12, D + 58);
  const x0 = 6, ground = D + 52;
  b.line(x0 + 3, ground, x0 + 6, ground - 44, WOOD[2], 4);
  b.line(x0 + W - 3, ground, x0 + W - 8, ground - 36, WOOD[2], 4);
  b.line(x0, ground - 46, x0 + W + 2, ground - 34, WOOD[3], 3); // 歪斜橫樑
  // 斜掛的小鐘
  const bx = x0 + W * 0.55, by = ground - 22;
  b.line(bx, ground - 39, bx + 2, by - 10, ASH[2], 1);
  for (let y = -10; y <= 0; y++) { const half = 4 + ((y + 10) / 10) ** 2 * 6; for (let x = -half; x <= half; x++) b.set(bx + 2 + x + (y + 10) * 0.15, by + y, BRONZE[1 + tone(x / half, (y + 5) / 6)]); }
  b.ellipse(bx + 3.5, by + 1, 9, 2, "#0a080c");
  return fin(b, (W + 12) / 2, ground + 1);
}

/** 低矮碎牆（橫向或直向）。 */
function paintBrokenWall(p) {
  const W = Math.round(p.w * 16), D = Math.round(p.h * 16);
  const tall = p.w >= p.h ? 18 + Math.floor(hash2(p.variant ?? 0, 2) * 8) : 22;
  const b = new PixelBuffer(W + 4, D + tall + 4);
  // 頂面（往後的厚度）
  for (let y = 0; y < D; y++) for (let x = 0; x < W; x++) b.set(2 + x, 2 + y, hash2(Math.floor(x / 4), Math.floor(y / 4), 5) > 0.5 ? ASH[4] : ASH[3]);
  stoneFace(b, 2, 2 + D, W, tall, p.variant ?? 0, p.w >= p.h ? 6 : 3);
  // 灰塵堆在牆腳
  for (let x = 0; x < W; x += 3) b.set(2 + x, 2 + D + tall - 1, ASH[5]);
  return fin(b, (W + 4) / 2, D + tall + 3);
}

/** 商人的白布旗：細桿上垂著褪色白布。 */
function paintBanner(p) {
  const b = new PixelBuffer(28, 60);
  const x0 = 6, ground = 56;
  b.line(x0, ground, x0, 6, WOOD[2], 2);
  b.line(x0, 7, x0 + 16, 8, WOOD[3], 1);
  for (let y = 0; y < 30; y++) {
    const sway = Math.round(Math.sin(y * 0.25 + (p.variant ?? 0)) * 1.5);
    const w = 15 - Math.floor(y / 8);
    for (let x = 0; x < w; x++) b.set(x0 + 1 + x + sway, 9 + y, (x + y) % 9 === 0 ? "#bfb4b0" : y > 26 ? "#cfc4c0" : "#ece4de");
  }
  b.ellipse(x0, ground, 3, 1.5, ASH[3]);
  return fin(b, x0, ground + 1);
}

/** 碎鐘片：彎曲的銅鐘碎片斜插在灰裡。 */
function paintBellShard(p) {
  const W = Math.round(p.w * 16), D = Math.round(p.h * 16);
  const b = new PixelBuffer(W + 8, D + 26);
  const ground = D + 22;
  for (let x = 0; x < W; x++) {
    const k = x / W, top = Math.round(6 + Math.sin(k * Math.PI) * -4 + (hash2(Math.floor(x / 4), 2, p.variant ?? 0) > 0.7 ? 3 : 0));
    for (let y = top; y < ground - 2; y++) {
      const c = BRONZE[1 + tone(k * 2 - 1, (y - top) / (ground - top) * 2 - 1)];
      b.set(4 + x, y, y === top ? BRONZE[5] : hash2(x, y, 7) > 0.95 ? VERDIGRIS[1] : c);
    }
  }
  b.ellipse(4 + W / 2, ground - 2, W / 2 + 2, 3, ASH[4]);
  return fin(b, (W + 8) / 2, ground);
}

/** 鐘柱：木柱頂端伸出短臂，掛著小鐘（風吹時微微傾斜）。 */
function paintBellPost(p) {
  const W = Math.round(p.w * 16);
  const b = new PixelBuffer(W + 16, 64);
  const x0 = Math.round(W / 2) + 4, ground = 60;
  b.rect(x0 - 3, 12, 7, ground - 12, WOOD[2]); b.rect(x0 - 3, 12, 2, ground - 12, WOOD[3]); b.rect(x0 + 2, 12, 2, ground - 12, WOOD[1]);
  b.line(x0, 14, x0 + 10, 12, WOOD[3], 2);
  const bx = x0 + 9, by = 26;
  b.line(bx, 13, bx, by - 8, ASH[2], 1);
  for (let y = -8; y <= 0; y++) { const half = 3 + ((y + 8) / 8) ** 2 * 4; for (let x = -half; x <= half; x++) b.set(bx + x, by + y, BRONZE[1 + tone(x / half, (y + 4) / 5)]); }
  b.ellipse(bx, by + 1, 6, 1.5, "#0a080c");
  b.ellipse(x0, ground, 6, 2, ASH[3]);
  return fin(b, x0, ground + 1);
}

/** 焦黑枯樹（撒點的 tree／bigTree）：裂開的樹幹與斷枝，樹冠在 paintCanopy 畫成光禿枝枒。 */
function paintDeadTrunk(p) {
  const r = p.r ?? 0.8, px = Math.round(r * 16);
  const b = new PixelBuffer(px * 2 + 12, 52);
  const cx = px + 6, ground = 48;
  for (let y = 0; y < 34; y++) {
    const half = Math.max(2, px * 0.45 * (1 - y / 50));
    for (let x = -half; x <= half; x++) b.set(cx + x + Math.sin(y * 0.2 + (p.variant ?? 0)) * 1.2, ground - y, x < -half * 0.3 ? WOOD[0] : x > half * 0.4 ? WOOD[1] : WOOD[2]);
  }
  b.line(cx, ground - 20, cx - px * 0.8, ground - 30, WOOD[1], 2);
  b.line(cx + 1, ground - 26, cx + px * 0.7, ground - 36, WOOD[1], 2);
  b.ellipse(cx, ground, px * 0.8, 3, ASH[2]); // 根部的灰
  return fin(b, cx, ground + 1);
}

/** 灰石（撒點的 rock）：鈍角的灰粉色石片。 */
function paintAshRock(p) {
  const px = Math.round((p.r ?? 0.6) * 16);
  const b = new PixelBuffer(px * 2 + 6, px * 2 + 4);
  const cx = px + 3, cy = px + 2;
  b.ellipse(cx, cy, px * 1.05, px * 0.78, ASH[3], (dx, dy) => {
    const n = hash2(Math.floor(dx * 3), Math.floor(dy * 3), p.variant ?? 0);
    const t = tone(dx, dy, (n - 0.5) * 0.5);
    return [ASH[2], ASH[3], ASH[5], ASH[6]][t];
  });
  b.line(cx - px * 0.5, cy - px * 0.1, cx + px * 0.2, cy + px * 0.3, ASH[1], 1); // 裂縫
  return fin(b, cx, cy + Math.round(px * 0.6));
}

/** 樹冠位置的遮擋物：房內枯樹（size < 34）畫成光禿的枝枒；邊界（size ≥ 34）畫成碎牆殘段與灰堆。 */
function paintDespairCanopy(size, variant = 0) {
  const s = Math.round(size);
  const b = new PixelBuffer(s * 2 + 6, Math.round(s * 1.6) + 6);
  const cx = s + 3, cy = Math.round(s * 0.8) + 3;
  if (size < 34) {
    // 光禿枝枒：從中間往外分岔的細枝
    const branch = (x, y, a, len, depth) => {
      if (depth > 4 || len < 3) return;
      const x2 = x + Math.cos(a) * len, y2 = y + Math.sin(a) * len * 0.7;
      b.line(x, y, x2, y2, depth < 2 ? WOOD[1] : WOOD[0], depth < 1 ? 2 : 1);
      branch(x2, y2, a - 0.5 - hash2(depth, variant) * 0.3, len * 0.68, depth + 1);
      branch(x2, y2, a + 0.45 + hash2(variant, depth) * 0.3, len * 0.62, depth + 1);
    };
    for (let i = 0; i < 4; i++) branch(cx, cy + s * 0.4, -Math.PI / 2 + (i - 1.5) * 0.65, s * 0.42, 0);
    return { buf: b, ax: cx, ay: cy };
  }
  // 邊界：堆疊的碎牆殘段（磚縫、頂面受光的斷口），腳下一小片灰堆；偶有傾倒的鐘架橫樑
  b.ellipse(cx, cy + s * 0.45, s * 0.85, s * 0.2, ASH[1]);
  const blocks = 3 + Math.floor(hash2(variant, 1) * 3);
  for (let i = 0; i < blocks; i++) {
    const w = Math.round(s * (0.45 + hash2(i, variant) * 0.45)), h = Math.round(s * (0.35 + hash2(variant, i + 3) * 0.35));
    const x = Math.round(cx - s * 0.85 + hash2(i, variant + 7) * s * 0.85), y = Math.round(cy - s * 0.35 + hash2(i + 2, variant) * s * 0.45);
    stoneFace(b, x, y, w, h, variant + i, 5);
  }
  if (hash2(variant, 9) > 0.7) { b.line(cx - s * 0.6, cy - s * 0.4, cx + s * 0.5, cy + s * 0.1, WOOD[1], 3); b.line(cx - s * 0.6, cy - s * 0.42, cx + s * 0.5, cy + s * 0.08, WOOD[3], 1); }
  b.outline(OUTLINE);
  return { buf: b, ax: cx, ay: cy };
}

export default {
  painters: {
    despairDisplacer: paintDisplacer, despairDreadBug: paintDreadBug, despairFly: paintFly, despairRat: paintRat, despairArtillery: paintArtillery,
    despairSpawner: paintSpawner, despairPillar: paintPillar, despairEgg: paintEgg, despairAzurak: paintAzurak,
  },
  styled: DESPAIR_STYLED, // 新風格（外觀翻新）：這幾個繪製器會拿到動畫姿勢
  themes: {
    despair: {
      floor: ["#141319", "#1b1a22", "#22202b", "#292836", "#322f3e"], // 牆外與空洞：清楚的深色暗底
      dirt: ["#3a3644", "#463f50", "#4e4657", "#6a5d6a", "#8a7379"], // 乾灰泥 → 灰粉色路面
      litter: ["#8a7379", "#b0908a", "#d3ae9d", "#5e5562"], // 灰屑、鐘片碎粒
      grass: ["#3a3644", "#433d4c", "#302d39"], // 枯草斑
      tufts: [["#3a3440", "#544a54", "#7a6a6e"], ["#40383f", "#5e5058", "#86747a"], ["#332e38", "#4a4250", "#665a64"], ["#5a4c50", "#86707a", "#b8a09a"]], // 草叢＝灰紫枯草（主線補）
      flowers: ["#d3ae9d", "#e8d6cc", "#a89090"], // 灰白的小花
      tiles: false,
      paintCanopy: paintDespairCanopy,
      ambient: "rgb(72,64,82)", ambientBoss: "rgb(62,54,70)", // 偏冷的灰紫環境光
      // 環境（主線補）：灰白塵點、緩慢落灰、沒有光柱；光池偏灰粉；沒有發光菇
      motes: { colors: [[211, 174, 157], [200, 190, 200]], density: 0.5 },
      falling: ["#8a7379", "#d3ae9d", "#5e5562"], fallSpeed: 0.4, fallCount: 9, rays: false,
      sun: { color: [0.85, 0.68, 0.66], intensity: 0.7 }, glow: null,
      props: {
        despairBell: paintGreatBell, despairBellFrame: paintBellFrame, despairWall: paintBrokenWall, despairBanner: paintBanner,
        despairShard: paintBellShard, despairPost: paintBellPost, tree: paintDeadTrunk, bigTree: paintDeadTrunk, rock: paintAshRock,
        ruinWall: paintBrokenWall, ruinPillar: paintBellPost,
      },
    },
  },
};
