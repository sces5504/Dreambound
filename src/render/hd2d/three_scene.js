// HD-2D 的 three.js 繪製後端（薄的一層）：把場景描述（scene_desc.js）畫出來——建立與重用網格、材質、貼圖。規則不寫在這裡。
// 呼叫者：view.js（resize、setWorld、draw），由 create_view.js 建立；applyPose 也給 tests/hd2d_view.test.mjs 驗「three.js 的鏡頭＝純函式」。
// 座標：世界 (x, y) ＝ three (x, 0, y)。地面是一片平面貼整張地面圖（ground.js）。
// 立牌：貼圖集（atlas.js）的每一頁一張貼圖、一個實例化網格（一頁一次繪製呼叫）；每個立牌是一個實例（腳底、大小、錨點、格的 UV、翻轉、淡出、變白、位移、裁切）。
//   著色器裡面向鏡頭後仰、深度一律用腳底那一點的深度（前後順序照腳底）。
// 上傳：新的一頁整頁傳一次；之後只把新格那一小塊用 copyTextureToTexture（texSubImage2D）傳上去。穩定狀態下一次都不傳（uploads 計數；量測頁顯示）。
// 影子、預警：地上的實例化平面（預警照判定形狀在著色器裡畫，最簡單的版本，#33 重做）。

import * as THREE from "../../vendor/three/three.module.min.js";
import { buildGround } from "../ground.js";

/** 把鏡頭姿態（camera.js）交給 three.js 的透視鏡頭。 */
export function applyPose(cam, pose) {
  cam.fov = pose.fov;
  cam.aspect = pose.aspect;
  cam.zoom = pose.zoom; // three.js 的 zoom 一樣是把 tan(半視野) 除以 zoom
  cam.near = 1; cam.far = 400;
  cam.position.set(pose.eye[0], pose.eye[1], pose.eye[2]);
  cam.up.set(0, 1, 0);
  cam.lookAt(pose.target[0], pose.target[1], pose.target[2]);
  cam.updateProjectionMatrix();
  cam.updateMatrixWorld();
}

const CLEAR = 0x0c1210; // 地面外的底色（同 1.10）
const MAX_STAND_INS = 256;

// 立牌：一片 1×1 的方塊（uv 0..1、左下 (0,0)），每個實例照格的大小與腳底錨點擺好、後仰；深度一律用腳底那一點的深度。
//   aFoot＝(腳底 x, 腳底 z, 位移 x, 位移 y)（世界單位；位移沿著立牌平面，y 往上）；aSize＝(寬, 高, 腳底在格裡的 x 比例, y 比例（從上算）)；
//   aUv＝(格在頁裡的 u, v, 寬, 高)；aMisc＝(左右翻, 淡出, 變白, 同腳底的前後 layer)；aMisc2＝(裁切：從腳往上露出幾成, 後仰的弧度)。
const BILLBOARD_VERT = /* glsl */ `
attribute vec4 aFoot; attribute vec4 aSize; attribute vec4 aUv; attribute vec4 aMisc; attribute vec2 aMisc2;
varying vec2 vUv; varying float vFade; varying float vWhite; varying float vHeight; varying float vLimit;
void main() {
  vec2 c = uv;
  float above = (c.y - (1.0 - aSize.w)) * aSize.y; // 腳底以上的高度（腳底以下的像素是負的：影子、袍角）
  float lx = (c.x - aSize.z) * aSize.x + aFoot.z;
  float ly = above + aFoot.w;
  float lean = aMisc2.y;
  vec3 foot = vec3(aFoot.x, 0.0, aFoot.y);
  vec3 p = foot + vec3(lx, ly * cos(lean), -ly * sin(lean));
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
  vec4 fd = projectionMatrix * viewMatrix * vec4(foot + vec3(0.0, 0.02, aMisc.w * 0.01), 1.0);
  gl_Position.z = fd.z / fd.w * gl_Position.w; // 整片用腳底的深度：上半身不會插進後面的東西；layer 讓武器排在身體前後
  float u = aMisc.x > 0.5 ? 1.0 - c.x : c.x;
  vUv = vec2(aUv.x + u * aUv.z, aUv.y + (1.0 - c.y) * aUv.w); // 頁的第 0 列是圖的最上面（DataTexture 不翻，第 0 列在 v＝0）
  vFade = aMisc.y; vWhite = aMisc.z;
  vHeight = above;
  vLimit = aMisc2.x >= 1.0 ? 1e6 : aSize.w * aSize.y * aMisc2.x; // 出生：只露出腳底以上這麼高
}`;
const BILLBOARD_FRAG = /* glsl */ `
uniform sampler2D uMap;
varying vec2 vUv; varying float vFade; varying float vWhite; varying float vHeight; varying float vLimit;
void main() {
  if (vHeight > vLimit) discard;
  vec4 t = texture2D(uMap, vUv);
  if (t.a < 0.5) discard;
  gl_FragColor = vec4(mix(t.rgb, vec3(1.0), vWhite), vFade);
}`;

