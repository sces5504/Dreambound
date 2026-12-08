// HD-2D 試作的後製（demos/hd2d/proto.js 呼叫）：場景先畫到一張有深度的貼圖，再做景深（離焦點越遠越模糊）、泛光、暈影、調色。
// 丟棄式的試作程式：正式版會重寫。只用 three.js 核心（沒有用它的附加後製套件）。

import * as THREE from "../../src/vendor/three/three.module.min.js";

const VERT = `varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;

// 亮的部分取出來（泛光的來源）
const BRIGHT = `
uniform sampler2D tScene; uniform float threshold; varying vec2 vUv;
void main() {
  vec3 c = texture2D(tScene, vUv).rgb;
  float l = max(c.r, max(c.g, c.b));
  gl_FragColor = vec4(c * smoothstep(threshold, threshold + 0.35, l), 1.0);
}`;

// 一個方向的模糊（跑兩次：橫、直）
const BLUR = `
uniform sampler2D tMap; uniform vec2 dir; varying vec2 vUv;
void main() {
  vec3 c = texture2D(tMap, vUv).rgb * 0.227;
  c += (texture2D(tMap, vUv + dir * 1.385).rgb + texture2D(tMap, vUv - dir * 1.385).rgb) * 0.316;
  c += (texture2D(tMap, vUv + dir * 3.231).rgb + texture2D(tMap, vUv - dir * 3.231).rgb) * 0.070;
  gl_FragColor = vec4(c, 1.0);
}`;

// 最後合成：景深＋泛光＋暈影＋調色
const FINAL = `
uniform sampler2D tScene; uniform sampler2D tDepth; uniform sampler2D tBloom; uniform sampler2D tBlur;
uniform vec2 texel; uniform float near; uniform float far; uniform float focus; uniform float focusRange; uniform float dofStrength;
uniform float bloom; uniform float flash; uniform vec3 flashColor; uniform float time; uniform float vignette;
varying vec2 vUv;
float viewZ(vec2 uv) { float z = texture2D(tDepth, uv).x * 2.0 - 1.0; return 2.0 * near * far / (far + near - z * (far - near)); }
float cocAt(vec2 uv) { float d = viewZ(uv); return clamp((abs(d - focus) - focusRange) / (focus * 0.55), 0.0, 1.0); }
void main() {
  // 景深：清楚的畫面與一張縮小後模糊的畫面，照「離焦點多遠」混合（便宜：每個像素只多讀一次）
  float coc = cocAt(vUv) * dofStrength;
  vec3 col = mix(texture2D(tScene, vUv).rgb, texture2D(tBlur, vUv).rgb, smoothstep(0.0, 0.6, coc));
  col += texture2D(tBloom, vUv).rgb * bloom;
  // 調色：暗部偏冷、亮部偏暖（跟舊畫面的後製同一個方向）
  float l = dot(col, vec3(0.299, 0.587, 0.114));
  col = mix(col * vec3(0.92, 0.98, 1.08), col * vec3(1.07, 1.01, 0.92), smoothstep(0.15, 0.75, l));
  col = col / (1.0 + col * 0.18) * 1.14; // 柔和壓亮部
  vec2 q = vUv - 0.5;
  col *= 1.0 - vignette * smoothstep(0.25, 0.85, dot(q, q) * 2.0);
  col = mix(col, flashColor, clamp(flash, 0.0, 1.0) * 0.6);
  gl_FragColor = vec4(col, 1.0);
  #include <colorspace_fragment>
}`;

export function createPost(renderer) {
  const quadScene = new THREE.Scene();
  const quadCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), null);
  quad.frustumCulled = false;
  quadScene.add(quad);
  const mat = (frag, uniforms) => new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: frag, uniforms, depthTest: false, depthWrite: false });
  let rtScene = null, rtA = null, rtB = null, rtC = null, rtD = null, w = 0, h = 0;
  const bright = mat(BRIGHT, { tScene: { value: null }, threshold: { value: 0.78 } });
  const blur = mat(BLUR, { tMap: { value: null }, dir: { value: new THREE.Vector2() } });
  const final = mat(FINAL, {
    tScene: { value: null }, tDepth: { value: null }, tBloom: { value: null }, tBlur: { value: null }, texel: { value: new THREE.Vector2() },
    near: { value: 1 }, far: { value: 200 }, focus: { value: 30 }, focusRange: { value: 4 }, dofStrength: { value: 1 },
    bloom: { value: 0.7 }, flash: { value: 0 }, flashColor: { value: new THREE.Color(1, 1, 1) }, time: { value: 0 }, vignette: { value: 0.55 },
  });

  function resize(width, height) {
    if (width === w && height === h) return;
    w = width; h = height;
    for (const rt of [rtScene, rtA, rtB, rtC, rtD]) rt?.dispose();
    rtScene = new THREE.WebGLRenderTarget(w, h, { depthTexture: new THREE.DepthTexture(w, h), type: THREE.HalfFloatType, samples: 0 });
    rtScene.texture.minFilter = rtScene.texture.magFilter = THREE.LinearFilter;
    const bw = Math.max(2, w >> 2), bh = Math.max(2, h >> 2);
    rtA = new THREE.WebGLRenderTarget(bw, bh, { type: THREE.HalfFloatType });
    rtB = new THREE.WebGLRenderTarget(bw, bh, { type: THREE.HalfFloatType });
    rtC = new THREE.WebGLRenderTarget(Math.max(2, w >> 1), Math.max(2, h >> 1), { type: THREE.HalfFloatType }); // 景深用的模糊畫面（一半大小）
    rtD = new THREE.WebGLRenderTarget(Math.max(2, w >> 1), Math.max(2, h >> 1), { type: THREE.HalfFloatType });
  }
  const pass = (material, target) => { quad.material = material; renderer.setRenderTarget(target); renderer.render(quadScene, quadCam); };

  return {
    resize,
    /** 畫一幀。opts：focus（鏡頭到焦點的距離）、focusRange（前後多遠內是清楚的）、dof（0＝關）、flash、flashColor。 */
    render(scene, camera, opts = {}) {
      renderer.setRenderTarget(rtScene);
      renderer.render(scene, camera);
      bright.uniforms.tScene.value = rtScene.texture;
      pass(bright, rtA);
      for (let i = 0; i < 2; i++) {
        blur.uniforms.tMap.value = rtA.texture; blur.uniforms.dir.value.set((1 + i) / rtA.width, 0); pass(blur, rtB);
        blur.uniforms.tMap.value = rtB.texture; blur.uniforms.dir.value.set(0, (1 + i) / rtA.height); pass(blur, rtA);
      }
      if ((opts.dof ?? 1) > 0) {
        blur.uniforms.tMap.value = rtScene.texture; blur.uniforms.dir.value.set(1.2 / rtC.width, 0); pass(blur, rtC);
        blur.uniforms.tMap.value = rtC.texture; blur.uniforms.dir.value.set(0, 1.2 / rtC.height); pass(blur, rtD);
        blur.uniforms.tMap.value = rtD.texture; blur.uniforms.dir.value.set(2.4 / rtC.width, 0); pass(blur, rtC);
        blur.uniforms.tMap.value = rtC.texture; blur.uniforms.dir.value.set(0, 2.4 / rtC.height); pass(blur, rtD);
      }
      const u = final.uniforms;
      u.tBlur.value = rtD.texture;
      u.tScene.value = rtScene.texture; u.tDepth.value = rtScene.depthTexture; u.tBloom.value = rtA.texture;
      u.texel.value.set(1 / w, 1 / h);
      u.near.value = camera.near; u.far.value = camera.far;
      u.focus.value = opts.focus ?? 30; u.focusRange.value = opts.focusRange ?? 4; u.dofStrength.value = opts.dof ?? 1;
      u.flash.value = opts.flash ?? 0;
      if (opts.flashColor) u.flashColor.value.setRGB(...opts.flashColor);
      pass(final, null);
    },
  };
}
