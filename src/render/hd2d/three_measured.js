// HD-2D 量測地形（第六輪，measured_terrain.js）在 three.js 裡的網格：平滑的頂點法線、光分幾階＋像素的抖動（不再是一面一面的三角形）、陡的面貼世界座標的岩面圖樣。
// 呼叫者：three_scenery.js（terrain.measured 時用這裡取代舊的地形網格）。貼圖：地板照原本的地面圖、地板外的描邊與近黑的邊界不畫（使用者回饋：粗黑線像電線，決定 39），其他照頂點的樣子（MSURF）逐像素選。

import * as THREE from "../../vendor/three/three.module.min.js";
import { PX, themeOf } from "../ground.js";
import { makeCanvas, hash2 } from "../pixel.js";
import { SKIRT } from "./terrain.js";
import { MSURF } from "./measured_terrain.js";
import { sceneOf } from "./scene_theme.js";

/** 光（同 terrain.js 的頂點明暗：從左前上方照）。 */
const LIGHT = (() => { const v = [-0.5, 0.75, 0.43], l = Math.hypot(...v); return v.map((x) => x / l); })();
/** 法線的高度分量小於這個（約 52° 以上）貼岩面圖樣。 */
const FACE_NY = 0.62;

const VERT = /* glsl */ `
attribute vec3 aNormal;
varying vec2 vUv; varying vec3 vWorld; varying vec3 vN;
void main() {
  vUv = uv; vWorld = position; vN = aNormal;
  gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0);
  vec4 g = projectionMatrix * viewMatrix * vec4(position.x, 0.0, position.z, 1.0);
  gl_Position.z = g.z / g.w * gl_Position.w;
}`;
// 明暗：0.55＋0.6×(法線·光)，平地剛好 ≈ 1（地板的圖不變暗）；分五階，交界用 4×4 的點陣抖動（像素畫的漸層，不是一面一面的平面）
// faceNy＝法線的高度分量小於這個貼岩面圖樣（區域主題的 measured.faceNy 可以改；沒寫＝FACE_NY）
const frag = (faceNy) => /* glsl */ `
uniform sampler2D uMap, uFace; uniform vec3 uLight;
varying vec2 vUv; varying vec3 vWorld; varying vec3 vN;
float bayer(vec2 p) { vec2 q = mod(p, 4.0); float a = mod(q.x + q.y * 2.0, 4.0); float b = mod(q.y, 2.0) * 2.0 + mod(q.x, 2.0); return (a * 4.0 + b) / 16.0 - 0.47; }
void main() {
  vec3 n = normalize(vN);
  vec3 base;
  if (n.y > ${faceNy.toFixed(3)}) base = texture2D(uMap, vUv).rgb;
  else {
    vec2 f = abs(n.x) > abs(n.z) ? vec2(vWorld.z, vWorld.y) : vec2(vWorld.x, vWorld.y);
    f = (floor(f * 16.0) + 0.5) / 64.0;
    base = texture2D(uFace, vec2(f.x, -f.y)).rgb;
  }
  float l = 0.55 + 0.6 * dot(n, uLight);
  vec2 px = floor(vec2(vWorld.x + vWorld.y * 0.3, vWorld.z) * 16.0);
  float q = floor(l * 6.0 + bayer(px) * 0.9 + 0.5) / 6.0;
  gl_FragColor = vec4(base * clamp(q, 0.32, 1.12), 1.0);
}`;

/**
 * 區域主題的 measured（選用，只給量測地形）：{ faceNy（法線高度分量小於這個貼崖面；預設 FACE_NY）, kinds: { ground, rock, low, deep, face }（每種頂點用哪一個圖樣的 kind；
 * 預設 moss／rock／cliff／（不分）／face）, deepBelow（低處比地板低這麼多以上用 kinds.deep；預設 8）, floorTile()（→ { size, mul: Float32Array(size²) }：地板像素乘的明暗圖，照地面圖的像素座標鋪）, floorPixel(v)（地板像素換色，v＝0xAABBGGRR） }。
 * 沒寫＝跟以前一模一樣。
 * 給量測地形自己的 kind 名字，同一區沒有量測資料的舊房間（relief 的 face、rock、moss、cliff）就不會跟著變。
 */
const measuredOpts = (room) => sceneOf(room.theme).measured ?? {};