// 影子：地上的橢圓（aShadow＝x, z, 半徑 x, 半徑 z；aAlpha＝濃度）。
const SHADOW_VERT = /* glsl */ `
attribute vec4 aShadow; attribute float aAlpha;
varying vec2 vP; varying float vA;
void main() {
  vP = uv * 2.0 - 1.0; vA = aAlpha;
  vec3 p = vec3(aShadow.x + vP.x * aShadow.z, 0.01, aShadow.y + vP.y * aShadow.w);
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
}`;
const SHADOW_FRAG = /* glsl */ `
varying vec2 vP; varying float vA;
void main() { if (dot(vP, vP) > 1.0) discard; gl_FragColor = vec4(0.016, 0.024, 0.031, vA); }`;

// 預警：地上的一塊（aBox＝中心 x, z, 半寬, 半高（形狀自己的座標）；aRot＝轉角；aShape＝(種類 0 圓 1 扇 2 矩形 3 橢圓, a, b, c)；
// aFill＝(底色, 進度 k)；aEdge＝(外框色, 持續區域)）。畫法照 1.10：淡底＋往外填滿＋外框，快命中時外框閃白。
const TELE_VERT = /* glsl */ `
attribute vec4 aBox; attribute float aRot; attribute vec4 aShape; attribute vec4 aFill; attribute vec4 aEdge;
varying vec2 vP; varying vec4 vShape; varying vec4 vFill; varying vec4 vEdge;
void main() {
  vP = (uv * 2.0 - 1.0) * aBox.zw;
  vec2 d = vec2(cos(aRot), sin(aRot));
  vec2 w = aBox.xy + d * vP.x + vec2(-d.y, d.x) * vP.y;
  vShape = aShape; vFill = aFill; vEdge = aEdge;
  gl_Position = projectionMatrix * viewMatrix * vec4(w.x, 0.015, w.y, 1.0);
}`;
const TELE_FRAG = /* glsl */ `
varying vec2 vP; varying vec4 vShape; varying vec4 vFill; varying vec4 vEdge;
const float EW = 0.08;
void main() {
  float kind = vShape.x, k = vFill.w;
  bool inside, edge, inner;
  if (kind < 0.5) { float r = vShape.y, d = length(vP); inside = d <= r; edge = d > r - EW; inner = d <= r * k; }
  else if (kind < 1.5) {
    float r = vShape.y, d = length(vP), a = atan(vP.y, vP.x) - vShape.z;
    a = abs(mod(a + 3.14159265, 6.2831853) - 3.14159265);
    inside = d <= r && a <= vShape.w; edge = d > r - EW || (vShape.w - a) * d < EW; inner = d <= r * k;
  } else if (kind < 2.5) {
    vec2 h = vec2(vShape.y, vShape.z) * 0.5;
    inside = abs(vP.x) <= h.x && abs(vP.y) <= h.y; edge = abs(vP.x) > h.x - EW || abs(vP.y) > h.y - EW; inner = vP.x + h.x <= vShape.y * k;
  } else {
    vec2 q = vP / vec2(vShape.y, vShape.z); float d = length(q);
    inside = d <= 1.0; edge = d > 1.0 - EW / min(vShape.y, vShape.z); inner = d <= k;
  }
  if (!inside) discard;
  bool zone = vEdge.w > 0.5;
  float fillA = (0.16 + k * 0.22) * 0.6;
  if (inner && !zone) fillA = 1.0 - (1.0 - fillA) * (1.0 - 0.32);
  vec4 col = vec4(vFill.rgb, fillA);
  if (edge) {
    vec3 e = vEdge.rgb;
    if (k > 0.82 && !zone) e = mix(e, vec3(1.0), (k - 0.82) * 4.0);
    col = vec4(e, (0.55 + k * 0.45) * 0.85);
  }
  gl_FragColor = col;
}`;

