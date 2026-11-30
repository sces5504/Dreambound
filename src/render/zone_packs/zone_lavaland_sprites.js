// 熔脊（Zone_LavaLand）敵人與首領的程式像素圖（原創）。造型依規格包 portable/art/LAVA_ENEMY_ART.md、BOSS_BATCH8_ART.md 的剪影與色盤。
// 每個 paintXxx(pose) 回傳 { buf, ax, ay, lights }：ax/ay 是腳底錨點，lights＝發光點（draw_world 疊在發光層）。
// pose：{ action: "idle"|"windup"|"charge"|"dash", moving, frame 0..3, facingLeft }（見 draw_world.js enemyPose）。畫成面向右，面向左時整張翻轉。
// 呼叫者：zone_lavaland.js（painters 表）→ render/zone_packs/index.js → draw_world.js。

import { PixelBuffer, mix } from "../pixel.js";

const OUTLINE = "#0d090b";
const done = (b, pose, ax, ay, lights = []) => {
  b.outline(OUTLINE);
  // 發光點的 x 用未翻轉座標（draw_world 會依 facingLeft 自己鏡像）
  return { buf: pose.facingLeft ? b.flipped() : b, ax, ay, lights };
};
const bob = (pose, amp = 1) => (pose.moving ? [0, -amp, 0, amp][pose.frame % 4] : [0, 0, -1, -1][pose.frame % 4]);
const step = (pose, phase, amp = 1) => (pose.moving ? [0, amp, 0, -amp][(pose.frame + phase) % 4] : 0);

// ================================================================ 燼靈｜裂焰行者
const CINDER = { foot: "#1b1519", foot2: "#33292f", core: "#5e1612", red: "#9a2818", orange: "#e0642a", gold: "#f9b267", cream: "#fff0c8" };

/** 裂焰行者：窄肩長臂、被風拉偏的火舌軀幹（外緣半透明），腳下凝成黑曜石。32×48，錨點 (16,46)。 */
export function paintCinderwalker(pose) {
  const c = CINDER;
  const b = new PixelBuffer(32, 48);
  const t = pose.frame % 4;
  const wind = pose.action === "windup" || pose.action === "charge";
  const lean = pose.action === "dash" ? -3 : wind ? -2 : 0; // 預警：軀幹往後拉
  const y0 = bob(pose, 1);
  const flame = (cx0, top, bottom, width, phase, alphaEdge = 205) => {
    for (let y = top; y <= bottom; y++) {
      const k = (y - top) / Math.max(1, bottom - top); // 0 頂 → 1 底
      const hw = width * (k < 0.3 ? k / 0.3 : k < 0.8 ? 1 : 1 - (k - 0.8) * 2.2) * (0.85 + 0.15 * Math.sin(y * 0.9 + t * 1.7 + phase));
      const cx = cx0 + lean * (1 - k) + Math.sin(k * 6 + t * 1.6 + phase) * (1 - k) * 2;
      for (let x = Math.floor(cx - hw); x <= Math.ceil(cx + hw); x++) {
        const d = Math.abs(x + 0.5 - cx) / Math.max(0.6, hw);
        if (d > 1) continue;
        const col = d > 0.7 ? (k < 0.35 ? c.gold : c.orange) : d > 0.38 ? c.red : c.core;
        b.set(x, y, col, d > 0.7 ? alphaEdge : 255);
      }
    }
  };
  // 黑曜石腳塊
  for (const [x, ph] of [[12, 0], [19, 2]]) {
    const s = step(pose, ph);
    b.ellipse(x + s, 44, 3, 2, c.foot, (dx, dy) => (dy < -0.3 && dx > -0.2 ? c.foot2 : c.foot));
    b.set(x + s, 43, c.orange);
  }
  // 長臂（窄肩垂下，細長、末端是小火舌；先畫，被軀幹壓住肩根）
  const reach = wind ? 5 : 0, sw = pose.moving ? [0, 1, 0, -1][t] : 0;
  b.line(12 + lean, 17 + y0, 6 + lean - sw, 28 + y0, c.red, 2);
  b.line(6 + lean - sw, 28 + y0, 4 + lean - sw, 36 + y0, c.orange, 1);
  b.set(4 + lean - sw, 37 + y0, c.gold);
  b.line(20 + lean, 17 + y0, 25 + lean + sw + reach, 27 + y0 - reach, c.red, 2);
  b.line(25 + lean + sw + reach, 27 + y0 - reach, 27 + lean + sw + reach * 1.4, 35 + y0 - reach * 2.2, c.orange, 1);
  b.set(Math.round(27 + lean + sw + reach * 1.4), Math.round(36 + y0 - reach * 2.2), c.gold);
  // 火舌軀幹（主焰）＋從肩上竄起的兩道小焰
  flame(16, 6 + y0, 42, 4.6, 0);
  flame(12, 11 + y0, 20 + y0, 1.6, 2, 170);
  flame(20, 12 + y0, 21 + y0, 1.4, 4, 170);
  // 頭頂火尖（閃動）
  const tip = [0, 1, 0, -1][t];
  b.line(16 + lean, 6 + y0, 16 + lean + tip, 1 + y0, c.orange, 2);
  b.set(16 + lean + tip, 1 + y0, c.gold);
  // 熱點（眼、胸核）
  b.set(14 + lean, 13 + y0, c.cream); b.set(18 + lean, 13 + y0, c.cream);
  b.rect(15 + lean, 22 + y0, 3, 4, c.gold); b.set(16 + lean, 23 + y0, c.cream); b.set(16 + lean, 24 + y0, c.cream);
  const lights = [{ x: 16 + lean, y: 23 + y0, r: wind ? 5 : 3.5, c: [255, 170, 90] }, { x: 16 + lean, y: 4 + y0, r: 2, c: [255, 210, 130] }];
  if (wind) lights.push({ x: 28 + lean + reach, y: 30 + y0 - reach * 2, r: 3, c: [255, 230, 170] }); // 前方聚出細亮線
  return done(b, pose, 16, 46, lights);
}

