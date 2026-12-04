// 特效播放器（全遊戲共用）：把一份「特效配方」（陣列，每項一個 pixelfx 特效）依事件位置、方向、判定範圍播出來。
// 配方資料在 src/content/fx_recipes.js（事件、英雄、投射物、範圍攻擊、敵人）與 src/content/skill_fx_recipes.js（記憶、精華）。
// 呼叫者：skill_fx.js、area_hit_fx.js、event_fx.js、mirage_fx.js、draw_world.js（投射物本體）。規則：docs/FX_PIPELINE.md。
// 純顯示層：特效自己的隨機數不影響模擬。

import { PX } from "./ground.js";
import { PROJECTILE_FX, ENEMY_FX, ZONE_FX } from "../content/fx_recipes.js";
import { heroById, isActiveHero } from "../sim/heroes.js";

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
  "melee/sword-slash": { size: "radius", k: 0.85, angleOffset: 0.75, hand: [6, -26], lift: -6 },
  // float＝「漂浮型」特效的本體畫在原點（地面）上方幾像素；拿來當投射物本體時往下補回來，本體才會對準真正的投射物（使用者 2026-12-04：淨泡的水球位置不對）。只影響投射物本體（ensureProjectile）。
  "water/water-orb": { float: 52 }, "arcane/arcane-orb": { float: 52 }, "shadow/void-orb": { float: 62 }, "lightning/ball-lightning": { float: 42 },
  // 交叉斬、爪擊、連刺：只補「垂直於方向」的那段高度（交叉點／爪痕／大斬在原點前方 24–39 像素：配方把這段當成往前的打擊距離，保留）。
  //   turnOnly＝只在旋轉時補（不旋轉的用法本來就是側視的手高，例：燼角伏獸抓住）。
  //   槌擊（hammer-smash）不補：它砸在地面線上、碎石往下掉，旋轉後重力方向也跟著轉，偏移補不回來 → 配方改用 face（只左右鏡像）。
  "melee/double-slash": { angleOffset: 0.4, hand: [0, -23], lift: -6, turnOnly: true },
  "melee/claw-swipe": { hand: [0, -21], lift: -6, turnOnly: true },
  "melee/dagger-flurry": { hand: [0, -26], lift: -6, turnOnly: true },
  "melee/spin-slash": { size: "radius", k: 0.9 },
  // hand＝側視人物「手上」的發射點（pixelfx 程式裡的 HX/HY，相對原點的像素）；lift＝補正後往上抬幾像素（沒寫 dy 時用）。見 handShift。
  "melee/thrust": { size: "reach", k: 1, hand: [9, -20], lift: -6 },
  "melee/whip-crack": { size: "length", k: 1, hand: [11, -21], lift: -6 },
  "arcane/spell-charge": { hand: [15, -22], lift: -10 },
  "lightning/charge-up": { hand: [15, -21], lift: -10 },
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
  "custom/ground-zone": { size: "radius", k: 1 },
  "custom/guard-arc": { size: "radius", k: 1 },
};

/**
 * 側視「手上」特效的位置補正（2026-11-30 稽核 C0）：pixelfx 把手放在原點右 hx、上 hy 像素，painter 先鏡像再旋轉，
 * 所以這段偏移會跟著角度轉（朝左時掛到腳下、朝上下時偏到側邊）。回傳要加到產生位置的像素位移：
 * 把手轉到同樣的角度後扣掉 → 發射點正好落在錨點（判定形狀的起點／中心），再由 lift／dy 統一往上抬到手的高度。
 */
export function handShift(name, angle = 0, flip = false, turned = true) {
  const adj = FX_ADJUST[name], h = adj?.hand;
  if (!h || (adj.turnOnly && !turned)) return { x: 0, y: 0 };
  const hx = (flip ? -1 : 1) * h[0], c = Math.cos(angle), s = Math.sin(angle);
  return { x: -(hx * c - h[1] * s), y: -(hx * s + h[1] * c) };
}

