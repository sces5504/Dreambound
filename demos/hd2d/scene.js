// HD-2D 試作的場景（demos/hd2d/proto.js 呼叫）：把一個房間變成立體的東西——
//   地形：從「可走範圍」長出來的高低（遠離鏡頭那幾側隆起成土坡，靠鏡頭這一側往下掉成斷崖，才不會擋住玩的地方），貼上現有的地面圖；
//   樹：立牌式的像素圖（程式畫的），種在隆起的土坡上；岩石：規格包的碰撞網格（tools/hd2d/export_room_scene.mjs 轉出來的）；
//   光：天光＋一盞會投影子的主光、光柱、螢火蟲。
// 丟棄式的試作程式：正式版會重寫。

import * as THREE from "../../src/vendor/three/three.module.min.js";
import { PX, BORDER } from "../../src/render/ground.js";
import { hash2, fbm } from "../../src/render/pixel.js";

/** 每個區域的試作設定（顏色、有沒有樹）。只做了兩個區域。 */
export const LOOKS = {
  forest: {
    sky: 0x9fc4d8, groundTint: 0x35483e, sun: 0xffd9a0, sunPower: 2.3, ambient: 1.25, fog: 0x10201f, fogDensity: 0.012,
    trees: true, rock: [0x4a5052, 0x3f6b4c], shafts: 0xffe2a8, flies: 0xe9ffa0, background: 0x0b1617,
  },
  kiln: {
    sky: 0xd8a68c, groundTint: 0x4a2a22, sun: 0xffb070, sunPower: 2.0, ambient: 1.2, fog: 0x1c0d0a, fogDensity: 0.012,
    trees: false, rock: [0x3a2f30, 0x6a3a28], shafts: 0xff9a5a, flies: 0xffb060, background: 0x0c0605,
  },
};

/** 讓立牌整片都用「腳底」的深度：往後仰的立牌頂端才不會插進後面的東西裡（等於舊畫面「照腳的位置排前後」）。 */
export function footDepth(material, pull = 0.35) {
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader.replace("#include <project_vertex>", `#include <project_vertex>
      vec4 footView = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0);
      footView.z += ${pull.toFixed(2)};
      vec4 footClip = projectionMatrix * footView;
      gl_Position.z = footClip.z / footClip.w * gl_Position.w;`);
  };
  return material;
}

/** 可走範圍外推：每一格離可走格多遠（單位）、這一格是不是在可走範圍的「靠鏡頭那一側」。 */
function fieldOf(room) {
  const cell = 0.5, pad = BORDER / cell;
  const cols = Math.ceil(room.w / cell) + pad * 2, rows = Math.ceil(room.h / cell) + pad * 2;
  const walk = new Uint8Array(cols * rows);
  const g = room.grid;
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    const gc = c - pad, gr = r - pad;
    let ok = 0;
    if (g) ok = gc >= 0 && gr >= 0 && gc < g.cols && gr < g.rows && g.walk[gr * g.cols + gc] === 1 ? 1 : 0;
    else ok = gc >= 0 && gr >= 0 && gc * cell < room.w && gr * cell < room.h ? 1 : 0; // 手做的矩形房間：整個矩形都可走
    walk[r * cols + c] = ok;
  }
  // 距離（兩趟掃描的近似）
  const dist = new Float32Array(cols * rows).fill(1e6);
  for (let i = 0; i < dist.length; i++) if (walk[i]) dist[i] = 0;
  const relax = (i, j, d) => { if (dist[j] + d < dist[i]) dist[i] = dist[j] + d; };
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    const i = r * cols + c;
    if (c > 0) relax(i, i - 1, 1); if (r > 0) relax(i, i - cols, 1);
    if (c > 0 && r > 0) relax(i, i - cols - 1, 1.414); if (c < cols - 1 && r > 0) relax(i, i - cols + 1, 1.414);
  }
  for (let r = rows - 1; r >= 0; r--) for (let c = cols - 1; c >= 0; c--) {
    const i = r * cols + c;
    if (c < cols - 1) relax(i, i + 1, 1); if (r < rows - 1) relax(i, i + cols, 1);
    if (c < cols - 1 && r < rows - 1) relax(i, i + cols + 1, 1.414); if (c > 0 && r < rows - 1) relax(i, i + cols - 1, 1.414);
  }
  // 靠鏡頭那一側：這一格的北邊（遠離鏡頭）30 單位內有可走格 → 它隆起來會擋住玩的地方 → 改成往下掉
  const rise = new Float32Array(cols * rows);
  const REACH = 60;
  for (let c = 0; c < cols; c++) {
    let since = 1e6;
    for (let r = 0; r < rows; r++) {
      let any = 0;
      for (let k = -2; k <= 2; k++) { const cc = c + k; if (cc >= 0 && cc < cols && walk[r * cols + cc]) any = 1; }
      since = any ? 0 : since + 1;
      rise[r * cols + c] = since > REACH ? 1 : 0;
    }
  }
  // 抹平交界
  const tmp = new Float32Array(rise.length);
  for (let pass = 0; pass < 3; pass++) {
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      let s = 0, n = 0;
      for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) { const rr = r + dr, cc = c + dc; if (rr >= 0 && cc >= 0 && rr < rows && cc < cols) { s += rise[rr * cols + cc]; n++; } }
      tmp[r * cols + c] = s / n;
    }
    rise.set(tmp);
  }
  return { cell, pad, cols, rows, walk, dist, rise };
}

