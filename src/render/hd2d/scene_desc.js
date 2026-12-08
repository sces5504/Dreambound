// HD-2D 的場景描述：給定世界、畫面狀態、畫面時間、鏡頭姿態，產生「這一幀要畫什麼、放在哪裡」的純資料，交給 three_scene.js 畫。
// 呼叫者：view.js（每幀）、tests/hd2d_scene.mjs（快照）。不碰 three.js、不碰畫布，node 裡可以跑；規則（位置、前後順序、淡出、位移）都寫在這一層。
// 這一版（#31）：英雄、出手中的武器、敵人、召喚物、投射物（暫代的光球）、地上物品、回復球、手上的物品都是立牌（貼圖集的格）；
// 地上的影子；敵人招式的預警（照判定形狀平貼在地上，最簡單的畫法，#33 重做）。還沒有的：特效（#34）、房間物件（#38；先用圓點替身）、光影（#36）。

import { BORDER, PX } from "../ground.js";
import { TELEGRAPH_COLORS } from "../vfx.js";
import { clockNow } from "../../sim/areas.js";
import { heroFrame, weaponFrame, enemyFrame, itemFrame, pickupFrame, projectileFrame } from "./frames.js";

/** 立牌後仰的角度＝俯角：整片面向鏡頭（docs/HD2D.md 決定 17）。 */
const FACE_CAMERA = (pose) => pose.pitch;

/** 投射物離地多高（世界單位）：舊畫面的本體畫在地上那一點的上方一點。 */
const PROJECTILE_LIFT = 0.4;

/** 舊畫面的影子是「假斜視」壓扁的橢圓；畫在真的地面上前後稍微拉長一點才像（使用者 2026-12：地上的圈縱向稍微拉長，不要畫成正圓）。 */
const SHADOW_DEPTH = 1.25;

const r3 = (n) => Math.round(n * 1000) / 1000;

/**
 * world＝房間（單人或多人客端的觀看世界，只讀）；time＝畫面時間（秒）；pose＝這一幀畫出來的鏡頭（camera.js cameraPose）；
 * atlas＝貼圖集（atlas.js）；spriteAsset(contentId)＝素材清單裡這個東西的精靈 { painter, look, palette }；
 * poses＝更新步驟算好的敵人姿勢（實體 id → 姿勢，enemy_pose.js）；telegraphs＝預警（vfx.js 的 telegraphs，事件建立、更新步驟同步形狀）。
 * 回傳 { room, camera, ground, billboards, shadows, telegraphs, standIns }；沒有房間＝null。
 *
 * 立牌：{ id, kind, frame（格的鍵）, foot（腳底的世界位置）, size（世界單位）, anchor（腳底在格裡的比例，從左上）, flipX, lean, fade, sortY,
 *         offset?（世界單位：x 往右、y 往上，沿著立牌平面；浮動、跳躍、武器握的位置）, white?（0–1 變白：冰凍、無敵閃爍）, clip?（從腳往上只露出幾成：出生）, layer?（同一個腳底時的前後：武器 −1 在身體後、+1 在前） }
 * 沒有的欄位＝預設（offset 0、white 0、clip 1、layer 0），快照才不會每個立牌都多一堆零。
 */
