// 區域包：寂鐘原（Zone_Despair，tier 3）的畫面——敵人繪製器（painters，素材清單的 painter 名稱）與地面主題（themes，房間 params.theme）。
// 主題 despair：乾灰泥與露出的石片、灰粉色塊的路面，低矮碎牆圍出外緣（色盤 zone_briefs.json zone.0007：#292836 #4E4657 #8A7379 #D3AE9D）。
//   樹冠換成「碎牆與灰堆」（邊界前景）與房內枯樹的光禿枝枒；撒點的樹／石畫成焦黑枯樹與灰石；
//   自創地標：無舌巨鐘（首領房）、歪斜小鐘架（起點）、低矮碎牆、商人白布旗、碎鐘片、鐘柱。
// 敵人繪製器在 zone_despair_sprites.js。規則見 docs/ZONE_PACK_GUIDE.md。

// 色盤與場景物件的畫法在 zone_despair_props.js；HD-2D 的場景主題（scenes）在 zone_despair_scene.js。

import { paintDisplacer, paintDreadBug, paintFly, paintRat, paintArtillery, paintSpawner, paintPillar, paintEgg, paintAzurak, DESPAIR_STYLED } from "./zone_despair_sprites.js";
import { paintGreatBell, paintBellFrame, paintBrokenWall, paintBanner, paintBellShard, paintBellPost, paintDeadTrunk, paintAshRock, paintDespairCanopy } from "./zone_despair_props.js";
import { DESPAIR_SCENE } from "./zone_despair_scene.js";

export default {
  painters: {
    despairDisplacer: paintDisplacer, despairDreadBug: paintDreadBug, despairFly: paintFly, despairRat: paintRat, despairArtillery: paintArtillery,
    despairSpawner: paintSpawner, despairPillar: paintPillar, despairEgg: paintEgg, despairAzurak: paintAzurak,
  },
  scenes: { despair: DESPAIR_SCENE }, // HD-2D 的場景主題（issue #44）
  styled: DESPAIR_STYLED, // 新風格（外觀翻新）：這幾個繪製器會拿到動畫姿勢
  themes: {
    despair: {
      floor: ["#141319", "#1b1a22", "#22202b", "#292836", "#322f3e"], // 牆外與空洞：清楚的深色暗底
      dirt: ["#3a3644", "#463f50", "#4e4657", "#6a5d6a", "#8a7379"], // 乾灰泥 → 灰粉色路面
      litter: ["#8a7379", "#b0908a", "#d3ae9d", "#5e5562"], // 灰屑、鐘片碎粒
      grass: ["#3a3644", "#433d4c", "#302d39"], // 枯草斑
      tufts: [["#3a3440", "#544a54", "#7a6a6e"], ["#40383f", "#5e5058", "#86747a"], ["#332e38", "#4a4250", "#665a64"], ["#5a4c50", "#86707a", "#b8a09a"]], // 草叢＝灰紫枯草（主線補）
      flowers: ["#d3ae9d", "#e8d6cc", "#a89090"], // 灰白的小花
      tiles: false,
      paintCanopy: paintDespairCanopy,
      ambient: "rgb(72,64,82)", ambientBoss: "rgb(62,54,70)", // 偏冷的灰紫環境光
      // 環境（主線補）：灰白塵點、緩慢落灰、沒有光柱；光池偏灰粉；沒有發光菇
      motes: { colors: [[211, 174, 157], [200, 190, 200]], density: 0.5 },
      falling: ["#8a7379", "#d3ae9d", "#5e5562"], fallSpeed: 0.4, fallCount: 9, rays: false,
      sun: { color: [0.85, 0.68, 0.66], intensity: 0.7 }, glow: null,
      props: {
        despairBell: paintGreatBell, despairBellFrame: paintBellFrame, despairWall: paintBrokenWall, despairBanner: paintBanner,
        despairShard: paintBellShard, despairPost: paintBellPost, tree: paintDeadTrunk, bigTree: paintDeadTrunk, rock: paintAshRock,
        ruinWall: paintBrokenWall, ruinPillar: paintBellPost,
      },
    },
  },
};
