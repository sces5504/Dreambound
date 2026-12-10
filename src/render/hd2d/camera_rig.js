// HD-2D 的鏡頭狀態：跟隨（在模擬 tick 上，每 tick 追上 14%）、運鏡導演的目標與縮放、房間邊界、震動；換算一律走 camera.js 的純函式。
// 呼叫者：view.js（tickCamera、每幀的姿態、screenToWorld／worldToScreen）。震動值與打擊推近 kick 由 view.js 每幀從特效那一層的事件對應（fx_layer.js 的 rc）抄過來。不用 three.js，node 裡可以跑。
// 決定（docs/hd2d/S2_SKELETON.md）：滑鼠瞄準與隊友名牌用「不含震動」的姿態（跟 1.10 一樣：瞄準不抖、回放一致）；
// 運鏡的縮放兩邊都算（1.10 的瞄準沒算縮放，推鏡時會偏一點；新畫面修正）。暴擊的畫面推近（zoomKick）跟震動一樣只進畫出來的姿態（#47，docs/hd2d/S11_CAMERA_FX.md）。

import { cameraPose, groundToScreen, screenToGround, PITCH, VIEW_W } from "./camera.js";
import { BORDER } from "../ground.js";

const FOLLOW = 0.14; // 每 tick 追上 14%（同 1.10）
const LEAD_UP = 0.5; // 焦點在英雄上方半格：英雄在畫面上稍微偏下（同 1.10 的 8 像素）
const EDGE = 0.5; // 鏡頭最多看到房間外 BORDER 格再往內半格（同 1.10）

const PX = 16; // 1.10 的 1 世界單位＝16 像素（620 寬的內部畫面＝焦點那一排 38.75 單位）
const FORESHORTEN = Math.sin((PITCH * Math.PI) / 180); // 地面前後在畫面上剩 sin(俯角)：上下的震動除以它，畫面上才跟 1.10 一樣大

/** director＝運鏡導演（src/render/camera_director.js）；viewW＝不縮放時焦點那一排看到幾個世界單位寬（不給＝camera.js 的 VIEW_W；圖鑑的小框預覽拉近用小一點的值）。 */
export function createCameraRig({ director, viewW = VIEW_W }) {
  const rig = {
    focus: { x: 0, y: 0 }, aspect: 16 / 9,
    shake: 0, shakeScale: 1, time: 0,
    follow: null, // 多人：自己倒地後鏡頭改跟的隊友（null＝自己的英雄）
    kick: 0, // 打擊的畫面推近（fx_layer.js 的 rc.juice.zoomKick；1.10 在後製放大，這裡乘進畫出來的鏡頭縮放，瞄準不受影響＝同 1.10）
  };
  const camHero = (world) => (rig.follow && rig.follow.alive !== false && world.heroes?.includes(rig.follow) ? rig.follow : world.hero);
  /** 鏡頭跟的英雄（景深的焦點也是他；post_desc.js）。 */
  rig.camHero = camHero;

  /** 焦點限制在房間（含外圍 BORDER 格）裡：畫面中間那一直排看到的上下緣、焦點那一排的左右緣都不超出。 */
  function clampFocus(world, p) {
    const room = world.room;
    const pose = cameraPose({ focus: p, aspect: rig.aspect, viewW });
    const halfW = groundToScreen(pose, p.x, p.y).nx - groundToScreen(pose, p.x - 1, p.y).nx; // 1 單位佔畫面多少
    const hw = 0.5 / halfW;
    const up = p.y - screenToGround(pose, 0.5, 0).y, down = screenToGround(pose, 0.5, 1).y - p.y;
    const lo = { x: -BORDER + EDGE + hw, y: -BORDER + EDGE + up }, hi = { x: room.w + BORDER - EDGE - hw, y: room.h + BORDER - EDGE - down };
    return {
      x: hi.x < lo.x ? (lo.x + hi.x) / 2 : Math.max(lo.x, Math.min(hi.x, p.x)),
      y: hi.y < lo.y ? (lo.y + hi.y) / 2 : Math.max(lo.y, Math.min(hi.y, p.y)),
    };
  }
  const goal = (world, shot) => { const h = camHero(world); return clampFocus(world, shot ? { x: shot.x, y: shot.y } : { x: h.x, y: h.y - LEAD_UP }); };

  /** 進房：鏡頭直接到位。 */
  rig.setWorld = (world) => {
    director.reset();
    if (world?.hero) rig.focus = goal(world, null);
  };
  /** 每個模擬 tick：運鏡導演推進，焦點追上目標。 */
  rig.tick = (world) => {
    director.tick();
    const shot = director.target(world);
    const g = goal(world, shot);
    const k = shot ? shot.k : FOLLOW;
    rig.focus = { x: rig.focus.x + (g.x - rig.focus.x) * k, y: rig.focus.y + (g.y - rig.focus.y) * k };
    if (Math.abs(g.x - rig.focus.x) < 0.003) rig.focus.x = g.x;
    if (Math.abs(g.y - rig.focus.y) < 0.003) rig.focus.y = g.y;
  };
  /** 每幀：推進畫面時間、震動衰減（同 1.10）。 */
  rig.update = (dt) => {
    rig.time += dt;
    rig.shake = Math.max(0, rig.shake - dt * 2.2);
  };
  /** 震動位移（世界單位）：跟 1.10 同一條公式（renderer.js shakeOffset，最多 5 像素）；左右 ÷ 16、上下再 ÷ sin(俯角)（地面平移在畫面上被壓扁）。 */
  const shakeOffset = (axis) => {
    const t = rig.shake * rig.shake * rig.shakeScale; // shakeScale：玩家設定的鏡頭震動強度（src/ui/settings.js）
    const px = t * 5 * Math.sin(rig.time * (axis ? 53 : 61) + axis * 2.1) * (0.6 + 0.4 * Math.sin(rig.time * 17 + axis));
    return axis ? px / PX / FORESHORTEN : px / PX;
  };
  /** 畫出來的姿態（含震動、打擊的推近；同 1.10 的 director.zoom × (1 + zoomKick)）。 */
  rig.drawPose = () => cameraPose({ focus: rig.focus, aspect: rig.aspect, viewW, zoom: director.zoom * (1 + rig.kick), shake: { x: shakeOffset(0), y: shakeOffset(1) } });
  /** 瞄準與名牌用的姿態（不含震動與打擊推近；含運鏡的縮放）。 */
  rig.aimPose = () => cameraPose({ focus: rig.focus, aspect: rig.aspect, viewW, zoom: director.zoom });

  /** 視窗座標（client px）→ 地面點。rect＝畫布的 getBoundingClientRect()。 */
  rig.screenToWorld = (rect, sx, sy) => screenToGround(rig.aimPose(), (sx - rect.left) / rect.width, (sy - rect.top) / rect.height);
  /** 地面點 → 視窗座標＋畫布的邊（多人 HUD 的名牌用；src/ui/hud_coop.js）。 */
  rig.worldToScreen = (rect, x, y) => {
    const p = groundToScreen(rig.aimPose(), x, y);
    return { x: rect.left + p.nx * rect.width, y: rect.top + p.ny * rect.height, left: rect.left, top: rect.top, right: rect.left + rect.width, bottom: rect.top + rect.height };
  };
  return rig;
}