/** 一份配方（或 { 變體: 配方 } 表）用到的所有特效名稱（預先載入用）。 */
export function fxNamesOf(value, out = []) {
  if (Array.isArray(value)) { for (const it of value) if (it && typeof it.fx === "string") out.push(it.fx); else fxNamesOf(it, out); }
  else if (value && typeof value === "object") for (const v of Object.values(value)) fxNamesOf(v, out);
  return out;
}

// ---------- 英雄身上的持續型增益（使用者指示 2026-12-03：持續型增益期間身上要有特效） ----------
// 配方項目寫 follow: true 加上下面的 hold，特效就跟著英雄撐到增益結束，而且每位英雄只會有一份（寫死秒數的 hold: 1.2 不算，照舊）：
//   "seconds"／"stance"：照事件的秒數（只會照時間結束、事件秒數就是增益長度的增益）。
//   "state"＋state: "欄位"：這個技能的 skill.state[欄位] 還是未來的 tick 就持續（例 until、activeUntil）。
//   "buff"＋buff: "key 開頭"（可給陣列）：英雄身上還有這個 key 開頭的限時加成就持續（hero.buffs；精華的 hero.ecrTimed／elArmor／elStats。key 常帶槽位字尾，例 galeq）。
//   "override"：英雄的普攻還被換成別的（hero.basicOverride，例：風痕的前衝斬）就持續。
// 後三種直接讀模擬狀態：增益被用掉、提早結束、被刷新或延長，特效都跟著對（事件的秒數做不到）。
// 加 self: true：事件有 targetId 而且不是這位英雄（增益給了召喚物）就不播。
// 配方零件在 src/content/buff_fx.js（orbitAura、riseAura、ringAura、glintAura、heldFx）。

/** 事件比狀態早到時等多久（秒）：影能狂飆的攻速在蓄勢後才開始；多人客端預演的事件比房主的狀態早。等不到就收掉。配方可用 grace 覆寫。 */
const BUFF_GRACE = 1.5;

const TIMED_HOLDS = ["seconds", "stance"], WATCHED_HOLDS = ["state", "buff", "override"];

/** 這個配方項目是不是「跟著英雄、撐一段時間」的（每位英雄各登記一份，不疊加）。 */
const isHeroHeld = (it) => (it.follow === true || it.follow === "hero") && !it.once && !it.sustain && [...TIMED_HOLDS, ...WATCHED_HOLDS].includes(it.hold);

/** 用 id 找英雄（換配裝會重建英雄物件，所以每次重新找，不留物件）；倒下、倒地、離開這一局＝不在了（src/sim/heroes.js 的規則）。 */
const heroOf = (world, id) => (world.heroes ? heroById(world, id) : world.hero?.id === id ? world.hero : null); // 每幀都會問：多人房間不能在沒指定英雄時讀 world.hero
const heroGone = (h) => !isActiveHero(h);

