// 礦潮穴敵人與首領的新風格繪製器（外觀翻新，樣板 A）：灰絨掠翼、裂岩伏爪、幽晶碎核、霧尾潛行者、沉鐘守衛、洞燈司祭（首領）、迴聲幻軀。
// 造型照外觀規格包 ENEMIES_AND_BOSSES.md 的文字描述。簽名：(pose) => { buf, ax, ay, top, lights }；動畫欄位 state／t／cycle／move 由 src/render/enemy_anim.js 算。
// 呼叫者：zone_darkcave.js（painters 表與新風格登記 styled）→ draw_world.js；素材綁定在 content/batches/zone_darkcave.js。畫法規則：docs/VISUAL_STYLE.md。
import { Sheet, motion, lerp, by, zig, finishSprite, DARK } from "../sprites/style_kit.js";
import { jointLeg, curve, beastLeg, arm, hover } from "../sprites/creature_kit.js";

// ───────────────────────── 灰絨掠翼 ─────────────────────────
// 真蝙蝠式的小飛獸：小頭尖耳、兩片大塊酒紅翼膜、黑色硬翼骨、小後足，身體懸在翼根之間。沒有羽毛。
const AW = { membrane: "#7a2f3a", body: "#3a2a26", bone: "#17151a", eye: "#ff5a5a" };

/** 動作：待機短幅拍翼；蓄勢＝兩翼往後上方收；出手＝收翼往前俯衝。浮空，翼展約 34 像素、離地約 10。 */
export function paintAshwing(pose) {
  const s = new Sheet(64, 60), m = motion(pose), sw = m.swing;
  const gy = 54, wound = Math.max(0, -sw), struck = Math.max(0, sw);
  const flap = Math.sin(((pose.cycle ?? 0) % 4) / 4 * Math.PI * 2); // 拍翼：4 格一圈（待機與移動都拍）
  const cx = 32 + struck * 5, cy = gy - 22 + hover(m, 1) + struck * 5 - wound * 2 - m.flinch;
  const lift = by(sw, flap * 5, -9, 6); // 翼尖的高低（負＝往上）
  const span = by(sw, 15, 12, 9); // 俯衝時收翼
  for (const sg of [-1, 1]) {
    const tx = cx + sg * span, ty = cy - 3 + lift, mx = cx + sg * span * 0.55, my = cy - 7 + lift * 0.4; // 翼尖、翼的腕關節
    s.poly([[cx + sg * 2, cy - 2], [mx, my], [tx, ty], [cx + sg * span * 0.75, ty + 6], [cx + sg * span * 0.5, cy + 3 + lift * 0.3], [cx + sg * span * 0.25, cy + 7], [cx + sg * 2, cy + 4]], AW.membrane, sg < 0 ? 0.1 : -0.2);
    s.stroke(cx + sg * 2, cy - 2, mx, my, AW.bone, 2); s.stroke(mx, my, tx, ty, AW.bone); // 翼骨
    s.stroke(mx, my, cx + sg * span * 0.75, ty + 6, AW.bone); s.stroke(mx, my, cx + sg * span * 0.5, cy + 3 + lift * 0.3, AW.bone); // 翼指
  }
  s.blob(cx, cy + 1, 3.6, 5, AW.body); // 身體
  s.px(cx - 2, cy + 6, AW.bone, 1, 2); s.px(cx + 1, cy + 6, AW.bone, 1, 2); // 小後足
  s.blob(cx, cy - 4, 3, 2.8, AW.body, 0.15); // 小頭
  for (const sg of [-1, 1]) s.poly([[cx + sg * 1, cy - 6], [cx + sg * 3.5, cy - 10], [cx + sg * 3, cy - 5]], AW.body, 0.1); // 尖耳
  s.px(cx - 2, cy - 4, AW.eye); s.px(cx + 1, cy - 4, AW.eye);
  s.light(cx, cy - 3.5, 2 + wound * 1.5, [255, 70, 80]);
  return finishSprite(s, 32, gy, 30, pose.facingLeft);
}

