// 背景音樂（可替換音檔槽）：assets/audio/music.json 寫「槽位 → 檔名」，檔案放 assets/audio/music/。說明與槽位表：assets/audio/README.md。
// 沒填的槽＝安靜（不發任何請求、不報錯）；填了但讀不到＝警告一次後安靜。循環播放、換曲淡入淡出（crossfade）、音樂音量獨立於音效。
// pickMusicSlot：依畫面／區域／首領／結算決定現在該放哪個槽（純函式，Node 測試可用）；musicSlotChain：槽沒填時往哪裡退。
// 呼叫者：src/audio/sfx.js（AudioContext 建好後 createMusic）、src/main.js（每幀 audio.playMusic(pickMusicSlot(...))）。

export const MUSIC_MANIFEST = "assets/audio/music.json";
export const MUSIC_DIR = "assets/audio/music/";
/** 最終首領所在的區域（樞光庭：三誓斷界者）。這一區的首領房放 boss_final。 */
export const FINAL_ZONE = "zone.pivotlight";
import { audioFile } from "./format.js";

const DEFAULT_FADE = 1.5; // 秒

/** 區域 id → 槽名用的短名（zone.duskhusk → duskhusk）。 */
export const zoneKey = (zoneId) => String(zoneId ?? "").replace(/^zone\./, "");

/**
 * 全部槽位（README 與 music.json 用同一份；tests/audio_slots.test.mjs 檢查兩邊一致）。
 * zoneIds：content.all("zone") 的 id（每個區域一首一般曲＋一首首領曲）。
 */
export function musicSlots(zoneIds) {
  const zones = zoneIds.map(zoneKey);
  return [
    "title", "lobby",
    "zone_default", ...zones.map((z) => `zone_${z}`),
    "boss", ...zones.filter((z) => z !== zoneKey(FINAL_ZONE)).map((z) => `boss_${z}`), "boss_final", // 最終區的首領曲就是 boss_final
    "victory", "defeat",
  ];
}

/** 槽沒填時的退回順序（第一個有填的就放）。 */
export function musicSlotChain(slot) {
  if (!slot) return [];
  if (slot.startsWith("boss_")) return [slot, "boss"];
  if (slot.startsWith("zone_") && slot !== "zone_default") return [slot, "zone_default"];
  return [slot];
}

/**
 * 現在該放哪個槽。state：{ view（main.js 的介面狀態）, session }。
 * 標題 title；大廳／圖鑑 lobby；地圖與一般房間＝該區 zone_<區>；首領房（首領還活著、或首領房還沒清）boss_<區>，最終區 boss_final；結算 victory／defeat。
 */
export function pickMusicSlot({ view, session }) {
  if (view === "title") return "title";
  if (view === "lobby" || view === "codex" || view === "preview" || view === "profile") return "lobby";
  if (view !== "game" || !session?.run) return null;
  const run = session.run;
  if (session.view === "results") return run.result?.outcome === "victory" ? "victory" : "defeat";
  const zone = zoneKey(run.zoneId);
  if (session.view === "room" && session.world) {
    const w = session.world;
    const bossNode = run.map?.nodes?.[run.currentNode]?.type === "boss" && !w.flags?.cleared;
    const bossAlive = w.entities?.some((e) => e.boss && e.alive);
    if (bossNode || bossAlive) return run.zoneId === FINAL_ZONE ? "boss_final" : `boss_${zone}`;
  }
  return `zone_${zone}`;
}

/** music.json 的一格：字串（檔名）或 { file, volume?, loopStart?, loopEnd? }；空字串／沒有 file＝沒填。 */
export function musicEntry(manifest, slot) {
  const v = manifest?.[slot];
  if (!v) return null;
  const e = typeof v === "string" ? { file: v } : v;
  return typeof e.file === "string" && e.file.trim() ? { volume: 1, ...e, file: e.file.trim() } : null;
}

/** 依退回順序找第一個有填的槽：{ slot, entry } 或 null。 */
export function resolveMusic(manifest, slot) {
  for (const s of musicSlotChain(slot)) { const entry = musicEntry(manifest, s); if (entry) return { slot: s, entry }; }
  return null;
}

