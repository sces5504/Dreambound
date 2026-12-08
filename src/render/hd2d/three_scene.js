// HD-2D 的 three.js 繪製後端（薄的一層）：把場景描述（scene_desc.js）畫出來——建立與重用網格、材質、貼圖。規則不寫在這裡。
// 呼叫者：view.js（resize、setWorld、draw），由 create_view.js 建立；applyPose 也給 tests/hd2d_view.test.mjs 驗「three.js 的鏡頭＝純函式」。
// 座標：世界 (x, y) ＝ three (x, 0, y)。地面是一片平面貼整張地面圖（ground.js）；立牌用自己的著色器：面向鏡頭後仰、深度用腳底的深度（前後順序照腳底）。
// 貼圖：每一格只上傳一次（照格的鍵快取）；#31 換成貼圖集。
// 預警（#33）：每幀把場景描述的 telegraphs 換成貼地的三角形（telegraph_mesh.js），兩個網格：底色＋內層一般混色、外框＋閃白加亮。
// #32：有景物（地形＋樹，three_scenery.js）時用地形取代平的地面；景物換了才重建。

import * as THREE from "../../vendor/three/three.module.min.js";
import { buildGround } from "../ground.js";
import { telegraphMesh } from "./telegraph_mesh.js";
import { createSceneryLayer } from "./three_scenery.js";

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

// 立牌：一片 1×1 的方塊，在頂點著色器裡照格的大小與腳底錨點擺好，整片後仰 lean（面向鏡頭）；深度一律用腳底那一點的深度。
const BILLBOARD_VERT = /* glsl */ `
uniform vec3 uFoot; uniform vec2 uSize; uniform vec2 uAnchor; uniform float uLean; uniform float uFlip;
varying vec2 vUv;
void main() {
  vec2 c = uv; // 0..1，左下 (0,0)
  float lx = (c.x - uAnchor.x) * uSize.x;
  float ly = (c.y - (1.0 - uAnchor.y)) * uSize.y; // 腳底以上的高度（腳底以下的像素是負的：影子、袍角）
  vec3 p = uFoot + vec3(lx, ly * cos(uLean), -ly * sin(uLean));
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
  vec4 foot = projectionMatrix * viewMatrix * vec4(uFoot + vec3(0.0, 0.02, 0.0), 1.0);
  gl_Position.z = foot.z / foot.w * gl_Position.w; // 整片用腳底的深度：上半身不會插進後面的東西
  vUv = vec2(uFlip > 0.5 ? 1.0 - c.x : c.x, 1.0 - c.y); // 格的第 0 列是圖的最上面
}`;
const BILLBOARD_FRAG = /* glsl */ `
uniform sampler2D uMap; uniform float uFade;
varying vec2 vUv;
void main() {
  vec4 t = texture2D(uMap, vUv);
  if (t.a < 0.5) discard;
  gl_FragColor = vec4(t.rgb, uFade);
}`;

