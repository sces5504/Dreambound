// 寂鐘原（Zone_Despair，主題 "despair"）HD-2D 景物立牌的像素圖（#44；2026-12-09 照 #60／#63 的新做法重畫，不再借共用的岩石畫法）：
//   石頭：風化的灰岩（paintAshBoulder：幾個粗的切面、頂面一片灰粉的風化色塊、一道裂）、切片岩（paintShard：幾片斜立的厚岩板，切面一層層、頂上的斷口受光）；
//   廢墟：斷柱（paintRuinColumn：柱礎、一節節的鼓石、淺的凹槽、斷口的頂面）、拱（paintArch：大塊方石的墩柱、托石、放射縫的拱石、拱頂之前斷掉）；
//   寂鐘原自己的植物：灰枯樹（paintAshenTree：扭轉的灰白樹幹、樹洞、往下垂的細枝，樹皮上幾片灰粉的地衣——跟熔脊挺直的焦黑枯樹不同）、
//   灰粉的枯灌木（paintAshShrub：一叢放射的細枝、枝頭乾掉的灰粉葉與穗）、荊棘（paintBramble：幾條拱起又垂下的帶刺黑藤、零星乾掉的花苞）；
//   骨質尖塔（paintSpire：彎的骨刺、一節一節、尖端亮）、灰屑（paintAshChip：地面小物）。
//   植物的顏色只用寂鐘原的色盤（灰紫、灰粉、褪色的米灰），沒有綠色。
// 呼叫者：zone_despair_scene.js（照擺放資料或補滿時挑一格）。node 裡可以跑（只用 PixelBuffer）。
// 色盤照規格 portable/art/zone_briefs.json 的 zone.0007：#292836 #4E4657 #8A7379 #D3AE9D；補充包 HD2D_ART_GUIDE「荒域：破碎石台、斷牆、粗岩與風化色塊；景物輪廓保持簡單」。
// 畫法：1 單位＝16 像素、深色外框、左上受光。每個函式回傳 { buf, ax, ay }（ax／ay＝腳底）；w、h＝格的像素。

import { PixelBuffer, hash2 } from "../pixel.js";
import { OUTLINE, ASH, BRONZE, WOOD } from "./zone_despair_props.js";

/** 灰岩（暗 → 亮）：大石、切片岩。 */
const STONE = ["#1f1d27", "#2c2a37", "#3d3948", "#524a5c", "#6c6070", "#8a7a86", "#a8949a"];
/** 風化的灰粉色塊（規格「風化色塊」；#8A7379 → #D3AE9D）。 */
const WEATHER = ["#6e5a62", "#8a7379", "#ad9089", "#c9a796"];
/** 廢墟的石材：比灰岩亮一階、偏灰粉。 */
const RUIN = ["#26222d", "#3a3442", "#544a58", "#6e6068", "#8c7a7e", "#ab9590", "#c8ae9f"];
/** 灰枯樹的樹皮：褪成灰白的木頭（暗 → 亮）。 */
const BARK = ["#1c1820", "#302a33", "#4a414a", "#655a62", "#857780", "#a6969a"];
/** 骨（骨質尖塔）：褪色的米灰；JOINT＝節的暗紅灰。 */
const BONE = ["#2e2a2c", "#4e4646", "#77696a", "#a08e88", "#c8b4a6", "#e2d2c4"];
const JOINT = "#5a3a3e";
/** 枯灌木與荊棘的乾葉、花苞：灰粉（不飽和）。 */
const DRY = ["#4a3c44", "#6e5a62", "#8e7478", "#b0908a", "#ccae9e"];

const at = (pal, i) => pal[Math.max(0, Math.min(pal.length - 1, Math.round(i)))];
const fin = (b, ax, ay) => { b.outline(OUTLINE); return { buf: b, ax, ay }; };

