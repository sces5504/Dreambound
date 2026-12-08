// HD-2D 試作（demos/hd2d/index.html 載入；docs/HD2D.md）：一間真的能玩的房間，用來選鏡頭俯角、看精靈與特效放進立體場景的樣子。
// 丟棄式的試作程式——選定方向之後正式版重寫，不會沿用這裡的寫法。
// 做法：模擬照舊（src/sim，沒改）。畫面借用現有的 2D 畫法：藏一個舊的畫面（hidden）負責維護特效、預警、受擊閃白這些狀態，
//   再用它的「畫一個東西」函式把每個角色、敵人、道具各畫到一張小畫布 → 變成立體場景裡的一片立牌；特效一個一張貼圖；預警畫在貼地的一層。
// 網址：?scene=combat｜boss｜crowd（同 demos/perf 的固定場景）、?pitch=60｜45｜35、?auto=1（自動駕駛）。

import * as THREE from "../../src/vendor/three/three.module.min.js";
import { createContent } from "../../src/content/index.js";
import { ASSET_SETS } from "../../src/content/assets_alt.js";
import { t } from "../../src/content/locale.js";
import { newRun } from "../../src/run/run.js";
import { stepWorld, drainEvents, DT } from "../../src/sim/world.js";
import { clockNow } from "../../src/sim/areas.js";
import { chargePreviewOf } from "../../src/sim/skills/charge_preview.js";
import { createRenderer } from "../../src/render/renderer.js";
import { setGroundSquash, drawChargePreview } from "../../src/render/vfx.js";
import { drawHalos } from "../../src/render/interact_marks.js";
import { setPaintScale } from "../../src/render/pixelfx_scale.js";
import { createFrame } from "../../src/vendor/pixelfx/core/index.js";
import { PX } from "../../src/render/ground.js";
import { fxMeasured } from "../../src/content/fx_facts.js";
import { createInput } from "../../src/input/input.js";
import { autopilot } from "../../src/bot/autopilot.js";
import { SCENES, buildWorld, stat } from "../perf/scenes.js";
import { buildRoomScene, loadRocks, footDepth, LOOKS } from "./scene.js";
import { createPost } from "./post.js";

const params = new URLSearchParams(location.search);
const content = createContent({ assets: ASSET_SETS.default });
const canvas = document.getElementById("game");
const $ = (id) => document.getElementById(id);

// ---------- 可切換的選項（頁面上的按鈕）----------
const opt = {
  pitch: Number(params.get("pitch") ?? 45), // 鏡頭俯角（度）
  lean: true, // 精靈往鏡頭後仰（false＝完全直立）
  slashFlat: false, // 有方向的特效（斬擊、投射物）：貼地（true）或立起來（false）
  dof: true,
  auto: params.get("auto") === "1",
  scene: params.get("scene") ?? "combat",
  hero: params.get("hero") ?? "hero.verdedge",
  loadout: 0, // 第幾組技能（0＝角色的起始配裝；按「換一組技能」＋1）
  rocks: "facet", // 岩石風格：facet＝細切面、chunky＝粗塊面＋三階明暗
  pixel: false, // 整個場景像素化（內部解析度降到跟精靈一樣）
};
const FOV = 30; // 鏡頭視角（度；窄一點＝遠近變形小，瞄準比較準）
const INTERNAL_W_HD = Number(params.get("w") ?? 1240); // 內部解析度的寬（?w=2480 可以試全解析度）
const VIEW_W = 38.75; // 焦點那一排左右看得到幾單位（跟 1.10 的畫面一樣寬）

// ---------- 舊畫面（藏起來，只借它的狀態與畫法）----------
setGroundSquash(1); // 預警畫在真的地面上：要是真的形狀，不能再壓扁
const hiddenCanvas = document.createElement("canvas");
hiddenCanvas.style.cssText = "position:fixed;left:-2000px;top:0;width:640px;height:480px;";
document.body.appendChild(hiddenCanvas);
const hidden = createRenderer(hiddenCanvas, { assets: ASSET_SETS.default, content, box: true });
const { rc, draw } = hidden.internals;

