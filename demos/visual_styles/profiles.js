// 三種外觀樣板的「風格設定」。一個風格＝這裡的一個物件：頭身比例、色階怎麼產生、外框怎麼描、動作多滑順。
// 角色的畫法（fig_heroes.js、fig_enemies.js）只讀這些數字，所以選定一個之後，全部角色與敵人都照同一份設定畫。
// 呼叫者：demo.js。各欄位的說明與選定後的用法在 docs/VISUAL_STYLE.md。
import { mix } from "../../src/render/pixel.js";

/** 顏色的亮度 0..1。深色的亮面不能提太亮（黑甲、黑披風會變灰），所以提亮量跟著亮度走。 */
const lum = (c) => { const n = parseInt(c.slice(1), 16); return (0.299 * ((n >> 16) & 255) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255; };
const lighten = (c, to, k) => mix(c, to, k * (0.35 + 0.65 * lum(c)));

export const PROFILES = [
  {
    id: "A",
    name: "樣板 A｜精修現行",
    tagline: "跟現在的遊戲同一個頭身比例，把剪影、配色、細節畫清楚。",
    points: [
      "頭身：約 3 頭身（跟現在一樣），角色畫布 40×48",
      "外框：整圈深色外框，裡面不描線",
      "明暗：每個顏色 3 階（暗、中、亮），光從左上",
      "動作：每秒 8 格的頓感，像現在的走路",
      "風險最低：跟現有的樹、道具、特效放在一起不會突兀",
    ],
    // 色階（暗 → 亮）
    ramp: (c) => [mix(c, "#0e141c", 0.5), c, lighten(c, "#fff0cc", 0.42)],
    bands: [-0.3, 0.42],
    outline: "dark", outlineColor: "#0d1216",
    partOutline: null, rim: 0, rimColor: "#ffffff",
    fps: 8, overshoot: 0, lag: 1, squash: 0,
    detail: 1, eye: 1,
    human: { W: 40, H: 48, ax: 20, footY: 45, headR: 4.5, headY: 14, shoulderY: 20, hipY: 28, hemY: 42, shoulderHalf: 6, hipHalf: 4.5, limb: 2.2, arm1: 5, arm2: 5, flare: 5, blade: 14, bobPx: 1, crouchPx: 1.5, lagPx: 2, stepPx: 2 },
    beast: { body: 1, head: 1, eye: 1 },
    titan: { head: 1, leg: 1, slim: 1, horn: 1 },
  },
  {
    id: "B",
    name: "樣板 B｜高挑繪本",
    tagline: "拉高頭身、布料與頭髮會飄，最接近你給的角色圖。",
    points: [
      "頭身：約 5.5 頭身，角色畫布 44×60（比現在高 12 像素，腳底位置不變）",
      "外框：用「旁邊顏色的深色版」描邊，不是純黑，比較柔",
      "明暗：每個顏色 5 階，暗面偏藍紫、亮面偏暖黃，左上有一圈暖色邊緣光",
      "動作：滑順（不鎖格數），披風、裙襬、頭髮、尾巴會落後半拍",
      "代價：角色變高，頭上的血條與名稱要往上移；每隻要畫的東西比較多",
    ],
    ramp: (c) => [mix(c, "#1c1440", 0.62), mix(c, "#231a4a", 0.34), c, lighten(c, "#ffe6b4", 0.34), lighten(c, "#fff6e0", 0.66)],
    bands: [-0.55, -0.15, 0.3, 0.72],
    outline: "tinted", outlineTint: "#0c0a1c", outlineColor: "#0c0a1c",
    partOutline: null, rim: 0.28, rimColor: "#ffe2a8",
    fps: 0, overshoot: 0.08, lag: 1.6, squash: 0,
    detail: 2, eye: 1,
    human: { W: 44, H: 60, ax: 22, footY: 57, headR: 4, headY: 10, shoulderY: 16.5, hipY: 29, hemY: 54, shoulderHalf: 5.5, hipHalf: 4, limb: 2, arm1: 7, arm2: 7, flare: 6.5, blade: 19, bobPx: 1, crouchPx: 2, lagPx: 3.2, stepPx: 2.5 },
    beast: { body: 0.95, head: 0.9, eye: 1 },
    titan: { head: 0.9, leg: 1.12, slim: 0.88, horn: 1.15 },
  },
  {
    id: "C",
    name: "樣板 C｜粗框大頭",
    tagline: "兩頭身、每個部件都描黑線、平塗，戰鬥中最好認。",
    points: [
      "頭身：約 2 頭身，大頭、大眼、大武器，角色畫布 40×44",
      "外框：頭、身體、手、武器各自描黑線（卡通感）",
      "明暗：每個顏色只有 2 階，平塗，不做漸層",
      "動作：每秒 10 格，加上擠壓與拉伸、出手會衝過頭再彈回",
      "代價：比較可愛，跟「暗色森林」的氣氛距離最遠；臉與服裝細節最少",
    ],
    ramp: (c) => [mix(c, "#161020", 0.4), c],
    bands: [-0.18],
    outline: "dark", outlineColor: "#08090d",
    partOutline: "#08090d", rim: 0, rimColor: "#ffffff",
    fps: 10, overshoot: 0.3, lag: 1.2, squash: 1,
    detail: 0, eye: 2,
    human: { W: 40, H: 44, ax: 20, footY: 41, headR: 7, headY: 16, shoulderY: 25, hipY: 31, hemY: 39, shoulderHalf: 5.5, hipHalf: 5, limb: 3, arm1: 3.5, arm2: 3.5, flare: 3.5, blade: 14, bobPx: 1.5, crouchPx: 2, lagPx: 2, stepPx: 2.5 },
    beast: { body: 1.08, head: 1.3, eye: 2 },
    titan: { head: 1.45, leg: 0.72, slim: 1.08, horn: 1.2 },
  },
];
