// HD-2D 的地面小物（issue #58，docs/hd2d/F7_GRASS.md）：一間房地上會立起來的小東西——現在是草叢。純資料，node 裡可以跑。
// 呼叫者：scenery.js（進房時跟地形、樹一起建一次，放在 scenery.clutter）；畫的是 three_clutter.js（一個 InstancedMesh、一次畫完）。
// 位置與數量照舊畫面同一份擺法（ground_plan.js：同一個種子、同一串亂數），顏色與草葉畫法照 tuft_look.js（區域主題的 4 組顏色、陽光下第 4 組）。
// 每一種（區域主題 × 大小 × 顏色組）畫成一格放進立牌的貼圖集（atlas.js），之後只換格子。
// 給之後的區域票（#39：花、小石…）：在 buildClutter 加一段「從擺法拿哪些點（kind 換一個名字）、每一點用哪一格、格怎麼畫」，three_clutter.js 不用改（每一個小物的欄位一樣；不擺動的 tuft 欄位不給就好）。

import { PX, BORDER, themeOf } from "../ground.js";
import { planGround } from "../ground_plan.js";
import { PixelBuffer } from "../pixel.js";
import { tuftColors, tuftSet, isSunlit, eachTuftPixel } from "../tuft_look.js";
import { PITCH } from "./camera.js";

/** 草葉左右擺動要留的空白（像素）：舊畫面擺動最多 1.2 ＋英雄推開 3.6 ≈ 5 個像素（three_clutter.js 在著色器裡擺）。 */
export const SWAY_PAD = 6;

/** 一叢草每根草葉的基本高度（像素；舊畫面 4 ＋大小 × 2，奇數根再高 2——擺動照這個高度算彎多少）。 */
export const bladeHeight = (size) => 4 + size * 2 + 1;

/** 草叢的格：區域主題 × 大小 × 顏色組（同一組顏色、同一個大小的草叢長得一樣，舊畫面也是）。 */
export const tuftKey = (theme, size, set) => `clutter|tuft|${theme ?? "forest"}|${size}|${set}`;

/** 畫一格草叢（擺動 0）：回傳 { buf, ax, ay }（ax／ay＝腳底：舊畫面 sx、sy 那一點）。colors＝4 組 × 3 階的顏色（不給＝這個地面主題的 tuft_look.js tuftColors）。 */
export function paintTuft(theme, size, set, colors = tuftColors(theme)) {
  const cols = colors[set];
  let minX = Infinity, maxX = -Infinity, top = 0;
  eachTuftPixel(0, 0, size, 0, (x, y) => { minX = Math.min(minX, x); maxX = Math.max(maxX, x); top = Math.min(top, y); });
  const w = maxX - minX + 1 + SWAY_PAD * 2, h = 1 - top;
  const buf = new PixelBuffer(w, h), ox = SWAY_PAD - minX, oy = h - 1; // 腳底那一列（j＝0）在最下面
  eachTuftPixel(0, 0, size, 0, (x, y, band) => buf.set(x + ox, y + oy, cols[band]));
  return { buf, ax: ox, ay: h };
}

/**
 * world＝房間；terrain＝這間房的地形（terrain.js：腳底的高度）；atlas＝立牌的貼圖集。
 * 回傳 { items, frames }：items＝每一個小物 { id, kind, frame, foot, footH, size, anchor, lean, sortY, tuft? }（欄位同樹的立牌；
 *   草叢多 tuft＝{ size, phase（擺動相位）, blade（草葉高度，像素）, set（顏色組）, sunlit }）；frames＝用到的格（鍵 → { w, h, ax, ay }）。
 */
export function buildClutter(world, terrain, { atlas, scene = {} }) { // scene＝區域場景主題（scene_theme.js：clutter.tufts、clutter.extra）
  const room = world.room, seed = world.roomSeed >>> 0;
  const plan = planGround(room, seed, themeOf(room), { BORDER });
  const items = [], frames = new Map();
  const suns = plan.lights.filter((l) => l.sun);
  const colors = scene.clutter?.tufts ?? null; // 場景主題給的草叢顏色（只給新畫面；格的鍵另外一組，不跟舊畫面的顏色混）
  const theme = colors ? `${room.theme ?? "forest"}+scene` : room.theme;
  plan.tufts.forEach((tf, i) => {
    const sunlit = isSunlit(tf, suns), set = tuftSet(tf, sunlit);
    const f = atlas.cell(tuftKey(theme, tf.size, set), () => paintTuft(room.theme, tf.size, set, colors ?? undefined));
    frames.set(f.key, { w: f.w, h: f.h, ax: f.ax, ay: f.ay });
    items.push({
      id: `tuft:${i}`, kind: "tuft", frame: f.key,
      foot: { x: tf.x, y: tf.y }, footH: terrain.heightAt(tf.x, tf.y),
      size: { w: f.w / PX, h: f.h / PX }, anchor: { x: f.ax / f.w, y: f.ay / f.h },
      lean: PITCH, sortY: tf.y,
      tuft: { size: tf.size, phase: tf.phase, blade: bladeHeight(tf.size), set, sunlit },
    });
  });
  // 場景主題的其他小物（小石頭、花…）：主題自己決定位置（亂數用自己的種子，不插進 planGround 那一串）、格、欄位
  for (const it of scene.clutter?.extra?.({ world, room, seed, terrain, atlas, plan, px: PX }) ?? []) {
    frames.set(it.frame, (({ w, h, ax, ay }) => ({ w, h, ax, ay }))(atlas.peek(it.frame)));
    items.push(it);
  }
  return { items, frames };
}
