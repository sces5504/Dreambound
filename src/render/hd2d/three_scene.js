// HD-2D 的 three.js 繪製後端（薄的一層）：把場景描述（scene_desc.js）畫出來——建立與重用網格、材質、貼圖。規則不寫在這裡。
// 呼叫者：view.js（resize、setWorld、draw），由 create_view.js 建立；applyPose 也給 tests/hd2d_view.test.mjs 驗「three.js 的鏡頭＝純函式」。
// 座標：世界 (x, y) ＝ three (x, 0, y)。地面是一片平面貼整張地面圖（ground.js）。
// 立牌：貼圖集（atlas.js）的每一頁一張貼圖、一個實例化網格（一頁一次繪製呼叫）；每個立牌是一個實例（腳底、大小、錨點、格的 UV、翻轉、淡出、變白、位移、裁切）。
//   著色器裡面向鏡頭後仰、深度一律用腳底那一點的深度（前後順序照腳底）。
// 上傳：新的一頁整頁傳一次；之後只把新格那一小塊用 copyTextureToTexture（texSubImage2D）傳上去。穩定狀態下一次都不傳（uploads 計數；量測頁顯示）。
// 影子：地上的實例化平面。
// 預警（#33）：每幀把場景描述的 telegraphs 換成貼地的三角形（telegraph_mesh.js），兩個網格：底色＋內層一般混色、外框＋閃白加亮。
// 地面記號（#38，ground_marks.js）：獵人與幻膚腳下的環、靈薄獄首領的光環、心錨的圈；兩個網格（一般混色、加亮混色），沒有記號時不畫。
// 景物（#32）：有景物（地形＋樹，three_scenery.js）時用地形取代平的地面；景物換了才重建。擋住角色的樹變淡（#46）：每幀只更新淡出值。
// 光影與後製（#36）：不直接畫到螢幕，交給 three_post.js（先畫到有深度的貼圖 → 光、影子、霧、景深、泛光、白閃…）；預警的底色受光、外框是自發光（markEmissive，同 1.10）。
// 特效（#34）：fx_mesh.js（特效頁一張貼圖，貼地／立起來各兩個實例化網格；重畫過才上傳）。
// 螢火蟲與光柱（#61）：three_ambient.js（進房建、每幀只改時間；畫在自發光那一層）。

import * as THREE from "../../vendor/three/three.module.min.js";
import { buildGround } from "../ground.js";
import { sceneryKey } from "./scenery.js";
import { telegraphMesh } from "./telegraph_mesh.js";
import { groundMarksMesh } from "./ground_marks.js";
import { createSceneryLayer } from "./three_scenery.js";
import { createPost, markEmissive } from "./three_post.js";
import { createFxMeshes } from "./fx_mesh.js";
import { createAmbientLayer } from "./three_ambient.js";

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


/** 實例化的屬性：照需要的數量長大（翻倍）。 */
function growAttrs(geo, defs, cap) {
  for (const [name, size] of defs) {
    const a = new THREE.InstancedBufferAttribute(new Float32Array(cap * size), size);
    a.setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute(name, a);
  }
  // three.js 第一次畫就把「最多畫幾個實例」記在 geo._maxInstanceCount（＝當時屬性的容量），換了更大的屬性也不會重算：
  // 不清掉的話，長大以後還是只畫前 64 個（排在後面的立牌整批消失；靈薄獄房間 150 個立牌時看得到，#38 發現）。
  delete geo._maxInstanceCount;
}

