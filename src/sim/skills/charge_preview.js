// 蓄力記憶的「放出範圍」預覽（使用者 2026-12-03：「蓄力類的記憶可以加上一個蓄力的預警」）：蓄力中算出「現在放開會打到哪裡」的判定形狀與蓄力進度。
// 只讀模擬狀態、不改任何東西（畫面每幀呼叫）；公式直接用各技能放出時的同一個函式（定星射、鑄霜投、霜擋、碎穹耀…），改數值時預覽自動跟著。
// 回傳 { shapes: [{ kind: circle|arc|rect, ... }], k: 0..1（蓄力進度）, range?: true（只是索敵範圍、不是爆炸範圍）} 或 null（不是蓄力中／這招沒有預覽）。
// 呼叫者：src/render/renderer.js（地面層，畫成英雄色的預警，vfx.js drawChargePreview）。
import "./index.js"; // 先載入技能登錄表（技能模組之間有循環引用，照遊戲本來的載入順序）
import { clamp, dist } from "../geometry.js";
import { fixStarRelease } from "./hero_flinttrail.js";
import { forgeThrowRelease, frostGuardRelease } from "./hero_rimeforge.js";
import { novaRadius } from "../batches/heroes_more_b_yubar.js";
import { echoChargeRatio } from "../batches/heroes_more_aurena.js";

const lerp = (a, b, k) => a + (b - a) * k;
const ray = (hero, dir, start, length, width) => ({ kind: "rect", x: hero.x, y: hero.y, dir, offset: start + length / 2, length, width });
const held = (a) => a.t / 60;

/** 每個蓄力招式（behavior）→ (world, hero, skill, action) → { shapes, k }。 */
const PREVIEW = {
  // 定星射：穿透的大光彈，射程 5→16（取樣進度）、半徑 1.25，前方 1 格起步
  fixStar(w, hero, sk, a) {
    const p = sk.params, k = clamp(held(a) / p.chargeTime, 0, 1), rel = fixStarRelease(p, k);
    return { shapes: [ray(hero, hero.dir, p.startOffset, rel.range, p.radius * 2)], k };
  },
  // 鑄霜投：冰塊落在游標點（射程 12 夾限），爆發半徑隨蓄力秒數變大
  forgeThrow(w, hero, sk, a) {
    const p = sk.params, rel = forgeThrowRelease(p, held(a));
    const d = clamp(dist(hero.x, hero.y, hero.input?.ax ?? hero.x, hero.input?.ay ?? hero.y), 0, p.range);
    return { shapes: [{ kind: "circle", x: hero.x + Math.cos(hero.dir) * d, y: hero.y + Math.sin(hero.dir) * d, r: rel.radius }], k: clamp(a.t / a.max, 0, 1) };
  },
  // 霜擋：身前的寒冷扇形，半徑 2.5→5、扇角 120→216
  frostGuard(w, hero, sk, a) {
    const rel = frostGuardRelease(sk.params, a.t / a.full);
    return { shapes: [{ kind: "arc", x: hero.x, y: hero.y, r: rel.radius, dir: hero.dir, halfArc: (rel.arcDeg * Math.PI) / 360 }], k: rel.k };
  },
  // 交錯刃（星座「藍之型」）：身邊的旋斬，範圍最多 +20%
  crossEdge(w, hero, sk, a) {
    if (!a.crossBlue) return null;
    const p = sk.params, k = Math.min(1, a.t / a.max);
    return { shapes: [{ kind: "circle", x: hero.x, y: hero.y, r: p.spinRadius * (1 + (p.star?.chargeRange ?? 0) * k) }], k };
  },
  // 熾弦：穿透火彈，寬 0.5→2、長 11
  pewShot(w, hero, sk, a) {
    const p = sk.params, k = Math.min(1, a.t / a.full);
    return { shapes: [ray(hero, hero.dir, 0, p.length, lerp(p.widthMin, p.widthMax, k))], k };
  },
  // 積霆：以自己為中心的放電，半徑 ×(0.5＋0.5×蓄力)
  staticDischarge(w, hero, sk, a) {
    const p = sk.params;
    let k = clamp(a.t / a.full, 0, 1);
    if (k > 0.9) k = 1;
    return { shapes: [{ kind: "circle", x: hero.x, y: hero.y, r: p.radius * (p.minScale + (1 - p.minScale) * k) }], k };
  },
  // 冥衝：衝刺 3→8.5 格（撞到敵人會提早停），終點周圍 2.5 格
  epStygianRush(w, hero, sk, a) {
    if (a.kind !== "charge") return null;
    const p = sk.params;
    let k = clamp(held(a) / p.chargeTime, 0, 1);
    if (k > p.fullGrace) k = 1;
    const len = lerp(p.lengthMin, p.lengthMax, k), ex = hero.x + Math.cos(hero.dir) * (len + 0.8), ey = hero.y + Math.sin(hero.dir) * (len + 0.8);
    return { shapes: [ray(hero, hero.dir, 0, len, 1.2), { kind: "circle", x: ex, y: ey, r: p.radius }], k };
  },
  // 迴響圈（星座「蓄印」）：在自己腳下展開，範圍隨蓄力放大
  aurenaEchoRing(w, hero, sk, a) {
    if (!a.echoCharge) return null;
    const p = sk.params, k = echoChargeRatio(a);
    return { shapes: [{ kind: "circle", x: hero.x, y: hero.y, r: p.radius * (1 + (p.star?.rangeAmp ?? 0) * k) }], k };
  },
  // 暮雨：墨點落在 13 格內的敵人身上（顯示索敵範圍）
  bismuthDuskRain(w, hero, sk, a) {
    const p = sk.params;
    return { shapes: [{ kind: "circle", x: hero.x, y: hero.y, r: p.targetRange }], k: clamp(a.t / a.full, 0, 1), range: true };
  },
  // 烈陽砸：身前的長方形，長寬隨蓄力放大（後緣在身後 0.25×長）
  scorchSlam(w, hero, sk, a) {
    const p = sk.params;
    let k = clamp(a.t / a.full, 0, 1);
    if (k > p.grace) k = 1;
    const length = p.length * lerp(1, p.lengthMult, k), width = p.width * lerp(1, p.widthMult, k);
    return { shapes: [{ kind: "rect", x: hero.x, y: hero.y, dir: hero.dir, offset: p.boxOffset * length, length: p.boxDepth * length, width }], k };
  },
  // 碎穹耀：游標處的星體，爆炸範圍＝星體目前的大小
  novaBurst(w, hero, sk, a) {
    const s = sk.state?.star;
    if (!a.nova || !s) return null;
    return { shapes: [{ kind: "circle", x: s.x, y: s.y, r: novaRadius(sk.params, s.charge) }], k: s.charge };
  },
};

/** 英雄正在蓄力 → 放開時會打到的範圍；不是蓄力中、這招沒有預覽、或資料不完整（多人客端的觀看世界）→ null。 */
export function chargePreviewOf(world, hero) {
  const a = hero?.action;
  if (!a || a.slot === undefined || (a.kind !== "charge" && !a.crossBlue)) return null;
  const sk = hero.skills?.[a.slot];
  const fn = sk?.def && sk.params ? PREVIEW[sk.def.behavior] : null;
  if (!fn) return null;
  try { return fn(world, hero, sk, a); } catch { return null; }
}

export const CHARGE_PREVIEW_BEHAVIORS = Object.keys(PREVIEW);
