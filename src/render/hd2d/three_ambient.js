// HD-2D 的螢火蟲與光柱在 three.js 裡的那一層（薄的一層；issue #61）：進房照場景描述的 ambient（ambient_desc.js）建兩個網格，之後每幀只改時間（uniform），不重建、不重傳。
//   螢火蟲：一個實例化網格，每隻一片面向鏡頭的 3×3 像素（中間亮 0.9 × 亮度、亮到 0.7 以上多一個十字 0.3 × 亮度，同 1.10 drawFireflies）；
//          怎麼飄、怎麼閃在頂點著色器裡照 1.10 的公式算（src/render/ambient.js fireflyAt，改一邊要改另一邊；螢火蟲的光在 CPU 用 fireflyAt 算，兩邊對不上會看到光跟點分開）。
//   光柱：每道一片斜在空中的四邊形，底邊貼地在陽光光池上、頂端往 rayTop 斜上去；底下最亮、往上淡到 0（同 1.10 的漸層），亮度照 0.7＋0.3 sin(時間 × 0.6＋相位) 起伏。
// 兩個都畫在自發光那一層（markEmissive：同 1.10 畫在 emissive 畫布，合成時加上去、泛光取它）、加亮混色、照深度測試（被樹與地形擋住）、不寫深度（景深照後面那個東西）。
// 呼叫者：three_scene.js（每幀 sync＋setTime）。

import * as THREE from "../../vendor/three/three.module.min.js";
import { markEmissive } from "./three_post.js";

/** 1.10 的一個像素＝1/16 單位（螢火蟲的十字 3 像素寬）。 */
const PIX = 1 / 16;

const FIREFLY_VERT = /* glsl */ `
attribute vec4 aFly;   // (x, y（世界 y）, 離地高度, 相位)
attribute vec4 aHue;   // (r, g, b 0–1, 速度)
uniform float uTime, uRise, uRoomH, uPix;
varying vec2 vUv; varying vec3 vHue; varying float vBlink;
void main() {
  float t = uTime * aHue.w + aFly.w;
  float up = uRise > 0.0 ? mod(uTime * uRise * aHue.w * 2.0 + aFly.w * 7.0, uRoomH + 6.0) : 0.0;
  float x = aFly.x + sin(t * 1.3) * 1.2 + sin(t * 0.37) * 2.0;
  float y = (uRise > 0.0 ? uRoomH + 3.0 - up : aFly.y) + cos(t * 0.9) * 0.8 + sin(t * 0.21) * 1.5;
  vBlink = max(0.0, sin(t * 2.1 + aFly.w));
  vec4 mv = viewMatrix * vec4(x, aFly.z, y, 1.0);
  mv.xy += (uv - 0.5) * 3.0 * uPix; // 面向鏡頭的 3×3 像素
  gl_Position = projectionMatrix * mv;
  vUv = uv; vHue = aHue.rgb;
  if (vBlink < 0.05) gl_Position = vec4(2.0, 2.0, 2.0, 1.0); // 1.10：太暗不畫
}`;
const FIREFLY_FRAG = /* glsl */ `
varying vec2 vUv; varying vec3 vHue; varying float vBlink;
void main() {
  vec2 vCell = min(floor(vUv * 3.0), 2.0);
  bool center = vCell.x == 1.0 && vCell.y == 1.0;
  bool arm = (vCell.x == 1.0 || vCell.y == 1.0) && !center;
  float a = center ? 0.9 * vBlink : (arm && vBlink > 0.7 ? 0.3 * vBlink : 0.0);
  if (a <= 0.0) discard;
  gl_FragColor = vec4(vHue * a, 1.0);
}`;

const RAY_VERT = /* glsl */ `
attribute vec3 aRay; // (底下亮度 alpha, 相位, 這個頂點的漸層 1＝底、0＝頂)
uniform float uTime;
varying float vA;
void main() {
  vA = aRay.x * (0.7 + 0.3 * sin(uTime * 0.6 + aRay.y)) * aRay.z;
  gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0);
}`;
const RAY_FRAG = /* glsl */ `
uniform vec3 uColor;
varying float vA;
void main() { gl_FragColor = vec4(uColor * vA, 1.0); }`;

