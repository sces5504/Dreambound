// 寂鐘原「絕望」首領（裂冠地龍）環形預警的對照頁（票 #54、#57，demos/hd2d_despair/）的資料函式：
// （預警是一圈小矩形拼的，量出來的邊緣有 ±0.2 格的鋸齒，所以容許 0.2）頁面照抄的扇環擺法＝模擬真的擺出來的、只有環弧踐踏用到扇環預警、
// 每個圖案「真正的判定」對「畫出來的預警」的半徑（#57 起對得上；#57 之前壓扁 0.8 的擺法留給頁面「看改之前」）。
import { readdirSync, readFileSync } from "node:fs";
import { arcDonutTelegraph, screenAngle } from "../src/sim/batches/zone_despair_kit.js";
import { ringPieces, legacyRingPieces, patternFacts, ARC_DONUT_MOVES } from "../demos/hd2d_despair/data.js";
import { sharedContent, emptyRoom } from "./arena.mjs";

const content = sharedContent();
const BOSS = content.get("enemy.despair_azurak");
const near = (a, b, eps = 1e-9) => Math.abs(a - b) <= eps;

export default {
  "照抄的扇環擺法＝模擬 arcDonutTelegraph 真的放出來的預警（14 個圖案的每一塊）"(t) {
    const w = emptyRoom({ room: "room.despair_greatbell", seed: 7 });
    const cx = 26, cy = 23;
    for (const pat of BOSS.params.moves.stompGlobal.patterns) {
      for (const [base, arc, inner, outer] of pat) {
        const before = new Set(w.entities.map((e) => e.id));
        arcDonutTelegraph(w, null, cx, cy, inner, outer, screenAngle(base), arc, 1.2, "boss");
        const real = w.entities.filter((e) => e.type === "area" && !before.has(e.id)).map((e) => e.shape);
        const mine = ringPieces(cx, cy, inner, outer, screenAngle(base), arc);
        t.eq(mine.length, real.length, `[${base}, ${arc}, ${inner}, ${outer}] 塊數`);
        const same = real.every((s, i) => s.kind === mine[i].kind && ["x", "y", "r", "dir", "halfArc", "length", "width", "offset"].every((k) => (s[k] === undefined && mine[i][k] === undefined) || near(s[k], mine[i][k])));
        t.ok(same, `[${base}, ${arc}, ${inner}, ${outer}] 每一塊的位置、方向、大小一樣`);
      }
    }
  },

  "只有環弧踐踏（stompGlobal）呼叫 arcDonutTelegraph"(t) {
    const sites = [];
    const walk = (dir) => {
      for (const f of readdirSync(dir, { withFileTypes: true })) {
        const p = `${dir}/${f.name}`;
        if (f.isDirectory()) walk(p);
        else if (f.name.endsWith(".js")) readFileSync(p, "utf8").split("\n").forEach((line, i) => { if (/arcDonutTelegraph\(/.test(line) && !/function arcDonutTelegraph/.test(line)) sites.push(`${p}:${i + 1}`); });
      }
    };
    walk("src/sim");
    t.eq(sites.length, 1, sites.join("、"));
    t.ok(sites[0].startsWith("src/sim/batches/zone_despair_boss.js"), sites[0]);
    t.eq(ARC_DONUT_MOVES.map((m) => m.move), ["stompGlobal"]);
  },

  "圖案 2 的 8–12 環：真正 8–12；畫出來東西向、南北向都是 8–12（#57）；#57 之前的擺法南北向只到 6.4–9.6（壓扁 0.8）"(t) {
    const facts = patternFacts(BOSS.params.moves.stompGlobal.patterns[2]);
    const ring = facts.parts[0];
    t.eq([ring.inner, ring.outer, ring.ring], [8, 12, true]);
    const east = ring.dirs.find((d) => d.name === "東"), south = ring.dirs.find((d) => d.name === "南");
    t.ok(near(east.true[0][0], 8, 0.02) && near(east.true[0][1], 12, 0.02), `真正（東）${JSON.stringify(east.true)}`);
    t.ok(near(south.true[0][0], 8, 0.02) && near(south.true[0][1], 12, 0.02), `真正（南）${JSON.stringify(south.true)}`);
    t.ok(near(east.drawn[0][0], 8, 0.2) && near(east.drawn[0][1], 12, 0.2), `畫出來（東）${JSON.stringify(east.drawn)}`);
    t.ok(near(south.drawn[0][0], 8, 0.2) && near(south.drawn[0][1], 12, 0.2), `畫出來（南）${JSON.stringify(south.drawn)}`);
    t.ok(near(south.legacy[0][0], 6.4, 0.2) && near(south.legacy[0][1], 9.6, 0.2), `#57 之前（南）${JSON.stringify(south.legacy)}`);
    t.eq(ringPieces(0, 0, 8, 12, 0, 360).length, legacyRingPieces(0, 0, 8, 12, 0, 360).length, "塊數沒變");
  },

  "圓心的實心圓（內半徑 0）走引擎原生的圓：畫出來＝真正"(t) {
    const facts = patternFacts(BOSS.params.moves.stompGlobal.patterns[6]); // [[0, 360, 0, 14]]
    const disc = facts.parts[0];
    t.eq(disc.ring, false);
    for (const d of disc.dirs) t.ok(near(d.drawn[0][0], 0, 0.02) && near(d.drawn[0][1], 14, 0.02), `${d.name} ${JSON.stringify(d.drawn)}`);
  },

  "扇形的環（圖案 4 朝東北 45° 的 8–23）：沿中心方向畫出來＝真正（#57）；#57 之前比真正短"(t) {
    const facts = patternFacts(BOSS.params.moves.stompGlobal.patterns[4]);
    const fan = facts.parts.find((p) => p.base === 45);
    t.eq(fan.dirs.length, 1);
    const d = fan.dirs[0];
    t.ok(near(d.true[0][0], 8, 0.02) && near(d.true[0][1], 23, 0.02), `真正 ${JSON.stringify(d.true)}`);
    t.ok(near(d.drawn[0][0], 8, 0.2) && near(Math.max(...d.drawn.map((x) => x[1])), 23, 0.2), `畫出來 ${JSON.stringify(d.drawn)}`);
    const hi = Math.max(...d.legacy.map((x) => x[1]));
    t.ok(hi < 21 && hi > 18, `#57 之前的外緣 ${hi.toFixed(2)}（真正 23）`);
  },
};
