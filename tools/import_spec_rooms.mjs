// 離線轉換器：把規格包的 190 間原版房間（導航網格＋場景錨點）轉成遊戲用的「可走格」佈局資料。
// 用法：node tools/import_spec_rooms.mjs [規格包根目錄]   → 寫出 src/content/room_layouts/<區域>.js
//       node tools/import_spec_rooms.mjs --extra [規格包根目錄] → 只寫 src/content/room_layouts/extra.js（首領前廳＋教學房；不動各區域檔）
// 誰用：只有開發者手動執行（結果提交進專案；遊戲執行時不需要規格包）。格式與假設見 docs/ROOM_LAYOUTS.md。

import fs from "node:fs";
import zlib from "node:zlib";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const EXTRA_ONLY = process.argv.includes("--extra");
const PACK = process.argv.slice(2).find((a) => !a.startsWith("--")) ?? "/Users/roy/Documents/ChatGPT/sodrecomp/deliverables/game_spec_pack";
const P = path.join(PACK, "portable");
const OUT = path.join(ROOT, "src/content/room_layouts");

const CELL = 0.5; // 一格 0.5 單位（英雄半徑 0.4）
const MARGIN = 8; // 可走區外多留幾格（畫邊界用）
// 規格區域 → 本作區域檔名（區域 id 見 src/content/zones.js 與 batches/zone_*.js）
const ZONES = {
  "zone.0005": "duskhusk", "zone.0002": "darkcave", "zone.0001": "kilnridge", "zone.0004": "frostflint",
  "zone.0003": "windmast", "zone.0006": "inkcourt", "zone.0007": "hushbell",
  "zone.0008": "pivotlight", // 樞光庭（終局區，tier −1）：起點 room.0057、門廊 room.0055、首領 room.0054
};
// 個別房間的特殊處理（樞光庭；格式與假設見 docs/ROOM_LAYOUTS.md「樞光庭」）：
//   exitNode：場景物件當出口（room.0055 沒有裂隙出口，規格靠「敲門」Shrine_PrimusDoor 前往首領房）
//   heightBand：只留首領區段高度 ± 這麼多的導航多邊形（room.0054 的場地下方還疊著幾層地形）
//   ending：終局區（門檻、光柱）＋開口環片塊（Primus_Pizza 的朝向）
//   props：起點房的設施（場景物件 → 本作道具種類，位置貼到可走格）；pillars：裝飾的刻度柱（場景根物件名稱）
const SPECIAL = {
  "room.0057": {
    props: [
      { kind: "unmannedMerchant", node: /^PropEnt_Merchant_Unmanned/ }, // 無人商店（Jonas 商人隱形、不可選取：只有攤位）
      { kind: "well", node: /^Shrine_UpgradeWell/ },
      { kind: "guidance", node: /^Shrine_BlessedGuidance/, blessed: true },
      { kind: "ascension", node: /^Shrine_Ascension/ },
      { kind: "artifactGiver", node: /^Shrine_ArtifactGiver/, artifact: "taleOfTheChamber" }, // Artifact_ATaleOfTheChamber
    ],
    pillars: /^Pillar( \(\d+\))?$/,
    exitConfirm: true, // 規格：起點房出口明確指定節點 1，先開「是／取消」確認（ROOM_TRAVEL_BINDINGS「特殊出口」）
  },
  "room.0055": { exitNode: /^Shrine_PrimusDoor/, exitKind: "primusDoor", exitNext: 2 }, // 敲門的完成回呼 LoadNode(to = 2)（Shrine_PrimusDoor.cs）
  "room.0054": { heightBand: 3, ending: true },
};
const ISLAND_GAP = 16; // 終局區放在場地右邊幾單位外（中間是不可走的虛空；假設，見 docs/ROOM_LAYOUTS.md）
const ISLAND_R = 12; // 終局區只留門檻—光柱連線 12 單位內的格
const ROLES = new Set(["start", "combat", "merchant", "boss"]);
// --extra：首領前廳（首領房場景裡英雄出生的入口區，規格 DewBossRoomEntry／Shrine_Despair／走道；格式見 docs/ROOM_LAYOUTS.md「首領前廳」）與教學房
const ANTE_ROOMS = ["room.0155", "room.0045", "room.0026", "room.0087", "room.0058", "room.0183", "room.0128"]; // 7 區首領房（樞光庭 room.0054 不做）
const ANTE_TRIGGER = 3; // 前廳出口的觸發半徑（假設：規格 Boss Room Entry 的觸發區是 9×5～19×9 的方盒，這裡用圓）
const TUTORIAL_ROOM = "room.0147"; // 規格教學房（PlayTutorial_Tutorial_Intro，場景 level6）

const readJson = (f) => JSON.parse(fs.readFileSync(f, "utf8"));
const { decodeNavmesh } = await import(pathToFileURL(path.join(P, "navigation/decode_navmesh.mjs")).href);
const { buildPortalCandidates } = await import(pathToFileURL(path.join(P, "navigation/navmesh_portals.mjs")).href);
const encounters = readJson(path.join(P, "room_encounter_index.json")).rooms;
const travel = readJson(path.join(P, "room_travel_bindings.json")).rooms;
const barriers = readJson(path.join(P, "navigation/room_barriers.json")).barriers;

