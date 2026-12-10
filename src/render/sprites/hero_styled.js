// 新風格（樣板 A）角色的登錄表：角色 id → 繪製器＋武器。每位角色自己一個檔案（hero_<角色>.js），這裡只負責查表。
// 伊芮沒有新圖，留在舊的人形（heroes.js）。呼叫者：sprite_registry.js（PAINTERS.heroStyled）、hd2d/frames.js（武器）、選角與圖鑑（paintHeroById）、demos/visual_styles/。
// 武器採「混合」（使用者 2026-12-02 決定）：站著、走路時畫在圖裡的手上；出手時（pose.armed＝false）圖裡不畫，畫面另外畫、跟著瞄準方向（hero_weapon.js）。
import { HERO_LOOKS, paintHeroFigure } from "./heroes.js";
import { paintVerdedge } from "./hero_verdedge.js";
import { paintRivetshade } from "./hero_rivetshade.js";
import { paintCinderloom } from "./hero_cinderloom.js";
import { paintFlinttrail } from "./hero_flinttrail.js";
import { paintRimeforge } from "./hero_rimeforge.js";
import { paintLeafstitch } from "./hero_leafstitch.js";
import { paintMosswhisper } from "./hero_mosswhisper.js";
import { paintEmberanvil } from "./hero_emberanvil.js";

/** 鍵＝角色 id。paint＝繪製器；weapon＝出手時用的武器（draw_world.js 的 WEAPONS 鍵）。 */
export const STYLED_HEROES = {
  "hero.verdedge": { paint: paintVerdedge, weapon: "longsword" },
  "hero.flinttrail": { paint: paintFlinttrail, weapon: "rifle" },
  "hero.rimeforge": { paint: paintRimeforge, weapon: "crystalStaff" },
  "hero.rivetshade": { paint: paintRivetshade, weapon: "slimBlade" },
  "hero.leafstitch": { paint: paintLeafstitch, weapon: "book" },
  "hero.mosswhisper": { paint: paintMosswhisper, weapon: "branchStaff" },
  "hero.emberanvil": { paint: paintEmberanvil, weapon: "hammer" },
  "hero.cinderloom": { paint: paintCinderloom, weapon: "star" },
};

/**
 * pose：{ look: 角色 id, facing: "down"｜"up"｜"side", moving, cycle（走路 0..3、待機 0..15，每秒 8 格）, armed }
 *   也可以直接給 state／t（預覽頁用：windup／attack／recover／hit）。
 * 回傳 { buf, ax, ay, top, lights, clipped, hand }。圖一律面向右（側面）；面向左由 draw_world 翻轉。錨點＝腳底。
 */
export function paintStyledHero(pose) {
  const H = STYLED_HEROES[pose.look] ?? STYLED_HEROES["hero.verdedge"];
  return H.paint({ facing: pose.facing, state: pose.state ?? (pose.moving ? "walk" : "idle"), t: pose.t ?? 0, cycle: pose.cycle ?? 0, armed: pose.armed });
}

/** 選角與圖鑑用：依角色定義畫一張圖（有新外觀就用新的，沒有的用舊的人形，例：伊芮）。 */
export function paintHeroById(def, pose) {
  if (STYLED_HEROES[def.id]) return paintStyledHero({ ...pose, look: def.id });
  return paintHeroFigure(pose, HERO_LOOKS[def.sourceRef] ?? HERO_LOOKS["hero.0006"]);
}
