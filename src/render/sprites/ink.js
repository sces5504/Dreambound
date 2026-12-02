// 靛痕庭敵人與首領的新風格繪製器（外觀翻新，樣板 A）：懸刃侍、裂袖刀影、鉤矛巡影、墨簷哨、燼角伏獸、燧紋守者、折鋒游衛。
// 造型照外觀規格包 ENEMIES_AND_BOSSES.md 的文字描述。簽名：(pose) => { buf, ax, ay, top, lights }；pose 的動畫欄位 state／t／cycle／move 由 src/render/enemy_anim.js 算。
// 呼叫者：draw_world.js 的 PAINTERS（綁定在 src/content/assets.js）。畫法規則：docs/VISUAL_STYLE.md。
import { Sheet, motion, lerp, by, zig, aim, finishSprite, DARK } from "./style_kit.js";
import { curve, beastLeg, beastLegs, bipedLegs, arm, robe, hover } from "./creature_kit.js";

const VOID = "#0e0f16"; // 空的領口、兜帽裡面（沒有臉）

/** 一把直刃：護手在 (gx, gy)，往 ang（度）伸 len；回傳劍尖。 */
function straightBlade(s, gx, gy, ang, len, c) {
  const [ux, uy] = aim(ang), nx = -uy, ny = ux;
  s.limb(gx, gy, gx - ux * 5, gy - uy * 5, 2, 2, c.hilt); // 握柄
  s.px(gx - ux * 6 - 1, gy - uy * 6 - 1, c.guard, 2, 2); // 柄頭
  s.poly([[gx + nx * 1.7, gy + ny * 1.7], [gx + ux * (len - 4) + nx * 1.5, gy + uy * (len - 4) + ny * 1.5], [gx + ux * len, gy + uy * len], [gx + ux * (len - 4) - nx * 1.5, gy + uy * (len - 4) - ny * 1.5], [gx - nx * 1.7, gy - ny * 1.7]], c.blade, 0.2);
  s.stroke(gx + ux * 1, gy + uy * 1, gx + ux * (len - 4), gy + uy * (len - 4), c.edge); // 劍脊
  s.stroke(gx + nx * 4, gy + ny * 4, gx - nx * 4, gy - ny * 4, c.guard, 2); // 護手
  return [gx + ux * len, gy + uy * len];
}

// ───────────────────────── 懸刃侍 ─────────────────────────
// 沒有肉身的懸浮長直劍：細長淺色刃身、深色護手與握柄、柄頭垂著墨穗、淡淡的靈光。不能補一個持劍的人。
const HB = { blade: "#dfe6f2", edge: "#9aa6c0", guard: "#2b2d3c", hilt: "#4a4660", tassel: "#5b5f8a" };

/** 動作：平常劍尖朝下懸著微微上下飄；蓄勢時整把劍轉平、往後收（劍尖對齊）；出手整把往前刺。浮空高約 36 像素。 */
export function paintHangblade(pose) {
  const s = new Sheet(72, 60), m = motion(pose), sw = m.swing;
  const cx = 32, gy = 54, fl = hover(m, 1.5);
  const ang = by(sw, 80, 6, 0);
  const gx = cx + by(sw, -1, -8, 8), gyy = by(sw, gy - 29, gy - 19, gy - 15) + fl * (1 - Math.abs(sw)) - m.flinch;
  const [ux, uy] = aim(ang);
  const px = gx - ux * 6, py = gyy - uy * 6; // 柄頭：墨穗從這裡垂下來，落後於劍的動作
  curve(s, [[px, py], [px - 2 - m.lag * 1.5, py + 4], [px - 3 - m.lag * 2.5, py + 9]], 1.6, 1, HB.tassel);
  curve(s, [[px, py], [px + 1 - m.lag * 1.5, py + 3], [px + 1 - m.lag * 2.5, py + 7]], 1.4, 1, HB.tassel, -0.4);
  straightBlade(s, gx, gyy, ang, 23, HB);
  s.light(gx + ux * 12, gyy + uy * 12, 3, [190, 200, 255]);
  return finishSprite(s, cx, gy, 36, pose.facingLeft);
}

// ───────────────────────── 裂袖刀影 ─────────────────────────
// 沒有頭的黑衣刀客：空的衣領、短上衣配長下襬、灰白腰帶交叉綁住腰腹、淺色的手和腳、一手持細長單刃刀、腰側有鞘。
const RS = { cloth: "#2a2b3a", sash: "#b9bccb", skin: "#8f93a8", blade: "#d3d8e6", edge: "#8d94ab", sheath: "#15161f" };