const KIND = { circle: 0, arc: 1, rect: 2, ellipse: 3 };

/** 實例化的屬性：照需要的數量長大（翻倍）。 */
function growAttrs(geo, defs, cap) {
  for (const [name, size] of defs) {
    const a = new THREE.InstancedBufferAttribute(new Float32Array(cap * size), size);
    a.setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute(name, a);
  }
}

/** 包住 WebGL 的貼圖上傳函式，數每次呼叫與位元組（證明穩定狀態沒有重傳；量測頁看）。 */
function countUploads(gl) {
  const count = { calls: 0, bytes: 0 };
  const wrap = (name, bytesOf) => {
    const fn = gl[name];
    if (typeof fn !== "function") return;
    gl[name] = function (...args) { count.calls++; count.bytes += bytesOf(args) || 0; return fn.apply(this, args); };
  };
  wrap("texImage2D", (a) => (typeof a[3] === "number" && typeof a[4] === "number" ? a[3] * a[4] * 4 : (a[5]?.width ?? 0) * (a[5]?.height ?? 0) * 4));
  wrap("texSubImage2D", (a) => (typeof a[4] === "number" && typeof a[5] === "number" && a.length >= 9 ? a[4] * a[5] * 4 : (a[6]?.width ?? 0) * (a[6]?.height ?? 0) * 4));
  wrap("texStorage2D", () => 0);
  wrap("copyTexSubImage2D", (a) => a[6] * a[7] * 4);
  wrap("compressedTexImage2D", () => 0);
  wrap("texImage3D", () => 0);
  wrap("texSubImage3D", () => 0);
  return count;
}

