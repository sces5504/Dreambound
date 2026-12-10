// HD-2D 的景物在 three.js 裡的那一層（薄的一層）：把 scenery.js 的地形與樹變成網格。規則不寫在這裡。
// 呼叫者：three_scene.js（每幀 sync：景物換了才重建，同一間房只建一次）。
// 地形：一張網格，頂點照高度圖；貼圖＝進房時畫好的整張地面圖（ground.js）放在中間，外圍用同一個主題的深色地面圖樣補滿；頂點明暗乘上去。
// 地面小物（草叢，issue #58）：three_clutter.js 的一個 InstancedMesh，跟著景物一起建、一起收。
// 樹：全部放在一個 InstancedMesh（一次畫完），格從貼圖集抄到一張自己的小貼圖、只上傳一次（樹全部同一張貼圖才能一次畫完；貼圖集可能分好幾頁）；著色器同英雄的立牌：後仰、整片一個深度。
// 深度（issue #52，depth_rule.js）：地形與樹都寫「正下方地面那一點」的深度（地面深度），前後只看南北，跟角色的立牌（站在高度 0）同一套。
// 淡出（#46）：每棵樹一個 aFade（每幀只在數字變了才更新這一個屬性，不重建、不傳貼圖）。同一份網格畫兩次：不透明的那次只畫沒淡的樹（照常寫深度）；
//   半透明的那次只畫變淡的樹，排在角色的立牌之後、不寫深度——被擋住的英雄先畫好，淡掉的樹再疊上去，才看得到他。

import * as THREE from "../../vendor/three/three.module.min.js";
import { PX, themeOf } from "../ground.js";
import { makeCanvas, hash2 } from "../pixel.js";
import { TREE_PULL, TREE_MARK } from "./depth_rule.js";
import { stripTexture } from "./atlas_strip.js";
import { SKIRT } from "./terrain.js";
import { createClutterMesh } from "./three_clutter.js";
import { createStructureMesh } from "./three_structures.js";
import { buildMeasuredMesh } from "./three_measured.js";
import { sceneOf, terrainPixel, reliefOf, reliefPixel } from "./scene_theme.js";

const TREE_VERT = /* glsl */ `
#define TREE_PULL ${TREE_PULL.toFixed(4)}
attribute vec3 aFoot; attribute vec2 aSize; attribute vec2 aAnchor; attribute float aLean; attribute float aFlip; attribute float aShade; attribute vec4 aRect; attribute float aFade;
varying vec2 vUv; varying float vShade; varying float vFade;
void main() {
  vec2 c = uv;
  float lx = (c.x - aAnchor.x) * aSize.x;
  float ly = (c.y - (1.0 - aAnchor.y)) * aSize.y;
  vec3 p = aFoot + vec3(lx, ly * cos(aLean), -ly * sin(aLean));
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
  vec4 fv = viewMatrix * vec4(aFoot.x, 0.0, aFoot.z, 1.0); // 地面深度（depth_rule.js treeDepth）：腳底正下方地面那一點——前後只看南北，樹牆一層一層疊、不擋站在南邊的角色
  fv.z += TREE_PULL; // 再往鏡頭拉一點：樹根在腳底以下的幾個像素不會被南邊一點點的地形咬掉
  vec4 foot = projectionMatrix * fv;
  gl_Position.z = foot.z / foot.w * gl_Position.w;
  float u = aFlip > 0.5 ? 1.0 - c.x : c.x;
  vUv = vec2(aRect.x + u * aRect.z, aRect.y + (1.0 - c.y) * aRect.w);
  vShade = aShade; vFade = aFade;
}`;
// 地形：貼圖 × 頂點明暗；深度用「正下方地面那一點」的深度（depth_rule.js terrainDepth）——站在地板上的角色永遠畫在後面（北邊）的土坡之上，
// 斷崖下的樹不會被它後面的崖壁切掉。同一條視線上越遠的地形一定越北，地形自己的遮擋不變。
const TERRAIN_VERT = /* glsl */ `
attribute vec3 color;
varying vec2 vUv; varying vec3 vColor;
void main() {
  vUv = uv; vColor = color;
  gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0);
  vec4 g = projectionMatrix * viewMatrix * vec4(position.x, 0.0, position.z, 1.0);
  gl_Position.z = g.z / g.w * gl_Position.w;
}`;
const TERRAIN_FRAG = /* glsl */ `
uniform sampler2D uMap;
varying vec2 vUv; varying vec3 vColor;
void main() { gl_FragColor = vec4(texture2D(uMap, vUv).rgb * vColor, 1.0); }`;

