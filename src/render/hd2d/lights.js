// HD-2D 的光源清單：場景描述的 lights（這一幀地上哪裡有光、多大、什麼顏色、多亮）。純資料，node 裡可以跑。
// 呼叫者：view.js（每幀，接在 scene_desc.js 的描述後面）；three_lights.js 把它畫成貼地的光照圖。
// 來源跟 1.10 的光照圖一樣（src/render/lighting.js）：模擬狀態來的光（src/render/light_sources.js eachWorldLight：英雄、營火、投射物、首領、祭壇、礦石、出口、房門…）、
//   預警（敵人招式的範圍發紅光、英雄的發藍光）、事件來的暫時光源（fx_layer.js 的 rc.transientLights：打倒敵人的火光、技能的閃光…，照壽命變暗）。
// 螢火蟲的光（#61，ambient_desc.js；同 1.10 ambient.js addLights）排在最後（source "ambient"）。地面圖的陽光光池與發光蘑菇由繪製後端從地面圖拿（three_scene.js）。

import { eachWorldLight, shopFire } from "../light_sources.js";
import { fireflyLights } from "./ambient_desc.js";

const r3 = (n) => Math.round(n * 1000) / 1000;

/** 房間裡會發光的場景物件（營火、火盆、祭壇晶核；商人房攤位中間的營火）：進房時算一次（同 renderer.js setWorld 的 props）。 */
export function roomLightProps(world) {
  if (!world?.room) return [];
  const props = [];
  for (const c of world.room.circleObstacles ?? []) props.push({ kind: c.type, x: c.x, y: c.y });
  for (const r of world.room.rectObstacles ?? []) props.push({ kind: r.type, x: r.x, y: r.y });
  const fire = shopFire(world);
  if (fire) props.push({ kind: "campfire", x: fire.x, y: fire.y });
  return props;
}

/**
 * world＝房間；time＝畫面時間；darkness＝暗場（0–1）；props＝roomLightProps 的結果；telegraphs＝場景描述的預警（telegraphs.js describe）；transient＝暫時光源（feedback.js）；
 * scenery＝這間房的景物（scenery.js；會發光的景物立牌帶 light）；ambient＝螢火蟲與光柱（ambient_desc.js；不給＝沒有螢火蟲的光）。
 * 回傳 [{ x, y, r（半徑，單位）, color（[r, g, b] 0–1）, intensity, source: "world"|"telegraph"|"event"|"scenery" }]，畫的順序同 1.10（景物的光在最後）。
 */
export function describeLights(world, { time, darkness = 0, props = [], telegraphs = [], transient = [], scenery = null, ambient = null }) {
  const out = [];
  const add = (source) => (x, y, r, color, intensity) => out.push({ x, y, r: r3(r), color, intensity: r3(intensity), source });
  eachWorldLight(world, { time, darkness, props }, add("world"));
  const tele = add("telegraph");
  for (const t of telegraphs) {
    if (t.source === "charge" || t.style === "aim") continue; // 1.10：蓄力範圍不在預警表裡、瞄準線不發光
    const s = t.shape, rect = s.kind === "rect";
    const cx = rect ? s.x + Math.cos(s.dir) * s.offset : s.x, cy = rect ? s.y + Math.sin(s.dir) * s.offset : s.y;
    tele(cx, cy, rect ? Math.min(6, s.length / 2) : (s.r ?? Math.max(s.rx ?? 0, s.ry ?? 0)) * 1.3, t.style === "hero" ? [0.4, 0.9, 1] : [1, 0.25, 0.15], 0.35);
  }
  const ev = add("event");
  for (const l of transient) ev(l.x, l.y, l.r, l.color, l.intensity * (1 - l.t / l.life));
  // 會發光的景物立牌（區域場景主題給的 light：石燈籠…；#39）。沒有發光的景物＝什麼都不加（暮穗林的光源清單跟 #36 一樣）
  const sc = add("scenery");
  for (const b of scenery?.trees ?? []) if (b.light) sc(b.foot.x, b.foot.y - (b.light.lift ?? 0), b.light.r, b.light.color, b.light.intensity * (1 + 0.06 * Math.sin(time * 3 + b.foot.x)));
  fireflyLights(ambient, time, add("ambient")); // 螢火蟲的光（#61）
  return out;
}
