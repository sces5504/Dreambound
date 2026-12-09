// HD-2D 地面小物（草叢，clutter.js）在 three.js 裡的那一層（薄的一層）：進房建一個 InstancedMesh、一次畫完；之後每幀只改兩個 uniform（時間、英雄位置），不重建、不重傳。
// 呼叫者：three_scenery.js（景物換了才重建；setSway 每幀）。規則不寫在這裡：擺法 ground_plan.js、樣子 tuft_look.js、前後順序 depth_rule.js（clutterDepth）。
// 立牌面向鏡頭（後仰＝俯角，同角色）；深度＝腳底往上 CLUTTER_LIFT 那一點的地面深度：畫在地板上、站在同一點的角色蓋住它、南邊的草叢蓋住北邊角色的腳。
// 擺動（同舊畫面 draw_world.js drawTufts）：草葉頂端擺 sin(時間 × 1.6 ＋相位) × 1.2 個像素，英雄 1.2 單位內往外推；在片段著色器裡把這一列的像素往旁邊挪
//   round(擺動 × k²) 格（k＝離腳底的高度 ÷ 草葉高度），所以還是一格一格的像素。格的左右留了 SWAY_PAD 的空白。

import * as THREE from "../../vendor/three/three.module.min.js";
import { CLUTTER_LIFT } from "./depth_rule.js";
import { stripTexture } from "./atlas_strip.js";

const VERT = /* glsl */ `
#define CLUTTER_LIFT ${CLUTTER_LIFT.toFixed(4)}
attribute vec3 aFoot; attribute vec2 aSize; attribute vec2 aAnchor; attribute vec4 aRect; attribute vec2 aCell; attribute vec2 aSway;
uniform float uLean; uniform float uTime; uniform vec3 uHero;
varying vec2 vLocal; varying vec4 vRect; varying vec2 vCell; varying float vSway; varying float vBlade;
void main() {
  vec2 c = uv;
  float lx = (c.x - aAnchor.x) * aSize.x;
  float ly = (c.y - (1.0 - aAnchor.y)) * aSize.y;
  vec3 p = aFoot + vec3(lx, ly * cos(uLean), -ly * sin(uLean));
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
  vec4 fd = projectionMatrix * viewMatrix * vec4(aFoot.x, CLUTTER_LIFT, aFoot.z, 1.0); // depth_rule.js clutterDepth：腳底地面那一點往上一點點
  gl_Position.z = fd.z / fd.w * gl_Position.w;
  float dh = distance(aFoot.xz, uHero.xy);
  float push = (uHero.z > 0.5 && dh < 1.2) ? (aFoot.x < uHero.x ? -1.0 : 1.0) * (1.2 - dh) * 3.0 : 0.0;
  vSway = sin(uTime * 1.6 + aSway.x) * 1.2 + push;
  vBlade = aSway.y;
  vLocal = vec2(c.x * aCell.x, (1.0 - c.y) * aCell.y); // 格裡的像素位置（從左上數）
  vRect = aRect; vCell = aCell;
}`;
const FRAG = /* glsl */ `
uniform sampler2D uMap; uniform vec2 uTex;
varying vec2 vLocal; varying vec4 vRect; varying vec2 vCell; varying float vSway; varying float vBlade;
void main() {
  float tx = floor(vLocal.x), ty = floor(vLocal.y);
  float k = max(vCell.y - 1.0 - ty, 0.0) / vBlade; // 腳底那一列（最下面）是 0
  float sx = tx - floor(vSway * k * k + 0.5);
  if (sx < 0.0 || sx >= vCell.x) discard;
  vec4 t = texture2D(uMap, vRect.xy + (vec2(sx, ty) + 0.5) / uTex);
  if (t.a < 0.5) discard;
  gl_FragColor = vec4(t.rgb, 1.0);
}`;

/** clutter＝scenery.clutter（{ items, frames }）；atlas＝立牌的貼圖集。回傳 { mesh, setSway(time, hero), dispose() }；沒有小物＝null。 */
export function createClutterMesh(clutter, atlas) {
  const n = clutter?.items.length ?? 0;
  if (!n) return null;
  const { tex, rect, W, H } = stripTexture(clutter.frames, atlas);
  const geo = new THREE.InstancedBufferGeometry();
  const quad = new THREE.PlaneGeometry(1, 1).translate(0.5, 0.5, 0);
  geo.index = quad.index;
  geo.setAttribute("position", quad.getAttribute("position"));
  geo.setAttribute("uv", quad.getAttribute("uv"));
  const att = (name, size) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(n * size), size); geo.setAttribute(name, a); return a.array; };
  const foot = att("aFoot", 3), size = att("aSize", 2), anchor = att("aAnchor", 2), rects = att("aRect", 4), cell = att("aCell", 2), sway = att("aSway", 2);
  clutter.items.forEach((b, i) => {
    const f = clutter.frames.get(b.frame);
    foot.set([b.foot.x, b.footH, b.foot.y], i * 3);
    size.set([b.size.w, b.size.h], i * 2);
    anchor.set([b.anchor.x, b.anchor.y], i * 2);
    rects.set(rect.get(b.frame), i * 4);
    cell.set([f.w, f.h], i * 2);
    sway.set(b.tuft ? [b.tuft.phase, b.tuft.blade] : [0, 1e6], i * 2); // 不是草叢＝不擺
  });
  geo.instanceCount = n;
  const lean = ((clutter.items[0].lean ?? 70) * Math.PI) / 180;
  const uniforms = { uMap: { value: tex }, uTex: { value: new THREE.Vector2(W, H) }, uLean: { value: lean }, uTime: { value: 0 }, uHero: { value: new THREE.Vector3(0, 0, 0) } };
  const mesh = new THREE.Mesh(geo, new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms }));
  mesh.frustumCulled = false;
  return {
    mesh,
    /** 每幀：畫面時間（秒）與焦點英雄的位置（沒有＝不推）。 */
    setSway(time, hero) {
      uniforms.uTime.value = time;
      if (hero) uniforms.uHero.value.set(hero.x, hero.y, 1); else uniforms.uHero.value.z = 0;
    },
    dispose() { geo.dispose(); tex.dispose(); mesh.material.dispose(); },
  };
}
