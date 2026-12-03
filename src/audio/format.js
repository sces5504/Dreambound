// 音檔格式：清單（sounds.json／music.json）寫 .ogg（Opus）；瀏覽器不能播 Opus 時（舊版 Safari）自動改讀同名的 .m4a（AAC）。
// 兩種檔案都由 tools/audio/process.mjs 產生、promote.mjs 一起複製。呼叫者：sfx.js、music.js、prefetch.js。

let opus = null;
function canOpus() {
  if (opus == null) {
    try { opus = typeof Audio !== "undefined" && !!new Audio().canPlayType('audio/ogg; codecs="opus"'); } catch { opus = false; }
    if (typeof Audio === "undefined") opus = true; // Node 測試：照清單原樣
  }
  return opus;
}

/** 清單裡的檔名 → 這個瀏覽器要讀的檔名。 */
export const audioFile = (file) => (canOpus() || !/\.ogg$/i.test(file) ? file : file.replace(/\.ogg$/i, ".m4a"));