/**
 * 風化的灰岩（規格包的小 Rock8A、碎岩、補滿；大的壓進地形）：低矮有稜角的輪廓（上半圈 9 個頂點、底邊平）、
 * 一條起伏的稜線分開頂面與正面；正面再分受光（左）與背光（右）兩個切面；頂面一片灰粉的風化色塊、一道斜裂。
 */
export function paintAshBoulder(w, h, variant) {
  const b = new PixelBuffer(w + 2, h + 2), x0 = 1, y0 = 1, cx = x0 + w / 2, n = 9, pts = [];
  for (let i = 0; i < n; i++) {
    const a = Math.PI + (i / (n - 1)) * Math.PI, ca = Math.cos(a), sa = Math.sin(a);
    const r = 1 / Math.pow(Math.abs(ca) ** 2.6 + Math.abs(sa) ** 2.6, 1 / 2.6), j = i === 0 || i === n - 1 ? 1 : 0.8 + hash2(i, variant, 31) * 0.2;
    pts.push([cx + ca * r * (w / 2) * j, y0 + h - 1 + sa * r * (h - 1) * (i === 0 || i === n - 1 ? 0.15 : j)]);
  }
  pts.push([x0 + w - 1, y0 + h], [x0, y0 + h]);
  const ridge = (x) => y0 + h * (0.38 + 0.07 * Math.sin((x - x0) * 0.17 + variant * 2.1)) + (hash2(x >> 2, 3, variant) - 0.5) * 1.4;
  const split = cx + (hash2(variant, 4, 31) - 0.3) * w * 0.28;
  const patch = { x: cx + (hash2(variant, 5, 31) - 0.6) * w * 0.4, r: w * (0.16 + hash2(variant, 6, 31) * 0.1) };
  b.polygon(pts, STONE[3], (x, y) => {
    const fine = hash2(x, y, variant + 7);
    if (y < ridge(x)) { // 頂面：亮，一片風化色塊
      const d = Math.hypot((x - patch.x) / patch.r, (y - (y0 + h * 0.22)) / (h * 0.16 + 1));
      if (d < 1 + (fine - 0.5) * 0.5) return d < 0.55 ? WEATHER[3] : WEATHER[2];
      return fine > 0.9 ? STONE[4] : hash2(x >> 2, y >> 1, variant) > 0.6 ? STONE[6] : STONE[5];
    }
    const lit = x < split + (y - ridge(x)) * 0.4;
    let t = lit ? 4 : 2;
    if (hash2(x >> 1, y >> 2, variant + 8) > 0.86) t -= 1; // 粗糙的小坑
    if (lit && fine > 0.95) return WEATHER[1];
    if (y > y0 + h - 3) t = Math.min(t, 1);
    return at(STONE, t);
  });
  for (let x = x0 + 1; x < x0 + w - 1; x++) { const y = Math.round(ridge(x)); if (b.get(x, y) && b.get(x, y - 1)) b.set(x, y, x < split ? STONE[6] : STONE[4]); } // 稜線受光
  if (h >= 12) { // 一道斜裂（從稜線往下）
    let x = cx + (hash2(variant, 9, 31) - 0.5) * w * 0.3, y = ridge(Math.round(x)) + 1;
    for (let i = 0; i < h * 0.45; i++, y++) { if (b.get(Math.round(x), Math.round(y))) b.set(Math.round(x), Math.round(y), STONE[0]); x += hash2(i, variant, 32) > 0.55 ? 1 : 0; }
  }
  return fin(b, Math.round(cx), y0 + h);
}

/**
 * 切片岩（SlicedRocks、補滿的高岩片）：2–4 片斜立的岩刃擠在一起（高的在後），每片是一個斜的長四邊形：左面受光（從稜往外三階漸暗）、右面背光，
 * 頂上斜的斷口最亮；表面只有零星幾道順著岩刃斜下去的裂（不是一排排的橫縫）。variant ≥ 3 是高的（架子上用，比較瘦）。
 */