// ---------- 場景錨點（英雄出生點、區段多邊形、商人、首領場地）：從 assets/by_type 的 Transform 鏈算世界座標 ----------
const BY_TYPE = path.join(PACK, "assets/by_type");
const isLevel = (s) => /^level\d+$/.test(s);
const comps = Object.fromEntries(["Room_HeroSpawnPos", "RoomSection", "PropEnt_Merchant_Jonas", "Room_BossArena"].map((t) => [t, readJson(path.join(BY_TYPE, t + ".json")).filter((x) => isLevel(x.source))]));
console.error("讀取 Transform.json …");
const transforms = new Map(); // source → Map(pathID → { father, p, r, s })
const byGameObject = new Map(); // source → Map(gameObject → transform pathID)
for (const t of readJson(path.join(BY_TYPE, "Transform.json"))) {
  if (!isLevel(t.source)) continue;
  if (!transforms.has(t.source)) { transforms.set(t.source, new Map()); byGameObject.set(t.source, new Map()); }
  const d = t.data;
  transforms.get(t.source).set(String(t.pathID), { father: String(d.m_Father?.m_PathID ?? 0), p: d.m_LocalPosition, r: d.m_LocalRotation, s: d.m_LocalScale });
  byGameObject.get(t.source).set(String(d.m_GameObject.m_PathID), String(t.pathID));
}
function trs(p, r, s) {
  const { x, y, z, w } = r;
  return [
    (1 - 2 * (y * y + z * z)) * s.x, 2 * (x * y - z * w) * s.y, 2 * (x * z + y * w) * s.z, p.x,
    2 * (x * y + z * w) * s.x, (1 - 2 * (x * x + z * z)) * s.y, 2 * (y * z - x * w) * s.z, p.y,
    2 * (x * z - y * w) * s.x, 2 * (y * z + x * w) * s.y, (1 - 2 * (x * x + y * y)) * s.z, p.z,
    0, 0, 0, 1,
  ];
}
function mul(a, b) {
  const o = new Array(16).fill(0);
  for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) for (let k = 0; k < 4; k++) o[i * 4 + j] += a[i * 4 + k] * b[k * 4 + j];
  return o;
}
function worldMatrix(source, gameObject) {
  const map = transforms.get(source);
  let id = byGameObject.get(source)?.get(String(gameObject)), m = null;
  while (id && id !== "0" && map.has(id)) { const t = map.get(id); const l = trs(t.p, t.r, t.s); m = m ? mul(l, m) : l; id = t.father; }
  return m;
}
/** Transform pathID → 世界矩陣（教學房的蜘蛛出生點等只有 Transform 的錨點）。 */
function worldMatrixT(source, transformId) {
  const map = transforms.get(source);
  let id = String(transformId), m = null;
  while (id && id !== "0" && map.has(id)) { const t = map.get(id); const l = trs(t.p, t.r, t.s); m = m ? mul(l, m) : l; id = t.father; }
  return m;
}
const anchorsOf = (type, source) => comps[type].filter((c) => c.source === source).map((c) => ({ c, m: worldMatrix(source, c.gameObject?.pathID ?? c.data?.m_GameObject?.m_PathID) }));

// ---------- 導航網格 → 格子 ----------
function inPoly(px, pz, pts) {
  let c = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [xi, zi] = pts[i], [xj, zj] = pts[j];
    if ((zi > pz) !== (zj > pz) && px < ((xj - xi) * (pz - zi)) / (zj - zi) + xi) c = !c;
  }
  return c;
}

