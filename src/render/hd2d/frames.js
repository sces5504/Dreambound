// HD-2D 立牌的「格」：每個會動的東西這一刻要用貼圖集（atlas.js）的哪一格。格的鍵＝姿勢，同一個姿勢只畫一次。
// 呼叫者：scene_desc.js（每幀）。繪製器與姿勢規則都是 1.10 留下來的那一份：英雄 hero_pose.js、敵人與召喚物 enemy_pose.js＋sprite_registry.js、
// 武器 hero_weapon.js、地上物品 sprites/props.js。node 裡也能跑（只用 PixelBuffer）。
// 不能整格快取的東西（docs/hd2d/S3_ATLAS.md）：出手中的武器→角度切成 WEAPON_STEPS 格；地上物品與回復球的上下浮、跳躍、暈眩抖動→立牌的位移，不換格；
// 投射物（舊畫面是 pixelfx 特效）→這一版用一顆畫好的光球格代替（#34 換成真的特效）。

import { PixelBuffer } from "../pixel.js";
import { PX } from "../ground.js";
import { STYLED_HEROES, paintStyledHero } from "../sprites/hero_styled.js";
import { paintGroundItem } from "../sprites/props.js";
import { styledHeroPose } from "../hero_pose.js";
import { PAINTERS } from "../sprite_registry.js";
import { poseFrameKey } from "../enemy_pose.js";
import { WEAPONS, weaponPose } from "../hero_weapon.js";

/** 出手中的武器角度切成幾格（一圈）：7.5° 一格。 */
export const WEAPON_STEPS = 48;

/** 沒有繪製器時的替代圖（同舊畫面 renderer.js 的 fallbackSprite）：圓點＋方向記號。 */
function fallbackFrame(radius, color) {
  const r = Math.max(4, Math.round(radius * PX));
  const b = new PixelBuffer(r * 2 + 4, r * 2 + 4);
  b.ellipse(r + 2, r + 2, r, r, color);
  b.rect(r + 2, 2, 1, r, "#ffffff");
  b.outline("#000000");
  return { buf: b, ax: r + 2, ay: r * 2 + 2 };
}

/**
 * 英雄這一刻的格。spriteAsset＝素材清單的 { painter, look }；time＝畫面時間（秒）。
 * 回傳 { cell, flipX, styled, armed, facing, left }；沒有新風格繪製器的英雄（舊的人形，例：伊芮）用替代圖。
 */
export function heroFrame(atlas, h, spriteAsset, time) {
  if (spriteAsset?.painter !== "heroStyled") return { cell: atlas.cell("hero-fallback", () => fallbackFrame(h.r ?? 0.4, "#6ad0c8")), flipX: false, styled: false };
  const { facing, moving, cycle, armed, left } = styledHeroPose(h, time);
  const key = `heroStyled|${spriteAsset.look}|${facing}|${moving ? 1 : 0}|${cycle}|${armed ? 1 : 0}`;
  return { cell: atlas.cell(key, () => paintStyledHero({ look: spriteAsset.look, facing, moving, cycle, armed })), flipX: left, styled: true, armed, facing, left };
}

/**
 * 出手中的武器（新風格角色才有；沒在出手時武器畫在角色的圖裡）。look＝heroFrame 的回傳。
 * 回傳 { cell, offset: { x, y }（握的位置相對腳底，像素，y 往下為正）, behind（畫在身體後面）} 或 null。
 * 武器的形狀只跟「種類、角度格、長度」有關；握的位置與後座是立牌的位移，不換格。
 */
export function weaponFrame(atlas, h, spriteAsset, look, time) {
  if (!look.styled || look.armed) return null;
  const W = WEAPONS[STYLED_HEROES[spriteAsset.look]?.weapon] ?? WEAPONS.saber;
  const wp = weaponPose(h, W, look.cell.meta.hand, look.left, 0, 0);
  if (W.float) { // 浮在瞄準方向的書／星晶：格固定，位置跟著尖端、輕輕上下浮
    const cell = atlas.cell(`weaponFloat|${W.float}`, () => paintFloat(W.float));
    return { cell, offset: { x: Math.round(wp.ex), y: Math.round(wp.ey - 2 + Math.sin(time * 3 + h.id) * 1.2) }, behind: false };
  }
  const step = ((Math.round((wp.angle / (Math.PI * 2)) * WEAPON_STEPS) % WEAPON_STEPS) + WEAPON_STEPS) % WEAPON_STEPS;
  const len = Math.round(wp.len);
  const name = STYLED_HEROES[spriteAsset.look]?.weapon ?? "saber";
  const cell = atlas.cell(`weapon|${name}|${step}|${len}`, () => paintWeapon(W, (step / WEAPON_STEPS) * Math.PI * 2, len));
  return { cell, offset: { x: wp.hx, y: wp.hy }, behind: look.facing === "up" };
}

