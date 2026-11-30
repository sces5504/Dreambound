// 房間的預設礦石（夢塵石、金礦石）擺放：每個戰鬥房（與暮穗林起點房）第一次進入時，依區域規則擲骰（src/content/room_stones.js），
// 放進 run.roomProps[節點]（和其他房間道具一樣存檔；打碎記 used，重新整理不會再出現）。
// 位置：原版房間挑戰鬥區段裡離牆夠遠的可走格（避開出生點與出口 4.5 格、祭壇 3.5 格、其他道具；src/sim/prop_spots.js）；舊的矩形房在房內隨機。
// 亂數用獨立的種子（`${seed}:stones:${節點}`），不影響原本道具的擺放。呼叫者：run.js placeRoomProps。

import { createRng, hashSeed, nextFloat, int, range } from "../sim/rng.js";
import { STONE_KINDS, ZONE_STONES, FOREST_START_STONES } from "../content/room_stones.js";
import { propCells, avoidPoints } from "../sim/prop_spots.js";

const far = (p, q, d) => !q || Math.hypot(p.x - q.x, p.y - q.y) >= d;

/** 依規則擲出這間房要放的礦石種類清單。 */
export function rollStones(rules, rng) {
  const out = [];
  for (const r of rules) {
    if (nextFloat(rng) >= r.chance) continue;
    const n = r.count[0] + int(rng, r.count[1] - r.count[0] + 1);
    for (let i = 0; i < n; i++) out.push(r.kind);
  }
  return out;
}

/** 候選位置：原版房間＝戰鬥區段內、離牆 ≥ 1.5 格的可走格中心（src/sim/prop_spots.js）；矩形房＝房內 20–80% 範圍。 */
function spotPicker(room, rng) {
  const cells = propCells(room);
  if (!cells) return () => ({ x: Math.round(room.w * range(rng, 0.2, 0.8) * 16) / 16, y: Math.round(room.h * range(rng, 0.25, 0.75) * 16) / 16 });
  return () => (cells.length ? cells[int(rng, cells.length)] : null);
}

/**
 * 放礦石（只在第一次進入、這間房會給一般獎勵時）。props：這間房已經擺好的道具（避開它們），新礦石直接 push 進去。
 * 回傳放了幾顆。
 */
export function placeStones(content, run, node, nodeIndex, props) {
  const def = content.get(node.roomId);
  const room = def.params;
  if (room.disableRewards) return 0; // 規格 isRegularRewardDisabled（樞光庭門廊）
  const rules = node.type === "combat" ? ZONE_STONES[run.zoneId] : node.type === "start" && run.zoneId === "zone.duskhusk" ? FOREST_START_STONES : null;
  if (!rules) return 0;
  const rng = createRng(hashSeed(`${run.seed}:stones:${run.loopIndex ?? 0}:${run.zoneIndex ?? 0}:${nodeIndex}`));
  const kinds = rollStones(rules, rng);
  // 避開：出口與入口 4.5 格、祭壇 3.5 格（審查 B1：礦石雖然不是 F 目標，打碎後的掉落與光圈也不要堆在出口；src/sim/prop_spots.js）
  const avoid = room.layout ? avoidPoints(room) : [room.altar].filter(Boolean).map((a) => ({ x: a.x, y: a.y, d: 3.5 }));
  const pick = spotPicker(room, rng), z = run.zoneIndex ?? 0;
  let placed = 0;
  for (const kind of kinds) {
    let at = null;
    for (let tries = 0; tries < 24 && !at; tries++) {
      const p = pick();
      if (p && avoid.every((q) => far(p, q, q.d)) && props.every((q) => far(p, q, 2.2))) at = p;
    }
    if (!at) continue;
    const k = STONE_KINDS[kind];
    props.push({ kind, x: Math.round(at.x * 16) / 16, y: Math.round(at.y * 16) / 16, hits: k.hits, gold: k.gold ? k.gold[0] + k.gold[1] * z : 0, dust: k.dust ? k.dust[0] + k.dust[1] * z : 0, used: false });
    placed++;
  }
  return placed;
}
