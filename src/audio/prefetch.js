// 音檔預先下載（開遊戲的讀取畫面用，使用者 2026-11-30：「剛開遊戲時先把該 loading、該下載的弄好」）：
// 瀏覽器規定 AudioContext 要等玩家第一次點擊才能建立，所以這裡只先把音效（sounds.json）的檔案與標題／大廳的音樂下載成位元組；
// 之後 sfx.js／music.js 用 cachedFetch 讀，會直接從快取拿，不用再等網路（解碼在第一次點擊後做，很快）。
// 沒填任何檔案時只會讀兩個清單檔。呼叫者：main.js（讀取畫面）、sfx.js（loadSamples、createMusic 的 fetchImpl）。

import { MUSIC_MANIFEST, MUSIC_DIR } from "./music.js";
import { audioFile } from "./format.js";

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

// 讀取畫面只等音效（不含環境音）和標題音樂；大廳曲、環境音與其他曲子（區域、首領、結算）在讀取畫面後一個一個慢慢在背景下載（warmLaterMusic），
// 還沒下載完就進到那一區也沒關係：sfx.js／music.js 用到才讀，會等那一個下載好再淡入。
const EARLY_MUSIC = ["title"]; // 大廳曲排在背景下載的第一個（玩家按進大廳前通常就下載好了）
const musicFile = (v) => (typeof v === "string" ? v : v?.file) || null;
let later = []; // 讀取畫面之後才下載的：各區環境音（小、先下載），再來是其他音樂

/** 讀取畫面之後呼叫：其他音樂一次一首在背景下載（不搶遊戲的頻寬）。 */
export async function warmLaterMusic() {
  for (const url of later) await grab(url);
}

/** 下載音效清單的全部檔案＋標題／大廳的音樂。onFile(done, total)：進度。 */
export async function prefetchAudio(onFile = () => {}) {
  const json = async (url) => { const b = await grab(url); try { return b ? JSON.parse(new TextDecoder().decode(b)) : {}; } catch { return {}; } };
  const [sounds, music] = await Promise.all([json(SAMPLE_DIR + "sounds.json"), json(MUSIC_MANIFEST)]);
  const files = new Set();
  const laterAmb = [];
  for (const [key, v] of Object.entries(sounds)) if (!key.startsWith("_")) for (const e of [v].flat()) {
    const f = typeof e === "string" ? e : e?.file;
    if (!f) continue;
    if (key.startsWith("amb_")) laterAmb.push(SAMPLE_DIR + audioFile(f)); // 環境音進房間才用：讀取畫面不等
    else files.add(SAMPLE_DIR + audioFile(f));
  }
  for (const key of EARLY_MUSIC) { const f = musicFile(music[key]); if (f) files.add(MUSIC_DIR + audioFile(f)); }
  const lobby = musicFile(music.lobby);
  later = [...(lobby ? [MUSIC_DIR + audioFile(lobby)] : []), ...laterAmb, ...Object.keys(music).filter((k) => !k.startsWith("_") && !EARLY_MUSIC.includes(k) && k !== "lobby").map((k) => musicFile(music[k])).filter(Boolean).map((f) => MUSIC_DIR + audioFile(f))];
  let done = 0;
  onFile(0, files.size);
  await Promise.all([...files].map((url) => grab(url).then(() => onFile(++done, files.size))));
  return files.size;
}