// 高起來的邊緣（issue #60，場景主題寫了 relief 的區域）：同一個地面深度；陡的面（崖面、大石的側面）不用由上往下的貼圖（會拉長），
// 改用世界座標貼一張「崖面」圖樣（沿著崖 × 高度，1 格像素＝1/16 單位，跟立牌一樣大），明暗只分三階（粗塊面）；平緩的地方照舊。
/** 法線的高度分量小於這個（約 55° 以上的坡）算「陡的面」，貼崖面圖樣。 */
const FACE_NY = 0.57;
/** 崖面的光（同 terrain.js 的頂點明暗：從左前上方照，面向鏡頭的崖面看得清楚）。 */
const FACE_LIGHT = (() => { const v = [-0.5, 0.75, 0.43], l = Math.hypot(...v); return v.map((x) => x / l); })();
const RELIEF_VERT = /* glsl */ `
attribute vec3 color; attribute float aMat;
varying vec2 vUv; varying vec3 vColor; varying vec3 vWorld; varying float vMat;
void main() {
  vUv = uv; vColor = color; vWorld = position; vMat = aMat;
  gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0);
  vec4 g = projectionMatrix * viewMatrix * vec4(position.x, 0.0, position.z, 1.0);
  gl_Position.z = g.z / g.w * gl_Position.w;
}`;
const RELIEF_FRAG = /* glsl */ `
uniform sampler2D uMap, uFace, uRockFace;
uniform vec3 uLight;
varying vec2 vUv; varying vec3 vColor; varying vec3 vWorld; varying float vMat;
void main() {
  vec3 n = normalize(cross(dFdx(vWorld), dFdy(vWorld)));
  if (n.y < 0.0) n = -n;
  if (n.y > ${FACE_NY.toFixed(3)}) { gl_FragColor = vec4(texture2D(uMap, vUv).rgb * vColor, 1.0); return; }
  vec2 f = abs(n.x) > abs(n.z) ? vec2(vWorld.z, vWorld.y) : vec2(vWorld.x, vWorld.y);
  f = (floor(f * 16.0) + 0.5) / 64.0;
  vec3 t = vMat > 0.5 ? texture2D(uRockFace, vec2(f.x, -f.y)).rgb : texture2D(uFace, vec2(f.x, -f.y)).rgb;
  float l = dot(n, uLight);
  gl_FragColor = vec4(t * (l > 0.5 ? 1.08 : l > 0.15 ? 0.84 : 0.62), 1.0);
}`;

// FADED＝半透明那次（只畫變淡的樹）；沒有＝不透明那次（只畫沒淡的樹）
const TREE_FRAG = /* glsl */ `
#define TREE_MARK ${TREE_MARK.toFixed(4)}
uniform sampler2D uMap;
varying vec2 vUv; varying float vShade; varying float vFade;
void main() {
#ifdef FADED
  if (vFade >= 0.999) discard;
#else
  if (vFade < 0.999) discard;
#endif
  vec4 t = texture2D(uMap, vUv);
  if (t.a < 0.5) discard;
#ifdef FADED
  gl_FragColor = vec4(t.rgb * vShade, vFade);
#else
  gl_FragColor = vec4(t.rgb * vShade, TREE_MARK); // alpha 當記號：後製知道這裡是樹（depth_rule.js）
#endif
}`;