/** 動作：蓄勢＝側身把刀收到腰側（像收進鞘裡）；出手＝轉腰往前橫斬，衣角比腰晚一點擺過去。沒有頭，站著高約 32 像素。 */
export function paintRentsleeve(pose) {
  const s = new Sheet(72, 58), m = motion(pose), sw = m.swing;
  const cx = 32, gy = 52, dy = Math.round(-m.bob + m.crouch * 1.5 + m.flinch);
  const shY = gy - 28 + dy, waistY = gy - 18 + dy, lean = sw * 1.5, lag = m.lag * 2;
  // 淺色的腳（下襬底下露出來）
  for (const sg of [-1, 1]) { const lift = Math.max(0, m.stride * sg) * 2; s.px(cx + sg * 3 - 1, gy - 2 - lift, RS.skin, 3, 2); }
  robe(s, cx + lean * 0.3, waistY - 1, gy - 2, 4.5, 7.5, RS.cloth, lag, { teeth: 5, amp: 3, bias: -0.1 }); // 長下襬（破邊）
  s.stroke(cx - 6, waistY + 2, cx - 11, waistY + 11, RS.sheath, 2); // 腰側的鞘
  s.px(cx - 12, waistY + 11, RS.sash);
  s.poly([[cx - 5.5 + lean, shY], [cx + 5.5 + lean, shY], [cx + 4.5, waistY + 1], [cx - 4.5, waistY + 1]], RS.cloth); // 短上衣
  s.stroke(cx - 4.5, waistY - 3, cx + 4.5, waistY + 1, RS.sash); s.stroke(cx + 4.5, waistY - 3, cx - 4.5, waistY + 1, RS.sash); // 交叉的腰帶
  s.stroke(cx + 3, waistY, cx + 5 + lag * 0.5, waistY + 5, RS.sash); // 帶尾
  // 空的衣領：一圈立領，裡面是空的
  s.blob(cx + lean, shY - 1, 3.5, 2.4, RS.cloth, 0.2);
  s.blob(cx + lean, shY - 1.4, 2.2, 1.3, VOID, -1);
  s.light(cx + lean, shY - 3, 2, [200, 180, 255]);
  // 另一隻手（畫面左、身後）：垂著，袖口破成條
  const off = arm(s, cx - 5.5 + lean, shY + 1.5, cx - 7 - m.stride * 1.5, shY + 11, 5, 5, 1, 2.6, RS.cloth);
  s.px(off.hx - 1, off.hy, RS.skin, 2, 2);
  // 持刀的手：平常刀尖朝前下；蓄勢收到左腰（刀尖朝後下，像在鞘裡）；出手往前橫斬
  const hand = arm(s, cx + 5.5 + lean, shY + 1.5, cx + by(sw, 8.5, -5, 15), by(sw, shY + 11.5, waistY + 2, shY + 3), 5.5, 5.5, -1, 2.8, RS.cloth);
  const ang = by(sw, 38, 152, -12), [ux, uy] = aim(ang);
  for (const k of [0, 1]) s.stroke(hand.hx + ux * 2 - uy * k, hand.hy + uy * 2 + ux * k, hand.hx + ux * (18 - k * 2) - uy * k, hand.hy + uy * (18 - k * 2) + ux * k, k ? RS.edge : RS.blade); // 細長單刃
  s.stroke(hand.hx - ux * 2, hand.hy - uy * 2, hand.hx + ux * 1, hand.hy + uy * 1, RS.sheath, 2); // 柄
  s.px(hand.hx - 1, hand.hy - 1, RS.skin, 2, 2);
  return finishSprite(s, cx, gy, 32, pose.facingLeft);
}

// ───────────────────────── 鉤矛巡影 ─────────────────────────
// 灰白長袍的無面槍兵：兜帽裡是空的、黑色腰封與暗色衣緣、露出手和靴、斜持一把穿過全身的長矛。
const HS = { robe: "#c9ccd6", trim: "#23242f", skin: "#8f93a8", boot: "#1b1c25", shaft: "#4a3f3a", tip: "#3a4052", steel: "#aab3c8" };

/** 招式 → 動作樣式：thrust＝矛往後拉平再送出（刺擊、衝刺）；sweep＝矛舉到身後再橫掃。招式名稱＝src/sim/enemies/ink_enemies.js 的 startAction。 */
const HOOKSPEAR_MOVES = { thrust: "thrust", dash: "thrust", sweep: "sweep" };

