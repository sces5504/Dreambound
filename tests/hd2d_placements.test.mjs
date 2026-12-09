// HD-2D 的擺放資料（issue #39；做法 docs/hd2d/D1_ZONE_RECIPE.md）：
//   1. 工具的純函式（tools/hd2d/scene_placements_core.mjs）用手做的碰撞器驗算——不需要規格包：方盒轉 30° 的佔地、膠囊、Z 軸翻轉、終局區的平移、名稱分類、去掉重複；
//   2. 提交進來的資料（src/content/scene_placements/<區>.js）：每間原版房（含首領前廳）都有、只有種類／名稱／佔地／高度（沒有多邊形）、都在地形範圍裡、
//      跟可走格對得上（碰撞器會把導航網格挖掉，所以高的實心物件幾乎不會站在可走格上——座標換算錯了這一項會紅）。
// 紅燈時：訊息寫哪一間房、哪一個物件。

import { localPoints, transformPoint, toGameFn, footprint, classify, baseName, dedupe, KIND_RULES } from "../tools/hd2d/scene_placements_core.mjs";
import { LAYOUTS_BY_ZONE, EXTRA_LAYOUTS } from "../src/content/room_layouts/index.js";
import { decodeMask } from "../src/sim/room_grid.js";
import { PAD } from "../src/render/hd2d/terrain.js";
import inkcourt from "../src/content/scene_placements/inkcourt.js";
import frostflint from "../src/content/scene_placements/frostflint.js";
import darkcave from "../src/content/scene_placements/darkcave.js";
import windmast from "../src/content/scene_placements/windmast.js";
import pivotlight from "../src/content/scene_placements/pivotlight.js";
import kilnridge from "../src/content/scene_placements/kilnridge.js";
import hushbell from "../src/content/scene_placements/hushbell.js";

/** 繞 Y 軸轉 deg 度、縮放 s、平移 t 的列優先矩陣（Unity 的世界：X/Z 是地面）。 */
function trs(deg, s, t) {
  const a = (deg * Math.PI) / 180, c = Math.cos(a), n = Math.sin(a);
  return [c * s[0], 0, n * s[2], t[0], 0, s[1], 0, t[1], -n * s[0], 0, c * s[2], t[2], 0, 0, 0, 1];
}
const near = (a, b, e = 0.11) => Math.abs(a - b) <= e;
const KINDS = new Set([...KIND_RULES.map(([k]) => k), "other"]);
const COMMITTED = {
  inkcourt: { data: inkcourt, zoneId: "zone.inkcourt" }, frostflint: { data: frostflint, zoneId: "zone.frostflint" }, darkcave: { data: darkcave, zoneId: "zone.darkcave" },
  windmast: { data: windmast, zoneId: "zone.windmast", minTall: 90 }, // minTall：風桅群島的物件大多是天空的裝飾與浮空碎石，貼地的高物件只有 99 個
  pivotlight: { data: pivotlight, zoneId: "zone.pivotlight", minTall: 50 }, // minTall：樞光庭只有 3 間房（首領房只有一塊平的地板）
  kilnridge: { data: kilnridge, zoneId: "zone.kilnridge" },
  hushbell: { data: hushbell, zoneId: "zone.hushbell" },
};

function layoutsOf(zoneId) {
  const rooms = { ...LAYOUTS_BY_ZONE[zoneId] };
  for (const [id, l] of Object.entries(EXTRA_LAYOUTS)) if (l.role === "antechamber" && rooms[id.replace(/a$/, "")]) rooms[id] = l;
  return rooms;
}

