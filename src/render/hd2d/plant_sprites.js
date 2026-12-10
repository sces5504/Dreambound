// HD-2D 量測擺件的像素圖（第六輪）：照原型量到的寬、高（1 單位＝16 像素）畫——高樹、矮樹／灌木、草、開花的地被、岩塊、菇，沒分類的照大小畫成通用的植物。
// 呼叫者：measured_props.js（每個原型 × 大小一格，放進立牌的貼圖集）。node 裡可以跑（只用 PixelBuffer）。顏色從區域主題的色盤來（plantPalette），沒給＝暮穗林。
// 規格：全房間視覺包 ART_AND_COMPOSITION.md「簡化素材設計方向」——高樹＝獨立樹幹＋2–4 塊主樹冠、不同原型高矮冠幅要分得開；矮樹基部低、冠幅寬；草與花接地小簇；岩塊上亮下暗。

import { PixelBuffer, hash2, pack } from "../pixel.js";

/** 1 單位幾像素（同其他立牌）。 */
export const PX = 16;

/**
 * 暮穗林的色盤（葉暗 → 亮、暖亮邊、樹皮、外框、花、岩）。其他區域照同一個形狀給（區域主題的 plants）。
 * 選用：style（"conifer"／"bare"）、painter(kind, w, h, seed, pal) → { buf, ax, ay } 或 null（區域自己畫某幾種：kind＝shapeOf 的結果；畫在 w×h 單位以內，不然南邊的規則會拿掉它）。
 */
export const FOREST_PLANTS = Object.freeze({
  leaf: ["#0f1f1a", "#17301f", "#21422a", "#2f5832", "#43703c", "#5f8a47"],
  rim: ["#8a9a52", "#b4b062"],
  bark: ["#1a1412", "#2c211c", "#433229", "#5c4636", "#7a5e48"],
  outline: "#0a0f0c",
  flower: ["#c9a24a", "#d8d0a8", "#a26a8c"],
  rock: ["#24282a", "#383d3e", "#50555a", "#6c7174"],
  cap: ["#5a2a24", "#8a4436", "#b8705a"],
});

/** 同一區不同原型的葉色要分得開（規格：不同原型高矮冠幅與樣子分得開）：照原型 id 的雜湊把葉與亮邊稍微偏暖／偏冷、偏亮／偏暗。 */
export function tintFor(pal, protoId) {
  let h = 0;
  for (let i = 0; i < protoId.length; i++) h = (h * 31 + protoId.charCodeAt(i)) >>> 0;
  const warm = ((h % 7) - 3) * 0.035, light = (((h >> 3) % 5) - 2) * 0.05;
  const shift = (hex) => { const n = parseInt(hex.slice(1), 16), c = [(n >> 16) & 255, (n >> 8) & 255, n & 255]; const f = 1 + light; const o = [c[0] * f * (1 + warm), c[1] * f, c[2] * f * (1 - warm)].map((v) => Math.max(0, Math.min(255, Math.round(v)))); return `#${o.map((v) => v.toString(16).padStart(2, "0")).join("")}`; };
  return { ...pal, leaf: pal.leaf.map(shift), rim: pal.rim.map(shift) };
}

const pick = (pal, i) => pal[Math.max(0, Math.min(pal.length - 1, Math.round(i)))];

/**
 * 畫一個原型：family＝規格包的家族提示；w／h＝世界單位（已乘實例縮放）；seed＝變體；pal＝色盤。
 * 回傳 { buf, ax, ay }（ax／ay＝腳底，基點的中心）。
 */
