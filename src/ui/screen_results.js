// 結算畫面（勝利或倒下）：時間、房間、擊倒、完美迴避、傷害、最終配裝與夢塵；角色熟練度（規格 RESULTS_AND_MASTERY，src/run/mastery.js）。
// 靈薄獄：顯示這局的深度（規格 UI_InGame_Result_Difficulty 用深度圖示取代難度）與這位角色的最深通過（勝利且更深＝新紀錄）。
import { t } from "../content/locale.js";
import { recordResult } from "../run/mastery.js";
import { loadProfile, saveProfile } from "./star_board.js";
import { el, esc, fmt } from "./dom.js";
import { loadoutStrip } from "./loadout_strip.js";

export function resultsScreen({ content, audio, actions }, run) {
  const r = run.result;
  const win = r.outcome === "victory";
  const secs = Math.round(r.stats.ticks / 60);
  // 熟練度：同一局只記一次（recordResult 用 runId 防重複），存進玩家檔案
  const profile = loadProfile();
  const m = recordResult(profile, run);
  saveProfile(profile);
  const hero = content.get(run.heroId);
  const node = el(`
    <div class="results-screen ${win ? "win" : "lose"}">
      <div class="results-inner panel">
        <h1 class="${win ? "victory" : "defeat"}">${esc(t(win ? "ui.victory" : "ui.defeat"))}</h1>
        ${r.ending ? `<div class="results-ending">${esc(t(`ui.results.ending.${r.ending}`))}</div>` : ""}
        <div class="results-sub">${esc(t(r.ending ? `ui.results.endingSub.${r.ending}` : win ? "ui.results.win" : "ui.results.lose"))}</div>
        ${m.limbo?.depth ? `<div class="results-limbo"><i class="limbo-gem">${m.limbo.depth}</i><b>${esc(t("ui.results.limbo"))} ${esc(fmt(t("ui.results.limboValue"), { n: m.limbo.depth }))}</b><span class="${m.limbo.newRecord ? "new" : ""}">${esc(fmt(t(m.limbo.newRecord ? "ui.results.limboNew" : m.limbo.record ? "ui.results.limboBest" : "ui.results.limboNone"), { n: m.limbo.record }))}</span></div>` : ""}
        <div class="stats">
          <div>${esc(t("ui.results.time"))}<b>${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, "0")}</b></div>
          <div>${esc(t("ui.results.rooms"))}<b>${r.roomsCleared}</b></div>
          <div>${esc(t("ui.results.loop"))}<b>${esc(fmt(t("ui.results.loopValue"), { n: (r.loopIndex ?? run.loopIndex ?? 0) + 1, zone: content.has(run.zoneId) ? t(content.get(run.zoneId).nameKey) : "" }))}</b></div>
          <div>${esc(t("ui.results.kills"))}<b>${r.stats.kills}</b></div>
          <div>${esc(t("ui.results.perfect"))}<b>${r.stats.perfectDodges}</b></div>
          <div>${esc(t("ui.results.dealt"))}<b>${Math.round(r.stats.damageDealt)}</b></div>
          <div>${esc(t("ui.results.taken"))}<b>${Math.round(r.stats.damageTaken)}</b></div>
        </div>
        <div class="results-mastery"><div class="rm-head"><b>${esc(t(hero.nameKey))}</b>${esc(t("ui.mastery"))} ${m.level}${m.ups ? ` <span class="up">▲ ${m.ups}</span>` : ""}<span class="rm-pts">+${m.points} ${esc(t("ui.mastery.points"))}</span></div>
          <div class="rm-bar"><div style="width:${Math.min(100, (m.current / m.need) * 100).toFixed(1)}%"></div></div>
          <div class="rm-foot">${m.current} / ${m.need}・${esc(t("ui.mastery.record"))} ${m.wins} / ${m.runs}</div></div>
        <div class="results-loadout">${loadoutStrip(content, r.equipment)}<span class="dust"><i></i>${r.dust} ${esc(t("ui.dust"))}</span></div>
        <div class="results-actions"><button class="btn primary" data-a="again">${esc(t("ui.again"))}</button><button class="btn" data-a="title">${esc(t("ui.backToTitle"))}</button></div>
      </div>
    </div>`);
  node.querySelector('[data-a="again"]').onclick = () => { audio.ui("click"); actions.toSelect(); };
  node.querySelector('[data-a="title"]').onclick = () => { audio.ui("click"); actions.toTitle(); }; // 回主畫面（使用者 2026-11-30）
  return node;
}
