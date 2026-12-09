// HD-2D 的景物在 three.js 裡的那一層（薄的一層）：把 scenery.js 的地形與樹變成網格。規則不寫在這裡。
// 呼叫者：three_scene.js（每幀 sync：景物換了才重建，同一間房只建一次）。
// 地形：一張網格，頂點照高度圖；貼圖＝進房時畫好的整張地面圖（ground.js）放在中間，外圍用同一個主題的深色地面圖樣補滿；頂點明暗乘上去。
// 樹：全部放在一個 InstancedMesh（一次畫完），格從貼圖集抄到一張自己的小貼圖、只上傳一次（樹全部同一張貼圖才能一次畫完；貼圖集可能分好幾頁）；著色器同英雄的立牌：後仰、整片一個深度。
// 深度（issue #52，depth_rule.js）：地形與樹都寫「正下方地面那一點」的深度（地面深度），前後只看南北，跟角色的立牌（站在高度 0）同一套。
// 淡出（#46）：每棵樹一個 aFade（每幀只在數字變了才更新這一個屬性，不重建、不傳貼圖）。同一份網格畫兩次：不透明的那次只畫沒淡的樹（照常寫深度）；
//   半透明的那次只畫變淡的樹，排在角色的立牌之後、不寫深度——被擋住的英雄先畫好，淡掉的樹再疊上去，才看得到他。

