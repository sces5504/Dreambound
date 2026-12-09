// 特殊首領房（手做的矩形房間：曙光囚庭 lightJail、噬回燼場 mawden、星軌庭 erebosnight、殼巢 obliviaxNest、無星之庭 polarisStarless）的 HD-2D 場景主題（issue #45），
// 以及共用的 landmarkCards：房間的碰撞障礙（room.rectObstacles，例：光牢稜柱、甲骨肋、星軌碑；樞光庭起點房的多面刻度柱）照舊畫面主題的畫法（theme.props）立成景物立牌——
// 不畫就是「被看不見的東西擋住」。舊畫面的錨點是佔地底邊中點（drawProp），這裡的腳底也是。
//   手做的房間整個矩形都是可走的地板（terrain.js：沒有 grid），障礙站在地板上（模擬的碰撞會擋住角色），所以不經過 placed.js（它跳過站在地板上的物件）。
//   地形（2026-12-09 重做，docs/hd2d/R8_PIVOTLIGHT.md）：沒有補充包資料，照決定 24–26——北、東、西升高（主題色的崖面與台地），南邊往下一層架子塞頂端接近地板的岩塊（3D）。
//   補滿：離地板近的土坡種主題色的岩石（scenery_kit 的 paintRock，色盤＝主題的樹冠色往亮推一點）與少數縮小的地標。
//   光：發光的地標（光牢稜柱淡金、星柱銀白、燼牙暗紅、星軌碑黯紫、殼巢琥珀）帶小光源；霧＝主題的暗色。地形貼圖照預設（主題的地面色）。
// 另外 arenaExitFx：新畫面的出口傳送門（房門與出口的特效 room_fx.js 只處理原版房間；舊畫面在地面上畫自己的光門，所以只給新畫面：區域包 draws 的 hd2d 欄位）。
// 呼叫者：zone_special.js（區域包的 scenes 表、draws）→ ZONE_SCENES → src/render/hd2d/scene_theme.js、hd2d/zone_marks.js；zone_special_primus_scene.js（landmarkCards）。介面見 scene_theme.js 檔頭；筆記 docs/hd2d/E6_PIVOTLIGHT.md（舊做法）、R8_PIVOTLIGHT.md（2026-12-09 重做）。

import { hash2 } from "../pixel.js";
import { fillScenery, SCENERY_LEAN, PIT_SHADE } from "../hd2d/scenery_fill.js";
import { paintRock } from "../sprites/scenery_kit.js";
import { shelfMasses } from "../hd2d/relief_kit.js";
import primus from "./zone_special_primus.js";
import light from "./zone_special_light.js";
import maw from "./zone_special_maw.js";
import erebos from "./zone_special_erebos.js";
import obliviax from "./zone_special_obliviax.js";
import polaris from "./zone_special_polaris.js";

const THEMES = { ...primus.themes, ...light.themes, ...maw.themes, ...erebos.themes, ...obliviax.themes, ...polaris.themes };
const vertex = (ter, x, y) => Math.round((y - ter.y0) / ter.cell) * ter.cols + Math.round((x - ter.x0) / ter.cell);

/**
 * 房間的碰撞障礙 → 景物立牌（畫法＝這間房主題的 theme.props[種類]；沒有畫法的跳過）。lights＝種類 → 光源（選用）。
 * 回傳 { avoid(x, y, half), count }（同 placed.js：補滿時避開）。
 */
export function landmarkCards(ctx, lights = {}) {
  const { room, terrain: ter, atlas, trees, frames, px: PX } = ctx;
  const props = THEMES[room.theme]?.props ?? {}, taken = [];
  let n = 0;
  for (const o of room.rectObstacles ?? []) {
    const paint = props[o.type];
    if (!paint) continue;
    const f = atlas.cell(`land|${room.theme}|${o.type}|${o.w}x${o.h}`, () => paint({ kind: o.type, x: o.x, y: o.y, w: o.w, h: o.h, variant: 0 }));
    frames.set(f.key, { w: f.w, h: f.h, ax: f.ax, ay: f.ay });
    const foot = { x: o.x + o.w / 2, y: o.y + o.h };
    const k = vertex(ter, foot.x, foot.y), pit = !ter.walk[k] && !ter.rise[k];
    taken.push(o);
    trees.push({
      id: `land:${n++}`, kind: o.type, frame: f.key, foot, footH: ter.heightAt(foot.x, foot.y),
      size: { w: f.w / PX, h: f.h / PX }, anchor: { x: f.ax / f.w, y: f.ay / f.h },
      flipX: false, lean: SCENERY_LEAN, fade: 1, shade: pit ? PIT_SHADE : 1, sortY: foot.y,
      ...(lights[o.type] ? { light: lights[o.type] } : {}),
    });
  }
  const avoid = (x, y, half = 0) => taken.some((o) => x >= o.x - half - 0.5 && x <= o.x + o.w + half + 0.5 && y >= o.y - 0.5 && y <= o.y + o.h + 0.5);
  return { avoid, count: n };
}