/**
 * t＝measured_terrain.js 的地形；groundCanvas／groundMask＝舊畫面的地面圖與每個像素是地板（2）、描邊（1）、邊界（0）；room＝主題；
 * pattern(T, kind, room)＝64×64 的地面圖樣（three_scenery.js 的，照區域主題）；anisotropy＝貼圖的非等向過濾。
 */
export function buildMeasuredMesh(t, { groundCanvas, groundMask, room, pattern, anisotropy }) {
  const { cell, x0, y0, cols, rows, heights } = t;
  const tx0 = x0 - cell / 2, ty0 = y0 - cell / 2, tw = cols * cell, th = rows * cell;
  const tex = new THREE.CanvasTexture(measuredCanvas(t, groundCanvas, groundMask, room, pattern, tx0, ty0, tw, th));
  tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.anisotropy = anisotropy;
  const normals = vertexNormals(heights, cols, rows, cell);
  const C = cols + 2, R = rows + 2, n = C * R, pos = new Float32Array(n * 3), uv = new Float32Array(n * 2), nor = new Float32Array(n * 3);
  const at = (v, n0, o) => (v < 0 ? o - SKIRT : v >= n0 ? o + (n0 - 1) * cell + SKIRT : o + v * cell);
  for (let r = 0; r < R; r++) for (let c = 0; c < C; c++) {
    const i = r * C + c, j = Math.min(rows - 1, Math.max(0, r - 1)) * cols + Math.min(cols - 1, Math.max(0, c - 1)), x = at(c - 1, cols, x0), y = at(r - 1, rows, y0);
    pos[i * 3] = x; pos[i * 3 + 1] = heights[j]; pos[i * 3 + 2] = y;
    uv[i * 2] = (x - tx0) / tw; uv[i * 2 + 1] = 1 - (y - ty0) / th;
    nor[i * 3] = normals[j * 3]; nor[i * 3 + 1] = normals[j * 3 + 1]; nor[i * 3 + 2] = normals[j * 3 + 2];
  }
  const index = new Uint32Array((C - 1) * (R - 1) * 6);
  let k = 0;
  for (let r = 0; r < R - 1; r++) for (let c = 0; c < C - 1; c++) {
    const a = r * C + c;
    // 對角線照比較平的那一條切（四個角的高度差小的對角線），坡上才不會出現鋸齒的三角形
    const h00 = pos[a * 3 + 1], h10 = pos[(a + 1) * 3 + 1], h01 = pos[(a + C) * 3 + 1], h11 = pos[(a + C + 1) * 3 + 1];
    if (Math.abs(h00 - h11) <= Math.abs(h10 - h01)) { index[k++] = a; index[k++] = a + C; index[k++] = a + C + 1; index[k++] = a; index[k++] = a + C + 1; index[k++] = a + 1; }
    else { index[k++] = a; index[k++] = a + C; index[k++] = a + 1; index[k++] = a + 1; index[k++] = a + C; index[k++] = a + C + 1; }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  geo.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
  geo.setAttribute("aNormal", new THREE.BufferAttribute(nor, 3));
  geo.setIndex(new THREE.BufferAttribute(index, 1));
  const M = measuredOpts(room), T = themeOf(room), face = new THREE.CanvasTexture(pattern(T, M.kinds?.face ?? "face", room));
  face.wrapS = face.wrapT = THREE.RepeatWrapping; face.magFilter = face.minFilter = THREE.NearestFilter; face.generateMipmaps = false;
  const material = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: frag(M.faceNy ?? FACE_NY), uniforms: { uMap: { value: tex }, uFace: { value: face }, uLight: { value: new THREE.Vector3(...LIGHT) } } });
  const mesh = new THREE.Mesh(geo, material);
  mesh.renderOrder = -10;
  mesh.frustumCulled = false;
  return mesh;
}

/** 每個頂點的平滑法線（中央差分）。 */
export function vertexNormals(h, cols, rows, cell) {
  const out = new Float32Array(cols * rows * 3);
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    const i = r * cols + c;
    const hx = (h[r * cols + Math.min(cols - 1, c + 1)] - h[r * cols + Math.max(0, c - 1)]) / (2 * cell);
    const hy = (h[Math.min(rows - 1, r + 1) * cols + c] - h[Math.max(0, r - 1) * cols + c]) / (2 * cell);
    const l = Math.hypot(hx, 1, hy);
    out[i * 3] = -hx / l; out[i * 3 + 1] = 1 / l; out[i * 3 + 2] = -hy / l;
  }
  return out;
}

