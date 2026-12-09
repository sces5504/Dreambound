// HD-2D 地形補充包 V2 的逐邊表面分類（issue #63）：補充包每一段邊界（可走格的一條邊）→ 精簡的「一段一段」資料的格式（編碼與解碼）。純資料，node 裡可以跑。
// 誰用：tools/hd2d/surface_classes.mjs（編碼，產生 src/content/scene_surfaces/<區>.js）；surface_field.js（解碼，進房建地形時）；tests/hd2d_surfaces.test.mjs。
// 規則與細節（原本的檔頭）：docs/hd2d/R9_HEADER_DETAILS.md「src/render/hd2d/surface_codec.js」。

/** 補充包的九種 surfaceClass（序號就是資料裡的 cls；不要改順序，資料檔會對不上）。 */
export const CLASSES = Object.freeze([
  "unresolved", "upward_wall", "downward_cliff", "unsupported_edge", "low_obstacle",
  "flat_nonwalkable", "solid_obstacle", "layout_or_clearance_boundary", "overhang_or_irregular",
]);
export const CLS = Object.freeze(Object.fromEntries(CLASSES.map((c, i) => [c, i])));

/** 旗標：往下的崖「內側也量到同一個低的面」（可走面本身不是碰撞面、底下是整片的基準面，落差的證據比較弱）。 */
export const FLAG_BASE = 1;
/** 旗標：這一段是人工覆寫過的（tools/hd2d/surface_overrides.mjs）。 */
export const FLAG_OVERRIDE = 2;

/** 一段的參數 p 換成單位：p 的意思每種分類不一樣（編碼見 tools/hd2d/surface_classes.mjs 的 edgeOf）。往下的崖＝落差、往上的牆＝實際牆面在格邊外多遠、低障礙＝多高。 */
export const dropOf = (p) => p / 10;
export const faceOffsetOf = (p) => p / 100;
export const obstacleHeightOf = (p) => p / 10;

/** 方向 → 往外一格的 (dc, dr)。 */
export const DIRS = Object.freeze([[0, -1], [1, 0], [0, 1], [-1, 0]]);

/** 補充包的 outward → dir。 */
export const dirOf = (o) => (o[1] < 0 ? 0 : o[0] > 0 ? 1 : o[1] > 0 ? 2 : 3);

/**
 * 補充包的一段邊 { a, b, outward } → { dir, c, r }（可走那一格的格座標；cell＝格的大小）。
 * 北邊的邊在可走格的上緣（y＝r·cell），南邊在下緣（y＝(r+1)·cell）；西邊在左緣、東邊在右緣。
 */
export function segmentCell(seg, cell) {
  const dir = dirOf(seg.outward);
  const x = Math.min(seg.a[0], seg.b[0]), y = Math.min(seg.a[1], seg.b[1]);
  const c = Math.round(x / cell) - (dir === 1 ? 1 : 0), r = Math.round(y / cell) - (dir === 2 ? 1 : 0);
  return { dir, c, r };
}

/** 一間房的邊（每條 { dir, c, r, cls, p, f }）→ 一段一段（扁平的數字陣列，每 7 個一段）。同一條直線上相鄰、一樣的才合併。 */
export function encodeRuns(edges) {
  const key = (e) => `${e.dir}|${e.dir % 2 === 0 ? e.r : e.c}`;
  const lines = new Map();
  for (const e of edges) { const k = key(e); if (!lines.has(k)) lines.set(k, []); lines.get(k).push(e); }
  const out = [];
  for (const k of [...lines.keys()].sort()) {
    const list = lines.get(k).sort((a, b) => (a.dir % 2 === 0 ? a.c - b.c : a.r - b.r));
    let run = null;
    for (const e of list) {
      const along = e.dir % 2 === 0 ? e.c : e.r;
      if (run && run.cls === e.cls && run.p === e.p && run.f === e.f && run.end === along) { run.len++; run.end++; continue; }
      if (run) out.push(run.dir, run.c, run.r, run.len, run.cls, run.p, run.f);
      run = { dir: e.dir, c: e.c, r: e.r, len: 1, end: along + 1, cls: e.cls, p: e.p, f: e.f };
    }
    if (run) out.push(run.dir, run.c, run.r, run.len, run.cls, run.p, run.f);
  }
  return out;
}

/** 扁平的一段一段 → 每一條格邊 { dir, c, r, cls, p, f }（encodeRuns 的反向）。 */
export function decodeRuns(runs) {
  const out = [];
  for (let i = 0; i + 6 < runs.length; i += 7) {
    const [dir, c, r, len, cls, p, f] = runs.slice(i, i + 7);
    for (let k = 0; k < len; k++) out.push({ dir, c: c + (dir % 2 === 0 ? k : 0), r: r + (dir % 2 === 0 ? 0 : k), cls, p, f });
  }
  return out;
}
