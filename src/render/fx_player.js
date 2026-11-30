// 特效播放器（全遊戲共用）：把一份「特效配方」（陣列，每項一個 pixelfx 特效）依事件位置、方向、判定範圍播出來。
// 配方資料在 src/content/fx_recipes.js（事件、英雄、投射物、範圍攻擊、敵人）與 src/content/skill_fx_recipes.js（記憶、精華）。
// 呼叫者：skill_fx.js、area_hit_fx.js、event_fx.js、mirage_fx.js、draw_world.js（投射物本體）。規則：docs/FX_PIPELINE.md。
// 純顯示層：特效自己的隨機數不影響模擬。

import { PX } from "./ground.js";
import { PROJECTILE_FX, ENEMY_FX, ZONE_FX } from "../content/fx_recipes.js";

/** "#rrggbb" → [r, g, b]。 */
export const hexToRgb = (hex) => { const n = parseInt((hex ?? "#ffffff").slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };

/** 由一個顏色（RGB）做出 n 階色盤（暗 → 本色 → 白），給 pixelfx 重新上色。 */
export function fxRamp(col, n = 6) {
  const hex = (c) => "#" + c.map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, "0")).join("");
  return Array.from({ length: n }, (_, i) => {
    const k = i / Math.max(1, n - 1);
    return k < 0.6 ? hex(col.map((v) => v * (0.15 + (k / 0.6) * 0.85))) : hex(col.map((v) => v + (255 - v) * ((k - 0.6) / 0.4)));
  });
}

/**
 * 特效本身的調整（跟內容無關）：size＝fit: true 時依判定範圍設定的選項鍵、k＝倍率、
 * angleOffset＝原圖方向偏移（pixelfx 刀光是側視「面向右」、弧形偏上，轉一點才對準）、maxLight＝亮度上限。
 */
export const FX_ADJUST = {
  "melee/sword-slash": { size: "radius", k: 0.85, angleOffset: 0.75 },
  "melee/double-slash": { angleOffset: 0.4 },
  "melee/spin-slash": { size: "radius", k: 0.9 },
  "melee/thrust": { size: "reach", k: 1 },
  "melee/whip-crack": { size: "length", k: 1 },
  "fire/fire-ring": { size: "reach", k: 1 },
  "lightning/thunderclap": { size: "reach", k: 1 },
  "impacts/ground-slam": { size: "reach", k: 1 },
  "nature/quake": { size: "reach", k: 1 },
  "holy/heal-aoe": { size: "reach", k: 1 },
  "ice/frost-nova": { size: "reach", k: 1 },
  "holy/divine-shield": { size: "radius", k: 1, maxLight: 0.1 }, // 護盾泡泡：太亮會變成白團蓋住英雄
  "scifi/force-field": { size: "radius", k: 1, maxLight: 0.15 },
  "custom/energy-beam": { size: "length", k: 1 },
  "custom/bolt-link": { size: "length", k: 1 },
  "custom/blade-cyclone": { size: "radius", k: 1 },
};

/** 一份配方（或 { 變體: 配方 } 表）用到的所有特效名稱（預先載入用）。 */
export function fxNamesOf(value, out = []) {
  if (Array.isArray(value)) { for (const it of value) if (it && typeof it.fx === "string") out.push(it.fx); else fxNamesOf(it, out); }
  else if (value && typeof value === "object") for (const v of Object.values(value)) fxNamesOf(v, out);
  return out;
}