/** 地形的貼圖：每個像素照最近的頂點（加一點雜訊，邊才不是方格）的樣子選圖樣；地板照舊畫面的地面圖，但描邊與近黑的邊界換成地面圖樣。 */
function measuredCanvas(t, groundCanvas, groundMask, room, pattern, tx0, ty0, tw, th) {
  const W = Math.round(tw * PX), H = Math.round(th * PX);
  const { canvas, ctx } = makeCanvas(W, H);
  const T = themeOf(room), M = measuredOpts(room), mk = M.kinds ?? {};
  const kinds = { [MSURF.FLOOR]: mk.ground ?? "moss", [MSURF.GROUND]: mk.ground ?? "moss", [MSURF.ROCK]: mk.rock ?? "rock", [MSURF.LOW]: mk.low ?? "cliff", [MSURF.LAKE]: mk.lake ?? mk.ground ?? "moss" }; // LAKE：網格冰湖（measured.meshLake）
  const deepKind = mk.deep ?? null, deepBelow = -(M.deepBelow ?? 8); // 很深的低處（例：礦潮穴的地形底面）另一種圖樣
  const pats = {};
  for (const k of new Set([...Object.values(kinds), ...(deepKind ? [deepKind] : [])])) pats[k] = new Uint32Array(pattern(T, k, room).getContext("2d").getImageData(0, 0, 64, 64).data.buffer);
  const img = ctx.createImageData(W, H), dst = new Uint32Array(img.data.buffer);
  const { cols, rows, msurf } = t, s = t.cell * PX;
  for (let py = 0; py < H; py++) for (let px = 0; px < W; px++) {
    const jx = (hash2(px >> 1, py >> 1, 37) - 0.5) * 0.9, jy = (hash2(py >> 1, px >> 1, 38) - 0.5) * 0.9;
    const c = Math.min(cols - 1, Math.max(0, Math.round(px / s - 0.5 + jx))), r = Math.min(rows - 1, Math.max(0, Math.round(py / s - 0.5 + jy)));
    const k = r * cols + c, kind = deepKind && msurf[k] === MSURF.LOW && t.heights[k] <= deepBelow ? deepKind : kinds[msurf[k]];
    dst[py * W + px] = pats[kind][((py & 63) << 6) | (px & 63)];
  }
  if (groundCanvas) { // 地板：舊畫面的地面圖（只抄地板的像素）
    const gw = groundCanvas.width, gh = groundCanvas.height, border = (gw / PX - room.w) / 2;
    const ox = Math.round((-border - tx0) * PX), oy = Math.round((-border - ty0) * PX);
    const src = new Uint32Array(groundCanvas.getContext("2d").getImageData(0, 0, gw, gh).data.buffer);
    const tile = measuredOpts(room).floorTile?.() ?? null; // 區域主題的地板明暗圖（選用）：{ size, mul }，每個地板像素乘上去（礦潮穴：一大塊一大塊的岩板與縫）
    const remap = measuredOpts(room).floorPixel ?? null; // 區域主題的地板換色（選用）：(像素 0xAABBGGRR) → 像素，在乘明暗圖之前（寂鐘原：地面圖靠牆那一圈近黑的「牆外色」換成灰燼色）
    for (let gy = 0; gy < gh; gy++) {
      const py = gy + oy; if (py < 0 || py >= H) continue;
      for (let gx = 0; gx < gw; gx++) {
        const px = gx + ox; if (px < 0 || px >= W) continue;
        if (!(groundMask ? groundMask[gy * gw + gx] === 2 : true)) continue;
        const v = remap ? remap(src[gy * gw + gx]) : src[gy * gw + gx];
        if (!tile) { dst[py * W + px] = v; continue; }
        const m = tile.mul[(gy % tile.size) * tile.size + (gx % tile.size)];
        dst[py * W + px] = (v & 0xff000000) | (Math.min(255, ((v >>> 16) & 255) * m) << 16) | (Math.min(255, ((v >>> 8) & 255) * m) << 8) | Math.min(255, (v & 255) * m);
      }
    }
  }
  ctx.putImageData(img, 0, 0);
  return canvas;
}
