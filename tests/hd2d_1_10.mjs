// 1.10 舊畫面量到的答案（凍結）：HD-2D 的幾個測試原本拿舊畫面 src/render/renderer.js 當對照答案（畫面回饋、預警出現與收掉的時機），
// G 段（#50）刪掉舊畫面之前，把它每個 tick 的輸出存成 tests/hd2d_1_10/<名稱>.json，之後新畫面跟這份比。
// 連續好幾個 tick 一樣的值只存一次（[第一個 tick, 最後一個 tick, 值]）。基準檔不要手改；舊畫面已經刪了，重寫不出來。
// 呼叫者：tests/hd2d_light_post.test.mjs、tests/hd2d_telegraphs.test.mjs。

import fs from "node:fs";

const file = (name) => new URL(`./hd2d_1_10/${name}.json`, import.meta.url);

/** 讀凍結的答案：回傳每個 tick 一個值的陣列。 */
export function frozen1_10(name) {
  const runs = JSON.parse(fs.readFileSync(file(name), "utf8"));
  const out = [];
  for (const [a, b, v] of runs) for (let i = a; i <= b; i++) out[i] = v;
  return out;
}

/** 把每個 tick 一個值的陣列寫成基準檔（只在 G 段凍結時用過一次）。 */
export function write1_10(name, list) {
  const runs = [];
  list.forEach((v, i) => {
    const s = JSON.stringify(v), last = runs[runs.length - 1];
    if (last && last.s === s) last.b = i; else runs.push({ a: i, b: i, s, v });
  });
  fs.mkdirSync(new URL("./hd2d_1_10/", import.meta.url), { recursive: true });
  fs.writeFileSync(file(name), "[\n" + runs.map((r) => JSON.stringify([r.a, r.b, r.v])).join(",\n") + "\n]\n");
}