/** 站著高約 36 像素。矛長 38，用「前手的位置＋角度」決定，後手握在往後 10 像素的地方。 */
export function paintHookspear(pose) {
  const s = new Sheet(100, 76), m = motion(pose), sw = m.swing, sweep = pose.move === "sweep";
  const cx = 44, gy = 66, dy = Math.round(-m.bob + m.crouch * 1.5 + m.flinch);
  const shY = gy - 27 + dy, waistY = gy - 17 + dy, headY = shY - 4, lean = sw * 1.5, lag = m.lag * 2;
  bipedLegs(s, m, { cx, hipY: gy - 8, gy, gap: 2.5, w: 2.4, color: HS.trim, boot: HS.boot });
  robe(s, cx + lean * 0.3, waistY, gy - 4, 4.5, 7, HS.robe, lag, { teeth: 4, amp: 1.5 }); // 長袍下半
  s.stroke(cx - 6.5 + lag, gy - 5, cx + 6.5 + lag, gy - 5, HS.trim); // 暗色衣緣
  s.poly([[cx - 6 + lean, shY], [cx + 6 + lean, shY], [cx + 4.5, waistY + 1], [cx - 4.5, waistY + 1]], HS.robe, 0.1); // 上身
  s.poly([[cx - 4.8, waistY - 2], [cx + 4.8, waistY - 2], [cx + 4.8, waistY + 1.5], [cx - 4.8, waistY + 1.5]], HS.trim); // 黑腰封
  // 矛：前手的位置與角度（度）。平常斜持（矛尖朝右上）；thrust：往後拉平 → 往前送；sweep：舉到身後朝上 → 掃到前下方
  const fx = cx + (sweep ? by(sw, 6, -2, 10) : by(sw, 6, -1, 13)), fy = sweep ? by(sw, shY + 7, shY - 2, shY + 9) : by(sw, shY + 7, shY + 6, shY + 5);
  const ang = sweep ? by(sw, -52, -118, 24) : by(sw, -52, -6, 0), [ux, uy] = aim(ang);
  const bx = fx - ux * 10, byy = fy - uy * 10; // 後手
  const back = arm(s, cx - 6 + lean, shY + 1.5, bx, byy, 5.5, 5.5, 1, 2.8, HS.robe, HS.robe, -0.2);
  s.stroke(fx - ux * 17, fy - uy * 17, fx + ux * 17, fy + uy * 17, HS.shaft, 2); // 矛桿
  const tx = fx + ux * 17, ty = fy + uy * 17;
  s.poly([[tx - uy * 2, ty + ux * 2], [tx + ux * 8, ty + uy * 8], [tx + uy * 2, ty - ux * 2]], HS.tip, 0.3); // 尖刃
  s.stroke(tx + ux * 2, ty + uy * 2, tx + ux * 7, ty + uy * 7, HS.steel);
  s.stroke(tx + uy * 2, ty - ux * 2, tx + uy * 4 - ux * 2, ty - ux * 4 - uy * 2, HS.tip); // 鉤
  s.px(back.hx - 1, back.hy - 1, HS.skin, 2, 2);
  const front = arm(s, cx + 6 + lean, shY + 1.5, fx, fy, 5.5, 5.5, -1, 2.8, HS.robe);
  s.px(front.hx - 1, front.hy - 1, HS.skin, 2, 2);
  // 兜帽：裡面沒有臉
  s.blob(cx + lean, headY, 4.5, 4.8, HS.robe, 0.1);
  s.blob(cx + lean + 0.8, headY + 0.6, 2.8, 3.2, VOID, -1);
  s.light(cx + lean + 1, headY + 0.5, 1.6, [180, 200, 255]);
  return finishSprite(s, cx, gy, 36, pose.facingLeft);
}

// ───────────────────────── 墨簷哨 ─────────────────────────
// 戴寬圓斗笠的黑色瘦長弓手：長直褲、短衣與腰帶、臉藏在帽檐的陰影裡、弓是清楚的弧形。
const IE = { cloth: "#262733", hat: "#1c1d27", rim: "#8d90a6", bow: "#6a5a48", string: "#c8cce0", arrow: "#e6e9ff", skin: "#8f93a8" };

/** 招式 → 動作樣式：shoot＝平射；rain＝朝天拉弓（箭雨）。 */
const INKEAVE_MOVES = { rain: "rain", retreat: "shoot" };

/** 動作：蓄勢＝持弓的手伸直、後手把弦拉到臉旁（搭著一支發亮的箭）；出手＝鬆弦。走路時帽檐不晃。站著高約 36 像素（含斗笠）。 */
export function paintInkeave(pose) {
  const s = new Sheet(76, 66), m = motion(pose), sw = m.swing, rain = pose.move === "rain";
  const cx = 34, gy = 56, dy = Math.round(-m.bob * 0.6 + m.flinch);
  const shY = gy - 25 + dy, waistY = gy - 15 + dy, headY = shY - 4.5;
  bipedLegs(s, m, { cx, hipY: waistY + 1, gy, gap: 2.2, w: 2.4, color: IE.cloth, boot: IE.hat, spread: 0.3 }); // 長直褲
  s.poly([[cx - 5, shY], [cx + 5, shY], [cx + 4, waistY + 2], [cx - 4, waistY + 2]], IE.cloth); // 短衣
  s.stroke(cx - 4, waistY, cx + 4, waistY, IE.rim); // 腰帶
  // 弓：前手握在弓的中間。draw＝拉弦的量（0 沒拉、1 拉滿）
  const aimDeg = rain ? by(sw, 18, -62, -62) : by(sw, 18, 0, 0), [ux, uy] = aim(aimDeg), nx = -uy, ny = ux; // 平常弓直立在身前
  const draw = Math.max(0, -sw), raise = Math.min(1, Math.abs(sw) * 2);
  const fx = cx + lerp(8.5, rain ? 9 : 11.5, raise), fy = lerp(shY + 10, rain ? shY - 4 : shY + 2, raise);
  const tip = (sg) => [fx - ux * 3 + nx * 8 * sg, fy - uy * 3 + ny * 8 * sg];
  const pull = [fx - ux * (3 + draw * 7), fy - uy * (3 + draw * 7)]; // 弦被拉到的位置
  const rear = arm(s, cx - 5, shY + 1.5, draw > 0 ? pull[0] : cx - 6, draw > 0 ? pull[1] : shY + 11 + m.stride, 5, 5, 1, 2.4, IE.cloth, IE.cloth, -0.2);
  s.px(rear.hx - 1, rear.hy - 1, IE.skin, 2, 2);
  for (const sg of [-1, 1]) s.stroke(tip(sg)[0], tip(sg)[1], pull[0], pull[1], IE.string); // 弦
  if (draw > 0.3) { // 搭著的箭
    s.stroke(pull[0], pull[1], fx + ux * 6, fy + uy * 6, IE.arrow);
    s.light(fx + ux * 6, fy + uy * 6, 2, [230, 200, 255]);
  }
  curve(s, [tip(-1), [fx - nx * 4.5 - ux * 0.6, fy - ny * 4.5 - uy * 0.6], [fx + ux * 0.6, fy + uy * 0.6], [fx + nx * 4.5 - ux * 0.6, fy + ny * 4.5 - uy * 0.6], tip(1)], 1.8, 1.8, IE.bow); // 弓身
  const front = arm(s, cx + 5, shY + 1.5, fx, fy, 5.5, 5.5, -1, 2.4, IE.cloth);
  s.px(front.hx - 1, front.hy - 1, IE.skin, 2, 2);
  // 頭與斗笠：寬圓的帽檐蓋住臉，只留下巴的一點暗影
  s.blob(cx, headY + 1, 3.2, 3.4, IE.cloth, -0.4);
  s.blob(cx, headY - 1.5, 9.5, 2.6, IE.hat, 0.15);
  s.blob(cx, headY - 3.5, 3.5, 2, IE.hat, 0.3);
  s.stroke(cx - 9, headY - 0.5, cx + 9, headY - 0.5, IE.rim); // 帽檐的亮邊
  return finishSprite(s, cx, gy, 36, pose.facingLeft);
}

