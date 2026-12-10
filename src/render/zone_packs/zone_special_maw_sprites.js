// 暮顎吞誓者（首領）與棘契伴獸的新風格繪製器（外觀翻新，樣板 A）。
// 造型照外觀規格包 ENEMIES_AND_BOSSES.md 的文字描述。簽名：(pose) => { buf, ax, ay, top, lights }；動畫欄位 state／t／cycle／move 由 src/render/enemy_anim.js 算。
// 首領的形態看 pose.form（沒有就看 pose.flags.form，模擬的 e.drawFlags）：maw 本相／stance 交錯裂弧（side left／right）／hunter 聚束獵射／
//   radiant 連鎖曜爆／pact 棘契／star 落星災陣／overdrive 暗羽過載。
// 呼叫者：zone_special_maw.js（painters 表與新風格登記 styled）→ sprite_registry.js。畫法規則：docs/VISUAL_STYLE.md。
import { Sheet, motion, by, aim, finishSprite, DARK } from "../sprites/style_kit.js";
import { curve, arm, beastLegs, spike } from "../sprites/creature_kit.js";

const MW = { body: "#221a2e", deep: "#15101c", wing: "#3b2a55", edge: "#8a2a4c", eye: "#ff8a6a" }; // 深紫黑的身體、暗紅紫的刃緣
const EMBER = [255, 120, 100];

/**
 * 每種形態的羽刃怎麼擺（畫面右側的角度，左側鏡像；0＝水平往外、正＝往下、負＝往上）。
 * up／low＝上、下兩對羽刃的角度；curl＝每節再往內彎幾度；len＝上對的長度（下對短一點）；edge＝刃緣的顏色；
 * light＝這個形態的辨識光（null＝只有眼睛）；glow＝光有多強。
 */
const MAW_FORMS = {
  maw: { up: 50, low: 62, curl: 6, len: 27, edge: MW.edge, light: null, glow: 0 },
  stance: { up: -28, low: 24, curl: -9, len: 30, edge: "#c03a66", light: EMBER, glow: 0.6 }, // 羽刃翻出去成交錯的弧
  hunter: { up: 86, low: 90, curl: 0, len: 30, edge: "#e8e2ec", light: [235, 230, 240], glow: 0.8 }, // 羽刃收直貼身、伸手瞄準
  radiant: { up: 44, low: 58, curl: 6, len: 27, edge: "#ff8a6a", light: EMBER, glow: 1 }, // 身體更暗、內光外洩
  pact: { up: 38, low: 70, curl: 6, len: 27, edge: "#9cc4e8", light: [156, 196, 232], glow: 0.7 }, // 刃緣冷月色
  star: { up: -46, low: 34, curl: 0, len: 31, edge: "#e0c070", light: [255, 230, 160], glow: 1 }, // 四片外展成星形
  overdrive: { up: 102, low: 108, curl: 9, len: 29, edge: "#c9d6ff", light: [200, 215, 255], glow: 0.9 }, // 羽刃往前收攏包住身體
};
const formOf = (pose) => { const f = pose.form ?? pose.flags?.form; return MAW_FORMS[f] ? f : "maw"; };

/** 一片彎的羽刃：根部 (x, y)，往 ang（度）伸出，每節再轉 curl 度；外緣一條有顏色的刃線。回傳刃尖。 */
function featherBlade(s, x, y, ang, curl, len, sg, edge, bias) {
  const pts = [[x, y]], n = 4;
  for (let i = 0; i < n; i++) { const [ux, uy] = aim(ang + curl * i * 2), p = pts[i]; pts.push([p[0] + sg * ux * len / n, p[1] + uy * len / n]); }
  curve(s, pts, 6.4, 1.6, MW.wing, bias);
  for (let i = 1; i < n; i++) s.stroke(pts[i][0], pts[i][1] + 1, pts[i + 1][0], pts[i + 1][1] + 1, edge);
  return pts[n];
}

// ───────────────────────── 暮顎吞誓者（首領） ─────────────────────────
// 纖細的黑色人形剪影：頭後拖著長髮與一條細長的尾飾，身側與背後垂著兩對彎彎的羽刃；手很細很長、腰窄、腿長。深紫黑，刃緣暗紅紫。不是巨獸的大嘴。
/**
 * 招式樣式：slash＝揮手帶著羽刃斬（普攻、割喉）、cast＝兩手抬起施法、aim＝伸手直指（暗矛、狙擊、噬咬的鎖定）、dash＝前傾滑步（影行）。
 */
const MAW_MOVES = { atk: "slash", sliceThroat: "slash", shadowWalk: "dash", darkSpear: "aim", precisionShot: "aim", chomp: "aim",
  pillarOfFlame: "cast", scatterShot: "cast", chainReaction: "cast", annihilation: "cast", moonlightPact: "cast", purgatory: "cast", cataclysm: "cast", cataclysmEnd: "cast", shadowOverdrive: "cast" };

