// 繪製器的登錄表：素材清單裡的繪製器名稱 → 繪製器函式（PAINTERS）、哪些是新風格（STYLED：會拿到動畫姿勢）。
// 呼叫者：HD-2D 立牌的格 hd2d/frames.js、敵人姿勢 enemy_pose.js、圖鑑 src/ui/screen_codex.js、demos/visual_styles/、測試。
// 從 1.10 的 draw_world.js 原樣搬出來（HD-2D #31），內容沒變。

import { HERO_LOOKS, paintHeroFigure } from "./sprites/heroes.js";
import { paintStyledHero } from "./sprites/hero_styled.js";
import { paintHero } from "./sprites/characters.js";
import { FOREST_PAINTERS, FOREST_MOVE_KINDS } from "./sprites/forest.js";
import { ZONE_PAINTERS, ZONE_STYLED } from "./zone_packs/index.js";
import { INK_PAINTERS, INK_STYLED } from "./sprites/ink.js";
import { paintLittleBaam, paintMoltenWhelp } from "./sprites/summons.js";
import { paintLeafHound, paintMoonWolf, SUMMON_MOVES } from "./sprites/summons_styled.js";

export const PAINTERS = { hero: paintHero, heroStyled: paintStyledHero, heroFigure: (pose) => paintHeroFigure(pose, HERO_LOOKS[pose.look] ?? HERO_LOOKS["hero.0006"]),
  littleBaam: paintLittleBaam, moltenWhelp: paintMoltenWhelp,
  leafHound: paintLeafHound, moonWolf: paintMoonWolf, // 新風格的召喚物：輕語的葉犬、月契狼（sprites/summons_styled.js）
  ...ZONE_PAINTERS, // 區域包的敵人繪製器（src/render/zone_packs/）
  ...FOREST_PAINTERS, ...INK_PAINTERS }; // 新風格（外觀翻新）的繪製器：暮穗林、靛痕庭的敵人與首領

/**
 * 新風格的繪製器（繪製器名稱 → { moves: 招式 → 動作樣式, phases: 自己的階段分類 }）。有列在這裡的會拿到動畫姿勢（src/render/enemy_anim.js）。
 * 暮穗林在 sprites/forest.js、靛痕庭在 sprites/ink.js，其餘各區由區域包登記（zone_packs/index.js 的 ZONE_STYLED）。
 */
export const STYLED = { ...Object.fromEntries(Object.keys(FOREST_PAINTERS).map((k) => [k, { moves: FOREST_MOVE_KINDS[k] }])), ...INK_STYLED, ...ZONE_STYLED,
  leafHound: { moves: SUMMON_MOVES }, moonWolf: { moves: SUMMON_MOVES } };
