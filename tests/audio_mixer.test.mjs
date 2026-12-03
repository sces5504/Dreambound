// 混音器（src/audio/mixer.js）：同時發聲上限 24、保留 4 個給重要提示（prio ≥ 80）、滿了先擠掉最不重要／最舊的、循環音不會被擠掉。
// 規格：sodrecomp/deliverables/audio_spec/MIXING_AND_MULTIPLAYER.md。用假的 AudioContext，不發聲。
import { createMixer, MAX_VOICES, RESERVED, CRITICAL_PRIO } from "../src/audio/mixer.js";

function fakeCtx() {
  const param = () => ({ value: 1, cancelScheduledValues() {}, setTargetAtTime(v) { this.value = v; } });
  const ctx = {
    currentTime: 0, stopped: 0,
    createGain: () => ({ gain: param(), connect: (x) => x }),
    createStereoPanner: () => ({ pan: param(), connect: (x) => x }),
    createBufferSource: () => ({ playbackRate: param(), connect: (x) => x, start() {}, stop() { ctx.stopped++; } }),
  };
  return ctx;
}

export default {
  "一般聲音最多 20 個、重要提示可以用到 24；滿了擠掉最低優先、最舊的；循環音不會被擠掉"(t) {
    t.eq([MAX_VOICES, RESERVED, CRITICAL_PRIO], [24, 4, 80]);
    const ctx = fakeCtx();
    const mix = createMixer(ctx, {});
    const loop = mix.play({}, { prio: 10, loop: true, loopStart: 1, loopEnd: 21 });
    t.ok(loop && loop.src.loop && loop.src.loopStart === 1 && loop.src.loopEnd === 21, "循環點");
    const low = [];
    for (let i = 0; i < 30; i++) { ctx.currentTime = i * 0.01; low.push(mix.play({}, { prio: 20 })); }
    t.eq(mix.active, MAX_VOICES - RESERVED, "一般聲音（含循環）不超過 20");
    t.ok(low.every(Boolean), "同優先：新的擠掉最舊的，每個都播得出來");
    t.eq(mix.play({}, { prio: 5 }), null, "比全部都低的聲音直接略過");
    const crit = [];
    for (let i = 0; i < 6; i++) crit.push(mix.play({}, { prio: 85 }));
    t.ok(crit.every(Boolean), "重要提示一定播得出來");
    t.ok(mix.active <= MAX_VOICES, `總數 ${mix.active}`);
    let loopStopped = false; const orig = loop.src.stop; loop.src.stop = () => { loopStopped = true; orig(); };
    for (let i = 0; i < 40; i++) mix.play({}, { prio: 90 });
    t.ok(!loopStopped, "循環音不會被擠掉");
    mix.stopAll();
    t.eq(mix.active, 0);
  },

  "左右、音高、淡出"(t) {
    const ctx = fakeCtx();
    const mix = createMixer(ctx, {});
    const v = mix.play({}, { pan: -0.5, rate: 1.03, gain: 0.4 });
    t.eq([v.g.gain.value, v.src.playbackRate.value], [0.4, 1.03]);
    v.setRate(1.2); t.eq(v.src.playbackRate.value, 1.2);
    v.fadeOut(0.1); t.eq(mix.active, 0, "淡出就從清單拿掉");
  },
};