/** 錨點＝腳下，高約 64 像素。圖面向右（正面站姿，出手用畫面右邊的手）。 */
export function paintMawDevourer(pose) {
  const s = new Sheet(150, 140), m = motion(pose), form = formOf(pose), F = MAW_FORMS[form], sw = m.swing, kind = pose.move || "cast";
  const cx = 74, gy = 126, wound = Math.max(0, -sw), struck = Math.max(0, sw), mirror = form === "stance" && pose.flags?.side === "right" ? -1 : 1;
  const dy = Math.round(m.flinch * 2) - (m.walk ? Math.round(m.bob) : 0) + (form === "hunter" ? 3 : 0);
  const hipY = gy - 31 + dy, shY = hipY - 21, shHalf = 6, lag = m.lag * 3;
  const lean = (kind === "dash" ? by(sw, 0, -2, 6) : kind === "aim" ? by(sw, 0, -2, 3) : kind === "slash" ? sw * 2 : 0) + (form === "hunter" ? 2 : 0);
  const body = form === "radiant" ? MW.deep : MW.body;
  // 頭後的長髮與細長的尾飾（在最後面）
  const hx = cx + lean * 1.4, hy = shY - 7;
  curve(s, [[hx - 2, hy - 3], [hx - 7 - lag, hy + 6], [hx - 9 - lag * 1.5, shY + 14], [hx - 7 - lag * 2, hipY + 2]], 5, 1.6, MW.deep, -0.1);
  curve(s, [[hx + 1, hy - 4], [hx + 8 - lag, hy + 2], [hx + 12 - lag * 1.6, shY + 16], [hx + 10 - lag * 2.2, hipY + 12], [hx + 13 - lag * 2.6, hipY + 22]], 1.8, 1, MW.edge, -0.2);
  // 兩對羽刃（背後）：上對從肩後、下對從腰後
  const tips = [];
  for (const sg of [-1, 1]) {
    const slashing = kind === "slash" && sg === mirror, swing = slashing ? by(sw, 0, -55, 45) : 0; // 出手那一側的上羽刃跟著揮
    const breathe = m.breathe * 2 + (sg === mirror ? 0 : form === "stance" ? 14 : 0);
    tips.push(featherBlade(s, cx + lean + sg * (shHalf - 1), shY + 4, F.up + swing + breathe, F.curl, F.len, sg, F.edge, sg < 0 ? 0.1 : -0.15));
    tips.push(featherBlade(s, cx + lean * 0.5 + sg * 3, hipY - 4, F.low + breathe, F.curl, F.len - 7, sg, F.edge, sg < 0 ? 0 : -0.25));
  }
  // 長腿
  for (const sg of [-1, 1]) {
    const lift = Math.max(0, m.stride * sg) * 2, fx = cx + sg * 4 + (kind === "dash" ? sg * struck * 3 : 0), fy = gy - 1.5 - lift;
    s.limb(cx + sg * 2.4 + lean * 0.3, hipY, fx, fy, 3.4, 2.2, body, sg < 0 ? 0 : -0.15);
    s.px(fx - 1 + (sg > 0 ? 0 : -1), fy + 0.5, body, 3, 1);
  }
  // 身體：窄腰、細長的上身
  s.poly([[cx - shHalf + lean, shY], [cx + shHalf + lean, shY], [cx + 3 + lean * 0.6, shY + 13], [cx + 4.5 + lean * 0.3, hipY + 2], [cx - 4.5 + lean * 0.3, hipY + 2], [cx - 3 + lean * 0.6, shY + 13]], body);
  s.px(Math.round(cx + lean * 0.8), shY + 3, F.edge, 1, 8); // 胸口的一道縫
  if (F.light) s.light(cx + lean * 0.8, shY + 7, 2 + F.glow * 4, F.light);
  // 細長的手
  for (const sg of [-1, 1]) {
    const main = sg === mirror, sx = cx + lean + sg * shHalf, sy = shY + 2;
    let tx = sx + sg * 3, ty = sy + 25 + m.breathe * 0.5, glow = 0;
    if (form === "hunter" && sg > 0) { tx = sx + 25; ty = sy + 1; glow = 1; } // 聚束獵射：右手直指前方
    else if (form === "pact" && sg < 0) { tx = sx - 9; ty = sy - 20; glow = 0.8; } // 棘契：左手高舉
    else if (form === "star") { tx = sx + sg * 17; ty = sy - 12; glow = 0.5; } // 落星災陣：兩手斜舉
    else if (form === "overdrive") { tx = cx + lean + sg * 2; ty = sy + 12; } // 暗羽過載：兩手收在胸前
    if (kind === "cast" && form === "maw") { tx = sx + sg * by(sw, 3, 9, 14); ty = by(sw, ty, sy + 6, sy - 15); glow = Math.abs(sw); }
    else if (kind === "aim" && sg > 0 && form !== "hunter") { tx = sx + by(sw, 3, -2, 25); ty = by(sw, ty, sy + 2, sy); glow = Math.abs(sw); }
    else if (kind === "slash" && main) { tx = sx + sg * by(sw, 3, -6, 21); ty = by(sw, ty, sy - 15, sy + 9); glow = struck * 0.6; }
    else if (kind === "dash") { tx = sx - by(sw, -sg * 3, 4, 10); ty = by(sw, ty, sy + 18, sy + 16); }
    const j = arm(s, sx, sy, tx, ty, 13, 13, sg, 2.4, body, body, sg < 0 ? 0.1 : -0.15);
    const ua = Math.atan2(j.hy - j.ey, j.hx - j.ex);
    for (const k of [-0.4, 0.4]) s.stroke(j.hx, j.hy, j.hx + Math.cos(ua + k) * 4, j.hy + Math.sin(ua + k) * 4, F.edge); // 尖指
    if (glow > 0.2) s.light(j.hx + Math.cos(ua) * 3, j.hy + Math.sin(ua) * 3, 2 + glow * 3, F.light ?? EMBER);
  }
  // 頭：小而尖的臉、兩點眼光
  s.blob(hx, hy, 4.2, 5, body, 0.1);
  s.poly([[hx - 3, hy], [hx + 3, hy], [hx, hy + 6]], DARK, -1);
  s.px(Math.round(hx) - 2, Math.round(hy), MW.eye); s.px(Math.round(hx) + 1, Math.round(hy), MW.eye);
  s.light(hx, hy, 2.2, EMBER);
  for (const sg of [-1, 1]) spike(s, hx + sg * 3, hy - 3, sg * 0.5, -0.87, 5, 1.3, body, 0.1); // 頭上兩支小尖角
  if (F.glow > 0.8 && F.light) for (const t of tips) s.light(t[0], t[1], 2.5, F.light); // 形態全開：羽刃尖端也亮
  return finishSprite(s, cx, gy, 66, pose.facingLeft);
}