export function paintPlant(family, w, h, seed, pal = FOREST_PLANTS) {
  const kind = shapeOf(family, w, h), own = pal.painter?.(kind, w, h, seed, pal); // 區域自己的畫法（色盤的 painter：礦潮穴的穴菇與洞窟植物）；回傳 null＝照下面的預設畫法
  if (own) return cropped(THIN.has(kind) ? own : darkEdge(own, pal.outline));
  const res = unpad(paintShape(kind, w, h, seed, pal));
  return cropped(THIN.has(kind) ? res : darkEdge(res, pal.outline)); // 草的葉片只有一像素寬，整片都是外緣：不換外框色（換了整叢變黑）
}
/** 一像素寬的葉片畫成的種類（不套 darkEdge）。 */
const THIN = new Set(["grass", "flower"]);

/**
 * 畫筆用的像素框：四邊各多留 p 格（座標照舊，set／get 自己位移）——葉團、岩塊畫得比算好的框大一點也不會被切成一條直邊，外框描得到一圈。
 * 畫完 unpad 把腳底換成真的像素座標、cropped 切掉透明的邊（貼圖集不變大）。
 */
class PadBuf extends PixelBuffer {
  constructor(w, h) { const p = Math.ceil(Math.max(w, h) * 0.1) + 3; super(w + 2 * p, h + 2 * p); this.p = p; }
  set(x, y, color, alpha) { super.set((x | 0) + this.p, (y | 0) + this.p, color, alpha); }
  get(x, y) { return super.get((x | 0) + this.p, (y | 0) + this.p); }
}
const unpad = (res) => ({ ...res, ax: res.ax + (res.buf.p ?? 0), ay: res.ay + (res.buf.p ?? 0) });

/** 切到不透明像素的範圍（外框外留 0 格；腳底照著位移）。 */
function cropped(res) {
  const b = res.buf, { w, h, data } = b;
  let x0 = w, y0 = h, x1 = -1, y1 = -1;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (data[y * w + x] >>> 24) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  if (x1 < 0) return res;
  y1 = Math.max(y1, res.ay); // 腳底那一行留著（立牌的腳底在格裡）
  const out = new PixelBuffer(x1 - x0 + 1, y1 - y0 + 1);
  for (let y = y0; y <= y1; y++) out.data.set(data.subarray(y * w + x0, y * w + x1 + 1), (y - y0) * out.w);
  return { ...res, buf: out, ax: res.ax - x0, ay: res.ay - y0 };
}

function paintShape(kind, w, h, seed, pal) {
  if (kind === "rock") return paintRock(w, h, seed, pal);
  if (kind === "grass") return paintTuft(w, h, seed, pal, false);
  if (kind === "flower") return paintTuft(w, h, seed, pal, true);
  if (kind === "fungus") return paintFungus(w, h, seed, pal);
  if (kind === "shrub") return paintShrub(w, h, seed, pal);
  if (pal.style === "conifer") return paintConifer(w, h, seed, pal);
  if (pal.style === "bare") return paintBare(w, h, seed, pal);
  return paintTree(w, h, seed, pal, kind === "tall");
}

/** 收尾：外緣（碰到透明或格子外的不透明像素）是亮的就換成外框色——同一個畫風：每一格的外緣是深色外框，亮邊在外框裡面一格。 */
function darkEdge(res, outline) {
  const b = res.buf, { w, h, data } = b, ink = pack(outline);
  const clear = (x, y) => x < 0 || y < 0 || x >= w || y >= h || data[y * w + x] >>> 24 === 0;
  const bright = [];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const v = data[y * w + x];
    if (v >>> 24 === 0 || (v & 255) + ((v >> 8) & 255) + ((v >> 16) & 255) < 150) continue;
    if (clear(x + 1, y) || clear(x - 1, y) || clear(x, y + 1) || clear(x, y - 1)) bright.push(y * w + x);
  }
  for (const i of bright) data[i] = ink;
  return res;
}

