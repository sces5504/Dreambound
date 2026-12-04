// 地圖迷霧：哪些節點看得到類型與修飾器（規格 ZoneManager：節點狀態 Unexplored／Revealed／HasVisited；
//   首領節點一開始就是 Revealed；每抵達一個節點就揭露所有相鄰節點 SetCurrentNodeIndexAndRevealAdjacent）。
//   本作簡化：Revealed 與 RevealedFull 一樣顯示全部資訊；獵人標記一律顯示（安全資訊）。只影響畫面，模擬與機器人選路不讀它。
//   測試控制台的 scout（run.devScout）：全部揭露。
//   星座「預見」（Aurena）「晶視」（Bismuth）在進入區域時再隨機揭露幾個（run.revealed，src/run/star_effects.js starsOnZoneEnter）。
// 呼叫者：src/ui/screen_map.js（畫地圖）、src/run/star_effects.js（挑要揭露的節點）。

const linked = (nodes, a, b) => nodes[a]?.edges.includes(b) || nodes[b]?.edges.includes(a);

/** 這個節點的類型與修飾器能不能顯示。 */
export function nodeRevealed(run, index) {
  const nodes = run.map.nodes, n = nodes[index];
  if (run.devScout) return true;
  if (!n || n.type === "boss" || n.type === "start" || run.visited.includes(index)) return true;
  if (run.revealed?.zone === (run.zoneIndex ?? 0) && run.revealed.nodes.includes(index)) return true;
  return run.visited.some((v) => linked(nodes, v, index));
}

/** 還在迷霧裡的節點（不含首領），由小到大。 */
export const hiddenNodes = (run) => run.map.nodes.filter((n) => !nodeRevealed(run, n.index)).map((n) => n.index);
