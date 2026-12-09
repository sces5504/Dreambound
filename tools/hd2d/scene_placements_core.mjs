// 擺放資料工具的純函式（不讀檔、不碰規格包）：碰撞器 → 世界座標的點、點 → 遊戲座標的佔地（中心、長寬、朝向）與高度、名稱 → 種類、去掉重複。
// 呼叫者：tools/hd2d/scene_placements.mjs（讀規格包、寫資料）；tests/hd2d_placements.test.mjs（用手做的碰撞器驗算，不需要規格包）。
// 座標換算同 tools/import_spec_rooms.mjs：遊戲 x＝世界 X − ox、遊戲 y＝oz − 世界 Z（樞光庭首領房的終局區另外平移：x＝X＋sx、y＝sz − Z）。
// 決定 15（docs/HD2D.md）：網格的多邊形不進遊戲，只留「哪裡有什麼、多大、多高、朝哪邊」。

/** 4×4 列優先矩陣乘一個點（x, y, z）。 */
export function transformPoint(m, x, y, z) {
  return [m[0] * x + m[1] * y + m[2] * z + m[3], m[4] * x + m[5] * y + m[6] * z + m[7], m[8] * x + m[9] * y + m[10] * z + m[11]];
}

/**
 * 碰撞器在自己座標裡的取樣點（世界座標要再乘矩陣）。collider＝規格包場景的 { type, serialized }；meshPositions＝網格碰撞器的頂點（Float32Array，x y z 連續）。
 * 方盒＝8 個角；膠囊＝兩端各一圈 8 點＋兩極；球＝6 個極點＋8 個斜角；網格＝全部頂點（太多時隔幾個取一個）。
 */
export function localPoints(collider, meshPositions = null) {
  const s = collider.serialized ?? {}, c = s.m_Center ?? { x: 0, y: 0, z: 0 };
  const out = [];
  if (collider.type === "BoxCollider") {
    const e = s.m_Size ?? { x: 1, y: 1, z: 1 };
    for (const sx of [-0.5, 0.5]) for (const sy of [-0.5, 0.5]) for (const sz of [-0.5, 0.5]) out.push([c.x + e.x * sx, c.y + e.y * sy, c.z + e.z * sz]);
  } else if (collider.type === "SphereCollider") {
    const r = s.m_Radius ?? 0.5, k = r / Math.SQRT2;
    for (const [x, y, z] of [[r, 0, 0], [-r, 0, 0], [0, r, 0], [0, -r, 0], [0, 0, r], [0, 0, -r], [k, 0, k], [k, 0, -k], [-k, 0, k], [-k, 0, -k]]) out.push([c.x + x, c.y + y, c.z + z]);
  } else if (collider.type === "CapsuleCollider") {
    const r = s.m_Radius ?? 0.5, half = Math.max(r, (s.m_Height ?? 2) / 2), dir = s.m_Direction ?? 1;
    const axis = (a, u, v) => { const p = [0, 0, 0]; p[dir] = a; p[(dir + 1) % 3] = u; p[(dir + 2) % 3] = v; return p; };
    for (const end of [-(half - r), half - r]) for (let i = 0; i < 8; i++) { const t = (i / 8) * Math.PI * 2; out.push(axis(end, Math.cos(t) * r, Math.sin(t) * r)); }
    out.push(axis(-half, 0, 0), axis(half, 0, 0));
    for (const p of out) { p[0] += c.x; p[1] += c.y; p[2] += c.z; }
  } else if (meshPositions) {
    const n = meshPositions.length / 3, step = Math.max(1, Math.floor(n / 4000));
    for (let i = 0; i < n; i += step) out.push([meshPositions[i * 3], meshPositions[i * 3 + 1], meshPositions[i * 3 + 2]]);
  }
  return out;
}

/** 遊戲座標的換算：origin＝佈局的 [ox, oz]；shift＝樞光庭終局區的 [sx, sz]（給了就用平移的那一套）。回傳 (世界 X, Z) → [遊戲 x, y]。 */
export function toGameFn(origin, shift = null) {
  if (shift) return (X, Z) => [X + shift[0], shift[1] - Z];
  return (X, Z) => [X - origin[0], origin[1] - Z];
}

const r1 = (v) => Math.round(v * 10) / 10;
const r2 = (v) => Math.round(v * 100) / 100;

/**
 * 一個物件的佔地與高度。worldPts＝世界座標的點 [[X, Y, Z]…]；m＝物件的矩陣（拿朝向：本地 X 軸投到地面；本地 X 幾乎直立時改用本地 Z 軸）；
 * toGame＝(X, Z) → [x, y]；floorY＝這附近地板的世界高度（佔地的高度都相對它）。
 * 回傳 { x, y（佔地中心）, w, d（沿朝向 a 與它的垂直方向的全長）, a（朝向，弧度，遊戲座標，落在 [−π/2, π/2)）, h（頂端離地板多高）, b（底部離地板多高） }，數字取到 0.1（a 取到 0.01）。
 */