/** 針葉樹（霜燧峰、風桅群島、靛痕庭的松；pal.style "conifer"）：一層一層往上收窄的針葉、受光的左緣、亮邊（雪或亮葉）落在每層上緣。 */
function paintConifer(w, h, seed, pal) {
  const W = Math.max(10, Math.round(w * PX * 0.8)) + 4, H = Math.max(16, Math.round(h * PX)) + 4;
  const b = new PadBuf(W, H), cx = W / 2, base = H - 2, top = 2, crownBot = base - Math.max(3, Math.round((H - 4) * 0.12));
  for (let y = crownBot - 2; y <= base; y++) { const half = Math.max(1, W * 0.05) + (y > base - 3 ? 1 : 0); for (let x = Math.round(cx - half); x <= Math.round(cx + half); x++) b.set(x, y, pick(pal.bark, x < cx ? 3 : 1)); }
  const tiers = Math.max(3, Math.round((crownBot - top) / 9));
  for (let t = tiers - 1; t >= 0; t--) { // 下面的層先畫
    const y0 = top + ((crownBot - top) * t) / tiers, y1 = top + ((crownBot - top) * (t + 1.35)) / tiers;
    const halfBot = ((W - 4) / 2) * (0.35 + 0.65 * ((t + 1) / tiers)) * (0.9 + hash2(seed, t, 31) * 0.15);
    for (let y = Math.round(y0); y <= Math.min(crownBot, Math.round(y1)); y++) {
      const k = (y - y0) / Math.max(1, y1 - y0), half = halfBot * k;
      for (let x = Math.round(cx - half); x <= Math.round(cx + half); x++) {
        const u = (x - cx) / Math.max(1, half), jag = hash2(x >> 1, y, 33 + seed) - 0.5;
        if (Math.abs(u) > 0.92 + jag * 0.2 && k > 0.4) continue; // 鋸齒的邊
        const light = -u * 0.6 - k * 0.5 + jag * 0.5 + 0.3;
        b.set(x, y, light > 0.55 ? pal.leaf[5] : light > 0.2 ? pal.leaf[4] : light > -0.15 ? pal.leaf[3] : light > -0.5 ? pal.leaf[2] : pal.leaf[1]);
      }
    }
    for (let x = Math.round(cx - halfBot * 0.55); x <= Math.round(cx + halfBot * 0.2); x++) if (hash2(x, t, 35 + seed) > 0.35) b.set(x, Math.round(y0 + (y1 - y0) * (0.25 + Math.abs(x - cx) / Math.max(1, halfBot) * 0.75)), pick(pal.rim, hash2(t, x, 36) * 2)); // 層的上緣的亮邊（雪、亮葉）
  }
  b.outline(pal.outline);
  return { buf: b, ax: Math.round(cx), ay: base };
}

/** 枯樹（熔脊的焦樹、寂鐘原的灰枯樹；pal.style "bare"）：分叉的樹幹與枝、枝梢幾點殘葉。 */
function paintBare(w, h, seed, pal) {
  const W = Math.max(10, Math.round(w * PX * 0.9)) + 4, H = Math.max(14, Math.round(h * PX)) + 4;
  const b = new PadBuf(W, H), cx = W / 2, base = H - 2;
  const trunkTop = base - (H - 4) * 0.45, half0 = Math.max(1.5, W * 0.06);
  for (let y = Math.round(trunkTop); y <= base; y++) { const k = (base - y) / (base - trunkTop), half = half0 * (1 - k * 0.4) + (y > base - 3 ? 1.2 : 0); for (let x = Math.round(cx - half); x <= Math.round(cx + half); x++) b.set(x, y, pick(pal.bark, (x - (cx - half)) / (2 * half) < 0.4 ? 3 : 1)); }
  const branch = (x, y, a, len, wdt, depth) => {
    const x1 = x + Math.cos(a) * len, y1 = y + Math.sin(a) * len;
    b.line(x, y, x1, y1, pick(pal.bark, 2 + (Math.cos(a) < 0 ? 1 : 0)), Math.max(1, wdt));
    if (depth <= 0 || len < 4) { if (hash2(Math.round(x1), Math.round(y1), 41 + seed) > 0.5) b.set(x1, y1, pick(pal.leaf, 3 + hash2(depth, seed, 42) * 2)); return; }
    const n = 2 + (hash2(Math.round(x1), depth, 43 + seed) > 0.6 ? 1 : 0);
    for (let i = 0; i < n; i++) branch(x1, y1, a + (i - (n - 1) / 2) * 0.55 + (hash2(i, depth, 44 + seed) - 0.5) * 0.4, len * (0.62 + hash2(depth, i, 45) * 0.15), wdt * 0.65, depth - 1);
  };
  const reach = Math.min((H - 4) * 0.55, (W - 4) * 0.55);
  branch(cx, trunkTop, -Math.PI / 2 + (hash2(seed, 1, 46) - 0.5) * 0.3, reach * 0.45, half0 * 1.4, 3);
  b.outline(pal.outline);
  return { buf: b, ax: Math.round(cx), ay: base };
}

