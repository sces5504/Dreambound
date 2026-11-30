// 種子亂數（xoshiro128**）。模擬裡所有「抽樣」都要走這裡，不可用 Math.random。
// 狀態只有四個 32 位元整數，可以直接存進存檔、讀檔後從下一抽繼續。
// 呼叫者：sim/*（戰鬥、敵人）、run/*（地圖、獎勵）。

/** 把字串或數字變成 32 位元種子（FNV-1a）。 */
export function hashSeed(value) {
  const text = String(value);
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/** splitmix32：用來把一個種子展開成四個狀態字。 */
function splitmix32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x9e3779b9) >>> 0;
    let z = a;
    z = Math.imul(z ^ (z >>> 16), 0x85ebca6b);
    z = Math.imul(z ^ (z >>> 13), 0xc2b2ae35);
    return (z ^ (z >>> 16)) >>> 0;
  };
}

/** 建立亂數流。seed 可為數字或字串。回傳物件的 state 可直接序列化。 */
export function createRng(seed) {
  const next = splitmix32(typeof seed === "number" ? seed : hashSeed(seed));
  const s = [next(), next(), next(), next()];
  if ((s[0] | s[1] | s[2] | s[3]) === 0) s[0] = 1;
  return { s, draws: 0 };
}

/** 從存檔還原（複製一份，避免共用陣列）。 */
export function restoreRng(state) {
  return { s: state.s.slice(), draws: state.draws | 0 };
}

export function snapshotRng(rng) {
  return { s: rng.s.slice(), draws: rng.draws };
}

const rotl = (x, k) => (x << k) | (x >>> (32 - k));

/** 下一個 32 位元無號整數。 */
export function nextU32(rng) {
  const s = rng.s;
  const result = Math.imul(rotl(Math.imul(s[1], 5), 7), 9) >>> 0;
  const t = s[1] << 9;
  s[2] ^= s[0];
  s[3] ^= s[1];
  s[1] ^= s[2];
  s[0] ^= s[3];
  s[2] ^= t;
  s[3] = rotl(s[3], 11);
  rng.draws++;
  return result;
}

/** [0, 1) 浮點。 */
export function nextFloat(rng) {
  return nextU32(rng) / 4294967296;
}

/** [min, max) 浮點。 */
export function range(rng, min, max) {
  return min + (max - min) * nextFloat(rng);
}

/** [0, n) 整數。 */
export function int(rng, n) {
  return Math.floor(nextFloat(rng) * n);
}

export function chance(rng, p) {
  return nextFloat(rng) < p;
}

export function pick(rng, list) {
  return list[int(rng, list.length)];
}

/** 依 weight 欄位加權抽一項。 */
export function pickWeighted(rng, list, weightOf = (x) => x.weight) {
  let total = 0;
  for (const item of list) total += Math.max(0, weightOf(item));
  let roll = nextFloat(rng) * total;
  for (const item of list) {
    roll -= Math.max(0, weightOf(item));
    if (roll < 0) return item;
  }
  return list[list.length - 1];
}

/** 原地洗牌（Fisher–Yates）。 */
export function shuffle(rng, list) {
  for (let i = list.length - 1; i > 0; i--) {
    const j = int(rng, i + 1);
    [list[i], list[j]] = [list[j], list[i]];
  }
  return list;
}

/** 隨機取整（規格 DewMath.RandomRoundToInt）：小數部分當作進位機率（每次讀一個亂數）。 */
export function randomRound(rng, v) {
  const f = Math.floor(v);
  return f + (nextFloat(rng) < v - f ? 1 : 0);
}