export function paintShard(w, h, variant) {
  const b = new PixelBuffer(w + 2, h + 2), base = h;
  const n = Math.max(2, Math.min(4, Math.round(w / 12)));
  const slabs = Array.from({ length: n }, (_, i) => {
    const sw = Math.max(7, Math.round((w / n) * (1.2 + hash2(i, variant, 41) * 0.4)));
    const sh = Math.round((h - 1) * (i === Math.floor(n / 2) ? 1 : 0.45 + hash2(variant, i, 42) * 0.4));
    const x = Math.round(1 + (w - sw) * (i / (n - 1)));
    return { x, sw, sh, lean: (hash2(i, variant, 43) - 0.35) * sw * 0.7, i };
  }).sort((a, c) => c.sh - a.sh);
  for (const s of slabs) {
    const X = (v) => Math.max(1, Math.min(w, v)), top = Math.max(1, base - s.sh);
    const peakL = hash2(s.i, variant, 44) > 0.5, cut = s.sh * (0.12 + hash2(variant, s.i, 47) * 0.12); // 斷口往哪邊斜、斜多少
    const tl = [X(s.x + s.lean), top + (peakL ? 0 : cut)], tr = [X(s.x + s.sw * 0.85 + s.lean), top + (peakL ? cut : 0)];
    const bl = [X(s.x), base], br = [X(s.x + s.sw), base];
    const ridgeAt = (y) => { const k = (y - top) / Math.max(1, s.sh); return tl[0] + (bl[0] - tl[0]) * k + s.sw * (0.4 + 0.05 * k); }; // 受光面與側面的稜（順著岩刃）
    const topAt = (x) => tl[1] + ((tr[1] - tl[1]) * (x - tl[0])) / Math.max(1, tr[0] - tl[0]);
    const cracks = [0, 1].filter((c) => hash2(c, s.i, variant + 48) > 0.35).map((c) => ({ u: 0.15 + hash2(c, s.i, variant + 49) * 0.7, y0: 0.2 + hash2(s.i, c, variant + 50) * 0.4, len: 0.25 + hash2(c, variant, s.i + 51) * 0.3 }));
    b.polygon([bl, tl, tr, br], STONE[3], (x, y) => {
      const rel = y - topAt(x), ridge = ridgeAt(y), lit = x < ridge;
      if (rel < 2.4) return lit ? STONE[6] : STONE[4]; // 斷口的頂面
      const k = (y - top) / Math.max(1, s.sh), left = tl[0] + (bl[0] - tl[0]) * k, right = tr[0] + (br[0] - tr[0]) * k;
      const u = lit ? (x - left) / Math.max(1, ridge - left) : (x - ridge) / Math.max(1, right - ridge);
      let t = lit ? (u > 0.75 ? 5 : u > 0.3 ? 4 : 3) : (u < 0.3 ? 2 : 1);
      for (const c of cracks) { // 順著岩刃斜下去的裂
        const cu = lit ? c.u : 1 - c.u, ck = (k - c.y0) / c.len;
        if (ck >= 0 && ck <= 1 && Math.abs(u - (cu + ck * 0.12)) < 0.6 / Math.max(3, ridge - left)) t = 1;
      }
      if (Math.abs(x - ridge) < 0.7) t = 5; // 稜受光
      if (lit && hash2(x, y, variant + s.i) > 0.94) return WEATHER[1];
      if (y > base - 2) t = Math.min(t, 1);
      return at(STONE, t);
    });
  }
  for (let i = 0; i < Math.max(2, w / 7); i++) { const x = Math.round(2 + hash2(i, variant, 46) * (w - 2)); b.set(x, base, STONE[3]); b.set(x + 1, base, STONE[1]); }
  return fin(b, Math.round(1 + w / 2), base + 1);
}