// ================================================================ 熔巢蛛｜赤縫伏蛛
const SPIDER = { iron: "#1d1a20", iron2: "#38323c", iron3: "#5a525e", belly: "#5a2a22", belly2: "#7c3c2a", molten: "#f08a3a", hot: "#ffd27a" };

/** 赤縫伏蛛：低腹寬身、八條尖足外展，頭胸分節；黑鐵甲覆赤褐腹節，關節縫透熔橙。42×30，錨點 (21,26)。 */
export function paintRiftspider(pose) {
  const c = SPIDER;
  const b = new PixelBuffer(44, 30);
  const t = pose.frame % 4;
  const rear = pose.action === "windup" ? -3 : 0; // 抬高前半身
  const crouch = pose.action === "charge" ? 2 : 0; // 收足準備跳
  // 腳（左右各 4 條，往外放射：膝高高拱起、尖足遠遠落地；遠側的腳先畫（被身體擋住一部分），走路時交替）
  const legs = [[11, -9], [16, -4], [24, 4], [29, 9]]; // [根部 x, 往前(+)/往後(−)的伸展]
  for (const side of [-1, 1]) {
    legs.forEach(([ax, reach], i) => {
      const s = pose.moving ? [0, 2, 0, -2][(t + i + (side > 0 ? 2 : 0)) % 4] : 0;
      const front = reach > 0;
      const lift = front && rear ? -3 : 0;
      const ay = 15 + side * 2 + (front ? rear : 0) + crouch;
      const kx = ax + reach * 0.7 + s * 0.5, ky = 4 + Math.abs(reach) * 0.15 + (side > 0 ? 3 : 0) + crouch + lift; // 膝（拱起）
      const fx = ax + reach * 1.25 + s, fy = (side < 0 ? 19 : 27) + (crouch ? -1 : 0) + lift;
      const col = side < 0 ? c.iron : c.iron2;
      b.line(ax, ay, kx, ky, col, 2);
      b.line(kx, ky, (kx + fx) / 2, (ky + fy) / 2 - 1, col, 1);
      b.line((kx + fx) / 2, (ky + fy) / 2 - 1, fx, fy, c.iron, 1);
      b.set(Math.round(kx), Math.round(ky), c.molten); // 關節熔光
      b.set(Math.round(fx), Math.round(fy), c.iron3);
    });
  }
  // 腹部（後）：赤褐腹節＋黑鐵甲帶
  b.ellipse(14, 15 + crouch, 9, 6.5, c.belly, (dx, dy) => {
    const band = Math.abs(Math.sin(dx * 5.5)) < 0.22;
    return band ? c.iron2 : dy < -0.45 ? c.belly2 : dx < -0.6 ? mix(c.belly, c.iron, 0.4) : c.belly;
  });
  for (let i = 0; i < 3; i++) b.set(10 + i * 4, 11 + crouch, c.molten); // 腹節縫的熔光
  // 頭胸（前）：黑鐵硬甲
  b.ellipse(27, 14 + rear + crouch, 6, 4.5, c.iron2, (dx, dy) => (dy < -0.4 ? c.iron3 : dx > 0.5 ? c.iron : c.iron2));
  b.line(22, 12 + rear + crouch, 32, 12 + rear + crouch, c.iron, 1); // 分節線
  // 口器與眼
  const glow = pose.action === "windup" ? c.hot : c.molten;
  b.rect(32, 15 + rear + crouch, 2, 2, glow);
  b.set(30, 12 + rear + crouch, c.hot); b.set(28, 12 + rear + crouch, c.hot);
  const lights = [{ x: 33, y: 16 + rear + crouch, r: pose.action === "windup" ? 4 : 2, c: [255, 160, 70] }, { x: 14, y: 11 + crouch, r: 2, c: [255, 120, 60] }];
  return done(b, pose, 22, 26, lights);
}

