// 不受光照影響的覆蓋層：敵人血條、守鋒破綻、先鋒權標記、首領準星、浮動文字與橫幅。
import { PX } from "./ground.js";

export function createOverlay(rc) {
  const { juice, markers } = rc;

  function drawOverlayUi(octx, world, c) {
    const hero = world.hero;
    for (const e of world.entities) {
      if (!e.alive || e.type !== "enemy" || e.spawning || e.boss) continue;
      const x = Math.round(e.x * PX - c.x), y = Math.round(e.y * PX - c.y - (e.r * PX * 2.6 + 6) * (e.elite ? 1.2 : 1));
      if (e.hp < e.maxHp) {
        const w = Math.round(12 + e.r * 10);
        octx.fillStyle = "rgba(0,0,0,0.7)"; octx.fillRect(x - w / 2 - 1, y - 1, w + 2, 4);
        octx.fillStyle = e.elite ? "#ffb14a" : "#e2493a"; octx.fillRect(x - w / 2, y, Math.max(1, Math.round((w * e.hp) / e.maxHp)), 2);
      }
      if (e.mbEffect) rc.miniboss.drawName(octx, e, x, y); // 小頭目：頭上顯示抽到的特技名稱（src/render/miniboss_fx.js）
      // 守鋒破綻：三把小刀尖
      const pips = e.marks?.guardedge?.pips;
      if (pips !== undefined) {
        for (let i = 0; i < 3; i++) {
          octx.fillStyle = i < pips ? "#6ff0ff" : "rgba(80,110,120,0.6)";
          octx.fillRect(x - 5 + i * 4, y - 5, 2, 3);
          if (i < pips) octx.fillRect(x - 5 + i * 4, y - 6, 1, 1);
        }
      }
    }
    // 先鋒權標記：目標腳下的斷環
    const van = hero.skills.identity?.def.behavior === "vanguard" ? hero.skills.identity.state : null;
    if (van?.targetId) {
      const t = world.entities.find((e) => e.id === van.targetId && e.alive);
      if (t) {
        const x = Math.round(t.x * PX - c.x), y = Math.round(t.y * PX - c.y - t.r * PX * 2.6 - 10);
        for (let i = 0; i < 6; i++) {
          octx.fillStyle = i < van.stacks ? "#ffe2a0" : "rgba(120,100,70,0.7)";
          octx.fillRect(x - 11 + i * 4, y, 3, 2);
        }
      }
    }
    rc.mirage?.drawOverlay(octx, world, c, rc.W, rc.H); // 幻膚護盾條、迷惘的畫面邊緣
    if (rc.noText) return; // 標題畫面的示範戰鬥：不畫浮空字、橫幅、首領準星（使用者 2026-11-30）
    for (const mk of markers) {
      const k = mk.t / mk.life;
      if (mk.kind === "reticle") {
        const t = mk.id ? world.entities.find((e) => e.id === mk.id) : mk; // 沒有 id：固定位置（幻象現身點）
        if (!t) continue;
        const x = Math.round(t.x * PX - c.x), y = Math.round(t.y * PX - c.y);
        const r = 14 - k * 6;
        octx.strokeStyle = `rgba(255,${120 - k * 80},60,${0.6 + 0.4 * Math.sin(juice.time * 20)})`;
        octx.lineWidth = 1;
        octx.beginPath(); octx.arc(x, y - 8, r, 0.3, Math.PI * 2 - 0.3); octx.stroke();
        octx.fillStyle = "#ff6a3a"; octx.fillRect(x - 1, y - 9, 3, 3);
      } else if (mk.kind === "text") {
        const x = Math.round(mk.x * PX - c.x), y = Math.round(mk.y * PX - c.y - 30 - k * 10);
        octx.globalAlpha = k > 0.7 ? (1 - k) / 0.3 : 1;
        octx.font = `${mk.big ? 16 : 11}px "PingFang TC","Noto Sans TC",sans-serif`;
        octx.textAlign = "center";
        octx.fillStyle = "#000"; octx.fillText(mk.text, x + 1, y + 1);
        octx.fillStyle = mk.color; octx.fillText(mk.text, x, y);
        octx.globalAlpha = 1;
      } else if (mk.kind === "banner" && mk.text) {
        octx.globalAlpha = Math.min(1, (1 - k) * 2.5) * Math.min(1, k * 8);
        octx.font = `bold 20px "PingFang TC","Noto Serif TC",serif`;
        octx.textAlign = "center";
        octx.fillStyle = "rgba(0,0,0,0.6)"; octx.fillText(mk.text, rc.W / 2 + 1, rc.H * 0.3 + 1);
        octx.fillStyle = mk.color ?? "#f2e2b8"; octx.fillText(mk.text, rc.W / 2, rc.H * 0.3);
        if (mk.sub) { // 第二行小字（例：小頭目的特技提示）
          octx.font = `12px "PingFang TC","Noto Sans TC",sans-serif`;
          octx.fillStyle = "rgba(0,0,0,0.7)"; octx.fillText(mk.sub, rc.W / 2 + 1, rc.H * 0.3 + 19);
          octx.fillStyle = "#f2e2b8"; octx.fillText(mk.sub, rc.W / 2, rc.H * 0.3 + 18);
        }
        octx.globalAlpha = 1;
      }
    }
  }

  return { drawOverlayUi };
}