/** 主題色的岩石色盤：樹冠色（6 階，很暗）往亮推一點（不然在暗的土坡上看不出形狀）。 */
function stonePal(theme) {
  const c = THEMES[theme].canopy.map((h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)]);
  return c.map(([r, g, b], i) => { const k = 1.25 + i * 0.08; return `#${[r, g, b].map((v) => Math.min(255, Math.round(v * k + 6)).toString(16).padStart(2, "0")).join("")}`; });
}

const hex = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
const toHex = (c) => `#${c.map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, "0")).join("")}`;
/**
 * 草叢的顏色（只給新畫面）：主題有 tufts 就照它；沒有的（舊畫面照預設是暮穗林的綠草，在煤黑燼土、星砂地上很突兀）用主題的 grass 三色各做一組暗／中／亮，
 * 陽光下那一組用 litter 的第一色。
 */
function tuftsOf(theme) {
  const T = THEMES[theme];
  if (T.tufts) return T.tufts;
  const set = (h) => { const c = hex(h); return [toHex(c.map((v) => v * 0.7)), h, toHex(c.map((v) => v * 1.45 + 10))]; };
  const lit = hex(T.litter[0]);
  return [set(T.grass[0]), set(T.grass[1]), set(T.grass[2]), [toHex(lit.map((v) => v * 0.45)), toHex(lit.map((v) => v * 0.7)), T.litter[0]]];
}

/**
 * 一位特殊首領的場景主題。theme＝地面主題；about＝給人看的說明（演示頁讀，#62）；lights＝地標種類 → 光源；accent＝岩石裂紋色；fog＝霧；mini＝補滿時偶爾放的縮小地標 { type, w, h }（選用）。
 */
/**
 * 高起來的邊緣（issue #60；2026-12-09 重做，docs/hd2d/R8_PIVOTLIGHT.md）：手做房間沒有補充包資料，照決定 24–26——北、東、西一道崖面升高成台地，
 * 南邊（鏡頭那一側）往下一層架子、塞頂端接近地板的岩塊（shelfMasses）。崖面、岩塊的顏色從主題的岩石色盤來（暗 → 亮），換主題不用改程式。
 */
const ARENA_RELIEF = { lip: 2.4, climb: 2, step: 0.8, drop: 2.2, shelf: 5 };
function arenaRelief(theme) {
  let colors = null;
  const colorsOf = () => colors ??= (() => {
    const pal = stonePal(theme).map(hex);
    return { face: pal.slice(1, 5), rockface: pal.slice(0, 4).map((c) => c.map((v) => v * 1.1)), rock: pal.slice(2, 5) };
  })();
  return (room) => ({ ...ARENA_RELIEF, colors: colorsOf(), stamps: (m) => shelfMasses(m, { step: 2.8, size: [2, 3.8], top: [-0.15, -0.8], density: 0.75, seed: Math.round(room.w * 31 + room.h) }) });
}

function arenaScene(theme, { about, lights, accent, fog, mini = null }) {
  let rocks = null;
  const cells = () => rocks ??= [[40, 32, 0], [56, 40, 1], [28, 24, 2]].map(([w, h, v]) => ({ key: `arena|${theme}|rock|${w}x${h}|${v}`, paint: () => paintRock(w, h, v, { pal: stonePal(theme), accent, outline: "#05050a" }), kind: "rock" }));
  return {
    about,
    plant(ctx) {
      const ter = ctx.terrain;
      const marks = landmarkCards(ctx, lights);
      const near = [...cells(), ...cells()];
      if (mini) { const paint = THEMES[theme].props[mini.type]; near.push({ key: `arena|${theme}|mini|${mini.type}`, paint: () => paint({ kind: mini.type, w: mini.w, h: mini.h, variant: 1 }), kind: mini.type }); }
      fillScenery(ctx, near, { avoid: (x, y, half) => (ter.dist[vertex(ter, x, y)] ?? 0) > 8 || ter.mat?.[vertex(ter, x, y)] === 1 || hash2(Math.round(x * 2), Math.round(y * 2), 467) > 0.5 || marks.avoid(x, y, half), pit: false });
    },
    relief: arenaRelief(theme),
    clutter: { tufts: tuftsOf(theme) },
    light: { fog, dof: { pitNear: 3, pitFar: 10 } }, // 沒有快照房間：特殊首領房不在任何區域的房間池裡（tests/hd2d_scene.mjs 只收房間池的房間）；測試在 tests/hd2d_zone_special_arenas.test.mjs
  };
}