const additive = (extra) => ({ transparent: true, depthWrite: false, depthTest: true, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, ...extra });

/** 螢火蟲的網格（沒有螢火蟲＝null）。 */
function fireflyMesh(amb, uniforms) {
  const n = amb.fireflies.length;
  if (!n) return null;
  const quad = new THREE.PlaneGeometry(1, 1).translate(0.5, 0.5, 0);
  const geo = new THREE.InstancedBufferGeometry();
  geo.index = quad.index; geo.setAttribute("position", quad.getAttribute("position")); geo.setAttribute("uv", quad.getAttribute("uv"));
  const fly = new Float32Array(n * 4), hue = new Float32Array(n * 4);
  amb.fireflies.forEach((f, i) => { fly.set([f.x, f.y, f.h, f.phase], i * 4); hue.set([f.hue[0] / 255, f.hue[1] / 255, f.hue[2] / 255, f.speed], i * 4); });
  geo.setAttribute("aFly", new THREE.InstancedBufferAttribute(fly, 4));
  geo.setAttribute("aHue", new THREE.InstancedBufferAttribute(hue, 4));
  geo.instanceCount = n;
  const mesh = new THREE.Mesh(geo, new THREE.ShaderMaterial(additive({ vertexShader: FIREFLY_VERT, fragmentShader: FIREFLY_FRAG, uniforms })));
  mesh.frustumCulled = false;
  return markEmissive(mesh);
}

/** 光柱的網格（沒有光柱＝null）：每道 4 個頂點、2 個三角形。 */
function rayMesh(amb, uniforms) {
  const n = amb.rays.length;
  if (!n) return null;
  const T = amb.rayTop, pos = new Float32Array(n * 12), ray = new Float32Array(n * 12), index = [];
  amb.rays.forEach((r, i) => {
    // 同 1.10 的四邊形：底邊 x ± w/2（貼地）；頂邊從 x − 0.1w 到 x ＋ 0.9w，再往 rayTop 斜上去
    pos.set([r.x - r.w / 2, 0, r.y, r.x + r.w / 2, 0, r.y, r.x + r.w * 0.9 + T.x, T.up, r.y + T.y, r.x - r.w * 0.1 + T.x, T.up, r.y + T.y], i * 12);
    ray.set([r.alpha, r.phase, 1, r.alpha, r.phase, 1, r.alpha, r.phase, 0, r.alpha, r.phase, 0], i * 12);
    const k = i * 4;
    index.push(k, k + 1, k + 2, k, k + 2, k + 3);
  });
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  geo.setAttribute("aRay", new THREE.BufferAttribute(ray, 3));
  geo.setIndex(index);
  const mesh = new THREE.Mesh(geo, new THREE.ShaderMaterial(additive({ vertexShader: RAY_VERT, fragmentShader: RAY_FRAG, uniforms: { ...uniforms, uColor: { value: new THREE.Vector3(amb.rayColor[0] / 255, amb.rayColor[1] / 255, amb.rayColor[2] / 255) } } })));
  mesh.frustumCulled = false;
  return markEmissive(mesh);
}

/** scene＝three.js 的場景。回傳 { sync(ambient), setTime(秒), clear() }。 */
export function createAmbientLayer(scene) {
  const uniforms = { uTime: { value: 0 }, uRise: { value: 0 }, uRoomH: { value: 1 }, uPix: { value: PIX } };
  let current = null, meshes = [];
  function clear() {
    for (const m of meshes) { scene.remove(m); m.geometry.dispose(); m.material.dispose(); }
    meshes = []; current = null;
  }
  return {
    /** 描述的 ambient 換了（進房）才重建。 */
    sync(amb) {
      if (amb === current) return;
      clear();
      if (!amb) return;
      current = amb;
      uniforms.uRise.value = amb.rise; uniforms.uRoomH.value = amb.roomH;
      meshes = [fireflyMesh(amb, uniforms), rayMesh(amb, uniforms)].filter(Boolean);
      for (const m of meshes) scene.add(m);
    },
    setTime(t) { uniforms.uTime.value = t; },
    clear,
  };
}
