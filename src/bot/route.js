// 機器人選路（規格的自由走動地圖）：先清大約 targetRooms 間戰鬥房（避開獵人佔領的節點），再走最短路到首領。
// 用在：tests/harness.mjs（錄製回放）、main.js 的自動示範、tools/balance.mjs。完全確定性。

import { hunterStatus } from "../run/mapgen.js";

/** 從 from 出發的 BFS，回傳到每個節點的「第一步」與距離；blocked(i) 為真的節點不經過（終點除外）。 */
function bfs(map, from, blocked) {
  const first = new Map(), distTo = new Map([[from, 0]]);
  const queue = [from];
  for (let qi = 0; qi < queue.length; qi++) {
    const cur = queue[qi];
    for (const nxt of map.nodes[cur].edges) {
      if (distTo.has(nxt)) continue;
      distTo.set(nxt, distTo.get(cur) + 1);
      first.set(nxt, cur === from ? nxt : first.get(cur));
      if (!blocked(nxt)) queue.push(nxt);
    }
  }
  return { first, distTo };
}

/** 下一步要走的節點。opts.targetRooms：首領前想清的戰鬥房數（預設 7）。 */
export function chooseNextNode(run, { targetRooms = 7 } = {}) {
  const map = run.map;
  const cur = run.currentNode;
  const hunted = (i) => hunterStatus(map, i) >= 100;
  const clearedCombat = run.cleared.filter((i) => map.nodes[i].type === "combat").length;
  const isBoss = (i) => i === map.exit;
  if (clearedCombat < targetRooms) {
    const { first, distTo } = bfs(map, cur, (i) => isBoss(i) || hunted(i));
    let best = null;
    for (const node of map.nodes) {
      if (node.type !== "combat" || run.cleared.includes(node.index) || hunted(node.index) || !first.has(node.index)) continue;
      const score = distTo.get(node.index) * 10 + node.toExit; // 近的先、順路往出口
      if (!best || score < best.score) best = { score, step: first.get(node.index) };
    }
    if (best) return best.step;
  }
  const { first } = bfs(map, cur, (i) => isBoss(i) || hunted(i));
  if (first.has(map.exit)) return first.get(map.exit);
  return bfs(map, cur, isBoss).first.get(map.exit) ?? map.nodes[cur].edges[0];
}