export default {
  "工具：方盒轉 30°、縮放 2 倍 → 佔地中心、長寬、朝向、高度照算（Z 軸翻到遊戲的 y）": (t) => {
    const m = trs(30, [2, 1, 1], [10, 3, -20]);
    const box = { type: "BoxCollider", serialized: { m_Size: { x: 3, y: 4, z: 1 }, m_Center: { x: 0, y: 2, z: 0 } } };
    const pts = localPoints(box).map(([x, y, z]) => transformPoint(m, x, y, z));
    const fp = footprint(pts, m, toGameFn([4, 5]), 1);
    t.ok(near(fp.x, 6) && near(fp.y, 25), `中心＝(10−4, 5−(−20))＝(6, 25)：${fp.x}, ${fp.y}`);
    t.ok(near(fp.w, 6) && near(fp.d, 1), `沿朝向長 3×2＝6、垂直方向 1：${fp.w}, ${fp.d}`);
    // 世界的本地 X 軸＝(cos30, −sin30)（X, Z）→ 遊戲 (cos30, sin30)：朝向 +30°
    t.ok(near(fp.a, Math.PI / 6, 0.01), `朝向 +30°：${fp.a}`);
    t.ok(near(fp.b, 2) && near(fp.h, 6), `底部 3−1＝2、頂端 3＋4−1＝6：${fp.b}, ${fp.h}`);
  },

  "工具：膠囊（直立）→ 圓的佔地、高度；球；樞光庭終局區的平移": (t) => {
    const cap = { type: "CapsuleCollider", serialized: { m_Radius: 0.5, m_Height: 3, m_Direction: 1, m_Center: { x: 0, y: 1.5, z: 0 } } };
    const m = trs(0, [1, 1, 1], [0, 0, 0]);
    const fp = footprint(localPoints(cap).map(([x, y, z]) => transformPoint(m, x, y, z)), m, toGameFn([0, 0]), 0);
    t.ok(near(fp.w, 1) && near(fp.d, 1) && near(fp.h, 3) && near(fp.b, 0), `直徑 1、高 3：${JSON.stringify(fp)}`);
    const sph = { type: "SphereCollider", serialized: { m_Radius: 2, m_Center: { x: 0, y: 0, z: 0 } } };
    const fs = footprint(localPoints(sph).map(([x, y, z]) => transformPoint(m, x, y, z)), m, toGameFn([0, 0]), 0);
    t.ok(near(fs.w, 4) && near(fs.h, 2) && near(fs.b, -2), `球半徑 2：${JSON.stringify(fs)}`);
    const shift = toGameFn([100, 100], [5, 50]);
    t.eq(shift(1, 2), [6, 48], "終局區：x＝X＋sx、y＝sz−Z（同 tools/import_spec_rooms.mjs 的 addEndingIsland）");
  },

  "工具：名稱分類與基本型；去掉重複（細節層級、樹冠裡的樹幹）但不吃掉旁邊的石頭": (t) => {
    for (const [name, kind] of [["Rock_008_LOD0", "rock"], ["Bridge_start", "bridge"], ["Cliff_Formation_07", "cliff"], ["Stone_Wall_001", "wall"], ["Lantern_Stone_B1 1", "lantern"],
      ["StonePagoda_TR168_East", "statue"], ["Curved Pine Tree 1", "tree"], ["pf_menhir_02", "pillar"], ["Stalactite_03", "stalactite"], ["Crystal_A", "crystal"], ["Whatever_X", "other"]]) {
      t.eq(classify(name), kind, `${name} → ${kind}`);
    }
    t.eq(baseName("Lantern_Stone_B1 1 (3)"), "Lantern_Stone_B1", "空白後面的編號、(3) 去掉");
    t.eq(baseName("Rock_008_LOD2"), "Rock_008", "_LOD2 去掉、型號留著");
    const big = { name: "Tree_004", x: 0, y: 0, w: 4, d: 4, a: 0 };
    const out = dedupe([big, { ...big }, { name: "Curved Pine Tree", x: 0.4, y: -0.3, w: 0.8, d: 0.8, a: 0 }, { name: "Rock", x: 5, y: 0, w: 1, d: 1, a: 0 }]);
    t.eq(out.map((o) => o.name), ["Tree_004", "Rock"], "同一個位置的細節層級、樹冠裡的樹幹膠囊去掉；旁邊的石頭留著");
  },

  "資料：每間原版房（含首領前廳）都有；每個物件只有種類、名稱、佔地、朝向、高度（網格的多邊形不進遊戲）": (t) => {
    for (const [zone, { data, zoneId }] of Object.entries(COMMITTED)) {
      const rooms = layoutsOf(zoneId);
      t.eq(Object.keys(data).sort(), Object.keys(rooms).map((id) => id.slice(5)).sort(), `${zone}：房間一間不差`);
      for (const [id, list] of Object.entries(data)) for (const o of list) {
        t.eq(Object.keys(o).sort().join(","), "a,b,d,h,k,n,w,x,y", `${zone} ${id} ${o.n}：欄位`);
        t.ok(KINDS.has(o.k), `${zone} ${id} ${o.n}：種類 ${o.k} 在表裡`);
        t.ok([o.x, o.y, o.w, o.d, o.a, o.h, o.b].every(Number.isFinite) && o.w >= 0 && o.d >= 0 && o.h >= o.b, `${zone} ${id} ${o.n}：數字`);
      }
    }
  },

  "資料：都在地形範圍裡；高的實心物件幾乎不站在可走格上（座標換算對得上佈局）": (t) => {
    for (const [zone, { data, zoneId, minTall = 100 }] of Object.entries(COMMITTED)) {
      const rooms = layoutsOf(zoneId);
      let tall = 0, onWalk = 0;
      for (const [id, list] of Object.entries(data)) {
        const l = rooms[`room.${id}`], walk = decodeMask(l.mask, l.cols * l.rows);
        for (const o of list) {
          const r = Math.hypot(o.w, o.d) / 2;
          t.ok(o.x + r >= -PAD && o.x - r <= l.w + PAD && o.y + r >= -PAD && o.y - r <= l.h + PAD, `${zone} ${id} ${o.n}：在地形範圍（房間外 ${PAD} 單位）裡`);
          if (o.h < 1.5 || o.k === "bridge" || o.k === "stairs" || o.k === "other") continue;
          if (Math.max(o.w, o.d) < l.cell) continue; // 比一格還細的桿子（霜燧峰的 prop_pillar_03）：導航網格不會為它挖洞
          if (o.b > 1.5) continue; // 浮在頭上的（風桅群島的浮空碎石，底部離地 2–8 單位）：不擋路，導航網格也不會為它挖洞
          tall++;
          const c = Math.floor(o.x / l.cell), rr = Math.floor(o.y / l.cell);
          if (c >= 0 && rr >= 0 && c < l.cols && rr < l.rows && walk[rr * l.cols + c]) onWalk++;
        }
      }
      t.ok(tall > minTall, `${zone}：有夠多高的實心物件可以驗（${tall}）`);
      t.ok(onWalk / tall < 0.03, `${zone}：高的實心物件站在可走格上的比例 ${onWalk}/${tall} < 3%（換算錯會到一半左右）`);
    }
  },
};
