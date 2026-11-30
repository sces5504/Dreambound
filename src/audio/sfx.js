// 程式音效（WebAudio 合成，不載入音檔）：揮刀、命中、暴擊、爆炸、格擋、受傷、預警、環境音。
// 由模擬事件驅動（handleEvents）。純顯示層。第一次點擊／按鍵後才能啟動（瀏覽器規定）。
// 可替換音檔：assets/audio/sounds.json（音效鍵 → 檔名）；背景音樂槽在 src/audio/music.js（assets/audio/music.json），音量與音效分開。

import { cachedFetch } from "./prefetch.js";
import { createMusic } from "./music.js";

const SAMPLE_DIR = "assets/audio/";

export function createAudio() {
  let ctx = null, master = null, verb = null, ambience = null;
  let volume = 0.55;
  let musicVolume = 0.5, musicBus = null, music = null, wantedMusic = null; // 背景音樂（music.js）：自己的音量節點，不經過音效的 master
  const lastPlay = new Map();
  const samples = new Map(); // 音效鍵 → [AudioBuffer]（assets/audio/sounds.json 有填的才載入）
  let meter = null; // 音量表（除錯用）

  /** 讀取可替換的音檔；失敗就維持合成音效。 */
  async function loadSamples() {
    let map;
    try { map = await (await cachedFetch(SAMPLE_DIR + "sounds.json")).json(); } catch { return; } // 讀取畫面已預先下載（src/audio/prefetch.js）
    for (const [key, value] of Object.entries(map)) {
      const files = (Array.isArray(value) ? value : [value]).filter((f) => f && !key.startsWith("_"));
      for (const file of files) {
        try {
          const res = await cachedFetch(SAMPLE_DIR + file);
          if (!res.ok) throw new Error(res.status);
          const buf = await ctx.decodeAudioData(await res.arrayBuffer());
          if (!samples.has(key)) samples.set(key, []);
          samples.get(key).push(buf);
        } catch (err) { console.warn(`音檔 ${file} 讀取失敗，改用合成音效`, err); }
      }
    }
    if (samples.has("ambience_loop")) { ambience?.pad.disconnect(); sample("ambience_loop", { loop: true, gain: 0.35, jitter: 0 }); }
  }

  /** 播放音檔；這個鍵沒有音檔時回傳 false（呼叫端改用合成音效）。 */
  function sample(key, { gain = 0.8, jitter = 0.06, loop = false } = {}) {
    const list = samples.get(key);
    if (!list?.length) return false;
    const src = ctx.createBufferSource();
    src.buffer = list[Math.floor(Math.random() * list.length)];
    src.loop = loop;
    src.playbackRate.value = 1 + (Math.random() * 2 - 1) * jitter;
    const g = ctx.createGain();
    g.gain.value = gain;
    src.connect(g);
    out(g, loop ? 0 : 0.15);
    src.start();
    return { src, g }; // 真值（呼叫端多半只看有沒有播）；循環音效要停時用 src／g
  }

  function ensure() {
    if (ctx) return true;
    try {
      ctx = new AudioContext();
    } catch { return false; }
    master = ctx.createGain();
    master.gain.value = volume;
    // 簡易殘響（雜訊衝擊響應）
    verb = ctx.createConvolver();
    const len = ctx.sampleRate * 1.6;
    const ir = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = ir.getChannelData(ch);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3);
    }
    verb.buffer = ir;
    const verbGain = ctx.createGain();
    verbGain.gain.value = 0.22;
    verb.connect(verbGain).connect(master);
    const comp = ctx.createDynamicsCompressor();
    master.connect(comp).connect(ctx.destination);
    // 音量表（除錯用：確認真的有聲音輸出）
    meter = ctx.createAnalyser();
    meter.fftSize = 2048;
    comp.connect(meter);
    startAmbience();
    loadSamples();
    musicBus = ctx.createGain();
    musicBus.gain.value = musicVolume;
    musicBus.connect(ctx.destination);
    music = createMusic(ctx, musicBus, { fetchImpl: cachedFetch }); // 音樂檔也從預先下載的快取讀
    if (wantedMusic) music.play(wantedMusic); // 啟動前就要求過的槽
    return true;
  }

  const noiseBuffer = () => {
    const b = ctx.createBuffer(1, ctx.sampleRate * 0.6, ctx.sampleRate);
    const d = b.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    return b;
  };
  let noise = null;

  function out(gainNode, wet = 0.3) {
    gainNode.connect(master);
    if (wet > 0) {
      const w = ctx.createGain();
      w.gain.value = wet;
      gainNode.connect(w).connect(verb);
    }
  }

  /** 濾波雜訊爆發（揮刀、爆炸、塵土）。 */
  function burst({ dur = 0.15, freq = 2000, q = 1, type = "bandpass", gain = 0.5, sweepTo = null, wet = 0.2, delay = 0 }) {
    noise = noise ?? noiseBuffer();
    const t = ctx.currentTime + delay;
    const src = ctx.createBufferSource();
    src.buffer = noise;
    const f = ctx.createBiquadFilter();
    f.type = type; f.frequency.setValueAtTime(freq, t); f.Q.value = q;
    if (sweepTo) f.frequency.exponentialRampToValueAtTime(sweepTo, t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + 0.005);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f).connect(g);
    out(g, wet);
    src.start(t, Math.random() * 0.3, dur + 0.05);
  }

  /** 音調（命中的「咚」、暴擊的金屬聲、預警的低鳴）。 */
  function tone({ freq = 200, to = null, dur = 0.12, type = "sine", gain = 0.4, wet = 0.2, delay = 0 }) {
    const t = ctx.currentTime + delay;
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (to) o.frequency.exponentialRampToValueAtTime(to, t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g);
    out(g, wet);
    o.start(t);
    o.stop(t + dur + 0.05);
  }

  const throttle = (key, ms) => {
    const now = performance.now();
    if (now - (lastPlay.get(key) ?? 0) < ms) return false;
    lastPlay.set(key, now);
    return true;
  };

  function startAmbience() {
    // 森林底噪：低通雜訊＋緩慢起伏；偶爾的鳥鳴
    noise = noise ?? noiseBuffer();
    const src = ctx.createBufferSource();
    src.buffer = noise; src.loop = true;
    const f = ctx.createBiquadFilter(); f.type = "lowpass"; f.frequency.value = 420;
    const g = ctx.createGain(); g.gain.value = 0.05;
    const lfo = ctx.createOscillator(); lfo.frequency.value = 0.07;
    const lfoGain = ctx.createGain(); lfoGain.gain.value = 0.025;
    lfo.connect(lfoGain).connect(g.gain);
    src.connect(f).connect(g).connect(master);
    src.start(); lfo.start();
    // 低音氛圍和弦
    const pad = ctx.createGain(); pad.gain.value = 0.02;
    for (const fr of [55, 82.4, 110, 164.8]) {
      const o = ctx.createOscillator(); o.type = "triangle"; o.frequency.value = fr; o.detune.value = (Math.random() - 0.5) * 12;
      o.connect(pad); o.start();
    }
    const padF = ctx.createBiquadFilter(); padF.type = "lowpass"; padF.frequency.value = 600;
    pad.connect(padF).connect(master);
    ambience = { pad };
    const chirp = () => {
      if (!ctx) return;
      if (Math.random() < 0.6) {
        const base = 2200 + Math.random() * 1500;
        for (let i = 0; i < 2 + Math.floor(Math.random() * 3); i++) tone({ freq: base, to: base * 1.3, dur: 0.06, type: "sine", gain: 0.025, wet: 0.6, delay: i * 0.09 });
      }
      setTimeout(chirp, 3000 + Math.random() * 6000);
    };
    setTimeout(chirp, 2500);
  }

  const handlers = {
    swing: (ev) => {
      if (sample(ev.heavy ? "swing_heavy" : "swing", { gain: 0.6 })) return;
      burst({ dur: ev.heavy ? 0.22 : 0.13, freq: ev.heavy ? 1400 : 2600, sweepTo: ev.heavy ? 500 : 900, q: 0.9, gain: ev.heavy ? 0.42 : 0.3, wet: 0.1 });
    },
    hit: (ev) => {
      if (ev.targetTeam === "hero" && ev.targetType !== "summon") { // 召喚物被打不算英雄受傷
        if (sample("hit_hero")) return;
        tone({ freq: 140, to: 60, dur: 0.25, type: "square", gain: 0.25 });
        burst({ dur: 0.18, freq: 800, gain: 0.4, type: "lowpass" });
        return;
      }
      if (!throttle("hit", 25)) return;
      if (ev.crit && sample("crit")) return;
      if (sample("hit", { gain: ev.heavy ? 1 : 0.75 })) return;
      tone({ freq: ev.heavy ? 120 : 180, to: 50, dur: ev.heavy ? 0.22 : 0.12, type: "sine", gain: ev.heavy ? 0.6 : 0.42, wet: 0.1 });
      burst({ dur: 0.08, freq: ev.dmgType === "magic" ? 4200 : 1800, q: 1.4, gain: 0.35, wet: 0.1 });
      if (ev.crit) {
        tone({ freq: 1760, to: 1500, dur: 0.35, type: "triangle", gain: 0.12, wet: 0.5 });
        tone({ freq: 2637, dur: 0.25, type: "sine", gain: 0.08, wet: 0.5, delay: 0.02 });
      }
    },
    death: (ev) => {
      if (ev.boss && sample("boss_death", { gain: 1, jitter: 0 })) return;
      if (!ev.boss && sample("death", { gain: 0.6 })) return;
      if (ev.boss) {
        tone({ freq: 70, to: 25, dur: 2.2, type: "sawtooth", gain: 0.35, wet: 0.6 });
        burst({ dur: 1.8, freq: 600, sweepTo: 80, type: "lowpass", gain: 0.8, wet: 0.6 });
        return;
      }
      burst({ dur: 0.35, freq: 900, sweepTo: 200, type: "lowpass", gain: 0.35, wet: 0.3 });
      tone({ freq: 300, to: 90, dur: 0.3, type: "triangle", gain: 0.15 });
    },
    telegraph: (ev) => {
      if (!throttle("tele", 90)) return;
      if (ev.style === "boss") tone({ freq: 90, to: 140, dur: 0.35, type: "sawtooth", gain: 0.08, wet: 0.4 });
      else if (ev.style === "heavy") tone({ freq: 110, to: 160, dur: 0.3, type: "sawtooth", gain: 0.07, wet: 0.3 });
      else if (ev.style !== "hero") tone({ freq: 520, to: 700, dur: 0.08, type: "square", gain: 0.03 });
    },
    "area.hit": (ev) => {
      if (ev.team === "hero") {
        if (ev.tag === "resolve") { burst({ dur: 0.6, freq: 3000, sweepTo: 300, gain: 0.5, wet: 0.5 }); tone({ freq: 220, to: 880, dur: 0.4, type: "triangle", gain: 0.2, wet: 0.5 }); }
        else if (ev.tag === "meteor") burst({ dur: 0.5, freq: 500, sweepTo: 60, type: "lowpass", gain: 0.6, wet: 0.4 });
        else if (throttle("echo", 40)) burst({ dur: 0.1, freq: 3500, gain: 0.16 });
        return;
      }
      if (ev.style === "boss" || ev.style === "heavy") {
        if (!throttle("slam", 35)) return;
        if (sample("slam", { gain: ev.shape.kind === "circle" && ev.shape.r >= 3 ? 1 : 0.5 })) return;
        const big = ev.shape.kind === "circle" && ev.shape.r >= 3;
        burst({ dur: big ? 0.7 : 0.3, freq: big ? 400 : 700, sweepTo: 60, type: "lowpass", gain: big ? 0.8 : 0.35, wet: 0.4 });
        tone({ freq: big ? 60 : 90, to: 30, dur: big ? 0.6 : 0.25, type: "sine", gain: big ? 0.6 : 0.3, wet: 0.3 });
      }
    },
    "shrine.appear": () => { if (sample("shrine")) return; for (const [i, f] of [523, 659, 784].entries()) tone({ freq: f, dur: 0.5, type: "sine", gain: 0.06, wet: 0.7, delay: i * 0.08 }); },
    "shrine.use": () => { tone({ freq: 220, to: 880, dur: 0.5, type: "triangle", gain: 0.1, wet: 0.6 }); burst({ dur: 0.5, freq: 2000, sweepTo: 6000, gain: 0.12, wet: 0.6 }); },
    "item.drop": () => tone({ freq: 1320, to: 1760, dur: 0.18, type: "sine", gain: 0.08, wet: 0.5 }),
    "item.pickup": (ev) => { if (sample("pickup")) return; for (const [i, f] of (ev.merged ? [659, 988, 1319] : [784, 1175]).entries()) tone({ freq: f, dur: 0.22, type: "triangle", gain: 0.08, wet: 0.4, delay: i * 0.05 }); },
    // 分解：破碎音效（音檔槽 dismantle_break；沒填就用合成的碎晶聲）
    "item.dismantle": () => {
      if (sample("dismantle_break", { jitter: 0.04 })) return;
      burst({ dur: 0.22, freq: 5200, q: 0.8, type: "highpass", gain: 0.3, wet: 0.35 });
      burst({ dur: 0.35, freq: 900, sweepTo: 200, type: "lowpass", gain: 0.2, wet: 0.3 });
      for (const [i, f] of [2637, 3520, 2093, 3951].entries()) tone({ freq: f, to: f * 0.92, dur: 0.18, type: "triangle", gain: 0.035, wet: 0.5, delay: 0.02 + i * 0.035 });
    },
    // 技能統一音效：依階段與形狀（新技能自動有聲音）
    "skill.fx": (ev) => {
      if (ev.phase === "strike" && !ev.quiet) {
        if (!throttle("skfx", 45)) return;
        if (ev.shape.kind === "circle" && ev.shape.r >= 2.5) { burst({ dur: 0.45, freq: 700, sweepTo: 90, type: "lowpass", gain: 0.4, wet: 0.4 }); tone({ freq: 90, to: 45, dur: 0.3, type: "sine", gain: 0.3 }); }
        else burst({ dur: 0.18, freq: 3200, sweepTo: 900, q: 1.1, gain: 0.22, wet: 0.2 });
      } else if (ev.phase === "cast" || ev.phase === "release") {
        if (throttle("skcast", 60)) burst({ dur: 0.15, freq: 1500, sweepTo: 4000, gain: 0.14, wet: 0.2 });
      } else if (ev.phase === "buff") {
        tone({ freq: 220, to: 660, dur: 0.5, type: "triangle", gain: 0.1, wet: 0.6 });
      } else if (ev.phase === "charge") {
        tone({ freq: 180, to: 520, dur: 0.9, type: "sawtooth", gain: 0.04, wet: 0.5 });
      } else if (ev.phase === "blink") {
        burst({ dur: 0.25, freq: 5000, sweepTo: 800, gain: 0.15, wet: 0.4 });
      }
    },
    shot: (ev) => { if (!throttle("shot", 30)) return; if (sample("shot")) return; burst({ dur: ev.crit ? 0.14 : 0.08, freq: ev.style === "iceShard" ? 6000 : 2500, sweepTo: 600, q: 0.8, gain: ev.crit ? 0.32 : 0.2, wet: 0.1 }); },
    "hero.levelUp": () => { if (sample("levelup")) return; for (const [i, f] of [523, 659, 784, 1047].entries()) tone({ freq: f, dur: 0.45, type: "triangle", gain: 0.08, wet: 0.6, delay: i * 0.07 }); },
    "orb.pickup": () => tone({ freq: 660, to: 990, dur: 0.2, type: "sine", gain: 0.07, wet: 0.5 }),
    "exp.gain": () => { if (throttle("exp", 80)) tone({ freq: 1760, dur: 0.05, type: "sine", gain: 0.02, wet: 0.4 }); },
    "loadout.denied": () => tone({ freq: 180, to: 140, dur: 0.15, type: "square", gain: 0.05 }),
    "loadout.change": () => tone({ freq: 880, to: 1320, dur: 0.12, type: "triangle", gain: 0.06, wet: 0.3 }),
    "campfire.rest": () => { for (const [i, f] of [392, 494, 587].entries()) tone({ freq: f, dur: 0.6, type: "sine", gain: 0.07, wet: 0.7, delay: i * 0.12 }); },
    "skill.strike": (ev) => {
      if (!throttle("strike", 40)) return;
      if (ev.shape.kind === "circle") { burst({ dur: 0.45, freq: 600, sweepTo: 80, type: "lowpass", gain: 0.45, wet: 0.4 }); tone({ freq: 80, to: 40, dur: 0.35, type: "sine", gain: 0.35 }); }
      else burst({ dur: 0.2, freq: 3000, sweepTo: 900, q: 1.1, gain: 0.25, wet: 0.2 });
    },
    "bomb.explode": () => { if (throttle("bomb", 50)) burst({ dur: 0.3, freq: 700, sweepTo: 120, type: "lowpass", gain: 0.35, wet: 0.3 }); },
    "spin.tick": () => { if (throttle("spin", 60)) burst({ dur: 0.1, freq: 3200, sweepTo: 1800, q: 1.4, gain: 0.14 }); },
    "essence.proc": () => { if (throttle("proc", 120)) tone({ freq: 1320, to: 1980, dur: 0.15, type: "triangle", gain: 0.05, wet: 0.5 }); },
    thrust: () => { if (sample("thrust")) return; burst({ dur: 0.16, freq: 5000, sweepTo: 1500, q: 2, gain: 0.3 }); tone({ freq: 900, to: 400, dur: 0.12, type: "triangle", gain: 0.1 }); },
    cast: (ev) => {
      if (ev.skill === "resolve") { tone({ freq: 110, to: 440, dur: 0.6, type: "sawtooth", gain: 0.12, wet: 0.6 }); burst({ dur: 0.5, freq: 1200, sweepTo: 6000, gain: 0.2, wet: 0.5 }); }
      if (ev.skill === "riposte") tone({ freq: 660, dur: 0.15, type: "triangle", gain: 0.08 });
      if (ev.skill === "lunge") burst({ dur: 0.2, freq: 1500, sweepTo: 4000, gain: 0.22 });
      if (ev.skill === "fleche" || ev.skill === "swiftSlash") burst({ dur: 0.14, freq: 4000, sweepTo: 1500, q: 2, gain: 0.25 });
      if (["frostFan", "frostFang", "glacierStomp"].includes(ev.skill)) { tone({ freq: 1760, to: 2637, dur: 0.18, type: "sine", gain: 0.06, wet: 0.5 }); burst({ dur: 0.2, freq: 6000, gain: 0.12, wet: 0.4 }); }
      if (ev.skill === "inkBolt" || ev.skill === "duskStake" || ev.skill === "crimsonMark") tone({ freq: 220, to: 110, dur: 0.25, type: "sawtooth", gain: 0.06, wet: 0.5 });
      if (ev.skill === "backstep" || ev.skill === "twinBalance" || ev.skill === "wallBreaker") burst({ dur: 0.18, freq: 1200, sweepTo: 2600, gain: 0.2 });
      if (ev.skill === "whirlBlade") burst({ dur: 0.3, freq: 2000, sweepTo: 3500, q: 1.2, gain: 0.18, wet: 0.2 });
    },
    dodge: () => sample("dodge", { gain: 0.5 }) || burst({ dur: 0.18, freq: 1200, sweepTo: 3000, q: 0.7, gain: 0.18, wet: 0.05 }),
    perfectDodge: () => { if (sample("perfect_dodge")) return; tone({ freq: 1320, to: 2640, dur: 0.3, type: "sine", gain: 0.12, wet: 0.7 }); tone({ freq: 660, dur: 0.4, type: "sine", gain: 0.08, wet: 0.7 }); },
    parry: () => {
      if (sample("parry", { gain: 1 })) return;
      tone({ freq: 2200, to: 1800, dur: 0.5, type: "triangle", gain: 0.22, wet: 0.6 });
      tone({ freq: 3300, dur: 0.35, type: "sine", gain: 0.12, wet: 0.6 });
      burst({ dur: 0.12, freq: 6000, gain: 0.4 });
    },
    block: () => { if (throttle("block", 60)) tone({ freq: 1600, dur: 0.15, type: "square", gain: 0.06 }); },
    stagger: () => { burst({ dur: 0.4, freq: 300, sweepTo: 80, type: "lowpass", gain: 0.6 }); tone({ freq: 200, to: 70, dur: 0.4, type: "square", gain: 0.12 }); },
    "vanguard.finish": () => { tone({ freq: 1200, to: 300, dur: 0.4, type: "sawtooth", gain: 0.15, wet: 0.4 }); burst({ dur: 0.3, freq: 2000, gain: 0.4 }); },
    chain: () => { burst({ dur: 0.25, freq: 6000, q: 0.5, gain: 0.25 }); tone({ freq: 3000, to: 500, dur: 0.2, type: "sawtooth", gain: 0.06 }); },
    "projectile.spawn": (ev) => {
      if (!throttle("proj" + ev.style, 50)) return;
      if (ev.style === "spit" && sample("spit", { gain: 0.5 })) return;
      if (ev.style === "spit") burst({ dur: 0.12, freq: 600, sweepTo: 1600, gain: 0.18, type: "bandpass", q: 3 });
      if (ev.style === "bossBolt") tone({ freq: 300, to: 600, dur: 0.15, type: "sine", gain: 0.06 });
      if (ev.style === "blade") tone({ freq: 2400, to: 3200, dur: 0.1, type: "sine", gain: 0.06 });
    },
    spawn: () => { if (throttle("spawn", 80)) burst({ dur: 0.3, freq: 400, sweepTo: 1200, gain: 0.15, wet: 0.3 }); },
    "boss.intro": () => { tone({ freq: 55, to: 45, dur: 2.4, type: "sawtooth", gain: 0.25, wet: 0.7 }); burst({ dur: 2, freq: 200, type: "lowpass", gain: 0.3, wet: 0.7 }); },
    "boss.phase": () => { tone({ freq: 80, to: 40, dur: 1.4, type: "sawtooth", gain: 0.35, wet: 0.7 }); burst({ dur: 1.2, freq: 900, sweepTo: 100, type: "lowpass", gain: 0.6, wet: 0.6 }); },
    "boss.charge": () => tone({ freq: 70, to: 210, dur: 0.8, type: "sawtooth", gain: 0.1, wet: 0.5 }),
    "boss.land": () => { burst({ dur: 0.6, freq: 400, sweepTo: 50, type: "lowpass", gain: 0.8, wet: 0.4 }); },
    "boss.mark": () => tone({ freq: 880, to: 1100, dur: 0.4, type: "square", gain: 0.05 }),
    "enemy.charge": () => tone({ freq: 90, to: 240, dur: 1.2, type: "sawtooth", gain: 0.08, wet: 0.4 }),
    "door.seal": () => { if (sample("door_seal")) return; burst({ dur: 0.5, freq: 300, sweepTo: 900, gain: 0.3, wet: 0.4 }); tone({ freq: 98, dur: 0.6, type: "triangle", gain: 0.15, wet: 0.5 }); },
    "room.clear": () => { if (sample("room_clear", { jitter: 0 })) return; for (const [i, f] of [523, 659, 784, 1046].entries()) tone({ freq: f, dur: 0.5, type: "triangle", gain: 0.07, wet: 0.7, delay: i * 0.08 }); },
    "exit.open": () => tone({ freq: 392, to: 784, dur: 0.6, type: "sine", gain: 0.08, wet: 0.7 }),
    heal: () => { if (throttle("heal", 200)) tone({ freq: 660, to: 990, dur: 0.3, type: "sine", gain: 0.06, wet: 0.6 }); },
    "hero.death": () => { tone({ freq: 220, to: 55, dur: 1.5, type: "sawtooth", gain: 0.2, wet: 0.7 }); },
  };

  // 按住分解（G）時的聲音：音檔槽 dismantle_hold（循環播放）；沒填就用合成的上升音，音高跟著按住進度
  let holdVoice = null;
  function setHold(p) {
    if (!ctx || ctx.state !== "running") return;
    if (p > 0 && !holdVoice) {
      const played = sample("dismantle_hold", { loop: true, gain: 0.7, jitter: 0 });
      if (played) holdVoice = { ...played, synth: false };
      else {
        const g = ctx.createGain(); g.gain.value = 0; g.connect(master);
        const src = ctx.createOscillator(); src.type = "triangle"; src.frequency.value = 260;
        const f = ctx.createBiquadFilter(); f.type = "lowpass"; f.frequency.value = 1800; src.connect(f).connect(g);
        src.start();
        g.gain.setTargetAtTime(0.05, ctx.currentTime, 0.03);
        holdVoice = { src, g, synth: true };
      }
    }
    if (holdVoice && p > 0 && holdVoice.synth) holdVoice.src.frequency.setTargetAtTime(260 + 620 * p, ctx.currentTime, 0.02);
    if (holdVoice && p <= 0) {
      const v = holdVoice; holdVoice = null;
      v.g.gain.setTargetAtTime(0, ctx.currentTime, 0.03);
      try { v.src.stop(ctx.currentTime + 0.15); } catch { /* 已停 */ }
    }
  }

  return {
    unlock: () => { ensure(); ctx?.resume(); },
    /**
     * 每幀掛點（main.js syncUi 呼叫；全部唯讀）：{ view：title／lobby／codex／game…, session, world：目前畫的房間（可能是標題示範或營火背景）, paused }。
     * 給環境音（依區域、房間狀態換底噪）、選單氛圍之類需要「現在在哪」的聲音用。目前沒做事；改音效只要改這裡，不必動 main.js。
     */
    update(state) { void state; },
    /** 每幀呼叫：按住分解的進度 0–1（0＝停止按住的聲音）。 */
    dismantleHold: setHold,
    /** 模擬事件 → 音效。world：事件所在的房間（唯讀；用來查 entityId 是哪隻敵人、哪個英雄，做「每個招式不同聲音」）。 */
    handleEvents(events, world = null) {
      if (!ctx || ctx.state !== "running") return;
      for (const ev of events) handlers[ev.kind]?.(ev, world);
    },
    ui: (kind) => {
      if (!ensure()) return;
      if (kind === "hover") tone({ freq: 1200, dur: 0.04, type: "sine", gain: 0.03, wet: 0 });
      if (kind === "click" && sample("ui_click", { gain: 0.5, jitter: 0 })) return;
      if (kind === "claim" && sample("claim", { jitter: 0 })) return;
      if (kind === "click") { tone({ freq: 660, to: 990, dur: 0.08, type: "triangle", gain: 0.08, wet: 0.2 }); }
      if (kind === "open") tone({ freq: 440, to: 660, dur: 0.12, type: "sine", gain: 0.06, wet: 0.3 });
      if (kind === "close") tone({ freq: 660, to: 440, dur: 0.1, type: "sine", gain: 0.05, wet: 0.3 });
      if (kind === "equip") for (const [i, f] of [587, 880].entries()) tone({ freq: f, dur: 0.15, type: "triangle", gain: 0.07, wet: 0.3, delay: i * 0.05 });
      if (kind === "deny") tone({ freq: 180, to: 140, dur: 0.15, type: "square", gain: 0.05 });
      if (kind === "start") for (const [i, f] of [392, 523, 784].entries()) tone({ freq: f, dur: 0.5, type: "triangle", gain: 0.08, wet: 0.6, delay: i * 0.07 });
      if (kind === "claim") { for (const [i, f] of [392, 523, 659, 784].entries()) tone({ freq: f, dur: 0.4, type: "triangle", gain: 0.08, wet: 0.6, delay: i * 0.06 }); }
    },
    setVolume(v) { volume = v; if (master) master.gain.value = v; },
    /** 背景音樂音量（Esc → 設定 → 音樂音量）。 */
    setMusicVolume(v) { musicVolume = v; if (musicBus) musicBus.gain.value = v; },
    /** 要求放某個音樂槽（src/audio/music.js pickMusicSlot）；同一槽重複呼叫不做事。音訊還沒啟動就先記著。 */
    playMusic(slot) { wantedMusic = slot ?? null; music?.play(wantedMusic); },
    /** 除錯：目前要求的槽與實際在放的檔案。 */
    get musicState() { return { slot: wantedMusic, file: music?.file ?? null, volume: musicVolume }; },
    get state() { return ctx?.state ?? "not-started"; },
    /** 目前輸出的峰值（0..1），除錯用。 */
    peak() {
      if (!meter) return 0;
      const d = new Float32Array(meter.fftSize);
      meter.getFloatTimeDomainData(d);
      return d.reduce((m, v) => Math.max(m, Math.abs(v)), 0);
    },
    get sampleKeys() { return [...samples.keys()]; },
  };
}