// ───────────────────────── 裂岩伏爪 ─────────────────────────
// 藍灰色厚腹的洞穴蜘蛛：背上大塊岩石／晶質突起、近黑的長節足往兩側展開、前方小頭與尖口器。厚腹與細足的對比要強。
const CC = { belly: "#3d4a5e", rock: "#6f93a0", leg: "#1b1e27", head: "#2d3644", core: "#b49cf0", eye: "#9fe8ff" };

/** 招式 → 動作樣式：jump＝收足壓低再彈開（跳躍）；其餘＝前足抬起、頭胸前探再撲出。 */
const CRAGCLAW_MOVES = { jump: "jump" };

/** pose.armorBroken（生命 ≤35% 破甲）：背上的岩甲裂掉，露出發亮的內殼。站著高約 26 像素。 */
export function paintCragclaw(pose) {
  const s = new Sheet(76, 54), m = motion(pose), sw = m.swing, jump = pose.move === "jump";
  const gy = 46, wound = Math.max(0, -sw), struck = Math.max(0, sw);
  const lunge = jump ? 0 : struck * 3 - wound * 1.5;
  const bx = 36 + lunge, byy = 30 + Math.round(-m.bob + (jump ? wound * 4 : m.crouch * 2) + m.flinch) + (m.walk ? 0 : m.breathe * 0.5);
  const tuck = jump ? wound * 0.35 - struck * 0.15 : 0; // 跳躍：蓄勢收足、騰空時張開
  const legs = (far) => (far ? [-17, -9, 10, 18] : [-20, -12, 13, 21]).forEach((ox, i) => {
    const ph = (i % 2 ? 1 : -1) * (far ? -1 : 1), up = far ? 1 : 0;
    let tip = [bx + ox * (1 - tuck) + m.stride * ph * 3, gy - Math.max(0, m.stride * ph) * 3 - up], kneeY = byy - 9 - up;
    if (i === 3 && !jump) { tip = [by(sw, tip[0], bx + ox * 0.9, bx + ox + 3), by(sw, tip[1], byy - 11, gy - up)]; kneeY = by(sw, kneeY, byy - 14, byy - 7); } // 最前面的一對：抬起 → 砸下
    jointLeg(s, [bx + 2 + ox * 0.12, byy + 2], [bx + ox * 0.6 * (1 - tuck), kneeY], tip, far ? 2 : 2.6, CC.leg, far ? -0.5 : 0, far ? null : s.tone(CC.belly, 1));
  });
  legs(true);
  const ax = bx - 6, ay = byy - 3; // 厚腹
  s.blob(ax, ay, 11, 9, CC.belly);
  s.blob(ax, ay + 6, 8, 2.5, CC.leg, 0.2);
  if (pose.armorBroken) { // 破甲：只剩碎裂的殘片，裂縫裡透出內殼的光
    for (const [ox, oy] of [[-6, -6], [3, -7]]) s.poly([[ax + ox - 2, ay + oy + 3], [ax + ox, ay + oy - 2], [ax + ox + 3, ay + oy + 3]], CC.rock, -0.2);
    s.stroke(ax - 5, ay - 3, ax - 1, ay + 1, CC.core); s.stroke(ax - 1, ay + 1, ax + 4, ay - 4, CC.core); s.stroke(ax - 1, ay + 1, ax, ay + 5, CC.core);
    s.light(ax - 1, ay, 5, [180, 156, 240]);
  } else { // 背上的岩甲：幾塊往上的尖岩
    for (const [ox, oy, w, h] of [[-8, -4, 4, 7], [-2, -6, 5, 10], [5, -4, 4, 8]]) s.poly([[ax + ox - w, ay + oy + 3], [ax + ox - 1, ay + oy - h], [ax + ox + 2, ay + oy - h + 2], [ax + ox + w, ay + oy + 3]], CC.rock, 0.1);
  }
  const hx = bx + 8 + struck * 2, hy = byy + 2 - wound; // 小頭與尖口器
  s.blob(hx, hy, 4.5, 3.8, CC.head, 0.1);
  s.stroke(hx + 3, hy + 2, hx + 5, hy + 5 + struck, CC.leg); s.stroke(hx + 1, hy + 3, hx + 2.5, hy + 5.5 + struck, CC.leg);
  s.px(hx + 2, hy - 1, CC.eye); s.px(hx + 4, hy, CC.eye);
  s.light(hx + 3, hy - 0.5, 2, [150, 225, 255]);
  legs(false);
  return finishSprite(s, 36, gy, 26, pose.facingLeft);
}

