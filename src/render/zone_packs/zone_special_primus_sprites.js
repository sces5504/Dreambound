// 三誓斷界者（樞光庭首領）的新風格繪製器（外觀翻新，樣板 A）。
// 造型照外觀規格包 ENEMIES_AND_BOSSES.md 的文字描述。簽名：(pose) => { buf, ax, ay, top, lights }；動畫欄位 state／t／cycle／move 由 src/render/enemy_anim.js 算。
// 武器模組看 pose.form（沒有就看 pose.flags.form，模擬的 e.drawFlags）：greatsword 巨刃／spells 術式（空手、掌上光核）／dual 雙刃／none 轉階中空手單膝跪；
//   破甲看 pose.armorBroken（單側重肩甲碎掉、胸前裂光）。武器是獨立的部件，換模組只換手上拿的東西。
// 呼叫者：zone_special_primus.js（painters 表與新風格登記 styled）→ sprite_registry.js。畫法規則：docs/VISUAL_STYLE.md。
import { Sheet, motion, by, aim, zig, finishSprite } from "../sprites/style_kit.js";
import { arm, bipedLegs, blade, curve, spike } from "../sprites/creature_kit.js";

const TR = { iron: "#33363f", dark: "#1d1f26", cape: "#25272e", gold: "#a8843c", skin: "#d8c8b8", hair: "#e6e8ee", glow: "#ffd98a" }; // 黑鐵、銀白髮、暗金
const GOLD_LIGHT = [255, 215, 140];
const TWIN = { blade: "#3d404b", edge: TR.glow, guard: TR.gold, hilt: TR.dark };
const FORMS = ["greatsword", "spells", "dual", "none"];

/** 巨刃：握把在 (gx, gy)，往 ang（度）伸 len；寬厚的黑鐵刃身、一側暗金刃緣。 */
function greatBlade(s, gx, gy, ang, len) {
  const [ux, uy] = aim(ang), nx = -uy, ny = ux;
  s.limb(gx - ux * 7, gy - uy * 7, gx, gy, 2.2, 2.2, TR.dark); // 長握柄
  s.poly([[gx + nx * 3.6, gy + ny * 3.6], [gx + ux * (len - 9) + nx * 4.2, gy + uy * (len - 9) + ny * 4.2], [gx + ux * len, gy + uy * len], [gx + ux * (len - 5) - nx * 3, gy + uy * (len - 5) - ny * 3], [gx - nx * 3, gy - ny * 3]], TWIN.blade, 0.15);
  s.stroke(gx + nx * 3, gy + ny * 3, gx + ux * (len - 8) + nx * 3.6, gy + uy * (len - 8) + ny * 3.6, TR.gold); // 刃緣
  s.stroke(gx + nx * 5.5, gy + ny * 5.5, gx - nx * 5, gy - ny * 5, TR.gold, 2); // 護手
  return [gx + ux * len, gy + uy * len];
}

// ───────────────────────── 三誓斷界者（首領） ─────────────────────────
// 高大的白髮人形戰士：一邊肩上是黑灰色的重肩甲、背後長披風，腿是深色分節的腿甲；另一邊的手臂與半身是暗金色。
/**
 * 招式樣式：swing＝舉起武器往前下劈（巨刃、雙刃的斬擊；術式時是出掌）、dash＝前傾突進、cast＝空著的手高舉施法（各種落點術式、抓取）。
 */
const TRIOATH_MOVES = {
  forceAtk: "swing", swipe: "swing", rageAtk: "swing", iceClaw: "swing", adaptAtk: "swing", drop: "swing",
  dash: "dash", dashAttack: "dash", jump: "dash",
  grab: "cast", goldRain: "cast", arbalest: "cast", iceBlock: "cast", smiteStorm: "cast", starfall: "cast", doom: "cast", massDelusion: "cast", massSilence: "cast", spawnAttack: "cast",
};