// 特效：攔下每一個播出來的特效實例，自己畫成立牌（舊畫面照樣更新它們的時間與位置）
const fxLive = new Set();
const spawnFx = rc.fx.spawn;
rc.fx.spawn = (name, x, y, o = {}, extra = {}) => {
  const inst = spawnFx(name, x, y, o, extra);
  if (inst) { inst.name = name; inst.directional = o.angle !== undefined; fxLive.add(inst); }
  return inst;
};

// ---------- three.js ----------
const gl = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: "high-performance" });
gl.shadowMap.enabled = true;
gl.shadowMap.type = THREE.PCFShadowMap;
gl.shadowMap.autoUpdate = false; // 影子圖只在進房間（與岩石載完）時算一次
const post = createPost(gl);
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(FOV, 1, 1, 220);
const camTarget = new THREE.Vector3();
let camDist = 40, pitchRad = 0;
function resize() {
  // 內部解析度：寬 1240 像素（＝舊畫面 620 的兩倍：一個精靈像素正好是 2×2），再由瀏覽器放大到視窗。全解析度畫景深與影子太貴。
  const dpr = Math.min(window.devicePixelRatio || 1, (opt.pixel ? 620 : INTERNAL_W_HD) / window.innerWidth); // 像素化：寬 620＝一個精靈像素一格
  canvas.style.imageRendering = opt.pixel ? "pixelated" : "auto";
  gl.setPixelRatio(dpr);
  gl.setSize(window.innerWidth, window.innerHeight, false);
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  const size = gl.getDrawingBufferSize(new THREE.Vector2());
  post.resize(size.x, size.y);
  setPitch(opt.pitch);
}
function setPitch(deg) {
  opt.pitch = deg;
  pitchRad = (deg * Math.PI) / 180;
  const hfov = 2 * Math.atan(Math.tan((FOV * Math.PI) / 360) * camera.aspect);
  camDist = VIEW_W / 2 / Math.tan(hfov / 2); // 三個角度都維持「焦點那一排一樣寬」，才能公平比較
  room3d?.setPitch(pitchRad);
  for (const b of document.querySelectorAll("[data-pitch]")) b.classList.toggle("on", Number(b.dataset.pitch) === deg);
}
function placeCamera(shakeX = 0, shakeY = 0) {
  camera.position.set(camTarget.x + shakeX, camTarget.y + Math.sin(pitchRad) * camDist + shakeY, camTarget.z + Math.cos(pitchRad) * camDist);
  camera.lookAt(camTarget.x + shakeX, camTarget.y + shakeY, camTarget.z);
  camera.updateMatrixWorld();
}
/** 螢幕上的點 → 地面上的點（滑鼠瞄準；不含鏡頭震動）。 */
const ray = new THREE.Raycaster(), groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), hitPoint = new THREE.Vector3();
function screenToWorld(sx, sy) {
  placeCamera();
  ray.setFromCamera(new THREE.Vector2((sx / window.innerWidth) * 2 - 1, -(sy / window.innerHeight) * 2 + 1), camera);
  return ray.ray.intersectPlane(groundPlane, hitPoint) ? { x: hitPoint.x, y: hitPoint.z } : { x: camTarget.x, y: camTarget.z };
}