const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/** 某一格的高度（單位）。 */
function heightAt(f, c, r, seed) {
  const i = r * f.cols + c, d = f.dist[i] * f.cell;
  if (d <= 0) return 0;
  const n = fbm(c * 0.11, r * 0.11, seed, 3);
  const up = smooth(0.4, 2.4, d) * (1.5 + n * 2.2) + smooth(2.5, 7, d) * 1.6;
  const down = -(smooth(0.3, 1.5, d) * (2.4 + n * 1.5) + smooth(1.5, 6, d) * 7);
  return down + (up - down) * f.rise[i];
}

export function buildRoomScene(world, groundCanvas, look, pitchOf) {
  const room = world.room, seed = world.roomSeed ?? 1;
  const group = new THREE.Group();
  const f = fieldOf(room);
  const H = new Float32Array(f.cols * f.rows);
  for (let r = 0; r < f.rows; r++) for (let c = 0; c < f.cols; c++) H[r * f.cols + c] = heightAt(f, c, r, seed);
  const sampleH = (x, z) => {
    const c = Math.min(f.cols - 1, Math.max(0, Math.round(x / f.cell + f.pad))), r = Math.min(f.rows - 1, Math.max(0, Math.round(z / f.cell + f.pad)));
    return H[r * f.cols + c];
  };

  // ---------- 地形（一張網格，貼現有的地面圖）----------
  const geo = new THREE.BufferGeometry();
  const pos = new Float32Array(f.cols * f.rows * 3), uv = new Float32Array(f.cols * f.rows * 2), col = new Float32Array(f.cols * f.rows * 3);
  const gw = groundCanvas.width / PX, gh = groundCanvas.height / PX; // 地面圖涵蓋的範圍（單位），左上角在 (−BORDER, −BORDER)
  for (let r = 0; r < f.rows; r++) for (let c = 0; c < f.cols; c++) {
    const i = r * f.cols + c, x = (c - f.pad) * f.cell, z = (r - f.pad) * f.cell, h = H[i];
    pos.set([x, h, z], i * 3);
    uv.set([(x + BORDER) / gw, 1 - (z + BORDER) / gh], i * 2);
    const shade = h < 0 ? Math.max(0.12, 1 + h * 0.2) : 1; // 往下掉的斷崖越深越暗
    col.set([shade, shade, shade], i * 3);
  }
  const index = [];
  for (let r = 0; r < f.rows - 1; r++) for (let c = 0; c < f.cols - 1; c++) { const a = r * f.cols + c; index.push(a, a + f.cols, a + 1, a + 1, a + f.cols, a + f.cols + 1); }
  geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  geo.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
  geo.setAttribute("color", new THREE.BufferAttribute(col, 3));
  geo.setIndex(index);
  geo.computeVertexNormals();
  const groundTex = new THREE.CanvasTexture(groundCanvas);
  groundTex.colorSpace = THREE.SRGBColorSpace;
  groundTex.magFilter = THREE.NearestFilter; // 靠近看是一格一格的像素
  groundTex.minFilter = THREE.LinearMipmapLinearFilter; // 遠處用縮小圖，不會閃
  groundTex.anisotropy = 8;
  const terrain = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ map: groundTex, vertexColors: true }));
  terrain.receiveShadow = true; terrain.castShadow = true;
  group.add(terrain);

  // ---------- 樹（立牌）----------
  const trees = [];
  if (look.trees) {
    const variants = [0, 1, 2, 3, 4, 5].map((v) => treeTexture(seed * 7 + v));
    const mats = variants.map((t) => footDepth(new THREE.MeshLambertMaterial({ map: t.texture, alphaTest: 0.5, side: THREE.DoubleSide })));
    for (let r = 0; r < f.rows; r += 2) for (let c = 0; c < f.cols; c += 2) {
      const i = r * f.cols + c, d = f.dist[i] * f.cell;
      if (d < 1.4 || f.rise[i] < 0.75) continue;
      const k = hash2(c, r, seed + 5);
      if (k > (d < 4 ? 0.62 : 0.4)) continue;
      const v = Math.floor(hash2(c, r, seed + 9) * variants.length), t = variants[v];
      const s = 0.85 + hash2(c, r, seed + 13) * 0.6;
      const x = (c - f.pad) * f.cell + (hash2(c, r, seed + 2) - 0.5) * 0.8, z = (r - f.pad) * f.cell + (hash2(c, r, seed + 3) - 0.5) * 0.8;
      const g = new THREE.PlaneGeometry(t.w / PX * s, t.h / PX * s);
      g.translate(0, t.h / PX * s / 2 - 0.15, 0);
      const m = new THREE.Mesh(g, mats[v]);
      m.position.set(x, sampleH(x, z), z);
      if (hash2(c, r, seed + 17) > 0.5) m.scale.x = -1;
      m.castShadow = true; m.receiveShadow = false;
      trees.push(m); group.add(m);
    }
    // 斷崖下面的樹：只露出樹頂，填滿靠鏡頭這一側的深處（暗一點；景深會把它們糊掉）
    const lowMats = variants.map((t) => footDepth(new THREE.MeshLambertMaterial({ map: t.texture, alphaTest: 0.5, side: THREE.DoubleSide, color: 0x8a9a94 })));
    for (let r = 0; r < f.rows; r += 2) for (let c = 0; c < f.cols; c += 2) {
      const i = r * f.cols + c, d = f.dist[i] * f.cell;
      if (d < 2.2 || f.rise[i] > 0.2 || hash2(c, r, seed + 41) > 0.5) continue;
      const v = Math.floor(hash2(c, r, seed + 43) * variants.length), t = variants[v];
      const s = 1.0 + hash2(c, r, seed + 47) * 0.7, th = t.h / PX * s;
      const x = (c - f.pad) * f.cell, z = (r - f.pad) * f.cell;
      const g = new THREE.PlaneGeometry(t.w / PX * s, th);
      g.translate(0, th / 2, 0);
      const m = new THREE.Mesh(g, lowMats[v]);
      m.position.set(x, Math.min(sampleH(x, z), -th - 0.4 - hash2(c, r, seed + 53) * 2.5 - Math.min(4, d * 0.5)), z);
      if (hash2(c, r, seed + 59) > 0.5) m.scale.x = -1;
      trees.push(m); group.add(m);
    }
  }

  // ---------- 光 ----------
  const hemi = new THREE.HemisphereLight(look.sky, look.groundTint, look.ambient);
  const sun = new THREE.DirectionalLight(look.sun, look.sunPower);
  sun.castShadow = true;
  // 影子：場景裡會投影子的東西（地形、樹、岩石）都不會動 → 整個房間的影子圖只算一次（renderer.shadowMap.needsUpdate）
  sun.shadow.mapSize.set(4096, 4096);
  sun.shadow.bias = -0.0015; sun.shadow.normalBias = 0.05;
  const half = Math.max(room.w, room.h) / 2 + BORDER + 6;
  const sc = sun.shadow.camera; sc.left = -half; sc.right = half; sc.top = half; sc.bottom = -half; sc.near = 1; sc.far = half * 2 + 120;
  const SUN_DIR = new THREE.Vector3(-0.55, 0.72, -0.42).normalize(); // 從左後上方照過來：影子往右前方（朝鏡頭）落
  sun.target.position.set(room.w / 2, 0, room.h / 2);
  sun.position.copy(sun.target.position).addScaledVector(SUN_DIR, half + 60);
  group.add(hemi, sun, sun.target);

  // ---------- 光柱（加亮的斜片）----------
  const shafts = [];
  const shaftTex = shaftTexture();
  for (let i = 0; i < 5; i++) {
    const x = room.w * hash2(i, 1, seed + 31), z = room.h * hash2(i, 2, seed + 37);
    const m = new THREE.Mesh(new THREE.PlaneGeometry(2.2 + hash2(i, 3, seed) * 2.5, 13), new THREE.MeshBasicMaterial({ map: shaftTex, color: look.shafts, transparent: true, opacity: 0.06, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }));
    m.position.set(x, 5.2, z);
    m.rotation.z = 0.55; // 跟主光同一個斜向
    m.userData.phase = hash2(i, 4, seed) * 6.28;
    shafts.push(m); group.add(m);
  }

  // ---------- 螢火蟲 ----------
  const N = 90, fp = new Float32Array(N * 3), fseed = new Float32Array(N);
  for (let i = 0; i < N; i++) { fp.set([room.w * hash2(i, 5, seed), 0.4 + hash2(i, 6, seed) * 2.6, room.h * hash2(i, 7, seed)], i * 3); fseed[i] = hash2(i, 8, seed) * 100; }
  const fgeo = new THREE.BufferGeometry();
  fgeo.setAttribute("position", new THREE.BufferAttribute(fp, 3));
  const flies = new THREE.Points(fgeo, new THREE.PointsMaterial({ color: look.flies, size: 0.16, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
  flies.material.color.multiplyScalar(2.2); // 亮過門檻才會有泛光
  const fbase = fp.slice();
  group.add(flies);

  return {
    group, terrain, sampleH,
    /** 換鏡頭俯角時：樹跟著往後仰一半（完全直立的樹從高處看會扁成一條線）。 */
    setPitch(pitch) { for (const t of trees) t.rotation.x = -pitch * 0.45; },
    /** 每幀：光柱呼吸、螢火蟲飄。 */
    update(time, target) {
      for (const s of shafts) s.material.opacity = 0.045 + 0.025 * Math.sin(time * 0.5 + s.userData.phase);
      const a = flies.geometry.attributes.position;
      for (let i = 0; i < N; i++) {
        a.array[i * 3] = fbase[i * 3] + Math.sin(time * 0.4 + fseed[i]) * 0.9;
        a.array[i * 3 + 1] = fbase[i * 3 + 1] + Math.sin(time * 0.7 + fseed[i] * 1.7) * 0.35;
        a.array[i * 3 + 2] = fbase[i * 3 + 2] + Math.cos(time * 0.33 + fseed[i]) * 0.9;
      }
      a.needsUpdate = true;
    },
    dispose() { geo.dispose(); groundTex.dispose(); },
  };
}

/** 規格包的碰撞網格（岩石等）→ 一個多面體風格的 mesh。沒有轉檔的房間回傳 null。 */
export async function loadRocks(roomId, look, style = "facet") {
  const id = roomId.replace("room.spec_", "").replace("room.", "") + (style === "chunky" ? "c" : ""); // chunky＝粗塊面版的檔案（轉檔時 --grid 0.9 --suffix c）
  const base = new URL(`./scenes/${id}`, import.meta.url).href;
  try {
    const meta = await fetch(base + ".json").then((r) => (r.ok ? r.json() : null));
    if (!meta) return style === "chunky" ? loadRocks(roomId, look, "facet") : null; // 這間房沒有粗塊面版：用原本的
    const [pb, ib] = await Promise.all([fetch(base + ".pos.f32").then((r) => r.arrayBuffer()), fetch(base + ".idx.u32").then((r) => r.arrayBuffer())]);
    let geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(new Float32Array(pb), 3));
    geo.setIndex(new THREE.BufferAttribute(new Uint32Array(ib), 1));
    geo = geo.toNonIndexed(); // 每個面自己的頂點：一面一個顏色（切面感）
    geo.computeVertexNormals();
    const p = geo.attributes.position, n = geo.attributes.normal, col = new Float32Array(p.count * 3);
    const a = new THREE.Color(look.rock[0]), b = new THREE.Color(look.rock[1]), c = new THREE.Color();
    for (let i = 0; i < p.count; i += 3) {
      const up = Math.max(0, n.getY(i)), k = smooth(0.55, 0.95, up) * (0.5 + 0.5 * hash2(Math.round(p.getX(i) * 2), Math.round(p.getZ(i) * 2), 3));
      const tone = 0.8 + 0.4 * hash2(Math.round(p.getX(i) * 3), Math.round(p.getY(i) * 3 + p.getZ(i) * 5), 7);
      c.copy(a).lerp(b, style === "chunky" ? Math.round(k * 2) / 2 : k).multiplyScalar(style === "chunky" ? 0.85 + Math.round((tone - 0.8) * 5) * 0.1 : tone); // 粗塊面：顏色只分幾階
      for (let j = 0; j < 3; j++) col.set([c.r, c.g, c.b], (i + j) * 3);
    }
    geo.setAttribute("color", new THREE.BufferAttribute(col, 3));
    // 粗塊面版：明暗只分三階（像手繪的色塊），不要平滑的漸層
    const material = style === "chunky" ? new THREE.MeshToonMaterial({ vertexColors: true, side: THREE.DoubleSide, gradientMap: toonSteps() }) : new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
    const mesh = new THREE.Mesh(geo, material);
    mesh.castShadow = true; mesh.receiveShadow = true;
    mesh.userData.meta = meta;
    return mesh;
  } catch (err) { console.warn("岩石載入失敗", roomId, err); return null; }
}

// ---------- 程式畫的貼圖 ----------

/** 一棵樹的像素圖（樹幹＋一團一團的葉子，左上受光）。回傳 { texture, w, h }。 */
function treeTexture(seed) {
  const W = 96, Ht = 144;
  const cv = document.createElement("canvas"); cv.width = W; cv.height = Ht;
  const ctx = cv.getContext("2d"), img = ctx.createImageData(W, Ht), d = img.data;
  const rnd = (i) => hash2(i, seed, 91);
  const leaf = [[10, 26, 24], [17, 44, 38], [26, 68, 54], [44, 98, 66], [92, 140, 78], [178, 190, 104]];
  const bark = [[26, 18, 17], [48, 33, 27], [78, 55, 40]];
  const blobs = [];
  const n = 13 + Math.floor(rnd(1) * 6);
  for (let i = 0; i < n; i++) {
    const t = i / n, ang = rnd(10 + i) * 6.28, rad = (0.15 + 0.85 * rnd(30 + i)) * 26 * (1 - t * 0.35);
    blobs.push({ x: W / 2 + Math.cos(ang) * rad, y: 48 + Math.sin(ang) * rad * 0.72 - t * 14, r: 11 + rnd(50 + i) * 9 });
  }
  const put = (x, y, c) => { const o = (y * W + x) * 4; d[o] = c[0]; d[o + 1] = c[1]; d[o + 2] = c[2]; d[o + 3] = 255; };
  // 樹幹
  for (let y = 62; y < Ht - 2; y++) {
    const t = (y - 62) / (Ht - 64), half = 3.2 + t * t * 4.5 + (y > Ht - 12 ? (y - (Ht - 12)) * 0.7 : 0), cx = W / 2 + Math.sin(y * 0.09 + seed) * 1.6;
    for (let x = Math.round(cx - half); x <= Math.round(cx + half); x++) {
      const u = (x - cx) / half;
      put(x, y, bark[u < -0.35 ? 2 : u > 0.45 ? 0 : 1]);
    }
  }
  // 葉子
  for (let y = 0; y < 100; y++) for (let x = 0; x < W; x++) {
    let best = null, bd = 1e9;
    for (const b of blobs) { const dx = x - b.x, dy = y - b.y, q = (dx * dx + dy * dy) / (b.r * b.r); if (q < 1 && q < bd) { bd = q; best = b; } }
    if (!best) continue;
    const nx = (x - best.x) / best.r, ny = (y - best.y) / best.r;
    let lit = 0.5 - nx * 0.38 - ny * 0.55 + (hash2(x >> 1, y >> 1, seed) - 0.5) * 0.35 - (y / 100) * 0.25;
    if (bd > 0.82) lit -= 0.3;
    put(x, y, leaf[Math.max(0, Math.min(leaf.length - 1, Math.floor(lit * leaf.length + 1.2)))]);
  }
  ctx.putImageData(img, 0, 0);
  const texture = new THREE.CanvasTexture(cv);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.magFilter = THREE.NearestFilter; texture.minFilter = THREE.LinearMipmapLinearFilter;
  return { texture, w: W, h: Ht };
}

/** 三階明暗（給色塊風格的材質）。 */
function toonSteps() {
  const t = new THREE.DataTexture(new Uint8Array([90, 90, 90, 255, 170, 170, 170, 255, 255, 255, 255, 255]), 3, 1, THREE.RGBAFormat);
  t.magFilter = t.minFilter = THREE.NearestFilter; t.needsUpdate = true;
  return t;
}

/** 光柱的漸層貼圖（中間亮、兩側與上下淡出）。 */
function shaftTexture() {
  const cv = document.createElement("canvas"); cv.width = 32; cv.height = 128;
  const ctx = cv.getContext("2d"), img = ctx.createImageData(32, 128);
  for (let y = 0; y < 128; y++) for (let x = 0; x < 32; x++) {
    const u = 1 - Math.abs(x - 15.5) / 15.5, v = Math.sin((y / 127) * Math.PI);
    const a = u * u * v * 255;
    img.data.set([255, 255, 255, a], (y * 32 + x) * 4);
  }
  ctx.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
