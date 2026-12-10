// 像素繪圖小工具：在 Uint32 緩衝上畫點、矩形、橢圓、線，最後自動描外框、轉成 canvas。
// 所有程式繪製的角色、敵人、道具都用它（原創素材，不載入外部圖檔）。
// 顏色用 "#rrggbb" 字串；內部存成 ImageData 的 RGBA 位元組順序。

export function makeCanvas(w, h) {
  const canvas = typeof OffscreenCanvas !== "undefined" && !globalThis.document ? new OffscreenCanvas(w, h) : document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  ctx.imageSmoothingEnabled = false;
  return { canvas, ctx };
}

const packCache = new Map(), opaqueCache = new Map(); // 不透明（最常見）用顏色字串直接查，不用每次接字串
export function pack(hex, alpha = 255) {
  if (alpha === 255) {
    let o = opaqueCache.get(hex);
    if (o === undefined) { const n = parseInt(hex.slice(1), 16); o = ((255 << 24) | ((n & 255) << 16) | (((n >> 8) & 255) << 8) | ((n >> 16) & 255)) >>> 0; opaqueCache.set(hex, o); }
    return o;
  }
  const key = hex + alpha;
  let v = packCache.get(key);
  if (v === undefined) {
    const n = parseInt(hex.slice(1), 16);
    v = ((alpha << 24) | ((n & 255) << 16) | (((n >> 8) & 255) << 8) | ((n >> 16) & 255)) >>> 0;
    packCache.set(key, v);
  }
  return v;
}

/** 兩色混合（t=0 → a，1 → b），回傳 "#rrggbb"。 */
export function mix(a, b, t) {
  const pa = parseInt(a.slice(1), 16), pb = parseInt(b.slice(1), 16);
  const ch = (s) => Math.round(((pa >> s) & 255) * (1 - t) + ((pb >> s) & 255) * t);
  return "#" + ((1 << 24) | (ch(16) << 16) | (ch(8) << 8) | ch(0)).toString(16).slice(1);
}

export class PixelBuffer {
  constructor(w, h) {
    this.w = w;
    this.h = h;
    this.data = new Uint32Array(w * h);
  }

  set(x, y, color, alpha = 255) {
    x |= 0; y |= 0;
    if (x < 0 || y < 0 || x >= this.w || y >= this.h || !color) return;
    this.data[y * this.w + x] = pack(color, alpha);
  }

  get(x, y) {
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return 0;
    return this.data[y * this.w + x];
  }

  rect(x, y, w, h, color) {
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.set(x + i, y + j, color);
  }

  /** 實心橢圓。shade(dx,dy) 可回傳每個像素的顏色（做明暗）。 */
  ellipse(cx, cy, rx, ry, color, shade = null) {
    for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++) {
      for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) {
        const dx = (x + 0.5 - cx) / rx, dy = (y + 0.5 - cy) / ry;
        if (dx * dx + dy * dy <= 1) this.set(x, y, shade ? shade(dx, dy) : color);
      }
    }
  }

  /** 實心多邊形（verts＝[[x, y]…]，逐像素中心判斷在不在裡面）。shade(x, y) 可回傳每個像素的顏色。 */
  polygon(verts, color, shade = null) {
    const xs = verts.map((v) => v[0]), ys = verts.map((v) => v[1]);
    for (let y = Math.floor(Math.min(...ys)); y <= Math.ceil(Math.max(...ys)); y++) {
      for (let x = Math.floor(Math.min(...xs)); x <= Math.ceil(Math.max(...xs)); x++) {
        let inside = false;
        for (let i = 0, j = verts.length - 1; i < verts.length; j = i++) {
          const [xi, yi] = verts[i], [xj, yj] = verts[j];
          if ((yi > y + 0.5) !== (yj > y + 0.5) && x + 0.5 < ((xj - xi) * (y + 0.5 - yi)) / (yj - yi) + xi) inside = !inside;
        }
        if (inside) this.set(x, y, shade ? shade(x, y) : color);
      }
    }
  }

  line(x0, y0, x1, y1, color, width = 1) {
    const steps = Math.max(1, Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)) * 1.5));
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const x = x0 + (x1 - x0) * t, y = y0 + (y1 - y0) * t;
      if (width <= 1) this.set(Math.round(x), Math.round(y), color);
      else this.rect(Math.round(x - width / 2), Math.round(y - width / 2), Math.ceil(width), Math.ceil(width), color);
    }
  }

  /** 在所有不透明像素外圍描一圈外框。 */
  outline(color) {
    const c = pack(color);
    const src = this.data.slice();
    for (let y = 0; y < this.h; y++) {
      for (let x = 0; x < this.w; x++) {
        if (src[y * this.w + x]) continue;
        const n = (xx, yy) => xx >= 0 && yy >= 0 && xx < this.w && yy < this.h && src[yy * this.w + xx] && src[yy * this.w + xx] !== c;
        if (n(x - 1, y) || n(x + 1, y) || n(x, y - 1) || n(x, y + 1)) this.data[y * this.w + x] = c;
      }
    }
    return this;
  }

  /** 水平翻轉（面向左）。 */
  flipped() {
    const out = new PixelBuffer(this.w, this.h);
    for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) out.data[y * this.w + (this.w - 1 - x)] = this.data[y * this.w + x];
    return out;
  }

  /** 單色剪影（受擊白閃用）。 */
  silhouette(color) {
    const out = new PixelBuffer(this.w, this.h);
    const c = pack(color);
    for (let i = 0; i < this.data.length; i++) if (this.data[i]) out.data[i] = c;
    return out;
  }

  toCanvas() {
    const { canvas, ctx } = makeCanvas(this.w, this.h);
    const img = new ImageData(new Uint8ClampedArray(this.data.buffer.slice(0)), this.w, this.h);
    ctx.putImageData(img, 0, 0);
    return canvas;
  }
}

/** 可重現的雜訊（顯示層用，不影響模擬）。 */
export function hash2(x, y, seed = 0) {
  let h = (x * 374761393 + y * 668265263 + seed * 2246822519) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

export function valueNoise(x, y, seed = 0) {
  const xi = Math.floor(x), yi = Math.floor(y);
  const xf = x - xi, yf = y - yi;
  const s = (t) => t * t * (3 - 2 * t);
  const a = hash2(xi, yi, seed), b = hash2(xi + 1, yi, seed), c = hash2(xi, yi + 1, seed), d = hash2(xi + 1, yi + 1, seed);
  const u = s(xf), v = s(yf);
  return a * (1 - u) * (1 - v) + b * u * (1 - v) + c * (1 - u) * v + d * u * v;
}

export function fbm(x, y, seed = 0, octaves = 3) {
  let total = 0, amp = 1, freq = 1, norm = 0;
  for (let i = 0; i < octaves; i++) {
    total += valueNoise(x * freq, y * freq, seed + i * 17) * amp;
    norm += amp;
    amp *= 0.5;
    freq *= 2;
  }
  return total / norm;
}

/** 顯示層用的小型亂數（裝飾、粒子）。 */
export function createVisualRng(seed = 1) {
  let s = seed >>> 0 || 1;
  const next = () => {
    s ^= s << 13; s >>>= 0;
    s ^= s >>> 17;
    s ^= s << 5; s >>>= 0;
    return s / 4294967296;
  };
  return { next, range: (a, b) => a + (b - a) * next(), int: (n) => Math.floor(next() * n), pick: (list) => list[Math.floor(next() * list.length)] };
}
