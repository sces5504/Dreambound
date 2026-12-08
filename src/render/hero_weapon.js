// 英雄出手時手上的武器（只給畫面用，兩套畫面共用）：每種武器的長度與顏色（WEAPONS），以及這一刻武器指向哪裡、多長、握在哪（weaponPose）。
// 呼叫者：舊畫面 draw_world.js（drawSword 用畫布畫出來）、HD-2D hd2d/frames.js（weaponFrame：角度切成固定格數，畫進貼圖集）。
// 從 draw_world.js 的 drawSword 原樣搬出來（HD-2D #31），算法沒變。

/** 武器：依角色外觀（HERO_LOOKS 的 weapon）畫軍刀、長槍、叉杖或短刃；揮擊沿弧線轉動，射擊對準瞄準方向並有後座。 */
export const WEAPONS = {
  saber: { len: 13, swingLen: 14, critLen: 16, blade: "#c9d6d4", edge: "#eef8f4", grip: "#c49863", glow: "rgba(190,250,240,0.55)" },
  shortBlade: { len: 9, swingLen: 11, critLen: 12, blade: "#b8b0c8", edge: "#f0e8ff", grip: "#795249", glow: "rgba(200,170,255,0.6)" },
  // 新風格角色（src/render/sprites/hero_styled.js 的 weapon）：只在出手時畫（平常武器畫在角色的圖裡）；長度、顏色對齊圖裡的武器。
  //   back＝手後面還有多長（槍托、杖尾）；head＝武器頭的方塊（鍛錘）；float＝不是握在手上，是浮在瞄準方向的東西（書、星晶）
  longsword: { len: 14, swingLen: 15, critLen: 17, blade: "#d5dde6", edge: "#ffffff", grip: "#e2aa3e", glow: "rgba(200,230,255,0.55)" },
  slimBlade: { len: 16, swingLen: 17, critLen: 19, blade: "#cfd4da", edge: "#ffffff", grip: "#c9973e", glow: "rgba(255,130,130,0.5)" },
  rifle: { len: 17, swingLen: 17, critLen: 17, back: 7, blade: "#80502c", edge: "#a2a8b2", grip: "#d0a045", glow: "rgba(255,200,120,0.5)", ranged: true },
  crystalStaff: { len: 16, swingLen: 16, critLen: 16, back: 12, blade: "#22222a", edge: "#34343e", grip: "#5a4034", glow: "rgba(150,220,255,0.6)", ranged: true, gem: "#6fd0ff" },
  branchStaff: { len: 15, swingLen: 15, critLen: 15, back: 12, blade: "#6a5034", edge: "#8f6e46", grip: "#f1ccac", glow: "rgba(200,255,180,0.5)", ranged: true, gem: "#f8f4e4" },
  hammer: { len: 12, swingLen: 13, critLen: 14, back: 3, blade: "#4e3626", edge: "#6e4c36", grip: "#5e4436", glow: "rgba(255,160,80,0.55)", head: "#8f8780" },
  book: { len: 10, swingLen: 10, critLen: 10, ranged: true, float: "book", glow: "rgba(200,170,255,0.5)" },
  star: { len: 10, swingLen: 10, critLen: 10, ranged: true, float: "star", glow: "rgba(200,150,255,0.6)" },
  gun: { len: 14, swingLen: 14, critLen: 14, blade: "#3a3a38", edge: "#8a8478", grip: "#6a4a2a", glow: "rgba(255,200,120,0.5)", ranged: true },
  forkStaff: { len: 16, swingLen: 16, critLen: 16, blade: "#5a4636", edge: "#a8cdd4", grip: "#3b2e25", glow: "rgba(170,230,255,0.6)", ranged: true, tip: "#e6f9f6" },
};

/**
 * 這一刻的武器：W＝WEAPONS 的一項；grip＝新風格圖裡那隻往前伸的手（繪製器回傳的 hand，相對腳底；沒有＝舊圖的固定高度）；
 * left＝角色朝左（手的位置要鏡射）；(x, y)＝腳底在畫面上的位置（HD-2D 給 0, 0 ＝相對腳底）。
 * 回傳 { angle（弧度，畫面座標）, len, glow, recoil, hx, hy（握的位置）, ex, ey（武器尖端；y 照舊乘 0.85） }。
 */
export function weaponPose(h, W, grip, left, x, y) {
  const a = h.action;
  let angle = h.dir + (Math.cos(h.dir) < 0 ? -0.9 : 0.9); // 待機：斜下
  let len = W.len;
  let glow = false, recoil = 0;
  if (W.ranged) angle = h.dir + (Math.cos(h.dir) < 0 ? -0.35 : 0.35);
  if (a?.kind === "swing") {
    const half = ((h.skills.basic.params.arcDeg ?? 180) * Math.PI) / 360 * 0.6; // 只畫弧的 60%，避免看起來甩過頭
    const flip = a.index % 2 === 1 ? -1 : 1;
    const k = a.hit ? 1 : a.t / a.windup;
    angle = W.ranged ? a.dir : a.dir - half * flip + 2 * half * flip * Math.min(1, k);
    len = a.crit ? W.critLen : W.swingLen;
    glow = true;
  } else if (a?.kind === "shoot" || a?.kind === "charge" || a?.kind === "cast") {
    angle = a.dir ?? h.dir;
    recoil = a.fired ? Math.max(0, 3 - (a.t - a.windup)) : 0;
    glow = a.kind === "charge";
  } else if (a?.kind === "lunge" || a?.kind === "dash") {
    angle = h.dir; len = W.len + 2; glow = a.kind === "lunge";
  } else if (a?.kind === "guard") {
    angle = h.dir + Math.PI / 2; len = 14;
  }
  // 握武器的位置：新風格用圖裡那隻往前伸的手（相對腳底；面向左要鏡射），舊圖用固定高度
  const hx = grip ? x + (left ? -grip.x : grip.x) - Math.cos(angle) * recoil : x + Math.cos(h.dir) * (3 - recoil);
  const hy = grip ? y + grip.y : y - 11;
  const ex = hx + Math.cos(angle) * len, ey = hy + Math.sin(angle) * len * 0.85;
  return { angle, len, glow, recoil, hx, hy, ex, ey };
}
