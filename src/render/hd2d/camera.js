// HD-2D 的鏡頭換算（純函式，不用 three.js）：由焦點、俯角、視野、縮放、震動算出鏡頭姿態，以及「螢幕點 ↔ 地面點」的互換。
// 呼叫者：camera_rig.js（每幀的姿態、滑鼠瞄準、隊友名牌）、three_scene.js（把姿態交給 three.js 的鏡頭）、overlay.js（覆蓋層：空中的點、立牌上的點 → 畫面）、occlusion.js（景物蓋不蓋到角色）、
//   tests/hd2d_camera.test.mjs、tests/hd2d_overlay.test.mjs。
// 座標：世界 (x, y) ＝三維 (x, 0, y)，地面是 y＝0 的平面、高度往上；鏡頭在南邊（世界 y 大的那一側）往北、往下看。
// 螢幕點用 0–1 的比例 { nx, ny }（左上 0、右下 1），跟畫布的實際大小無關。

/** 俯角（度）：使用者 2026-12-09 選的（docs/HD2D.md 決定 13）。 */
export const PITCH = 70;
/** 垂直視野（度）：試作用的數字。 */
export const FOV = 30;
/** 焦點那一排左右看到幾個世界單位（跟 1.10 一樣寬：620 像素 ÷ 16）。 */
export const VIEW_W = 38.75;

const RAD = Math.PI / 180;

/**
 * 鏡頭姿態。focus＝鏡頭看的地面點（世界座標）；aspect＝畫面寬÷高；zoom＝縮放（>1 拉近，跟舊畫面一樣是「從畫面中心放大」：視野變窄、鏡頭不動）；
 * shake＝震動位移（世界單位，整個鏡頭跟焦點一起平移）。回傳純資料，three.js 與換算都讀它。
 */
export function cameraPose({ focus, aspect, pitch = PITCH, fov = FOV, viewW = VIEW_W, zoom = 1, shake = null }) {
  const tanY0 = Math.tan((fov / 2) * RAD);
  const dist = viewW / (2 * tanY0 * aspect); // 不縮放時焦點那一排剛好 viewW 寬
  const s = Math.sin(pitch * RAD), c = Math.cos(pitch * RAD);
  const sx = shake?.x ?? 0, sy = shake?.y ?? 0;
  const target = [focus.x + sx, 0, focus.y + sy];
  const eye = [target[0], s * dist, target[2] + c * dist];
  return {
    eye, target, pitch, fov, aspect, zoom, dist,
    forward: [0, -s, -c], right: [1, 0, 0], up: [0, c, -s],
    tanY: tanY0 / zoom, tanX: (tanY0 / zoom) * aspect,
  };
}

const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

/**
 * 空中的點（世界 x、高度 h、世界 y）→ 螢幕比例 { nx, ny } 與 depth（沿鏡頭正前方的距離，越小越靠近鏡頭）。
 * 覆蓋層（hd2d/overlay.js）用它把 3D 的點放到畫面上；景物淡出（occlusion.js）用 depth 比前後。
 */
export function pointToScreen(pose, x, h, y) {
  const v = [x - pose.eye[0], h - pose.eye[1], y - pose.eye[2]];
  const z = dot(v, pose.forward);
  const ndcX = dot(v, pose.right) / (z * pose.tanX), ndcY = dot(v, pose.up) / (z * pose.tanY);
  return { nx: (ndcX + 1) / 2, ny: (1 - ndcY) / 2, depth: z };
}

/** 地面點（世界 x, y）→ 螢幕比例 { nx, ny }。 */
export function groundToScreen(pose, x, y) {
  return pointToScreen(pose, x, 0, y);
}

/**
 * 立牌上的點：腳底在地面 (x, y)，沿著立牌往上 up 個世界單位 → 螢幕比例。
 * 立牌後仰的角度＝俯角（面向鏡頭；three_scene.js 的立牌著色器：腳底 + (0, up·cos, −up·sin)），所以這一點跟腳底同一個深度、同一直排。
 */
export function liftToScreen(pose, x, y, up) {
  const a = pose.pitch * RAD;
  return pointToScreen(pose, x, up * Math.cos(a), y - up * Math.sin(a));
}

/** 螢幕比例 { nx, ny } → 那條視線碰到地面的點（世界 x, y）。70° 俯角下整個畫面都看得到地面。 */
export function screenToGround(pose, nx, ny) {
  const ndcX = nx * 2 - 1, ndcY = 1 - ny * 2;
  const { forward: f, right: r, up: u } = pose;
  const d = [0, 1, 2].map((i) => f[i] + r[i] * ndcX * pose.tanX + u[i] * ndcY * pose.tanY);
  const k = -pose.eye[1] / Math.min(d[1], -1e-9); // 視線往下才會碰到地面
  return { x: pose.eye[0] + d[0] * k, y: pose.eye[2] + d[2] * k };
}
