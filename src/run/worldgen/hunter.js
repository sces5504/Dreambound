// 規格包 portable/hunter_reference.mjs 的移植（原樣保留演算法，世界生成 1:1 照規格；見 docs/spec 與 WORLD_GENERATION.md）。
// 不要直接改這個檔的演算法；要調整請在 src/run/mapgen.js 包一層。
const f = Math.fround;
const clamp01 = value => Math.min(1, Math.max(0, value));

export function advanceHunter(state, world, random, forceMove = false) {
  if (state.disabled) return;
  if (!forceMove && state.skippedTurns > 0) {
    state.skippedTurns--;
    return;
  }
  const { statuses, startIndex } = state;
  if (statuses[startIndex] === 0) {
    statuses[startIndex] = 1;
    return;
  }
  for (let i = 0; i < statuses.length; i++) {
    if (statuses[i] === 1) statuses[i] = 100;
    else if (statuses[i] === 100 || statuses[i] === 101) statuses[i]++;
  }
  const candidates = new Set();
  const size = statuses.length;
  for (let from = 0; from < size; from++) {
    if (statuses[from] < 100) continue;
    for (let to = 0; to < size; to++) {
      const connected = world.distances[from * size + to] === 1 ||
        world.distances[to * size + from] === 1;
      if (connected && statuses[to] === 0 && !world.exitIndices.has(to)) candidates.add(to);
    }
  }
  const hunted = statuses[state.currentIndex] >= 100;
  const factor = hunted ? f(0.5 + f(f(f(0.9) - 0.5) * clamp01(f(state.huntLevel / 5)))) : 1;
  const spread = clamp01(f(f(f(world.spreadChance) * factor) * f(world.spreadMultiplier)));
  state.credit = f(state.credit + f(spread * candidates.size));

  const [x, y] = world.positions[startIndex];
  while (state.credit >= 1 && candidates.size) {
    state.credit = f(state.credit - 1);
    let selected = candidates.values().next().value;
    let best = -Infinity;
    for (const index of candidates) {
      const [otherX, otherY] = world.positions[index];
      const dx = f(x - otherX);
      const dy = f(y - otherY);
      const score = -f(Math.sqrt(f(f(dx * dx) + f(dy * dy))));
      random.nextFloat(); // The source draws even with fuzziness zero.
      if (score > best) {
        best = score;
        selected = index;
      }
    }
    statuses[selected] = 1;
    candidates.delete(selected);
  }
}