export function createThreeBackend(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: "high-performance" });
  renderer.setClearColor(CLEAR, 1);
  renderer.outputColorSpace = THREE.LinearSRGBColorSpace; // 貼圖與輸出都照原本的 sRGB 數值，不做色彩空間轉換（顏色跟 1.10 的像素一樣）
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera();
  const quad = new THREE.PlaneGeometry(1, 1).translate(0.5, 0.5, 0); // uv 跟位置都是 0..1

  // 地面
  let ground = null, groundKey = null, groundCanvas = null, room = null;
  const scenery = createSceneryLayer(scene, renderer);
  function setWorld(world) {
    scenery.clear(); groundCanvas = null; room = world?.room ?? null;
    if (ground) { scene.remove(ground); ground.geometry.dispose(); ground.material.map.dispose(); ground.material.dispose(); ground = null; groundKey = null; }
    if (!world?.room) return;
    const g = buildGround(world);
    groundCanvas = g.canvas;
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

  // 格 → 貼圖（只上傳一次）
  const textures = new Map();
  function textureOf(key, frames) {
    let tex = textures.get(key);
    if (!tex) {
      const f = frames.peek(key);
      tex = new THREE.DataTexture(new Uint8Array(f.buf.data.buffer.slice(0)), f.w, f.h, THREE.RGBAFormat);
      tex.magFilter = THREE.NearestFilter; tex.minFilter = THREE.NearestFilter; tex.generateMipmaps = false;
      tex.needsUpdate = true;
      textures.set(key, tex);
    }
    return tex;
  }

  // 立牌（重用網格：每幀照描述的數量拿）
  const cards = [];
  function card(i) {
    if (!cards[i]) {
      const mat = new THREE.ShaderMaterial({
        vertexShader: BILLBOARD_VERT, fragmentShader: BILLBOARD_FRAG, transparent: true,
        uniforms: { uFoot: { value: new THREE.Vector3() }, uSize: { value: new THREE.Vector2() }, uAnchor: { value: new THREE.Vector2() }, uLean: { value: 0 }, uFlip: { value: 0 }, uFade: { value: 1 }, uMap: { value: null } },
      });
      const m = new THREE.Mesh(quad, mat);
      m.frustumCulled = false;
      scene.add(m);
      cards[i] = m;
    }
    return cards[i];
  }

  // 圓點替身（敵人、投射物…；#31 換成立牌）
  const standIns = new THREE.InstancedMesh(new THREE.CircleGeometry(1, 20).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.85, depthWrite: false }), MAX_STAND_INS);
  standIns.frustumCulled = false;
  standIns.renderOrder = -5;
  scene.add(standIns);
  const STAND_IN_COLOR = { enemy: new THREE.Color(0xd04a3a), summon: new THREE.Color(0x6ad0c8), projectile: new THREE.Color(0xffd27a), pickup: new THREE.Color(0x9be07a) };
  const tmp = new THREE.Matrix4();

  // 預警：兩個網格、每幀換頂點（容量不夠才重新配置）；畫在地面之後、替身與立牌之前，不寫深度
  function groundLayer(blending, order) {
    const geo = new THREE.BufferGeometry();
    const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, blending, side: THREE.DoubleSide }));
    mesh.frustumCulled = false;
    mesh.renderOrder = order;
    scene.add(mesh);
    let cap = 0;
    return (data) => {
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
  }
  const teleFill = groundLayer(THREE.NormalBlending, -8), teleEdge = groundLayer(THREE.AdditiveBlending, -7);
  const NO_TELEGRAPHS = { fill: { positions: new Float32Array(0), colors: new Float32Array(0) }, edge: { positions: new Float32Array(0), colors: new Float32Array(0) } };
  function drawTelegraphs(list) {
    const m = list?.length ? telegraphMesh(list) : NO_TELEGRAPHS;
    teleFill(m.fill); teleEdge(m.edge);
  }

  function draw(desc, frames) {
    if (!desc) {
      for (const c of cards) c.visible = false;
      standIns.count = 0;
      if (ground) ground.visible = false;
      drawTelegraphs(null);
      scenery.clear(); // 沒有房間：景物也收掉
      renderer.render(scene, camera);
      return;
    }
    scenery.sync(desc.scenery, { groundCanvas, room, frames });
    if (ground) { ground.visible = !scenery.active; if (groundKey !== desc.ground.key) placeGround(desc); }
    applyPose(camera, desc.camera);
    drawTelegraphs(desc.telegraphs);
    desc.billboards.forEach((b, i) => {
      const m = card(i), u = m.material.uniforms;
      m.visible = true;
      u.uFoot.value.set(b.foot.x, 0, b.foot.y);
      u.uSize.value.set(b.size.w, b.size.h);
      u.uAnchor.value.set(b.anchor.x, b.anchor.y);
      u.uLean.value = (b.lean * Math.PI) / 180;
      u.uFlip.value = b.flipX ? 1 : 0;
      u.uFade.value = b.fade;
      u.uMap.value = textureOf(b.frame, frames);
      m.renderOrder = i; // 半透明的（倒地的隊友）照腳底由遠到近畫
    });
    for (let i = desc.billboards.length; i < cards.length; i++) cards[i].visible = false;
    const n = Math.min(MAX_STAND_INS, desc.standIns.length);
    for (let i = 0; i < n; i++) {
      const s = desc.standIns[i];
      tmp.makeScale(s.r, 1, s.r).setPosition(s.x, 0.01, s.y);
      standIns.setMatrixAt(i, tmp);
      standIns.setColorAt(i, STAND_IN_COLOR[s.kind]);
    }
    standIns.count = n;
    standIns.instanceMatrix.needsUpdate = true;
    if (standIns.instanceColor) standIns.instanceColor.needsUpdate = true;
    renderer.render(scene, camera);
  }

  return {
    resize({ width, height, pixelRatio }) { renderer.setPixelRatio(pixelRatio); renderer.setSize(width, height); },
    setWorld, draw,
    get gl() { return renderer.getContext(); },
    get three() { return { renderer, scene, camera }; }, // 除錯
  };
}