// ───────────────────────── 燼角伏獸 ─────────────────────────
// 白黑對比強烈的四足虎形神獸：寬大的獸首、長尾、強壯前爪、肩頸外圍的尖片飾甲、白底黑條紋；角尖帶餘燼的光。主體是虎，不是小蜥蜴。
const EH = { fur: "#e4e2dc", ink: "#23232e", belly: "#b9b6b0", horn: "#3a3340", ember: "#ffa24a", eye: "#ffd27a", fang: "#fffbe8" };

/** 招式 → 動作樣式：swipe＝前爪抬起再拍下；pounce＝蹲低再整隻撲出去；roar＝抬頭張口咆哮（火雨、登場踏地）。 */
const EMBERHORN_MOVES = { swipe: "swipe", pounce: "pounce", fireRain: "roar", entry: "roar" };

/** 圖面向右。肩高約 30 像素、含角約 46；身長約 70。 */
export function paintEmberhorn(pose) {
  const s = new Sheet(124, 84), m = motion(pose), sw = m.swing, kind = pose.move || "swipe";
  const gy = 74, wound = Math.max(0, -sw), struck = Math.max(0, sw);
  const pounce = kind === "pounce", roar = kind === "roar";
  const leap = pounce ? struck : 0; // 撲出去：身體拉長、離地
  const low = Math.round((pounce ? wound * 5 : m.crouch * 2) - leap * 4 - m.bob + m.flinch * 2);
  const bx = 56 + (pounce ? struck * 6 - wound * 3 : struck * 2), byy = gy - 27 + low + (m.walk ? 0 : m.breathe * 0.5);
  const swiping = kind === "swipe" && sw !== 0; // 拍擊：近側的前腿改成抬起來的那一隻（下面另外畫）
  const legs = (far) => beastLegs(s, m, far, { front: bx + 15, hind: bx - 17, y: byy + 5, gy: gy - leap * 3, len: 24, w: far ? 5 : 6, color: EH.fur, paw: EH.ink, step: 4, reach: leap * 9, noFront: !far && swiping });
  legs(true);
  // 長尾：從臀部往後上方彎，咆哮時往後伸直；一節一節的黑環
  const tx = bx - 24, ty = byy - 3, sway = m.lag * 2, flat = roar ? wound + struck : leap;
  const tail = [[tx, ty], [tx - 9, ty - 4 + flat * 4], [tx - 16, ty - 12 + flat * 10 + sway], [tx - 19, ty - 21 + flat * 18 + sway * 1.5]];
  curve(s, tail, 5, 2.5, EH.fur);
  for (const k of [1, 2]) s.blob(tail[k][0], tail[k][1], 2.6, 2.2, EH.ink);
  s.blob(tail[3][0], tail[3][1], 2, 2, EH.ink);
  // 身體：臀＋胸（前重），下面一條腹
  s.blob(bx - 13, byy + 1, 13, 10.5, EH.fur, -0.1);
  s.blob(bx + 8, byy - 1, 15, 12.5, EH.fur);
  s.blob(bx - 2, byy + 8, 14, 4, EH.belly, -0.2);
  for (const [ox, len] of [[-20, 9], [-13, 12], [-5, 12], [3, 11]]) s.stroke(bx + ox, byy - 9 + Math.abs(ox + 8) * 0.15, bx + ox + 2.5, byy - 9 + len, EH.ink, 2); // 黑條紋
  // 肩頸的尖片飾甲：三片往後上方翹的墨色尖片
  for (const [ox, oy, l] of [[2, -11, 10], [9, -12, 12], [16, -10, 9]]) s.poly([[bx + ox - 3, byy + oy + 4], [bx + ox - 6, byy + oy - l], [bx + ox + 3, byy + oy + 2]], EH.ink, 0.3);
  // 頭：寬大的獸首。咆哮＝抬頭張口；拍擊／撲擊＝往前探
  const up = roar ? wound * 5 + struck * 7 : 0, open = roar ? wound * 2 + struck * 5 : struck * 3;
  const hx = bx + 26 + (roar ? 0 : struck * 3), hy = byy - 3 - up + (pounce ? wound * 2 : 0);
  s.limb(bx + 16, byy - 2, hx - 3, hy, 14, 13, EH.fur, 0.05); // 頸
  s.poly([[hx - 2, hy + 5], [hx + 14, hy + 5 + open], [hx + 11, hy + 10 + open], [hx - 4, hy + 10]], EH.belly, -0.1); // 下顎
  s.blob(hx, hy, 11, 9.5, EH.fur, 0.1);
  s.poly([[hx + 5, hy - 2], [hx + 16, hy], [hx + 15, hy + 5], [hx + 4, hy + 6]], EH.fur, 0.3); // 吻
  s.px(hx + 14, hy, EH.ink, 2, 2); // 鼻
  for (const sg of [-1, 1]) s.stroke(hx - 6, hy + 2 + sg * 2, hx - 10, hy + 3 + sg * 4, EH.ink); // 頰邊的紋
  for (const k of [0, 1, 2]) s.stroke(hx - 6 + k * 3, hy - 7 + k, hx - 5 + k * 3, hy - 3 + k, EH.ink); // 額頭的紋
  s.px(hx + 12, hy + 5, EH.fang, 1, 2 + Math.round(open * 0.4)); s.px(hx + 8, hy + 6, EH.fang, 1, 2); // 牙
  s.poly([[hx - 7, hy - 7], [hx - 9, hy - 13], [hx - 3, hy - 9]], EH.fur, -0.2); // 耳
  // 一對往後彎的角，角尖有餘燼的光
  for (const [ox, l] of [[-2, 13], [3, 11]]) {
    const hpts = [[hx + ox, hy - 8], [hx + ox - 2, hy - 8 - l * 0.6], [hx + ox - 7, hy - 8 - l]];
    curve(s, hpts, 3.4, 1.4, EH.horn);
    s.px(hpts[2][0], hpts[2][1], EH.ember, 2, 2);
    s.light(hpts[2][0] + 1, hpts[2][1] + 1, 3, [255, 160, 80]);
  }
  const ex = Math.round(hx + 4), ey = Math.round(hy - 3);
  s.px(ex, ey, DARK, 3, 2); s.px(ex + 1, ey, EH.eye);
  s.light(ex + 1.5, ey + 0.5, 2, [255, 200, 120]);
  legs(false);
  // 拍擊用的前爪（近側）：蓄勢抬到頭的高度、出手往前下拍
  if (swiping) {
    const j = beastLeg(s, bx + 15, byy + 3, by(sw, bx + 15, bx + 12, bx + 34), by(sw, gy - 1, byy - 14, gy - 3), 26, -1, 7, EH.fur, 0.15);
    for (let i = -1; i <= 1; i++) s.stroke(j.hx + 2, j.hy + i * 2, j.hx + 6, j.hy + i * 2.5 + 1, EH.ink); // 爪
  }
  return finishSprite(s, 56, gy, 34, pose.facingLeft);
}

