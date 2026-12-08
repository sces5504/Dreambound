// HD-2D 的光照圖（three.js 那一層，薄的）：把場景描述的 lights（lights.js）畫成一張「從正上方看的」地面光照圖——每個光源一片貼地的圓，加法疊起來。
// 呼叫者：three_post.js（每幀先畫這張，合成時照每個像素的「腳底」位置取樣；post_desc.js 檔頭的腳底規則）。
// 光的形狀跟 1.10 的光照圖一樣（src/render/lighting.js 的放射漸層：中心 1、0.4 半徑處 0.45、邊緣 0；顏色 × min(1, 強度)）。
// 地面圖自己的光（陽光光池、發光菇：ground.js 畫地面時用房間的種子決定，只有繪製後端拿得到）也一起畫，不閃爍（1.10 的發光菇有一點點閃）。
// 範圍：以鏡頭看的地面點為中心、邊長 SPAN 單位的正方形（整個畫面看得到的地板＋土坡都在裡面，縮放 0.8 也夠）；光源再多也只是一次繪製呼叫。

import * as THREE from "../../vendor/three/three.module.min.js";

/** 光照圖涵蓋的邊長（世界單位）與解析度（像素）。 */
export const SPAN = 80, SIZE = 256;
const MAX = 1024;

const VERT = /* glsl */ `
attribute vec4 aLight; attribute vec3 aColor; // aLight＝(x, y, 半徑, 強度)（世界單位）
uniform vec3 uRect; // (中心 x, 中心 y, 半邊長)
varying vec2 vP; varying vec3 vC;
void main() {
  vP = uv * 2.0 - 1.0;
  vC = aColor * min(1.0, aLight.w);
  vec2 w = aLight.xy + vP * aLight.z;
  gl_Position = vec4((w - uRect.xy) / uRect.z, 0.0, 1.0);
}`;
const FRAG = /* glsl */ `
varying vec2 vP; varying vec3 vC;
void main() {
  float d = length(vP);
  if (d >= 1.0) discard;
  float a = d < 0.4 ? mix(1.0, 0.45, d / 0.4) : mix(0.45, 0.0, (d - 0.4) / 0.6);
  gl_FragColor = vec4(vC * a, 1.0);
}`;

/** renderer＝WebGLRenderer。回傳 { target, rect, draw(desc) }：rect＝這一幀光照圖的 (中心 x, 中心 y, 半邊長)，合成時用同一個換算取樣。 */
export function createLightMap(renderer) {
  const target = new THREE.WebGLRenderTarget(SIZE, SIZE, { type: THREE.HalfFloatType, depthBuffer: false, magFilter: THREE.LinearFilter, minFilter: THREE.LinearFilter });
  const scene = new THREE.Scene(), cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const quad = new THREE.PlaneGeometry(1, 1);
  const geo = new THREE.InstancedBufferGeometry();
  geo.index = quad.index; geo.setAttribute("position", quad.attributes.position); geo.setAttribute("uv", quad.attributes.uv);
  const aLight = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4).setUsage(THREE.DynamicDrawUsage);
  const aColor = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 3), 3).setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute("aLight", aLight); geo.setAttribute("aColor", aColor);
  const rect = new THREE.Vector3(0, 0, SPAN / 2);
  const mat = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms: { uRect: { value: rect } }, blending: THREE.AdditiveBlending, depthTest: false, depthWrite: false, transparent: true });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  scene.add(mesh);
  const black = new THREE.Color(0, 0, 0);

  return {
    target, rect,
    /** 畫這一幀的光照圖（desc＝場景描述；沒有房間＝全黑）；extra＝地面圖自己的光（先畫，同 1.10 的順序）。 */
    draw(desc, extra = []) {
      const lights = desc ? (extra.length ? [...extra, ...desc.lights] : desc.lights) : [];
      const n = Math.min(MAX, lights.length);
      if (desc) rect.set(desc.camera.target[0], desc.camera.target[2], SPAN / 2);
      for (let i = 0; i < n; i++) {
        const l = lights[i];
        aLight.setXYZW(i, l.x, l.y, l.r, l.intensity);
        aColor.setXYZ(i, l.color[0], l.color[1], l.color[2]);
      }
      geo.instanceCount = n;
      if (n) { aLight.clearUpdateRanges(); aLight.addUpdateRange(0, n * 4); aLight.needsUpdate = true; aColor.clearUpdateRanges(); aColor.addUpdateRange(0, n * 3); aColor.needsUpdate = true; }
      mesh.visible = n > 0;
      const prevColor = renderer.getClearColor(new THREE.Color()), prevAlpha = renderer.getClearAlpha();
      renderer.setRenderTarget(target);
      renderer.setClearColor(black, 1);
      renderer.clear(true, false, false);
      if (n) renderer.render(scene, cam);
      renderer.setClearColor(prevColor, prevAlpha);
    },
    dispose() { target.dispose(); geo.dispose(); mat.dispose(); },
  };
}