// ================================================================ 熔脊柱｜熔脈立柱
const PILLAR = { char: "#1c171b", char2: "#2c252a", plate: "#433539", ochre: "#5B4144", ochre2: "#7a5a4a", seam: "#B65E45", hot: "#F9B267" };

/** 熔脈立柱：高窄玄武岩柱，頂端分叉如裂開的火山口，柱身層疊石板與縱向熔隙。28×64，錨點 (14,61)。 */
export function paintLavaPillar(pose) {
  const c = PILLAR;
  const b = new PixelBuffer(28, 64);
  const lit = pose.action === "windup" || pose.action === "charge";
  // 底座碎石
  b.ellipse(14, 59, 11, 3.5, c.char2, (dx, dy) => (dy < -0.2 ? c.plate : c.char2));
  // 柱身：層疊石板（每 7 格一層，左暗右亮）
  for (let y = 12; y <= 58; y++) {
    const layer = Math.floor((y - 12) / 7), inLayer = (y - 12) % 7;
    const half = 6 + (layer % 2) + (y > 52 ? (y - 52) * 0.6 : 0);
    for (let x = Math.round(14 - half); x <= Math.round(14 + half); x++) {
      const dx = (x - 14) / half;
      let col = dx < -0.45 ? c.char : dx > 0.35 ? c.ochre : c.plate;
      if (inLayer === 0) col = c.char; // 石板接縫
      else if (inLayer === 1 && dx > -0.5) col = mix(col, c.ochre2, 0.5);
      b.set(x, y, col);
    }
  }
  // 頂端分叉的火山口
  for (const s of [-1, 1]) {
    b.line(14 + s * 4, 13, 14 + s * 7, 3, c.plate, 3);
    b.line(14 + s * 6, 6, 14 + s * 8, 1, c.ochre, 1);
  }
  b.ellipse(14, 11, 4, 2, c.seam, () => (lit ? c.hot : c.seam)); // 火山口內的熔光
  // 縱向熔隙（鋸齒）
  let sx = 13;
  for (let y = 14; y <= 54; y++) {
    if (y % 4 === 0) sx += y % 8 === 0 ? 1 : -1;
    b.set(sx, y, (y + (lit ? 0 : 2)) % 9 < 6 ? c.seam : c.hot);
  }
  const lights = [{ x: 14, y: 10, r: lit ? 5 : 3.5, c: [255, 170, 90] }, { x: 13, y: 24, r: 2, c: [255, 120, 60] }, { x: 14, y: 40, r: 2, c: [255, 120, 60] }];
  return done(b, pose, 14, 61, lights);
}