// ───────────────────────── 燧紋守者（首領） ─────────────────────────
// 白色上身、深色下裝的高大戰將：肩與前臂有銳利的羽片狀裝甲、高而尖的頭、腰後一條長黑布；胸與前臂亮、束帶與護腿暗。掌心有燧火色的光。
const FS = { armor: "#e6e1d4", plate: "#bdb7aa", cloth: "#22232d", pants: "#2c2d3a", greave: "#8c93a6", seal: "#ffc56a", eye: "#ffd9a0" };

/**
 * 招式 → 動作樣式（招式名稱＝src/sim/enemies/ink_bosses.js、ink_bosses_hard.js 的 startAction）：
 *   palm＝一掌收到腰側再往前推（掌擊、光矛、煙扇、合拳、突進）；sweep＝手臂舉到身後再大弧橫掃（步弧、刻輪光掃）；
 *   seal＝雙臂高舉聚印再往下重壓、上身壓低（聚印、岩線、封印崩落、轉階）。
 */
const FLINTSEAL_MOVES = { palms: "palm", lightSpear: "palm", smokeFan: "palm", unionFist: "palm", flintRush: "palm", stepArc: "sweep", wheelSweep: "sweep", gatherSeal: "seal", rockLines: "seal", sealCollapse: "seal", phase: "seal" };

/** 一隻手在某個樣式的三個位置（平常、收到底、打出去），以身體中心為準；sg＝-1 畫面左（出手的那隻）、1 畫面右。 */
function flintHand(kind, sg, K) {
  const idle = [K.shHalf + 3, K.hipY + 7];
  if (kind === "seal") return { idle, wound: [K.shHalf + 5, K.headY - 12], struck: [K.shHalf - 2, K.hipY + 13] };
  // 圖是「面向右」畫的：出手的是畫面右邊（面向的那一側）的手，伸出身體的輪廓才看得清楚；另一隻手收在腰側
  if (kind === "sweep") return sg > 0 ? { idle, wound: [-6, K.headY - 12], struck: [K.shHalf + 22, K.shY + 16] } : { idle, wound: [K.shHalf + 3, K.hipY], struck: [K.shHalf + 2, K.hipY - 1] };
  return sg > 0 ? { idle, wound: [K.shHalf - 4, K.shY + 11], struck: [K.shHalf + 25, K.shY + 4] } : { idle, wound: [K.shHalf + 3, K.hipY], struck: [K.shHalf + 2, K.hipY - 1] }; // palm
}

