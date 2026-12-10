// HD-2D 的光影與後製（three.js 那一層）：場景先畫到一張有深度的貼圖，再照場景描述的 post（post_desc.js）做——
//   0. 場景畫兩次（同一個鏡頭、同一份深度）：一般那一層（立牌、地形、特效的顏色那一半、預警的底色）畫到有深度的貼圖；
//      自發光那一層（EMISSIVE_LAYER：特效的光那一半、預警的外框、地面記號的光）畫到另一張「自發光」貼圖——同 1.10 的 emissive 畫布（issue #51）。
//   1. 合成（全解析度）：從深度還原每個像素在世界裡的位置（地形與樹存的是「地面深度」，depth_rule.js pointFromDepth；樹在場景的 alpha 寫 TREE_MARK，直接用視線跟樹平面的交點）→ 找「腳底」（post_desc.js 的 footOf，同一個算法）→
//      光＝環境光（影子裡剩 shadowDark）＋光照圖（three_lights.js）→ 1.10 的柔性上限 → 乘上顏色；霧（離鏡頭遠、低於地面）；再加自發光（post_desc.js composePixel）；景深的模糊程度寫在 alpha。
//   2. 景深：一半解析度的模糊畫面（橫、直各一次），最後照模糊程度混合（玩家設定關掉＝這兩步不做）。
//   3. 泛光：四分之一解析度取亮部（真的很亮的地方＋自發光，post_desc.js bloomSource）、模糊，再往下一半模糊一次，兩張照 1.10 的比例加回去（1.10 的 620 寬畫面的一半／四分之一＝這裡 1240 寬的四分之一／八分之一）。
//   2、3 的「一半／四分之一／八分之一」都照參考寬 POST_REF_W（1240）算，畫面再寬也一樣（S13）。
//   4. 最後（畫到螢幕）：衝擊波扭曲、色差、泛光、調色、褪色、柔和色調映射、暈影、白閃、顆粒——數字照 1.10 的 src/render/post.js FINAL。
// 手感常數（泛光門檻、強度、影子深淺）在 post_desc.js 的 LOOK，這裡只照著用。
// 覆蓋層（#37：血條、傷害數字…）畫在這一切之後，不會被景深、泛光弄糊。
// 呼叫者：three_scene.js（resize、每幀 render）。docs/hd2d/S8_LIGHT_POST.md。

import * as THREE from "../../vendor/three/three.module.min.js";
import { createLightMap } from "./three_lights.js";
import { TREE_PULL, TREE_MARK_MAX, STRUCT_MARK } from "./depth_rule.js";
import { TREE_LEAN } from "./scenery.js";
import { LOOK } from "./post_desc.js";

/** 自發光那一層的編號（three.js 的 layers）：鏡頭平常只看第 0 層，自發光那一次畫才看這一層。 */
export const EMISSIVE_LAYER = 1;
/**
 * 自發光的網格（同 1.10 畫進 emissive 畫布的東西：特效的光那一半、預警的外框、地面記號的光）：只放在自發光那一層——
 * 不畫進受光的畫面、不乘光照圖，合成時加上去，泛光照 1.10 的比例取它。材質用加亮混色（fx_mesh.js、three_scene.js 呼叫）。
 */
export function markEmissive(mesh) {
  mesh.layers.set(EMISSIVE_LAYER);
  return mesh;
}

/**
 * 景深與泛光的模糊畫面照這個寬度算（一半＝620、四分之一＝310、八分之一＝155），不管畫面本身多大（S13 效能優化）：
 * #36 的模糊大小是在內部解析度 1240 調的；畫面改成高解析度後模糊的畫面照舊大小，在畫面上看起來一樣寬，也不會跟著解析度變貴。
 * 合成與最後那一步照畫面的全解析度（清楚的部分是高解析度）。
 */
export const POST_REF_W = 1240;