/** 特殊首領房的場景主題（地面主題 → 主題）。 */
export const ARENA_SCENES = {
  lightJail: arenaScene("lightJail", {
    about: {
      title: "曙光囚庭（特殊首領房）",
      text: "手做的矩形石庭：發淡金光的光牢稜柱、淡青的碎晶簇站在地板上；北、東、西是一道石崖升起的台地（種主題色的岩石，偶爾一個縮小的碎晶簇），南邊（鏡頭那一側）往下一層架子、塞頂端接近地板的岩塊。",
      notes: [
        "房間的碰撞障礙照舊畫面的畫法立起來（不畫就是被看不見的東西擋住）。",
        "清房後北邊出口立一個傳送門，畫在出口靠房間那一邊的平地上（北邊的石崖從地板外 1.5 單位開始升高；舊畫面在地面上畫自己的光門）。",
      ],
    },
    lights: { lightJailPrism: { r: 2.4, color: [1, 0.9, 0.62], intensity: 0.45, lift: 1.6 }, lightShardCluster: { r: 2, color: [0.7, 0.9, 1], intensity: 0.3, lift: 0.8 } },
    accent: "#a8915a", fog: { color: [0.08, 0.1, 0.14], max: 0.3, belowMax: 0.85 }, mini: { type: "lightShardCluster", w: 2, h: 1.6 },
  }),
  mawden: arenaScene("mawden", {
    about: {
      title: "噬誓窟（特殊首領房）",
      text: "煤黑燼土上的甲骨肋與發暗紅光的燼牙；北、東、西升起暗紅裂紋的石崖台地，南邊往下一層架子塞岩塊。",
      notes: [
        "草叢用主題的燼土色（舊畫面照預設是綠草）。",
      ],
    },
    lights: { mawFang: { r: 2.2, color: [0.9, 0.3, 0.22], intensity: 0.35, lift: 1 } },
    accent: "#8a1e26", fog: { color: [0.09, 0.06, 0.1], max: 0.3, belowMax: 0.85 },
  }),
  erebosnight: arenaScene("erebosnight", {
    about: {
      title: "無晝星庭（特殊首領房）",
      text: "黯紫的星軌碑發微光、星軌碎片散在土坡上；北、東、西升起帶紫色裂紋的石崖台地，南邊往下一層架子塞岩塊。",
      notes: [
        "土坡上偶爾放一個縮小的星軌碎片。",
        "草叢用主題的顏色（舊畫面照預設是綠草）。",
      ],
    },
    lights: { erebosMonolith: { r: 2.4, color: [0.7, 0.6, 1], intensity: 0.35, lift: 2 } },
    accent: "#4b3a78", fog: { color: [0.07, 0.06, 0.13], max: 0.3, belowMax: 0.85 }, mini: { type: "erebosShard", w: 1.2, h: 2.4 },
  }),
  obliviaxNest: arenaScene("obliviaxNest", {
    about: {
      title: "空殼獵巢（特殊首領房）",
      text: "發琥珀光的空殼與脊骨站在地板上；北、東、西升起青綠裂紋的石崖台地，南邊往下一層架子塞岩塊。",
      notes: [
        "草叢用主題的顏色（舊畫面照預設是綠草）。",
      ],
    },
    lights: { obliviaxHusk: { r: 2.2, color: [1, 0.66, 0.28], intensity: 0.3, lift: 0.8 } },
    accent: "#357068", fog: { color: [0.06, 0.08, 0.08], max: 0.3, belowMax: 0.85 },
  }),
  polarisStarless: arenaScene("polarisStarless", {
    about: {
      title: "無星之徑（特殊首領房）",
      text: "銀白發光的星柱與星碑；北、東、西升起藍灰裂紋的石崖台地，南邊往下一層架子塞岩塊。",
      notes: [
        "草叢用主題的顏色（舊畫面照預設是綠草）。",
      ],
    },
    lights: { polarisStarPillar: { r: 2.6, color: [0.86, 0.9, 1], intensity: 0.4, lift: 2 } },
    accent: "#9aa6c2", fog: { color: [0.06, 0.07, 0.16], max: 0.3, belowMax: 0.85 },
  }),
};

const exits = new WeakMap(); // 房間（world）→ 出口的傳送門實例
/** 傳送門站在觸發區靠房間那一邊往裡多少（單位）：腳底落在地板外那一圈平地上（terrain.js 的 FLAT 1.5 以內）。 */
const EXIT_INSET = 0.4;

/**
 * 新畫面的更新步驟（hd2d/zone_marks.js 呼叫，rc＝特效層的 rc）：特殊首領房（手做的矩形房間）清房、出口開了以後，在出口的觸發區裡（房間北邊的缺口外、靠房間那一邊）立一個傳送門，
 * 同原版房間的出口（room_fx.js）；出口關了收掉。舊畫面不呼叫（它在地面上畫自己的光門）。
 */
export function arenaExitFx(world, rc) {
  const room = world.room;
  if (room.grid || !THEMES[room.theme] || !ARENA_THEMES.has(room.theme) || !room.exitTrigger) return;
  let inst = exits.get(world) ?? null;
  if (world.flags.exitOpen && !inst) {
    const t = room.exitTrigger, y = Math.max(t.y + t.h / 2, t.y + t.h - EXIT_INSET); // 觸發區裡、靠房間那一邊：北邊的地形從地板外 1.5 單位開始升高，觸發區中心會被埋住一半
    inst = rc.fx.spawn("arcane/portal", (t.x + t.w / 2) * 16, y * 16, {}, { layer: "back" });
    if (inst) exits.set(world, inst);
  } else if (!world.flags.exitOpen && inst) { rc.fx.stop(inst); exits.delete(world); }
}
const ARENA_THEMES = new Set(Object.keys(ARENA_SCENES));
