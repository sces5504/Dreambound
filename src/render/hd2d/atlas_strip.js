// 把貼圖集（atlas.js）裡的幾格抄成一張自己的小貼圖：景物的一種東西全部在同一張貼圖上，才能用一個 InstancedMesh 一次畫完（貼圖集可能分好幾頁）。
// 呼叫者：three_scenery.js（景物立牌）、three_clutter.js（地面小物）。進房時抄一次、上傳一次。
// 排法：由左往右一格接一格（中間空 2 像素）；排到 MAX_W 寬就換下一排（#39：一區的景物可能有幾十格，一排會超過顯示卡的貼圖上限）。只有一排時跟 #32 一模一樣。
// 第 0 列是圖的最上面、在貼圖的 v＝0（DataTexture 不翻）：著色器用「1 − 列」或直接用從上往下數的列。

import * as THREE from "../../vendor/three/three.module.min.js";

/** 一排最寬幾個像素（顯示卡至少支援 4096；留一半）。 */
export const MAX_W = 2048;

/** frames＝鍵 → { w, h }；回傳 { tex, rect（鍵 → [u, v, 寬, 高]，0–1，v 從上往下數）, W, H, data }。maxW＝一排最寬幾個像素（測試換排用）。 */
export function stripTexture(frames, atlas, { maxW = MAX_W } = {}) {
  const keys = [...frames.keys()];
  // 先排位置：一排一排
  const at = new Map(), rows = [];
  let row = { y: 0, h: 0, x: 0 };
  for (const key of keys) {
    const f = frames.get(key);
    if (row.x > 0 && row.x + f.w > maxW) { rows.push(row); row = { y: row.y + row.h + 2, h: 0, x: 0 }; }
    at.set(key, { x: row.x, y: row.y });
    row.x += f.w + 2; row.h = Math.max(row.h, f.h);
  }
  rows.push(row);
  const W = Math.max(...rows.map((r) => r.x)), H = rows.at(-1).y + rows.at(-1).h;
  const data = new Uint8Array(W * H * 4), rect = new Map();
  for (const key of keys) {
    const f = atlas.peek(key), page = atlas.pages[f.page], S = atlas.pageSize, { x: ox, y: oy } = at.get(key);
    for (let y = 0; y < f.h; y++) data.set(page.data.subarray(((f.y + y) * S + f.x) * 4, ((f.y + y) * S + f.x + f.w) * 4), ((oy + y) * W + ox) * 4);
    rect.set(key, [ox / W, oy / H, f.w / W, f.h / H]);
  }
  const tex = new THREE.DataTexture(data, W, H, THREE.RGBAFormat);
  tex.magFilter = THREE.NearestFilter; tex.minFilter = THREE.NearestFilter; tex.generateMipmaps = false;
  tex.needsUpdate = true;
  return { tex, rect, W, H, data };
}