const VERT = /* glsl */ `varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;

// 合成：光、影子、霧、景深的模糊程度
const COMPOSITE = /* glsl */ `
#define TREE_PULL ${TREE_PULL.toFixed(4)}
#define TREE_MARK_MAX ${TREE_MARK_MAX.toFixed(4)}
#define STRUCT_MARK ${STRUCT_MARK.toFixed(4)}
#define TREE_SIN ${Math.sin((TREE_LEAN * Math.PI) / 180).toFixed(6)}
#define TREE_COS ${Math.cos((TREE_LEAN * Math.PI) / 180).toFixed(6)}
uniform sampler2D tScene, tDepth, tLight, tTerrain, tGlow;
uniform mat4 uInvViewProj;
uniform vec3 uEye, uUp, uFwd, uLightRect, uAmbient, uFogColor;
uniform vec4 uTerrain;      // (x0, y0, cell, 0)
uniform vec2 uTerrainSize;  // (cols, rows)
uniform vec4 uDof;          // (near, far, pitNear, pitFar)
uniform vec4 uMarch;        // (step, steps, onGround, dofOn)
uniform vec4 uFog;          // (near, far, max, belowMax)
uniform vec2 uFogBelow;     // (below, deep)
uniform float uShadows, uShadowDark, uHasTerrain;
varying vec2 vUv;
vec4 terr(vec2 p) { return texture2D(tTerrain, ((p - uTerrain.xy) / uTerrain.z + 0.5) / uTerrainSize); } // (高度, 離可走格多遠, 照得到太陽幾成, -)
// p 在不在地形的網格上（issue #52）：網格的三角形在格子四個頂點的高度之間（雙線性取樣在陡坡、崖面會差很多，不能只比一個取樣）
bool onTerrain(vec3 p) {
  vec2 g = floor((p.xz - uTerrain.xy) / uTerrain.z) + 0.5;
  float a = texture2D(tTerrain, g / uTerrainSize).x, b = texture2D(tTerrain, (g + vec2(1.0, 0.0)) / uTerrainSize).x;
  float c = texture2D(tTerrain, (g + vec2(0.0, 1.0)) / uTerrainSize).x, d = texture2D(tTerrain, (g + vec2(1.0, 1.0)) / uTerrainSize).x;
  return p.y > min(min(a, b), min(c, d)) - uMarch.z && p.y < max(max(a, b), max(c, d)) + uMarch.z;
}
float blurAt(vec4 t) { return max(smoothstep(uDof.z, uDof.w, -t.x), smoothstep(uDof.x, uDof.y, t.y)); }
void main() {
  vec4 s = texture2D(tScene, vUv);
  vec3 glow = texture2D(tGlow, vUv).rgb; // 自發光：不乘光、不進霧，最後加上去（1.10 的 s × l ＋ e）
  float depth = texture2D(tDepth, vUv).x;
  if (depth >= 0.99999) { gl_FragColor = vec4(uFogColor + glow, 1.0); return; }
  vec4 w = uInvViewProj * vec4(vUv * 2.0 - 1.0, depth * 2.0 - 1.0, 1.0);
  vec3 pv = w.xyz / w.w; // 視線上「真的深度」＝存的值的那一點：角色的立牌（整片＝腳底的深度、面向鏡頭）就是立牌上那一點
  // 地面深度（depth_rule.js，issue #52）：地形與樹存的是「正下方地面那一點」的深度 → 換成世界 y → 同一條視線上世界 y 一樣的點（地形：就是地形上那一點）
  vec3 rd = pv - uEye;
  float gy = uEye.z + (dot(rd, uFwd) + uFwd.y * uEye.y) / uFwd.z;
  vec3 pf = uEye + rd * ((gy - uEye.z) / rd.z);
  bool onT = uHasTerrain > 0.5 && (onTerrain(pf) || abs(s.a - STRUCT_MARK) < 0.04); // 構件（橋、階梯…，issue #63）也是地面深度：照地形還原
  vec3 p = onT ? pf : pv; // 地形的像素用 pf；角色的立牌（與沒有地形時）照舊
  vec2 foot = p.xz; vec4 ft = vec4(0.0, 0.0, 1.0, 0.0); float coc = 0.0;
  if (uHasTerrain > 0.5 && !onT && s.a < TREE_MARK_MAX) {
    // 樹（場景 alpha 是 TREE_MARK）：地面深度不是真的深度 → 視線跟樹的立牌平面（後仰 TREE_LEAN、腳底那一排）的交點＝樹上那一點，腳底＝那一排
    float ty = gy + TREE_PULL / uFwd.z; // 樹的深度往鏡頭拉了 TREE_PULL：腳底那一排再往北一點（uFwd.z < 0）
    float fh = terr(vec2(pf.x, ty)).x;
    vec3 q = pf;
    for (int k = 0; k < 2; k++) { // 腳底的高度照交點的 x 再取一次
      float kk = -(TREE_SIN * (uEye.y - fh) + TREE_COS * (uEye.z - ty)) / (TREE_SIN * rd.y + TREE_COS * rd.z);
      q = uEye + rd * kk;
      fh = terr(vec2(q.x, ty)).x;
    }
    foot = vec2(q.x, ty); ft = terr(foot); coc = blurAt(ft);
    p = q;
  } else if (uHasTerrain > 0.5) {
    // 腳底（post_desc.js footOf）：沿鏡頭上方往下走，每次從上面碰到地形都是候選，取最清楚的
    vec4 t0 = terr(p.xz);
    float d = p.y - t0.x;
    bool found = abs(d) < uMarch.z;
    ft = t0; coc = blurAt(t0);
    float best = found ? coc : 2.0;
    vec3 prevQ = p; float prevD = d;
    for (int k = 1; k <= 16; k++) {
      if (float(k) > uMarch.y) break;
      vec3 q = p - uUp * (uMarch.x * float(k));
      vec4 tq = terr(q.xz);
      float dq = q.y - tq.x;
      if ((prevD >= 0.0) != (dq >= 0.0)) { // 穿過地形表面（兩個方向；同 post_desc.js footOf）
        vec2 c = mix(prevQ.xz, q.xz, prevD / (prevD - dq));
        vec4 tc = terr(c);
        float b = blurAt(tc);
        if (b < best) { best = b; foot = c; ft = tc; }
        if (best <= 0.0) break; // 已經最清楚了（景深關著也照同一個規則找腳底：光與影子才跟景深開著時一樣）
      }
      prevQ = q; prevD = dq;
    }
    if (best <= 1.0) coc = best; else foot = p.xz;
  }
  // 光：環境光（影子裡剩幾成）＋光照圖，1.10 的柔性上限（0.5 → 原色）。地形自己的像素取自己那一點的光與影子（post_desc.js lightSpot；景深的腳底可能跑到南邊很遠的地板，審查修正 R9 #12）
  vec2 lf = onT ? p.xz : foot; vec4 lt = onT ? terr(p.xz) : ft;
  float lit = mix(1.0, lt.z, uShadows);
  vec3 raw = uAmbient * mix(uShadowDark, 1.0, lit) + texture2D(tLight, (lf - uLightRect.xy) / uLightRect.z * 0.5 + 0.5).rgb;
  raw = min(raw, vec3(1.0));
  vec3 l = raw * 2.0 * 1.6 / (1.0 + 1.2 * raw);
  vec3 col = s.rgb * l;
  // 霧：離鏡頭遠的、低於地面的（斷崖下面）
  float f = smoothstep(uFog.x, uFog.y, distance(p, uEye)) * uFog.z;
  f = max(f, smoothstep(uFogBelow.x, uFogBelow.y, -min(p.y, ft.x)) * uFog.w);
  col = mix(col, uFogColor, f) + glow;
  if (abs(s.a - STRUCT_MARK) < 0.04) coc = 0.0; // 構件（橋、階梯、木樁）不糊（post_desc.js cocAt；審查修正 R9 #7）
  gl_FragColor = vec4(col, uMarch.w > 0.5 ? coc : 0.0);
}`;

// 一個方向的模糊（同 1.10 的 BLUR）
const BLUR = /* glsl */ `
uniform sampler2D tMap; uniform vec2 dir; varying vec2 vUv;
void main() {
  vec4 c = texture2D(tMap, vUv) * 0.2270270270;
  c += texture2D(tMap, vUv + dir * 1.3846153846) * 0.3162162162;
  c += texture2D(tMap, vUv - dir * 1.3846153846) * 0.3162162162;
  c += texture2D(tMap, vUv + dir * 3.2307692308) * 0.0702702703;
  c += texture2D(tMap, vUv - dir * 3.2307692308) * 0.0702702703;
  gl_FragColor = c;
}`;

// 取亮部（同 1.10 的 BRIGHT：真的很亮的地方 × bloomBright＋自發光 × bloomEmissive；post_desc.js bloomSource）
// spread＝0：四分之一解析度剛好是畫面的 1/4（畫面 ≤ 參考寬）→ 四個雙線性取樣＝16 個像素，同 #36。
// spread > 0：畫面比參考寬大，一格泛光蓋住畫面 4 格以上 → 4×4 個雙線性取樣、間隔 spread 個畫面像素，整格都取到（小亮點才不會時有時無；S13）。
const BRIGHT = /* glsl */ `
uniform sampler2D tLit, tGlow; uniform vec2 texel; uniform float spread; uniform vec4 uLook; varying vec2 vUv; // uLook＝(門檻, knee, 很亮的取幾成, 自發光取幾成)
void main() {
  vec3 c = vec3(0.0), e = vec3(0.0);
  if (spread <= 0.0) {
    for (int i = 0; i < 4; i++) { // 四分之一解析度：四個雙線性取樣＝16 個像素
      vec2 o = vec2(i == 1 || i == 3 ? 1.0 : -1.0, i >= 2 ? 1.0 : -1.0) * texel;
      c += texture2D(tLit, vUv + o).rgb; e += texture2D(tGlow, vUv + o).rgb;
    }
    c *= 0.25; e *= 0.25;
  } else {
    for (int i = 0; i < 16; i++) {
      vec2 o = (vec2(float(i - (i / 4) * 4), float(i / 4)) - 1.5) * spread * texel;
      c += texture2D(tLit, vUv + o).rgb; e += texture2D(tGlow, vUv + o).rgb;
    }
    c *= 0.0625; e *= 0.0625;
  }
  float lum = dot(c, vec3(0.299, 0.587, 0.114));
  gl_FragColor = vec4(c * smoothstep(uLook.x, uLook.x + uLook.y, lum) * uLook.z + e * uLook.w, 1.0);
}`;

// 最後：照 1.10 的 FINAL
const FINAL = /* glsl */ `
uniform sampler2D tLit, tBlur, tBloomA, tBloomB;
uniform vec2 res;
uniform float time, aberration, flash, bloomStrength, desat, dofOn;
uniform vec2 bloomMix; // 四分之一、八分之一那兩張各乘多少（post_desc.js LOOK）
uniform vec3 flashColor;
uniform vec4 wave;
varying vec2 vUv;
float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
vec3 sharpOrSoft(vec2 q) {
  vec4 s = texture2D(tLit, q);
  if (dofOn < 0.5) return s.rgb;
  return mix(s.rgb, texture2D(tBlur, q).rgb, smoothstep(0.0, 1.0, s.a));
}
void main() {
  vec2 c = vUv - 0.5;
  vec2 q = vUv;
  if (wave.w > 0.0) { // 衝擊波扭曲
    vec2 d = q - wave.xy;
    d.x *= res.x / res.y;
    float r = length(d);
    float ring = smoothstep(0.06, 0.0, abs(r - wave.z));
    q -= normalize(d + 1e-5) * ring * wave.w * 0.02 * vec2(res.y / res.x, 1.0);
  }
  vec3 col;
  if (aberration > 0.001) {
    vec2 off = c * aberration * 0.012;
    col = vec3(sharpOrSoft(q + off).r, sharpOrSoft(q).g, sharpOrSoft(q - off).b);
  } else col = sharpOrSoft(q);
  col += (texture2D(tBloomA, q).rgb * bloomMix.x + texture2D(tBloomB, q).rgb * bloomMix.y) * bloomStrength;
  float lum = dot(col, vec3(0.299, 0.587, 0.114));
  col *= mix(vec3(0.86, 0.98, 1.08), vec3(1.08, 1.0, 0.86), smoothstep(0.15, 0.8, lum)); // 暗部偏青藍、亮部偏暖金
  col = mix(col, vec3(lum), desat);
  col = col / (1.0 + col * 0.18) * 1.12;
  float v = smoothstep(0.95, 0.25, length(c * vec2(1.0, 0.85)));
  col *= mix(0.55, 1.0, v);
  col = mix(col, flashColor, flash);
  col += (hash(floor(vUv * res) + time) - 0.5) * 0.025;
  gl_FragColor = vec4(col, 1.0);
}`;

/** 地形資訊貼圖：每個頂點一格（高度、離可走格多遠、照得到太陽幾成）。terrain＝terrain.js；shadow＝shadows.js（null＝全亮）。 */
function terrainTexture(terrain, shadow) {
  const { cols, rows, heights, dist } = terrain;
  const data = new Uint16Array(cols * rows * 4), half = THREE.DataUtils.toHalfFloat;
  for (let i = 0; i < cols * rows; i++) {
    data[i * 4] = half(heights[i]); data[i * 4 + 1] = half(Math.min(dist[i], 60)); data[i * 4 + 2] = half(shadow ? shadow.lit[i] : 1); data[i * 4 + 3] = half(1);
  }
  const tex = new THREE.DataTexture(data, cols, rows, THREE.RGBAFormat, THREE.HalfFloatType);
  tex.magFilter = tex.minFilter = THREE.LinearFilter; tex.generateMipmaps = false;
  tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.needsUpdate = true;
  return tex;
}

export function createPost(renderer) {
  const quadScene = new THREE.Scene(), quadCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), null);
  quad.frustumCulled = false;
  quadScene.add(quad);
  const mat = (frag, uniforms) => new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: frag, uniforms, depthTest: false, depthWrite: false });
  const lightMap = createLightMap(renderer);
  const v2 = () => new THREE.Vector2(), v3 = () => new THREE.Vector3(), v4 = () => new THREE.Vector4();
  const composite = mat(COMPOSITE, {
    tScene: { value: null }, tDepth: { value: null }, tLight: { value: lightMap.target.texture }, tTerrain: { value: null }, tGlow: { value: null },
    uInvViewProj: { value: new THREE.Matrix4() }, uEye: { value: v3() }, uUp: { value: v3() }, uFwd: { value: v3() }, uLightRect: { value: lightMap.rect }, uAmbient: { value: v3() }, uFogColor: { value: v3() },
    uTerrain: { value: v4() }, uTerrainSize: { value: v2() }, uDof: { value: v4() }, uMarch: { value: v4() }, uFog: { value: v4() }, uFogBelow: { value: v2() },
    uShadows: { value: 1 }, uShadowDark: { value: 0.6 }, uHasTerrain: { value: 0 },
  });
  const blur = mat(BLUR, { tMap: { value: null }, dir: { value: v2() } });
  const bright = mat(BRIGHT, { tLit: { value: null }, tGlow: { value: null }, texel: { value: v2() }, spread: { value: 0 }, uLook: { value: new THREE.Vector4(LOOK.bloomThreshold, LOOK.bloomKnee, LOOK.bloomBright, LOOK.bloomEmissive) } });
  const final = mat(FINAL, {
    tLit: { value: null }, tBlur: { value: null }, tBloomA: { value: null }, tBloomB: { value: null }, res: { value: v2() },
    time: { value: 0 }, aberration: { value: 0 }, flash: { value: 0 }, bloomStrength: { value: 0.85 }, desat: { value: 0 }, dofOn: { value: 1 },
    flashColor: { value: v3() }, wave: { value: v4() }, bloomMix: { value: new THREE.Vector2(LOOK.bloomNear, LOOK.bloomFar) },
  });

  let rt = null, w = 0, h = 0, rw = 0, rh = 0; // rw×rh＝模糊用的「參考大小」：畫面比 POST_REF_W 寬時照 POST_REF_W 算（S13）
  function ensure(width, height) {
    if (width === w && height === h && rt) return;
    w = width; h = height;
    const k = Math.min(1, POST_REF_W / w);
    rw = Math.round(w * k); rh = Math.round(h * k);
    if (rt) for (const t of Object.values(rt)) t.dispose();
    const lin = { magFilter: THREE.LinearFilter, minFilter: THREE.LinearFilter, depthBuffer: false };
    const hw = Math.max(2, rw >> 1), hh = Math.max(2, rh >> 1), qw = Math.max(2, rw >> 2), qh = Math.max(2, rh >> 2), ew = Math.max(2, rw >> 3), eh = Math.max(2, rh >> 3);
    const depth = new THREE.DepthTexture(w, h, THREE.UnsignedIntType);
    rt = {
      scene: new THREE.WebGLRenderTarget(w, h, { magFilter: THREE.LinearFilter, minFilter: THREE.LinearFilter, depthTexture: depth }),
      glow: new THREE.WebGLRenderTarget(w, h, { magFilter: THREE.LinearFilter, minFilter: THREE.LinearFilter, depthTexture: depth }), // 自發光：跟場景共用同一份深度（被前面的東西擋住的光不畫），只測不寫
      lit: new THREE.WebGLRenderTarget(w, h, lin),
      halfA: new THREE.WebGLRenderTarget(hw, hh, lin), halfB: new THREE.WebGLRenderTarget(hw, hh, lin),
      qA: new THREE.WebGLRenderTarget(qw, qh, lin), qB: new THREE.WebGLRenderTarget(qw, qh, lin),
      eA: new THREE.WebGLRenderTarget(ew, eh, lin), eB: new THREE.WebGLRenderTarget(ew, eh, lin),
    };
  }
  const pass = (material, target) => { quad.material = material; renderer.setRenderTarget(target); renderer.render(quadScene, quadCam); };
  /** 一個方向的模糊；sw×sh＝取樣距離的單位（不給＝來源的大小；來源是全解析度的那張時給參考大小，模糊在畫面上的寬度才不跟著解析度變窄）。 */
  const blurPass = (src, dst, dx, dy, sw = src.width, sh = src.height) => { blur.uniforms.tMap.value = src.texture; blur.uniforms.dir.value.set(dx / sw, dy / sh); pass(blur, dst); };

  // 地形資訊：景物或它的影子換了才重建
  let terrKey = null, terrTex = null;
  function syncTerrain(scenery, shadow) {
    const key = scenery ? `${scenery.key}|${shadow ? "s" : "-"}` : null;
    if (key === terrKey && (!shadow || terrTex?.userData.shadow === shadow)) return;
    terrTex?.dispose(); terrTex = null; terrKey = key;
    if (!scenery) return;
    const t = scenery.terrain;
    terrTex = terrainTexture(t, shadow);
    terrTex.userData.shadow = shadow;
    composite.uniforms.uTerrain.value.set(t.x0, t.y0, t.cell, 0);
    composite.uniforms.uTerrainSize.value.set(t.cols, t.rows);
  }

  const size = new THREE.Vector2(), inv = new THREE.Matrix4(), black = new THREE.Color(0, 0, 0), keepColor = new THREE.Color();
  /** 自發光那一次：只畫 EMISSIVE_LAYER，畫到 rt.glow（先清成黑色；深度是場景剛畫好的那一份，不清）。 */
  function drawGlow(scene, camera) {
    const mask = camera.layers.mask, autoClear = renderer.autoClear, keepAlpha = renderer.getClearAlpha();
    renderer.getClearColor(keepColor);
    renderer.setRenderTarget(rt.glow);
    renderer.setClearColor(black, 1);
    renderer.clear(true, false, false);
    renderer.autoClear = false;
    camera.layers.set(EMISSIVE_LAYER);
    renderer.render(scene, camera);
    camera.layers.mask = mask; renderer.autoClear = autoClear;
    renderer.setClearColor(keepColor, keepAlpha);
  }
  return {
    /**
     * 畫一幀：scene 用 camera 畫到有深度的貼圖，再照 desc.post 做光影與後製、畫到螢幕。
     * desc＝場景描述（沒有房間＝null：直接畫到螢幕，不做後製）；groundLights＝地面圖自己的光（陽光光池、發光菇；three_scene.js 進房時從 ground.js 拿到）。
     */
    render(scene, camera, desc, groundLights = []) {
      if (!desc?.post) { renderer.setRenderTarget(null); renderer.render(scene, camera); return; }
      renderer.getDrawingBufferSize(size);
      ensure(size.x, size.y);
      const P = desc.post, cu = composite.uniforms, fu = final.uniforms;
      lightMap.draw(desc, groundLights);
      renderer.setRenderTarget(rt.scene);
      renderer.render(scene, camera);
      drawGlow(scene, camera);
      // 合成
      syncTerrain(desc.scenery, desc.sceneShadow);
      cu.tScene.value = rt.scene.texture; cu.tDepth.value = rt.scene.depthTexture; cu.tGlow.value = rt.glow.texture; cu.tTerrain.value = terrTex; cu.uHasTerrain.value = terrTex ? 1 : 0;
      inv.multiplyMatrices(camera.matrixWorld, camera.projectionMatrixInverse);
      cu.uInvViewProj.value.copy(inv);
      cu.uEye.value.set(...desc.camera.eye); cu.uUp.value.set(...desc.camera.up); cu.uFwd.value.set(...desc.camera.forward);
      cu.uAmbient.value.set(...P.ambient); cu.uFogColor.value.set(...P.fog.color);
      cu.uDof.value.set(P.dof.near, P.dof.far, P.dof.pitNear, P.dof.pitFar);
      cu.uMarch.value.set(P.dof.step, P.dof.steps, 0.06, P.dof.on ? 1 : 0);
      cu.uFog.value.set(P.fog.near, P.fog.far, P.fog.max, P.fog.belowMax); cu.uFogBelow.value.set(P.fog.below, P.fog.deep);
      cu.uShadows.value = desc.sceneShadow ? P.shadows : 0; cu.uShadowDark.value = P.shadowDark;
      pass(composite, rt.lit);
      // 景深：一半解析度的模糊畫面
      if (P.dof.on) { blurPass(rt.lit, rt.halfA, 1.5, 0, rw, rh); blurPass(rt.halfA, rt.halfB, 0, 1.5); }
      // 泛光：四分之一解析度
      // 畫面 ≤ 參考寬：同 #36（±1 個畫面像素、四個取樣）；更寬：4×4 個取樣、間隔 寬÷參考寬 個畫面像素，蓋滿一格泛光（＝畫面的 4 × 寬÷參考寬 格）
      bright.uniforms.tLit.value = rt.lit.texture; bright.uniforms.tGlow.value = rt.glow.texture;
      bright.uniforms.texel.value.set(1 / w, 1 / h); bright.uniforms.spread.value = w > rw ? w / rw : 0;
      pass(bright, rt.qA);
      blurPass(rt.qA, rt.qB, 1, 0); blurPass(rt.qB, rt.qA, 0, 1); // 同 1.10 的 halfA
      blurPass(rt.qA, rt.eA, 1.5, 0); blurPass(rt.eA, rt.eB, 0, 2); blurPass(rt.eB, rt.eA, 2, 0); // 同 1.10 的 quarterA
      // 最後（畫到螢幕）
      fu.tLit.value = rt.lit.texture; fu.tBlur.value = rt.halfB.texture; fu.tBloomA.value = rt.qA.texture; fu.tBloomB.value = rt.eA.texture;
      fu.res.value.set(w, h); fu.time.value = (performance.now() / 1000) % 1000;
      fu.aberration.value = P.aberration; fu.flash.value = P.flash; fu.flashColor.value.set(...P.flashColor); fu.desat.value = P.desat;
      fu.bloomStrength.value = P.bloom; fu.dofOn.value = P.dof.on ? 1 : 0;
      if (P.wave) fu.wave.value.set(...P.wave); else fu.wave.value.set(0, 0, 0, 0);
      pass(final, null);
    },
    dispose() { if (rt) for (const t of Object.values(rt)) t.dispose(); terrTex?.dispose(); lightMap.dispose(); },
  };
}