/**
 * 斷柱（Column_Broken、補滿）：柱礎（兩層）、一節一節的鼓石（每 9–12 像素一道接縫，接縫下緣受光）、淺的凹槽、明暗四階（左亮右暗）；
 * 上端斷掉：參差的斷口＋看得到的一小片頂面，腳下幾塊碎石。
 */
export function paintRuinColumn(w, h, variant) {
  const b = new PixelBuffer(w + 4, h + 2), cx = 2 + w / 2, base = h, shaftHalf = Math.max(2.5, w * 0.34), plinth = Math.max(3, Math.round(w * 0.3));
  const drum = 9 + Math.floor(hash2(variant, 1, 51) * 4);
  const cut = (x) => Math.round(h * 0.03 + hash2(x >> 1, variant, 52) * h * 0.09);
  for (let x = Math.floor(cx - shaftHalf); x <= Math.ceil(cx + shaftHalf); x++) {
    const u = (x + 0.5 - (cx - shaftHalf)) / (shaftHalf * 2), top = 1 + cut(x);
    const t0 = u < 0.22 ? 5 : u < 0.5 ? 4 : u < 0.78 ? 3 : 2, flute = Math.round(u * 6) !== Math.round(u * 6 + 0.17); // 凹槽的暗線
    for (let y = top; y < base - plinth; y++) {
      const joint = (base - plinth - y) % drum === 0, below = (base - plinth - y) % drum === drum - 1;
      let t = t0;
      if (flute && y > top + 2) t -= 1;
      if (joint) t = 1; else if (below) t += 1;
      if (y < top + 2) t = u < 0.6 ? 6 : 4; // 斷口的頂面
      b.set(x, y, hash2(x, y >> 1, variant) > 0.95 ? WEATHER[1] : at(RUIN, t));
    }
  }
  for (let s = 0; s < 2; s++) { // 柱礎：下面寬、上面窄一點
    const half = shaftHalf + (s === 0 ? 2.5 : 1.5), y1 = base - (s === 0 ? 0 : Math.ceil(plinth / 2)), y0 = y1 - Math.ceil(plinth / 2);
    for (let x = Math.floor(cx - half); x <= Math.ceil(cx + half); x++) {
      const u = (x + 0.5 - (cx - half)) / (half * 2);
      for (let y = y0; y < y1; y++) b.set(x, y, y === y0 ? RUIN[5] : u < 0.3 ? RUIN[4] : u < 0.7 ? RUIN[3] : RUIN[1]);
    }
  }
  for (let i = 0; i < 3; i++) { const x = Math.round(cx + (hash2(i, variant, 53) - 0.5) * (w + 2)), y = base - 1; b.rect(x, y, 2, 2, RUIN[3]); b.set(x, y, RUIN[5]); } // 腳下的碎石
  return fin(b, Math.round(cx), base + 1);
}

/**
 * 拱（Arch_Flying＝飛拱的殘段；Arch_xx_Broken＝斷掉的高拱）：大塊方石砌的墩柱（每層 7–9 像素、上下錯開）、柱頂的托石，
 * 拱從托石往旁邊彎上去：一塊塊放射縫的拱石（深淺錯開、外緣受光），在拱頂之前斷掉（斷口參差）。tall＝高拱。variant 決定往哪邊彎、斷在哪。
 */