// ───────────────────────── 幽晶碎核 ─────────────────────────
// 直立的元素人形：沒有臉、頭肩與前臂是突出的暗晶棘、青藍發光的身軀穿過紫黑甲塊、腰以下拖著破布般的碎片下襬、長爪。浮空。
const GS = { shard: "#3a2f6e", armor: "#231f33", core: "#5fd6e8", hem: "#3b3d4c", claw: "#8fe6f0" };

/** 招式 → 動作樣式：barrage＝雙臂張開聚光（連射）；其餘＝胸口的光集中到一隻手再推出去。 */
const GLOOMSHARD_MOVES = { barrage: "both" };

/** 浮空，離地約 5 像素；高約 36。 */
export function paintGloomshard(pose) {
  const s = new Sheet(72, 66), m = motion(pose), sw = m.swing, both = pose.move === "both";
  const cx = 34, gy = 60, wound = Math.max(0, -sw), fl = hover(m, 1.5);
  const hipY = gy - 20 + fl - m.flinch, shY = hipY - 12, headY = shY - 4, lag = m.lag * 2, lean = both ? 0 : sw * 1.5;
  /** 一根晶棘：從 (x,y) 往 (dx,dy) 方向伸 len。 */
  const spike = (x, y, dx, dy, len, w = 2) => s.poly([[x - dy * w, y + dx * w], [x + dx * len, y + dy * len], [x + dy * w, y - dx * w]], GS.shard, 0.15);
  s.poly([[cx - 4, hipY - 1], [cx + 4, hipY - 1], ...zig(cx + 7 + lag, cx - 7 + lag, gy - 5 + fl, 5, 5)], GS.hem, -0.1); // 破布下襬（不到地）
  s.blob(cx + lean, shY + 5, 5.5, 7, GS.core, 0.2); // 發光的身軀
  s.poly([[cx - 6 + lean, shY], [cx - 1 + lean, shY + 1], [cx - 3 + lean, shY + 9], [cx - 6.5 + lean, shY + 8]], GS.armor); // 左右兩塊紫黑甲
  s.poly([[cx + 6 + lean, shY], [cx + 1 + lean, shY + 1], [cx + 3 + lean, shY + 9], [cx + 6.5 + lean, shY + 8]], GS.armor, -0.2);
  s.poly([[cx - 4.5, hipY - 3], [cx + 4.5, hipY - 3], [cx + 4, hipY + 1], [cx - 4, hipY + 1]], GS.armor);
  s.light(cx + lean, shY + 5, 3 + wound * 2, [100, 220, 240]);
  // 長臂與長爪：畫面右邊的手出招；both＝兩隻都抬起
  for (const sg of [-1, 1]) {
    const act = both || sg > 0;
    const tx = cx + sg * (act ? by(sw, 9, both ? 12 : 4, both ? 13 : 17) : 9), ty = act ? by(sw, hipY + 4, both ? shY - 7 : shY + 6, both ? shY + 5 : shY + 3) : hipY + 4 + m.stride * 0.5;
    const j = arm(s, cx + lean + sg * 6, shY + 1.5, tx, ty, 7.5, 7.5, sg, 3, GS.armor, GS.shard, sg < 0 ? 0 : -0.15);
    const ua = Math.atan2(j.hy - j.ey, j.hx - j.ex);
    spike((j.ex + j.hx) / 2, (j.ey + j.hy) / 2, Math.sin(ua) * sg, -Math.cos(ua) * sg, 5, 1.6); // 前臂的晶棘（往身體外側）
    for (const k of [-0.45, 0, 0.45]) s.stroke(j.hx, j.hy, j.hx + Math.cos(ua + k) * 5, j.hy + Math.sin(ua + k) * 5, GS.claw);
    if (act) s.light(j.hx + Math.cos(ua) * 3, j.hy + Math.sin(ua) * 3, 1.5 + Math.abs(sw) * 2.5, [120, 230, 245]);
    spike(cx + lean + sg * 6, shY, sg * 0.75, -0.66, 7); // 肩上的晶棘
  }
  // 頭：一簇暗晶棘，沒有臉，中間一道青光
  s.blob(cx + lean, headY, 3.2, 3.4, GS.armor);
  for (const [dx, dy, l] of [[-0.6, -0.8, 7], [0, -1, 9], [0.6, -0.8, 6]]) spike(cx + lean + dx * 2, headY - 1, dx, dy, l, 1.7);
  s.px(cx + lean - 1, headY, GS.core, 2, 2);
  s.light(cx + lean, headY + 1, 2, [100, 220, 240]);
  return finishSprite(s, cx, gy, 38, pose.facingLeft);
}

