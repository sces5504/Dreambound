// 混音器：同時發聲上限 24（保留 4 個給重要提示 prio ≥ 80）、滿了先擠掉最舊／最不重要的聲音；每個聲音有自己的音量與左右。
// 規格：sodrecomp/deliverables/audio_spec/MIXING_AND_MULTIPLAYER.md（總同時發聲 24、保留 4 個給關鍵提示）。
// 呼叫者：src/audio/sfx.js。

export const MAX_VOICES = 24;
export const RESERVED = 4;
export const CRITICAL_PRIO = 80;

export function createMixer(ctx, destination) {
  const voices = new Set(); // { src, g, prio, started, loop }

  function remove(v) { voices.delete(v); }

  /** 擠掉一個不比 prio 重要的聲音（最低優先、最舊的；同優先時新的換掉最舊的，大混戰裡最新的命中聽得到）。循環音不擠。回傳是否成功。 */
  function steal(prio) {
    let worst = null;
    for (const v of voices) if (!v.loop && v.prio <= prio && (!worst || v.prio < worst.prio || (v.prio === worst.prio && v.started < worst.started))) worst = v;
    if (!worst) return false;
    worst.fadeOut(0.03);
    remove(worst);
    return true;
  }

  function play(buffer, { gain = 0.6, prio = 50, pan = 0, rate = 1, loop = false, loopStart, loopEnd } = {}) {
    const limit = prio >= CRITICAL_PRIO ? MAX_VOICES : MAX_VOICES - RESERVED;
    if (voices.size >= limit && !steal(prio)) return null; // 太擠：不重要的聲音略過
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.loop = loop;
    if (loop && loopEnd > loopStart) { src.loopStart = loopStart; src.loopEnd = loopEnd; }
    src.playbackRate.value = rate;
    const g = ctx.createGain();
    g.gain.value = gain;
    let node = src.connect(g);
    if (pan && ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = pan; node = node.connect(p); }
    node.connect(destination);
    const v = {
      src, g, prio, loop, started: ctx.currentTime,
      fadeTo(target, seconds) { g.gain.cancelScheduledValues(ctx.currentTime); g.gain.setTargetAtTime(target, ctx.currentTime, Math.max(0.01, seconds / 3)); },
      fadeOut(seconds = 0.1) { v.fadeTo(0, seconds); try { src.stop(ctx.currentTime + seconds + 0.05); } catch { /* 已停 */ } remove(v); },
      setRate(r) { src.playbackRate.setTargetAtTime(r, ctx.currentTime, 0.03); },
    };
    src.onended = () => remove(v);
    src.start();
    voices.add(v);
    return v;
  }

  return {
    play,
    stopAll() { for (const v of [...voices]) v.fadeOut(0.05); },
    get active() { return voices.size; },
  };
}