export function paintArch(w, h, variant, tall = false) {
  const b = new PixelBuffer(w + 2, h + 2), right = hash2(variant, 1, 61) > 0.5, base = h;
  const pierW = Math.max(6, Math.round(w * (tall ? 0.34 : 0.32))), thick = Math.max(5, Math.round(pierW * 0.9));
  const spring = Math.round(h * (tall ? 0.42 : 0.5));
  const px = right ? 1 : 1 + w - pierW, course = 11 + Math.floor(hash2(variant, 3, 61) * 4);
  for (let y = spring; y < base; y++) { // 墩柱：大塊方石
    const row = Math.floor((base - y) / course), ry = (base - y) % course, off = row % 2 ? Math.round(pierW * 0.5) : 0;
    for (let x = 0; x < pierW; x++) {
      const u = x / pierW, seamX = (x + off) % pierW === 0 && x > 0, seamY = ry === course - 1;
      let t = u < 0.2 ? 5 : u < 0.6 ? 4 : u < 0.85 ? 3 : 2;
      if (seamY || seamX) t = 1; else if (ry === course - 2) t = Math.min(6, t + 1);
      if (hash2(px + x, y >> 1, variant) > 0.95) t -= 1;
      b.set(px + x, 1 + y, y >= base - 1 ? RUIN[0] : at(RUIN, t));
    }
  }
  for (let x = -1; x <= pierW; x++) for (let y = spring - 3; y < spring; y++) b.set(px + x, 1 + y, y === spring - 3 ? RUIN[6] : y === spring - 1 ? RUIN[2] : RUIN[4]); // 托石
  const rx = w - 1, ry = spring - 3, cx = right ? px + rx : px + pierW - 1 - rx, cy = 1 + spring - 3;
  const end = 0.3 + hash2(variant, 2, 61) * 0.14, blocks = 6;
  for (let t = 0; t <= end; t += 0.0015) {
    const a = Math.PI * (1 - t), ca = right ? Math.cos(a) : -Math.cos(a);
    const blk = Math.floor(t / (0.5 / blocks)), seam = t - blk * (0.5 / blocks) < 0.006, odd = blk % 2 === 1;
    const k1 = t > end - 0.035 ? Math.round(thick * (0.25 + hash2(Math.round(t * 500), variant, 62) * 0.75)) : thick;
    for (let k = 0; k < k1; k++) {
      const x = Math.round(cx + ca * (rx - k)), y = Math.round(cy - Math.sin(a) * (ry - k));
      if (x < 1 || x > w || y < 1 || y > h) continue;
      const tone = seam ? 1 : k === 0 ? 6 : k >= thick - 1 ? 1 : k < thick * 0.45 ? (odd ? 4 : 5) : (odd ? 3 : 4);
      b.set(x, y, at(RUIN, tone));
    }
  }
  return fin(b, Math.round(1 + w / 2), base + 1);
}

/**
 * 灰枯樹（寂鐘原自己的樹；補滿與架子上的高樹）：從張開的根扭轉往上的灰白樹幹（樹皮一條條斜的紋、受光的左緣、一個深色的樹洞），
 * 上面分成 2–3 根往兩邊伸、末端往下垂的細枝（像垂下的鐘繩）；樹皮上幾片灰粉的地衣。w、h＝格的像素。
 */