/** 錨點＝腳底，站著高約 66 像素（含頭上的尖）。 */
export function paintFlintseal(pose) {
  const s = new Sheet(128, 116), m = motion(pose), sw = m.swing, kind = pose.move || "palm";
  const cx = 62, gy = 106;
  const press = kind === "seal" ? Math.max(0, sw) * 5 : 0; // 重壓：上身壓低
  const dy = Math.round(-m.bob + m.crouch * 2 + press + m.flinch * 2 + (m.walk ? 0 : m.breathe * 0.6));
  const hipY = gy - 27 + dy, chestY = hipY - 16, shY = chestY - 6, shHalf = 12, headY = shY - 6, lag = m.lag * 2.5;
  const lean = kind === "seal" ? 0 : sw * 2; // 掌擊／橫掃：上身跟著出手往前
  // 腰後的長黑布（最後面）
  s.poly([[cx - 6, hipY - 4], [cx + 6, hipY - 4], ...zig(cx + 11 - lag, cx - 11 - lag, gy - 6, 4, 6)], FS.cloth, -0.15);
  // 深色下裝與銀灰護腿
  for (const sg of [-1, 1]) {
    const lift = Math.max(0, m.stride * sg) * 3, fx = cx + sg * 8, fy = gy - 2 - lift;
    s.limb(cx + sg * 5, hipY, fx, fy - 9, 7, 6, FS.pants);
    s.limb(fx, fy - 10, fx, fy - 1, 6.5, 5.5, FS.greave);
    s.poly([[fx - sg * 1, fy - 13], [fx + sg * 4.5, fy - 11], [fx + sg * 1, fy - 7]], FS.greave, 0.4); // 膝上的尖片
    s.blob(fx + sg, fy + 0.5, 4.5, 2.2, FS.cloth, 0.2);
  }
  // 束帶與白色上身：寬胸、收腰
  s.blob(cx + lean * 0.4, hipY - 3, 7.5, 5.5, FS.cloth);
  s.stroke(cx - 7, hipY - 3, cx + 7, hipY - 3, FS.greave);
  s.blob(cx + lean, chestY, 11.5, 10, FS.armor);
  s.stroke(cx + lean, chestY - 6, cx + lean, chestY + 8, FS.plate);
  for (const sg of [-1, 1]) for (let i = 0; i < 2; i++) s.stroke(cx + lean + sg * 2, chestY + 2 + i * 3.5, cx + lean + sg * (8 - i * 2), chestY + i * 3.5, FS.plate);
  // 雙臂：亮的前臂甲、羽片、掌心的燧火光
  const shoulders = [];
  for (const sg of [-1, 1]) {
    const sx = cx + lean + sg * shHalf, sy = shY + 3;
    const H = flintHand(kind, sg, { shHalf, hipY, headY, shY });
    const tx = cx + sg * by(sw, H.idle[0], H.wound[0], H.struck[0]), ty = by(sw, H.idle[1] + m.stride * sg * 2, H.wound[1], H.struck[1]);
    const j = arm(s, sx, sy, tx, ty, 13, 13, sg, 5.5, FS.plate, FS.armor);
    shoulders.push({ sg, sx, sy });
    const ua = Math.atan2(j.hy - j.ey, j.hx - j.ex), ox = -Math.sin(ua) * sg, oy = Math.cos(ua) * sg; // 前臂外側
    for (const k of [0.25, 0.6]) { // 前臂的羽片（往外後方翹）
      const x = lerp(j.ex, j.hx, k), y = lerp(j.ey, j.hy, k);
      s.poly([[x, y], [x - ox * 6 - Math.cos(ua) * 4, y - oy * 6 - Math.sin(ua) * 4], [x + Math.cos(ua) * 4, y + Math.sin(ua) * 4]], FS.armor, 0.3);
    }
    s.blob(j.hx, j.hy, 4, 3.8, FS.armor, 0.2); // 掌
    s.px(j.hx - 1, j.hy - 1, FS.seal, 3, 3);
    s.light(j.hx, j.hy, 4, [255, 200, 120]);
  }
  // 肩上的羽片裝甲：三片往外上方的尖片
  for (const { sg, sx, sy } of shoulders) {
    for (let i = 0; i < 3; i++) s.poly([[sx - sg * 4, sy + 2 - i], [sx + sg * (5 + i * 3), sy - 9 + i * 4], [sx + sg * (2 + i), sy + 4 + i]], FS.armor, 0.35 - i * 0.2);
    s.stroke(sx - sg * 3, sy, sx + sg * 5, sy - 8, FS.plate);
  }
  // 頭：高而尖的白盔，臉是一道暗縫，眼有燧火色的光
  const hxx = cx + lean;
  s.poly([[hxx - 4.5, headY + 4], [hxx - 5, headY - 3], [hxx - 1.5, headY - 13], [hxx + 1.5, headY - 13], [hxx + 5, headY - 3], [hxx + 4.5, headY + 4], [hxx, headY + 7]], FS.armor, 0.1);
  for (const sg of [-1, 1]) s.poly([[hxx + sg * 4, headY - 2], [hxx + sg * 9, headY - 9], [hxx + sg * 5, headY + 2]], FS.armor, -0.1); // 兩側往上的尖角
  s.px(Math.round(hxx) - 3, Math.round(headY), DARK, 6, 2);
  for (const ex of [Math.round(hxx) - 2, Math.round(hxx) + 1]) { s.px(ex, Math.round(headY), FS.eye); s.light(ex + 0.5, headY + 0.5, 1.8, [255, 215, 150]); }
  return finishSprite(s, cx, gy, 66, pose.facingLeft);
}