import * as THREE from "../../vendor/three/three.module.min.js";
import { PX, themeOf } from "../ground.js";
import { makeCanvas, hash2 } from "../pixel.js";
import { TREE_PULL, TREE_MARK } from "./depth_rule.js";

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
  let current = null, terrainMesh = null, treeMesh = null, fadedMesh = null;
  let fadeAttr = null, fadedList = []; // 淡出：每棵樹的 aFade、上一幀列出來（不是 1）的序號

  function clear() {
    if (fadedMesh) { scene.remove(fadedMesh); fadedMesh.material.dispose(); } // 跟不透明那份共用網格與貼圖：下面一起收
    for (const m of [terrainMesh, treeMesh]) {
      if (!m) continue;
      scene.remove(m);
      m.geometry.dispose();
      m.material.uniforms?.uMap?.value?.dispose();
      m.material.map?.dispose();
      m.material.dispose();
    }
    terrainMesh = treeMesh = fadedMesh = null;
    fadeAttr = null; fadedList = [];
    current = null;
  }

  function buildTerrainMesh(t, groundCanvas, groundMask, room) {
    const { cell, x0, y0, cols, rows, heights, shade } = t;
    const tx0 = x0 - cell / 2, ty0 = y0 - cell / 2, tw = cols * cell, th = rows * cell; // 貼圖涵蓋的範圍（單位）
    const tex = new THREE.CanvasTexture(terrainCanvas(groundCanvas, groundMask, room, t, tx0, ty0, tw, th));
    tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
    tex.magFilter = THREE.NearestFilter; // 靠近看是一格一格的像素
    tex.minFilter = THREE.LinearMipmapLinearFilter; // 遠處用縮小圖，不會閃
    tex.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    const n = cols * rows, pos = new Float32Array(n * 3), uv = new Float32Array(n * 2), col = new Float32Array(n * 3);
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      const i = r * cols + c, x = x0 + c * cell, y = y0 + r * cell, s = shade[i];
      pos[i * 3] = x; pos[i * 3 + 1] = heights[i]; pos[i * 3 + 2] = y;
      uv[i * 2] = (x - tx0) / tw; uv[i * 2 + 1] = 1 - (y - ty0) / th; // 畫布的上緣（v＝1）在世界 y 小的那邊
      col[i * 3] = col[i * 3 + 1] = col[i * 3 + 2] = s;
    }
    const index = new Uint32Array((cols - 1) * (rows - 1) * 6);
    let k = 0;
    for (let r = 0; r < rows - 1; r++) for (let c = 0; c < cols - 1; c++) {
      const a = r * cols + c;
      index[k++] = a; index[k++] = a + cols; index[k++] = a + 1;
      index[k++] = a + 1; index[k++] = a + cols; index[k++] = a + cols + 1;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    geo.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
    geo.setAttribute("color", new THREE.BufferAttribute(col, 3));
    geo.setIndex(new THREE.BufferAttribute(index, 1));
    const mesh = new THREE.Mesh(geo, new THREE.ShaderMaterial({ vertexShader: TERRAIN_VERT, fragmentShader: TERRAIN_FRAG, uniforms: { uMap: { value: tex } } }));
    mesh.renderOrder = -10;
    mesh.frustumCulled = false;
    return mesh;
  }

  function buildTreeMesh(sc, atlas) {
    // 樹的格擠在一張貼圖上（橫排）
    const keys = [...sc.frames.keys()];
    const W = keys.reduce((s, k) => s + sc.frames.get(k).w + 2, 0), H = Math.max(...keys.map((k) => sc.frames.get(k).h));
    const data = new Uint8Array(W * H * 4), rect = new Map();
    let ox = 0;
    for (const key of keys) {
      const f = atlas.peek(key), page = atlas.pages[f.page], S = atlas.pageSize; // 從貼圖集的頁抄出來（樹全部用一張自己的小貼圖、一次畫完）
      for (let y = 0; y < f.h; y++) data.set(page.data.subarray(((f.y + y) * S + f.x) * 4, ((f.y + y) * S + f.x + f.w) * 4), (y * W + ox) * 4);
      rect.set(key, [ox / W, 0, f.w / W, f.h / H]); // 第 0 列在貼圖的 v＝0（著色器用 1 − 列）
      ox += f.w + 2;
    }
    const tex = new THREE.DataTexture(data, W, H, THREE.RGBAFormat);
    tex.magFilter = THREE.NearestFilter; tex.minFilter = THREE.NearestFilter; tex.generateMipmaps = false;
    tex.needsUpdate = true;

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
      const [u, , w, h] = rect.get(b.frame);
      rects.set([u, 0, w, h], i * 4);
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
  ctx.fillStyle = ctx.createPattern(pattern(T, "deep"), "repeat");
  ctx.fillRect(0, 0, W, H);
  const border = (groundCanvas.width / PX - room.w) / 2; // 地面圖的左上角在世界 (−BORDER, −BORDER)
  ctx.drawImage(groundCanvas, Math.round((-border - tx0) * PX), Math.round((-border - ty0) * PX));
  const pats = { moss: pattern(T, "moss"), cliff: pattern(T, "cliff") };
  const moss = ctx.createPattern(pats.moss, "repeat"), cliff = ctx.createPattern(pats.cliff, "repeat");
  const s = t.cell * PX, { cols, rows, heights, dist } = t;
  const hAt = (c, r) => heights[Math.min(rows - 1, Math.max(0, r)) * cols + Math.min(cols - 1, Math.max(0, c))];
  const edge = [];
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    const h = heights[r * cols + c];
    if (h === 0) continue;
    if (!hAt(c - 1, r) || !hAt(c + 1, r) || !hAt(c, r - 1) || !hAt(c, r + 1)) { edge.push(r * cols + c); continue; } // 交界：下面逐像素
    ctx.fillStyle = h > 0 ? moss : cliff;
    ctx.fillRect(Math.round(c * s), Math.round(r * s), Math.ceil(s), Math.ceil(s)); // 第 (c, r) 個頂點那一格（貼圖從頂點格的左上角開始）
  }
  // 交界的格：照內插的距離＋一點雜訊逐像素決定蓋不蓋（邊才不會是一格一格的階梯）
  const img = ctx.getImageData(0, 0, W, H), data = img.data;
  const src = { moss: pats.moss.getContext("2d").getImageData(0, 0, 64, 64).data, cliff: pats.cliff.getContext("2d").getImageData(0, 0, 64, 64).data };
  const dAt = (c, r) => dist[Math.min(rows - 1, Math.max(0, r)) * cols + Math.min(cols - 1, Math.max(0, c))];
  for (const i of edge) {
    const c = i % cols, r = (i / cols) | 0, p = heights[i] > 0 ? src.moss : src.cliff;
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

/** 64×64 的地面圖樣：deep＝跟 ground_grid.js 牆的深處一樣暗；moss＝土坡的苔地；cliff＝斷崖的土。 */
function pattern(T, kind) {
  const S = 64;
  const { canvas, ctx } = makeCanvas(S, S);
  const img = ctx.createImageData(S, S);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const n = (hash2(x >> 3, y >> 3, 7) + hash2(x >> 2, y >> 2, 11)) / 2, fine = hash2(x >> 1, y >> 1, 13);
    let rgb;
    if (kind === "deep") { const b = T.floor[Math.min(2, Math.floor(n * 2.4 + fine * 0.5))], k = 0.2 + (fine - 0.5) * 0.05; rgb = [b[0] * k, b[1] * k, b[2] * k]; }
    else if (kind === "moss") rgb = T.floor[Math.min(4, 1 + Math.floor(n * 2.6 + fine * 0.6))];
    else { const b = T.dirt[Math.min(2, Math.floor(n * 2 + fine * 0.8))], k = 0.62; rgb = [b[0] * k, b[1] * k, b[2] * k]; }
    img.data.set([rgb[0], rgb[1], rgb[2], 255], (y * S + x) * 4);
  }
  ctx.putImageData(img, 0, 0);
  return canvas;
}