export function paintAshenTree(w, h, variant) {
  const b = new PixelBuffer(w + 2, h + 2), base = h, cx = 1 + w / 2;
  const tw = Math.max(2.5, w * 0.075), fork = Math.round(base - h * (0.45 + hash2(variant, 1, 71) * 0.12));
  const lean = (hash2(variant, 2, 71) - 0.5) * w * 0.18, clampX = (x) => Math.max(2, Math.min(w - 1, x));
  const spine = (y) => cx + lean * Math.pow((base - y) / Math.max(1, base - fork), 1.5) + Math.sin(y * 0.18 + variant) * 0.8; // 樹幹的中線（扭一點）
  const limbs = [];
  const branch = (x, y, ang, len, width, depth) => { // ang：往上為 π/2；細枝的末端往下垂
    let px = x, py = y, a = ang;
    const steps = Math.max(3, Math.round(len / 3));
    for (let s = 0; s < steps; s++) {
      const droop = depth === 0 ? 0.13 : 0.05; // 最細的枝往下彎
      a += (Math.cos(a) > 0 ? -droop : droop) * (s / steps) + (hash2(s, depth + variant, 72) - 0.5) * 0.25;
      const nx = clampX(px + Math.cos(a) * (len / steps)), ny = Math.max(2, Math.min(base - 3, py - Math.sin(a) * (len / steps)));
      limbs.push([px, py, nx, ny, Math.max(1, width * (1 - (s / steps) * 0.5))]);
      if (depth > 0 && s === Math.floor(steps * 0.6)) branch(nx, ny, a + (hash2(variant, s + depth, 73) > 0.5 ? 0.6 : -0.6), len * 0.55, Math.max(1, width * 0.6), depth - 1);
      px = nx; py = ny;
    }
    if (depth > 0) branch(px, py, a + (Math.cos(a) > 0 ? -0.35 : 0.35), len * 0.6, Math.max(1, width * 0.55), depth - 1);
  };
  const arms = 2 + (hash2(variant, 3, 71) > 0.5 ? 1 : 0);
  for (let i = 0; i < arms; i++) {
    const side = i === 2 ? (hash2(variant, 4, 71) > 0.5 ? 1 : -1) : i === 0 ? -1 : 1, y0 = fork + (i === 2 ? Math.round((base - fork) * 0.25) : 0);
    branch(spine(y0), y0, Math.PI / 2 - side * (0.75 + hash2(i, variant, 74) * 0.35), Math.min(w * 0.42, h * 0.36) * (0.8 + hash2(variant, i, 75) * 0.25), Math.max(1.5, tw * 0.7), 2);
  }
  limbs.push([spine(fork), fork + 2, spine(fork) + (hash2(variant, 9, 71) - 0.5) * tw * 2, Math.max(2, fork - h * 0.2), tw * 0.7]); // 主幹往上斷掉的那一截
  for (const [x1, y1, x2, y2, wd] of limbs) {
    b.line(x1, y1, x2, y2, wd > 1.6 ? BARK[3] : BARK[2], wd);
    if (wd > 1.6) b.line(x1 - wd / 2 + 0.5, y1 - 0.5, x2 - wd / 2 + 0.5, y2 - 0.5, BARK[5], 1); // 受光的上緣
  }
  for (let y = fork; y <= base; y++) { // 樹幹：根部張開、斜的樹皮紋（扭轉）、受光的左緣
    const k = (y - fork) / Math.max(1, base - fork), root = y > base - 5 ? (y - (base - 5)) * 1.2 : 0;
    const half = tw * (0.7 + k * 0.4) + root, mid = spine(y);
    for (let x = Math.round(mid - half); x <= Math.round(mid + half); x++) {
      const u = (x - (mid - half)) / (half * 2 || 1), streak = (Math.round(u * 5 * half) + Math.round(y * 0.5)) % 4 === 0;
      let t = u < 0.25 ? 5 : u < 0.6 ? 4 : u < 0.85 ? 3 : 2;
      if (streak && half > 2) t -= 1;
      b.set(x, y, at(BARK, t));
    }
  }
  const hy = Math.round(fork + (base - fork) * (0.35 + hash2(variant, 5, 71) * 0.2)), hx = Math.round(spine(hy) + tw * 0.15); // 樹洞
  b.ellipse(hx, hy, Math.max(1, tw * 0.45), Math.max(1.5, tw * 0.75), BARK[0]);
  b.set(hx - 1, hy - Math.round(tw * 0.7), BARK[5]);
  for (let i = 0; i < 4; i++) { // 地衣：樹幹上幾小片灰粉
    const y = Math.round(fork + (base - fork) * hash2(i, variant, 76)), x = Math.round(spine(y) - tw * 0.4 + hash2(variant, i, 77) * tw * 0.6);
    if (b.get(x, y)) { b.set(x, y, WEATHER[2]); if (b.get(x + 1, y)) b.set(x + 1, y, WEATHER[1]); }
  }
  for (const s of [-1, 1]) b.line(spine(base) + s * tw * 0.6, base - 1, spine(base) + s * (tw * 2.4 + hash2(variant, s + 3, 71) * 3), base, BARK[3], 1.5); // 地上的兩條根
  b.ellipse(spine(base), base, w * 0.26, 1.2, ASH[2]); // 腳下的灰
  return fin(b, Math.round(spine(base)), base + 1);
}

