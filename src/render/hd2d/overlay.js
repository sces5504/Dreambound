// HD-2D 的覆蓋層：血條、頭上的記號、傷害數字、浮空字、準星、橫幅、互動提示（腳下光圈、頭上小菱形）、按住分解的進度圈。
// 畫在後製之後的一張 2D 畫布上（hd2d/overlay_canvas.js），不被景深、泛光弄糊；位置用鏡頭的純函式（camera.js）把 3D 的點投影到畫面，
// 用的是「畫出來的鏡頭」（含震動、縮放），所以跟立牌一起動、不會漂。
// 呼叫者：view.js（setWorld → clear、handleEvents、update、drawFrame → describe 放進場景描述的 overlay、paint 畫到畫布）。
// 每一種東西怎麼收、怎麼畫寫在記號表 hd2d/overlay_marks.js（其他票加一筆就好）；事件 → 標記在 hd2d/overlay_events.js；傷害數字由 event_fx.js 經 fx_layer.js 的 onNumber 交進 store.number。

import { liftToScreen } from "./camera.js";
import { enemyFrame } from "./frames.js";
import { HEAD_MARKS, WORLD_MARKS, SCREEN_MARKS, HEAD_ORDER } from "./overlay_marks.js";
import { overlayEvents } from "./overlay_events.js";
import { numberRecord, stepNumbers } from "../vfx.js";
import { PAINTERS } from "../sprite_registry.js";
import { PX } from "../ground.js";

/** 覆蓋層的邏輯寬度（像素）：跟 1.10 的畫面一樣 620（焦點那一排 1 世界單位＝16 像素），字與血條的大小照舊。 */
export const OVERLAY_W = 620;

// 記號表每次都從陣列現查（其他票用 push 加一筆，不管模組載入的先後）
const ordered = () => [...WORLD_MARKS.map((m) => ({ order: m.order, world: m })), { order: HEAD_ORDER, head: true }].sort((a, b) => a.order - b.order);
const markOf = (key) => HEAD_MARKS.find((m) => m.key === key) ?? WORLD_MARKS.find((m) => m.key === key);
const screenOf = (key) => SCREEN_MARKS.find((m) => m.key === key);

/**
 * 敵人頭頂離腳下幾個世界單位：待機姿勢第 0 格的精靈高度 × 放大（小頭目 1.3 × 獵人體型），同 1.10 draw_world.js headTopOf
 * （不跟著出招跳動）。沒有繪製器＝判定半徑 × 2.6（同 1.10）。atlas＝貼圖集；asset＝素材清單的精靈。
 */
export function headTopOf(atlas, e, asset) {
  const scale = (e.miniBoss ? 1.3 : 1) * (e.renderScale ?? 1);
  if (!PAINTERS[asset?.painter]) return Math.round(e.r * PX * 2.6 * scale) / PX;
  const cell = enemyFrame(atlas, e, asset, { action: "idle", moving: false, frame: 0, facingLeft: Math.cos(e.dir ?? 0) < 0, armorBroken: false, flags: e.drawFlags ?? null });
  return Math.round(cell.ay * scale) / PX;
}

export function createOverlay() {
  const numbers = [], markers = [];
  let seed = 1, time = 0, noText = false, hold = null;
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647; // 畫面自己的固定亂數（數字往旁邊飄）：同一段事件每次一樣
  /** 覆蓋層的狀態（格式跟舊畫面 event_fx.js 用的 markers 與 vfx.number 一樣）。 */
  const store = { markers, numbers, number: (x, y, amount, opts = {}) => numbers.push(numberRecord(x, y, amount, opts, rand())) };

  return {
    store,
    clear() { numbers.length = 0; markers.length = 0; seed = 1; },
    handleEvents(events, world) { overlayEvents(events, world, store); },
    /** 每幀：數字與標記往前走 dt 秒。view＝"title" 時不畫浮空字、橫幅、準星（同 1.10 的標題示範戰鬥）。 */
    update(dt, view) {
      time += dt;
      noText = view === "title";
      stepNumbers(numbers, dt);
      for (let i = markers.length - 1; i >= 0; i--) { markers[i].t += dt; if (markers[i].t >= markers[i].life) markers.splice(i, 1); }
    },
    /** 按住分解的進度圈：{ x, y, p }／null。 */
    setHold(m) { hold = m ?? null; },
    get hold() { return hold; },

    /**
     * 場景描述的 overlay（純資料）：{ items: [{ mark, at?, s?, id?, slot?, ...資料 }] }，照畫的順序。
     * at＝世界裡的點 { x, y, up }（up＝沿著立牌往上幾個世界單位）；s＝它用 pose（畫出來的鏡頭）投影到畫面的比例 { nx, ny }；
     * 頭上記號另有 id（哪隻敵人）與 slot（從頭頂往上已經疊了幾像素）。headTop(e)＝敵人頭頂高度（headTopOf）。
     */
    describe(world, { pose, headTop }) {
      const env = { world, hero: world.hero, time, headTop, hold, numbers, markers, noText };
      const items = [];
      const place = (mark, data) => items.push({ mark, ...data, s: liftToScreen(pose, data.at.x, data.at.y, data.at.up) });
      for (const g of ordered()) {
        if (g.world) { for (const d of g.world.collect(world, env)) place(g.world.key, d); continue; }
        for (const e of world.entities) {
          if (!e.alive || e.type !== "enemy" || e.spawning || e.boss) continue;
          let slot = 0, at = null;
          for (const m of HEAD_MARKS) {
            const d = m.of(e, env);
            if (!d) continue;
            at ??= { x: e.x, y: e.y, up: headTop(e) };
            place(m.key, { id: e.id, slot, at, ...d });
            slot += d.room ?? 0;
          }
        }
      }
      for (const m of SCREEN_MARKS) for (const d of m.collect(world, env)) items.push({ mark: m.key, ...d });
      return { items };
    },

    /**
     * 畫到覆蓋層的 2D 畫布上。ctx 的座標＝覆蓋層像素（W×H，寬 OVERLAY_W）；pose＝畫出來的鏡頭（同 describe）；
     * k＝畫布的實際像素對覆蓋層像素的倍率：位置對齊到實際像素（不糊邊），不對齊到覆蓋層像素（那樣會跟立牌差到 1 格、跟著鏡頭跳）。
     */
    paint(ctx, overlay, { W, H, pose, k = 1 }) {
      const snap = (v) => Math.round(v * k) / k;
      const project = (x, y, up) => { const p = liftToScreen(pose, x, y, up); return { x: p.nx * W, y: p.ny * H }; };
      const env = { W, H, time, project };
      for (const it of overlay.items) {
        const screen = screenOf(it.mark);
        if (screen) { screen.paint(ctx, it, env); continue; }
        markOf(it.mark).paint(ctx, it, snap(it.s.nx * W), snap(it.s.ny * H - (it.slot ?? 0)), env);
      }
    },
  };
}