// ───────────────────────── 霧尾潛行者 ─────────────────────────
// 深藍色的四足洞穴兩棲獸：圓鈍的頭、頭側往上伸的鰓（觸角）、短而張指的前後足、長尾末端一片扁鰭。姿態低伏，尾巴比頭身厚度長很多。
const MT = { skin: "#2b3f6e", belly: "#3d5a8a", joint: "#6a5fb0", gill: "#8f7fe0", eye: "#dff4ff" };

/** 動作：走路頭身低貼、尾巴 S 形跟著擺；噴吐（stream）前縮身抬頭、喉嚨發亮，出手頭往前送、尾巴反向平衡。圖面向右，肩高約 12 像素、身長約 50。 */
export function paintMisttail(pose) {
  const s = new Sheet(100, 46), m = motion(pose), sw = m.swing;
  const gy = 40, wound = Math.max(0, -sw), struck = Math.max(0, sw);
  const bx = 56 + struck * 2 - wound * 2, byy = gy - 8 + Math.round(-m.bob * 0.6 + m.flinch) + (m.walk ? 0 : m.breathe * 0.4);
  const wave = (k) => Math.sin(((pose.cycle ?? 0) / (m.walk ? 4 : 16)) * Math.PI * 2 + k) * (m.walk ? 2.5 : 1.2); // 尾巴的 S 形
  const legs = (far) => { // 短腿：往外張，腳掌三趾
    for (const [ox, front] of [[-9, false], [8, true]]) {
      const ph = (front ? 1 : -1) * (far ? -1 : 1), up = far ? 1 : 0;
      const fx = bx + ox + (front ? 4 : -3) + m.stride * ph * 2.5 + (far ? 2 : 0), fy = gy - 1 - up - Math.max(0, m.stride * ph) * 1.5;
      beastLeg(s, bx + ox + (far ? 2 : 0), byy + 2, fx, fy, 9, front ? -1 : 1, far ? 2.6 : 3.2, MT.skin, far ? -0.5 : 0);
      for (const k of [-1, 0, 1]) s.px(fx + (front ? 1 : -1) + k * 1.5, fy + (k === 0 ? 1 : 0), far ? s.tone(MT.joint, -1) : MT.joint);
    }
  };
  legs(true);
  const t0 = [bx - 13, byy], kick = -struck * 4; // 尾巴：出手時往反方向甩
  const tail = [t0, [bx - 22, byy + 1 + wave(0) + kick * 0.3], [bx - 31, byy - 1 + wave(1.2) + kick * 0.6], [bx - 39, byy - 2 + wave(2.4) + kick]];
  curve(s, tail, 6, 2.4, MT.skin);
  s.poly([[tail[3][0] + 3, tail[3][1] - 1], [tail[3][0] - 3, tail[3][1] - 6], [tail[3][0] - 7, tail[3][1]], [tail[3][0] - 3, tail[3][1] + 5]], MT.joint, 0.1); // 尾端的扁鰭
  s.blob(bx - 2, byy, 13, 5.5, MT.skin); // 低伏的身體
  s.blob(bx - 1, byy + 3.5, 10, 2, MT.belly, -0.2);
  for (const ox of [-8, -3, 2]) s.px(bx + ox, byy - 3, MT.joint); // 背上的小點
  const hx = bx + 13 + struck * 3, hy = byy - 1 - wound * 3; // 圓鈍的頭
  s.limb(bx + 7, byy, hx - 2, hy, 8, 8, MT.skin);
  for (const [dx, l] of [[-4, 6], [-2, 7.5], [0, 6]]) s.stroke(hx - 2 + dx * 0.6, hy - 3, hx - 4 + dx * 1.2 - m.lag, hy - 3 - l, MT.gill); // 頭側往上的鰓
  s.blob(hx, hy, 6, 5, MT.skin, 0.1);
  s.blob(hx + 1, hy + 2.5, 4.5, 2, MT.belly, 0.1); // 喉嚨
  s.stroke(hx + 2, hy + 1.5, hx + 6, hy + 1.5 + struck, DARK); // 嘴縫（出手時張開）
  s.px(hx + 2, hy - 2, MT.eye); s.px(hx + 4, hy - 1, MT.eye);
  s.light(hx + 3, hy - 1.5, 1.6, [200, 235, 255]);
  if (wound > 0) s.light(hx + 2, hy + 3, 1 + wound * 3, [190, 200, 255]); // 蓄勢：喉嚨亮起
  legs(false);
  return finishSprite(s, 56, gy, 14, pose.facingLeft);
}