/** 家族＋大小 → 畫法（沒分類的照大小：高過 2.5 單位當樹、其他當灌木）。 */
export function shapeOf(family, w, h) {
  if (family === "rock") return "rock";
  if (family === "fungus") return "fungus";
  if (family === "grass") return "grass";
  if (family === "flowering_ground_plant") return h < 0.6 ? "flower" : "shrub";
  if (family === "shrub") return "shrub";
  if (family === "tree" || h > 2.5) return h / Math.max(0.5, w) > 1.7 ? "tall" : "tree";
  return h < 0.7 ? "grass" : "shrub";
}

/** 樹：獨立的樹幹＋2–4 塊主樹冠（各自幾團葉簇）。tall＝高瘦（樹冠在上半，樹幹露出比較多）。 */
function paintTree(w, h, seed, pal, tall) {
  const W = Math.max(12, Math.round(w * PX)) + 4, H = Math.max(16, Math.round(h * PX)) + 4;
  const b = new PadBuf(W, H), cx = W / 2, base = H - 2;
  const canopyH = Math.round((H - 4) * (tall ? 0.62 : 0.72)), canopyTop = 2, canopyBot = canopyTop + canopyH;
  const trunkHalf = Math.max(1.5, Math.min(W * 0.09, 1.2 + w * 0.5)), lean = (hash2(seed, 2, 81) - 0.5) * W * 0.06;
  const mid = (y) => cx + lean * ((base - y) / Math.max(1, base - canopyTop));
  for (let y = Math.round(canopyBot - canopyH * 0.35); y <= base; y++) { // 樹幹（樹冠下半也畫，葉縫看得到）
    const root = y > base - 4 ? (y - (base - 4)) * 0.9 : 0, half = trunkHalf + root, m = mid(y);
    for (let x = Math.round(m - half); x <= Math.round(m + half); x++) {
      const u = (x - (m - half)) / (half * 2 || 1);
      let t = u < 0.25 ? 4 : u < 0.55 ? 3 : u < 0.85 ? 2 : 1;
      if ((Math.round(u * 5 * half) + Math.round(y * 0.5)) % 5 === 0 && half > 2) t -= 1;
      b.set(x, y, pick(pal.bark, t));
    }
  }
  const masses = 2 + Math.floor(hash2(seed, 4, 71) * 3); // 2–4 塊主樹冠
  const cw = (W - 4) / 2, ch = canopyH / 2, ccy = canopyTop + ch;
  const blobs = [];
  for (let m = 0; m < masses; m++) {
    const t = masses === 1 ? 0.5 : m / (masses - 1);
    const mx = cx + (t - 0.5) * cw * (tall ? 0.5 : 0.9) + (hash2(seed, m, 72) - 0.5) * cw * 0.25;
    const my = ccy + (tall ? (t - 0.5) * ch * 0.9 : (hash2(m, seed, 73) - 0.3) * ch * 0.5);
    const mr = (tall ? cw * 0.85 : cw * (0.55 + hash2(seed, m, 74) * 0.2));
    const n = 4 + Math.floor(mr / 6);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + hash2(i, m + seed, 75), d = mr * (0.25 + hash2(seed + m, i, 76) * 0.35);
      blobs.push({ x: mx + Math.cos(a) * d, y: my + Math.sin(a) * d * 0.75, r: mr * (0.42 + hash2(i, m, 77 + seed) * 0.18) });
    }
    blobs.push({ x: mx, y: my - mr * 0.2, r: mr * 0.55 });
  }
  // 樹冠不超出量到的框：每團夾在框裡
  for (const c of blobs) { c.r = Math.min(c.r, cw * 0.7); c.x = Math.min(W - 2 - c.r * 0.9, Math.max(2 + c.r * 0.9, c.x)); c.y = Math.min(canopyBot - c.r * 0.6, Math.max(canopyTop + c.r * 0.7, c.y)); }
  leafBlobs(b, blobs, seed, pal, ccy, ch);
  b.outline(pal.outline);
  return { buf: b, ax: Math.round(cx), ay: base };
}