function convertRoom(roomId, { ante = false } = {}) {
  const enc = encounters[roomId], bind = travel[roomId];
  const level = enc.source;
  const scene = readJson(path.join(PACK, enc.scene));
  const node = new Map(scene.nodes.map((n) => [n.transformID, n]));
  const posOf = (m) => [m[3], m[11]]; // 世界 X、Z
  const pos3 = (m) => [m[3], m[7], m[11]]; // 世界 X、Y（高度）、Z

  // 錨點（世界 X/Z）
  const heroA = anchorsOf("Room_HeroSpawnPos", level)[0];
  const hero = posOf(heroA.m), heroY = pos3(heroA.m);
  const sectionAssets = new Map(anchorsOf("RoomSection", level).map((a) => [String(a.c.pathID), a]));
  const sections = enc.sections.map((s) => {
    const a = sectionAssets.get(String(s.pathID));
    const m = a?.m;
    const tp = s.transformChain.at(-1).position;
    const pivot = m ? posOf(m) : [tp.x, tp.z], pivot3 = m ? pos3(m) : [tp.x, tp.y, tp.z];
    const poly = m ? (a.c.data.vectors ?? []).map((v) => [m[0] * v.x + m[2] * v.y + m[3], m[8] * v.x + m[10] * v.y + m[11]]) : [];
    const nodes = (a?.c.data._nodes ?? []).map((n) => [n.x, n.z]);
    const b = bind.sections.find((x) => x.sectionId === String(s.pathID));
    return {
      id: String(s.pathID), name: s.transformChain.at(-1).name, pivot, pivot3, poly, nodes,
      // 規格 SectionCombatAreaType：0 Random、1 Yes、2 No
      combat: s.monsters?.combatAreaSettings === 1, clearOnEnter: !!s.clearRoomOnEnterFirstTime,
      // 規格 CombatAreaActivateCondition：0 OnEnterFirstTime（第一位英雄進入就開戰）、1 OnEveryonePresent（全員到齊才開戰；多人用）
      everyone: s.monsters?.activateCondition === 1,
      barrierIds: b?.barrierPathIds ?? [],
    };
  });
  const exits = bind.portals.map((pt) => {
    const n = node.get(pt.transformId);
    return n ? { kind: pt.kind, pos: posOf(n.matrixRowMajor), pos3: pos3(n.matrixRowMajor), charge: pt.chargeDuration, next: pt.nextNodeIndex, forceNextZone: pt.forceNextZone } : null;
  }).filter(Boolean);
  if (roomId === TUTORIAL_ROOM) exits.splice(1); // 教學房：只留第一個教學出口（裂隙區段那個；另一個通往下一段教學，沒做）
  const special = SPECIAL[roomId] ?? {};
  if (special.exitNode) {
    const n = scene.nodes.find((x) => special.exitNode.test(x.gameObject.name));
    if (n) exits.push({ kind: special.exitKind, pos: posOf(n.matrixRowMajor), pos3: pos3(n.matrixRowMajor), charge: 0, next: special.exitNext ?? -1 });
  }
  const merchant = anchorsOf("PropEnt_Merchant_Jonas", level).map((a) => posOf(a.m))[0] ?? null;
  const arenaA = anchorsOf("Room_BossArena", level)[0];
  const arena = arenaA ? { pos: posOf(arenaA.m), r: arenaA.c.data.radius } : null;
  // 房門：NavMeshObstacle 的方盒（中心＋半邊長），用房門 Transform 轉到世界
  const doors = barriers.filter((b) => b.roomId === roomId).map((b) => {
    const n = node.get(b.transformId), ob = scene.navMeshObstacles.find((o) => o.pathID === b.obstacleId);
    if (!n || !ob) return null;
    const m = n.matrixRowMajor, e = ob.serialized.m_Extents, c = ob.serialized.m_Center;
    const corner = (sx, sz) => { const lx = c.x + sx * e.x, lz = c.z + sz * e.z; return [m[0] * lx + m[2] * lz + m[3], m[8] * lx + m[10] * lz + m[11]]; };
    return { id: b.behaviorPathId, corners: [corner(-1, -1), corner(1, -1), corner(1, 1), corner(-1, 1)], oneWay: !!b.oneWay };
  }).filter(Boolean);

  // 島與島之間的傳送（規格 Shrine_Despair：祭壇 → 子物件 Target Position）；首領房的入口觸發區（Boss Room Entry）
  const links = [];
  for (const n of scene.nodes) {
    if (!/^Shrine_Despair/.test(n.gameObject.name)) continue;
    const tgt = scene.nodes.find((c) => c.parent?.[1] === n.transformID && c.gameObject.name === "Target Position");
    if (tgt) links.push({ from: pos3(n.matrixRowMajor), to: pos3(tgt.matrixRowMajor), kind: "shrine" });
  }
  const bossEntry = scene.nodes.find((n) => /^Boss Room Entry/.test(n.gameObject.name));
  const extraAnchors = links.flatMap((l) => [l.from, l.to]);

  // 導航多邊形圖：同 tile 鄰接＋跨 tile 候選邊（兩端高度差 < 0.5，假設），從錨點所在的多邊形出發洪水填色。
  // 只留下走得到的多邊形（導航網格涵蓋整片場景地形，外面有很多走不到的雜訊；也避免上下兩層在 X/Z 平面疊在一起）。
  const nav = decodeNavmesh(new Uint8Array(zlib.gunzipSync(fs.readFileSync(path.join(P, "navigation", enc.navigation)))));
  const polys = [], base = [];
  for (const [ti, t] of nav.tiles.entries()) {
    base.push(polys.length);
    for (const p of t.polygons) {
      const pts = p.vertices.map((i) => [t.vertices[i][0], t.vertices[i][2]]);
      polys.push({ ti, p, pts, y: p.vertices.reduce((a, i) => a + t.vertices[i][1], 0) / p.vertices.length });
    }
  }
  const adj = polys.map(() => []);
  for (const [k, q] of polys.entries()) for (const n of q.p.neighbors) if (n > 0 && n < 0x8000) adj[k].push(base[q.ti] + n - 1);
  for (const c of buildPortalCandidates(nav.tiles)) {
    if (Math.max(...c.heightDelta.map(Math.abs)) >= 0.5) continue;
    const a = base[c.from[0]] + c.from[1], b = base[c.to[0]] + c.to[1];
    adj[a].push(b); adj[b].push(a);
  }
  const anchors3 = [heroY, ...exits.map((e) => e.pos3), ...sections.map((s) => s.pivot3), ...extraAnchors].filter(Boolean);
  const bandY = special.heightBand ? (sections.find((s) => s.combat) ?? sections[0]).pivot3[1] : null;
  const inBand = (k) => bandY === null || Math.abs(polys[k].y - bandY) <= special.heightBand;
  const reached = new Uint8Array(polys.length);
  const queue = [];
  /** 錨點所在的導航多邊形（X/Z 包含、高度最接近；找不到回傳 −1）。 */
  const polyAt = ([x, y, z]) => {
    let best = -1, bestScore = Infinity;
    for (const [k, q] of polys.entries()) {
      const inside = inPoly(x, z, q.pts);
      const cx = q.pts.reduce((a, v) => a + v[0], 0) / q.pts.length, cz = q.pts.reduce((a, v) => a + v[1], 0) / q.pts.length;
      const d2 = inside ? 0 : (cx - x) ** 2 + (cz - z) ** 2;
      if (d2 > 9) continue;
      const score = d2 + Math.abs(q.y - y) * 2;
      if (score < bestScore) { bestScore = score; best = k; }
    }
    return best;
  };
  for (const p3 of anchors3) {
    const best = polyAt(p3);
    if (best >= 0 && inBand(best) && !reached[best]) { reached[best] = 1; queue.push(best); }
  }
  while (queue.length) { const k = queue.pop(); for (const n of adj[k]) if (!reached[n] && inBand(n)) { reached[n] = 1; queue.push(n); } }
  // 範圍：走得到的多邊形外框
  let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
  for (const [k, q] of polys.entries()) if (reached[k]) for (const [x, z] of q.pts) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
  x0 -= 1; x1 += 1; z0 -= 1; z1 += 1;
  const W = Math.ceil((x1 - x0) / CELL), H = Math.ceil((z1 - z0) / CELL);
  // 格 (c, r)：世界 X = x0 + (c+0.5)·CELL，世界 Z = z1 − (r+0.5)·CELL（畫面上方＝+Z，假設：規格鏡頭角度 0）
  const raw = new Uint8Array(W * H);
  for (const [k, q] of polys.entries()) {
    if (!reached[k]) continue;
    const xs = q.pts.map((v) => v[0]), zs = q.pts.map((v) => v[1]);
    const c0 = Math.max(0, Math.floor((Math.min(...xs) - x0) / CELL)), c1 = Math.min(W - 1, Math.ceil((Math.max(...xs) - x0) / CELL));
    const r0 = Math.max(0, Math.floor((z1 - Math.max(...zs)) / CELL)), r1 = Math.min(H - 1, Math.ceil((z1 - Math.min(...zs)) / CELL));
    for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) if (inPoly(x0 + (c + 0.5) * CELL, z1 - (r + 0.5) * CELL, q.pts)) raw[r * W + c] = 1;
  }
  // 補縫：格中心剛好落在 tile 邊界時兩邊都不算；左右或上下都是可走就補上（只補已走得到的多邊形之間，不會連到房外）
  const comp = raw.slice();
  for (let r = 1; r < H - 1; r++) for (let c = 1; c < W - 1; c++) {
    const i = r * W + c;
    if (!raw[i] && ((raw[i - 1] && raw[i + 1]) || (raw[i - W] && raw[i + W]))) comp[i] = 1;
  }
  // 首領前廳（ante）：前廳出口＝Boss Room Entry 觸發區（熔脊、風桅、靛痕）／傳送祭壇（寂鐘原）／走道進入首領區段的地方（森林、礦潮、霜燧）。
  // 走道相連的三間：把首領區段多邊形裡的格挖掉，前廳只剩出生點那一側（假設：規格是同一個場景，走進首領區段就開戰）。
  let anteExit = null;
  if (ante) {
    const bs = sections.find((x) => x.combat) ?? sections[0];
    if (bossEntry) anteExit = posOf(bossEntry.matrixRowMajor);
    else if (links.length) anteExit = [links[0].from[0], links[0].from[2]];
    else {
      const at = ([x, z]) => Math.floor((z1 - z) / CELL) * W + Math.floor((x - x0) / CELL);
      const near = (i) => { const c = i % W, r = (i / W) | 0; for (let d = 0; d < 12; d++) for (let dr = -d; dr <= d; dr++) for (let dc = -d; dc <= d; dc++) { const cc = c + dc, rr = r + dr; if (cc >= 0 && rr >= 0 && cc < W && rr < H && comp[rr * W + cc]) return rr * W + cc; } return -1; };
      const from = near(at(hero)), to = near(at(bs.pivot)), prev = new Int32Array(W * H).fill(-1), q = [from];
      prev[from] = from;
      for (let h = 0; h < q.length && prev[to] < 0; h++) { const i = q[h]; for (const j of [i + 1, i - 1, i + W, i - W]) if (j >= 0 && j < W * H && comp[j] && prev[j] < 0) { prev[j] = i; q.push(j); } }
      if (prev[to] < 0) throw new Error("前廳走道找不到首領區段");
      const path = [];
      for (let i = to; i !== from; i = prev[i]) path.push(i);
      path.push(from); path.reverse();
      const wx = (i) => [x0 + ((i % W) + 0.5) * CELL, z1 - (((i / W) | 0) + 0.5) * CELL];
      const k = path.findIndex((i) => inPoly(...wx(i), bs.poly));
      anteExit = wx(path[Math.max(0, k - 4)]); // 進入首領區段前 2 單位
      for (let i = 0; i < W * H; i++) if (comp[i] && inPoly(...wx(i), bs.poly)) comp[i] = 0;
    }
  }
  // 連通塊：只留有錨點（英雄、出口、區段中心、傳送兩端、商人）的塊；沒有錨點的小碎塊（光柵化的細縫）丟掉（假設）
  const label = new Int32Array(W * H).fill(-1);
  let nComp = 0;
  for (let i = 0; i < W * H; i++) {
    if (!comp[i] || label[i] >= 0) continue;
    const st = [i]; label[i] = nComp;
    while (st.length) {
      const j = st.pop(), c = j % W, r = (j / W) | 0;
      for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const cc = c + dc, rr = r + dr;
        if (cc < 0 || rr < 0 || cc >= W || rr >= H) continue;
        const k = rr * W + cc;
        if (comp[k] && label[k] < 0) { label[k] = nComp; st.push(k); }
      }
    }
    nComp++;
  }
  const rawCellOf = ([x, z]) => [Math.floor((x - x0) / CELL), Math.floor((z1 - z) / CELL)];
  const compAt = (p, maxR = 6) => { // 錨點附近（6 格內）最近的可走格屬於哪一塊
    const [c, r] = rawCellOf(p);
    for (let d = 0; d <= maxR; d++) for (let dr = -d; dr <= d; dr++) for (let dc = -d; dc <= d; dc++) {
      if (Math.max(Math.abs(dr), Math.abs(dc)) !== d) continue;
      const cc = c + dc, rr = r + dr;
      if (cc >= 0 && rr >= 0 && cc < W && rr < H && label[rr * W + cc] >= 0) return label[rr * W + cc];
    }
    return -1;
  };
  const xz = (p3) => [p3[0], p3[2]];
  const keep = new Set();
  const boss = enc.role === "boss" && !ante; // ante：首領房場景的前廳（另存一份佈局，首領房本身不變）
  const bossSection = boss ? sections.find((s) => s.combat) ?? sections[0] : null;
  if (ante) keep.add(compAt(hero));
  else if (boss) keep.add(compAt(bossSection.pivot)); // 首領房：只留首領場地（入口前廳另存成前廳佈局 --extra，英雄從場地邊進場；假設）
  else for (const p of [hero, ...exits.map((e) => e.pos), ...sections.map((s) => s.pivot), ...links.flatMap((l) => [xz(l.from), xz(l.to)]), merchant].filter(Boolean)) keep.add(compAt(p));
  keep.delete(-1);
  for (let i = 0; i < W * H; i++) if (comp[i] && !keep.has(label[i])) comp[i] = 0;
  // 首領房：英雄改從場地裡「最靠近原本入口」的點出生（有傳送祭壇用它的目標點，否則用前廳的英雄出生點）
  let heroAt = hero;
  if (boss) heroAt = links[0] ? xz(links[0].to) : bossEntry ? posOf(bossEntry.matrixRowMajor) : hero;

  // 限縮範圍（假設）：有些房間（熔脊的熔岩地形）導航網格連到很遠的外圍地形，規格的邊界應該是沒有烘進導航網格的碰撞／熔岩。
  // 只留離區段多邊形、英雄、出口、傳送點、商人 CLIP 單位內的格；被切斷的錨點用原本的最短路徑（外擴 3 單位）接回來。
  clipToAnchors();
  function clipToAnchors() {
    const CLIP = 10, R = Math.round(CLIP / CELL);
    const near = new Int32Array(W * H).fill(-1), q = [];
    const seed = (i) => { if (i >= 0 && near[i] < 0) { near[i] = 0; q.push(i); } };
    const cellIdx = ([x, z]) => { const c = Math.floor((x - x0) / CELL), r = Math.floor((z1 - z) / CELL); return c >= 0 && r >= 0 && c < W && r < H ? r * W + c : -1; };
    const anchorPts = ante ? [hero, anteExit] : boss ? [bossSection.pivot, ...(arena ? [arena.pos] : [])] : [hero, ...exits.map((e) => e.pos), ...sections.map((s) => s.pivot), ...links.flatMap((l) => [xz(l.from), xz(l.to)]), merchant].filter(Boolean);
    for (const p of anchorPts) seed(cellIdx(p));
    for (const sct of ante ? [] : boss ? [bossSection] : sections) {
      if (sct.poly.length < 3) continue;
      const xs = sct.poly.map((v) => v[0]), zs = sct.poly.map((v) => v[1]);
      for (let z = Math.min(...zs); z <= Math.max(...zs); z += CELL) for (let x = Math.min(...xs); x <= Math.max(...xs); x += CELL) if (inPoly(x, z, sct.poly)) seed(cellIdx([x, z]));
    }
    if (boss && arena) { // 首領場地：半徑內全留
      const [ac, ar] = rawCellOf(arena.pos), rr = Math.ceil(arena.r / CELL);
      for (let r = ar - rr; r <= ar + rr; r++) for (let c = ac - rr; c <= ac + rr; c++) if (c >= 0 && r >= 0 && c < W && r < H && (c - ac) ** 2 + (r - ar) ** 2 <= rr * rr) seed(r * W + c);
    }
    for (let h = 0; h < q.length; h++) {
      const i = q[h];
      if (near[i] >= R) continue;
      const c = i % W, r = (i / W) | 0;
      for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
        const cc = c + dc, rr = r + dr;
        if (cc < 0 || rr < 0 || cc >= W || rr >= H) continue;
        const j = rr * W + cc;
        if (near[j] < 0) { near[j] = near[i] + 1; q.push(j); }
      }
    }
    const before = comp.slice();
    for (let i = 0; i < W * H; i++) if (comp[i] && near[i] < 0) comp[i] = 0;
    // 接回被切斷的錨點：每一塊原本連通的區域，從第一個錨點沿原本的格子走最短路徑到其他錨點
    const nearestIn = (mask, p) => { const [c0, r0] = rawCellOf(p); for (let d = 0; d < 40; d++) for (let dr = -d; dr <= d; dr++) for (let dc = -d; dc <= d; dc++) { const c = c0 + dc, r = r0 + dr; if (c >= 0 && r >= 0 && c < W && r < H && mask[r * W + c]) return r * W + c; } return -1; };
    const groups = new Map();
    for (const p of anchorPts) { const i = nearestIn(before, p); if (i < 0) continue; const k = label[i]; if (!groups.has(k)) groups.set(k, []); groups.get(k).push(i); }
    for (const list of groups.values()) {
      const root = list[0];
      const prev = new Int32Array(W * H).fill(-1); prev[root] = root;
      const bq = [root];
      for (let h = 0; h < bq.length; h++) { const i = bq[h]; for (const j of [i + 1, i - 1, i + W, i - W]) if (j >= 0 && j < W * H && before[j] && prev[j] < 0) { prev[j] = i; bq.push(j); } }
      for (const target of list.slice(1)) {
        if (prev[target] < 0) continue;
        for (let i = target; i !== root; i = prev[i]) {
          const c = i % W, r = (i / W) | 0, k = 6; // 外擴 3 單位
          for (let dr = -k; dr <= k; dr++) for (let dc = -k; dc <= k; dc++) { const cc = c + dc, rr = r + dr; if (cc >= 0 && rr >= 0 && cc < W && rr < H && before[rr * W + cc] && dc * dc + dr * dr <= k * k) comp[rr * W + cc] = 1; }
        }
      }
    }
    // 切完後沒有錨點的碎塊再清一次
    const keepLab = new Set(anchorPts.map((p) => nearestIn(comp, p)).filter((i) => i >= 0));
    const lab2 = new Int32Array(W * H).fill(-1);
    for (const start of keepLab) {
      if (lab2[start] >= 0) continue;
      const st = [start]; lab2[start] = 1;
      while (st.length) { const i = st.pop(); for (const j of [i + 1, i - 1, i + W, i - W]) if (j >= 0 && j < W * H && comp[j] && lab2[j] < 0) { lab2[j] = 1; st.push(j); } }
    }
    for (let i = 0; i < W * H; i++) if (comp[i] && lab2[i] < 0) comp[i] = 0;
  }

  // 裁切（首領房以場地中心置中：很多首領 AI 用房間寬高的比例找位置）
  let cMin = W, cMax = 0, rMin = H, rMax = 0;
  for (let i = 0; i < W * H; i++) if (comp[i]) { const c = i % W, r = (i / W) | 0; cMin = Math.min(cMin, c); cMax = Math.max(cMax, c); rMin = Math.min(rMin, r); rMax = Math.max(rMax, r); }
  if (boss) {
    const [ac, ar] = rawCellOf(arena?.pos ?? bossSection.pivot);
    const hw = Math.max(ac - cMin, cMax - ac), hh = Math.max(ar - rMin, rMax - ar);
    cMin = ac - hw; cMax = ac + hw; rMin = ar - hh; rMax = ar + hh;
  }
  let cols = cMax - cMin + 1 + MARGIN * 2, rows = rMax - rMin + 1 + MARGIN * 2;
  let grid = new Uint8Array(cols * rows);
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    const sc = c + cMin - MARGIN, sr = r + rMin - MARGIN;
    if (sc >= 0 && sr >= 0 && sc < W && sr < H) grid[r * cols + c] = comp[sr * W + sc];
  }
  const ox = x0 + (cMin - MARGIN) * CELL, oz = z1 - (rMin - MARGIN) * CELL; // 遊戲 (0,0) 的世界 X、Z
  const toGame = ([x, z]) => [round(x - ox), round(oz - z)];
  // 終局區（room.0054）：門檻與光柱在場地上方約 100 單位、Z 遠約 550 的另一層。單獨光柵化後平移到場地右邊（中間隔虛空；假設）
  let ending = null;
  if (special.ending) ({ grid, cols, rows, ending } = addEndingIsland(grid, cols, rows));
  const clear = clearance(grid, cols, rows); // 每格離不可走格的距離（格）
  const cellIdx = ([gx, gy]) => { const c = Math.floor(gx / CELL), r = Math.floor(gy / CELL); return c >= 0 && r >= 0 && c < cols && r < rows ? r * cols + c : -1; };
  const walkableAt = (gp) => { const i = cellIdx(gp); return i >= 0 && grid[i] === 1; };
  /** 錨點貼到最近、而且四周至少 room 格空間的可走格中心（找不到就放寬）。 */
  const snap = (gp, room = 0) => {
    if (!gp) return null;
    for (const need of [room, 0]) {
      const i0 = cellIdx(gp);
      if (i0 >= 0 && grid[i0] && clear[i0] >= need) return gp;
      const c0 = Math.floor(gp[0] / CELL), r0 = Math.floor(gp[1] / CELL);
      for (let d = 1; d < cols + rows; d++) for (let dr = -d; dr <= d; dr++) for (let dc = -d; dc <= d; dc++) {
        if (Math.max(Math.abs(dr), Math.abs(dc)) !== d) continue;
        const c = c0 + dc, r = r0 + dr;
        if (c >= 0 && r >= 0 && c < cols && r < rows && grid[r * cols + c] && clear[r * cols + c] >= need) return [round((c + 0.5) * CELL), round((r + 0.5) * CELL)];
      }
    }
    return gp;
  };
  const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  const lerpTo = (a, b, d) => { const L = dist(a, b) || 1; return [a[0] + ((b[0] - a[0]) / L) * d, a[1] + ((b[1] - a[1]) / L) * d]; };

  const gHero = snap(toGame(heroAt), 2);
  const gExits = ante ? [{ kind: "bossEntry", at: snap(toGame(anteExit), 1), charge: 0, r: ANTE_TRIGGER }] : exits.map((e) => ({ kind: e.kind, at: snap(toGame(e.pos)), charge: round(e.charge), ...(e.next >= 0 ? { next: e.next } : {}), ...(e.forceNextZone ? { forceNextZone: true } : {}), ...(special.exitConfirm ? { confirm: true } : {}) }));
  const gSections = (ante ? [] : sections).map((s) => ({
    id: s.id, name: s.name, combat: s.combat, ...(s.clearOnEnter ? { clearOnEnter: true } : {}), ...(s.everyone ? { everyone: true } : {}),
    pivot: snap(toGame(s.pivot), 2), poly: s.poly.map(toGame),
    nodes: s.nodes.map(toGame).filter(walkableAt),
    doors: doors.filter((d) => s.barrierIds.includes(d.id)).map((d) => ({ id: d.id, corners: d.corners.map(toGame), ...(d.oneWay ? { oneWay: true } : {}) })),
  }));
  const gMerchant = merchant ? snap(toGame(merchant), 2) : null;
  const gArena = boss ? { at: snap(toGame(arena?.pos ?? bossSection.pivot), 3), r: arena?.r ?? null } : null;
  // 開口環片塊（規格 Primus_Pizza0／1 共 8 塊，同一個中心、各自的朝向）：中心＋第一塊的角度（遊戲座標，mod 45°）
  const pizzas = scene.nodes.filter((n) => /^Primus_Pizza/.test(n.gameObject.name));
  if (gArena && pizzas.length) {
    const m = pizzas[0].matrixRowMajor; // 片塊的本地 +Z（扇形中線）→ 世界 (m[2], m[10]) → 遊戲 (x, −z)
    const deg = (Math.atan2(-m[10], m[2]) * 180) / Math.PI;
    gArena.slices = { at: toGame(posOf(m)), count: pizzas.length, offsetDeg: round((((deg % 45) + 45) % 45)) };
  }
  const gEnding = ending ? { threshold: snap(ending.threshold, 2), dir: ending.dir, pillar: snap(ending.pillar, 2), shift: ending.shift } : null;

  // ---- 由規格錨點推導的擺設位置（純資料，run 層不用建 world 就能讀；全部是假設，見 docs/ROOM_LAYOUTS.md）----
  const exit0 = gExits.find((e) => e.kind === "roomExit")?.at ?? gExits[0]?.at ?? gHero;
  const finalSection = gSections.slice().sort((a, b) => dist(a.pivot, exit0) - dist(b.pivot, exit0))[0]; // 規格 GetFinalSection：離出口最近的區段
  let altar, campfire = null, shopStands = null;
  if (ante) {
    altar = gExits[0].at; // 前廳沒有祭壇：放在出口（房間定義需要這一欄）
  } else if (enc.role === "merchant") {
    altar = gMerchant ?? snap(finalSection.pivot, 3); // 商人站的位置（賣出手上物品）
    // 攤位：商人面向英雄出生點的方向，前方 3.2 格排成弧形 4 個
    const toHero = Math.atan2(gHero[1] - altar[1], gHero[0] - altar[0]);
    shopStands = [-0.75, -0.25, 0.25, 0.75].map((k) => { const a = toHero + k; return snap([round(altar[0] + Math.cos(a) * 3.2), round(altar[1] + Math.sin(a) * 3.2)], 2); });
  } else if (enc.role === "start") {
    campfire = snap(lerpTo(gHero, finalSection.pivot, 4), 3); // 營火：英雄出生點往房間中心 4 格
    altar = campfire;
  } else if (boss) {
    altar = gArena.at;
  } else {
    // 戰鬥房祭壇：末區段的祭壇候選點（規格 _nodes）裡，離區段中心最近、離出口 ≥ 4 格、周圍 ≥ 3 格空間的點
    const good = finalSection.nodes.filter((n) => dist(n, exit0) >= 4 && clear[cellIdx(n)] >= 3).sort((a, b) => dist(a, finalSection.pivot) - dist(b, finalSection.pivot));
    altar = good[0] ?? snap(finalSection.pivot, 3);
  }
  // 起點房的設施與裝飾柱（SPECIAL.props／pillars）。無人商店：攤位照商人房的排法（面向英雄出生點、3.2 格外弧形 4 個）
  let gProps = null, gPillars = null;
  if (special.props) {
    gProps = [];
    for (const { node: re, ...rest } of special.props) {
      const n = scene.nodes.find((x) => re.test(x.gameObject.name));
      if (n) gProps.push({ ...rest, at: snap(toGame(posOf(n.matrixRowMajor)), 2) });
    }
    const um = gProps.find((x) => x.kind === "unmannedMerchant");
    if (um) {
      const toHero = Math.atan2(gHero[1] - um.at[1], gHero[0] - um.at[0]);
      shopStands = [-0.75, -0.25, 0.25, 0.75].map((k) => { const a = toHero + k; return snap([round(um.at[0] + Math.cos(a) * 3.2), round(um.at[1] + Math.sin(a) * 3.2)], 2); });
    }
  }
  if (special.pillars) gPillars = scene.nodes.filter((x) => special.pillars.test(x.gameObject.name)).map((x) => toGame(posOf(x.matrixRowMajor)));

  /**
   * 終局區島（規格 OATH_ENDING_FLOW、oath_flow_parameters.json sceneSingleton）：門檻＝thresholdTeleportPos、光柱＝場景 Shrine_PrimusEndingLightPillar。
   * 從兩點所在的導航多邊形洪水填色，只留兩點連線 ISLAND_R 內的格與兩點相連的那一塊，貼到場地右邊 ISLAND_GAP 外、上下對齊場地中心。
   */
  function addEndingIsland(grid, cols, rows) {
    const loc = readJson(path.join(P, "oath_flow_parameters.json")).sceneSingleton.location["instance.0001"];
    if (loc.roomID !== roomId) throw new Error(`終局門檻不在 ${roomId}`);
    const tt = loc.thresholdTeleportPos.transformChainRootToSelf.at(-1);
    const th3 = [tt.localPosition.x, tt.localPosition.y, tt.localPosition.z];
    const pn = scene.nodes.find((n) => /^Shrine_PrimusEndingLightPillar/.test(n.gameObject.name));
    const pl3 = pos3(pn.matrixRowMajor);
    const seen = new Uint8Array(polys.length), q = [];
    for (const p3 of [th3, pl3]) { const k = polyAt(p3); if (k >= 0 && !seen[k]) { seen[k] = 1; q.push(k); } }
    while (q.length) { const k = q.pop(); for (const n of adj[k]) if (!seen[n]) { seen[n] = 1; q.push(n); } }
    const [ax, , az] = th3, [bx, , bz] = pl3;
    const segDist = (x, z) => {
      const dx = bx - ax, dz = bz - az, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
      return Math.hypot(x - ax - dx * t, z - az - dz * t);
    };
    const ix0 = Math.min(ax, bx) - ISLAND_R - 1, iz1 = Math.max(az, bz) + ISLAND_R + 1;
    const IW = Math.ceil((Math.max(ax, bx) + ISLAND_R + 1 - ix0) / CELL), IH = Math.ceil((iz1 - (Math.min(az, bz) - ISLAND_R - 1)) / CELL);
    const m = new Uint8Array(IW * IH);
    for (const [k, poly] of polys.entries()) {
      if (!seen[k]) continue;
      const xs = poly.pts.map((v) => v[0]), zs = poly.pts.map((v) => v[1]);
      const c0 = Math.max(0, Math.floor((Math.min(...xs) - ix0) / CELL)), c1 = Math.min(IW - 1, Math.ceil((Math.max(...xs) - ix0) / CELL));
      const r0 = Math.max(0, Math.floor((iz1 - Math.max(...zs)) / CELL)), r1 = Math.min(IH - 1, Math.ceil((iz1 - Math.min(...zs)) / CELL));
      for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) {
        const x = ix0 + (c + 0.5) * CELL, z = iz1 - (r + 0.5) * CELL;
        if (segDist(x, z) <= ISLAND_R && inPoly(x, z, poly.pts)) m[r * IW + c] = 1;
      }
    }
    // 只留門檻所在的那一塊（4 方向連通）
    const at = ([x, z]) => { const c0 = Math.floor((x - ix0) / CELL), r0 = Math.floor((iz1 - z) / CELL); for (let d = 0; d < 12; d++) for (let dr = -d; dr <= d; dr++) for (let dc = -d; dc <= d; dc++) { const c = c0 + dc, r = r0 + dr; if (c >= 0 && r >= 0 && c < IW && r < IH && m[r * IW + c]) return r * IW + c; } return -1; };
    const keepI = new Uint8Array(IW * IH), st = [at([ax, az])];
    if (st[0] < 0) throw new Error("終局門檻附近沒有可走格");
    keepI[st[0]] = 1;
    while (st.length) { const i = st.pop(); for (const j of [i % IW ? i - 1 : -1, (i + 1) % IW ? i + 1 : -1, i - IW, i + IW]) if (j >= 0 && j < IW * IH && m[j] && !keepI[j]) { keepI[j] = 1; st.push(j); } }
    if (!keepI[at([bx, bz])]) throw new Error("終局門檻與光柱不相連");
    let icMin = IW, icMax = 0, irMin = IH, irMax = 0;
    for (let i = 0; i < IW * IH; i++) if (keepI[i]) { const c = i % IW, r = (i / IW) | 0; icMin = Math.min(icMin, c); icMax = Math.max(icMax, c); irMin = Math.min(irMin, r); irMax = Math.max(irMax, r); }
    let aMax = 0;
    for (let i = 0; i < grid.length; i++) if (grid[i]) aMax = Math.max(aMax, i % cols);
    const colOff = aMax + 1 + Math.round(ISLAND_GAP / CELL) - icMin;
    let rowOff = Math.floor(rows / 2) - Math.round((irMin + irMax) / 2); // 首領房以場地中心置中：rows/2＝場地中心那一列
    if (irMin + rowOff < MARGIN) rowOff = MARGIN - irMin;
    const nCols = Math.max(cols, icMax + colOff + 1 + MARGIN), nRows = Math.max(rows, irMax + rowOff + 1 + MARGIN);
    const out = new Uint8Array(nCols * nRows);
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) out[r * nCols + c] = grid[r * cols + c];
    for (let i = 0; i < IW * IH; i++) if (keepI[i]) out[(((i / IW) | 0) + rowOff) * nCols + (i % IW) + colOff] = 1;
    const sx = colOff * CELL - ix0, sz = iz1 + rowOff * CELL; // 終局區：遊戲 x＝X＋sx、y＝sz−Z
    const r = tt.localRotation, fx = 2 * (r.x * r.z + r.w * r.y), fz = 1 - 2 * (r.x * r.x + r.y * r.y); // 門檻 forward（世界 X/Z）
    return {
      grid: out, cols: nCols, rows: nRows,
      ending: { threshold: [round(ax + sx), round(sz - az)], pillar: [round(bx + sx), round(sz - bz)], dir: round(Math.atan2(-fz, fx)), shift: [round(sx), round(sz)] },
    };
  }

  /**
   * 教學房（規格 PlayTutorial_Tutorial_Intro）：雕像、兩段蜘蛛的出生點（Transform）、兩道房門（Room_Barrier，原本不屬於任何區段）、
   * 三個區段的索引（first／second／rift）。腳本在 src/sim/tutorial.js。
   */
  function tutorialAnchors() {
    const intro = readJson(path.join(BY_TYPE, "PlayTutorial_Tutorial_Intro.json")).find((x) => x.source === level).data;
    const tpos = (id) => { const m = worldMatrixT(level, id.pathID); return m ? snap(toGame([m[3], m[11]]), 1) : null; };
    const statue = scene.nodes.find((n) => /^Model - Statue/.test(n.gameObject.name));
    const door = (id) => { const d = doors.find((x) => x.id === String(id.pathID)); return d ? d.corners.map(toGame) : null; };
    const secIdx = (id) => sections.findIndex((x) => x.id === String(id.pathID));
    return {
      statue: statue ? snap(toGame(posOf(statue.matrixRowMajor)), 1) : gHero,
      firstSpiders: intro.firstSpiderPositions.map(tpos).filter(Boolean),
      secondSpiders: intro.secondSpiderPositions.map(tpos).filter(Boolean),
      firstDoor: door(intro.firstBarrier), secondDoor: door(intro.secondBarrier),
      sections: { first: secIdx(intro.firstSpiderSection), second: secIdx(intro.secondSpiderSection), rift: secIdx(intro.riftSection) },
    };
  }

  return {
    zone: enc.zone, role: ante ? "antechamber" : enc.role, scene: level, cell: CELL, cols, rows, origin: [round(ox), round(oz)],
    w: round(cols * CELL), h: round(rows * CELL),
    mask: encodeMask(grid),
    hero: gHero,
    exits: gExits,
    sections: gSections,
    altar, ...(campfire ? { campfire } : {}), ...(shopStands ? { shopStands } : {}),
    merchant: ante ? null : gMerchant,
    arena: gArena,
    ...(gEnding ? { ending: gEnding } : {}),
    ...(gProps ? { props: gProps } : {}), ...(gPillars ? { pillars: gPillars } : {}),
    ...(enc.disableRewards ? { disableRewards: true } : {}), // 規格 disableRewards（只有樞光庭門廊 room.0055）
    ...(roomId === TUTORIAL_ROOM ? { tutorial: tutorialAnchors() } : {}),
    links: boss || ante ? [] : links.map((l) => ({ kind: l.kind, from: snap(toGame(xz(l.from))), to: snap(toGame(xz(l.to)), 1) })),
  };
}