// ───────────────────────── 沉鐘守衛 ─────────────────────────
// 長條的魚龍／骨鰭游獸：扁長的身體由尖棘、鰭與脊骨構成、一端是長尖頭、身後大幅展開的膜鰭與細長尾。不是拿鐘的人形。浮游在半空。
const BW = { hide: "#4a4258", fin: "#352f45", bone: "#d8d2c4", glow: "#a070e8" };

/** 招式 → 動作樣式：hypnotize＝膜鰭大幅張開、頭端聚光；其餘（slam）＝身體往後弓起再沿長軸往前頂。 */
const BELLWARDEN_MOVES = { hypnotize: "hypno" };

/** 圖面向右，浮空離地約 8 像素；身長約 70、含背鰭高約 40。 */
export function paintBellwarden(pose) {
  const s = new Sheet(120, 76), m = motion(pose), sw = m.swing, hypno = pose.move === "hypno";
  const gy = 68, wound = Math.max(0, -sw), struck = Math.max(0, sw);
  const bx = 60 + (hypno ? 0 : struck * 6 - wound * 4), byy = gy - 20 + hover(m, 2) - m.flinch * 2;
  const wave = (k) => Math.sin(((pose.cycle ?? 0) / 16) * Math.PI * 2 * (m.walk ? 4 : 1) + k) * 1.6; // 身體小幅波動
  const arch = hypno ? 0 : wound * 4; // 蓄勢：身體中段弓起
  const spread = hypno ? 1 + (wound + struck) * 0.5 : 1 - struck * 0.25; // 膜鰭張開的程度
  // 脊線上的點（尾 → 頭）
  const sp = [[bx - 36, byy + 2 + wave(0)], [bx - 24, byy + wave(0.8)], [bx - 10, byy - 2 - arch + wave(1.6)], [bx + 6, byy - 2 - arch * 0.5 + wave(2.4)], [bx + 18, byy + wave(3.2)]];
  // 身後的大膜鰭（背鰭與腹鰭，先畫）：骨白的鰭條
  const fin = (base, dx, dy, len, w) => {
    const tx = base[0] + dx * len * spread, ty = base[1] + dy * len * spread;
    s.poly([[base[0] - w, base[1]], [tx - 3, ty], [tx + 4, ty + dy * -3], [base[0] + w, base[1]]], BW.fin, dy < 0 ? 0.1 : -0.25);
    s.stroke(base[0], base[1], tx, ty, BW.bone);
  };
  fin(sp[1], -0.5, -0.86, 20, 8); fin(sp[2], -0.25, -0.97, 24, 9); fin(sp[1], -0.4, 0.9, 14, 7);
  curve(s, [[sp[0][0] - 12, sp[0][1] + 3 + wave(-0.8) * 1.5], sp[0]], 1.4, 3, BW.hide); // 細長的尾
  s.poly([[sp[0][0] - 12, sp[0][1] + 3 + wave(-0.8) * 1.5], [sp[0][0] - 18, sp[0][1] - 2], [sp[0][0] - 16, sp[0][1] + 7]], BW.fin); // 尾鰭
  curve(s, sp, 4, 10, BW.hide); // 扁長的身體
  curve(s, [sp[2], sp[3], sp[4]], 10, 8, BW.hide);
  for (let i = 0; i < 4; i++) { // 脊骨的尖棘（骨白）
    const k = i / 3, x = lerp(sp[1][0], sp[4][0], k), y = lerp(sp[1][1], sp[4][1], k) - 4 - (i === 1 || i === 2 ? arch * 0.6 : 0);
    s.poly([[x - 2, y + 1], [x - 2.5, y - 5], [x + 2, y + 1]], BW.bone, -0.1);
  }
  fin(sp[3], 0.35, 0.94, 10, 4); // 胸鰭（身體前面，後畫）
  // 長尖的頭
  const hx = sp[4][0], hy = sp[4][1] + (hypno ? -wound * 2 : struck * 2);
  s.poly([[hx - 3, hy - 5], [hx + 8, hy - 3], [hx + 22, hy + 1], [hx + 8, hy + 4], [hx - 3, hy + 5]], BW.hide, 0.15);
  s.stroke(hx + 6, hy + 1.5, hx + 20, hy + 1.5, BW.bone); // 喙的骨邊
  s.px(hx + 3, hy - 2, DARK, 2, 2); s.px(hx + 4, hy - 2, BW.glow);
  s.light(hx + 4, hy - 1.5, 2, [170, 120, 240]);
  if (hypno) s.light(hx + 21, hy + 1, 2 + (wound + struck) * 4, [160, 110, 235]); // 催眠：頭端聚光
  else if (wound > 0) s.light(bx - 4, byy - 2, 3 + wound * 5, [120, 70, 200]); // 蓄勢：周身暗光聚集
  return finishSprite(s, 60, gy, 42, pose.facingLeft);
}

