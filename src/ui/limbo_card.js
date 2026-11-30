// 大廳的「靈薄獄」小卡（既視感下面、清醒夢上面）：深度按鈕（不進入／1–6）、這位角色的最深通過紀錄、所選深度的懲罰清單、開局條件。
// 規格 UI_Lobby_Limbo_DepthSelect（1..GetMaxDepths 個按鈕）、UI_LimboDepthIcon（已通過＝金色；說明＝Limbo_Penalty_Depth0..n 累加）、
//   UI_Lobby_SelectedHeroInfo_LimboProgress（選中角色的 completedLimboDepth）。本作全部深度都能選（使用者「全部解鎖」），不做 Locked。
// state.limbo＝選的深度（0／undefined＝不進入；ui.js 的 selectState，換角色重建大廳時保留）。
// 呼叫者：src/ui/screen_lobby.js（卡片）、src/ui/run_badges.js（limboPenaltyLines 給徽章說明）。資料：src/content/limbo.js；規則：src/run/limbo.js。

import { t } from "../content/locale.js";
import { esc, fmt } from "./dom.js";
import { LIMBO, LIMBO_MAX_DEPTH, limboMonsterSpeed } from "../content/limbo.js";
import { DIFFICULTIES } from "../run/difficulty.js";
import { limboStartError, limboDepthState, validLimboDepth } from "../run/limbo.js";

const pct = (v) => Math.round(v * 100);

/** 這個深度的懲罰文字（第 0 行＝靈薄獄難度；之後每一層一行；一般怪物的攻速移速另外一行）。 */
export function limboPenaltyLines(depth) {
  const d = DIFFICULTIES.limbo;
  const lines = [fmt(t("limbo.penalty.0"), { hp: d.hp, power: d.power, armor: d.bossArmor, heal: pct(1 - d.healRaw) })];
  if (depth >= 1) lines.push(fmt(t("limbo.penalty.speed"), { n: limboMonsterSpeed(depth), per: LIMBO.atkMovSpdPerDepth, max: LIMBO.atkMovSpdPerDepthMax }));
  const vals = {
    1: { haste: LIMBO.d1SkillHaste, hunt: pct(LIMBO.d1HuntSpeedAmp) },
    2: { dmg: pct(LIMBO.d2DamageAmp), armor: LIMBO.d2Armor },
    3: { gold: pct(LIMBO.d3GoldPriceAmp), exp: pct(LIMBO.d3ExpReduction), shield: pct(LIMBO.d3ShieldReduction) },
    4: { mirage: pct(LIMBO.d4MirageSkinChance), element: pct(LIMBO.d4ElementalDurationAmp) },
    5: { atk: LIMBO.d5BossAtkSpd, mov: LIMBO.d5BossMovSpd },
    6: { melee: LIMBO.d6DelusionMelee, ranged: LIMBO.d6DelusionRanged },
  };
  for (let i = 1; i <= depth; i++) lines.push(fmt(t(`limbo.penalty.${i}`), vals[i]));
  return lines;
}

/** 角色的紀錄文字（規格 Limbo_DepthCompleted_Description／_None／_All）。 */
export function limboRecordText(heroName, record) {
  if (record >= LIMBO_MAX_DEPTH) return fmt(t("limbo.recordAll"), { hero: heroName, n: LIMBO_MAX_DEPTH });
  if (record <= 0) return fmt(t("limbo.recordNone"), { hero: heroName });
  return fmt(t("limbo.record"), { hero: heroName, n: record });
}

/** 卡片內容 HTML（重畫時整塊換掉）。record：這位角色通過的最深深度。 */
export function limboCardHtml(state, { heroName, record }) {
  const depth = validLimboDepth(state.limbo);
  const btn = (d) => {
    const st = d ? limboDepthState(d, record) : "";
    const title = d ? `${fmt(t("limbo.depth"), { n: d })}（${t(`limbo.${st}`)}）\n${limboPenaltyLines(d).join("\n")}` : t("limbo.off");
    return `<button class="limbo-depth ${d ? st : "off"} ${depth === d ? "selected" : ""}" data-depth="${d}" title="${esc(title)}">${d ? esc(fmt(t("limbo.depthShort"), { n: d })) : esc(t("limbo.off"))}</button>`;
  };
  const err = limboStartError(depth, state.lucid);
  const body = depth ? `
    <div class="limbo-penalties"><div class="lp-head">${esc(fmt(t("limbo.penaltyHead"), { n: depth }))}</div>${limboPenaltyLines(depth).map((l) => `<div>${esc(l)}</div>`).join("")}</div>
    <div class="limbo-need ${err ? "bad" : "ok"}">${esc(err ? fmt(t("limbo.need"), { n: err.need, have: err.have }) : fmt(t("limbo.needOk"), { n: depth }))}</div>` : "";
  return `
    <div class="limbo-depths">${[0, ...Array.from({ length: LIMBO_MAX_DEPTH }, (_, i) => i + 1)].map(btn).join("")}</div>
    <div class="limbo-record">${esc(limboRecordText(heroName, record))}</div>${body}`;
}