/**
 * 灰粉的枯灌木（補滿）：從根部放射出去的一叢細枝（左亮右暗、往外越細），枝頭一小撮乾掉的灰粉葉與米灰的穗；輪廓圓圓矮矮。
 */
export function paintAshShrub(w, h, variant) {
  const b = new PixelBuffer(w + 2, h + 2), base = h, cx = 1 + w / 2;
  const n = 7 + Math.floor(w / 5), tips = [];
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) / n, ang = Math.PI * (0.1 + t * 0.8) + (hash2(i, variant, 81) - 0.5) * 0.15;
    const len = (h - 3) * (0.6 + Math.sin(t * Math.PI) * 0.4) * (0.82 + hash2(variant, i, 82) * 0.18);
    const ex = Math.max(2, Math.min(w - 1, cx + Math.cos(ang) * len * (w / h) * 0.95)), ey = Math.max(2, base - Math.sin(ang) * len);
    const mx = (cx + ex) / 2 + (hash2(i, variant, 83) - 0.5) * 2, my = (base + ey) / 2;
    b.line(cx + (t - 0.5) * 2, base - 1, mx, my, t < 0.5 ? BARK[3] : BARK[2], 1);
    b.line(mx, my, ex, ey, t < 0.5 ? BARK[4] : BARK[3], 1);
    if (hash2(i, variant, 84) > 0.4) { const sx = mx + (ex - mx) * 0.5, sy = my + (ey - my) * 0.5; b.line(sx, sy, sx + (ex > cx ? 2 : -2), sy - 2, BARK[3], 1); tips.push([sx + (ex > cx ? 2 : -2), sy - 2]); } // 分出去的小枝
    tips.push([ex, ey]);
  }
  for (const [i, [x, y]] of tips.entries()) { // 枝頭：一小撮乾葉（上亮下暗）、有的頂上一點米灰的穗
    if (hash2(i, variant, 85) < 0.25) continue;
    const r = 1.2 + hash2(variant, i, 86) * 1.1, lit = x < cx;
    b.ellipse(x, y + 0.5, r, r * 0.8, DRY[2], (dx, dy) => at(DRY, 2 + (lit ? 1 : 0) - (dy > 0.2 ? 1 : 0) - (dx > 0.4 ? 1 : 0)));
    if (hash2(i, variant, 87) > 0.6) b.set(Math.round(x), Math.round(y - r), DRY[4]);
  }
  b.ellipse(cx, base - 0.5, w * 0.3, 1.2, ASH[2]);
  return fin(b, Math.round(cx), base + 1);
}

/** 荊棘（藤蔓的地方、補滿荊棘房、地板小洞的蓋子）：幾條從根部拱起、再往下垂的帶刺黑藤（粗→細），刺是往外的小尖，零星幾個乾掉的灰粉花苞。 */
export function paintBramble(w, h, variant) {
  const b = new PixelBuffer(w + 2, h + 2), base = h;
  const canes = 4 + Math.floor(w / 12);
  for (let i = 0; i < canes; i++) {
    const x0 = 1 + w * (0.25 + hash2(i, variant, 101) * 0.5), dir = hash2(variant, i, 102) > 0.5 ? 1 : -1;
    const span = w * (0.25 + hash2(i, variant, 103) * 0.3), rise = (h - 2) * (0.55 + hash2(variant, i, 104) * 0.45);
    let px = x0, py = base;
    const steps = Math.max(8, Math.round(span + rise));
    for (let s = 1; s <= steps; s++) { // 一道拱：往上再往外垂下來（正弦）
      const t = s / steps, nx = Math.max(1, Math.min(w, x0 + dir * span * t)), ny = Math.min(base, base - Math.sin(t * Math.PI * 0.85) * rise);
      b.line(px, py, nx, ny, t < 0.35 ? WOOD[1] : WOOD[2], t < 0.3 ? 2 : 1);
      if (s % 3 === 0 && t < 0.9) { // 刺：垂直於藤往外
        const tx = Math.round(nx - (ny - py) * 0.9), ty = Math.round(ny + (nx - px) * 0.9 * -dir * dir) - 1;
        b.set(tx, ty, WOOD[3]);
      }
      px = nx; py = ny;
    }
    if (hash2(i, variant, 105) > 0.45) { b.set(Math.round(px), Math.round(py) - 1, DRY[3]); b.set(Math.round(px) + 1, Math.round(py) - 1, DRY[2]); } // 乾掉的花苞
  }
  for (let x = 0; x < w; x += 2) if (hash2(x, variant, 106) > 0.3) b.set(1 + x, base, ASH[2]);
  return fin(b, Math.round(1 + w / 2), base + 1);
}

