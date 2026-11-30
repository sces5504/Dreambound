// 音檔預先下載（開遊戲的讀取畫面用，使用者 2026-11-30：「剛開遊戲時先把該 loading、該下載的弄好」）：
// 瀏覽器規定 AudioContext 要等玩家第一次點擊才能建立，所以這裡只先把音效（sounds.json）與音樂（music.json）列到的檔案下載成位元組；
// 之後 sfx.js／music.js 用 cachedFetch 讀，會直接從快取拿，不用再等網路（解碼在第一次點擊後做，很快）。
// 沒填任何檔案時只會讀兩個清單檔。呼叫者：main.js（讀取畫面）、sfx.js（loadSamples、createMusic 的 fetchImpl）。

import { MUSIC_MANIFEST, MUSIC_DIR } from "./music.js";

const SAMPLE_DIR = "assets/audio/";
const cache = new Map(); // 網址 → Promise<ArrayBuffer|null>

const grab = (url) => {
  if (!cache.has(url)) cache.set(url, fetch(url).then((r) => (r.ok ? r.arrayBuffer() : null)).catch(() => null));
  return cache.get(url);
};

/** 讀快取（沒有就照常下載）。回傳和 fetch 一樣的 Response。 */
export async function cachedFetch(url) {
  const buf = await grab(String(url));
  return buf ? new Response(buf.slice(0)) : new Response(null, { status: 404 });
}

/** 下載所有音檔清單裡的檔案。onFile(done, total)：進度。 */
export async function prefetchAudio(onFile = () => {}) {
  const json = async (url) => { const b = await grab(url); try { return b ? JSON.parse(new TextDecoder().decode(b)) : {}; } catch { return {}; } };
  const [sounds, music] = await Promise.all([json(SAMPLE_DIR + "sounds.json"), json(MUSIC_MANIFEST)]);
  const files = new Set();
  for (const [key, v] of Object.entries(sounds)) if (!key.startsWith("_")) for (const f of [v].flat()) if (typeof f === "string" && f) files.add(SAMPLE_DIR + f);
  for (const [key, v] of Object.entries(music)) if (!key.startsWith("_")) { const f = typeof v === "string" ? v : v?.file; if (f) files.add(MUSIC_DIR + f); }
  let done = 0;
  onFile(0, files.size);
  await Promise.all([...files].map((url) => grab(url).then(() => onFile(++done, files.size))));
  return files.size;
}