// ================================================================ 熔岩巨獸｜赤爐重拳
const FORGE = { basalt: "#2a2527", basalt2: "#454040", basalt3: "#6a625e", flesh: "#561a14", flesh2: "#86281a", crack: "#e8702a", hot: "#ffc060" };

/** 赤爐重拳：寬肩厚臂、低頭前傾的巨型獸人，背部隆起岩甲；玄武岩甲片包著暗紅熔岩肌理，裂縫橘金，拳面大。60×56，錨點 (30,53)。 */
export function paintForgefist(pose) {
  const c = FORGE;
  const b = new PixelBuffer(60, 56);
  const t = pose.frame % 4;
  const y0 = pose.moving ? [0, 1, 0, 1][t] : 0; // 重步震身
  const punch = pose.action === "windup"; // 抬拳
  const spread = pose.action === "charge"; // 雙臂張開（環爆蓄力）
  // 短厚腿
  for (const [x, ph] of [[22, 0], [37, 2]]) {
    const s = step(pose, ph);
    b.rect(x - 4 + s, 40, 8, 12, c.basalt);
    b.rect(x - 3 + s, 40, 6, 3, c.flesh);
    b.ellipse(x + s, 52, 5, 2, c.basalt2);
  }
  // 軀幹：熔岩肌理＋玄武岩甲片
  b.ellipse(30, 31 + y0, 15, 11, c.flesh, (dx, dy) => {
    const plate = Math.abs(Math.sin(dx * 4 + dy * 2)) > 0.55 && dy < 0.5;
    return plate ? (dy < -0.3 ? c.basalt3 : c.basalt2) : dy < -0.2 ? c.flesh2 : c.flesh;
  });
  // 背部隆起岩甲（三道岩脊）
  for (let i = 0; i < 3; i++) b.ellipse(22 + i * 7, 19 + y0 + (i === 1 ? -2 : 0), 5, 4, c.basalt2, (dx, dy) => (dy < -0.3 ? c.basalt3 : c.basalt2));
  // 手臂與巨拳
  const arm = (sx, sy, fx, fy) => {
    b.line(sx, sy, fx, fy, c.basalt2, 6);
    b.line(sx, sy + 1, fx, fy + 1, c.flesh, 2);
    b.ellipse(fx, fy + 2, 6, 5, c.basalt3, (dx, dy) => (dy > 0.4 ? c.basalt2 : dx < -0.5 ? c.basalt2 : c.basalt3));
    b.line(fx - 4, fy + 4, fx + 4, fy + 4, c.crack, 1); // 指節裂光
  };
  if (spread) { arm(15, 24 + y0, 5, 14); arm(45, 24 + y0, 55, 14); }
  else if (punch) { arm(15, 25 + y0, 9, 40); arm(45, 24 + y0, 49, 6); }
  else { arm(15, 25 + y0, 9, 40 + y0); arm(45, 25 + y0, 51, 39 + y0); }
  // 低垂的頭（偏右，面向前）
  b.ellipse(37, 25 + y0, 5, 4, c.basalt, (dx, dy) => (dy < -0.4 ? c.basalt2 : c.basalt));
  b.set(39, 25 + y0, c.hot); b.set(41, 25 + y0, c.hot);
  // 裂縫（橘金）
  b.line(24, 30 + y0, 29, 36 + y0, c.crack, 1); b.line(33, 29 + y0, 36, 35 + y0, c.crack, 1); b.line(29, 36 + y0, 33, 38 + y0, c.hot, 1);
  const k = punch || spread ? 1 : 0;
  const lights = [{ x: 30, y: 35 + y0, r: 3 + k * 2, c: [255, 150, 70] }, { x: 40, y: 25 + y0, r: 2, c: [255, 200, 120] }];
  if (punch) lights.push({ x: 49, y: 10, r: 4, c: [255, 190, 100] });
  if (spread) lights.push({ x: 5, y: 18, r: 3, c: [255, 170, 90] }, { x: 55, y: 18, r: 3, c: [255, 170, 90] });
  return done(b, pose, 30, 53, lights);
}