// ───────────────────────── 棘契伴獸 ─────────────────────────
// 四足的狼形：長吻、尖耳、長尾、腿長。冷月灰藍的毛色，跟深紫黑的本體分得開。
const PB = { fur: "#6f86a8", dark: "#46587a", pale: "#cfe0f2", eye: "#e2f2ff" };
/** 動作：走路對角步、尾巴跟著擺；蓄勢身體後收壓低，出手往前撲咬。圖面向右，肩高約 22 像素。 */
export function paintMawPactBeast(pose) {
  const s = new Sheet(92, 64), m = motion(pose), sw = m.swing, wound = Math.max(0, -sw), struck = Math.max(0, sw);
  const cx = 44, gy = 56, bx = cx + struck * 5 - wound * 3, by0 = gy - 17 + wound * 2 + Math.round(m.breathe * 0.6) - Math.round(m.bob) + Math.round(m.flinch);
  const legs = { front: bx + 9, hind: bx - 10, y: by0 + 2, gy, len: 17, w: 2.8, color: PB.fur, paw: PB.pale, step: 4, reach: struck * 4 };
  curve(s, [[bx - 13, by0 - 1], [bx - 20 - m.lag * 2, by0 + 2], [bx - 26 - m.lag * 3, by0 + 7 - struck * 6]], 3.4, 1.6, PB.dark, -0.1); // 長尾
  beastLegs(s, m, true, { ...legs, color: PB.dark, paw: null });
  s.blob(bx, by0, 14, 5.6, PB.fur); // 修長的身體
  s.blob(bx + 9, by0 - 1, 6.5, 6.4, PB.fur, 0.1); // 胸
  for (let i = 0; i < 4; i++) spike(s, bx + 8 - i * 5, by0 - 5, -0.5, -0.87, 4.5 - i * 0.5, 1.6, PB.pale, 0.2); // 背上的棘毛
  beastLegs(s, m, false, legs);
  const hx = bx + 17 + struck * 3, hy = by0 - 4 + wound * 3 + struck * 2; // 頭：長吻、尖耳
  s.limb(bx + 12, by0 - 3, hx, hy, 5, 4.4, PB.fur, 0.1);
  s.blob(hx, hy, 4.2, 3.8, PB.fur, 0.1);
  s.limb(hx + 2, hy + 0.5, hx + 9, hy + 1.5, 3, 1.8, PB.fur, 0.05);
  if (struck > 0.3) s.limb(hx + 2, hy + 3, hx + 8, hy + 5, 1.8, 1.2, PB.dark, -0.2); // 張嘴
  for (const k of [0, 3]) spike(s, hx - 3 + k, hy - 3, -0.3, -0.95, 5.5, 1.5, k ? PB.fur : PB.dark, 0.1);
  s.px(Math.round(hx) + 1, Math.round(hy) - 1, PB.eye);
  s.light(hx + 1, hy - 1, 1.8 + wound * 2, [200, 225, 255]);
  return finishSprite(s, cx, gy, 26, pose.facingLeft);
}

/** 新風格登記（zone_special_maw.js 併進區域包的 styled）。 */
export const MAW_STYLED = {
  spMawDevourer: { moves: MAW_MOVES, looks: [{ form: "maw" }, { form: "stance" }, { form: "stance", side: "left" }, { form: "stance", side: "right" }, { form: "hunter" }, { form: "radiant" }, { form: "pact" }, { form: "star" }, { form: "overdrive" }] },
  spMawPactBeast: {},
};