// ───────────────────────── 洞燈司祭（首領）與迴聲幻軀 ─────────────────────────
// 瘦高的骷髏術士：骨質的臉、細長的指爪、破邊的兜帽與多層往下分叉的長披袍、瘦削的胸腹、長腿。
// 迴聲幻軀是同一副骨架：衣袍少很多、乾瘦的暗色軀幹與裸骨更明顯、頭肩有碎棘、手指垂得很低。
const LS = { robe: "#3a2c3c", inner: "#241c2a", bone: "#b9b3a6", dark: "#1a1620", lamp: "#bfe6ff" };
const ES = { robe: "#26232e", inner: "#17151c", bone: "#7c7884", dark: "#101014", lamp: "#e8e6ff" };

/**
 * 招式 → 動作樣式（招式名稱＝src/sim/batches/zone_darkcave_boss.js 的 startAction）：
 *   cast＝抬起一隻長臂聚法再往前送（一般施術、紅裂、綠球、黃圖、紫球）；gather＝雙臂高舉（隧視、幻象、替燈）；
 *   blink＝雙臂收到胸前、袍片往內收（閃現、閃現連射）。
 */
const LAMPSEER_MOVES = { attack: "cast", redFissure: "cast", greenOrb: "cast", yellowDiagram: "cast", purpleOrb: "cast", tunnelVision: "gather", hallucination: "gather", substitution: "gather", hallucinationBreak: "gather", hallucinationEnd: "gather", blink: "blink", blinkBarrage: "blink", substitutionBlink: "blink" };