/** scene＝three.js 的場景；renderer＝WebGLRenderer（拿非等向過濾的上限）。 */
export function createSceneryLayer(scene, renderer) {
  let current = null, terrainMesh = null, treeMesh = null, fadedMesh = null, clutter = null, structMesh = null; // clutter＝地面小物（草叢，three_clutter.js）；structMesh＝構件（橋、階梯…，three_structures.js）
  let fadeAttr = null, fadedList = []; // 淡出：每棵樹的 aFade、上一幀列出來（不是 1）的序號

  function clear() {
    if (fadedMesh) { scene.remove(fadedMesh); fadedMesh.material.dispose(); } // 跟不透明那份共用網格與貼圖：下面一起收
    for (const m of [terrainMesh, treeMesh, structMesh]) {
      if (!m) continue;
      scene.remove(m);
      m.geometry.dispose();
      m.material.uniforms?.uMap?.value?.dispose();
      m.material.uniforms?.uFace?.value?.dispose();
      m.material.uniforms?.uRockFace?.value?.dispose();
      m.material.map?.dispose();
      m.material.dispose();
    }
    if (clutter) { scene.remove(clutter.mesh); clutter.dispose(); clutter = null; }
    terrainMesh = treeMesh = fadedMesh = structMesh = null;
    fadeAttr = null; fadedList = [];
    current = null;
  }

  function buildTerrainMesh(t, groundCanvas, groundMask, room) {
    if (t.measured) return buildMeasuredMesh(t, { groundCanvas, groundMask, room, pattern, anisotropy: Math.min(8, renderer.capabilities.getMaxAnisotropy()) }); // 第六輪：量測地形（three_measured.js）
    const { cell, x0, y0, cols, rows, heights, shade } = t;
    const tx0 = x0 - cell / 2, ty0 = y0 - cell / 2, tw = cols * cell, th = rows * cell; // 貼圖涵蓋的範圍（單位）
    const tex = new THREE.CanvasTexture(terrainCanvas(groundCanvas, groundMask, room, t, tx0, ty0, tw, th));
    tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
    tex.magFilter = THREE.NearestFilter; // 靠近看是一格一格的像素
    tex.minFilter = THREE.LinearMipmapLinearFilter; // 遠處用縮小圖，不會閃
    tex.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    // 網格外面多一圈（SKIRT：外圈的高度、貼圖、明暗往外拉 SKIRT 單位）：21:9、縮放 0.8 時畫面的角看得到地形格子外面，不能露出破洞（審查修正 R9 #4；地形的資料不變）
    const C = cols + 2, R = rows + 2, n = C * R, pos = new Float32Array(n * 3), uv = new Float32Array(n * 2), col = new Float32Array(n * 3), src = new Uint32Array(n);
    const relief = !!t.cap; // 場景主題寫了 relief（issue #60）
    const at = (v, n0, o) => (v < 0 ? o - SKIRT : v >= n0 ? o + (n0 - 1) * cell + SKIRT : o + v * cell);
    for (let r = 0; r < R; r++) for (let c = 0; c < C; c++) {
      const i = r * C + c, j = Math.min(rows - 1, Math.max(0, r - 1)) * cols + Math.min(cols - 1, Math.max(0, c - 1)), x = at(c - 1, cols, x0), y = at(r - 1, rows, y0), s = shade[j];
      src[i] = j;
      pos[i * 3] = x; pos[i * 3 + 1] = heights[j]; pos[i * 3 + 2] = y;
      uv[i * 2] = (x - tx0) / tw; uv[i * 2 + 1] = 1 - (y - ty0) / th; // 畫布的上緣（v＝1）在世界 y 小的那邊（外圈超出 0–1：貼圖照邊上那一排）
      col[i * 3] = col[i * 3 + 1] = col[i * 3 + 2] = s;
    }
    const index = new Uint32Array((C - 1) * (R - 1) * 6);
    let k = 0;
    for (let r = 0; r < R - 1; r++) for (let c = 0; c < C - 1; c++) {
      const a = r * C + c;
      index[k++] = a; index[k++] = a + C; index[k++] = a + 1;
      index[k++] = a + 1; index[k++] = a + C; index[k++] = a + C + 1;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    geo.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
    geo.setAttribute("color", new THREE.BufferAttribute(col, 3));
    geo.setIndex(new THREE.BufferAttribute(index, 1));
    let material;
    if (relief) {
      const mat = new Float32Array(n);
      for (let i = 0; i < n; i++) mat[i] = t.mat[src[i]];
      geo.setAttribute("aMat", new THREE.BufferAttribute(mat, 1));
      const T = themeOf(room), tile = (kind) => { const x = new THREE.CanvasTexture(pattern(T, kind, room)); x.wrapS = x.wrapT = THREE.RepeatWrapping; x.magFilter = x.minFilter = THREE.NearestFilter; x.generateMipmaps = false; return x; };
      material = new THREE.ShaderMaterial({ vertexShader: RELIEF_VERT, fragmentShader: RELIEF_FRAG, uniforms: { uMap: { value: tex }, uFace: { value: tile("face") }, uRockFace: { value: tile("rockface") }, uLight: { value: new THREE.Vector3(...FACE_LIGHT) } } });
    } else material = new THREE.ShaderMaterial({ vertexShader: TERRAIN_VERT, fragmentShader: TERRAIN_FRAG, uniforms: { uMap: { value: tex } } });
    const mesh = new THREE.Mesh(geo, material);
    mesh.renderOrder = -10;
    mesh.frustumCulled = false;
    return mesh;
  }

  function buildTreeMesh(sc, atlas) {
    const { tex, rect } = stripTexture(sc.frames, atlas); // 景物立牌的格擠在一張自己的小貼圖上（atlas_strip.js）

    const n = sc.trees.length;
    const geo = new THREE.InstancedBufferGeometry();
    const quad = new THREE.PlaneGeometry(1, 1).translate(0.5, 0.5, 0);
    geo.index = quad.index;
    geo.setAttribute("position", quad.getAttribute("position"));
    geo.setAttribute("uv", quad.getAttribute("uv"));
    const att = (name, size) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(n * size), size); geo.setAttribute(name, a); return a.array; };
    att("aFade", 1).fill(1); // 淡出：一開始全部 1
    geo.getAttribute("aFade").setUsage(THREE.DynamicDrawUsage);
    const foot = att("aFoot", 3), size = att("aSize", 2), anchor = att("aAnchor", 2), lean = att("aLean", 1), flip = att("aFlip", 1), shade = att("aShade", 1), rects = att("aRect", 4);
    sc.trees.forEach((b, i) => {
      foot.set([b.foot.x, b.footH, b.foot.y], i * 3);
      size.set([b.size.w, b.size.h], i * 2);
      anchor.set([b.anchor.x, b.anchor.y], i * 2);
      lean[i] = (b.lean * Math.PI) / 180; flip[i] = b.flipX ? 1 : 0; shade[i] = b.shade;
      rects.set(rect.get(b.frame), i * 4); // [u, v（從上往下數）, 寬, 高]：一排放不下時 atlas_strip.js 會換排

    });
    geo.instanceCount = n;
    const uniforms = { uMap: { value: tex } };
    const mesh = new THREE.Mesh(geo, new THREE.ShaderMaterial({ vertexShader: TREE_VERT, fragmentShader: TREE_FRAG, uniforms }));
    mesh.frustumCulled = false;
    const faded = new THREE.Mesh(geo, new THREE.ShaderMaterial({ vertexShader: TREE_VERT, fragmentShader: TREE_FRAG, uniforms, defines: { FADED: 1 }, transparent: true, depthWrite: false }));
    faded.frustumCulled = false;
    faded.renderOrder = 1; // 角色的立牌（0）之後
    faded.visible = false;
    return { mesh, faded, fadeAttr: geo.getAttribute("aFade") };
  }

  return {
    /**
     * 每幀：scenery 跟上次不同（換房）才重建。groundCanvas＝這間房的地面圖（ground.js buildGround）；groundMask＝地面圖每個像素是地板（2）、描邊（1）還是邊界（0）
     * （ground_grid.js 的 floorMask；手做房間沒有）；room＝world.room（主題）；atlas＝立牌的貼圖集（樹的格）。
     */
    sync(scenery, { groundCanvas, groundMask = null, room, atlas }) {
      if (scenery === current) return;
      clear();
      if (!scenery || !groundCanvas) return;
      terrainMesh = buildTerrainMesh(scenery.terrain, groundCanvas, groundMask, room);
      scene.add(terrainMesh);
      if (scenery.trees.length) {
        const t = buildTreeMesh(scenery, atlas);
        treeMesh = t.mesh; fadedMesh = t.faded; fadeAttr = t.fadeAttr;
        scene.add(treeMesh); scene.add(fadedMesh);
      }
      structMesh = createStructureMesh(scenery.structures, scenery.structureColors); // 橋、階梯、木樁、船（issue #63；沒有＝null）
      if (structMesh) scene.add(structMesh);
      clutter = createClutterMesh(scenery.clutter, atlas); // 草叢（每個區域都有；沒有樹的區域也要建）
      if (clutter) scene.add(clutter.mesh);
      current = scenery;
    },
    /** 每幀：變淡的樹（場景描述的 sceneryFade：[{ tree, fade }]，沒有＝全部 1）。只在數字變了才更新 aFade。 */
    setFades(list) {
      if (!fadeAttr || (!list && !fadedList.length)) return; // 沒有樹淡、上一幀也沒有：什麼都不用做
      const a = fadeAttr.array;
      let changed = false;
      const now = new Map();
      for (const { tree, fade } of list ?? []) now.set(tree, Math.fround(fade)); // 屬性是 32 位元：比之前先換成一樣的精度
      for (const i of fadedList) if (!now.has(i) && a[i] !== 1) { a[i] = 1; changed = true; } // 上一幀淡、這一幀回到 1 的
      for (const [i, f] of now) if (a[i] !== f) { a[i] = f; changed = true; }
      fadedList = [...now.keys()];
      if (changed) fadeAttr.needsUpdate = true;
      fadedMesh.visible = fadedList.length > 0;
    },
    /** 每幀：草叢的擺動（畫面時間、焦點英雄的位置；只改 uniform）。 */
    setSway(time, hero) { clutter?.setSway(time, hero); },
    clear,
    get active() { return !!current; },
  };
}