// ───────────────────────── 折鋒游衛（首領） ─────────────────────────
// 修長的白黑人形：頭上高挑的角冠與垂片、長袍前面偏淺、兩側和背後拖著長長的黑色條帶、衣襬是破碎的尖瓣、手臂纖長；持長矛（岩錘那一招換成重錘）。
const FE = { robe: "#dfe2ea", band: "#22232e", crown: "#b7bccb", skin: "#9aa0b6", shaft: "#3b3d4c", steel: "#d6dcee", stone: "#6b7083", eye: "#cfe6ff" };

/**
 * 招式 → 動作樣式（招式名稱＝ink_bosses.js、ink_bosses_hard.js 的 startAction）：
 *   thrust＝長矛往後拉平再刺出（斜鋒步、弧步、直線突刺、背斬、雙返）；hammer＝重錘舉過頭再砸下（岩錘）；
 *   cast＝矛立在身側、空手抬起、布帶往外展開（懸刃、折光陣、影移、矛印、轉階）。
 */
const FOLDEDGE_MOVES = { slantStep: "thrust", curveStep: "thrust", lineThrust: "thrust", backCut: "thrust", twinReturn: "thrust", rockHammer: "hammer", hangingBlades: "cast", refractArray: "cast", shadowShift: "cast", spearMark: "cast", phase: "cast" };

