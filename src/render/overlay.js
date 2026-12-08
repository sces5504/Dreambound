// 不受光照影響的覆蓋層：敵人血條、守鋒破綻、先鋒權標記、首領準星、浮動文字與橫幅。
// 「畫一個東西」的小函式（paintHpBar…paintBanner）兩套畫面共用：舊畫面在這裡用，HD-2D 的覆蓋層（hd2d/overlay_marks.js）在投影到畫面的位置上用。
import { PX } from "./ground.js";

/** 敵人血條：x＝條的中心、y＝血的那一列（外框往外多 1 像素）。 */
export function paintHpBar(octx, x, y, e) {
  const w = Math.round(12 + e.r * 10);
  octx.fillStyle = "rgba(0,0,0,0.7)"; octx.fillRect(x - w / 2 - 1, y - 1, w + 2, 4);
  octx.fillStyle = e.elite ? "#ffb14a" : "#e2493a"; octx.fillRect(x - w / 2, y, Math.max(1, Math.round((w * e.hp) / e.maxHp)), 2);
}
/** 守鋒破綻：三把小刀尖（(x, y)＝血條的位置）。 */
export function paintGuardPips(octx, x, y, pips) {
  for (let i = 0; i < 3; i++) {
    octx.fillStyle = i < pips ? "#6ff0ff" : "rgba(80,110,120,0.6)";
    octx.fillRect(x - 5 + i * 4, y - 5, 2, 3);
    if (i < pips) octx.fillRect(x - 5 + i * 4, y - 6, 1, 1);
  }
}
/** 先鋒權的進度：六格（(x, y)＝那一排的中心）。 */
export function paintVanguardStacks(octx, x, y, stacks) {
  for (let i = 0; i < 6; i++) {
    octx.fillStyle = i < stacks ? "#ffe2a0" : "rgba(120,100,70,0.7)";
    octx.fillRect(x - 11 + i * 4, y, 3, 2);
  }
}
/** 首領準星：(x, y)＝目標的腳下；k＝標記過了幾成；time＝畫面時間（閃爍）。 */
export function paintReticle(octx, x, y, k, time) {
  const r = 14 - k * 6;
  octx.strokeStyle = `rgba(255,${120 - k * 80},60,${0.6 + 0.4 * Math.sin(time * 20)})`;
  octx.lineWidth = 1;
  octx.beginPath(); octx.arc(x, y - 8, r, 0.3, Math.PI * 2 - 0.3); octx.stroke();
  octx.fillStyle = "#ff6a3a"; octx.fillRect(x - 1, y - 9, 3, 3);
}
/** 浮空的字（mk＝{ text, color, big }）：(x, y)＝字的基線中心；k＝過了幾成（最後三成淡出）。 */
export function paintFloatingText(octx, mk, x, y, k) {
  octx.globalAlpha = k > 0.7 ? (1 - k) / 0.3 : 1;
  octx.font = `${mk.big ? 16 : 11}px "PingFang TC","Noto Sans TC",sans-serif`;
  octx.textAlign = "center";
  octx.fillStyle = "#000"; octx.fillText(mk.text, x + 1, y + 1);
  octx.fillStyle = mk.color; octx.fillText(mk.text, x, y);
  octx.globalAlpha = 1;
}
/** 畫面上方的橫幅（mk＝{ text, color }）：W×H＝覆蓋層的大小；k＝過了幾成。 */
export function paintBanner(octx, mk, W, H, k) {
  octx.globalAlpha = Math.min(1, (1 - k) * 2.5) * Math.min(1, k * 8);
  octx.font = `bold 20px "PingFang TC","Noto Serif TC",serif`;
  octx.textAlign = "center";
  octx.fillStyle = "rgba(0,0,0,0.6)"; octx.fillText(mk.text, W / 2 + 1, H * 0.3 + 1);
  octx.fillStyle = mk.color ?? "#f2e2b8"; octx.fillText(mk.text, W / 2, H * 0.3);
  octx.globalAlpha = 1;
}

export function createOverlay(rc) {
  const { juice, markers } = rc;

  function drawOverlayUi(octx, world, c) {
    const hero = world.hero;
    for (const e of world.entities) {
      if (!e.alive || e.type !== "enemy" || e.spawning || e.boss) continue;
      const x = Math.round(e.x * PX - c.x), y = Math.round(e.y * PX - c.y - rc.headTopOf(e) - 5); // 血條在頭頂上方 5 像素（頭頂＝待機姿勢的精靈高度，draw_world.js headTopOf）
      if (e.hp < e.maxHp) paintHpBar(octx, x, y, e);
      if (e.mbEffect) rc.miniboss.drawName(octx, e, x, y); // 小頭目：頭上顯示抽到的特技名稱（src/render/miniboss_fx.js）
      // 守鋒破綻：三把小刀尖
      const pips = e.marks?.guardedge?.pips;
      if (pips !== undefined) paintGuardPips(octx, x, y, pips);
    }
    // 先鋒權標記：目標腳下的斷環
    const van = hero.skills.identity?.def.behavior === "vanguard" ? hero.skills.identity.state : null;
    if (van?.targetId) {
      const t = world.entities.find((e) => e.id === van.targetId && e.alive);
      if (t) {
        paintVanguardStacks(octx, Math.round(t.x * PX - c.x), Math.round(t.y * PX - c.y - rc.headTopOf(t) - 12), van.stacks);
      }
    }
    rc.mirage?.drawOverlay(octx, world, c, rc.W, rc.H); // 幻膚護盾條、迷惘的畫面邊緣
    if (rc.noText) return; // 標題畫面的示範戰鬥：不畫浮空字、橫幅、首領準星（使用者 2026-11-30）
    for (const mk of markers) {
      const k = mk.t / mk.life;
      if (mk.kind === "reticle") {
        const t = mk.id ? world.entities.find((e) => e.id === mk.id) : mk; // 沒有 id：固定位置（幻象現身點）
        if (!t) continue;
        paintReticle(octx, Math.round(t.x * PX - c.x), Math.round(t.y * PX - c.y), k, juice.time);
      } else if (mk.kind === "text") {
        paintFloatingText(octx, mk, Math.round(mk.x * PX - c.x), Math.round(mk.y * PX - c.y - 30 - k * 10), k);
      } else if (mk.kind === "banner" && mk.text) {
        paintBanner(octx, mk, rc.W, rc.H, k);
      }
    }
  }

  return { drawOverlayUi };
}