export function createFxPlayer(rc) {
  const { fx, juice, looping } = rc;
  const actorCache = new WeakMap(); // 精靈畫布 → pixelfx 的 actor（死亡、閃現等特效用敵人自己的剪影）
  const bodies = new Map(); // 投射物 id → { insts: [], info }
  let zoneOf = null; // 敵人 id → 區域 id（第一次用到時由內容推導）

  const entity = (world, id) => (id ? world.entities.find((e) => e.id === id) : null);

  /** 敵人 id → 所屬區域（ZONE_FX 的區域預設：死亡、出生、命中風格）。 */
  function zoneFxOf(world, contentId) {
    if (!zoneOf) {
      zoneOf = new Map();
      for (const z of world.content.all?.("zone") ?? []) JSON.stringify(z, (k, v) => { if (typeof v === "string" && v.startsWith("enemy.") && !zoneOf.has(v)) zoneOf.set(v, z.id); return v; });
    }
    return ZONE_FX[zoneOf.get(contentId)] ?? ZONE_FX.default;
  }

  /** 敵人或區域對某個鍵的覆寫：ENEMY_FX[敵人][鍵] → ZONE_FX[區域][鍵]。 */
  function enemyRecipe(world, contentId, key) {
    return ENEMY_FX[contentId]?.[key] ?? zoneFxOf(world, contentId)?.[key];
  }

  /** 精靈（{ canvas, ax, ay }）→ pixelfx actor（mask＋原色像素，腳底為原點）。 */
  function actorOfSprite(s) {
    if (!s?.canvas) return null;
    let a = actorCache.get(s.canvas);
    if (a) return a;
    const w = s.canvas.width, h = s.canvas.height;
    if (!(w > 0 && h > 0)) return null;
    const img = s.canvas.getContext("2d").getImageData(0, 0, w, h);
    const px = new Uint32Array(img.data.buffer.slice(0)), data = new Uint8Array(w * h);
    for (let i = 0; i < w * h; i++) { if (img.data[i * 4 + 3] > 40) { data[i] = 1; px[i] = (px[i] | 0xff000000) >>> 0; } else px[i] = 0; }
    a = { sprite: true, mask: { w, h, data }, pixels: px, x: -Math.round(s.ax), y: -Math.round(s.ay), w, h, k: 2, head: [0, -Math.round(s.ay)], chest: [0, -Math.round(s.ay * 0.65)] };
    actorCache.set(s.canvas, a);
    return a;
  }
  const actorOf = (e) => (e && e.type === "enemy" && rc.spriteOf ? actorOfSprite(rc.spriteOf(e)) : null);

  /** 事件的基準位置：形狀中心 → 事件座標 → 實體（entityId／targetId）→ 英雄。 */
  function basePos(ev, world) {
    const s = ev.shape;
    if (s) return { x: s.x, y: s.y };
    if (ev.x !== undefined) return { x: ev.x, y: ev.y };
    const e = entity(world, ev.entityId ?? ev.targetId);
    if (e) return { x: e.x, y: e.y };
    return { x: world.hero?.x ?? 0, y: world.hero?.y ?? 0 };
  }

  /** 依事件與形狀算出配方項目的位置與方向（格座標）。 */
  function anchor(it, ev, world) {
    const s = ev.shape, h = world.hero;
    const src = entity(world, ev.entityId);
    const dir = s?.dir ?? ev.dir ?? (ev.toX !== undefined ? Math.atan2(ev.toY - ev.fromY, ev.toX - ev.fromX) : src?.dir ?? h?.dir ?? 0);
    const cx = Math.cos(dir), cy = Math.sin(dir);
    let { x, y } = basePos(ev, world);
    const rect = s?.kind === "rect";
    const reach = rect ? s.length : s?.r ?? ev.r ?? ev.length ?? it.size ?? 1;
    const off = rect ? (s.offset ?? 0) : 0;
    switch (it.at ?? "origin") {
      case "hero": x = h.x; y = h.y; break;
      case "entity": { const e = src ?? entity(world, ev.targetId); if (e) { x = e.x; y = e.y; } break; }
      case "target": { const e = entity(world, ev.targetId); if (e) { x = e.x; y = e.y; } break; }
      case "from": x = ev.fromX ?? x; y = ev.fromY ?? y; break;
      case "to": x = ev.toX ?? x; y = ev.toY ?? y; break;
      case "start": if (rect) { x += cx * (off - s.length / 2); y += cy * (off - s.length / 2); } break;
      case "near": if (rect) { x += cx * (off - s.length / 2 + 1.2); y += cy * (off - s.length / 2 + 1.2); } else { x += cx * 1.2; y += cy * 1.2; } break;
      case "mid": if (rect) { x += cx * off; y += cy * off; } else if (s?.kind === "arc") { x += cx * s.r * 0.5; y += cy * s.r * 0.5; } else if (ev.length) { x += cx * ev.length * 0.5; y += cy * ev.length * 0.5; } break;
      case "tip": if (rect) { x += cx * (off + s.length / 2); y += cy * (off + s.length / 2); } else if (s?.kind === "arc") { x += cx * s.r * 0.8; y += cy * s.r * 0.8; } else if (ev.length) { x += cx * ev.length; y += cy * ev.length; } break;
      case "end": x = (ev.x ?? h.x) + cx * (ev.distance ?? 0); y = (ev.y ?? h.y) + cy * (ev.distance ?? 0); break;
      default: if (rect) { x += cx * off; y += cy * off; } break;
    }
    if (it.ahead) { x += cx * it.ahead; y += cy * it.ahead; }
    return { x, y, dir, reach };
  }

  /** pixelfx 的碎石預設是紫灰（#4a3f69），在森林地面上很突兀：統一換成土色（配方 opts.stone 可覆寫）。 */
  const groundTone = (name) => (typeof fx.meta(name)?.options?.stone === "string" ? { stone: "#4a4038" } : null);

  /** 重新上色時，刀光／爪擊的火花（sparks 選項，預設黃色）也跟著換成色盤最亮的幾階。 */
  const sparksOf = (name, palette) => (Array.isArray(fx.meta(name)?.options?.sparks) ? { sparks: [...palette].reverse().slice(0, fx.meta(name).options.sparks.length) } : null);

  /** 配方項目的顏色：native 原色 → pal 指定色盤 → color 指定色 → 呼叫者給的顏色（沒有就原色）。 */
  function paletteFor(it, col) {
    if (it.native) return null;
    if (it.pal) return it.pal;
    const c = it.color ? hexToRgb(it.color) : col;
    return c ? fxRamp(c, fx.paletteSize(it.fx)) : null;
  }

  /** 跟隨對象：true／"hero" 英雄、"entity" 事件的實體、"target" 目標。回傳每幀位置函式。 */
  function followFn(it, ev, world, dy, angleOffset) {
    if (!it.follow) return null;
    if (it.follow === "event") return ev.follow ?? null; // 事件自己給位置（像素座標 { x, y, angle }），例：刻輪光掃
    if (it.follow === true || it.follow === "hero") { // ahead：跟著英雄面向往前（槍口、手上的蓄力）
      const k = it.ahead ?? 0;
      return () => { const h = world.hero; return h ? { x: (h.x + Math.cos(h.dir) * k) * PX, y: (h.y + Math.sin(h.dir) * k) * PX + 2 + dy } : null; };
    }
    const e = entity(world, it.follow === "target" ? ev.targetId : ev.entityId ?? ev.targetId);
    if (!e) return null;
    return () => (e.alive !== false ? { x: e.x * PX, y: e.y * PX + dy, angle: it.turn ? e.dir + angleOffset : undefined } : null);
  }

  /**
   * 播放一份配方。ev：{ x, y, dir, shape, stage, mirror, seconds, entityId, targetId, fromX…toY, length, r }；
   * col：[r,g,b] 重新上色的顏色（null＝原色）；keyBase：持續區域（once）不重複產生用。回傳產生的實例。
   */
  function play(list, ev, world, col = null, keyBase = "") {
    const out = [];
    if (!list?.length) return out;
    const hero = world.hero;
    list.forEach((it0, i) => {
      let it = it0;
      if (!it?.fx) return;
      if (it.chance !== undefined && Math.random() > it.chance) return;
      const key = `${keyBase}:${i}`;
      if (it.once && looping.get(key) && !looping.get(key).fx.done()) return; // 持續區域：已經在播就不重播
      const a = anchor(it, ev, world);
      const adj = FX_ADJUST[it.fx] ?? {};
      const palette = paletteFor(it, col);
      const opts = { light: Math.min(adj.maxLight ?? 0.45, it.light ?? 0.3), ...(palette ? { palette, ...sparksOf(it.fx, palette) } : {}), ...groundTone(it.fx), ...(it.opts ?? {}) };
      if (it.turn) {
        // 鏡像（第二段、交替揮擊）：pixelfx 先鏡像再旋轉，所以角度多轉半圈、偏移反向
        const mirrored = it.flip ?? (ev.mirror || ev.stage === 1);
        opts.angle = mirrored ? a.dir + Math.PI - (adj.angleOffset ?? 0) : a.dir + (adj.angleOffset ?? 0);
        if (mirrored) opts.flip = true;
        if (it.rot) opts.angle += it.rot;
      } else if (it.flip) opts.flip = true;
      if (it.aim) opts.aim = a.dir;
      const sizeKey = it.fit === true ? adj.size : typeof it.fit === "string" ? it.fit : null;
      if (sizeKey) opts[sizeKey] = Math.max(4, a.reach * PX * (it.k ?? adj.k ?? 1));
      if (it.actor) { const act = actorOf(it.actor === "target" ? entity(world, ev.targetId) : entity(world, ev.entityId ?? ev.targetId)); if (act) opts.actor = act; else if (it.actor === "required") return; }
      const dy = it.dy ?? 0;
      const extra = { speed: it.speed ?? 1, skip: it.skip ?? 0, layer: it.layer ?? "front" };
      // 持續多久：once／hold 指定；循環特效（loop）沒指定就用 life（預設 0.6 秒）自動結束，一次性特效可用 life 提早淡出
      const meta = fx.meta(it.fx), loop = !!meta?.loop;
      // 一次性但很長（> 3 秒）的特效沒指定 life 時，2.2 秒後淡出（戰鬥節奏；不讓煙柱、火海殘留遮畫面）
      if (!loop && (meta?.duration ?? 0) / (it.speed ?? 1) > 3 && it.life === undefined && !it.once && !it.hold) it = { ...it, life: 2.2 };
      const hold = it.once === "seconds" ? (ev.seconds ?? 0.6) : it.once ?? (it.hold === "stance" || it.hold === "seconds" ? (ev.seconds ?? 0.6) : typeof it.hold === "number" ? it.hold : it.life ?? (loop && !["charge", "alive", "event"].includes(it.hold) ? 0.6 : null));
      const follow = followFn(it, ev, world, dy, adj.angleOffset ?? 0);
      if (follow) extra.follow = follow;
      if (it.hold === "charge") extra.until = () => hero.action?.kind !== "charge";
      else if (it.hold === "event") extra.until = ev.until ?? null;
      else if (it.hold === "alive") { const e = entity(world, ev.entityId ?? ev.targetId); extra.until = () => !e || e.alive === false || (ev.status && !e.statuses?.[ev.status]); }
      else if (hold) { const until = juice.time + hold; extra.until = () => juice.time > until; }
      const inst = fx.spawn(it.fx, a.x * PX, a.y * PX + dy, opts, extra);
      if (inst) { out.push(inst); if (it.once || it.hold === "alive") looping.set(key, inst); }
    });
    return out;
  }

  // ---------- 投射物（本體跟著飛、命中） ----------

  /** 投射物的配方：技能資料的 proj／hit → 敵人覆寫 → 樣式表 → 隊伍預設。 */
  function projectileInfo(p, world) {
    const def = p.skillId && world.content.has?.(p.skillId) ? world.content.get(p.skillId) : null;
    if (def?.fx?.pfx?.proj?.length) return { body: def.fx.pfx.proj, hit: def.fx.pfx.hit ?? null, col: hexToRgb(def.fx.color), skill: true, skillId: p.skillId };
    const src = entity(world, p.sourceId);
    const own = src?.contentId ? enemyRecipe(world, src.contentId, "proj") : null;
    const style = (own && (own[p.style] ?? own.default)) ?? PROJECTILE_FX[p.style] ?? PROJECTILE_FX[p.team === "hero" ? "heroDefault" : "enemyDefault"];
    const col = def?.fx?.color ? hexToRgb(def.fx.color) : style.color ? hexToRgb(style.color) : null;
    return { body: style.body, hit: style.hit ?? null, fizzle: style.fizzle ?? null, col, skillId: p.skillId ?? null };
  }

  /** draw_world.drawProjectile 每幀呼叫：還沒有本體特效就產生（模組還在載入時下一幀再試）。 */
  function ensureProjectile(p, world) {
    let b = bodies.get(p.id);
    if (!b) { b = { info: projectileInfo(p, world), insts: [] }; bodies.set(p.id, b); }
    const list = b.info.body ?? [];
    if (b.full) return;
    list.forEach((it, i) => {
      if (b.insts[i]) return;
      const adj = FX_ADJUST[it.fx] ?? {};
      const palette = paletteFor(it, b.info.col);
      const dy = it.dy ?? -6;
      const ang = () => (it.turn ? p.dir + (adj.angleOffset ?? 0) + (it.rot ?? 0) : 0);
      const opts = { light: it.light ?? 0.5, ...(palette ? { palette } : {}), ...(it.opts ?? {}), angle: ang() };
      if (it.fit === "radius" || it.fit === "size") opts[it.fit] = Math.max(2, (p.r ?? 0.3) * PX * (it.k ?? 1));
      const inst = fx.spawn(it.fx, p.x * PX, p.y * PX + dy, opts, {
        speed: it.speed ?? 1, layer: it.layer ?? "front",
        follow: () => (p.alive === false || !world.entities.includes(p) ? null : { x: p.x * PX, y: p.y * PX + dy, angle: it.turn ? ang() : undefined }),
      });
      b.insts[i] = inst ?? undefined;
    });
    b.full = list.every((_, i) => b.insts[i]); // 模組還在載入（spawn 回傳 null）：下一幀再補
  }

  /** projectile.spawn：先記下來源（結束時本體可能已經不在 world 裡）。 */
  function projectileSpawn(ev, world) {
    const p = entity(world, ev.projId);
    if (p && !bodies.has(p.id)) bodies.set(p.id, { info: projectileInfo(p, world), insts: [] });
  }

  /** projectile.end：命中特效（撞牆／打到目標）；飛到盡頭只播淡出（fizzle）。 */
  function projectileEnd(ev, world) {
    const b = bodies.get(ev.projId);
    bodies.delete(ev.projId);
    const info = b?.info ?? (PROJECTILE_FX[ev.style] ? { ...PROJECTILE_FX[ev.style], col: PROJECTILE_FX[ev.style].color ? hexToRgb(PROJECTILE_FX[ev.style].color) : null } : null);
    if (!info) return;
    const list = ev.reason === "range" ? info.fizzle : info.hit;
    if (list?.length) play(list, { x: ev.x, y: ev.y, dir: ev.dir }, world, info.col, `${info.skillId ?? ev.style}:hit`);
  }

  return {
    play, anchor, actorOf, actorOfSprite, enemyRecipe, zoneFxOf, ensureProjectile, projectileSpawn, projectileEnd,
    clear() { bodies.clear(); },
    /** 單一特效（格座標）。 */
    spawn(name, x, y, col, opts = {}, extra = {}) {
      const palette = col ? fxRamp(col, fx.paletteSize(name)) : undefined;
      return fx.spawn(name, x * PX, y * PX, { light: 0.35, ...(palette ? { palette } : {}), ...opts }, extra);
    },
  };
}
