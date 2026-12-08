// HD-2D 的房間物件（issue #38）：房間裡除了角色、敵人、投射物、地上物品以外看得到的東西，全部變成立牌（貼圖集的格）或地面記號。
//   房門（關著的區段：沿門線的荊棘＋光線）、出口（石環；開了是光圈）、傳送祭壇（石環＋光圈）、祭壇（台座＋晶核）、礦石、
//   商人、商人的貓、攤位中間的裝飾營火、房間修飾器的道具與祭壇、選項珠與混沌漩渦、遺魂與修飾器的不動實體（夢魘之石、伏擊召喚陣）、
//   遙憶的幻影、燃燒的樹、靈薄獄的外圍結晶。
// 畫法一律是舊畫面那一份（兩套畫面共用）：新風格精靈（PixelBuffer）直接放進格；舊畫面直接在畫布上畫的（礦石、修飾器、漩渦、結晶…）
//   經 canvas_cell.js 畫進格。會動的東西（脈動、旋轉、閃爍）切成固定幾格的循環（ANIM），上下浮是立牌的位移、半透明是淡出，不換格。
// 呼叫者：scene_desc.js（describeScene：roomEntity＝每個實體先問這裡、roomObjects＝實體之後）。純資料、node 裡可以跑；不改 world。
// 還沒做（docs/hd2d/S10_ROOM_OBJECTS.md）：房門／出口／傳送的 pixelfx 特效等 #34 的通用特效路徑（這裡先用簡單的光圈與荊棘代替）；營火的火焰同；
//   發光層很淡的光暈（< 0.5）進不了格，留給光影（#36）；受擊搖晃（舊畫面的 recoil）還沒有。

import { PX } from "../ground.js";
import { paintCanvasCell } from "./canvas_cell.js";
import { paintAltar, paintShrineCore, paintCampfireBase } from "../sprites/props.js";
import { paintMerchant, paintMerchantCat } from "../sprites/merchant_styled.js";
import { paintModLookArt, paintRoomPropArt, paintTreeFireArt } from "../room_object_art.js";
import { drawOre, drawChaosVortex, chaosVortices } from "../interact_marks.js";
import { createLimboFx } from "../limbo_fx.js";
import { doorLine, pointsAlong } from "../room_fx.js";
import { shopFire } from "../light_sources.js"; // 商人房攤位中間的裝飾營火位置（光源也用同一份）
import { enemyFrame } from "./frames.js";

/** 用舊畫面畫布畫法的格，畫布多大、腳底在哪（畫完會裁掉透明的邊）。 */
const BOX = { w: 72, h: 80, ax: 36, ay: 66 };

/** 會動的東西切成幾格的循環：period＝一圈幾秒、n＝幾格。 */
const ANIM = {
  ore: { period: 2.2, n: 12 }, soul: { period: Math.PI, n: 16 }, look: { period: 2.4, n: 12 },
  prop: { period: 2.4, n: 12 }, vortex: { period: 1.6, n: 16 }, fire: { period: 1.5, n: 12 }, flame: { period: 0.6, n: 6 },
};
/** 第幾格＋那一格代表的時間（phase＝每個東西錯開的秒數，不進格的鍵：同一種東西共用同一組格）。 */
function animFrame(time, kind, phase = 0) {
  const { period, n } = ANIM[kind];
  const k = ((Math.floor(((time + phase) / period) * n) % n) + n) % n;
  return { k, t: (k / n) * period };
}
const hash = (v) => { const s = Math.sin(v * 12.9898) * 43758.5453; return (s - Math.floor(s)) * 3; }; // 把位置／id 變成錯開的秒數