/** 錨點＝腳下，高約 86 像素。圖面向右（正面站姿，出手用畫面右邊的手）。 */
export function paintTrioath(pose) {
  const f = pose.form ?? pose.flags?.form, form = FORMS.includes(f) ? f : "greatsword", broken = !!pose.armorBroken, kneel = form === "none";
  const s = new Sheet(200, 190), m = motion(pose), sw = kneel ? 0 : m.swing, kind = pose.move || "swing";
  const cx = 96, gy = 172, struck = Math.max(0, sw);
  const dy = Math.round(m.flinch * 2) - (m.walk ? Math.round(m.bob) : 0);
  const hipY = gy - 38 + dy + (kneel ? 14 : 0), shY = hipY - 27 + (kneel ? 3 : 0), shHalf = 10, lag = m.lag * 3;
  const lean = kneel ? 3 : kind === "dash" ? by(sw, 0, -2, 7) : kind === "swing" ? by(sw, 0, -3, 4) : 0;
  // 長披風（背後，垂到腳邊）
  s.poly([[cx - 9 + lean, shY + 1], [cx + 8 + lean, shY + 1], ...zig(cx + 15 + lag * 1.5, cx - 18 + lag * 1.5, gy - 3, 5, 6)], TR.cape, -0.2);
  const hx = cx + lean * 1.4, hy = shY - 8 + (kneel ? 4 : 0);
  for (const sg of [-1, 1]) curve(s, [[hx + sg * 4, hy - 1], [hx + sg * 7 - lag, hy + 8], [hx + sg * 6 - lag * 1.6, shY + 13]], 4, 1.8, TR.hair, sg < 0 ? 0 : -0.25); // 披在肩後的長髮
  // 腿：深色分節腿甲；轉階時單膝跪地
  if (kneel) {
    s.limb(cx - 4, hipY, cx - 8, hipY + 2, 6, 5.4, TR.iron); s.limb(cx - 8, hipY + 2, cx - 8, gy - 3, 5.4, 4.6, TR.iron); s.px(cx - 11, gy - 2, TR.dark, 7, 2); // 踩地的那隻腳
    s.limb(cx + 4, hipY, cx + 8, gy - 4, 6, 5, TR.iron, -0.15); s.px(cx + 6, gy - 3, TR.dark, 9, 2); // 著地的膝蓋
  } else {
    bipedLegs(s, m, { cx: cx + lean * 0.3, hipY, gy, gap: 4.6, w: 5.6, color: TR.iron, boot: TR.dark, step: 2 });
    for (const sg of [-1, 1]) s.px(Math.round(cx + lean * 0.3 + sg * 5) - 2, hipY + 16 - Math.round(Math.max(0, m.stride * sg) * 1.2), TR.cape, 5, 2); // 膝甲的分節線
  }
  // 上身：黑鐵胸甲，畫面右半邊是暗金
  s.poly([[cx - shHalf + lean, shY], [cx + shHalf + lean, shY], [cx + 6.5 + lean * 0.4, hipY + 2], [cx - 6.5 + lean * 0.4, hipY + 2]], TR.iron);
  s.poly([[cx + 1 + lean, shY], [cx + shHalf + lean, shY], [cx + 6.8 + lean * 0.5, hipY - 5], [cx + 1 + lean * 0.5, hipY - 5]], TR.gold, -0.05);
  for (const k of [-1, 0, 1]) s.poly([[cx + k * 5 - 3, hipY - 1], [cx + k * 5 + 3, hipY - 1], [cx + k * 6 + lag * 0.4, hipY + 8 - Math.abs(k)]], k === 1 ? TR.gold : TR.iron, k < 0 ? 0.1 : -0.15); // 腰下的甲片
  s.px(cx - 7 + Math.round(lean * 0.4), hipY - 3, TR.dark, 14, 2); // 腰帶
  if (broken || kneel) { s.stroke(cx - 6 + lean, shY + 4, cx - 1 + lean, shY + 15, TR.glow); s.light(cx - 3 + lean, shY + 9, kneel ? 7 : 4, GOLD_LIGHT); } // 破甲、轉階：胸前裂光
  // 手：畫面左邊黑鐵（重肩甲那一側）、畫面右邊暗金（拿武器）
  const hand = {};
  for (const sg of [-1, 1]) {
    const sx = cx + lean + sg * (shHalf + 1), sy = shY + 3;
    let tx = sx + sg * 3, ty = sy + 28.5 + m.breathe * 0.5;
    if (kneel) { tx = sx + sg * 5; ty = gy - 3; }
    else if (form === "spells" && sg < 0 && kind !== "cast") { tx = sx + 3; ty = sy + 13; } // 術式：左手托著光核
    else if (kind === "cast" && (sg < 0 || form === "spells")) { tx = sx + sg * by(sw, 3, 9, 12); ty = by(sw, ty, sy + 2, sy - 19); }
    else if (kind === "swing" && (sg > 0 || form === "dual")) { tx = sx + sg * by(sw, 3, 2, form === "spells" ? 22 : 18); ty = by(sw, ty, sy - 15, sy + (form === "spells" ? 1 : 9)); }
    else if (kind === "dash") { tx = sx + by(sw, sg * 3, sg * 2 - 3, sg > 0 ? 14 : -8); ty = by(sw, ty, sy + 20, sy + 15); }
    const j = arm(s, sx, sy, tx, ty, 15, 15, sg, sg < 0 ? 5.4 : 4.6, sg < 0 ? TR.iron : TR.gold, sg < 0 ? TR.iron : TR.gold, sg < 0 ? 0.05 : -0.1);
    s.blob(j.hx, j.hy, 2.6, 2.6, sg < 0 ? TR.dark : TR.skin);
    hand[sg] = j;
    if (sg < 0) { // 單側的重肩甲（破甲後只剩殘片）
      if (broken) { s.blob(sx - 1, sy - 2, 5.5, 4.5, TR.iron, 0.1); s.px(Math.round(sx) - 3, Math.round(sy) - 2, TR.glow, 2, 1); }
      else { s.blob(sx - 3, sy + 3, 8, 5.5, TR.iron, -0.1); s.blob(sx - 2, sy - 3, 10, 7.5, TR.iron, 0.1); spike(s, sx - 6, sy - 7, -0.7, -0.71, 10, 3, TR.iron, 0.15); s.px(Math.round(sx) - 9, Math.round(sy) + 2, TR.gold, 12, 1); }
    } else s.blob(sx + 1, sy - 1, 4.6, 4, TR.gold, -0.05); // 暗金側的小肩
  }
  // 武器模組（獨立部件）
  const R = hand[1], L = hand[-1];
  if (form === "greatsword") {
    const ang = kind === "swing" ? by(sw, 62, -112, 34) : kind === "dash" ? by(sw, 62, 96, 12) : 62;
    const tip = greatBlade(s, R.hx, R.hy, ang, 44);
    if (struck > 0.3) s.light(tip[0], tip[1], 3 + struck * 3, GOLD_LIGHT);
  } else if (form === "dual") {
    const ang = kind === "swing" ? by(sw, 64, -110, 38) : kind === "dash" ? by(sw, 64, 100, 8) : 64;
    blade(s, L.hx, L.hy, 180 - (kind === "dash" ? by(sw, 64, 100, 150) : ang), 30, TWIN);
    const tip = blade(s, R.hx, R.hy, ang, 30, TWIN);
    if (struck > 0.3) s.light(tip[0], tip[1], 3 + struck * 2, GOLD_LIGHT);
  } else if (form === "spells") { // 掌上的光核：平常在左手上，施法時升到頭上，出掌時在右手前
    const o = kind === "cast" && Math.abs(sw) > 0.2 ? [cx + lean, Math.min(L.hy, R.hy) - 7] : kind === "swing" && struck > 0.2 ? [R.hx + 6, R.hy] : [L.hx + 1, L.hy - 7];
    const r = 3.2 + Math.abs(sw) * 1.6;
    s.poly([[o[0], o[1] - r - 1], [o[0] + r, o[1]], [o[0], o[1] + r + 1], [o[0] - r, o[1]]], TR.glow, 0.3);
    s.px(Math.round(o[0]) - 1, Math.round(o[1]) - 1, "#ffffff", 2, 2);
    s.light(o[0], o[1], 5 + Math.abs(sw) * 4, GOLD_LIGHT);
  }
  // 頭：銀白長髮、臉；眼睛的位置帶一點暗金的光
  s.blob(hx, hy, 4.8, 5.6, TR.skin, 0.05);
  s.poly([[hx - 5.5, hy + 1], [hx - 5, hy - 5], [hx, hy - 7.5], [hx + 5, hy - 5], [hx + 5.5, hy + 1], [hx + 3, hy - 2], [hx, hy - 3], [hx - 3, hy - 2]], TR.hair, 0.1); // 瀏海與頭頂
  s.px(Math.round(hx) - 2, Math.round(hy) + 1, TR.dark); s.px(Math.round(hx) + 1, Math.round(hy) + 1, TR.dark);
  s.light(hx, hy + 1, 2.4, GOLD_LIGHT);
  return finishSprite(s, cx, gy, kneel ? 70 : 87, pose.facingLeft);
}

/** 新風格登記（zone_special_primus.js 併進區域包的 styled）。 */
export const PRIMUS_STYLED = {
  spTrioath: { moves: TRIOATH_MOVES, looks: FORMS.map((form) => ({ form })) },
};