/** 增益還在不在（只讀模擬狀態；hold "state"／"buff"／"override" 用，測試與檢查工具也用）。同一個技能裝在兩個槽時，任何一個還在就算。 */
export function heroBuffActive(world, hero, it, skillId) {
  if (heroGone(hero)) return false;
  if (it.hold === "override") return hero.basicOverride?.until > world.tick && Number.isFinite(hero.basicOverride.until); // Infinity＝角色天生的普攻（羽刃、鎖定），不是增益
  if (it.hold === "state") return Object.values(hero.skills ?? {}).some((sk) => sk && sk.id === skillId && sk.state?.[it.state] > world.tick);
  const heads = [].concat(it.buff ?? []), on = (key) => typeof key === "string" && heads.some((head) => key.startsWith(head));
  return (hero.buffs ?? []).some((b) => on(b.key) && b.until > world.tick)
    || Object.entries(hero.ecrTimed ?? {}).some(([key, v]) => on(key) && !v.ended)
    || Object.keys(hero.elArmor ?? {}).some(on) || Object.keys(hero.elStats ?? {}).some(on);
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
    a = { sprite: true, mask: { w, h, data }, pixels: px, x: -Math.round(s.ax), y: -Math.round(s.ay), w, h, k: 2, head: [0, -Math.round(s.top ?? s.ay)], chest: [0, -Math.round((s.top ?? s.ay) * 0.65)] };
    actorCache.set(s.canvas, a);
    return a;
  }
  const actorOf = (e, world) => (e && e.type === "enemy" && rc.spriteOf ? actorOfSprite(rc.spriteOf(e)) : e && e.type === "hero" && rc.heroSpriteOf ? actorOfSprite(rc.heroSpriteOf(e, world)) : null);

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
    const reach = it.fitTo ? ev[it.fitTo] ?? 1 : rect ? s.length : s?.r ?? ev.r ?? ev.length ?? it.size ?? 1; // fitTo：大小改看事件的某個欄位（例：distance）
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
      const heroId = world.hero?.id; // 建立特效當下的英雄（多人：施放的那位）。記 id 不記物件：換配裝會重建英雄物件，id 不變
      const who = () => world.entities.find((e) => e.id === heroId && e.type === "hero" && e.alive !== false) ?? world.hero;
      const dx = it.dx ?? 0; // dx：水平位移（像素；例：迴刃拉伸後的圓心補正）
      return () => { const h = who(); return h ? { x: (h.x + Math.cos(h.dir) * k) * PX + dx, y: (h.y + Math.sin(h.dir) * k) * PX + 2 + dy } : null; };
    }
    const e = entity(world, it.follow === "target" ? ev.targetId : ev.entityId ?? ev.targetId);
    if (!e) return null;
    const k = it.ahead ?? 0; // ahead：跟著實體面向往前（例：燧紋守者奔燧的身前判定區）
    return () => (e.alive !== false ? { x: (e.x + Math.cos(e.dir ?? 0) * k) * PX, y: (e.y + Math.sin(e.dir ?? 0) * k) * PX + dy, angle: it.turn ? e.dir + angleOffset : undefined } : null);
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
      const a = anchor(it, ev, world);
      // 持續區域：已經在播就不重播。perSpot：鍵含位置（沿路留下的毒霧、四處落下的墨點不會被第一個擋掉，稽核 B11／B12；
      //   只給「每次落在不同地方」的配方用：跟著英雄重複發的區域若含位置，每走一格就會多一份）
      const key = it.once && it.perSpot ? `${keyBase}:${i}@${Math.round(a.x)},${Math.round(a.y)}` : `${keyBase}:${i}`;
      if (it.once && looping.get(key) && !looping.get(key).fx.done()) return;
      // 跟著英雄的持續型增益：每位英雄各一份（鍵含英雄 id：多人時隊友施放同一招不會互相蓋掉）。
      //   這裡的 hero＝world.hero＝發出這個事件的英雄：多人時 mp_session.drawEvents 處理每一段事件前把焦點換成那位英雄。
      //   看模擬狀態的還在播就不重播（增益被刷新、延長時它自己會跟著延長）；看秒數的重新施放時換成新的一份（不疊兩份）。
      const watched = WATCHED_HOLDS.includes(it.hold);
      const heldKey = isHeroHeld(it) && hero ? `${keyBase}:${i}@hero${hero.id}` : null;
      if (heldKey && it.self && ev.targetId !== undefined && ev.targetId !== hero.id) return; // self：事件指明受益者不是這位英雄（蛇紋祝禱祝福的是召喚物）就不播
      if (heldKey) {
        const cur = looping.get(heldKey);
        if (cur && !cur.fx.done() && !cur.ending) { if (watched) return; cur.fx.stop(); }
      }
      const adj = FX_ADJUST[it.fx] ?? {};
      const palette = paletteFor(it, col);
      const opts = { light: Math.min(adj.maxLight ?? 0.45, it.light ?? 0.3), ...(palette ? { palette, ...sparksOf(it.fx, palette) } : {}), ...groundTone(it.fx), ...(it.opts ?? {}) };
      if (it.turn) {
        // 鏡像（第二段、交替揮擊）：pixelfx 先鏡像再旋轉，所以角度多轉半圈、偏移反向
        const mirrored = it.flip ?? (ev.mirror || ev.stage === 1);
        opts.angle = mirrored ? a.dir + Math.PI - (adj.angleOffset ?? 0) : a.dir + (adj.angleOffset ?? 0);
        if (mirrored) opts.flip = true;
        if (it.rot) opts.angle += it.rot;
      } else if (it.face) { if (Math.cos(a.dir) < -0.01) opts.flip = true; } // face：不旋轉、只依左右面向鏡像（側視的盾牌：轉成俯視會橫躺）
      else if (it.flip) opts.flip = true;
      if (it.aim) opts.aim = a.dir;
      for (const k of it.evOpts ?? []) { const v = ev[k] ?? ev.shape?.[k]; if (v !== undefined) opts[k] = v; } // evOpts：把事件欄位（沒有就看判定形狀 shape）原樣交給特效選項（例：格擋範圍、扇形判定的 halfArc）
      const sizeKey = it.fit === true ? adj.size : typeof it.fit === "string" ? it.fit : null;
      if (sizeKey) opts[sizeKey] = Math.max(4, a.reach * PX * (it.k ?? adj.k ?? 1));
      if (it.fitWidth && ev.shape?.width) opts[it.fitWidth] = ev.shape.width * PX; // 矩形判定的寬也交給特效（custom/claw-rake）
      // actor：特效要畫「身體」時用誰的精靈——"target"＝事件的目標、"hero"＝施放的英雄、其他（"required"…）＝事件的實體。沒給的話 pixelfx 會畫自己的替身人形。
      if (it.actor) { const act = actorOf(it.actor === "hero" ? hero : it.actor === "target" ? entity(world, ev.targetId) : entity(world, ev.entityId ?? ev.targetId), world); if (act) opts.actor = act; else if (it.actor === "required") return; }
      const handOn = adj.hand && (!adj.turnOnly || it.turn);
      const dy = it.dy ?? (handOn ? adj.lift : 0) ?? 0;
      const shift = handShift(it.fx, opts.angle ?? 0, !!opts.flip, !!it.turn);
      // sustain：事件一直來（引導光束每次判定）就延長同一個實例、更新長度與角度，停了 life 秒後才淡出（不會每次重播起手）
      if (it.sustain) {
        const cur = looping.get(key);
        if (cur && !cur.fx.done() && cur.keepUntil !== undefined) {
          if (sizeKey) cur.fx.options[sizeKey] = opts[sizeKey];
          if (opts.angle !== undefined) cur.fx.options.angle = opts.angle;
          if (!cur.follow) { cur.x = a.x * PX + shift.x; cur.y = a.y * PX + dy + shift.y; }
          cur.keepUntil = juice.time + (it.life ?? 0.3);
          out.push(cur);
          return;
        }
      }
      const extra = { speed: it.speed ?? 1, skip: it.skip ?? 0, layer: it.layer ?? "front" };
      // scale：固定倍率；fitScale：特效原本的半徑（像素）→ 依判定大小（a.reach × k）換算倍率（沒有大小選項的 vendor 特效，src/render/pixelfx_scale.js）
      if (it.fitScale) extra.scale = Math.max(0.25, Math.min(2.5, (a.reach * PX * (it.k ?? 1)) / it.fitScale));
      else if (it.scale) extra.scale = it.scale;
      if (it.stretchY) extra.scaleY = (extra.scale ?? 1) * (typeof it.stretchY === "string" ? ev[it.stretchY] ?? 1 : it.stretchY); // 上下另外拉伸（數字，或事件欄位名）
      // 持續多久：once／hold 指定；循環特效（loop）沒指定就用 life（預設 0.6 秒）自動結束，一次性特效可用 life 提早淡出
      const meta = fx.meta(it.fx), loop = !!meta?.loop;
      // 一次性但很長（> 3 秒）的特效沒指定 life 時，2.2 秒後淡出（戰鬥節奏；不讓煙柱、火海殘留遮畫面）
      if (!loop && (meta?.duration ?? 0) / (it.speed ?? 1) > 3 && it.life === undefined && !it.once && !it.hold) it = { ...it, life: 2.2 };
      const hold = it.once === "seconds" ? (ev.seconds ?? 0.6) : it.once ?? (it.hold === "stance" || it.hold === "seconds" ? (ev.seconds ?? 0.6) : typeof it.hold === "number" ? it.hold : it.life ?? (loop && !["charge", "alive", "event", "action", ...WATCHED_HOLDS].includes(it.hold) ? 0.6 : null));
      const follow = followFn(it, ev, world, dy, adj.angleOffset ?? 0);
      if (follow) extra.follow = handOn ? () => { const p = follow(); if (!p) return null; const sh = handShift(it.fx, p.angle ?? opts.angle ?? 0, !!opts.flip, !!it.turn); return { ...p, x: p.x + sh.x, y: p.y + sh.y }; } : follow;
      if (it.hold === "charge") extra.until = () => hero.action?.kind !== "charge";
      else if (it.hold === "action") extra.until = () => hero.action?.kind !== it.action; // 英雄動作（it.action）還在就持續：時間會被延長的型態（化焰球，稽核 B14）
      else if (it.hold === "event") extra.until = ev.until ?? null;
      else if (it.hold === "alive") { const e = entity(world, ev.entityId ?? ev.targetId); extra.until = () => !e || e.alive === false || (ev.status && !e.statuses?.[ev.status]); }
      else if (watched && heldKey) {
        // 增益還在就持續；先等它出現（最多 grace 秒），出現過又不在了＝結束（用掉、提早結束、時間到、英雄倒下）
        const heroId = hero.id, giveUp = juice.time + (it.grace ?? BUFF_GRACE);
        let seen = false;
        extra.until = () => { const on = heroBuffActive(world, heroOf(world, heroId), it, ev.skillId); seen ||= on; return !on && (seen || juice.time > giveUp || heroGone(heroOf(world, heroId))); };
      } else if (hold && heldKey) { const heroId = hero.id, until = juice.time + hold; extra.until = () => juice.time > until || heroGone(heroOf(world, heroId)); } // 看秒數的：英雄倒下也收掉
      else if (hold || watched) { const until = juice.time + (hold || 0.6); extra.until = () => juice.time > until; } // watched 卻沒跟著英雄（配方寫錯）：當成 0.6 秒，不會永遠留著
      let made = null;
      if (it.sustain) extra.until = () => juice.time > (made?.keepUntil ?? 0);
      if (heldKey && extra.until) { const over = extra.until; extra.until = () => { if (!over()) return false; if (made) made.ending = true; return true; }; } // ending：正在淡出，不算「還在播」
      const inst = fx.spawn(it.fx, a.x * PX + shift.x + (it.dx ?? 0), a.y * PX + dy + shift.y, opts, extra);
      if (inst) {
        out.push(inst);
        if (heldKey) { made = inst; looping.set(heldKey, inst); }
        if (it.sustain) { made = inst; inst.keepUntil = juice.time + (it.life ?? 0.3); }
        if (it.once || it.sustain || it.hold === "alive") {
          looping.set(key, inst);
          if (looping.size > 400) for (const [k, v] of looping) if (v.fx.done()) looping.delete(k); // 位置鍵會越來越多：清掉播完的
        }
      }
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
      const dy = (it.dy ?? -6) + (it.turn ? 0 : adj.float ?? 0); // 漂浮型本體（float）：往下補，球心對準投射物
      const ang = () => (it.turn ? p.dir + (adj.angleOffset ?? 0) + (it.rot ?? 0) : 0);
      const opts = { light: it.light ?? 0.5, ...(palette ? { palette } : {}), ...(it.opts ?? {}), angle: ang() };
      if (it.fit === "radius" || it.fit === "size") opts[it.fit] = Math.max(2, (p.r ?? 0.3) * PX * (it.k ?? 1));
      if (p.waveSide !== undefined) opts.side = p.waveSide; // 左右交替的斬波（斷潮架式；只有 custom/sword-wave 讀）
      const sh = () => handShift(it.fx, opts.angle ?? 0, false, !!it.turn); // 手上特效當本體：發射點對到投射物位置（C0）
      const inst = fx.spawn(it.fx, p.x * PX + sh().x, p.y * PX + dy + sh().y, opts, {
        speed: it.speed ?? 1, layer: it.layer ?? "front",
        follow: () => (p.alive === false || !world.entities.includes(p) ? null : { x: p.x * PX + sh().x, y: p.y * PX + dy + sh().y, angle: it.turn ? ang() : undefined }),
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
    return info; // 給 event_fx 判斷要不要震（skill_fx.js projectileHit）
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
