// 技能特效的統一規格（docs/CONTENT_RULES.md「特效」）：模擬發 "skill.fx" 事件（phase＋形狀），
// 這裡依技能資料的 fx = { color, style } 與配方播出 pixelfx，所以每個新技能自動有完整特效。
//   phase：cast 起手、strike 範圍命中、zone 持續區域、charge 蓄力、release 放出、buff 架式開始、end 架式結束、
//          dash 衝刺、blink 瞬移、proc 被動觸發、stack 疊層、mark 標記、form 切換型態
//   style：fire 火焰、frost 寒冰、shadow 暗影、light 光、bullet 彈藥、steel 刀刃（通用表依它挑特效）
// 優先用「特效配方」（src/content/skill_fx_recipes.js：每個技能依名稱與說明挑的特效，可混合）；沒有配方的階段才用
// src/content/fx_recipes.js 的 SKILL_FALLBACK_FX（phase × style）。全部經 fx_player.js 播放；這裡另外只加震動、光、標記、殘影。
// 呼叫者：render/event_fx.js（skill.fx、essence.proc）、renderer.js（fxNamesIn 預先載入）。

import { SKILL_FALLBACK_FX } from "../content/fx_recipes.js";
import { hexToRgb } from "./fx_player.js";

/** 內容裡所有特效配方用到的 pixelfx 名稱（畫面建立時預先載入）。 */
export function fxNamesIn(content) {
  const names = [];
  for (const def of [...content.all("skill"), ...content.all("essence")]) {
    const lists = def.kind === "skill" ? Object.values(def.fx?.pfx ?? {}) : [def.fx?.proc ?? [], def.fx?.proj ?? []];
    for (const list of lists) for (const it of list) names.push(it.fx);
  }
  return [...new Set(names)];
}

/** 配方查找：phase.細分 → phase；沒有就回傳 undefined（用通用表）。 */
function recipeFor(def, ev) {
  const pfx = def?.fx?.pfx;
  if (!pfx) return undefined;
  return (variantOf(ev) && pfx[`${ev.phase}.${variantOf(ev)}`]) ?? pfx[ev.phase];
}
function variantOf(ev) {
  const s = ev.shape;
  return ev.phase === "strike" && s ? (ev.secondary ? "secondary" : s.kind === "circle" ? (s.r >= 2.5 ? "big" : "small") : s.kind) : null;
}

/** 通用表：phase.細分 → style → default。 */
function fallbackFor(ev, style) {
  const v = ev.phase === "strike" && ev.quiet ? "quiet" : variantOf(ev) === "secondary" ? (ev.shape.kind === "circle" ? "small" : ev.shape.kind) : variantOf(ev);
  const table = SKILL_FALLBACK_FX[v ? `${ev.phase}.${v}` : ev.phase] ?? SKILL_FALLBACK_FX[ev.phase];
  return table ? table[style] ?? table.default : null;
}

export function createSkillFx(rc) {
  const { juice, markers, shake, flash, addLight, wave, afterimages, fxp } = rc;

  /** 畫面回饋（震動、光、標記、殘影），不畫特效。 */
  function feedback(ev, world, light) {
    const s = ev.shape;
    if (ev.phase === "strike" && s) {
      if (ev.quiet) return;
      const big = s.kind === "circle" && s.r >= 2.5;
      const a = fxp.anchor({ at: "tip" }, ev, world);
      addLight(a.x, a.y, Math.max(1.5, (s.r ?? s.length ?? 2) * 0.5), light, 0.4, 0.2);
      if (ev.heavy) { // 重拳（冰拳架式）：比一般命中重很多，暴擊再加重
        shake(ev.crit ? 0.55 : 0.4); wave(s.x, s.y, ev.crit ? 0.9 : 0.6); flash(ev.crit ? 0.06 : 0.03, [0.75, 0.9, 1]); juice.zoomKick = Math.max(juice.zoomKick, ev.crit ? 0.03 : 0.015);
      } else if (big) { shake(0.35); wave(s.x, s.y, 0.6); } else if (!ev.secondary) shake(0.2);
      return;
    }
    const x = ev.x ?? world.hero.x, y = ev.y ?? world.hero.y;
    switch (ev.phase) {
      case "buff": addLight(x, y, 3, light, 0.6, 0.4); break;
      case "charge": markers.push({ kind: "charge", id: world.hero.id, t: 0, life: ev.seconds ?? 1 }); break;
      case "release": shake(0.2 + 0.4 * (ev.power ?? 0)); addLight(x, y, 3.5, light, 1, 0.3); flash(0.06 + 0.1 * (ev.power ?? 0), light.map((v) => 0.6 + v * 0.4)); break;
      case "dash": afterimages.push({ until: juice.time + Math.max(0.15, ev.seconds ?? 0.2) + 0.1, last: 0 }); break;
      case "blink": afterimages.push({ until: juice.time + 0.2, last: 0 }); addLight(x, y, 3, light, 0.9, 0.3); break;
      case "mark": markers.push({ kind: "reticle", id: ev.targetId, t: 0, life: ev.seconds ?? 2 }); break;
      case "zone": addLight(ev.shape?.x ?? x, ev.shape?.y ?? y, (ev.shape?.r ?? 2) * 1.1, light, 0.35, ev.seconds ?? 0.5); break;
      default: addLight(x, y, 2, light, 0.5, 0.2); break;
    }
  }

  function play(ev, world) {
    const def = world.content.has?.(ev.skillId) ? world.content.get(ev.skillId) : null;
    const style = def?.fx?.style ?? "steel";
    const col = hexToRgb(def?.fx?.color);
    const light = col.map((v) => v / 255);
    const recipe = recipeFor(def, ev) ?? fallbackFor(ev, style);
    if (recipe) fxp.play(recipe, ev, world, col, `${ev.skillId}:${ev.phase}`);
    feedback(ev, world, light);
  }

  /** 精華觸發（essence.proc 事件的 kind 對到精華資料的 fx.procKind）。 */
  function essenceProc(ev, world) {
    const def = world.content.all("essence").find((d) => d.fx?.procKind === ev.subKind);
    if (!def?.fx?.proc) return false;
    const col = hexToRgb(def.fx.color);
    // seconds／r／entityId／targetId 也傳下去：精華配方才能用 hold "seconds"、fit、跟隨（原本只傳位置與方向，稽核 B15）
    fxp.play(def.fx.proc, { phase: "proc", x: ev.x, y: ev.y, dir: ev.dir ?? world.hero.dir, seconds: ev.seconds, r: ev.r, entityId: ev.entityId, targetId: ev.targetId }, world, col, `${def.id}:proc`);
    addLight(ev.x, ev.y, 2.5, col.map((v) => v / 255), 0.7, 0.25);
    return true;
  }

  return { play, essenceProc };
}