// ---------- 立牌（角色、敵人、道具…）：一個東西一張小畫布 ----------
const makeCtx = (s) => { const c = document.createElement("canvas"); c.width = c.height = s; return c.getContext("2d"); };
const cards = new Map(); // key → 立牌
const cardGroup = new THREE.Group();
scene.add(cardGroup);
function cardFor(key, size) {
  let k = cards.get(key);
  if (k && k.size === size) return k;
  if (k) dropCard(key);
  const ctx = makeCtx(size), em = makeCtx(size);
  const tex = new THREE.CanvasTexture(ctx.canvas), emTex = new THREE.CanvasTexture(em.canvas);
  for (const t of [tex, emTex]) { t.colorSpace = THREE.SRGBColorSpace; t.magFilter = t.minFilter = THREE.NearestFilter; t.generateMipmaps = false; }
  const geo = new THREE.PlaneGeometry(size / PX, size / PX);
  geo.translate(0, (FOOT - 0.5) * size / PX, 0); // 腳底在原點
  const mesh = new THREE.Mesh(geo, footDepth(new THREE.MeshLambertMaterial({ map: tex, alphaTest: 0.35, transparent: true })));
  mesh.receiveShadow = true;
  const glow = new THREE.Mesh(geo, footDepth(new THREE.MeshBasicMaterial({ map: emTex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }), 0.5));
  glow.material.color.setScalar(1.6);
  cardGroup.add(mesh, glow);
  k = { size, ctx, em, tex, emTex, mesh, glow, geo, seen: 0, salt: cards.size };
  cards.set(key, k);
  return k;
}
function dropCard(key) {
  const k = cards.get(key);
  if (!k) return;
  cardGroup.remove(k.mesh, k.glow);
  k.geo.dispose(); k.tex.dispose(); k.emTex.dispose(); k.mesh.material.dispose(); k.glow.material.dispose();
  cards.delete(key);
}
const FOOT = 0.72; // 腳底在小畫布的高度比例
let frameNo = 0;
/** 把一個東西畫到它的小畫布並擺到世界位置（x、y＝世界座標；paint(ctx, em, c) 用舊畫面的畫法畫）。 */
function drawCard(key, x, y, size, paint, every = 1) {
  const had = cards.get(key);
  if (every > 1 && had && had.size === size && (frameNo + had.salt) % every !== 0) { had.seen = frameNo; for (const m of [had.mesh, had.glow]) m.rotation.x = opt.lean ? -pitchRad : 0; return; } // 不會動的東西：隔幾幀才重畫
  const k = cardFor(key, size);
  const c = { x: Math.round(x * PX) - size / 2, y: Math.round(y * PX) - Math.round(size * FOOT) };
  k.ctx.clearRect(0, 0, size, size); k.em.clearRect(0, 0, size, size);
  paint(k.ctx, k.em, c);
  k.tex.needsUpdate = true; k.emTex.needsUpdate = true;
  const wx = (c.x + size / 2) / PX, wz = (c.y + Math.round(size * FOOT)) / PX;
  for (const m of [k.mesh, k.glow]) { m.position.set(wx, 0, wz); m.rotation.x = opt.lean ? -pitchRad : 0; }
  k.seen = frameNo;
}