/** 骨質尖塔（BioStructure、BioDetails、BioCocoon；石牆房與峽谷的補滿、地板小洞的蓋子）：幾根彎的骨刺從灰裡長出來（中間最高），一節一節（節是暗紅灰、節下緣亮）、左亮右暗、尖端最亮。 */
export function paintSpire(w, h, variant) {
  const b = new PixelBuffer(w + 2, h + 2), base = h, n = Math.max(1, Math.min(4, Math.round(w / 9)));
  const order = Array.from({ length: n }, (_, i) => i).sort((p, q) => Math.abs(q - (n - 1) / 2) - Math.abs(p - (n - 1) / 2)); // 外側（矮的）先畫
  for (const i of order) {
    const bx = 1 + w * ((i + 0.5) / n) + (hash2(i, variant, 91) - 0.5) * 3, mid = Math.abs(i - (n - 1) / 2) < 0.6;
    const sh = (h - 1) * (mid ? 1 : 0.5 + hash2(variant, i, 92) * 0.3), bend = (i - (n - 1) / 2) * w * 0.12 + (hash2(i, variant, 93) - 0.5) * w * 0.15;
    const rw = Math.max(2.2, (w / n) * 0.42), seg = 6 + Math.floor(hash2(i, variant, 94) * 3);
    for (let y = 0; y < sh; y++) {
      const t = y / sh, c0 = bx + bend * t * t, half = rw * Math.pow(1 - t, 0.8) + 0.5;
      for (let x = Math.floor(c0 - half); x <= Math.ceil(c0 + half); x++) {
        const u = (x + 0.5 - (c0 - half)) / (half * 2), ring = (y + i * 3) % seg === 0 && t < 0.85, under = (y + i * 3) % seg === 1 && t < 0.85;
        let c = u < 0.3 ? BONE[4] : u < 0.7 ? BONE[3] : BONE[2];
        if (t > 0.8) c = u < 0.6 ? BONE[5] : BONE[4];
        if (ring) c = JOINT; else if (under && u < 0.7) c = BONE[5];
        b.set(x, base - y, c);
      }
    }
  }
  for (let x = 0; x < w; x++) if (hash2(x, variant, 95) > 0.4) b.set(1 + x, base, ASH[3]); // 根部的灰
  return fin(b, Math.round(1 + w / 2), base + 1);
}

/** 灰屑（地面小物）：碎石子、碎鐘片的小點。v＝0–2。 */
export function paintAshChip(v) {
  const b = new PixelBuffer(10, 6);
  if (v === 2) { b.rect(2, 2, 5, 2, BRONZE[2]); b.rect(2, 2, 3, 1, BRONZE[4]); } // 碎鐘片
  else { b.ellipse(5, 3, 3 + v, 1.6, ASH[4]); b.set(4, 2, ASH[6]); }
  b.outline(OUTLINE);
  return { buf: b, ax: 5, ay: 5 };
}
