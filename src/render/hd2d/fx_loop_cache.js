// HD-2D 特效頁的「循環特效畫面快取」（效能優化，docs/hd2d/S13_PERF_PASS.md）：一直亮著的循環特效（房門的符文圈、傳送門、營火、祭壇光柱…）
// 畫面只看「循環裡的第幾格＋選項」，同樣的一格畫過一次就記下來，之後（下一幀、下一圈、同一幀的另一個實例）直接抄回特效頁，不再叫 pixelfx 畫。
// 呼叫者：fx_paint.js（paintOne）。只給新畫面用；舊畫面（fx_bridge.js）照舊每幀畫，不受影響。想法同 src/render/fx_custom/_loop_cache.js（那個錄的是畫筆呼叫，這個錄的是畫好的像素）。
//
// 哪些特效算「循環」：特效模組沒有自己的狀態（沒有 create／update）、meta.loop、不是擴充特效庫、沒有身體精靈（fx_store.js 建實例時標 inst.pure）。
// 畫的方式跟著改（使用者看得到的差別，記在 docs/HD2D.md「C 段收尾要回報的決定」）：
//   - 時間切成特效自己的 fps（meta.fps，都是 30）一格：一格裡畫同一張（特效庫的動畫本來就是照 30 格做的）；
//   - 花紋的種子收成 SEED_CLASSES 種（照實例編號輪流：門線上相鄰的兩個符文圈花紋不同）；遊戲每次給的種子都不一樣，不收的話快取永遠用不到。
// 正在淡出的（播放器叫了 stop）照同樣的方式畫，但不記：淡出的每一幀不一樣，也不能蓋掉亮著時的那一格。

/** 花紋的種類數（種子收成幾種）。 */
export const SEED_CLASSES = 2;
/** 快取上限（位元組）：超過就丟最久沒用的。一格符文圈約 50 KB（顏色只記有畫的點、光只記每一排有亮的那一段），一圈 120 格 × 2 種約 12 MB。 */
export const BUDGET_BYTES = 48 * 1024 * 1024;
const FPS = 30; // 特效沒寫 meta.fps 時

/** 選項 → 鍵：位置（x、y）每幀被改成草稿的中心、種子另外收，都不算；其他（色盤、亮度 light、大小…）都算。 */
const NOT_PICTURE = new Set(["x", "y", "seed"]);
const optionsKey = (o) => JSON.stringify(o, (name, v) => (NOT_PICTURE.has(name) ? undefined : typeof v === "function" ? undefined : v));

/**
 * 循環特效這一幀要怎麼畫：{ key, seed, shift }（不是循環特效＝null）。shift＝要把特效的時間暫時往前（後）推多少秒，才會落在這一格的正中間；
 * seed＝收過的種子；key＝快取的鍵（scale＝這次畫的倍率 "k,ky,band"）。
 */
export function loopFrameOf(inst, scale) {
  if (!inst.pure) return null;
  const meta = inst.fx.meta, D = meta.duration ?? 1, fps = meta.fps ?? FPS;
  const n = Math.max(1, Math.round(D * fps)), tt = inst.fx.t % D;
  const i = ((Math.floor(tt * fps) % n) + n) % n;
  const cls = inst.id % SEED_CLASSES, seed = cls + 1;
  return { key: `${inst.name}|${i}|${cls}|${scale}|${optionsKey(inst.fx.options)}`, seed, shift: (i + 0.5) / fps - tt };
}

/**
 * 快取本身：鍵 → 一格畫好的像素（壓縮過：顏色只記有畫的點，光每一排只記第一個到最後一個亮點那一段）。
 * words＝特效頁的像素（Uint32，寬 pageW，右半 half 是光）。每個特效頁一份（測試之間不互相影響）。
 */
export function createLoopCache({ budget = BUDGET_BYTES } = {}) {
  const map = new Map(); // Map 的順序＝最近用到的在最後
  let bytes = 0;
  const stats = { hits: 0, misses: 0, entries: 0, bytes: 0 };

  return {
    stats,
    get(key) {
      const e = map.get(key);
      if (!e) { stats.misses++; return null; }
      stats.hits++;
      map.delete(key); map.set(key, e);
      return e;
    },
    /** 把特效頁上剛畫好的那一塊（at＝左上角、w×h、ox／oy＝原點在那一塊裡的位置）記下來。 */
    put(key, words, pageW, half, at, w, h, ox, oy) {
      const color = [], spans = [];
      let n = 0;
      for (let r = 0; r < h; r++) {
        const row = (at.y + r) * pageW + at.x;
        for (let i = 0; i < w; i++) { const c = words[row + i]; if (c) color.push(r * w + i, c); }
        let x0 = -1, x1 = -1;
        for (let i = 0; i < w; i++) if (words[row + half + i]) { if (x0 < 0) x0 = i; x1 = i; }
        spans.push(x0, x0 < 0 ? 0 : x1 - x0 + 1);
        if (x0 >= 0) n += x1 - x0 + 1;
      }
      const light = new Uint32Array(n);
      let k = 0;
      for (let r = 0; r < h; r++) { const x0 = spans[r * 2], len = spans[r * 2 + 1]; if (len) { const s = (at.y + r) * pageW + at.x + half + x0; light.set(words.subarray(s, s + len), k); k += len; } }
      const e = { w, h, ox, oy, color: Uint32Array.from(color), spans: Int32Array.from(spans), light };
      e.bytes = e.color.byteLength + e.spans.byteLength + e.light.byteLength + 64;
      map.set(key, e);
      bytes += e.bytes;
      for (const [k2, old] of map) {
        if (bytes <= budget || k2 === key) break;
        map.delete(k2); bytes -= old.bytes;
      }
      stats.entries = map.size; stats.bytes = bytes;
    },
    /** 把一格抄回特效頁（at＝左上角）：先把那一塊兩半清掉，再放回顏色的點與光的每一段。 */
    replay(e, words, pageW, half, at) {
      const { w, h } = e;
      for (let r = 0; r < h; r++) { const row = (at.y + r) * pageW + at.x; words.fill(0, row, row + w); words.fill(0, row + half, row + half + w); }
      const C = e.color;
      for (let j = 0; j < C.length; j += 2) { const p = C[j], r = (p / w) | 0; words[(at.y + r) * pageW + at.x + (p - r * w)] = C[j + 1]; }
      let k = 0;
      for (let r = 0; r < h; r++) { const x0 = e.spans[r * 2], len = e.spans[r * 2 + 1]; if (len) { words.set(e.light.subarray(k, k + len), (at.y + r) * pageW + at.x + half + x0); k += len; } }
    },
    clear() { map.clear(); bytes = 0; stats.entries = 0; stats.bytes = 0; },
  };
}