export function createThreeBackend(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: "high-performance" });
  renderer.setClearColor(CLEAR, 1);
  renderer.outputColorSpace = THREE.LinearSRGBColorSpace; // 貼圖與輸出都照原本的 sRGB 數值，不做色彩空間轉換（顏色跟 1.10 的像素一樣）
  const uploads = countUploads(renderer.getContext());
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera();
  const quad = new THREE.PlaneGeometry(1, 1).translate(0.5, 0.5, 0); // uv 跟位置都是 0..1
  const now = () => performance.now();

  // 地面
  let ground = null, groundKey = null;
  function setWorld(world) {
    if (ground) { scene.remove(ground); ground.geometry.dispose(); ground.material.map.dispose(); ground.material.dispose(); ground = null; groundKey = null; }
    if (!world?.room) return;
    const g = buildGround(world);
    const tex = new THREE.CanvasTexture(g.canvas);
    tex.magFilter = THREE.NearestFilter;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    const w = g.W / 16, h = g.H / 16; // ground.js 一格 16 像素
    const geo = new THREE.PlaneGeometry(w, h).rotateX(-Math.PI / 2); // 平放；uv 的上緣（v＝1）在世界 y 小的那一邊
    ground = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: tex }));
    ground.renderOrder = -10;
    scene.add(ground);
  }
  function placeGround(desc) {
    if (!ground) return;
    const g = desc.ground;
    ground.position.set(g.x + g.w / 2, 0, g.y + g.h / 2);
    groundKey = g.key;
  }

  // 貼圖集的頁：一頁一張貼圖＋一個實例化網格
  const BB_ATTRS = [["aFoot", 4], ["aSize", 4], ["aUv", 4], ["aMisc", 4], ["aMisc2", 2]];
  let pages = [], generation = -1;
  function dropPages() {
    for (const p of pages) { scene.remove(p.mesh); p.mesh.geometry.dispose(); p.mesh.material.dispose(); p.tex.dispose(); }
    pages = [];
  }
  function pageOf(i, atlas) {
    if (pages[i]) return pages[i];
    const src = atlas.pages[i];
    const tex = new THREE.DataTexture(src.data, src.size, src.size, THREE.RGBAFormat);
    tex.magFilter = THREE.NearestFilter; tex.minFilter = THREE.NearestFilter; tex.generateMipmaps = false;
    tex.needsUpdate = true;
    renderer.initTexture(tex); // 整頁傳一次（這時候已經畫進去的格都在裡面）
    const geo = new THREE.InstancedBufferGeometry();
    geo.index = quad.index; geo.setAttribute("position", quad.attributes.position); geo.setAttribute("uv", quad.attributes.uv);
    const mat = new THREE.ShaderMaterial({ vertexShader: BILLBOARD_VERT, fragmentShader: BILLBOARD_FRAG, transparent: true, uniforms: { uMap: { value: tex } } });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.frustumCulled = false;
    scene.add(mesh);
    pages[i] = { tex, mesh, cap: 0, count: 0, fresh: true };
    return pages[i];
  }
  const box = new THREE.Box2(), at = new THREE.Vector2();
  /** 新格上傳：新的一頁整頁一次；舊的頁只傳新格那一小塊。 */
  function flushUploads(atlas) {
    if (atlas.generation !== generation) { dropPages(); generation = atlas.generation; }
    for (let i = 0; i < atlas.pages.length; i++) pageOf(i, atlas);
    for (const u of atlas.takeUploads()) {
      const p = pages[u.page];
      if (p.fresh) continue; // 這一頁剛整頁傳過
      box.min.set(u.x, u.y); box.max.set(u.x + u.w, u.y + u.h); at.set(u.x, u.y);
      renderer.copyTextureToTexture(p.tex, p.tex, box, at); // 來源就是同一頁在記憶體裡的像素：只傳這一塊
    }
    for (const p of pages) p.fresh = false;
  }

  function fillBillboards(desc, atlas) {
    for (const p of pages) p.count = 0;
    const S = atlas.pageSize;
    // 先數每頁幾個，空間不夠就長大
    const per = new Array(pages.length).fill(0);
    const cells = desc.billboards.map((b) => atlas.peek(b.frame));
    for (const c of cells) per[c.page]++;
    pages.forEach((p, i) => {
      if (per[i] > p.cap) { p.cap = Math.max(64, 2 ** Math.ceil(Math.log2(per[i]))); growAttrs(p.mesh.geometry, BB_ATTRS, p.cap); }
    });
    desc.billboards.forEach((b, n) => {
      const c = cells[n], p = pages[c.page], i = p.count++, g = p.mesh.geometry.attributes;
      g.aFoot.setXYZW(i, b.foot.x, b.foot.y, b.offset?.x ?? 0, b.offset?.y ?? 0);
      g.aSize.setXYZW(i, b.size.w, b.size.h, b.anchor.x, b.anchor.y);
      g.aUv.setXYZW(i, c.x / S, c.y / S, c.w / S, c.h / S);
      g.aMisc.setXYZW(i, b.flipX ? 1 : 0, b.fade, b.white ?? 0, b.layer ?? 0);
      g.aMisc2.setXY(i, b.clip ?? 1, (b.lean * Math.PI) / 180);
    });
    for (const p of pages) {
      p.mesh.geometry.instanceCount = p.count;
      p.mesh.visible = p.count > 0;
      if (p.count) for (const [name] of BB_ATTRS) { const a = p.mesh.geometry.attributes[name]; a.clearUpdateRanges(); a.addUpdateRange(0, p.count * a.itemSize); a.needsUpdate = true; }
    }
  }

  // 影子與預警（地上的實例化平面）
  function groundLayer(vert, frag, defs, order) {
    const geo = new THREE.InstancedBufferGeometry();
    geo.index = quad.index; geo.setAttribute("position", quad.attributes.position); geo.setAttribute("uv", quad.attributes.uv);
    const mesh = new THREE.Mesh(geo, new THREE.ShaderMaterial({ vertexShader: vert, fragmentShader: frag, transparent: true, depthWrite: false, side: THREE.DoubleSide })); // 方塊平放到地上後從上面看是背面：兩面都畫
    mesh.frustumCulled = false; mesh.renderOrder = order;
    scene.add(mesh);
    const layer = { mesh, defs, cap: 0 };
    layer.fill = (n, each) => {
      if (n > layer.cap) { layer.cap = Math.max(64, 2 ** Math.ceil(Math.log2(n))); growAttrs(geo, defs, layer.cap); }
      for (let i = 0; i < n; i++) each(i, geo.attributes);
      geo.instanceCount = n; mesh.visible = n > 0;
      if (n) for (const [name] of defs) { const a = geo.attributes[name]; a.clearUpdateRanges(); a.addUpdateRange(0, n * a.itemSize); a.needsUpdate = true; }
    };
    return layer;
  }
  const shadows = groundLayer(SHADOW_VERT, SHADOW_FRAG, [["aShadow", 4], ["aAlpha", 1]], -8);
  const teles = groundLayer(TELE_VERT, TELE_FRAG, [["aBox", 4], ["aRot", 1], ["aShape", 4], ["aFill", 4], ["aEdge", 4]], -9);
  function fillGround(desc) {
    shadows.fill(desc.shadows.length, (i, g) => { const s = desc.shadows[i]; g.aShadow.setXYZW(i, s.x, s.y, s.rx, s.ry); g.aAlpha.setX(i, s.a); });
    teles.fill(desc.telegraphs.length, (i, g) => {
      const t = desc.telegraphs[i], s = t.shape, kind = KIND[s.kind];
      if (kind === 2) { // 矩形：中心在 offset 處、沿 dir 轉
        const cx = s.x + Math.cos(s.dir) * (s.offset ?? 0), cy = s.y + Math.sin(s.dir) * (s.offset ?? 0);
        g.aBox.setXYZW(i, cx, cy, s.length / 2, s.width / 2); g.aRot.setX(i, s.dir); g.aShape.setXYZW(i, 2, s.length, s.width, 0);
      } else {
        const rx = kind === 3 ? s.rx ?? s.r : s.r, ry = kind === 3 ? s.ry ?? s.r : s.r;
        g.aBox.setXYZW(i, s.x, s.y, rx, ry); g.aRot.setX(i, 0);
        g.aShape.setXYZW(i, kind, kind === 3 ? rx : s.r, kind === 1 ? s.dir : ry, kind === 1 ? s.halfArc : 0);
      }
      g.aFill.setXYZW(i, t.fill[0] / 255, t.fill[1] / 255, t.fill[2] / 255, t.k);
      g.aEdge.setXYZW(i, t.edge[0] / 255, t.edge[1] / 255, t.edge[2] / 255, t.zone ? 1 : 0);
    });
  }

  // 圓點替身（礦石、祭壇…房間物件；#38 換成立牌）
  const standIns = new THREE.InstancedMesh(new THREE.CircleGeometry(1, 20).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.85, depthWrite: false }), MAX_STAND_INS);
  standIns.frustumCulled = false;
  standIns.renderOrder = -5;
  scene.add(standIns);
  const STAND_IN_COLOR = { prop: new THREE.Color(0xc8a050), altar: new THREE.Color(0xffd27a) };
  const tmp = new THREE.Matrix4();
  function fillStandIns(desc) {
    const n = Math.min(MAX_STAND_INS, desc.standIns.length);
    for (let i = 0; i < n; i++) {
      const s = desc.standIns[i];
      tmp.makeScale(s.r, 1, s.r).setPosition(s.x, 0.01, s.y);
      standIns.setMatrixAt(i, tmp);
      standIns.setColorAt(i, STAND_IN_COLOR[s.kind] ?? STAND_IN_COLOR.prop);
    }
    standIns.count = n;
    if (n) { standIns.instanceMatrix.needsUpdate = true; if (standIns.instanceColor) standIns.instanceColor.needsUpdate = true; }
  }

  /** 畫一幀。回傳這一幀每一段的毫秒數與貼圖上傳的次數（量測頁的拆解）。 */
  function draw(desc, atlas) {
    const calls0 = uploads.calls, bytes0 = uploads.bytes;
    let t = now();
    flushUploads(atlas);
    const upload = now() - t;
    t = now();
    if (!desc) {
      for (const p of pages) p.mesh.visible = false;
      shadows.mesh.visible = teles.mesh.visible = false;
      standIns.count = 0;
      if (ground) ground.visible = false;
    } else {
      if (ground) { ground.visible = true; if (groundKey !== desc.ground.key) placeGround(desc); }
      applyPose(camera, desc.camera);
      fillBillboards(desc, atlas);
      fillGround(desc);
      fillStandIns(desc);
    }
    const billboards = now() - t;
    t = now();
    renderer.render(scene, camera);
    const submit = now() - t;
    return { upload, billboards, submit, uploads: uploads.calls - calls0, uploadBytes: uploads.bytes - bytes0 };
  }

  return {
    resize({ width, height, pixelRatio }) { renderer.setPixelRatio(pixelRatio); renderer.setSize(width, height); },
    setWorld, draw,
    get gl() { return renderer.getContext(); },
    /** 累計的貼圖上傳（WebGL 層：texImage2D／texSubImage2D… 的呼叫次數與位元組；包含 three.js 自己的，例：進房的地面圖）。 */
    uploads,
    get three() { return { renderer, scene, camera }; }, // 除錯
  };
}
