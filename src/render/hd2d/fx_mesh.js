// HD-2D 的特效網格（three.js 的薄層，票 #34）：把場景描述的 effects 照擺法畫出來——貼地的平鋪在地上、立起來的當面向鏡頭的立牌。
// 呼叫者：three_scene.js（建立一次、每幀 draw）。規則（擺在哪、多大、前後）都在 fx_layer.js 的場景描述；這裡只填實例、上傳特效頁。
// 特效頁（fx_paint.js）：左半顏色、右半光；每種擺法兩個實例化網格：顏色（一般混色、受光）＋光（加亮、自發光那一層：three_post.js markEmissive，同 1.10 的 emissive 畫布）。整頁一張貼圖，重畫過才上傳（兩半各傳用到的那一塊）。
// 立起來的：深度一律用腳底那一點（同角色立牌），身後半圈（layer −1）排在同一個腳底的角色後面、其他在前面；腳底以下的部分（地上的圓環下半圈）
// 用「那條視線碰到地面的點」當深度，才不會被地面蓋掉。

import * as THREE from "../../vendor/three/three.module.min.js";
import { markEmissive } from "./three_post.js";

// 每個實例：aFoot＝(腳底 x, 腳底 z, 貼地：離地高度／立起來：往上抬, 前後 layer)；aSize＝(寬, 高, 原點在那一塊的 x 比例, y 比例（從上算）)；aUv＝(那一塊在頁裡的 u, v, 寬, 高)
const ATTRS = [["aFoot", 4], ["aSize", 4], ["aUv", 4]];

const GROUND_VERT = /* glsl */ `
attribute vec4 aFoot; attribute vec4 aSize; attribute vec4 aUv;
uniform float uHalf;
varying vec2 vUv;
void main() {
  float row = 1.0 - uv.y; // 頁的第 0 列＝圖的最上面＝世界的北邊
  vec3 p = vec3(aFoot.x + (uv.x - aSize.z) * aSize.x, 0.02 + aFoot.z, aFoot.y + (row - aSize.w) * aSize.y);
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
  vUv = vec2(aUv.x + uv.x * aUv.z + uHalf, aUv.y + row * aUv.w);
}`;

const STAND_VERT = /* glsl */ `
attribute vec4 aFoot; attribute vec4 aSize; attribute vec4 aUv;
uniform float uHalf; uniform float uLean;
varying vec2 vUv;
void main() {
  // 三排頂點：0＝最下面、0.5＝腳底那一排（移到原點的高度）、1＝最上面
  float cy = uv.y > 0.25 && uv.y < 0.75 ? 1.0 - aSize.w : uv.y;
  float above = (cy - (1.0 - aSize.w)) * aSize.y + aFoot.z;
  vec3 foot = vec3(aFoot.x, 0.0, aFoot.y);
  vec3 p = foot + vec3((uv.x - aSize.z) * aSize.x, above * cos(uLean), -above * sin(uLean));
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
  vec3 d = foot + vec3(0.0, 0.02, aFoot.w * 0.015);
  if (above < 0.0) { vec3 v = p - cameraPosition; d = cameraPosition + v * (cameraPosition.y / max(1e-4, cameraPosition.y - p.y)); d.y = 0.02; } // 地面以下：視線碰到地面的那一點
  vec4 fd = projectionMatrix * viewMatrix * vec4(d, 1.0);
  gl_Position.z = fd.z / fd.w * gl_Position.w;
  float row = 1.0 - cy;
  vUv = vec2(aUv.x + uv.x * aUv.z + uHalf, aUv.y + row * aUv.w);
}`;

const COLOR_FRAG = /* glsl */ `
uniform sampler2D uMap; varying vec2 vUv;
void main() { vec4 t = texture2D(uMap, vUv); if (t.a <= 0.0) discard; gl_FragColor = t; }`;
const LIGHT_FRAG = /* glsl */ `
uniform sampler2D uMap; varying vec2 vUv;
void main() { vec4 t = texture2D(uMap, vUv); if (t.a <= 0.0) discard; gl_FragColor = vec4(t.rgb, 1.0); }`;