/**
 * 音樂播放器。ctx＝AudioContext，destination＝音樂音量節點（sfx.js 建，不經過音效的 master）。
 * fetchImpl：測試可換掉（預設 globalThis.fetch）。
 */
export function createMusic(ctx, destination, { fetchImpl = (...a) => globalThis.fetch(...a), log = console } = {}) {
  let manifest = null; // 讀到前是 null；讀不到就是 {}
  const manifestReady = fetchImpl(MUSIC_MANIFEST).then((r) => (r.ok ? r.json() : {})).catch(() => ({})).then((m) => { manifest = m && typeof m === "object" ? m : {}; });
  const buffers = new Map(); // 檔名 → Promise<AudioBuffer|null>
  const warned = new Set();
  let wanted = null; // 最後要求的槽
  let current = null; // { file, src, gain }
  const fade = () => Math.max(0, Number(manifest?._crossfadeSeconds ?? DEFAULT_FADE) || 0);

  function load(file) {
    if (!buffers.has(file)) {
      buffers.set(file, fetchImpl(MUSIC_DIR + audioFile(file))
        .then((r) => { if (!r.ok) throw new Error(`HTTP ${r.status}`); return r.arrayBuffer(); })
        .then((data) => ctx.decodeAudioData(data))
        .catch((err) => { if (!warned.has(file)) { warned.add(file); log.warn?.(`音樂 ${MUSIC_DIR}${file} 讀取失敗，這首改為安靜`, err); } return null; }));
    }
    return buffers.get(file);
  }

  function fadeOut(track) {
    if (!track) return;
    const t = ctx.currentTime, f = fade();
    track.gain.gain.cancelScheduledValues(t);
    track.gain.gain.setValueAtTime(track.gain.gain.value, t);
    track.gain.gain.linearRampToValueAtTime(0, t + f);
    try { track.src.stop(t + f + 0.05); } catch { /* 已停 */ }
  }

  function start(file, entry, buffer) {
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.loop = true;
    if (entry.loopStart != null) src.loopStart = Number(entry.loopStart) || 0;
    if (entry.loopEnd != null) src.loopEnd = Number(entry.loopEnd) || 0;
    const gain = ctx.createGain();
    const t = ctx.currentTime, vol = Math.max(0, Math.min(1, Number(entry.volume) || 0));
    gain.gain.setValueAtTime(0, t);
    gain.gain.linearRampToValueAtTime(vol, t + Math.max(0.05, fade()));
    src.connect(gain).connect(destination);
    src.start();
    fadeOut(current);
    const outgoing = current?.file;
    current = { file, src, gain };
    for (const f of [...buffers.keys()]) if (f !== file && f !== outgoing) buffers.delete(f); // 只留現在與淡出中的兩首解碼後的資料（一首約 20 MB；原始位元組還在下載快取裡）
  }

  async function apply(slot) {
    await manifestReady;
    if (slot !== wanted) return; // 等的時候又換了
    const hit = resolveMusic(manifest, slot);
    if (!hit) { fadeOut(current); current = null; return; } // 沒填＝安靜
    if (current?.file === hit.entry.file) return; // 同一首（例：地圖 → 同區房間）繼續放，不重頭
    const buffer = await load(hit.entry.file);
    if (slot !== wanted || current?.file === hit.entry.file) return; // 換了，或另一個等待中的切換已經開始放
    if (!buffer) { fadeOut(current); current = null; return; }
    start(hit.entry.file, hit.entry, buffer);
  }

  return {
    /** 要求放某個槽（每幀呼叫也可以：同一槽不做事）。null＝停。 */
    play(slot) {
      if (slot === wanted) return;
      wanted = slot ?? null;
      apply(wanted).catch((err) => log.warn?.("音樂切換失敗", err));
    },
    get slot() { return wanted; },
    get file() { return current?.file ?? null; },
    /** 等到最後一次 play 處理完（測試用）。 */
    settle: () => apply(wanted),
  };
}
