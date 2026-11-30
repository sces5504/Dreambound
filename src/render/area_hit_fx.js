// 敵方範圍攻擊（src/sim/areas.js 的延遲判定區）命中瞬間的特效：依「哪個敵人的哪一招」→ 風格 → 形狀與元素查配方，
// 配方在 src/content/fx_recipes.js（ENEMY_FX、AREA_FX），全部經 fx_player.js 播放 pixelfx；這裡另外只加震動與暫時光源。
// 呼叫者：event_fx.js（area.hit；只有預警的區域到期時播輕量版）。

import { AREA_FX, ENEMY_FX } from "../content/fx_recipes.js";
import { hexToRgb } from "./fx_player.js";

/** 這次命中的顏色：元素優先，再看風格。 */
export function areaHitColor(ev) {
  const c = AREA_FX.colors;
  return hexToRgb(c.element[ev.element] ?? c.style[ev.style] ?? c.style.danger);
}

/** 一份「依形狀」的配方（{ arc, rect, circle, small } 或直接一份陣列）取這次的形狀。 */
function byShape(entry, s) {
  if (!entry) return null;
  if (Array.isArray(entry)) return entry;
  if (s.kind === "circle" && s.r < 2.5 && entry.small) return entry.small;
  return entry[s.kind] ?? null;
}

/** 這個範圍攻擊是誰放的（區域記的出手者，或事件帶的 sourceId）。 */
function sourceOf(ev, world) {
  if (!world) return null;
  const area = world.entities.find((x) => x.id === ev.areaId);
  const srcId = area?.sourceId ?? ev.sourceId;
  return srcId ? world.entities.find((x) => x.id === srcId) ?? null : null;
}

/**
 * 敵人覆寫：ENEMY_FX[敵人][傷害標籤] → [招式名] → .area → 區域預設的 area。
 * 傷害標籤（area.hit 的 tag＝區域的 tags.skill）比招式名精準：同一招裡的不同判定（例：吞星渦期間的落星與最後爆發）可以各用各的。
 */
function enemyArea(rc, ev, world, src) {
  if (!src?.contentId) return null;
  const move = src.action?.name;
  const own = (key) => key && byShape(ENEMY_FX[src.contentId]?.[key], ev.shape);
  return own(ev.tag) ?? (move && byShape(rc.fxp.enemyRecipe(world, src.contentId, move), ev.shape)) ?? byShape(rc.fxp.enemyRecipe(world, src.contentId, "area"), ev.shape);
}

/** 通用表：風格（ink／holy）→ 形狀 × 大小 × 元素。 */
function genericArea(ev, element) {
  const s = ev.shape, style = AREA_FX.styles[ev.style];
  if (style) return byShape(style, s);
  const boss = ev.style === "boss";
  if (s.kind === "arc") {
    const list = [...AREA_FX.arc];
    if (s.halfArc > 0.87) list.push(...AREA_FX["arc.wide"]); // 寬扇形：鏡像再一道蓋滿扇面
    if (boss || s.r >= 4) list.push(...AREA_FX["arc.big"]);
    if (AREA_FX.element[element]) list.push(...AREA_FX.element[element]);
    return list;
  }
  if (s.kind === "rect") {
    const list = [...AREA_FX.rect];
    if (boss && s.width >= 1.5) list.push(...AREA_FX["rect.big"]);
    if (AREA_FX.element[element]) list.push(...AREA_FX.element[element]);
    return list;
  }
  if (s.kind === "circle") return s.r >= 2.5 ? AREA_FX["circle.big"][element] ?? AREA_FX["circle.big"].default : AREA_FX.circle;
  return null;
}

/**
 * 播放範圍攻擊命中特效。
 * @param rc renderer 共用狀態（fxp、shake、addLight）
 * @param ev { shape, style, element, areaId, sourceId }
 * @param light true＝輕量版（只有預警的區域到期；傷害可能由別的東西判定）：只播第一個特效、較暗
 */
export function playAreaHit(rc, ev, { light = false, world = null } = {}) {
  const { shake, addLight, fxp } = rc;
  const s = ev.shape;
  if (!s) return;
  const col = areaHitColor(ev);
  const element = ev.element ?? AREA_FX.colors.styleElement[ev.style] ?? null;
  const boss = ev.style === "boss";
  const src = sourceOf(ev, world);
  const k = light ? 0.45 : 1;
  const shakeK = k * (ENEMY_FX[src?.contentId]?.shake ?? 1); // 個別敵人可調震動（ENEMY_FX[id].shake；例：逐風幼影的連爆）
  let list = enemyArea(rc, ev, world, src) ?? genericArea(ev, element) ?? [];
  if (light) list = list.slice(0, 1).map((it) => ({ ...it, light: (it.light ?? 0.3) * 0.6 }));
  if (world) fxp.play(list, { shape: s, dir: s.dir }, world, col, `area${ev.areaId}`);
  const glow = col.map((c) => c / 255);
  if (s.kind === "arc") {
    const mx = s.x + Math.cos(s.dir) * s.r * 0.55, my = s.y + Math.sin(s.dir) * s.r * 0.55;
    addLight(mx, my, s.r * 1.1, glow, (boss ? 0.6 : 0.45) * k, 0.22);
    shake(Math.min(0.7, (0.12 + s.r * 0.05) * (boss ? 1.4 : 1) * shakeK));
  } else if (s.kind === "rect") {
    const off = s.offset ?? 0, mx = s.x + Math.cos(s.dir) * off, my = s.y + Math.sin(s.dir) * off;
    addLight(mx, my, Math.max(3, s.length * 0.6), glow, 0.8 * k, 0.25);
    shake(Math.min(0.6, (0.12 + s.length * 0.025) * (boss ? 1.4 : 1) * shakeK));
  } else if (s.kind === "circle") {
    const big = s.r >= 2.5;
    addLight(s.x, s.y, s.r * 1.8, glow, (big ? 1 : 0.7) * k, 0.25);
    shake(Math.min(0.7, (big ? 0.35 + s.r * 0.04 : 0.1 + s.r * 0.04) * shakeK));
  }
}
