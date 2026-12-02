// 素材清單：以「內容 ID ＋ 事件」綁定顯示用素材（程式繪製器、色盤、pixelfx 特效）。
// 顯示層只透過這裡找素材；換素材＝換清單，模擬結果不變（驗收 5）。
// 找不到素材時，顯示層用替代畫法（地面輪廓、色塊、圓環），仍保留玩法資訊。
//
// asset.type："sprite"（painter＋palette）或 "effect"（pixelfx 名稱＋palette）。
// 區域包（src/content/batches/zone_*.js 的 assets）的綁定接在最後。
import { BATCH_ASSETS } from "./batches/index.js";

export const ASSETS_DEFAULT = {
  schemaVersion: 1,
  assetVersion: 1,
  name: "default",
  bindings: [
    { contentId: "hero.verdedge", event: "sprite", asset: { type: "sprite", painter: "heroStyled", look: "hero.verdedge" } },
    { contentId: "hero.flinttrail", event: "sprite", asset: { type: "sprite", painter: "heroStyled", look: "hero.flinttrail" } },
    { contentId: "hero.rimeforge", event: "sprite", asset: { type: "sprite", painter: "heroStyled", look: "hero.rimeforge" } },
    { contentId: "hero.rivetshade", event: "sprite", asset: { type: "sprite", painter: "heroStyled", look: "hero.rivetshade" } },
    { contentId: "hero.iren", event: "sprite", asset: { type: "sprite", painter: "heroFigure", look: "hero.0001" } },
    { contentId: "hero.leafstitch", event: "sprite", asset: { type: "sprite", painter: "heroStyled", look: "hero.leafstitch" } },
    { contentId: "hero.mosswhisper", event: "sprite", asset: { type: "sprite", painter: "heroStyled", look: "hero.mosswhisper" } },
    { contentId: "skill.leaf_hound_call", event: "sprite", asset: { type: "sprite", painter: "hound", palette: ["#31453C", "#6B8D60", "#B4C493", "#F4DAAC"] } }, // 輕語的葉犬（召喚物）
    { contentId: "skill.little_baam", event: "sprite", asset: { type: "sprite", painter: "littleBaam", palette: ["#6a4a20", "#d8a440", "#ffe08a", "#fffbe0"] } }, // 芒童（召喚物，src/render/sprites/summons.js）
    { contentId: "skill.small_molten_core", event: "sprite", asset: { type: "sprite", painter: "moltenWhelp", palette: ["#2a1716", "#58302a", "#c2502a", "#ff9a3c", "#ffe0a0"] } }, // 熔心龍的幼龍（召喚物）
    { contentId: "skill.moon_pact_leap", event: "sprite", asset: { type: "sprite", painter: "hound", palette: ["#2E3345", "#7A8896", "#C8D4E0", "#F0F6FF"] } }, // 月契狼（召喚物）
    { contentId: "hero.emberanvil", event: "sprite", asset: { type: "sprite", painter: "heroStyled", look: "hero.emberanvil" } },
    { contentId: "hero.cinderloom", event: "sprite", asset: { type: "sprite", painter: "heroStyled", look: "hero.cinderloom" } },
    { contentId: "enemy.bristlefoot", event: "sprite", asset: { type: "sprite", painter: "bristlefoot" } }, // 新造型（forest.js）；葉犬、月契狼留在 hound
    { contentId: "enemy.buttonback", event: "sprite", asset: { type: "sprite", painter: "buttonback" } },
    { contentId: "enemy.mossbladder", event: "sprite", asset: { type: "sprite", painter: "mossbladder" } },
    { contentId: "enemy.burlmaul", event: "sprite", asset: { type: "sprite", painter: "burlmaul" } },
    { contentId: "enemy.slatepincer", event: "sprite", asset: { type: "sprite", painter: "slatepincer" } },
    { contentId: "enemy.riftcrown", event: "sprite", asset: { type: "sprite", painter: "riftcrown" } },
    { contentId: "enemy.hangblade", event: "sprite", asset: { type: "sprite", painter: "hangblade" } },
    { contentId: "enemy.rentsleeve", event: "sprite", asset: { type: "sprite", painter: "rentsleeve" } },
    { contentId: "enemy.hookspear", event: "sprite", asset: { type: "sprite", painter: "hookspear" } },
    { contentId: "enemy.inkeave", event: "sprite", asset: { type: "sprite", painter: "inkeave" } },
    { contentId: "enemy.emberhorn", event: "sprite", asset: { type: "sprite", painter: "emberhorn" } },
    { contentId: "enemy.flintseal", event: "sprite", asset: { type: "sprite", painter: "flintseal" } },
    { contentId: "enemy.foldedge", event: "sprite", asset: { type: "sprite", painter: "foldedge" } },

    { contentId: "hero.verdedge", event: "hit", asset: { type: "effect", effect: "impacts/hit-spark", palette: ["#103c44", "#1f8a8c", "#3fc6c0", "#8ff0e0", "#e8fff4", "#fffbe8", "#ffffff"] } },
    { contentId: "hero.verdedge", event: "crit", asset: { type: "effect", effect: "impacts/crit-hit" } },
    { contentId: "skill.riposte", event: "parry", asset: { type: "effect", effect: "impacts/parry" } },
    { contentId: "enemy.burlmaul", event: "stagger", asset: { type: "effect", effect: "impacts/blunt-hit" } },
    { contentId: "*", event: "spawn", asset: { type: "effect", effect: "spawn/egg-hatch", palette: ["#2a1d12", "#5a4026", "#a57c54", "#e8b983", "#fff0c8"] } },
    { contentId: "*", event: "death", asset: { type: "effect", effect: "spawn/poof", palette: ["#30302a", "#6b6450", "#a89a74", "#e8dcb0"] } },
    { contentId: "*", event: "burn", asset: { type: "effect", effect: "status/burning" } },
    { contentId: "*", event: "stun", asset: { type: "effect", effect: "status/stunned" } },
    { contentId: "room.ember_camp", event: "fire", asset: { type: "effect", effect: "fire/campfire" } },
    { contentId: "room.thorn_court", event: "fire", asset: { type: "effect", effect: "fire/brazier" } },
    { contentId: "*", event: "altar", asset: { type: "effect", effect: "pickups/loot-beam", palette: ["#0e3a40", "#1e7f86", "#4fd1c5", "#a8fff0", "#ffffff"] } },
    ...BATCH_ASSETS,
  ],
};
