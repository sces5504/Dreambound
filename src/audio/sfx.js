// 聲音引擎（純顯示層）：讀音檔（assets/audio/sounds.json）、模擬事件 → 對照表（event_sounds.js）→ 混音器（mixer.js）播放、
// 介面音（ui）、區域環境音（update，只在房間裡）、按住分解的循環聲、背景音樂（music.js，音量獨立）。
// 不影響遊戲：只讀事件與 world、不用遊戲亂數、出錯一律吞掉；音檔讀不到＝那個聲音安靜（規格允許）。?mute=1＝完全不發聲。
// 瀏覽器規定點過頁面才能發聲：main.js 讀取畫面結束時 prepare()（先解碼），玩家點一下 unlock()（src/ui/loading_screen.js 會等這一下）。
// 呼叫者：src/main.js（handleEvents、update、dismantleHold、playMusic、音量）、src/ui/*（ui）。

import { cachedFetch } from "./prefetch.js";
import { createMusic, zoneKey } from "./music.js";
import { audioFile } from "./format.js";
import { soundsFor, makeQuery } from "./event_sounds.js";
import { createMixer } from "./mixer.js";
import { createBossWatcher } from "./boss_moves.js";

const SAMPLE_DIR = "assets/audio/";
/** 介面音：audio.ui(kind) → 音效鍵與音量（固定一個檔案、不變音高，使用者 2026-12-03）。 */
const UI_SOUNDS = {
  hover: ["ui_hover", 0.3], click: ["ui_click", 0.45], open: ["ui_open", 0.45], close: ["ui_close", 0.45],
  equip: ["ui_equip", 0.5], deny: ["ui_deny", 0.5], start: ["ui_start", 0.6], claim: ["ui_claim", 0.6],
};
export const UI_KEYS = Object.values(UI_SOUNDS).map(([k]) => k);
/** 不經過事件對照表、由引擎自己播的鍵：按住分解、首領招式的起手／出手（tests/audio_slots 檢查 sounds.json 都有）。 */
export { BOSS_MOVE_KEYS } from "./boss_moves.js";
const AMBIENCE_GAIN = 0.22; // 環境音很小聲（使用者：開遊戲不要有吵雜的背景聲；標題／大廳沒有環境音）

