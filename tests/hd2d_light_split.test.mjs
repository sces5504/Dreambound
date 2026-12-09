// HD-2D 的「受光的顏色」與「自發光」分開（issue #51）：跟 1.10 一樣——特效的顏色那一半受光（乘光照圖），光那一半另外畫進自發光、
// 合成時加上去，泛光只取自發光＋真的很亮的地方。之前新畫面把特效的光那一半也當成「不受光」：底下的地面、英雄跟著不受光再整片泛光，
// 每次打到敵人都是一大圈亮光、女武神 R 把英雄蓋成一團白（docs/hd2d/F1_LIGHTING.md）。
// 1. 特效網格（fx_mesh.js）：光那一半在自發光那一層（three_post.js EMISSIVE_LAYER），顏色那一半在一般那一層、一般混色。
// 2. 合成與泛光的算法（post_desc.js 的 composePixel、bloomSource；著色器照同一個算法）：數字照 1.10 的 src/render/post.js。

import * as THREE from "../src/vendor/three/three.module.min.js";
import { createFxMeshes } from "../src/render/hd2d/fx_mesh.js";
import { EMISSIVE_LAYER } from "../src/render/hd2d/three_post.js";
import { composePixel, bloomSource, LOOK } from "../src/render/hd2d/post_desc.js";

const near = (t, a, b, msg) => t.ok(a.every((v, i) => Math.abs(v - b[i]) < 1e-4), `${msg}：${JSON.stringify(a)} ≠ ${JSON.stringify(b)}`);

export default {
  "特效的光那一半畫進自發光那一層、顏色那一半受光": async (t) => {
    const scene = new THREE.Scene();
    createFxMeshes({ renderer: {}, scene });
    const meshes = scene.children;
    t.eq(meshes.length, 4, "貼地、立起來各兩個網格");
    const glow = meshes.filter((m) => m.material.blending === THREE.AdditiveBlending);
    const color = meshes.filter((m) => m.material.blending === THREE.NormalBlending);
    t.eq(glow.length, 2, "光那一半＝加亮混色");
    t.eq(color.length, 2, "顏色那一半＝一般混色（受光）");
    const emissive = new THREE.Layers(); emissive.set(EMISSIVE_LAYER);
    const normal = new THREE.Layers();
    for (const m of glow) { t.ok(m.layers.test(emissive), "光那一半在自發光那一層"); t.ok(!m.layers.test(normal), "光那一半不在一般那一層（不會畫進受光的畫面）"); }
    for (const m of color) { t.ok(m.layers.test(normal), "顏色那一半在一般那一層"); t.ok(!m.layers.test(emissive), "顏色那一半不畫進自發光"); }
  },

  "合成：受光的顏色 × 光＋自發光（1.10 的 s × l ＋ e）": async (t) => {
    // 光照圖 0.5（原色）→ 1.10 的柔性上限：0.5 × 3.2 ÷ 1.6 ＝ 1 倍
    near(t, composePixel([0.4, 0.3, 0.2], [0.5, 0.5, 0.5], [0, 0, 0]), [0.4, 0.3, 0.2], "光 0.5＝原色");
    // 暮色環境光 rgb(66,74,92) 大約 0.26：0.26 × 3.2 ÷ 1.312 ＝ 0.634 倍；自發光直接加、不乘光
    near(t, composePixel([0.5, 0.5, 0.5], [0.26, 0.26, 0.26], [0.3, 0.2, 0.1]), [0.617, 0.517, 0.417], "環境光壓暗顏色、自發光照加");
    // 光照圖疊很多光也只到上限 1：1 × 3.2 ÷ 2.2 ＝ 1.4545 倍
    near(t, composePixel([0.5, 0.5, 0.5], [3, 3, 3], [0, 0, 0]), [0.72727, 0.72727, 0.72727], "光照圖上限 1");
  },

  "泛光只取自發光與真的很亮的地方（1.10 的 BRIGHT）": async (t) => {
    t.eq(LOOK.bloomThreshold, 0.72, "門檻同 1.10");
    // 被光照亮的英雄（不亮、沒有自發光）：不泛光——之前會把整個英雄當成「不受光」拿去泛光
    near(t, bloomSource([0.55, 0.5, 0.45], [0, 0, 0]), [0, 0, 0], "普通亮度、沒有自發光＝不泛光");
    // 自發光 × 0.75（同 1.10 的 e × 0.75）
    near(t, bloomSource([0.3, 0.3, 0.3], [0.4, 0.2, 0]), [0.3, 0.15, 0], "自發光 × 0.75");
    // 很亮的地方（亮度 ≥ 門檻＋0.35）× 0.45
    near(t, bloomSource([1.2, 1.2, 1.2], [0, 0, 0]), [0.54, 0.54, 0.54], "很亮的地方 × 0.45");
  },
};
