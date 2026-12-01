// 由房間資料＋房間種子建出碰撞佈局：外牆（含出入口缺口）、門、地標、撒點障礙、出生點、祭壇位置。
// 同一個房間 ID＋同一個種子 → 完全相同的佈局（障礙有碰撞，所以必須在模擬裡、用房間 RNG 產生）。

// 多人（docs/PLAN.md M4）：這個檔案目前只照顧第一位英雄（primaryHero）；要改成「每位英雄」。
import { range, int } from "./rng.js";
import { primaryHero } from "./heroes.js";
import { dist2 } from "./geometry.js";
import { layoutOf } from "../content/room_layouts/index.js";
import { makeGrid, cellsInPoly, doorCells, cellCenter, openCell } from "./room_grid.js";

const WALL = 3; // 外牆厚度（畫面上會畫成樹籬／岩壁）
const GAP = 4; // 出入口寬度

const CIRCLE_TYPES = new Set(["bigTree", "tree", "rock", "campfire", "shrine", "brazier", "brokenBough", "stump"]);

function insideRect(x, y, r, rect, pad = 0) {
  return x + r > rect.x - pad && x - r < rect.x + rect.w + pad && y + r > rect.y - pad && y - r < rect.y + rect.h + pad;
}

export function buildRoomLayout(world, roomDef) {
  const p = roomDef.params;
  if (p.layout) return buildSpecLayout(roomDef, layoutOf(p.layout)); // 原版房間：可走格（docs/ROOM_LAYOUTS.md）
  const { w, h } = p;
  const cx = w / 2;

  // 外牆：上下各被出入口切成兩段
  const walls = [
    { x: -WALL, y: -WALL, w: cx - GAP / 2 + WALL, h: WALL, kind: "wall" },
    { x: cx + GAP / 2, y: -WALL, w: w - cx - GAP / 2 + WALL, h: WALL, kind: "wall" },
    { x: -WALL, y: h, w: cx - GAP / 2 + WALL, h: WALL, kind: "wall" },
    { x: cx + GAP / 2, y: h, w: w - cx - GAP / 2 + WALL, h: WALL, kind: "wall" },
    { x: -WALL, y: 0, w: WALL, h, kind: "wall" },
    { x: w, y: 0, w: WALL, h, kind: "wall" },
    // 出入口外側的通道盡頭（避免走出地圖）
    { x: cx - GAP / 2, y: h + WALL - 0.5, w: GAP, h: 1, kind: "wall" },
    { x: cx - GAP / 2, y: -WALL - 0.5, w: GAP, h: 1, kind: "wall" },
  ];
  const doorBlocks = [{ x: cx - GAP / 2, y: h - 0.2, w: GAP, h: 0.6, kind: "door" }];
  const exitBlock = { x: cx - GAP / 2, y: -0.4, w: GAP, h: 0.6, kind: "exitDoor" };
  const exitTrigger = { x: cx - GAP / 2, y: -WALL, w: GAP, h: WALL - 0.6 };

  const circleObstacles = [];
  const rectObstacles = [];
  for (const lm of p.landmarks ?? []) {
    if (CIRCLE_TYPES.has(lm.type)) circleObstacles.push({ type: lm.type, x: lm.x, y: lm.y, r: lm.r, landmark: true });
    else rectObstacles.push({ type: lm.type, x: lm.x, y: lm.y, w: lm.w, h: lm.h, kind: "obstacle", landmark: true });
  }

  // 撒點：避開保留區、出入口通道、牆邊、其他障礙
  const keepClear = [
    ...(p.clearZones ?? []),
    { x: cx - 3, y: h - 6, w: 6, h: 6 },
    { x: cx - 3, y: 0, w: 6, h: 6 },
  ];
  const rng = world.rng;
  const tooClose = (x, y, r) =>
    circleObstacles.some((c) => dist2(x, y, c.x, c.y) < (r + c.r + 2.2) ** 2) ||
    rectObstacles.some((rect) => insideRect(x, y, r, rect, 1.8));
  const scatter = (count, type, rMin, rMax) => {
    let placed = 0;
    for (let attempt = 0; attempt < count * 30 && placed < count; attempt++) {
      const r = range(rng, rMin, rMax);
      const x = range(rng, 1.5 + r, w - 1.5 - r);
      const y = range(rng, 1.5 + r, h - 1.5 - r);
      if (keepClear.some((z) => insideRect(x, y, r, z))) continue;
      if (tooClose(x, y, r)) continue;
      circleObstacles.push({ type, x, y, r, variant: int(rng, 4) });
      placed++;
    }
  };
  scatter(p.scatter?.trees ?? 0, "tree", 0.7, 1.0);
  scatter(p.scatter?.rocks ?? 0, "rock", 0.45, 0.75);

  return {
    w, h, type: p.type, theme: p.theme ?? "forest", // theme：區域外觀（render/ground.js）
    walls, doorBlocks, exitBlock, exitTrigger,
    circleObstacles, rectObstacles,
    spawnZones: p.spawnZones ?? [],
    altar: p.altar ?? { x: cx, y: h / 2 },
    heroSpawn: { x: cx, y: h - 1.4 },
    sealLine: h - 4, // 英雄走過這條線 → 封門開戰
  };
}