/** 武器畫進格裡：握的位置在格的錨點。畫法對齊舊畫面 draw_world.js 的 drawSword（刃、刃緣、握把、錘頭、杖頭寶石、叉口；發光的部分等光影 #36）。 */
function paintWeapon(W, angle, len) {
  const reach = len + (W.back ?? 0) + 6, S = reach * 2 + 1, o = reach;
  const b = new PixelBuffer(S, S);
  const c = Math.cos(angle), s = Math.sin(angle);
  const ex = o + c * len, ey = o + s * len * 0.85, bx = o - c * (W.back ?? 0), by = o - s * (W.back ?? 0) * 0.85;
  const pixelLine = (x0, y0, x1, y1, color) => {
    const steps = Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)));
    for (let i = 0; i <= steps; i++) { const t = i / Math.max(1, steps); b.set(Math.round(x0 + (x1 - x0) * t), Math.round(y0 + (y1 - y0) * t), color); }
  };
  pixelLine(bx, by, ex, ey, W.blade);
  pixelLine(bx, by - 1, ex, ey - 1, W.edge);
  b.rect(o - 1, o - 1, 3, 2, W.grip);
  const rx = Math.round(ex), ry = Math.round(ey);
  if (W.head) { b.rect(rx - 4, ry - 4, 8, 7, "#0d1216"); b.rect(rx - 3, ry - 3, 6, 5, W.head); }
  if (W.gem) { b.rect(rx - 2, ry - 3, 5, 6, "#0d1216"); b.rect(rx - 1, ry - 2, 3, 4, W.gem); }
  if (W.tip) { b.rect(rx - 1, ry - 2, 1, 3, W.tip); b.rect(rx + 1, ry - 2, 1, 3, W.tip); }
  b.set(rx, ry, "#ffffff");
  return { buf: b, ax: o, ay: o };
}

/** 浮在瞄準方向的書／星晶（畫法對齊 drawSword 的 float）：錨點在中心。 */
function paintFloat(kind) {
  const b = new PixelBuffer(17, 11), x = 8, y = 5;
  if (kind === "book") {
    b.rect(x - 7, y - 4, 15, 9, "#0d1216"); b.rect(x - 6, y - 3, 13, 7, "#4d3172");
    b.rect(x - 5, y - 2, 5, 4, "#f2e9cc"); b.rect(x + 1, y - 2, 5, 4, "#f2e9cc");
    for (const [dx, dy] of [[-6, -3], [6, -3], [-6, 3], [6, 3]]) b.set(x + dx, y + dy, "#c2c6d2");
  } else {
    b.rect(x - 1, y - 4, 3, 9, "#0d1216"); b.rect(x - 4, y - 1, 9, 3, "#0d1216");
    b.rect(x, y - 3, 1, 7, "#b06ae0"); b.rect(x - 3, y, 7, 1, "#b06ae0");
    b.set(x, y, "#f0d8ff");
  }
  return { buf: b, ax: x, ay: y };
}

/**
 * 敵人與召喚物這一刻的格。pose＝更新步驟算好的姿勢（enemy_pose.js）；asset＝素材清單的 { painter, palette }。
 * 鍵跟舊畫面的精靈快取鍵一樣，只拿掉沒交給繪製器的 elite（小頭目的放大是立牌的大小，不是另一張圖）。繪製器自己會照 facingLeft 翻好，不用再翻。
 */
export function enemyFrame(atlas, e, asset, pose) {
  const painter = PAINTERS[asset?.painter];
  if (!painter || !pose) return atlas.cell(`fallback-${e.contentId}`, () => fallbackFrame(e.r ?? 0.5, "#c86a50"));
  const key = `${e.contentId}|${asset.painter}|${poseFrameKey(pose)}|${pose.facingLeft}|${pose.armorBroken ? 1 : 0}|${pose.flags ? JSON.stringify(pose.flags) : ""}`;
  return atlas.cell(key, () => painter(pose, asset.palette));
}

/** 地上物品（記憶、精華）：同舊畫面的 paintGroundItem（鍵相同）。 */
export function itemFrame(atlas, kind, hue, rarity) {
  return atlas.cell(`item|${kind}|${hue}|${rarity}`, () => paintGroundItem(kind, hue, rarity));
}

/** 回復球／星塵（舊畫面直接用畫布畫，沒有圖）：照舊畫面的形狀畫成一格，錨點＝舊畫面的腳底。 */
export function pickupFrame(atlas, kind) {
  if (kind === "stardust") return atlas.cell("pickup|stardust", () => {
    const b = new PixelBuffer(9, 11); // 菱形結晶（舊畫面 y−10…y−2）＋中間的亮十字
    for (let dy = 0; dy <= 8; dy++) { const half = Math.round(3 * (1 - Math.abs(dy - 4) / 4)); b.rect(4 - half, 1 + dy, half * 2 + 1, 1, "#6a1f3a"); }
    b.rect(4, 3, 1, 3, "#ffe6f0"); b.rect(3, 4, 3, 1, "#ffe6f0");
    return { buf: b, ax: 4, ay: 11 };
  });
  return atlas.cell("pickup|regen", () => {
    const b = new PixelBuffer(9, 11); // 暗紅外圈 3.5、亮紅 2.5、白色亮點（舊畫面中心在腳底上方 7）
    b.ellipse(4.5, 4.5, 3.5, 3.5, "#7a1414");
    b.ellipse(4, 4, 2.5, 2.5, "#ff6a6a");
    b.set(2, 2, "#ffe0e0");
    return { buf: b, ax: 4, ay: 11 };
  });
}

/** 投射物（暫代）：一顆照陣營上色的光球，大小照判定半徑。舊畫面的投射物本體是 pixelfx 特效，#34 換成真的特效。 */
export function projectileFrame(atlas, team, r) {
  const rad = Math.max(2, Math.min(8, Math.round((r ?? 0.2) * PX)));
  const hero = team === "hero";
  return atlas.cell(`projectile|${hero ? "hero" : "enemy"}|${rad}`, () => {
    const S = rad * 2 + 3, c = S / 2;
    const b = new PixelBuffer(S, S);
    b.ellipse(c, c, rad + 0.5, rad + 0.5, hero ? "#2c7f9a" : "#9a3a1a");
    b.ellipse(c, c, rad - 0.5, rad - 0.5, hero ? "#9ff0ff" : "#ffb070");
    b.ellipse(c - 0.5, c - 0.5, Math.max(1, rad / 2), Math.max(1, rad / 2), "#ffffff");
    return { buf: b, ax: Math.floor(c), ay: Math.floor(c) };
  });
}