/** 新風格精靈的發光點（燈火、貓眼）照舊畫面的亮度直接燒進格（舊畫面畫在發光層；立牌只有不透明的像素）。 */
function bakeLights(res, alpha) {
  const { buf } = res;
  for (const L of res.lights ?? []) {
    for (let y = Math.floor(L.y - L.r); y <= Math.ceil(L.y + L.r); y++) for (let x = Math.floor(L.x - L.r); x <= Math.ceil(L.x + L.r); x++) {
      if (x < 0 || y < 0 || x >= buf.w || y >= buf.h || (x + 0.5 - L.x) ** 2 + (y + 0.5 - L.y) ** 2 > L.r * L.r) continue;
      const i = y * buf.w + x, d = buf.data[i];
      if (!(d >>> 24)) continue; // 只亮在身體上（透明的地方舊畫面是光暈，留給 #36）
      const mixc = (sh, c) => Math.round(((d >>> sh) & 255) * (1 - alpha) + c * alpha);
      buf.data[i] = ((255 << 24) | (mixc(16, L.c[2]) << 16) | (mixc(8, L.c[1]) << 8) | mixc(0, L.c[0])) >>> 0;
    }
  }
  return res;
}

/** 出口與傳送祭壇石環的一顆石頭（同舊畫面 drawSpecRoomMarks：底下深色、上面亮色）。 */
const stoneCell = (atlas, color, shade) => atlas.cell(`room:stone|${color}|${shade}`, () => paintCanvasCell({ w: 8, h: 8, ax: 3, ay: 5 }, (ctx, em, x, y) => {
  ctx.fillStyle = shade; ctx.fillRect(x - 2, y - 1, 5, 4);
  ctx.fillStyle = color; ctx.fillRect(x - 2, y - 2, 4, 3);
}));
/** 關著的房門的荊棘（同舊畫面手做房間 drawDoors 的封門荊棘：深色刺＋亮紅的尖）。f＝第幾格（尖端閃爍）。 */
const thornCell = (atlas, f) => atlas.cell(`room:thorn|${f}`, () => paintCanvasCell({ w: 24, h: 20, ax: 12, ay: 16 }, (ctx, em, x, y) => {
  for (let i = 0; i < 4; i++) {
    const px = x - 6 + i * 4 + Math.sin(f + i) * 1, top = y - 10 + (i % 3) * 2;
    ctx.fillStyle = "#3a1a14"; ctx.fillRect(Math.round(px), Math.round(top), 2, 12);
    em.fillStyle = `rgba(255,${100 + (i % 3) * 30},70,${0.6 + 0.3 * Math.sin(f * 2 + i)})`; em.fillRect(Math.round(px), Math.round(top), 1, 3);
  }
}));
/** 營火的火焰（暫代：1.10 是 pixelfx「fire/campfire」，等 #34 的通用特效路徑）。f＝第幾格。 */
const flameCell = (atlas, f) => atlas.cell(`room:flame|${f}`, () => paintCanvasCell({ w: 20, h: 24, ax: 10, ay: 20 }, (ctx, em, x, y) => {
  const tongues = [[-3, 7], [0, 11], [3, 8]];
  tongues.forEach(([dx, h], i) => {
    const hh = h + Math.round(2 * Math.sin(f * 1.1 + i * 2));
    ctx.fillStyle = "#c8401a"; ctx.beginPath(); ctx.moveTo(x + dx - 2.5, y); ctx.lineTo(x + dx, y - hh); ctx.lineTo(x + dx + 2.5, y); ctx.closePath(); ctx.fill();
    ctx.fillStyle = "#ffb040"; ctx.beginPath(); ctx.moveTo(x + dx - 1.2, y); ctx.lineTo(x + dx, y - hh * 0.6); ctx.lineTo(x + dx + 1.2, y); ctx.closePath(); ctx.fill();
  });
  ctx.fillStyle = "#fff0b0"; ctx.fillRect(x - 1, y - 3, 2, 2);
}));

const limboFxCache = { juice: { time: 0 } };
const limboFx = createLimboFx(limboFxCache); // 只用它的外圍結晶清單（shards：照房間種子，跟舊畫面同一份）與畫法（drawShard）
const q = (v, step) => Math.round(v / step) * step;