/** 一群葉簇（後面的先畫）：小片葉子的紋理照受光方向分五階、左上的暖亮邊、下緣的暗縫。 */
function leafBlobs(b, blobs, seed, pal, ccy, ch) {
  blobs.sort((p, q) => p.y - q.y || p.x - q.x);
  blobs.forEach((c, ci) => {
    const back = c.y < ccy - ch * 0.25 ? 0 : 0.15;
    b.ellipse(c.x, c.y, c.r, c.r * 0.82, pal.leaf[2], (dx, dy) => {
      const px = Math.floor(c.x + dx * c.r), py = Math.floor(c.y + dy * c.r * 0.82);
      const leaf = hash2(px >> 1, (py + (px >> 2)) >> 1, 95 + ci + seed) - 0.5;
      const light = -dx * 0.45 - dy * 0.75 + leaf * 0.55 + back;
      if (dx * dx + dy * dy > 0.62 && light > 0.55) return hash2(px, py, 96) > 0.45 ? pal.rim[1] : pal.rim[0];
      return light > 0.6 ? pal.leaf[5] : light > 0.25 ? pal.leaf[4] : light > -0.15 ? pal.leaf[3] : light > -0.6 ? pal.leaf[2] : pal.leaf[1];
    });
    for (let k = -3; k <= 3; k++) { const a = Math.PI / 2 + k * 0.16; b.set(c.x + Math.cos(a) * c.r * 0.97, c.y + Math.sin(a) * c.r * 0.8, pal.leaf[1]); }
  });
}

/** 矮樹／灌木：基部低、冠幅寬，1–3 團葉塊貼著地。 */
function paintShrub(w, h, seed, pal) {
  const W = Math.max(8, Math.round(w * PX)) + 4, H = Math.max(6, Math.round(h * PX)) + 4;
  const b = new PadBuf(W, H), cx = W / 2, base = H - 2;
  const n = 1 + Math.floor(hash2(seed, 1, 61) * 3), blobs = [];
  for (let i = 0; i < n; i++) {
    const t = n === 1 ? 0.5 : i / (n - 1), r = Math.min((W - 4) / (n + 0.6), (H - 3) * 0.62);
    blobs.push({ x: cx + (t - 0.5) * (W - 4 - r * 1.6), y: base - r * 0.75 - hash2(i, seed, 62) * r * 0.25, r });
  }
  leafBlobs(b, blobs, seed, pal, base - H * 0.5, H * 0.5);
  b.outline(pal.outline);
  return { buf: b, ax: Math.round(cx), ay: base };
}