/** three＝{ renderer, scene }。回傳 { draw(effects, page, lean), uploads }。 */
export function createFxMeshes({ renderer, scene }) {
  const flat = new THREE.PlaneGeometry(1, 1).translate(0.5, 0.5, 0);
  const tall = new THREE.PlaneGeometry(1, 1, 1, 2).translate(0.5, 0.5, 0); // 三排頂點（腳底那一排另外擺）
  let tex = null, texH = 0, uploadedVersion = -1;
  const uMap = { value: null };

  function layer(geo, vert, frag, blending, order) {
    const g = new THREE.InstancedBufferGeometry();
    g.index = geo.index; g.setAttribute("position", geo.attributes.position); g.setAttribute("uv", geo.attributes.uv);
    const mat = new THREE.ShaderMaterial({ // 同 1.10（#51）：顏色那一半受光（乘光照圖），光那一半是自發光（不乘光、會泛光）
      vertexShader: vert, fragmentShader: frag, transparent: true, depthWrite: false, blending, side: THREE.DoubleSide,
      uniforms: { uMap, uHalf: { value: frag === LIGHT_FRAG ? 0.5 : 0 }, uLean: { value: 0 } },
    });
    const mesh = new THREE.Mesh(g, mat);
    mesh.frustumCulled = false; mesh.renderOrder = order; mesh.visible = false;
    if (frag === LIGHT_FRAG) markEmissive(mesh);
    scene.add(mesh);
    return { mesh, geo: g, mat, cap: 0 };
  }
  // 貼地：地面與預警之後、影子與角色之前；立起來：角色立牌之後（深度照腳底）
  const L = {
    groundColor: layer(flat, GROUND_VERT, COLOR_FRAG, THREE.NormalBlending, -8.7),
    groundLight: layer(flat, GROUND_VERT, LIGHT_FRAG, THREE.AdditiveBlending, -8.6),
    standColor: layer(tall, STAND_VERT, COLOR_FRAG, THREE.NormalBlending, 1),
    standLight: layer(tall, STAND_VERT, LIGHT_FRAG, THREE.AdditiveBlending, 2),
  };

  function fill(ly, list, page) {
    const n = list.length;
    if (n > ly.cap) {
      ly.cap = Math.max(32, 2 ** Math.ceil(Math.log2(n)));
      for (const [name, size] of ATTRS) { const a = new THREE.InstancedBufferAttribute(new Float32Array(ly.cap * size), size); a.setUsage(THREE.DynamicDrawUsage); ly.geo.setAttribute(name, a); }
      delete ly.geo._maxInstanceCount; // three.js 記住的「最多畫幾個實例」不會跟著屬性長大（同 three_scene.js growAttrs）
    }
    const g = ly.geo.attributes, W = page.width, H = page.height;
    list.forEach((e, i) => {
      const s = page.slots.get(e.id);
      g.aFoot.setXYZW(i, e.foot.x, e.foot.y, e.place === "ground" ? e.height ?? 0 : e.offset?.y ?? 0, (e.layer ?? 1) - (e.shift ?? 0) / 0.015); // w＝深度往鏡頭挪幾個 0.015 單位（layer ±1；shift＝往北幾個單位，著色器乘回 0.015）
      g.aSize.setXYZW(i, e.size.w, e.size.h, e.anchor.x, e.anchor.y);
      g.aUv.setXYZW(i, s.x / W, s.y / H, s.w / W, s.h / H);
    });
    ly.geo.instanceCount = n; ly.mesh.visible = n > 0;
    if (n) for (const [name] of ATTRS) { const a = g[name]; a.clearUpdateRanges(); a.addUpdateRange(0, n * a.itemSize); a.needsUpdate = true; }
  }

  /** 特效頁重畫過才上傳：頁長高了整張重傳一次，其他只傳用到的那幾排。 */
  function upload(page) {
    if (page.version === uploadedVersion) return;
    uploadedVersion = page.version;
    if (!tex || texH !== page.height || tex.image.data !== page.data) {
      tex?.dispose();
      tex = new THREE.DataTexture(page.data, page.width, page.height, THREE.RGBAFormat);
      tex.magFilter = THREE.NearestFilter; tex.minFilter = THREE.NearestFilter; tex.generateMipmaps = false;
      tex.needsUpdate = true;
      renderer.initTexture(tex);
      texH = page.height; uMap.value = tex;
      return;
    }
    if (page.usedH <= 0 || page.usedW <= 0) return;
    const half = page.width / 2, w = page.usedW, h = page.usedH;
    for (const x0 of [0, half]) renderer.copyTextureToTexture(tex, tex, new THREE.Box2(new THREE.Vector2(x0, 0), new THREE.Vector2(x0 + w, h)), new THREE.Vector2(x0, 0)); // 來源就是記憶體裡同一頁：顏色、光各傳用到的那一塊
  }

  return {
    /** effects＝場景描述的 effects；page＝特效頁（fx_paint.js）；lean＝立牌後仰的角度（度，＝俯角）。 */
    draw(effects, page, lean) {
      if (!effects?.length || !page) { for (const ly of Object.values(L)) ly.mesh.visible = false; return; }
      upload(page);
      const ground = [], stand = [];
      for (const e of effects) if (page.slots.has(e.id)) (e.place === "ground" ? ground : stand).push(e);
      stand.sort((a, b) => a.sortY - b.sortY || (a.layer ?? 0) - (b.layer ?? 0)); // 遠的先畫（同一個網格裡照實例順序疊）
      for (const ly of [L.standColor, L.standLight]) ly.mat.uniforms.uLean.value = (lean * Math.PI) / 180;
      fill(L.groundColor, ground, page); fill(L.groundLight, ground, page);
      fill(L.standColor, stand, page); fill(L.standLight, stand, page);
    },
    hide() { for (const ly of Object.values(L)) ly.mesh.visible = false; },
  };
}
