// 把貼圖集（atlas.js）裡的幾格抄到一張自己的小貼圖（橫排）：景物的一種東西全部在同一張貼圖上，才能用一個 InstancedMesh 一次畫完（貼圖集可能分好幾頁）。
// 呼叫者：three_scenery.js（樹）、three_clutter.js（草叢）。進房時抄一次、上傳一次。
// 第 0 列是圖的最上面、在貼圖的 v＝0（DataTexture 不翻）：著色器用「1 − 列」或直接用從上往下數的列。

import * as THREE from "../../vendor/three/three.module.min.js";

/** frames＝鍵 → { w, h }；回傳 { tex, rect（鍵 → [u, 0, 寬, 高]，0–1）, W, H }。 */
export function stripTexture(frames, atlas) {
  const keys = [...frames.keys()];
  const W = keys.reduce((s, k) => s + frames.get(k).w + 2, 0), H = Math.max(...keys.map((k) => frames.get(k).h));
  const data = new Uint8Array(W * H * 4), rect = new Map();
  let ox = 0;
  for (const key of keys) {
    const f = atlas.peek(key), page = atlas.pages[f.page], S = atlas.pageSize;
    for (let y = 0; y < f.h; y++) data.set(page.data.subarray(((f.y + y) * S + f.x) * 4, ((f.y + y) * S + f.x + f.w) * 4), (y * W + ox) * 4);
    rect.set(key, [ox / W, 0, f.w / W, f.h / H]);
    ox += f.w + 2;
  }
  const tex = new THREE.DataTexture(data, W, H, THREE.RGBAFormat);
  tex.magFilter = THREE.NearestFilter; tex.minFilter = THREE.NearestFilter; tex.generateMipmaps = false;
  tex.needsUpdate = true;
  return { tex, rect, W, H };
}