export function describeScene(world, { time, pose, atlas, spriteAsset, poses = new Map(), telegraphs = new Map() }) {
  if (!world?.room) return null;
  const room = world.room;
  const billboards = [], shadows = [], standIns = [];
  const lean = FACE_CAMERA(pose);

  /** 一個立牌（cell＝貼圖集的格；k＝放大倍率；extra＝非預設的欄位）。 */
  function card(id, kind, cell, x, y, { k = 1, flipX = false, fade = 1, sortY = y, ...extra } = {}) {
    const b = { id, kind, frame: cell.key, foot: { x, y }, size: { w: (cell.w * k) / PX, h: (cell.h * k) / PX }, anchor: { x: cell.ax / cell.w, y: cell.ay / cell.h }, flipX, lean, fade, sortY };
    for (const [f, v] of Object.entries(extra)) if (v !== undefined) b[f] = v;
    billboards.push(b);
    return b;
  }
  const shadow = (x, y, rx, ry, a) => shadows.push({ x, y, rx: r3(rx), ry: r3(ry * SHADOW_DEPTH), a });
  const offset = (px, py) => (px || py ? { x: px / PX, y: -py / PX } : undefined); // 像素（y 往下）→ 世界單位沿立牌（y 往上）

  for (const e of world.entities) {
    if (!e.alive) continue;
    if (e.type === "hero") {
      if (e.left) continue; // 多人：已經離開這一局的玩家不畫
      const asset = spriteAsset(e.contentId);
      const look = heroFrame(atlas, e, asset, time);
      const fade = e.knockedOut ? 0.35 : e.away ? 0.55 : 1; // 多人：倒地／失聯的隊友半透明（同 1.10）
      const blinking = e.invulnUntil > world.tick && !e.dodgeInvuln && Math.floor(time * 20) % 2 === 0; // 受傷後的無敵閃爍（同 1.10）
      card(e.id, "hero", look.cell, e.x, e.y, { flipX: look.flipX, fade, white: blinking ? 0.35 : undefined });
      const wpn = weaponFrame(atlas, e, asset, look, time);
      if (wpn) card(e.id, "weapon", wpn.cell, e.x, e.y, { fade, offset: offset(wpn.offset.x, wpn.offset.y), layer: wpn.behind ? -1 : 1 });
      shadow(e.x, e.y + 1 / PX, 7 / PX, 3 / PX, 0.38);
      if (e === world.hero && world.loot?.held) { // 手上拿著的物品：浮在頭上
        const held = world.loot.held, def = world.content.get(held.id);
        const tall = look.styled ? look.cell.meta.top ?? look.cell.ay : 24;
        card(e.id, "held", itemFrame(atlas, held.kind, def.icon?.hue, def.rarity ?? "common"), e.x, e.y, { fade, offset: offset(0, -tall - 6 + Math.sin(time * 3)), layer: 2 });
      }
    } else if (e.type === "enemy" || e.type === "summon") {
      if (e.hidden) continue; // 隱身位移中
      if (e.look) { standIns.push({ id: e.id, kind: "prop", x: e.x, y: e.y, r: e.r ?? 0.4 }); continue; } // 房間修飾器的不動實體（夢魘之石…）：#38
      const cell = enemyFrame(atlas, e, spriteAsset(e.contentId), poses.get(e.id));
      const k = (e.miniBoss ? 1.3 : 1) * (e.renderScale ?? 1); // 小頭目 1.3 × 獵人增益的體型（同 1.10）
      const alpha = e.alpha ?? 1;
      if (e.spawning) { // 出生：從地裡長出來
        const grow = 1 - Math.max(0, (e.spawnUntil - world.tick) / 45);
        card(e.id, e.type, cell, e.x, e.y, { k, fade: 0.5 + grow * 0.5, clip: r3(grow) });
        continue;
      }
      const lift = (e.jumpHeight ?? 0) * 34; // 跳躍：身體升起，影子留在地上縮小
      const jitter = e.statuses?.stun ? Math.sin(time * 40) : 0; // 暈眩抖動
      card(e.id, e.type, cell, e.x, e.y, { k, fade: alpha, offset: offset(jitter, -lift), white: e.statuses?.chill ? 0.25 : undefined });
      const r = e.r ?? 0.5, sk = 1 - lift / 200;
      shadow(e.x, e.y + 1 / PX, r * 1.2 * sk, r * 0.5 * sk, 0.38 * alpha);
    } else if (e.type === "projectile") {
      card(e.id, "projectile", projectileFrame(atlas, e.team, e.r), e.x, e.y, { offset: { x: 0, y: PROJECTILE_LIFT } });
      shadow(e.x, e.y, 3 / PX, 1.5 / PX, 0.25);
    } else if (e.type === "pickup") {
      card(e.id, "pickup", pickupFrame(atlas, e.kind), e.x, e.y, { offset: offset(0, pickupBob(e, time)) });
      shadow(e.x, e.y + 1 / PX, 3 / PX, 1.5 / PX, 0.3);
    } else if (e.type === "prop" && e.kind !== "merchantBody") standIns.push({ id: e.id, kind: "prop", x: e.x, y: e.y, r: e.r ?? 0.4 }); // 礦石、幻影…：#38
  }
  for (const item of world.loot?.items ?? []) { // 地上物品：漂浮
    const def = world.content.get(item.id);
    const bob = Math.sin(time * 2.2 + (item.uid % 7) * 0.9) * 1.5;
    card(`item${item.uid}`, "item", itemFrame(atlas, item.kind, def.icon?.hue, def.rarity ?? "common"), item.x, item.y, { offset: offset(0, -4 + bob) });
    shadow(item.x, item.y + 1 / PX, 5 / PX, 2 / PX, 0.3);
  }
  if (world.loot?.shrine) standIns.push({ id: "altar", kind: "altar", x: world.loot.shrine.x, y: world.loot.shrine.y, r: 0.7 }); // 祭壇：#38

  billboards.sort((a, b) => a.sortY - b.sortY || order(a.id) - order(b.id) || (a.layer ?? 0) - (b.layer ?? 0));
  return {
    room: world.roomId,
    camera: pose,
    // 平的地面：房間＋外圍 BORDER 格；貼圖是進房時畫好的整張地面圖（three_scene.js 用 ground.js 的 buildGround，鍵＝房間＋種子）
    ground: { key: `${world.roomId}|${world.roomSeed >>> 0}`, x: -BORDER, y: -BORDER, w: room.w + BORDER * 2, h: room.h + BORDER * 2 },
    billboards, shadows,
    telegraphs: describeTelegraphs(world, telegraphs),
    standIns,
  };
}

/** 回復球／星塵的上下浮（像素，同 1.10）。p＝撿取物實體。 */
const pickupBob = (p, time) => (p.kind === "stardust" ? Math.sin(time * 2 + p.id) * 1.2 : Math.sin(time * 3 + p.id) * 1.5);

/** 排序用的編號：實體是數字；地上物品是 "item<uid>"，排在同一個腳底的實體後面。 */
const order = (id) => (typeof id === "number" ? id : 1e9 + (parseInt(String(id).slice(4), 10) || 0));

/**
 * 預警（敵人招式的範圍）：照判定的形狀平貼在地上（圓、矩形、扇形、橢圓）；k＝倒數的進度（0–1，填滿＝命中）。
 * 這一版是最簡單的畫法（底色＋往外填滿＋外框）；#33 照規格重做（含蓄力記憶的放出範圍）。
 */
function describeTelegraphs(world, telegraphs) {
  const out = [];
  for (const [id, tele] of telegraphs) {
    const s = tele.shape;
    if (!s || !["circle", "rect", "arc", "ellipse"].includes(s.kind)) continue;
    const now = clockNow(world, tele.clock);
    const k = tele.zone ? 0.3 : Math.max(0, Math.min(1, (now - tele.startTick) / Math.max(1, tele.hitTick - tele.startTick)));
    const col = TELEGRAPH_COLORS[tele.style] ?? TELEGRAPH_COLORS.danger;
    out.push({ id, shape: { ...s }, style: tele.style ?? "danger", fill: col.fill, edge: col.edge, k: r3(k), zone: !!tele.zone });
  }
  return out;
}