/**
 * 實體先問這裡：房間物件的實體（礦石、遺魂、修飾器的不動實體、遙憶的幻影、商人身體）畫好就回傳 true（scene_desc.js 就不再當敵人或替身畫）。
 * env＝{ time, atlas, card, shadow, offset, spriteAsset, poses }（scene_desc.js 的小工具）。
 */
export function roomEntity(ent, world, env) {
  const { time, atlas, card, shadow } = env;
  if (ent.type === "prop" && ent.kind === "merchantBody") return true; // 商人身體（敲竹槓）不畫：商人本身另外畫（同 1.10）
  if (ent.look) { // 遺魂、夢魘之石、伏擊召喚陣（同 1.10 drawModLook）
    const soul = ent.look === "soul";
    const a = animFrame(time, soul ? "soul" : "look", hash(ent.id));
    const cracks = ent.maxHp > 0 ? 1 - ent.hp / ent.maxHp : 0;
    const qc = ent.look === "ambushSpawner" ? Math.round(cracks * 28) / 28 : Math.round(cracks * 8) / 8; // 召喚陣的生命條 28 像素寬；裂縫最多 8 條
    const cell = atlas.cell(`room:look|${ent.look}|${qc}|${a.k}`, () => paintCanvasCell(BOX, (ctx, em, x, y) => paintModLookArt(ctx, em, { look: ent.look, id: 0, hp: ent.maxHp * (1 - qc), maxHp: ent.maxHp || 1 }, x, y, a.t, 0)));
    card(ent.id, "roomLook", cell, ent.x, ent.y);
    shadow(ent.x, ent.y + 2 / PX, (soul ? 8 : ent.look === "ambushSpawner" ? 14 : 12) / PX, (soul ? 3 : ent.look === "ambushSpawner" ? 5 : 4) / PX, 0.38);
    return true;
  }
  if (ent.type !== "prop") return false;
  if (ORE[ent.kind]) { // 礦石（金礦石、夢塵石；同 1.10 interact_marks.js drawOre）
    const a = animFrame(time, "ore", hash(ent.id));
    const n = Math.round((ent.maxHp > 0 ? (ent.maxHp - ent.hp) / ent.maxHp : 0) * 4); // 裂痕條數（同 drawOre）
    const cell = atlas.cell(`room:ore|${ent.kind}|${n}|${a.k}`, () => paintCanvasCell(BOX, (ctx, em, x, y) => drawOre(ctx, em, { kind: ent.kind, id: 0, x: 0, y: 0, hp: 4 - n, maxHp: 4 }, { x: -x, y: -y }, a.t)));
    card(ent.id, "ore", cell, ent.x, ent.y);
    shadow(ent.x, ent.y + 1 / PX, 11 / PX, 4 / PX, 0.35);
    return true;
  }
  if (ent.kind === "phantom") { // 遙憶的幻影：半透明的敵人身影（姿勢在 view.js 的更新步驟算，同 1.10 drawGoldStone）
    const cell = enemyFrame(atlas, ent, env.spriteAsset(ent.contentId), env.poses.get(ent.id));
    card(ent.id, "phantom", cell, ent.x, ent.y, { fade: Math.round((0.42 + 0.12 * Math.sin(time * 3 + ent.id)) * 1000) / 1000 });
    return true;
  }
  return false;
}
const ORE = { goldStone: true, dreamStone: true };

/**
 * 實體之後：房間本身與 world.loot 的東西。env＝{ time, atlas, card, shadow, offset, ground（地面記號的陣列，ground_marks.js） }。
 */