export function createAudio() {
  let ctx = null, master = null, mixer = null;
  let volume = 0.55;
  let musicVolume = 0.5, musicBus = null, music = null, wantedMusic = null;
  const samples = new Map(); // 音效鍵 → [AudioBuffer]
  const loopPoints = new Map(); // 循環音的鍵 → { start, end }（秒）
  let samplesReady = false;
  let meter = null;
  const lastPlay = new Map(); // 節流鍵 → 上次播放（毫秒，顯示層時鐘）

  const lazyFiles = new Map(); // 環境音的鍵 → 檔名（用到才解碼）

  async function decodeInto(key, file) {
    try {
      const res = await cachedFetch(SAMPLE_DIR + audioFile(file));
      if (!res.ok) throw new Error(res.status);
      const buf = await ctx.decodeAudioData(await res.arrayBuffer());
      if (!samples.has(key)) samples.set(key, []);
      samples.get(key).push(buf);
    } catch (err) { console.warn(`音檔 ${file} 讀取失敗，這個聲音改為安靜`, err); }
  }

  async function loadSamples() {
    let map;
    try { map = await (await cachedFetch(SAMPLE_DIR + "sounds.json")).json(); } catch { return; }
    const jobs = [];
    for (const [key, value] of Object.entries(map)) {
      if (key.startsWith("_")) continue;
      for (const e of [value].flat()) {
        const file = typeof e === "string" ? e : e?.file;
        if (!file) continue;
        if (typeof e === "object") loopPoints.set(key, { start: Number(e.loopStart) || 0, end: Number(e.loopEnd) || 0 });
        if (key.startsWith("amb_")) { lazyFiles.set(key, file); continue; } // 環境音一次只用一個：進到那一區才解碼（省記憶體）
        jobs.push(decodeInto(key, file));
      }
    }
    await Promise.all(jobs);
    samplesReady = true;
  }

  function ensure() {
    if (ctx) return true;
    try { ctx = new AudioContext(); } catch { return false; }
    master = ctx.createGain();
    master.gain.value = volume;
    const limiter = ctx.createDynamicsCompressor(); // 保險：很多聲音疊在一起時不爆音
    limiter.threshold.value = -6; limiter.knee.value = 6; limiter.ratio.value = 8; limiter.attack.value = 0.003; limiter.release.value = 0.15;
    master.connect(limiter).connect(ctx.destination);
    meter = ctx.createAnalyser(); meter.fftSize = 2048; limiter.connect(meter);
    mixer = createMixer(ctx, master);
    loadSamples();
    musicBus = ctx.createGain();
    musicBus.gain.value = musicVolume;
    musicBus.connect(ctx.destination);
    music = createMusic(ctx, musicBus, { fetchImpl: cachedFetch });
    if (wantedMusic) music.play(wantedMusic);
    // 分頁切到背景：暫停聲音（回來不補播積欠的事件）；不影響模擬（房主的模擬由 host_clock 照跑）
    document.addEventListener?.("visibilitychange", () => { if (!ctx) return; if (document.hidden) ctx.suspend(); else if (unlocked) ctx.resume(); });
    return true;
  }
  let unlocked = false;

  const memo = { content: new Map(), areaSource: new Map() }; // 敵人 id → contentId（被打死的那一下仍知道牠的肉質）；範圍 id → 出手者（首領招式的命中聲）
  const bossWatch = createBossWatcher(); // 首領招式的起手／出手聲（每幀看 e.action）
  let memoWorld = null;
  const warned = new Set();
  const warnOnce = (where, err) => { if (!warned.has(where)) { warned.add(where); console.warn(`聲音（${where}）出錯，不影響遊戲`, err); } }; // 每幀的掛點：出錯只警告一次

  const throttled = (key, ms) => {
    if (!key) return false;
    const now = performance.now();
    if (now - (lastPlay.get(key) ?? -1e9) < ms) return true;
    lastPlay.set(key, now);
    return false;
  };

  /** 播一個音效鍵。opts：gain、prio、pan（-1..1）、loop。沒有音檔或靜音時回傳 null。 */
  function play(key, { gain = 0.6, prio = 50, pan = 0, loop = false } = {}) {
    if (!ctx || volume <= 0) return null; // 靜音：不建立任何音源
    const list = samples.get(key);
    if (!list?.length) return null;
    const buffer = list[Math.floor(Math.random() * list.length)];
    const rate = list.length > 1 && !loop ? 1 + (Math.random() * 2 - 1) * 0.035 : 1; // 只有多個變化的戰鬥聲才微調音高
    const lp = loop ? loopPoints.get(key) : null;
    return mixer.play(buffer, { gain, prio, pan, rate, loop, loopStart: lp?.start, loopEnd: lp?.end });
  }

  /** 世界座標 → 左右與遠近（聽的人＝本機英雄）。 */
  function spatial(at, world) {
    const l = world?.hero;
    if (!at || !l) return { pan: 0, att: 1 };
    const dx = at.x - l.x, dy = at.y - l.y, d = Math.hypot(dx, dy);
    return { pan: Math.max(-0.7, Math.min(0.7, dx / 14)), att: d < 8 ? 1 : Math.max(0.3, 1 - (d - 8) / 16) };
  }

  // 區域環境音：只在遊戲的房間裡、一次一個；換區淡入淡出，同區換房不重建
  let amb = null; // { key, voice }
  let ambWanted = null;
  function setAmbience(key) {
    if (ambWanted === key) return;
    ambWanted = key;
    if (amb) {
      const old = amb.key;
      amb.voice?.fadeOut(1.5);
      setTimeout(() => { if (ambWanted !== old && lazyFiles.has(old)) samples.delete(old); }, 2500); // 換區：舊的環境音淡出後放掉
    }
    amb = null;
    if (!key) return;
    const ready = samples.has(key) || !lazyFiles.has(key) ? Promise.resolve() : decodeInto(key, lazyFiles.get(key));
    ready.then(() => {
      if (ambWanted !== key || amb) return; // 解碼時又換了
      const voice = play(key, { gain: 0, prio: 10, loop: true });
      if (!voice) { ambWanted = null; return; } // 播不出來（例：音量 0）：下一幀再試
      voice.fadeTo(AMBIENCE_GAIN, 1.5);
      amb = { key, voice };
    }).catch(() => {});
  }

  // 按住分解（G）：循環聲，放開／完成就收
  let holdVoice = null;
  function setHold(p) {
    if (!ctx || ctx.state !== "running") return;
    if (p > 0 && !holdVoice) holdVoice = play("dismantle_hold", { gain: 0.5, prio: 60, loop: true });
    if (holdVoice && p > 0) holdVoice.setRate(0.9 + 0.25 * p); // 越按越高
    if (holdVoice && p <= 0) { holdVoice.fadeOut(0.08); holdVoice = null; }
  }

  return {
    unlock: () => { ensure(); unlocked = true; ctx?.resume(); },
    /** 讀取畫面結束時呼叫：先建好音訊並解碼（瀏覽器還不准發聲時 ctx 是 suspended，玩家點一下 unlock 才出聲）。 */
    prepare: () => { ensure(); },
    /** 每幀（main.js syncUi；唯讀）：環境音只在遊戲房間、沒暫停時；其他畫面安靜。 */
    update({ view, session, world, paused } = {}) {
      try {
        if (!ctx || ctx.state !== "running" || !samplesReady) return;
        const inRoom = view === "game" && session?.view === "room" && session?.run;
        setAmbience(inRoom && !paused ? `amb_${zoneKey(session.run.zoneId)}` : null);
        if (inRoom && !paused && world) for (const s of bossWatch.scan(world)) { // 首領招式的起手與出手（src/audio/boss_moves.js）
          if (s.th && throttled(s.th[0], s.th[1])) continue;
          const { pan, att } = spatial(s.at, world);
          play(s.key, { gain: s.gain * att, prio: s.prio, pan });
        }
      } catch (err) { warnOnce("update", err); }
    },
    dismantleHold: (p) => { try { setHold(p); } catch (err) { warnOnce("hold", err); } },
    /** 模擬事件 → 聲音（對照表 src/audio/event_sounds.js）。world：事件所在的房間（唯讀）。 */
    handleEvents(events, world = null) {
      if (!ctx || ctx.state !== "running" || !events?.length) return;
      let q;
      try {
        if (world !== memoWorld) { memoWorld = world; memo.content.clear(); memo.areaSource.clear(); }
        for (const e of world?.entities ?? []) {
          if (e.team === "enemy" && e.contentId) memo.content.set(e.id, e.contentId);
          else if (e.type === "area" && e.sourceId) memo.areaSource.set(e.id, e.sourceId);
        }
        for (const ev of events) if (ev.kind === "telegraph" && ev.sourceId) memo.areaSource.set(ev.areaId, ev.sourceId);
        if (memo.content.size > 600) memo.content.clear(); // 很長的房間：清掉重記
        if (memo.areaSource.size > 600) memo.areaSource.clear();
        q = makeQuery(world, memo);
      } catch { return; }
      for (const ev of events) {
        try {
          for (const s of soundsFor(ev, q)) {
            if (s.th && throttled(s.th[0], s.th[1])) continue;
            const { pan, att } = spatial(s.at, world);
            play(s.key, { gain: s.gain * att, prio: s.prio, pan });
          }
        } catch (err) { console.warn("音效處理失敗（不影響遊戲）", ev?.kind, err); }
      }
    },
    ui: (kind) => {
      try {
        if (!ensure()) return;
        const u = UI_SOUNDS[kind];
        if (!u) return;
        if (kind === "hover" && throttled("hover", 60)) return;
        play(u[0], { gain: u[1], prio: 70 });
      } catch { /* 介面音失敗不影響操作 */ }
    },
    setVolume(v) { volume = v; if (master) master.gain.value = v; if (v <= 0) { setAmbience(null); mixer?.stopAll(); } },
    setMusicVolume(v) { musicVolume = v; if (musicBus) musicBus.gain.value = v; },
    playMusic(slot) { try { wantedMusic = slot ?? null; music?.play(wantedMusic); } catch (err) { warnOnce("music", err); } },
    get musicState() { return { slot: wantedMusic, file: music?.file ?? null, volume: musicVolume }; },
    get state() { return ctx?.state ?? "not-started"; },
    peak() {
      if (!meter) return 0;
      const d = new Float32Array(meter.fftSize);
      meter.getFloatTimeDomainData(d);
      return d.reduce((m, v) => Math.max(m, Math.abs(v)), 0);
    },
    get sampleKeys() { return [...samples.keys()]; },
    /** 除錯：目前同時在響的聲音數、環境音。 */
    get voices() { return { active: mixer?.active ?? 0, ambience: amb?.key ?? null }; },
  };
}
