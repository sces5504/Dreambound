// HD-2D 立牌的「格」：一個姿勢畫一次（現有的程式繪製器，結果是 PixelBuffer），之後用同一個鍵重複拿。
// 呼叫者：scene_desc.js（拿格的大小與錨點放進場景描述）、three_scene.js（照鍵把格變成貼圖，只上傳一次）。
// node 裡也能跑（只用 PixelBuffer，不碰畫布）。#31 會把它換成貼圖集（多格擠在一張大貼圖上）；這一版一格一張貼圖。

import { PixelBuffer } from "../pixel.js";
import { paintStyledHero } from "../sprites/hero_styled.js";
import { styledHeroPose } from "../hero_pose.js";

/** 一格：{ key, buf（PixelBuffer）, w, h, ax, ay（腳底在格裡的位置，像素）}。 */
export function createFrames() {
  const cache = new Map();
  function get(key, paint) {
    let f = cache.get(key);
    if (!f) {
      const r = paint();
      f = { key, buf: r.buf, w: r.buf.w, h: r.buf.h, ax: r.ax, ay: r.ay };
      cache.set(key, f);
    }
    return f;
  }
  return {
    get,
    /** 鍵 → 已經畫好的格（沒畫過＝undefined）。 */
    peek: (key) => cache.get(key),
    clear: () => cache.clear(),
    get size() { return cache.size; },
  };
}

/** 沒有新風格繪製器的英雄（舊的人形，例：伊芮）先用一個圓點當替身。 */
function fallbackFrame() {
  const b = new PixelBuffer(16, 18);
  b.ellipse(8, 9, 7, 7, "#6ad0c8");
  b.outline("#000000");
  return { buf: b, ax: 8, ay: 16 };
}

/**
 * 英雄這一刻的格與要不要左右翻。spriteAsset＝素材清單的 { painter, look }；time＝畫面時間（秒）。
 * 姿勢規則跟舊畫面同一份（src/render/hero_pose.js）；出手中手上的武器 #31 再處理（舊畫面是另外畫、跟著瞄準方向）。
 */
export function heroFrame(frames, h, spriteAsset, time) {
  if (spriteAsset?.painter !== "heroStyled") return { frame: frames.get("hero-fallback", fallbackFrame), flipX: false };
  const { facing, moving, cycle, armed, left } = styledHeroPose(h, time);
  const key = `heroStyled|${spriteAsset.look}|${facing}|${moving ? 1 : 0}|${cycle}|${armed ? 1 : 0}`;
  return { frame: frames.get(key, () => paintStyledHero({ look: spriteAsset.look, facing, moving, cycle, armed })), flipX: left };
}