export function footprint(worldPts, m, toGame, floorY) {
  let ax = m[0], az = m[8];
  if (Math.hypot(ax, az) < 0.3 * Math.hypot(m[0], m[4], m[8])) { ax = m[2]; az = m[10]; }
  // 世界 (dx, dz) → 遊戲 (dx, −dz)
  let a = Math.atan2(-az, ax);
  if (!Number.isFinite(a)) a = 0;
  while (a >= Math.PI / 2) a -= Math.PI;
  while (a < -Math.PI / 2) a += Math.PI;
  const ux = Math.cos(a), uy = Math.sin(a);
  let u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (const [X, Y, Z] of worldPts) {
    const [gx, gy] = toGame(X, Z);
    const u = gx * ux + gy * uy, v = -gx * uy + gy * ux;
    if (u < u0) u0 = u; if (u > u1) u1 = u; if (v < v0) v0 = v; if (v > v1) v1 = v;
    if (Y < y0) y0 = Y; if (Y > y1) y1 = Y;
  }
  const cu = (u0 + u1) / 2, cv = (v0 + v1) / 2;
  return { x: r1(cu * ux - cv * uy), y: r1(cu * uy + cv * ux), w: r1(u1 - u0), d: r1(v1 - v0), a: r2(a), h: r1(y1 - floorY), b: r1(y0 - floorY) };
}

/** 碰撞器節點名稱裡沒意義的那幾種（往上找父節點的名字來分類）。 */
export const GENERIC_NAME = /^(Collider|col|Col|GameObject|Cube|Capsule|Sphere|Box|Mesh|default|Object\d*)$/;

/** 名稱的「基本型」：去掉 (3)、_LOD2、空白後面的編號（"Lantern_Stone_B1 1"）、.001，當成直方圖與去重的鍵。 */
export function baseName(name) {
  return name.replace(/\s*\(\d+\)\s*$/g, "").replace(/_LOD\d+$/i, "").replace(/(\s+\d+)+$/, "").replace(/\.\d+$/, "").trim() || name;
}

/**
 * 名稱 → 種類（給每區的場景主題挑畫法用；之後的區域票照自己區域的直方圖擴充這張表，越前面越優先）。
 * 種類是通用的幾個字：rock、cliff、wall、tree、bush、pillar、statue、lantern、fence、bridge、stairs、crystal、stalactite、ice、bones、structure、prop。
 * 都對不上＝"other"（工具的直方圖會列出來）。
 */
export const KIND_RULES = [
  ["stalactite", /stalact|stalag/i],
  ["stalactite", /^stal\d/i], // 礦潮穴、熔脊的石筍 Stal1–Stal9C（#40）
  ["crystal", /crystal|gem|ore(?!st)|quartz|shard/i],
  ["ice", /\bice|icicle|frozen|glacier|snow/i],
  ["bridge", /bridge|plank|walkway/i],
  ["cliff", /cliff|edgefill|mountain|canyon|mesa/i],
  ["wall", /wall|rampart|bulwark|barrier|parapet/i],
  ["fence", /fence|rail|palisade|balust/i],
  ["stairs", /stair|step/i],
  ["pillar", /pillar|column|menhir|obelisk|post\b|pole|totem|monolith|mast/i],
  ["lantern", /lantern|lamp|torch|brazier|candle/i],
  ["statue", /statue|komainu|haetae|inari|buddha|idol|tomb|grave|stele|shrine|pagoda/i],
  ["tree", /tree|pine|sakura|oak|trunk|log|stump|birch|willow|palm/i],
  ["bush", /bush|shrub|hedge|fern|grass|plant|flower|reed|vine|root/i],
  ["bones", /bone|skull|rib|skelet/i],
  ["structure", /house|hut|tent|roof|arch|gate|door|ruin|tower|well|cart|wagon|boat|barrel|crate|box|table|chair|cloth|banner|flag|scaffold|bell|anvil|forge|kiln|altar|chest/i],
  ["rock", /rock|stone|boulder|pebble|slab|block|debris|rubble|basalt|slice/i],
];

/** 名稱 → 種類。 */
export function classify(name) {
  for (const [kind, re] of KIND_RULES) if (re.test(name)) return kind;
  return "other";
}

/**
 * 去掉重複：同一個東西的細節層級（_LOD0／1／2 在同一個位置）、樹冠網格裡的樹幹膠囊、大石頭裡的小碰撞盒……
 * 規則：一個物件的佔地中心落在另一個比它大（佔地面積大）的物件的佔地裡面（含 0.2 的誤差）就丟掉小的。objs＝footprint() 的結果（多 kind、name）。
 */
export function dedupe(objs) {
  const area = (o) => Math.max(0.01, o.w * o.d);
  const sorted = objs.slice().sort((p, q) => area(q) - area(p) || (p.name < q.name ? -1 : p.name > q.name ? 1 : 0));
  const kept = [];
  const inside = (big, x, y) => {
    const ux = Math.cos(big.a), uy = Math.sin(big.a), dx = x - big.x, dy = y - big.y;
    return Math.abs(dx * ux + dy * uy) <= big.w / 2 + 0.2 && Math.abs(-dx * uy + dy * ux) <= big.d / 2 + 0.2;
  };
  for (const o of sorted) if (!kept.some((k) => inside(k, o.x, o.y))) kept.push(o);
  return kept;
}