/** 草（flower＝開花的地被：葉之間幾個色點）：幾簇往外散開的葉片，根部暗、葉尖亮；大的一片是好幾簇錯開，不是一排平行的直線。 */
function paintTuft(w, h, seed, pal, flower) {
  const W = Math.max(5, Math.round(w * PX)) + 2, H = Math.max(5, Math.round(h * PX)) + 2;
  const b = new PadBuf(W, H), base = H - 1;
  const clumps = Math.max(1, Math.round(W / 9)), tipC = pal.rim?.[0];
  for (let c = 0; c < clumps; c++) {
    const cx = (c + 0.5 + (hash2(seed, c, 55) - 0.5) * 0.6) * (W / clumps), cy = base - Math.round(hash2(c, seed, 56) * Math.min(3, H * 0.15));
    const reach = (H - 2) * (0.55 + 0.45 * hash2(seed, c, 57)), blades = 4 + Math.floor(hash2(c, seed, 58) * 4);
    for (let i = 0; i < blades; i++) {
      const a = ((i + 0.5) / blades - 0.5) * 1.9 + (hash2(seed + c, i, 59) - 0.5) * 0.35; // 往外散開的角度（0＝直立）
      const len = reach * (0.55 + 0.45 * hash2(i, seed + c, 60) * (1 - Math.abs(a) * 0.3));
      const steps = Math.max(2, Math.round(len));
      for (let k = 0; k <= steps; k++) {
        const t = k / steps, bend = a * (0.35 + t * 0.9); // 越往上越彎
        const x = cx + Math.sin(bend) * len * t, y = cy - Math.cos(bend * 0.8) * len * t;
        b.set(x, y, t > 0.82 && tipC ? tipC : pick(pal.leaf, 1 + t * 4));
      }
      if (flower && hash2(seed + c, i, 53) > 0.5) b.set(cx + Math.sin(a * 1.25) * len, cy - Math.cos(a) * len, pick(pal.flower, hash2(i, seed, 54) * 3));
    }
  }
  return { buf: b, ax: Math.round(W / 2), ay: base };
}

/** 岩塊：讀得出的破面、上亮下暗，剪影照大小不同。 */
function paintRock(w, h, seed, pal) {
  const W = Math.max(8, Math.round(w * PX)) + 2, H = Math.max(6, Math.round(Math.max(h, w * 0.5) * PX)) + 2;
  const b = new PadBuf(W, H), cx = W / 2, base = H - 1, rx = (W - 2) / 2, ry = (H - 2) / 2;
  b.ellipse(cx, base - ry, rx, ry, pal.rock[1], (dx, dy) => {
    const facet = Math.floor((dx + 1.2) * 2.2 + hash2(Math.floor((dx + 2) * 3), Math.floor((dy + 2) * 3), 41 + seed) * 1.4);
    const light = -dy * 0.9 - dx * 0.35 + (facet % 2) * 0.2;
    return light > 0.5 ? pal.rock[3] : light > 0.05 ? pal.rock[2] : light > -0.45 ? pal.rock[1] : pal.rock[0];
  });
  b.outline(pal.outline);
  return { buf: b, ax: Math.round(cx), ay: base };
}

/** 菇：柄＋傘。 */
function paintFungus(w, h, seed, pal) {
  const W = Math.max(6, Math.round(w * PX)) + 2, H = Math.max(6, Math.round(h * PX)) + 2;
  const b = new PadBuf(W, H), cx = W / 2, base = H - 1, capR = (W - 2) / 2;
  for (let y = Math.round(base - H * 0.55); y <= base; y++) for (let x = Math.round(cx - 1); x <= Math.round(cx + 1); x++) b.set(x, y, pal.flower[1]);
  b.ellipse(cx, base - H * 0.6, capR, Math.max(2, H * 0.25), pal.cap[1], (dx, dy) => (dy < -0.2 ? pal.cap[2] : dy > 0.4 ? pal.cap[0] : pal.cap[1]));
  b.outline(pal.outline);
  return { buf: b, ax: Math.round(cx), ay: base };
}