export function roomObjects(world, env) {
  const { time, atlas, card, shadow, offset, ground } = env;
  const room = world.room, loot = world.loot ?? {};

  // 出口與傳送祭壇的石環（同 1.10 drawSpecRoomMarks；石頭在地面上真的圓上）＋特效的暫代（1.10 是 pixelfx：room_fx.js）
  if (room.grid && room.exitAt) {
    const ring = (id, x, y, r, n, color, shade) => {
      const cell = stoneCell(atlas, color, shade);
      for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2; card(`${id}:${i}`, id.startsWith("exit") ? "exitStone" : "linkStone", cell, x + Math.cos(a) * r, y + Math.sin(a) * r); }
    };
    const ex = room.exitAt, open = !!world.flags.exitOpen;
    ring("exit", ex.x, ex.y, 1.3, 10, open ? "#8fa6a0" : "#5e5a52", "#22201c");
    room.links.forEach((l, i) => ring(`link${i}`, l.from.x, l.from.y, 0.8, 8, "#7d7890", "#1e1c26"));
    const pulse = 0.5 + 0.5 * Math.sin(time * 2.4);
    if (open) { // 出口開了：傳送門（樞光庭門廊的門敲之前是符文圈）
      const rune = room.exitKind === "primusDoor" && !world.primusDoor;
      const c = rune ? [170, 140, 255] : [120, 240, 220];
      ground.push({ shape: "disc", x: ex.x, y: ex.y, r: 1.05, color: [...c, 0.18 + 0.1 * pulse], glow: true, fx: rune ? "arcane/rune-circle" : "arcane/portal" });
      ground.push({ shape: "ring", x: ex.x, y: ex.y, r: 1.05, w: 0.12, color: [...c, 0.6 + 0.3 * pulse], glow: true });
    }
    for (const l of room.links) ground.push({ shape: "ring", x: l.from.x, y: l.from.y, r: 0.62, w: 0.08, color: [170, 140, 255, 0.45 + 0.25 * pulse], glow: true, fx: "arcane/rune-circle" });
    // 關著的區段房門：沿門線的光線（符文圈的暫代）＋荊棘立牌（同 room_fx.js：門線每 3.2 格一個符文圈、每 7 格一叢荊棘）
    for (const s of room.sections ?? []) {
      if (room.activeSection !== s || !s.doors.length) continue;
      s.doors.forEach((d, di) => {
        const [p0, p1] = doorLine(d.corners);
        ground.push({ shape: "line", x: p0[0], y: p0[1], x1: p1[0], y1: p1[1], w: 0.18, color: [190, 120, 255, 0.45 + 0.25 * pulse], glow: true, fx: "arcane/rune-circle" });
        pointsAlong(d.corners, 1).forEach((p, i) => card(`door${s.index}:${di}:${i}`, "doorThorn", thornCell(atlas, animFrame(time + i * 0.37, "flame").k), p.x, p.y));
      });
    }
  }

  // 祭壇：台座＋晶核（同 1.10 drawAltar；光柱是 pixelfx，等 #34）
  const shrine = loot.shrine;
  if (shrine) {
    card("altar", "altar", atlas.cell("room:altar", paintAltar), shrine.x, shrine.y, { offset: offset(0, 4) });
    shadow(shrine.x, shrine.y + 2 / PX, 12 / PX, 4 / PX, 0.38);
    const live = !!world.flags.altarReady, bob = live ? Math.sin(time * 2.4) * 1.5 : 0;
    card("altarCore", "altarCore", atlas.cell(`room:shrineCore|${shrine.type}`, () => paintShrineCore(shrine.type)), shrine.x, shrine.y, { offset: offset(0, -12 + bob), fade: live ? 1 : 0.35, layer: 1 });
  }

  // 商人（同 1.10 drawMerchant：16 格的循環，提燈燒進格）＋攤位中間的裝飾營火（位置：light_sources.js 的 shopFire）
  if (loot.merchant && !loot.merchantHidden) {
    const m = loot.merchant, cycle = Math.floor(time * 8) % 16;
    card("merchant", "merchant", atlas.cell(`room:merchant|${cycle}`, () => bakeLights(paintMerchant({ cycle }), 0.7)), m.x, m.y);
    shadow(m.x, m.y + 1 / PX, 9 / PX, 3.2 / PX, 0.38);
  }
  const fire = shopFire(world);
  if (fire) {
    card("campfire", "campfire", atlas.cell("room:campfire", paintCampfireBase), fire.x, fire.y, { offset: offset(0, 4) });
    card("campfireFlame", "campfireFlame", flameCell(atlas, animFrame(time, "flame").k), fire.x, fire.y, { offset: offset(0, 2), layer: 1 });
  }

  // 房間修飾器的道具與祭壇（同 1.10 drawRoomProp）、選項珠
  (loot.props ?? []).forEach((p, i) => {
    const id = `prop${i}`;
    if (p.kind === "cat") {
      const cycle = Math.floor(time * 8 + p.x * 3) % 16;
      card(id, "cat", atlas.cell(`room:cat|${cycle}|${p.used ? 1 : 0}`, () => bakeLights(paintMerchantCat({ cycle, used: !!p.used }), 0.55)), p.x, p.y);
      shadow(p.x, p.y + 1 / PX, 6 / PX, 2.2 / PX, 0.3);
      return;
    }
    const a = animFrame(time, "prop", hash(p.x));
    const norm = { kind: p.kind, used: !!p.used, lockedNow: !!p.lockedNow, offer: p.offer ? 1 : 0, strength: p.strength ?? 0, source: p.source ?? "", blessed: !!p.blessed, x: 0 };
    const key = `room:prop|${norm.kind}|${+norm.used}|${+norm.lockedNow}|${norm.offer}|${norm.strength}|${norm.source}|${+norm.blessed}|${a.k}`;
    card(id, "roomProp", atlas.cell(key, () => paintCanvasCell(BOX, (ctx, em, x, y) => paintRoomPropArt(ctx, em, norm, x, y, a.t))), p.x, p.y);
    shadow(p.x, p.y + 2 / PX, 10 / PX, 4 / PX, 0.38);
  });
  for (const v of chaosVortices(world)) { // 混沌漩渦（3 選 1 的上方，浮在空中；同 1.10 drawChaosVortex）
    const a = animFrame(time, "vortex", hash(v.x));
    const cell = atlas.cell(`room:vortex|${v.corrupted ? 1 : 0}|${a.k}`, () => paintCanvasCell(BOX, (ctx, em, x, y) => drawChaosVortex(ctx, em, { x: 0, y: 0, corrupted: v.corrupted }, { x: -x, y: -y }, a.t)));
    card(`vortex${v.group}`, "vortex", cell, v.x, v.y);
  }
  (world.burningTrees ?? []).forEach((tr, i) => { // 燃燒的樹（林火）：樹根周圍的火苗
    const a = animFrame(time, "fire", hash(i));
    const r = Math.round(tr.r * PX) / PX;
    card(`burning${i}`, "treeFire", atlas.cell(`room:treeFire|${r}|${a.k}`, () => paintCanvasCell(BOX, (ctx, em, x, y) => paintTreeFireArt(em, x, y, r, a.t))), tr.x, tr.y, { sortY: tr.y + 0.1 });
  });

  // 靈薄獄：外圍的暗紅結晶（同 1.10 limbo_fx.js：位置照房間種子；大小、傾斜切成幾階，格才不會每片一張）
  for (const [i, d] of limboFx.shards(world).entries()) {
    const n = { x: 0, y: 0, size: q(d.size, 0.1), lean: q(d.lean, 0.15), phase: 0, kind: d.kind };
    limboFxCache.juice.time = 0;
    const cell = atlas.cell(`room:limboShard|${n.kind}|${n.size}|${n.lean}`, () => paintCanvasCell({ w: 32, h: 32, ax: 16, ay: 26 }, (ctx, em, x, y) => limboFx.drawShard(ctx, em, n, { x: -x, y: -y })));
    card(`limbo${i}`, "limboShard", cell, d.x, d.y);
    shadow(d.x, d.y + 1 / PX, ((d.kind ? 5 : 4) * d.size + 2) / PX, 2 / PX, 0.45);
  }
}
