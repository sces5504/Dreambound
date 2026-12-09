// HD-2D 的構件（橋、階梯、木樁、船；structures.js 的方塊）在 three.js 裡的那一層：全部方塊合成一張網格（進房建一次），貼像素圖樣、明暗三階（同 #60 的崖面）。
// 呼叫者：three_scenery.js（景物換了才重建）。規則不寫在這裡（structures.js）。
// 深度（depth_rule.js）：同地形，每一點寫「正下方地面那一點」的深度——站在橋上的角色照常畫在橋面上、南邊的欄杆蓋住北邊角色的腳。
// 場景的 alpha 寫 STRUCT_MARK：後製（three_post.js）看到就照地形的算法還原位置（地面深度 → 世界位置），霧、景深、影子才對。

import * as THREE from "../../vendor/three/three.module.min.js";
import { makeCanvas } from "../pixel.js";
import { STRUCT_MARK } from "./depth_rule.js";
import { MATS, MAT_COUNT, structurePixel } from "./structures.js";

const VERT = /* glsl */ `
attribute vec3 color; attribute float aTile;
varying vec2 vUv; varying vec3 vColor; varying float vTile;
void main() {
  vUv = uv; vColor = color; vTile = aTile;
  gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0);
  vec4 g = projectionMatrix * viewMatrix * vec4(position.x, 0.0, position.z, 1.0);
  gl_Position.z = g.z / g.w * gl_Position.w;
}`;
const FRAG = /* glsl */ `
uniform sampler2D uMap;
varying vec2 vUv; varying vec3 vColor; varying float vTile;
void main() {
  vec2 f = (floor(fract(vUv) * 64.0) + 0.5) / 64.0;
  vec3 t = texture2D(uMap, vec2((vTile + f.x) / ${MAT_COUNT.toFixed(1)}, f.y)).rgb;
  gl_FragColor = vec4(t * vColor, ${STRUCT_MARK.toFixed(4)});
}`;

/** 光（同地形的崖面：從左前上方照），三階明暗。 */
const LIGHT = (() => { const v = [-0.5, 0.75, 0.43], l = Math.hypot(...v); return v.map((x) => x / l); })();
const shadeOf = (n) => { const l = n[0] * LIGHT[0] + n[1] * LIGHT[1] + n[2] * LIGHT[2]; return n[1] > 0.5 ? 1 : l > 0.5 ? 1.08 : l > 0.15 ? 0.84 : 0.62; };

/** boxes＝structures.js 的方塊；colors＝場景主題的 structureColors。回傳 three.js 的網格（沒有方塊＝null）。 */
export function createStructureMesh(boxes, colors) {
  if (!boxes?.length || !colors) return null;
  const pos = [], uv = [], col = [], tile = [];
  for (const b of boxes) addBox(b, pos, uv, col, tile);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  geo.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
  geo.setAttribute("aTile", new THREE.Float32BufferAttribute(tile, 1));
  const tex = new THREE.CanvasTexture(patterns(colors));
  tex.magFilter = tex.minFilter = THREE.NearestFilter; tex.generateMipmaps = false;
  // polygonOffset：貼著地板的橋面跟地形寫的是同一個地面深度，兩張網格內插出來的深度差一點點會互相咬（z-fighting）；往鏡頭推一點點（幾個深度單位，角色的腳不受影響）
  const mesh = new THREE.Mesh(geo, new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms: { uMap: { value: tex } }, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -4 }));
  mesh.frustumCulled = false;
  mesh.renderOrder = -9; // 地形（−10）之後、立牌之前
  return mesh;
}

/** 一個方塊 → 5 個面（底面看不到不畫）：世界座標 (x, 高度, y)；uv＝圖樣的格數（1 格＝64 像素＝4 單位；沿方塊的長邊 × 高度或另一邊）。 */
function addBox(b, pos, uv, col, tile) {
  const c = Math.cos(b.a), s = Math.sin(b.a), hw = b.w / 2, hd = b.d / 2;
  const P = (u, v, z) => [b.x + u * c - v * s, z, b.y + u * s + v * c];
  const K = 16 / 64; // 1 單位＝16 像素
  const long = b.w >= b.d; // 木板、木紋沿長邊
  const face = (corners, n, uvs, mat) => {
    const sh = shadeOf(n);
    for (const k of [0, 1, 2, 0, 2, 3]) {
      pos.push(...corners[k]); uv.push(...uvs[k]);
      const low = b.shadeLow && corners[k][1] <= b.z0 + 1e-6 ? 0.55 : 1; // 橋墩、木樁沒進水裡的那一端暗一點
      col.push(sh * low, sh * low, sh * low); tile.push(mat);
    }
  };
  const nrm = (u, v) => [u * c - v * s, 0, u * s + v * c];
  const top = b.mat === MATS.deck ? MATS.deck : b.mat === MATS.step ? MATS.step : b.mat;
  const side = b.mat === MATS.deck ? MATS.wood : b.mat === MATS.step ? MATS.stone : b.mat;
  // 頂面：木板的板子橫過長邊（u 沿長邊）
  face([P(-hw, -hd, b.z1), P(hw, -hd, b.z1), P(hw, hd, b.z1), P(-hw, hd, b.z1)], [0, 1, 0],
    long ? [[-hw * K, -hd * K], [hw * K, -hd * K], [hw * K, hd * K], [-hw * K, hd * K]] : [[-hd * K, -hw * K], [-hd * K, hw * K], [hd * K, hw * K], [hd * K, -hw * K]], top);
  const h0 = -b.z1 * K, h1 = -b.z0 * K;
  face([P(-hw, -hd, b.z1), P(-hw, hd, b.z1), P(-hw, hd, b.z0), P(-hw, -hd, b.z0)], nrm(-1, 0), [[-hd * K, h0], [hd * K, h0], [hd * K, h1], [-hd * K, h1]], side);
  face([P(hw, hd, b.z1), P(hw, -hd, b.z1), P(hw, -hd, b.z0), P(hw, hd, b.z0)], nrm(1, 0), [[-hd * K, h0], [hd * K, h0], [hd * K, h1], [-hd * K, h1]], side);
  face([P(hw, -hd, b.z1), P(-hw, -hd, b.z1), P(-hw, -hd, b.z0), P(hw, -hd, b.z0)], nrm(0, -1), [[-hw * K, h0], [hw * K, h0], [hw * K, h1], [-hw * K, h1]], side);
  face([P(-hw, hd, b.z1), P(hw, hd, b.z1), P(hw, hd, b.z0), P(-hw, hd, b.z0)], nrm(0, 1), [[-hw * K, h0], [hw * K, h0], [hw * K, h1], [-hw * K, h1]], side);
}

/** 每種圖樣 64×64 排成一排（MATS 的順序，MAT_COUNT 種）。 */
function patterns(colors) {
  const W = 64 * MAT_COUNT, { canvas, ctx } = makeCanvas(W, 64);
  const img = ctx.createImageData(W, 64);
  for (let m = 0; m < MAT_COUNT; m++) for (let y = 0; y < 64; y++) for (let x = 0; x < 64; x++) {
    const rgb = structurePixel(colors, m, x, y);
    img.data.set([rgb[0], rgb[1], rgb[2], 255], (y * W + m * 64 + x) * 4);
  }
  ctx.putImageData(img, 0, 0);
  return canvas;
}
