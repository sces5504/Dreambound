// 蓄力記憶的放出範圍預覽（src/sim/skills/charge_preview.js）：每個沒有星座條件的蓄力記憶，蓄力中都算得出形狀；
// 放開的那一下，預覽的形狀＝真正打出去的判定形狀（霜擋、烈陽砸、積霆；容許差一個 tick 的蓄力，4%）；預覽只讀狀態、不改模擬。
import { createContent } from "../src/content/index.js";
import { createWorld, stepWorld } from "../src/sim/world.js";
import { newRun } from "../src/run/run.js";
import { chargePreviewOf, CHARGE_PREVIEW_BEHAVIORS } from "../src/sim/skills/charge_preview.js";

const content = createContent();
const idle = (x = {}) => ({ mx: 0, my: 0, ax: 0, ay: 0, attack: false, q: false, w: false, e: false, r: false, dodge: false, interact: false, dismantle: false, ...x });
const heroFor = (skillId) => content.all("hero").find((h) => Object.values(h.slots ?? {}).some((v) => Array.isArray(v) && v.includes(skillId)))?.id ?? "hero.verdedge";

function arena(skillId) {
  const heroId = heroFor(skillId);
  const eq = structuredClone(newRun(content, { seed: 1, heroId }).equipment);
  eq.slots.q = { uid: 91, id: skillId, level: 1 };
  const w = createWorld({
    content, roomId: "room.grove_crossing", roomSeed: 5, nodeType: "combat", depth: 1,
    encounter: { kind: "waves", scale: { hp: 1, damage: 0 }, waves: [] }, heroSetup: { heroId, equipment: eq, hp: null },
  });
  w.eventLog = [];
  return w;
}
const aimUp = (h, extra = {}) => idle({ ax: h.x + 1, ay: h.y - 4, ...extra });
const finite = (s) => Object.values(s).every((v) => typeof v === "string" || Number.isFinite(v));

/** 沒有星座條件就會蓄力的記憶（交錯刃、迴響圈要星座才蓄力，另外靠程式碼檢查）。 */
const CHARGED = ["skill.fix_star", "skill.forge_throw", "skill.frost_guard", "skill.pew", "skill.static_discharge", "skill.stygian_rush", "skill.dusk_rain", "skill.scorch_slam", "skill.nova_burst"];

export default {
  "每個蓄力記憶：蓄力中有形狀、數字正常、蓄越久進度越高；沒在蓄力＝沒有預覽"(t) {
    for (const id of CHARGED) {
      t.ok(CHARGE_PREVIEW_BEHAVIORS.includes(content.get(id).behavior), `${id} 有預覽`);
      const w = arena(id), h = w.hero;
      t.eq(chargePreviewOf(w, h), null, `${id}：還沒按 → 沒有預覽`);
      stepWorld(w, aimUp(h, { q: true }));
      for (let i = 0; i < 10; i++) stepWorld(w, aimUp(h));
      const a = chargePreviewOf(w, h);
      t.ok(a && a.shapes.length > 0 && a.shapes.every(finite), `${id}：蓄力中有形狀`);
      for (let i = 0; i < 30; i++) stepWorld(w, aimUp(h));
      const b = chargePreviewOf(w, w.hero);
      if (b) t.ok(b.k >= a.k, `${id}：進度不倒退（${a.k.toFixed(2)} → ${b.k.toFixed(2)}）`);
    }
  },

  "放開那一下：預覽形狀＝真正的判定形狀（霜擋扇形、烈陽砸長方形、積霆圓）"(t) {
    for (const id of ["skill.frost_guard", "skill.scorch_slam", "skill.static_discharge"]) {
      const w = arena(id), h = w.hero;
      stepWorld(w, aimUp(h, { q: true }));
      for (let i = 0; i < 25; i++) stepWorld(w, aimUp(h));
      const pre = chargePreviewOf(w, h).shapes[0];
      w.eventLog = [];
      stepWorld(w, aimUp(h, { q: true }));
      for (let i = 0; i < 20; i++) stepWorld(w, aimUp(h));
      const hit = w.eventLog.find((e) => e.kind === "skill.fx" && e.skillId === id && e.phase === "strike" && e.shape);
      t.ok(hit, `${id}：有打出去`);
      if (!hit) continue;
      const s = hit.shape, keys = ["r", "halfArc", "length", "width", "offset"].filter((k) => pre[k] !== undefined);
      t.eq(s.kind, pre.kind, `${id}：形狀種類`);
      for (const k of keys) t.ok(Math.abs(s[k] - pre[k]) <= 0.04 * Math.max(1, Math.abs(s[k])), `${id}：${k} 預覽 ${pre[k].toFixed(2)}＝實際 ${s[k].toFixed(2)}`);
    }
  },

  "預覽不改模擬：算很多次之後，模擬一樣"(t) {
    const run = (peek) => {
      const w = arena("skill.forge_throw"), h = w.hero;
      stepWorld(w, aimUp(h, { q: true }));
      for (let i = 0; i < 40; i++) { if (peek) chargePreviewOf(w, w.hero); stepWorld(w, aimUp(w.hero, i === 30 ? { q: true } : {})); }
      return JSON.stringify([w.hero.x, w.hero.y, w.hero.skills.q.cooldownUntil, w.eventLog.length]);
    };
    t.eq(run(true), run(false));
  },
};