// ---------- 貼地的一層：預警、蓄力範圍、草、互動光圈、房門 ----------
const GROUND_PX = 1024; // 64 單位見方，跟著鏡頭目標
const gctx = makeCtx(GROUND_PX), gem = makeCtx(GROUND_PX);
const gTex = new THREE.CanvasTexture(gctx.canvas), gEmTex = new THREE.CanvasTexture(gem.canvas);
for (const t of [gTex, gEmTex]) { t.colorSpace = THREE.SRGBColorSpace; t.magFilter = THREE.NearestFilter; t.minFilter = THREE.LinearFilter; t.generateMipmaps = false; }
const gGeo = new THREE.PlaneGeometry(GROUND_PX / PX, GROUND_PX / PX).rotateX(-Math.PI / 2);
const gMesh = new THREE.Mesh(gGeo, new THREE.MeshBasicMaterial({ map: gTex, transparent: true, depthWrite: false }));
const gGlow = new THREE.Mesh(gGeo, new THREE.MeshBasicMaterial({ map: gEmTex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
gMesh.renderOrder = 1; gGlow.renderOrder = 2;
scene.add(gMesh, gGlow);
function drawGroundLayer(world) {
  const c = { x: Math.round(camTarget.x * PX) - GROUND_PX / 2, y: Math.round(camTarget.z * PX) - GROUND_PX / 2 };
  gctx.clearRect(0, 0, GROUND_PX, GROUND_PX); gem.clearRect(0, 0, GROUND_PX, GROUND_PX);
  rc.vfx.drawGround(gctx, gem, c, (tele) => {
    const area = world.entities.find((e) => e.id === tele.areaId);
    if (area?.alive) tele.shape = area.shape;
    return (clockNow(world, tele.clock) - tele.startTick) / Math.max(1, tele.hitTick - tele.startTick);
  });
  const charging = world.hero?.alive ? chargePreviewOf(world, world.hero) : null;
  if (charging) drawChargePreview(gctx, gem, c, charging);
  drawHalos(gem, world, c, rc.juice.time);
  draw.drawDoors(gctx, gem, world, c);
  gTex.needsUpdate = true; gEmTex.needsUpdate = true;
  const wx = (c.x + GROUND_PX / 2) / PX, wz = (c.y + GROUND_PX / 2) / PX;
  gMesh.position.set(wx, 0.03, wz); gGlow.position.set(wx, 0.04, wz);
}

// ---------- 特效：一個實例一張貼圖 ----------
const fxGroup = new THREE.Group();
scene.add(fxGroup);
const fxQuads = new Map(); // inst → { frame, tex, ... }
const flipUv = (geo) => { const uv = geo.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setY(i, 1 - uv.getY(i)); return geo; };
/** 這個特效實例要多大的貼圖：量測資料的範圍（src/content/fx_measured.js）× 倍率；有 radius／length 選項的照選項。 */
function sizeOf(inst) {
  const k = Math.max(inst.scale ?? 1, inst.scaleY ?? 1, 1), o = inst.fx.options ?? {};
  const box = fxMeasured(inst.name)?.box ?? [96, 96, 96, 96];
  const half = Math.max(Math.max(...box.map(Math.abs)) * k * 1.3, (o.radius ?? 0) * k * 1.4, (o.length ?? 0) * k * 1.15, 24);
  return Math.min(512, Math.max(64, Math.ceil((half * 2) / 32) * 32));
}
function quadFor(inst) {
  let q = fxQuads.get(inst);
  if (q) return q;
  const size = sizeOf(inst);
  const frame = createFrame(size, size, 0, 0);
  const tex = new THREE.DataTexture(new Uint8Array(frame.color.buffer), size, size, THREE.RGBAFormat);
  const ltex = new THREE.DataTexture(new Uint8Array(frame.light.buffer), size, size, THREE.RGBAFormat);
  for (const t of [tex, ltex]) { t.colorSpace = THREE.SRGBColorSpace; t.magFilter = t.minFilter = THREE.NearestFilter; }
  const geo = flipUv(new THREE.PlaneGeometry(size / PX, size / PX));
  const mesh = new THREE.Mesh(geo, footDepth(new THREE.MeshBasicMaterial({ map: tex, alphaTest: 0.5, transparent: true, depthWrite: false, fog: false }), 0.6));
  // 光的那一層：直接相加（不看透明度；沒有光的像素是黑的＝加 0）
  const glow = new THREE.Mesh(geo, footDepth(new THREE.MeshBasicMaterial({ map: ltex, transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, depthWrite: false, fog: false }), 0.6));
  glow.material.color.setScalar(1.5);
  mesh.renderOrder = 3; glow.renderOrder = 4;
  fxGroup.add(mesh, glow);
  q = { size, frame, tex, ltex, geo, mesh, glow };
  fxQuads.set(inst, q);
  return q;
}
function dropQuad(inst) {
  const q = fxQuads.get(inst);
  if (!q) return;
  fxGroup.remove(q.mesh, q.glow); q.geo.dispose(); q.tex.dispose(); q.ltex.dispose(); q.mesh.material.dispose(); q.glow.material.dispose();
  fxQuads.delete(inst);
}
function drawFx() {
  let n = 0;
  for (const inst of fxLive) {
    if (inst.fx.done()) { dropQuad(inst); fxLive.delete(inst); continue; }
    const wx = inst.x / PX, wz = inst.y / PX;
    if (Math.abs(wx - camTarget.x) > 34 || Math.abs(wz - camTarget.z) > 44) { dropQuad(inst); continue; } // 離鏡頭太遠：不畫
    const q = quadFor(inst), S = q.size;
    // 預設立起來面向鏡頭（跟舊畫面看到的樣子一樣）。選了「貼地」：有方向的特效（斬擊、投射物）平放在地面上方。
    const flat = inst.directional && opt.slashFlat;
    q.frame.color.fill(0); q.frame.light.fill(0);
    inst.fx.options.x = S / 2; inst.fx.options.y = S / 2;
    const scaled = inst.scale !== 1 || inst.scaleY !== 1;
    if (scaled) setPaintScale(inst.scale, inst.scaleY, inst.band);
    inst.fx.draw(q.frame);
    if (scaled) setPaintScale(1);
    q.tex.needsUpdate = true; q.ltex.needsUpdate = true;
    for (const m of [q.mesh, q.glow]) { m.rotation.x = flat ? -Math.PI / 2 : -pitchRad; m.position.set(wx, flat ? 0.55 : 0, wz); }
    n++;
  }
  return n;
}

// ---------- 角色與技能（試作用：換角色、換一整組技能來看不同的特效）----------
let benching = false;
const HEROES = content.all("hero").filter((h) => !h.unavailable && h.slots?.identity?.length);
/** 第 n 組技能：0＝起始配裝；之後每組從這個角色能裝的記憶裡輪流挑四個（固定順序，不是亂數）。 */
function loadoutOf(heroId, n) {
  const hero = content.get(heroId), eq = newRun(content, { seed: 1, heroId }).equipment;
  if (n === 0) return eq;
  const common = content.all("skill").filter((d) => d.slot === "any" && !d.excludeFromPool).map((d) => d.id);
  const own = (k) => (hero.slots[k]?.length ? hero.slots[k] : common);
  const used = new Set();
  const pick = (list, i) => { for (let j = 0; j < list.length; j++) { const id = list[(i + j) % list.length]; if (!used.has(id)) { used.add(id); return id; } } return list[0]; };
  let uid = 100;
  eq.slots.q = { uid: uid++, id: pick(own("q"), n), level: 3 };
  eq.slots.w = { uid: uid++, id: pick(common, n * 3), level: 3 };
  eq.slots.e = { uid: uid++, id: pick(common, n * 3 + 1), level: 3 };
  eq.slots.r = { uid: uid++, id: pick(own("r"), n), level: 3 };
  return eq;
}
function showLoadout() {
  const eq = loadoutOf(opt.hero, opt.loadout), name = (slot) => (eq.slots[slot] ? t(content.get(eq.slots[slot].id).nameKey) : "—");
  $("loadout").textContent = `右鍵 ${name("q")}｜Q ${name("w")}｜E ${name("e")}｜R ${name("r")}`;
  for (const b of document.querySelectorAll("[data-hero]")) b.classList.toggle("on", b.dataset.hero === opt.hero);
}

// ---------- 房間 ----------
let world = null, room3d = null, rocks = null, look = LOOKS.forest;
const heroLight = new THREE.PointLight(0xffc890, 14, 9, 1.8);
scene.add(heroLight);
async function enterRoom(sceneKey) {
  opt.scene = sceneKey;
  const base = SCENES.find((x) => x.key === sceneKey) ?? SCENES[0];
  // 量測時用原本的固定場景；自己玩的時候：換成選的角色與技能、敵人耐打一點（才來得及看特效）
  const s = benching ? base : { ...base, hero: opt.hero, equipment: loadoutOf(opt.hero, opt.loadout), tough: (base.tough ?? 1) * (base.boss ? 1 : 6) };
  world = buildWorld(content, s);
  showLoadout();
  const t0 = performance.now();
  hidden.setWorld(world);
  for (const key of [...cards.keys()]) dropCard(key);
  if (room3d) { scene.remove(room3d.group); room3d.dispose(); }
  if (rocks) { scene.remove(rocks); rocks.geometry.dispose(); rocks = null; }
  look = s.zone === "zone.kilnridge" ? LOOKS.kiln : LOOKS.forest;
  room3d = buildRoomScene(world, rc.ground.canvas, look, () => pitchRad);
  scene.add(room3d.group);
  scene.background = new THREE.Color(look.background);
  scene.fog = new THREE.FogExp2(look.fog, look.fogDensity);
  room3d.setPitch(pitchRad);
  gl.shadowMap.needsUpdate = true;
  camTarget.set(world.hero.x, 0, world.hero.y);
  stats.build = Math.round(performance.now() - t0);
  stats.rocks = 0;
  for (const k of ["sim", "borrowed", "cards", "gpu", "total"]) stats[k].length = 0;
  const forRoom = world;
  loadRocks(world.roomId, look, opt.rocks).then((m) => { if (m && world === forRoom) { rocks = m; scene.add(m); stats.rocks = m.userData.meta.triangles; gl.shadowMap.needsUpdate = true; } });
  for (const b of document.querySelectorAll("[data-scene]")) b.classList.toggle("on", b.dataset.scene === sceneKey);
}

// ---------- 每個 tick、每一幀 ----------
const input = createInput(canvas, screenToWorld);
const stats = { build: 0, rocks: 0, sim: [], borrowed: [], cards: [], gpu: [], total: [], nCards: 0, nFx: 0 };
const push = (list, v) => { list.push(v); if (list.length > 240) list.shift(); };
let clearedAt = 0;
function tick() {
  const t0 = performance.now();
  const cmd = opt.auto ? autopilot(world) : input.command();
  if (opt.auto) input.command();
  if (world.cutscene && !world.cutscene.skipped && opt.auto) cmd.dodge = true;
  stepWorld(world, cmd);
  world.hero.hp = world.hero.maxHp;
  const events = drainEvents(world);
  const t1 = performance.now();
  hidden.tickCamera(world);
  hidden.handleEvents(events, world);
  camTarget.x += (world.hero.x - camTarget.x) * 0.14;
  camTarget.z += (world.hero.y - camTarget.z) * 0.14;
  push(stats.sim, t1 - t0);
  return performance.now() - t1; // 借用舊畫面處理事件的時間
}

const SIZE_OF = (e) => (e.boss ? 512 : e.miniBoss ? 320 : 160);
function renderFrame(dt, settle = false) {
  frameNo++;
  const t0 = performance.now();
  hidden.render(world, dt, "game"); // 借用：更新特效、預警、閃白、持續效果的時間（舊畫面畫到一張藏起來的小畫布）
  const t1 = performance.now();

  // 立牌
  for (const p of rc.props) drawCard(`prop${p.x},${p.y}`, p.x, p.y + (p.h ?? 0), 256, (ctx, em, c) => draw.drawProp(ctx, em, p, c, world), 30);
  for (const e of world.entities) {
    if (!e.alive) continue;
    if (e.type === "hero") drawCard(`e${e.id}`, e.x, e.y, 192, (ctx, em, c) => draw.drawHero(ctx, em, e, c, world));
    else if (e.type === "enemy" || e.type === "summon" || (e.type === "prop" && e.look)) drawCard(`e${e.id}`, e.x, e.y, SIZE_OF(e), (ctx, em, c) => draw.drawEnemy(ctx, em, e, c, world));
    else if (e.type === "projectile") drawCard(`e${e.id}`, e.x, e.y, 128, (ctx, em, c) => draw.drawProjectile(ctx, em, e, c, world));
    else if (e.type === "pickup") drawCard(`e${e.id}`, e.x, e.y, 64, (ctx, em, c) => draw.drawPickup(ctx, em, e, c));
    else if (e.type === "prop" && e.kind !== "merchantBody") drawCard(`e${e.id}`, e.x, e.y, 128, (ctx, em, c) => draw.drawGoldStone(ctx, em, e, c));
  }
  if (world.loot.shrine) drawCard("shrine", world.loot.shrine.x, world.loot.shrine.y, 192, (ctx, em, c) => draw.drawAltar(ctx, em, world, c));
  for (const item of world.loot.items) drawCard(`item${item.uid ?? item.x}`, item.x, item.y, 96, (ctx, em, c) => draw.drawGroundItem(ctx, em, item, c, world));
  for (const p of world.loot.props ?? []) drawCard(`rp${p.x},${p.y}`, p.x, p.y, 192, (ctx, em, c) => draw.drawRoomProp(ctx, em, p, c));
  rc.corpses.forEach((cp, i) => drawCard(`corpse${cp.id ?? i}`, cp.x, cp.y, 256, (ctx, em, c) => draw.drawCorpse(ctx, em, cp, c)));
  for (const [key, k] of cards) if (k.seen !== frameNo) dropCard(key);
  stats.nCards = cards.size;

  drawGroundLayer(world);
  stats.nFx = drawFx();
  const t2 = performance.now();

  // 鏡頭、光、後製
  const sh = rc.cam.shake * rc.cam.shake * 0.35;
  placeCamera(sh * Math.sin(rc.juice.time * 61), sh * Math.sin(rc.juice.time * 53 + 2.1));
  room3d.update(rc.juice.time, camTarget);
  heroLight.position.set(world.hero.x, 1.6, world.hero.y + 0.6);
  post.render(scene, camera, { focus: camDist, focusRange: opt.pitch >= 65 ? 16 : opt.pitch >= 55 ? 9 : opt.pitch >= 40 ? 6.5 : 5, dof: opt.dof ? 1 : 0, flash: rc.juice.flash, flashColor: rc.juice.flashColor });
  if (settle) { const g = gl.getContext(); g.finish(); g.readPixels(0, 0, 1, 1, g.RGBA, g.UNSIGNED_BYTE, new Uint8Array(4)); }
  const t3 = performance.now();
  push(stats.cards, t2 - t1); push(stats.gpu, t3 - t2); push(stats.total, t3 - t1);
  return { borrowed: t1 - t0, cards: t2 - t1, gpu: t3 - t2 };
}

let last = performance.now(), acc = 0, frozen = false, borrowedTick = 0;
function frame(now) {
  requestAnimationFrame(frame);
  if (frozen || !world) { last = now; return; }
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now; acc += dt;
  let steps = 0;
  borrowedTick = 0;
  while (acc >= DT && steps < 8) { acc -= DT; borrowedTick += tick(); steps++; }
  if (acc > DT * 8) acc = 0;
  if (world.flags.cleared) { clearedAt ||= now; if (now - clearedAt > 2500) { clearedAt = 0; enterRoom(opt.scene); return; } }
  const r = renderFrame(dt);
  push(stats.borrowed, r.borrowed + borrowedTick);
  if (frameNo % 20 === 0) showStats();
}

// ---------- 頁面 ----------
/** 畫面最上面與最下面中間各看到地面的哪裡 → 前後看得到幾單位。 */
function visibleDepth() {
  const far = screenToWorld(window.innerWidth / 2, 0), near = screenToWorld(window.innerWidth / 2, window.innerHeight);
  return Math.round((near.y - far.y) * 10) / 10;
}
function showStats() {
  const r = (list) => stat(list).mean.toFixed(1);
  $("stats").textContent =
    `俯角 ${opt.pitch}°｜左右看得到 ${VIEW_W} 單位、前後 ${visibleDepth()} 單位（1.10：21.8）\n` +
    `新畫面一幀 ${r(stats.total)} ms（立牌與特效 ${r(stats.cards)}＋場景與後製 ${r(stats.gpu)}）\n` +
    `借用舊畫面維護狀態 ${r(stats.borrowed)} ms（正式版不會有）｜模擬 ${r(stats.sim)} ms\n` +
    `立牌 ${stats.nCards}、特效 ${stats.nFx}、岩石三角形 ${stats.rocks}｜進房建場景 ${stats.build} ms`;
}
for (const b of document.querySelectorAll("[data-pitch]")) b.onclick = () => setPitch(Number(b.dataset.pitch));
for (const b of document.querySelectorAll("[data-scene]")) b.onclick = () => enterRoom(b.dataset.scene);
const toggle = (id, key, labels) => { const b = $(id); const show = () => { b.textContent = labels[opt[key] ? 1 : 0]; b.classList.toggle("on", !!opt[key]); }; b.onclick = () => { opt[key] = !opt[key]; show(); }; show(); };
toggle("lean", "lean", ["精靈：完全直立", "精靈：往鏡頭後仰"]);
toggle("slash", "slashFlat", ["斬擊與投射物：立起來", "斬擊與投射物：貼地"]);
toggle("dof", "dof", ["景深：關", "景深：開"]);
toggle("auto", "auto", ["自動駕駛：關", "自動駕駛：開"]);
toggle("pixel", "pixel", ["整個場景像素化：關", "整個場景像素化：開"]);
$("pixel").addEventListener("click", resize);
toggle("rocks", "rocksChunky", ["岩石：細切面", "岩石：粗塊面＋三階明暗"]);
$("rocks").addEventListener("click", () => { opt.rocks = opt.rocksChunky ? "chunky" : "facet"; enterRoom(opt.scene); });
for (const h of HEROES) { const b = document.createElement("button"); b.dataset.hero = h.id; b.textContent = t(h.nameKey); b.onclick = () => { opt.hero = h.id; opt.loadout = 0; enterRoom(opt.scene); }; $("heroes").appendChild(b); }
$("next").onclick = () => { opt.loadout++; enterRoom(opt.scene); };
window.addEventListener("resize", resize);

/** 量測（跟 demos/perf 同一套場景、同樣的算法）：每個 tick 畫一幀，等顯示卡做完才計時。 */
async function bench(pitch = opt.pitch) {
  frozen = true; benching = true;
  setPitch(pitch);
  const results = [];
  for (const s of SCENES) {
    await enterRoom(s.key);
    await new Promise((r) => setTimeout(r, 400)); // 等岩石載完
    const drawMs = [], borrowed = [], cardMs = [], gpuMs = [];
    for (let i = 0; i < 900; i++) {
      const cmd = autopilot(world);
      if (world.cutscene && !world.cutscene.skipped) cmd.dodge = true;
      stepWorld(world, cmd);
      world.hero.hp = world.hero.maxHp;
      const events = drainEvents(world);
      const t0 = performance.now();
      hidden.tickCamera(world); hidden.handleEvents(events, world);
      camTarget.x += (world.hero.x - camTarget.x) * 0.14; camTarget.z += (world.hero.y - camTarget.z) * 0.14;
      const b0 = performance.now() - t0;
      const r = renderFrame(DT, true);
      if (i >= 120) { drawMs.push(r.cards + r.gpu); cardMs.push(r.cards); gpuMs.push(r.gpu); borrowed.push(r.borrowed + b0); }
    }
    results.push({ scene: s.key, room: world.roomId, buildMs: stats.build, draw: stat(drawMs), cards: stat(cardMs).mean, gpu: stat(gpuMs).mean, borrowed: stat(borrowed).mean, nCards: stats.nCards, nFx: stats.nFx, rocks: stats.rocks });
  }
  frozen = false; benching = false;
  const size = gl.getDrawingBufferSize(new THREE.Vector2());
  return { info: { view: "hd2d-proto", pitch, window: `${innerWidth}x${innerHeight}`, dpr: devicePixelRatio, canvas: `${size.x}x${size.y}` }, results };
}

window.__proto = {
  opt, stats, bench, setPitch, enterRoom, get world() { return world; }, rc, scene, camera,
  freeze(v = true) { frozen = v; },
  /** 推進 n 個 tick 再畫一幀（分頁在背景時截圖用）。 */
  advance(n = 1) { for (let i = 0; i < n; i++) { tick(); if (i % 2 === 1 || i === n - 1) renderFrame(DT * 2); } showStats(); return { tick: world.tick, hero: [world.hero.x, world.hero.y], enemies: world.entities.filter((e) => e.alive && e.type === "enemy").length }; },
};

resize();
await hidden.preloadAllFx();
await enterRoom(opt.scene);
requestAnimationFrame(frame);