/** 每格到最近不可走格的距離（8 方向 BFS，單位：格）。 */
function clearance(grid, cols, rows) {
  const d = new Int32Array(cols * rows).fill(-1);
  const q = [];
  for (let i = 0; i < grid.length; i++) if (!grid[i]) { d[i] = 0; q.push(i); }
  for (let h = 0; h < q.length; h++) {
    const i = q[h], c = i % cols, r = (i / cols) | 0;
    for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) {
      const cc = c + dc, rr = r + dr;
      if (cc < 0 || rr < 0 || cc >= cols || rr >= rows) continue;
      const j = rr * cols + cc;
      if (d[j] < 0) { d[j] = d[i] + 1; q.push(j); }
    }
  }
  return d;
}

const round = (v) => Math.round(v * 100) / 100;

/** 可走格編碼：整張格子攤平，從「不可走」開始的交替連續長度，以 36 進位、逗號分隔（例 "1a,3,f"）。解碼見 src/sim/room_grid.js。 */
function encodeMask(grid) {
  const runs = [];
  let cur = 0, n = 0;
  for (const v of grid) { if (v === cur) n++; else { runs.push(n); cur = v; n = 1; } }
  runs.push(n);
  return runs.map((r) => r.toString(36)).join(",");
}

// ---------- 主流程 ----------
if (EXTRA_ONLY) { writeExtra(); process.exit(0); }
/** --extra：首領前廳（id＝"room.<首領房號>a"）＋教學房，寫進 extra.js（各區域檔不動）。 */
function writeExtra() {
  const rooms = {};
  for (const id of ANTE_ROOMS) { try { rooms[`${id}a`] = convertRoom(id, { ante: true }); } catch (err) { console.error(id, "前廳轉換失敗：", err.message); } }
  try { rooms[TUTORIAL_ROOM] = convertRoom(TUTORIAL_ROOM); } catch (err) { console.error(TUTORIAL_ROOM, "教學房轉換失敗：", err.message); }
  const body = Object.entries(rooms).map(([id, l]) => `  ${JSON.stringify(id)}: ${JSON.stringify(l)},`).join("\n");
  const text = `// 自動產生（tools/import_spec_rooms.mjs --extra），不要手改。首領前廳（"room.<首領房號>a"，role antechamber）與教學房（room.0147，role tutorial）。格式見 docs/ROOM_LAYOUTS.md。\nexport default {\n${body}\n};\n`;
  fs.writeFileSync(path.join(OUT, "extra.js"), text);
  console.error("extra", Object.keys(rooms).join(" "), Math.round(text.length / 1024) + "KB");
}
const byZone = {};
for (const [roomId, enc] of Object.entries(encounters)) {
  if (!ZONES[enc.zone] || !ROLES.has(enc.role)) continue;
  let layout;
  try { layout = convertRoom(roomId); } catch (err) { console.error(roomId, "轉換失敗：", err.message); continue; }
  (byZone[ZONES[enc.zone]] ??= {})[roomId] = layout;
}
fs.mkdirSync(OUT, { recursive: true });
let total = 0;
for (const [zone, rooms] of Object.entries(byZone)) {
  const body = Object.entries(rooms).map(([id, l]) => `  ${JSON.stringify(id)}: ${JSON.stringify(l)},`).join("\n");
  const text = `// 自動產生（tools/import_spec_rooms.mjs），不要手改。規格區域 ${Object.values(rooms)[0].zone} 的原版房間佈局（格式見 docs/ROOM_LAYOUTS.md）。\nexport default {\n${body}\n};\n`;
  fs.writeFileSync(path.join(OUT, `${zone}.js`), text);
  total += text.length;
  const counts = {};
  for (const l of Object.values(rooms)) counts[l.role] = (counts[l.role] ?? 0) + 1;
  console.error(zone, JSON.stringify(counts), Math.round(text.length / 1024) + "KB");
}
console.error("合計", Math.round(total / 1024) + "KB");