// ================================================================ 灼原狼｜燎痕追跡者
const WOLF = { coal: "#151214", coal2: "#251e20", burnt: "#4a3428", burnt2: "#6a4a34", heat: "#e05a2a", heat2: "#ff9a4a", eye: "#ffe6a0" };

/** 燎痕追跡者：修長四足狼形，背脊高、口鼻尖、尾巴像短焰旗；煤黑皮毛焦褐分面，肩胛與尾尖橙紅熱紋。40×28，錨點 (20,26)。 */
export function paintScorchtracker(pose) {
  const c = WOLF;
  const b = new PixelBuffer(40, 28);
  const t = pose.frame % 4;
  const crouch = pose.action === "windup" ? 2 : 0; // 前爪抓地、弓背
  const charge = pose.action === "charge"; // 自爆：胸口吸入亮光
  const lunge = pose.action === "dash" ? 2 : 0;
  // 腿（前後各兩條，走路交替）
  for (const [x, ph] of [[11, 0], [14, 2], [24, 1], [27, 3]]) {
    const s = step(pose, ph, 2);
    b.line(x, 16 + crouch, x + s, 25, x % 2 ? c.coal : c.coal2, 2);
    b.set(x + s + 1, 25, c.burnt);
  }
  // 尾巴（焰旗）
  const flick = [0, 1, 2, 1][t];
  b.line(9, 13 + crouch, 4, 9 - flick, c.coal2, 2);
  b.line(4, 9 - flick, 1, 6 - flick, c.heat, 2);
  b.set(1, 5 - flick, c.heat2); b.set(2, 4 - flick, c.eye);
  // 身體：高背脊的修長軀幹
  b.ellipse(18 + lunge, 14 + crouch, 10, 4.5, c.coal2, (dx, dy) => (dy < -0.5 ? c.burnt : dx > 0.4 && dy < 0 ? c.burnt2 : dy > 0.5 ? c.coal : c.coal2));
  b.line(10 + lunge, 10 + crouch, 26 + lunge, 9 + crouch, c.burnt, 1); // 背脊
  // 肩胛熱紋
  b.line(22 + lunge, 11 + crouch, 25 + lunge, 15 + crouch, charge ? c.heat2 : c.heat, 1);
  b.line(19 + lunge, 11 + crouch, 21 + lunge, 15 + crouch, c.heat, 1);
  // 頭與尖口鼻
  const hx = 30 + lunge, hy = 10 + crouch;
  b.ellipse(hx, hy, 4, 3, c.coal2, (dx, dy) => (dy < -0.3 ? c.burnt : c.coal2));
  b.line(hx + 2, hy + 1, hx + 8, hy + 2, c.coal2, 2);
  b.set(hx + 8, hy + 2, c.coal);
  if (pose.action === "windup" || charge) b.line(hx + 3, hy + 3, hx + 7, hy + 4, c.heat, 1); // 張口
  b.line(hx - 2, hy - 2, hx - 4, hy - 6, c.coal2, 2); b.line(hx, hy - 2, hx - 1, hy - 6, c.burnt, 1); // 往後貼的耳朵
  b.set(hx + 1, hy - 1, c.eye);
  const lights = [{ x: hx + 1, y: hy - 1, r: 1.5, c: [255, 230, 160] }, { x: 2, y: 5 - flick, r: 2, c: [255, 150, 70] }];
  if (charge) lights.push({ x: 22 + lunge, y: 14 + crouch, r: 5, c: [255, 190, 110] });
  return done(b, pose, 20, 26, lights);
}

// ================================================================ 炎冠巨王｜赤燼泰坦（首領）
const TITAN = { rock: "#271c1d", rock2: "#46322e", rock3: "#6e5048", rim: "#8c6a58", lava: "#8a2416", lava2: "#c8401c", orange: "#f08a30", gold: "#ffd070", cream: "#fff4d0" };

/** 火冠：一圈往上竄的火舌（frame 讓火舌輪流長短）。 */
function crown(b, cx, cy, t, flare) {
  const c = TITAN;
  for (let i = -4; i <= 4; i++) {
    const h = 7 + ((i + t * 3 + 12) % 4) * 2 + (flare ? 6 : 0) - Math.abs(i) * 0.8;
    const x = cx + i * 2;
    const col = Math.abs(i) > 2 ? c.lava2 : Math.abs(i) > 1 ? c.orange : c.gold;
    b.line(x, cy + 1, x + (i % 2 ? 1 : -1), cy - h, col, 2);
    b.set(x, cy - h + 2, Math.abs(i) < 2 ? c.cream : c.gold);
  }
}