/** 錨點＝腳底，站著高約 72 像素（含角冠）。 */
export function paintFoldedge(pose) {
  const s = new Sheet(150, 132), m = motion(pose), sw = m.swing, kind = pose.move || "thrust";
  const cx = 66, gy = 120, wound = Math.max(0, -sw), struck = Math.max(0, sw);
  const cast = kind === "cast", hammer = kind === "hammer";
  const dy = Math.round(-m.bob + m.crouch * (cast ? 0.5 : 2) + (hammer ? struck * 4 : 0) + m.flinch * 2 + (m.walk ? 0 : m.breathe * 0.6));
  const hipY = gy - 34 + dy, shY = hipY - 22, shHalf = 7.5, headY = shY - 6.5, lag = m.lag * 3;
  const lean = cast ? 0 : sw * 2.5, flare = cast ? (wound + struck) * 7 : 0; // 施法：布帶往外展開
  // 背後與兩側的長黑條帶（最後面）
  for (const sg of [-1, 1]) {
    const ex = cx + sg * (13 + flare) - lag * 1.4, ey = gy - 8 - flare * 1.2;
    s.poly([[cx + sg * 3, shY + 2], [cx + sg * 8, shY + 4], [cx + sg * (11 + flare * 0.6) - lag * 0.6, hipY + 4], [ex + sg * 2, ey], [ex - sg * 2, ey - 6], [cx + sg * (6 + flare * 0.4) - lag * 0.5, hipY + 6]], FE.band, sg < 0 ? 0 : -0.25);
  }
  for (const sg of [-1, 1]) { const lift = Math.max(0, m.stride * sg) * 2; s.px(cx + sg * 3 - 1, gy - 2 - lift, FE.band, 3, 2); } // 腳尖
  // 長袍：前面淺色，衣襬是破碎的尖瓣；中間一條暗色的前襟
  robe(s, cx + lean * 0.3, hipY - 2, gy - 2, 5, 9.5, FE.robe, lag * 0.5, { teeth: 6, amp: 6 });
  s.stroke(cx + lean * 0.3, hipY, cx + lag * 0.3, gy - 9, FE.crown);
  s.poly([[cx - shHalf + lean, shY], [cx + shHalf + lean, shY], [cx + 4.5 + lean * 0.3, hipY], [cx - 4.5 + lean * 0.3, hipY]], FE.robe, 0.1); // 修長的上身
  s.poly([[cx - 4.6, hipY - 4], [cx + 4.6, hipY - 4], [cx + 4.8, hipY], [cx - 4.8, hipY]], FE.band); // 腰帶
  // 武器：握在畫面右邊的手。矛＝「手的位置＋角度」；錘＝同一根桿子，頭換成石錘
  const hx0 = cx + lean + shHalf, hy0 = shY + 2;
  let wx, wy, ang;
  if (hammer) { wx = cx + by(sw, 12, 12, 24); wy = by(sw, hipY - 2, shY - 12, hipY + 4); ang = by(sw, -80, -112, 28); }
  else if (cast) { wx = cx + by(sw, 12, 14, 14); wy = by(sw, hipY - 2, hipY - 4, hipY - 4); ang = by(sw, -80, -90, -90); }
  else { wx = cx + by(sw, 12, 12, 27); wy = by(sw, hipY - 2, shY + 10, shY + 8); ang = by(sw, -80, -4, 0); }
  const [ux, uy] = aim(ang), back = hammer ? 12 : 20, fwd = hammer ? 20 : 30;
  s.stroke(wx - ux * back, wy - uy * back, wx + ux * fwd, wy + uy * fwd, FE.shaft, 2);
  const tx = wx + ux * fwd, ty = wy + uy * fwd;
  if (hammer) {
    s.poly([[tx - uy * 7 - ux * 4, ty + ux * 7 - uy * 4], [tx - uy * 7 + ux * 5, ty + ux * 7 + uy * 5], [tx + uy * 7 + ux * 5, ty - ux * 7 + uy * 5], [tx + uy * 7 - ux * 4, ty - ux * 7 - uy * 4]], FE.stone, 0.1); // 石錘的頭
    s.stroke(tx - uy * 5, ty + ux * 5, tx + uy * 5, ty - ux * 5, FE.band);
  } else {
    s.poly([[tx - uy * 2.5, ty + ux * 2.5], [tx + ux * 11, ty + uy * 11], [tx + uy * 2.5, ty - ux * 2.5]], FE.steel, 0.2); // 矛尖
    s.stroke(tx - uy * 4, ty + ux * 4, tx + uy * 4, ty - ux * 4, FE.crown); // 矛尖下的橫鍔
    s.light(tx + ux * 7, ty + uy * 7, 3, [200, 220, 255]);
  }
  // 纖長的雙臂：畫面右邊的手握武器；左邊的手平常垂著，施法時抬起（掌心有冷光），刺擊／砸落時扶著桿子
  const main = arm(s, hx0, hy0, wx, wy, 10, 10, 1, 3.6, FE.robe, FE.robe, 0.1); // 手肘朝下
  s.px(main.hx - 1, main.hy - 1, FE.skin, 3, 3);
  const grip = hammer || sw !== 0 ? Math.min(1, Math.abs(sw) * 3) : 0; // 出手時另一隻手也握到桿子上（往後 16 像素）
  const ox = cast ? cx - by(sw, 9, 22, 24) : lerp(cx - 9, wx - ux * 16, grip);
  const oy = cast ? by(sw, hipY - 1 + m.stride * 2, shY - 10, shY + 4) : lerp(hipY - 1 + m.stride * 2, wy - uy * 16, grip);
  const offHand = arm(s, cx + lean - shHalf, hy0, ox, oy, 10, 10, 1, 3.6, FE.robe, FE.robe, -0.15);
  s.px(offHand.hx - 1, offHand.hy - 1, FE.skin, 3, 3);
  if (cast) s.light(offHand.hx, offHand.hy, 3 + wound * 2, [200, 220, 255]);
  // 肩上的垂片
  for (const sg of [-1, 1]) s.poly([[cx + lean + sg * 4, shY - 1], [cx + lean + sg * (shHalf + 4), shY], [cx + lean + sg * (shHalf + 3) - lag * 0.3, shY + 9], [cx + lean + sg * (shHalf - 1), shY + 4]], FE.crown, sg < 0 ? 0.2 : -0.1);
  // 頭：小而暗的臉、冷光的眼；高挑的角冠（兩根往上的長角＋兩側的垂片）
  const hxx = cx + lean;
  for (const sg of [-1, 1]) {
    curve(s, [[hxx + sg * 2.5, headY - 3], [hxx + sg * 5, headY - 10], [hxx + sg * 3.5, headY - 19]], 2.6, 1.2, FE.crown, sg < 0 ? 0.1 : -0.2);
    s.poly([[hxx + sg * 4, headY - 2], [hxx + sg * 6.5, headY - 1], [hxx + sg * 6 - lag * 0.3, headY + 9], [hxx + sg * 4.5, headY + 6]], FE.band); // 垂片
  }
  s.blob(hxx, headY, 4.2, 4.6, FE.robe, 0.1);
  s.blob(hxx, headY + 0.8, 2.8, 2.8, FE.band, -0.3);
  for (const ex of [Math.round(hxx) - 2, Math.round(hxx) + 1]) { s.px(ex, Math.round(headY + 0.5), FE.eye); s.light(ex + 0.5, headY + 1, 1.6, [200, 225, 255]); }
  return finishSprite(s, cx, gy, 72, pose.facingLeft);
}

/** 這個檔案的繪製器（draw_world.js 的 PAINTERS 合併）與各自的設定（moves＝招式 → 動作樣式；enemy_anim.js、檢查工具用）。 */
export const INK_PAINTERS = { hangblade: paintHangblade, rentsleeve: paintRentsleeve, hookspear: paintHookspear, inkeave: paintInkeave, emberhorn: paintEmberhorn, flintseal: paintFlintseal, foldedge: paintFoldedge };
export const INK_STYLED = {
  hangblade: {}, rentsleeve: {}, hookspear: { moves: HOOKSPEAR_MOVES }, inkeave: { moves: INKEAVE_MOVES },
  emberhorn: { moves: EMBERHORN_MOVES }, flintseal: { moves: FLINTSEAL_MOVES }, foldedge: { moves: FOLDEDGE_MOVES },
};
