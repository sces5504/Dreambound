// HD-2D 地形補充包 V2 的逐邊表面分類（issue #63；施工筆記 docs/hd2d/R2_SURFACE_CLASSES.md）：
//   1. 資料（src/content/scene_surfaces/<區>.js，tools/hd2d/surface_classes.mjs 產生）：暮穗林、靛痕庭每一間房（房間池＋首領前廳）都有、
//      每一段邊都落在模擬可走格的邊上（裡面可走、外面不可走），解出來的分類數量跟補充包一樣；
//   2. 地形照分類長（往上的牆高起來、往下的崖照落差往下、沒支撐的邊＝墨池、低障礙＝一階、同高不可走＝平的、沒判定＝第五輪決定 24–26）；
//   3. 橋、階梯畫出來（橋面蓋在可走的橋上、欄杆、橋墩往下到水面；跨層的高橋照實際高度，壓在視線下面）；
//   4. 建景物不碰模擬（世界的狀態、亂數一個位元組都不變）。
// 紅燈時：訊息寫哪一間房、哪一段邊或哪一個構件。

import { CLASSES, CLS, DIRS, decodeRuns, FLAG_BASE } from "../src/render/hd2d/surface_codec.js";
import DUSK from "../src/content/scene_surfaces/duskhusk.js";
import INK from "../src/content/scene_surfaces/inkcourt.js";
import { sharedContent, emptyRoom } from "./arena.mjs";
import { zoneRoomIds } from "./hd2d_zone_rules.mjs";

const content = sharedContent();
const DATA = { "zone.duskhusk": DUSK, "zone.inkcourt": INK };

export default {
  "資料：暮穗林、靛痕庭每一間房（房間池＋首領前廳）都有逐邊分類，每一段都在模擬可走格的邊上，數量對得上補充包": (t) => {
    for (const [zoneId, data] of Object.entries(DATA)) {
      const ids = zoneRoomIds(zoneId, content);
      t.ok(ids.length >= 25, `${zoneId}：${ids.length} 間`);
      t.ok(ids.some((id) => id.endsWith("a")), `${zoneId}：有首領前廳`);
      for (const id of ids) {
        const entry = data.rooms[id];
        if (!entry) { t.ok(false, `${zoneId}：${id} 沒有資料`); continue; }
        const g = emptyRoom({ room: id, seed: 1, encounter: "none" }).room.grid;
        const edges = decodeRuns(entry.runs);
        t.eq(edges.length, entry.n, `${id}：解出來的邊數`);
        const walk = (c, r) => c >= 0 && r >= 0 && c < g.cols && r < g.rows && g.walk[r * g.cols + c] === 1;
        const bad = edges.filter((e) => !walk(e.c, e.r) || walk(e.c + DIRS[e.dir][0], e.r + DIRS[e.dir][1]));
        t.ok(!bad.length, `${id}：${bad.length} 段不在可走格的邊上（例：${JSON.stringify(bad[0])}）`);
        const counts = {};
        for (const e of edges) counts[CLASSES[e.cls]] = (counts[CLASSES[e.cls]] ?? 0) + 1;
        t.eq(JSON.stringify(Object.entries(counts).sort()), JSON.stringify(Object.entries(entry.counts).sort()), `${id}：分類數量照補充包（含覆寫）`);
      }
    }
  },

  "資料：往下的崖記著落差，「內側也量到同一個低的面」的另外標出來（證據比較弱，主題可以選照沒判定處理）": (t) => {
    const e = decodeRuns(DUSK.rooms["room.spec_0156"].runs).filter((x) => x.cls === CLS.downward_cliff);
    t.ok(e.length > 200, `0156 往下的崖 ${e.length} 段`);
    t.ok(e.every((x) => x.p > 0), "每一段都有落差");
    t.ok(e.filter((x) => x.f & FLAG_BASE).length > e.length * 0.5, "大多數是內側也量到同一個低的面（基準面）");
    t.ok(e.some((x) => !(x.f & FLAG_BASE)), "也有真的落差");
  },
};