/**
 * 原版房間（規格佈局）：碰撞用可走格 room.grid（不再有外牆矩形與撒點障礙），
 * 區段 room.sections（多邊形、房門格、狀態），出口 room.exitAt（按 F 離開，見 room_sections.js），傳送 room.links。
 * 其他欄位（w、h、altar、heroSpawn、spawnZones…）照舊填好，讓只認得矩形房的程式也能跑。
 */
function buildSpecLayout(roomDef, layout) {
  const p = roomDef.params;
  const grid = makeGrid(layout);
  const pt = (a) => ({ x: a[0], y: a[1] });
  const sections = layout.sections.map((s, index) => {
    const cells = cellsInPoly(grid, s.poly).filter((i) => openCell(grid, i));
    // goal：區段裡（離多邊形邊至少 2 格）最靠近多邊形中心的可走格。規格的區段中心有時落在多邊形外；機器人與測試用它當「走進這區」的目標
    const inSet = new Set(cells), cols = grid.cols;
    const deep = cells.filter((i) => [-2, 2, -2 * cols, 2 * cols, -2 - 2 * cols, 2 + 2 * cols].every((d) => inSet.has(i + d)));
    const cx = s.poly.reduce((a, q) => a + q[0], 0) / (s.poly.length || 1), cy = s.poly.reduce((a, q) => a + q[1], 0) / (s.poly.length || 1);
    const pool = (deep.length ? deep : cells).map((i) => cellCenter(grid, i));
    const goal = pool.length ? pool.reduce((a, b) => (Math.hypot(b.x - cx, b.y - cy) < Math.hypot(a.x - cx, a.y - cy) ? b : a)) : pt(s.pivot);
    return {
      index, id: s.id, name: s.name, poly: s.poly, pivot: pt(s.pivot), goal,
      combat: s.combat && cells.length > 0, // 沒有可走格的區段（資料問題）不當戰鬥區，避免永遠清不了房
      everyone: !!s.everyone, // 規格 OnEveryonePresent：多人要全員到齊才開戰（首領房；room_sections.js）
      cells, doors: s.doors, doorCells: s.doors.flatMap((d) => doorCells(grid, d.corners)),
      state: s.combat && cells.length > 0 ? "idle" : "none", // idle → active → cleared
    };
  });
  const exit = layout.exits.find((e) => e.kind === "roomExit") ?? layout.exits[0];
  const exitAt = exit ? pt(exit.at) : pt(layout.hero);
  const circleObstacles = (p.landmarks ?? []).filter((lm) => CIRCLE_TYPES.has(lm.type)).map((lm) => ({ type: lm.type, x: lm.x, y: lm.y, r: lm.r, landmark: true }));
  // 導航網格上的小洞＝原版的樹幹、石頭：變成圓形障礙（畫出樹或石頭；投射物也會撞到）。暮穗林畫成樹，其他區域畫成石頭（假設）
  for (const h of smallHoles(layout, grid)) circleObstacles.push({ type: p.theme === "forest" || !p.theme ? "tree" : "rock", x: h.x, y: h.y, r: h.r, variant: h.variant, hole: true });
  const rectObstacles = (p.landmarks ?? []).filter((lm) => !CIRCLE_TYPES.has(lm.type)).map((lm) => ({ type: lm.type, x: lm.x, y: lm.y, w: lm.w, h: lm.h, kind: "obstacle", landmark: true }));
  return {
    w: layout.w, h: layout.h, type: p.type, theme: p.theme ?? "forest",
    grid, layout, sections, specRoom: roomDef.sourceRef,
    walls: [], doorBlocks: [], exitBlock: null,
    exitTrigger: { x: -1e6, y: -1e6, w: 0, h: 0 }, // 原版房間不是走進出口就離開（改按 F，room_sections.js）
    exitAt, exitInteract: true, entryAt: pt(layout.hero),
    exitKind: exit?.kind ?? null, exitConfirm: !!exit?.confirm, // exitConfirm：離開前要確認（樞光庭起點房，規格「是／取消」）； // "roomExit"；樞光庭門廊是 "primusDoor"（按 F＝敲門演出，src/sim/batches/zone_special_primus_door.js）
    links: (layout.links ?? []).map((l) => ({ from: pt(l.from), to: pt(l.to), kind: l.kind })),
    edgeTrees: edgeTrees(layout, grid), // 邊界上靠地板的樹位置（林火修飾器點燃用；畫面上是邊界樹冠）
    circleObstacles, rectObstacles,
    spawnZones: [],
    altar: p.altar ?? pt(layout.altar),
    heroSpawn: pt(layout.hero),
    sealLine: -Infinity, // 原版房間：進入區段才開戰（room_sections.js）
  };
}