/**
 * 地形的貼圖：外圍先用主題的深色地面補滿，整張地面圖（房間＋外圍 BORDER 格）放在中間，
 * 再把升高的頂點那一格蓋上苔地、下沉的那一格蓋上土崖（地面圖的牆是給 2D 畫面用的近黑色，立體以後看不出坡）。
 * 平的地方（可走格往外 1.5 單位）照原本的地面圖，地板的邊跟 1.10 一樣；只有升高那一側、地板外的近黑色邊界換成苔地（groundMask，issue #52）。
 * tx0／ty0／tw／th＝貼圖涵蓋的世界範圍（單位）。
 */
function terrainCanvas(groundCanvas, groundMask, room, t, tx0, ty0, tw, th) {
  const W = Math.round(tw * PX), H = Math.round(th * PX);
  const { canvas, ctx } = makeCanvas(W, H);
  const T = themeOf(room);
  ctx.fillStyle = ctx.createPattern(pattern(T, "deep", room), "repeat");
  ctx.fillRect(0, 0, W, H);
  const border = (groundCanvas.width / PX - room.w) / 2; // 地面圖的左上角在世界 (−BORDER, −BORDER)
  ctx.drawImage(groundCanvas, Math.round((-border - tx0) * PX), Math.round((-border - ty0) * PX));
  const relief = !!t.cap; // issue #60：大石的頂面、墨池的水面各有自己的圖樣
  const kinds = relief ? ["moss", "cliff", "rock", "pool"] : ["moss", "cliff"];
  const pats = Object.fromEntries(kinds.map((k) => [k, pattern(T, k, room)]));
  const fills = Object.fromEntries(kinds.map((k) => [k, ctx.createPattern(pats[k], "repeat")]));
  const kindOf = (i) => (relief && t.mat[i] ? "rock" : relief && t.low[i] ? "pool" : heights[i] > 0 ? "moss" : "cliff");
  const s = t.cell * PX, { cols, rows, heights, dist } = t;
  const hAt = (c, r) => heights[Math.min(rows - 1, Math.max(0, r)) * cols + Math.min(cols - 1, Math.max(0, c))];
  const edge = [];
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    const h = heights[r * cols + c];
    if (h === 0) continue;
    if (!hAt(c - 1, r) || !hAt(c + 1, r) || !hAt(c, r - 1) || !hAt(c, r + 1)) { edge.push(r * cols + c); continue; } // 交界：下面逐像素
    ctx.fillStyle = fills[kindOf(r * cols + c)];
    ctx.fillRect(Math.round(c * s), Math.round(r * s), Math.ceil(s), Math.ceil(s)); // 第 (c, r) 個頂點那一格（貼圖從頂點格的左上角開始）
  }
  // 交界的格：照內插的距離＋一點雜訊逐像素決定蓋不蓋（邊才不會是一格一格的階梯）
  const img = ctx.getImageData(0, 0, W, H), data = img.data;
  const src = Object.fromEntries(kinds.map((k) => [k, pats[k].getContext("2d").getImageData(0, 0, 64, 64).data]));
  const dAt = (c, r) => dist[Math.min(rows - 1, Math.max(0, r)) * cols + Math.min(cols - 1, Math.max(0, c))];
  for (const i of edge) {
    const c = i % cols, r = (i / cols) | 0, p = src[kindOf(i)];
    // 第 (c, r) 個頂點那一格＝像素 [c·s, (c+1)·s)（同上面的 fillRect；頂點在格的正中間）。#32 原本差了半格，每個交界格的右下四分之一沒蓋到、露出底下近黑的底色（破圖，issue #52）
    for (let py = Math.round(r * s); py < Math.round((r + 1) * s); py++) for (let px = Math.round(c * s); px < Math.round((c + 1) * s); px++) {
      if (px < 0 || py < 0 || px >= W || py >= H) continue;
      const fx = px / s - 0.5, fy = py / s - 0.5, c0 = Math.floor(fx), r0 = Math.floor(fy), ax = fx - c0, ay = fy - r0; // 像素中心在頂點格子裡的位置
      const d = (dAt(c0, r0) * (1 - ax) + dAt(c0 + 1, r0) * ax) * (1 - ay) + (dAt(c0, r0 + 1) * (1 - ax) + dAt(c0 + 1, r0 + 1) * ax) * ay;
      if (d < 1.55 + (hash2(px >> 1, py >> 1, 29) - 0.5) * 0.35) continue;
      const o = (py * W + px) * 4, q = ((py & 63) * 64 + (px & 63)) * 4;
      data[o] = p[q]; data[o + 1] = p[q + 1]; data[o + 2] = p[q + 2];
    }
  }
  // 地板外、土坡起來之前那一圈平地：地面圖畫的是 2D 畫面的近黑色邊界，立體之後像地板跟土坡中間有一條溝（站在北邊地板邊的角色看起來像被牆擋住）。
  // 升高那一側換成苔地（地板的描邊照舊）；斷崖那一側不動（崖邊的暗色照舊）。issue #52。
  if (groundMask) {
    const gw = groundCanvas.width, gh = groundCanvas.height, ox = Math.round((-border - tx0) * PX), oy = Math.round((-border - ty0) * PX);
    const up = new Uint8Array(cols * rows); // 這個頂點那一格是不是升高那一側
    for (let k = 0; k < up.length; k++) up[k] = t.rise[k] && heights[k] >= 0 ? 1 : 0;
    const gx0 = Math.max(0, -ox), gx1 = Math.min(gw, W - ox), colOf = new Int32Array(Math.max(0, gx1 - gx0));
    for (let gx = gx0; gx < gx1; gx++) colOf[gx - gx0] = Math.min(cols - 1, Math.floor((gx + ox) / s));
    const dst = new Uint32Array(data.buffer), mossPx = new Uint32Array(src.moss.buffer.slice(0)); // 一次抄一個像素（四個位元組）
    for (let gy = Math.max(0, -oy), gyEnd = Math.min(gh, H - oy); gy < gyEnd; gy++) {
      const py = gy + oy, rowK = Math.min(rows - 1, Math.floor(py / s)) * cols, rowG = gy * gw, rowD = py * W, rowM = (py & 63) * 64;
      for (let gx = gx0; gx < gx1; gx++) {
        if (groundMask[rowG + gx] !== 0 || !up[rowK + colOf[gx - gx0]]) continue;
        const px = gx + ox;
        dst[rowD + px] = mossPx[rowM + (px & 63)];
      }
    }
  }
  ctx.putImageData(img, 0, 0);
  return canvas;
}

/** 64×64 的地面圖樣：deep＝外圍深處；moss＝土坡；cliff＝斷崖。每個像素照這間房的場景主題（scene_theme.js 的 terrainPixel；沒寫＝#32 的預設）。 */
function pattern(T, kind, room) {
  const S = 64, scene = sceneOf(room.theme), byColor = reliefPixel(reliefOf(scene, room)?.colors, kind); // relief.colors 寫了這一種的顏色：照顏色畫（issue #60，換色不用改程式）
  const px = byColor ?? scene.terrainPixel ?? terrainPixel;
  const { canvas, ctx } = makeCanvas(S, S);
  const img = ctx.createImageData(S, S);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const rgb = px(T, kind, x, y);
    img.data.set([rgb[0], rgb[1], rgb[2], 255], (y * S + x) * 4);
  }
  ctx.putImageData(img, 0, 0);
  return canvas;
}