/** 岩甲明暗（左上受光、底部被熔岩照紅）。 */
const rockShade = (base) => (dx, dy) => {
  const c = TITAN;
  const l = -dx * 0.5 - dy * 0.9;
  if (dy > 0.62) return mix(base, c.lava, 0.45); // 底部熔岩反光
  return l > 0.7 ? c.rim : l > 0.25 ? c.rock3 : l > -0.35 ? base : c.rock;
};

/** 熔岩裂縫（折線，外橘內金）。 */
function crack(b, pts, bright = false) {
  const c = TITAN;
  for (let i = 1; i < pts.length; i++) b.line(pts[i - 1][0], pts[i - 1][1], pts[i][0], pts[i][1], c.orange, 1);
  if (bright) for (const [x, y] of pts.slice(1, -1)) b.set(x, y, c.gold);
}

/**
 * 赤燼泰坦：高大厚重的火焰巨人，肩背像破裂的火山脊，雙拳特別大，頭部由火冠構成；焦黑岩甲、熔岩紅、橙金裂光分層。
 * 預警姿勢：windup＝抬拳、charge＝仰身集光（雙臂上舉，火冠暴漲）、dash＝壓低前衝。84×96，錨點 (42,93)。
 */
export function paintCinderTitan(pose) {
  const c = TITAN;
  const b = new PixelBuffer(84, 96);
  const t = pose.frame % 4;
  const raise = pose.action === "windup", rise = pose.action === "charge", dash = pose.action === "dash";
  const lean = dash ? 4 : 0, y0 = (pose.moving ? [0, 1, 0, 1][t] : 0) + (rise ? -2 : dash ? 3 : 0);
  const X = 42 + lean;
  // 腿：粗岩柱，膝蓋熔縫
  for (const [x, ph] of [[31, 0], [53, 2]]) {
    const s = step(pose, ph, 1);
    b.ellipse(x + s, 80, 7, 11, c.rock2, rockShade(c.rock2));
    b.line(x - 4 + s, 77, x + 1 + s, 81, c.lava2, 1); b.line(x + 1 + s, 81, x + 4 + s, 79, c.orange, 1);
    b.ellipse(x + s, 91, 9, 3, c.rock, (dx, dy) => (dy < 0 ? c.rock3 : c.rock));
  }
  // 腰甲（熔岩帶）
  b.ellipse(X, 67 + y0, 17, 7, c.lava, (dx, dy) => (dy < -0.4 ? c.lava2 : c.lava));
  // 軀幹：焦黑岩甲板＋板間熔縫
  b.ellipse(X, 50 + y0, 21, 17, c.rock2, rockShade(c.rock2));
  crack(b, [[X - 15, 42 + y0], [X - 9, 47 + y0], [X - 11, 55 + y0], [X - 5, 61 + y0]]);
  crack(b, [[X + 16, 44 + y0], [X + 10, 50 + y0], [X + 13, 58 + y0]]);
  crack(b, [[X - 6, 36 + y0], [X + 6, 37 + y0]]);
  // 胸口縱向熔隙（分岔，最亮）
  for (let y = 38; y <= 63; y++) {
    const x = X + Math.round(Math.sin(y * 0.5) * 1.5);
    b.set(x - 1, y + y0, c.lava2); b.set(x, y + y0, y % 4 === 0 ? c.cream : c.gold); b.set(x + 1, y + y0, c.orange);
    if (y === 45) crack(b, [[x, y + y0], [x - 4, y + 3 + y0], [x - 8, y + 7 + y0]], true);
    if (y === 52) crack(b, [[x, y + y0], [x + 5, y + 2 + y0], [x + 9, y + 6 + y0]], true);
  }
  // 手臂與巨拳（先畫遠側，再畫肩脊壓住肩根）
  const fist = (fx, fy) => {
    b.ellipse(fx, fy, 10, 9, c.rock2, rockShade(c.rock2));
    crack(b, [[fx - 7, fy + 2], [fx - 2, fy + 4], [fx + 3, fy + 2], [fx + 7, fy + 4]], true); // 指節熔光
    crack(b, [[fx - 4, fy - 5], [fx - 1, fy - 1]]);
  };
  const arm = (sx, sy, fx, fy) => {
    b.line(sx, sy, fx, fy, c.rock, 9);
    b.line(sx - 1, sy - 1, fx - 1, fy - 1, c.rock2, 5);
    const mx = (sx + fx) / 2, my = (sy + fy) / 2;
    b.line(mx - 2, my - 2, mx + 2, my + 2, c.lava2, 2); // 肘部熔縫
    fist(fx, fy);
  };
  const L = [X - 25, 40 + y0], R = [X + 25, 40 + y0];
  if (rise) { arm(...L, 10, 14); arm(...R, 74, 14); }
  else if (raise) { arm(...L, 14 + lean, 68 + y0); arm(...R, 71, 12); }
  else if (dash) { arm(...L, 22 + lean, 72); arm(...R, 72, 64); }
  else { const sw = pose.moving ? [0, 2, 0, -2][t] : 0; arm(...L, 12 + lean, 68 + y0 + sw); arm(...R, 72 + lean, 68 + y0 - sw); }
  // 肩背：破裂火山脊（大岩峰＋峰頂噴口、熔岩沿肩流下）
  for (const s of [-1, 1]) {
    const sx = X + s * 21, sy = 37 + y0;
    b.ellipse(sx, sy, 12, 9, c.rock2, rockShade(c.rock2));
    const peaks = [[-6, 8], [-1, 15], [5, 10]];
    for (const [ox, h] of peaks) {
      const px = sx + ox * s;
      for (let k = 0; k < h; k++) {
        const w = Math.max(1, Math.round((1 - k / h) * 4));
        b.rect(px - w, sy - 5 - k, w * 2, 1, k > h - 3 ? c.rock3 : k % 3 === 0 ? c.rock : c.rock2);
      }
    }
    const vx = sx - s, vy = sy - 19;
    b.rect(vx - 1, vy, 3, 2, c.gold); b.set(vx, vy - 1, c.cream); // 峰頂噴口
    b.line(vx, vy + 2, vx + s, vy + 7, c.orange, 1); b.line(vx + s, vy + 7, vx + s * 2, vy + 13, c.lava2, 1); // 沿峰面流下的熔岩
  }
  // 頭：岩首＋燃眼＋火冠
  const hx = X + (dash ? 3 : 0), hy = 27 + y0;
  b.ellipse(hx, hy, 7, 7, c.rock, (dx, dy) => (dy < -0.4 ? c.rock3 : dx < -0.5 ? c.rock : c.rock2));
  b.rect(hx - 5, hy, 3, 2, c.gold); b.rect(hx + 3, hy, 3, 2, c.gold);
  b.set(hx - 4, hy, c.cream); b.set(hx + 4, hy, c.cream);
  b.line(hx - 3, hy + 4, hx + 3, hy + 4, c.lava2, 1); // 口縫
  crown(b, hx, hy - 6, t, rise);
  const glow = raise || rise ? 1 : 0;
  const lights = [
    { x: hx, y: hy - 13, r: rise ? 10 : 7, c: [255, 190, 90] },
    { x: X, y: 50 + y0, r: 4 + glow * 2, c: [255, 150, 60] },
    { x: hx - 4, y: hy + 1, r: 1.5, c: [255, 240, 200] }, { x: hx + 4, y: hy + 1, r: 1.5, c: [255, 240, 200] },
    { x: X - 22, y: 18 + y0, r: 2.5, c: [255, 170, 80] }, { x: X + 22, y: 18 + y0, r: 2.5, c: [255, 170, 80] },
  ];
  if (raise) lights.push({ x: 71, y: 14, r: 5, c: [255, 200, 110] });
  if (rise) lights.push({ x: 10, y: 16, r: 4, c: [255, 190, 100] }, { x: 74, y: 16, r: 4, c: [255, 190, 100] });
  return done(b, pose, 42, 93, lights);
}