const edgeCache = new WeakMap();
/** 邊界裡離可走區 1.5 單位左右的點，每 3.5 單位一個（同一佈局永遠相同）：原版房間的樹多半在邊界上，房間修飾器「林火」從這裡挑樹點燃（假設）。 */
function edgeTrees(layout, grid) {
  if (edgeCache.has(layout)) return edgeCache.get(layout);
  const { cols, rows, walk, cell } = grid;
  const d = new Int16Array(cols * rows).fill(-1), q = new Int32Array(cols * rows);
  let tail = 0;
  for (let i = 0; i < walk.length; i++) if (walk[i]) { d[i] = 0; q[tail++] = i; }
  for (let h = 0; h < tail; h++) {
    const i = q[h], c = i % cols, r = (i / cols) | 0;
    if (d[i] >= 3) continue;
    for (const j of [c + 1 < cols ? i + 1 : -1, c > 0 ? i - 1 : -1, r + 1 < rows ? i + cols : -1, r > 0 ? i - cols : -1]) if (j >= 0 && d[j] < 0) { d[j] = d[i] + 1; q[tail++] = j; }
  }
  const out = [];
  for (let i = 0; i < walk.length; i++) {
    if (d[i] !== 3) continue;
    const x = ((i % cols) + 0.5) * cell, y = (((i / cols) | 0) + 0.5) * cell;
    if (out.some((t) => (t.x - x) ** 2 + (t.y - y) ** 2 < 3.5 * 3.5)) continue;
    out.push({ type: "tree", x, y, r: 0.9, edge: true });
  }
  edgeCache.set(layout, out);
  return out;
}