/** 兩隻共用的畫法。C＝配色；bare＝迴聲幻軀（衣袍少、手垂得低、頭肩有碎棘）。錨點＝腳底，站著高約 78 像素。 */
function paintSeer(pose, C, bare) {
  const s = new Sheet(132, 124), m = motion(pose), sw = m.swing, kind = pose.move || "cast";
  const cx = 62, gy = 114, wound = Math.max(0, -sw), struck = Math.max(0, sw);
  const dy = Math.round(-m.bob + m.crouch * 1.5 + m.flinch * 2 + (m.walk ? 0 : m.breathe * 0.6));
  const hipY = gy - 36 + dy, shY = hipY - 26, shHalf = 8, headY = shY - 7, lag = m.lag * 3;
  const fold = kind === "blink" ? wound + struck : 0, lean = kind === "cast" ? sw * 2 : 0; // fold：袍片往內收
  const wide = (v) => v * (1 - fold * 0.45);
  // 背後的長披袍：幾條往下分叉的布（迴聲幻軀只剩兩條短的）
  const strips = bare ? [[-5, 20], [4, 16]] : [[-11, 42], [-5, 46], [2, 44], [9, 40]];
  for (const [ox, len] of strips) s.poly([[cx + wide(ox) - 3, shY + 4], [cx + wide(ox) + 3, shY + 4], [cx + wide(ox * 1.5) + 3 - lag, shY + len], [cx + wide(ox * 1.5) - lag, shY + len + 6], [cx + wide(ox * 1.5) - 3 - lag, shY + len]], C.robe, ox < 0 ? -0.05 : -0.3);
  // 長腿（細骨）
  for (const sg of [-1, 1]) {
    const lift = Math.max(0, m.stride * sg) * 3, fx = cx + sg * 5, fy = gy - 2 - lift;
    s.limb(cx + sg * 3, hipY, fx, fy, 3, 2.4, C.bone, sg < 0 ? -0.2 : -0.5);
    s.px(fx - 1 + (sg > 0 ? 0 : -1), fy + 1, C.bone, 4, 1);
  }
  // 瘦削的胸腹：肋骨、脊椎、骨盆；洞燈司祭外面罩著袍子的前襟
  s.limb(cx + lean * 0.5, hipY, cx + lean, shY + 3, 3, 4, C.dark);
  for (let i = 0; i < 4; i++) s.stroke(cx + lean - 5 + i * 0.5, shY + 5 + i * 3.5, cx + lean + 5 - i * 0.5, shY + 5 + i * 3.5, C.bone);
  s.blob(cx, hipY, 5, 3, C.bone, -0.3);
  if (!bare) {
    for (const sg of [-1, 1]) s.poly([[cx + lean + sg * 2, shY], [cx + lean + sg * shHalf, shY + 1], [cx + sg * wide(10) - lag * 0.5, hipY + 16], [cx + sg * wide(6) - lag * 0.5, hipY + 22], [cx + sg * 3, hipY - 2]], C.robe, sg < 0 ? 0.1 : -0.15);
  } else for (const sg of [-1, 1]) s.poly([[cx + sg * 2, hipY - 2], [cx + sg * 6, hipY - 1], [cx + sg * 5 - lag * 0.4, hipY + 9], [cx + sg * 2, hipY + 5]], C.robe, -0.1); // 只剩腰間的破布
  // 長臂與細長的指爪
  const hang = bare ? hipY + 11 : hipY + 10; // 垂手的高度：離肩幾乎等於手臂長，手臂才是直直垂下（不會在腰前交叉）
  for (const sg of [-1, 1]) {
    let tx = cx + sg * (shHalf + 4), ty = hang + m.stride * sg;
    if (kind === "gather") { tx = cx + sg * by(sw, shHalf + 4, shHalf + 8, shHalf + 12); ty = by(sw, ty, headY - 14, shY - 2); }
    else if (kind === "blink") { tx = cx + sg * by(sw, shHalf + 4, 3, 3); ty = by(sw, ty, shY + 9, shY + 9); }
    else if (sg > 0) { tx = cx + by(sw, shHalf + 4, shHalf + 6, shHalf + 26); ty = by(sw, ty, headY - 12, shY + 4); } // cast：畫面右邊的手
    const j = arm(s, cx + lean + sg * shHalf, shY + 3, tx, ty, 17, 17, sg, 3, bare ? C.bone : C.robe, C.bone, sg < 0 ? 0 : -0.2);
    const ua = Math.atan2(j.hy - j.ey, j.hx - j.ex);
    const fl = kind === "blink" ? 7 - fold * 3 : 7; // 指爪的長度（收到胸前時短一點）
    for (const k of [-0.5, -0.17, 0.17, 0.5]) s.stroke(j.hx, j.hy, j.hx + Math.cos(ua + k) * fl, j.hy + Math.sin(ua + k) * fl, C.bone);
    if (kind !== "cast" || sg > 0) s.light(j.hx + Math.cos(ua) * 3, j.hy + Math.sin(ua) * 3, 2 + Math.abs(sw) * 3, bare ? [200, 200, 235] : [170, 220, 255]); // 掌上的冷光
    if (bare) s.poly([[cx + lean + sg * shHalf - 2, shY + 2], [cx + lean + sg * (shHalf + 5), shY - 6], [cx + lean + sg * shHalf + 2, shY + 3]], C.robe, 0.2); // 肩上的碎棘
  }
  // 頭：骨質的臉（眼洞有冷光、鼻孔、齒列）；洞燈司祭罩著破邊兜帽，迴聲幻軀頭上是碎棘
  const hx = cx + lean, hr = 5;
  if (!bare) {
    s.poly([[hx - hr - 3, headY + 5], [hx - hr - 2, headY - 4], [hx, headY - hr - 4], [hx + hr + 2, headY - 4], [hx + hr + 3, headY + 5], [hx + hr + 1 - lag * 0.3, headY + 11], [hx - hr - 1 - lag * 0.3, headY + 11]], C.robe, 0.05);
    s.blob(hx, headY + 1, hr - 0.5, hr, C.inner, -0.5);
  } else for (const [dx, l] of [[-3, 6], [0, 8], [3, 5]]) s.poly([[hx + dx - 1.5, headY - 3], [hx + dx * 1.4, headY - 3 - l], [hx + dx + 1.5, headY - 3]], C.robe, 0.2);
  s.blob(hx, headY, hr - 1.2, hr - 0.8, C.bone, 0.1);
  s.poly([[hx - 2.5, headY + 2], [hx + 2.5, headY + 2], [hx + 1.5, headY + 6], [hx - 1.5, headY + 6]], C.bone, -0.2); // 下顎
  for (const ex of [Math.round(hx) - 3, Math.round(hx) + 1]) { s.px(ex, Math.round(headY - 1), DARK, 2, 2); s.px(ex + (ex < hx - 1 ? 1 : 0), Math.round(headY), C.lamp); s.light(ex + 1, headY, 1.8, bare ? [200, 200, 235] : [170, 220, 255]); }
  s.px(Math.round(hx) - 1, Math.round(headY + 2), DARK, 1, 1);
  for (let x = Math.round(hx) - 1; x <= hx + 1; x += 2) s.px(x, Math.round(headY + 4), DARK);
  return finishSprite(s, cx, gy, 78, pose.facingLeft);
}

export const paintLampseer = (pose) => paintSeer(pose, LS, false);
export const paintEchoshade = (pose) => paintSeer(pose, ES, true);

/** 新風格登記（zone_darkcave.js 併進區域包的 styled）：繪製器名稱 → { moves: 招式 → 動作樣式 }。 */
export const DC_STYLED = {
  dcAshwing: {}, dcCragclaw: { moves: CRAGCLAW_MOVES }, dcGloomshard: { moves: GLOOMSHARD_MOVES }, dcMisttail: {},
  dcBellwarden: { moves: BELLWARDEN_MOVES }, dcLampseer: { moves: LAMPSEER_MOVES }, dcEchoshade: { moves: { attack: "cast" } },
};