/** 包住 WebGL 的貼圖上傳函式，數每次呼叫與位元組（證明穩定狀態沒有重傳；量測頁看）。 */
function countUploads(gl) {
  const count = { calls: 0, bytes: 0 };
  const wrap = (name, bytesOf) => {
    const fn = gl[name];
    if (typeof fn !== "function") return;
    gl[name] = function (...args) { count.calls++; count.bytes += bytesOf(args) || 0; return fn.apply(this, args); };
  };
  wrap("texImage2D", (a) => (a.length >= 9 ? a[3] * a[4] * 4 : (a[5]?.width ?? 0) * (a[5]?.height ?? 0) * 4)); // 9 個參數＝給寬高；6 個＝給圖（畫布）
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
  const post = createPost(renderer); // 光影與後製（three_post.js）

  // 地面
  let ground = null, groundKey = null, groundCanvas = null, groundMask = null, room = null;
  let groundLights = []; // 地面圖自己的光（陽光光池、發光菇；ground.js 畫地面時一起決定的）：光照圖跟場景描述的 lights 一起畫
  const scenery = createSceneryLayer(scene, renderer);
  let worldKey = null; // 現在的地面與景物網格是哪一間房（房間＋種子；scenery.js 的 sceneryKey）
  function setWorld(world) {
    // 同一間房、同一個種子（圖鑑／大廳的小框預覽每換一個記憶就是同一間房的新世界；#48）：地面圖與景物網格一模一樣，沿用（地面圖一張約 150 ms）
    const key = world?.room ? sceneryKey(world) : null;
    if (key && key === worldKey) { room = world.room; return; }
    worldKey = key;
    scenery.clear(); groundCanvas = null; groundMask = null; groundLights = []; room = world?.room ?? null;
    if (ground) { scene.remove(ground); ground.geometry.dispose(); ground.material.map.dispose(); ground.material.dispose(); ground = null; groundKey = null; }
    if (!world?.room) return;
    const g = buildGround(world);
    groundCanvas = g.canvas;
    groundMask = g.floorMask ?? null; // 每個像素是地板、描邊還是邊界（地形貼圖把地板外的暗邊換成苔地，three_scenery.js）
    groundLights = g.lights ?? [];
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

  // 影子（地上的實例化平面）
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
  function fillGround(desc) {
    shadows.fill(desc.shadows.length, (i, g) => { const s = desc.shadows[i]; g.aShadow.setXYZW(i, s.x, s.y, s.rx, s.ry); g.aAlpha.setX(i, s.a); });
    drawTelegraphs(desc.telegraphs);
    drawGroundMarks(desc.groundMarks);
  }

  // 預警（#33）：兩個網格、每幀換頂點（容量不夠才重新配置）；畫在地面之後、影子與立牌之前，不寫深度
  function meshLayer(blending, order) {
    const geo = new THREE.BufferGeometry();
    const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, blending, side: THREE.DoubleSide }));
    if (blending === THREE.AdditiveBlending) markEmissive(mesh); // 同 1.10：底色畫進受光的畫面、外框與光畫進自發光（#51）
    mesh.frustumCulled = false;
    mesh.renderOrder = order;
    scene.add(mesh);
    let cap = 0;
    const fill = (data) => {
      const n = data.positions.length / 3;
      if (n > cap) {
        cap = Math.max(n, cap * 2, 1024);
        geo.setAttribute("position", new THREE.BufferAttribute(new Float32Array(cap * 3), 3).setUsage(THREE.DynamicDrawUsage));
        geo.setAttribute("color", new THREE.BufferAttribute(new Float32Array(cap * 4), 4).setUsage(THREE.DynamicDrawUsage));
      }
      if (n) {
        geo.attributes.position.array.set(data.positions); geo.attributes.position.needsUpdate = true;
        geo.attributes.color.array.set(data.colors); geo.attributes.color.needsUpdate = true;
      }
      geo.setDrawRange(0, n);
      mesh.visible = n > 0;
    };
    return { mesh, fill };
  }
  const teleFill = meshLayer(THREE.NormalBlending, -9.5), teleEdge = meshLayer(THREE.AdditiveBlending, -9);
  const NO_TELEGRAPHS = { fill: { positions: new Float32Array(0), colors: new Float32Array(0) }, edge: { positions: new Float32Array(0), colors: new Float32Array(0) } };
  function drawTelegraphs(list) {
    const m = list?.length ? telegraphMesh(list) : NO_TELEGRAPHS;
    teleFill.fill(m.fill); teleEdge.fill(m.edge);
  }
  // 地面記號（#38）：預警之上、影子與立牌之前
  const marksFill = meshLayer(THREE.NormalBlending, -8.8), marksGlow = meshLayer(THREE.AdditiveBlending, -8.7);
  function drawGroundMarks(list) {
    const m = list?.length ? groundMarksMesh(list) : { fill: NO_TELEGRAPHS.fill, glow: NO_TELEGRAPHS.fill };
    marksFill.fill(m.fill); marksGlow.fill(m.glow);
  }

  // 圓點替身（room_objects.js 還不認得的道具實體；正常情況下是空的）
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

  const fxMeshes = createFxMeshes({ renderer, scene });
  const ambient = createAmbientLayer(scene); // 螢火蟲與光柱（#61）

  /**
   * 畫一幀（fxPage＝特效頁，fx_paint.js；live＝{ time（畫面時間）, hero（焦點英雄）}，只給草叢擺動用、不在場景描述裡）。
   * 回傳這一幀每一段的毫秒數與貼圖上傳的次數（量測頁的拆解）。
   */
  function draw(desc, atlas, fxPage = null, live = null) {
    const calls0 = uploads.calls, bytes0 = uploads.bytes;
    let t = now();
    flushUploads(atlas);
    const upload = now() - t;
    t = now();
    if (!desc) {
      for (const p of pages) p.mesh.visible = false;
      shadows.mesh.visible = false;
      drawTelegraphs(null);
      drawGroundMarks(null);
      standIns.count = 0;
      fxMeshes.hide();
      ambient.clear();
      if (ground) ground.visible = false;
      scenery.clear(); // 沒有房間：景物也收掉
    } else {
      scenery.sync(desc.scenery, { groundCanvas, groundMask, room, atlas });
      scenery.setFades(desc.sceneryFade); // 擋住角色而變淡的樹（#46）
      scenery.setSway(live?.time ?? 0, live?.hero ?? null); // 草叢的擺動（#58：只改 uniform）
      if (ground) { ground.visible = !scenery.active; if (groundKey !== desc.ground.key) placeGround(desc); }
      applyPose(camera, desc.camera);
      fillBillboards(desc, atlas);
      fillGround(desc);
      fillStandIns(desc);
      fxMeshes.draw(desc.effects, fxPage, desc.camera.pitch);
      ambient.sync(desc.ambient ?? null);
      ambient.setTime(live?.time ?? 0);
    }
    const billboards = now() - t;
    t = now();
    post.render(scene, camera, desc, groundLights); // 有房間：畫到貼圖再做光影與後製；沒有：直接畫
    const submit = now() - t;
    return { upload, billboards, submit, uploads: uploads.calls - calls0, uploadBytes: uploads.bytes - bytes0 };
  }

  return {
    /** keepStyle＝不改畫布的 CSS 大小（小框預覽：大小由頁面的 CSS 決定，three.js 只改實際像素）。 */
    resize({ width, height, pixelRatio, keepStyle = false }) { renderer.setPixelRatio(pixelRatio); renderer.setSize(width, height, !keepStyle); },
    setWorld, draw,
    get gl() { return renderer.getContext(); },
    /** 累計的貼圖上傳（WebGL 層：texImage2D／texSubImage2D… 的呼叫次數與位元組；包含 three.js 自己的，例：進房的地面圖）。 */
    uploads,
    get three() { return { renderer, scene, camera }; }, // 除錯
  };
}