const holeCache = new WeakMap();
/** 被可走區包圍的小塊不可走區（≤ 10 平方單位、不碰到格子邊）：中心與等效半徑（扣掉導航網格的角色半徑 0.4，假設）。 */
function smallHoles(layout, grid) {
  if (holeCache.has(layout)) return holeCache.get(layout);
  const { cols, rows, walk } = grid, seen = new Uint8Array(walk.length), out = [];
  for (let i = 0; i < walk.length; i++) {
    if (walk[i] || seen[i]) continue;
    const st = [i], cells = [];
    seen[i] = 1;
    let border = false;
    while (st.length && cells.length <= 40) {
      const j = st.pop(), c = j % cols, r = (j / cols) | 0;
      cells.push(j);
      if (c === 0 || r === 0 || c === cols - 1 || r === rows - 1) border = true;
      for (const k of [j - 1, j + 1, j - cols, j + cols]) if (k >= 0 && k < walk.length && !walk[k] && !seen[k]) { seen[k] = 1; st.push(k); }
    }
    if (st.length) { while (st.length) { const j = st.pop(); for (const k of [j - 1, j + 1, j - cols, j + cols]) if (k >= 0 && k < walk.length && !walk[k] && !seen[k]) { seen[k] = 1; st.push(k); } } continue; } // 大塊：邊界地形
    if (border || cells.length > 40) continue;
    const cx = cells.reduce((a, j) => a + (j % cols) + 0.5, 0) / cells.length * grid.cell, cy = cells.reduce((a, j) => a + ((j / cols) | 0) + 0.5, 0) / cells.length * grid.cell;
    const r = Math.max(0.25, Math.min(1.4, Math.sqrt((cells.length * grid.cell * grid.cell) / Math.PI) - 0.1));
    out.push({ x: cx, y: cy, r, variant: (cells[0] * 7) % 4 });
  }
  holeCache.set(layout, out);
  return out;
}

/** 在出生區裡找一個不撞障礙、離英雄 minHeroDistance–maxHeroDistance 的點（找不到就放寬）。 */
export function pickSpawnPoint(world, radius, minHeroDistance = 5, maxHeroDistance = Infinity) {
  const room = world.room;
  if (room.grid) return pickGridSpawnPoint(world, radius, minHeroDistance, maxHeroDistance);
  const zones = room.spawnZones.length ? room.spawnZones : [{ x: 2, y: 2, w: room.w - 4, h: room.h / 2 }];
  const hero = primaryHero(world);
  for (let attempt = 0; attempt < 40; attempt++) {
    const z = zones[int(world.rng, zones.length)];
    const x = range(world.rng, z.x + radius, z.x + z.w - radius);
    const y = range(world.rng, z.y + radius, z.y + z.h - radius);
    if (room.circleObstacles.some((c) => dist2(x, y, c.x, c.y) < (radius + c.r + 0.3) ** 2)) continue;
    if (room.rectObstacles.some((r) => insideRect(x, y, radius, r, 0.3))) continue;
    if (hero && attempt < 30) {
      const d2 = dist2(x, y, hero.x, hero.y);
      if (d2 < minHeroDistance ** 2 || d2 > maxHeroDistance ** 2) continue;
    }
    return { x, y };
  }
  return { x: room.w / 2, y: room.h / 3 };
}

/**
 * 原版房間的出生點（規格 COMBAT_SECTIONS「區段內隨機座標」的簡化）：從進行中區段的可走格抽，最多 30 次；
 * 前 10 次要求離英雄 ≥ minHeroDistance 且 < maxHeroDistance，之後只要求空間夠（假設：用格子代替導航投影）。
 */
function pickGridSpawnPoint(world, radius, minHeroDistance, maxHeroDistance) {
  const room = world.room, grid = room.grid, hero = primaryHero(world);
  const section = room.activeSection ?? null;
  let cells = section?.cells?.length ? section.cells : null;
  if (!cells) { // 沒有區段（測試、修飾器刷怪）：英雄附近的可走格
    cells = [];
    const reach = Math.min(maxHeroDistance, 14);
    for (let i = 0; i < grid.walk.length; i++) {
      if (!openCell(grid, i)) continue;
      const c = cellCenter(grid, i);
      if (!hero || dist2(c.x, c.y, hero.x, hero.y) <= reach * reach) cells.push(i);
    }
    if (!cells.length) return room.heroSpawn;
  }
  const needClear = Math.ceil(radius / grid.cell);
  let last = null;
  for (let attempt = 0; attempt < 30; attempt++) {
    const i = cells[int(world.rng, cells.length)];
    const c = cellCenter(grid, i);
    last = c;
    if (grid.clear[i] < needClear && attempt < 29) continue;
    if (hero && attempt < 10) {
      const d2 = dist2(c.x, c.y, hero.x, hero.y);
      if (d2 < minHeroDistance ** 2 || d2 >= maxHeroDistance ** 2) continue;
    }
    return { x: c.x, y: c.y };
  }
  return last;
}
