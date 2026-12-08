// HD-2D 的場景描述：給定世界、畫面時間、鏡頭姿態，產生「這一幀要畫什麼、放在哪裡」的純資料，交給 three_scene.js 畫。
// 呼叫者：view.js（每幀）、tests/hd2d_scene.mjs（快照）。不碰 three.js、不碰畫布，node 裡可以跑；規則（位置、朝向、前後順序、淡出）都寫在這一層。
// 這一版（#30 骨架）：地面（平的）、英雄立牌；敵人、投射物、召喚物、撿取物先畫成地上的圓點替身（#31 換成立牌）。
// 預警（#33）：telegraphs＝貼地的判定形狀（telegraphs.js 的 describe；形狀照模擬原樣，不壓扁）。
// #32：景物 scenery（地形＋樹，scenery.js 進房時建一次）原樣放進描述——每一幀都是同一個物件，後端看到換了才重建網格。

import { BORDER, PX } from "../ground.js";
import { heroFrame } from "./frames.js";

/** 立牌後仰的角度＝俯角：整片面向鏡頭（docs/HD2D.md 決定 17）。 */
const FACE_CAMERA = (pose) => pose.pitch;

/** 地上圓點替身的種類（#31 換成立牌）。 */
const STAND_IN = { enemy: true, summon: true, projectile: true, pickup: true };

/**
 * world＝房間（單人或多人客端的觀看世界，只讀）；time＝畫面時間（秒）；pose＝這一幀畫出來的鏡頭（camera.js cameraPose）；
 * frames＝立牌的格（frames.js）；spriteAsset(contentId)＝素材清單裡這個東西的精靈 { painter, look }；telegraphs＝預警的狀態（telegraphs.js，不給＝沒有預警）；
 * scenery＝這間房的景物（scenery.js；不給＝null）。
 * 回傳 { room, camera, ground, billboards, standIns, telegraphs, scenery }；沒有房間＝null。
 */
export function describeScene(world, { time, pose, frames, spriteAsset, telegraphs = null, scenery = null }) {
  if (!world?.room) return null;
  const room = world.room;
  const billboards = [], standIns = [];
  for (const e of world.entities) {
    if (!e.alive) continue;
    if (e.type === "hero") {
      if (e.left) continue; // 多人：已經離開這一局的玩家不畫
      const { frame, flipX } = heroFrame(frames, e, spriteAsset(e.contentId), time);
      billboards.push({
        id: e.id, kind: "hero", frame: frame.key,
        foot: { x: e.x, y: e.y },
        size: { w: frame.w / PX, h: frame.h / PX }, // 1 格像素＝1/16 世界單位（跟 1.10 一樣大）
        anchor: { x: frame.ax / frame.w, y: frame.ay / frame.h }, // 腳底在格裡的位置（比例，從左上算）
        flipX, lean: FACE_CAMERA(pose),
        fade: e.knockedOut ? 0.35 : e.away ? 0.55 : 1, // 多人：倒地／失聯的隊友半透明（同 1.10）
        sortY: e.y, // 前後順序看腳底
      });
    } else if (STAND_IN[e.type]) standIns.push({ id: e.id, kind: e.type, x: e.x, y: e.y, r: e.r ?? 0.4 });
  }
  billboards.sort((a, b) => a.sortY - b.sortY || a.id - b.id);
  return {
    room: world.roomId,
    camera: pose,
    // 平的地面：房間＋外圍 BORDER 格；貼圖是進房時畫好的整張地面圖（three_scene.js 用 ground.js 的 buildGround，鍵＝房間＋種子）
    ground: { key: `${world.roomId}|${world.roomSeed >>> 0}`, x: -BORDER, y: -BORDER, w: room.w + BORDER * 2, h: room.h + BORDER * 2 },
    billboards, standIns,
    telegraphs: telegraphs ? telegraphs.describe(world, time) : [], // 貼地的預警（畫的順序：持續區域 → 一般預警 → 自己的蓄力範圍）
    scenery, // 不會動的景物：地形與樹（同一間房每一幀同一個物件）
  };
}
