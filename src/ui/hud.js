// 房間中的 HUD：生命、技能列（迴避＋Q/W/E/R 四個可替換槽，每槽下 3 個精華插槽＋被動）、夢塵、
// 首領血條、波次、互動提示（地上物品說明卡、祭壇、營火）、手上物品提示。
// 只讀 session；圖示與說明卡來自 item_view.js；按鍵名稱來自 input.js 的 KEY_LABELS。
// 技能圖示的提示：可以「再按」的記憶（recast 期間）發亮並顯示「再按」與剩餘時間；精華觸發時該插槽圖示閃一下；
// 持續性／被動記憶的效果觸發（不是玩家剛按下的那次）時技能圖示閃一下。
// 呼叫者：src/ui/ui.js（每幀 update）、src/main.js（handleEvents：本 tick 的模擬事件）。

import { t } from "../content/locale.js";
import { editShrineCost } from "../run/room_props.js";
import { KEY_LABELS } from "../input/input.js";
import { ACTIVE_SLOTS, dustValue, findGem, sellValue } from "../run/run.js";
import { destinyCost } from "../run/room_props.js";
import { el, esc, fmt } from "./dom.js";
import { iconImg, itemCard } from "./item_view.js";
import { expToNext } from "../sim/progression.js";
import { SKILL_HANDLERS } from "../sim/skills/index.js";
import { nearExit } from "../sim/room_sections.js";

export function createHud({ content }) {
  const root = document.getElementById("hud");
  let els = null;
  let equipKey = "", promptKey = "", heldKey = "";
  const recastSeen = {}; // slot → recast 開始的 tick（算剩餘比例）
  const lastUse = {}; // slot → 玩家上次施放的 tick（冷卻開始或充能減少）
  const lastCd = {};
  const lastFlash = {}; // slot → 上次閃的 tick（節流） // slot → { until, charges }（偵測「剛施放」）
  let lastRun = null;
  let procKinds = null; // essence.proc 的 kind → 精華 id 集合（精華資料 fx.procKind）

  /** 讓節點閃一下（重新觸發 CSS 動畫）。 */
  function blink(node, cls = "proc") {
    if (!node) return;
    node.classList.remove(cls);
    void node.offsetWidth;
    node.classList.add(cls);
  }

  /** 本 tick 的模擬事件：精華觸發 → 插槽閃；技能效果在玩家按下之外的時間發生（持續性、被動）→ 技能圖示閃。 */
  function handleEvents(events, w) {
    if (!els || !w?.hero) return;
    const hero = w.hero;
    for (const ev of events) {
      if (ev.kind === "essence.proc") {
        if (!procKinds) {
          procKinds = new Map();
          for (const d of content.all("essence")) if (d.fx?.procKind) procKinds.set(d.fx.procKind, [...(procKinds.get(d.fx.procKind) ?? []), d.id]);
        }
        const ids = procKinds.get(ev.subKind) ?? [];
        for (const slot of ACTIVE_SLOTS) {
          (lastRun?.equipment.gems[slot] ?? []).forEach((g, i) => { if (g && ids.includes(g.id)) blink(els.sockets[slot][i]); });
        }
      } else if (ev.kind === "skill.fx" || (ev.kind === "hit" && ev.slot && ev.targetTeam !== "hero" && !ev.dot)) {
        // 技能特效事件（依 skillId）或技能造成的命中（依 slot）：持續性／被動記憶在玩家按下之外觸發 → 圖示閃（每槽 0.4 秒最多一次）
        for (const [slot, s] of Object.entries(hero.skills)) {
          if (!s || !els.sk[slot] || (ev.kind === "skill.fx" ? s.id !== ev.skillId : slot !== ev.slot)) continue;
          if (hero.action?.slot === slot || w.tick - (lastUse[slot] ?? -1e9) < 20 || w.tick - (lastFlash[slot] ?? -1e9) < 24) continue; // 玩家剛按下的那次不算
          lastFlash[slot] = w.tick;
          blink(els.sk[slot]);
        }
      }
    }
  }

  function build() {
    const slotCol = (s) => `
      <div class="slot-col" data-s="${s}">
        <div class="sk" data-s="${s}"><span class="art"></span><div class="cd"></div><span class="cdtext"></span><div class="pips"></div><span class="recast-tag">${esc(t("ui.recast"))}</span><div class="recast-bar"></div><span class="key">${esc(KEY_LABELS[s])}</span></div>
        <div class="sockets">${[0, 1, 2].map((i) => `<i class="socket" data-i="${i}"></i>`).join("")}</div>
      </div>`;
    root.innerHTML = "";
    root.appendChild(el(`
      <div class="hud-layer">
        <div class="hud-top-left"><div class="room"></div><div class="wave"></div></div>
        <div class="boss-bar hidden"><div class="name"></div><div class="title"></div><div class="bar"><div class="lag"></div><div class="fill"></div></div></div>
        <div class="hud-prompt hidden"></div>
        <div class="hud-held hidden"></div>
        <div class="hud-bottom">
          <div class="hp-wrap"><div class="hud-status"></div><div class="hp-label"><span><span class="lv"></span><span class="hero-name"></span></span><span class="hpnum"></span></div><div class="hp-bar"><div class="lag"></div><div class="fill"></div><div class="shield"></div><div class="ticks"></div></div><div class="exp-bar"><div class="fill"></div></div></div>
          <div class="skillbar">
            <div class="slot-col fixed"><div class="sk small" data-s="movement"><span class="art"></span><div class="cd"></div><div class="pips"></div><span class="key">${esc(KEY_LABELS.dodge)}</span></div></div>
            ${ACTIVE_SLOTS.map(slotCol).join("")}
            <div class="slot-col fixed"><div class="sk small passive" data-s="identity"><span class="art"></span><span class="key">${esc(t("ui.passive"))}</span></div></div>
          </div>
        </div>
        <div class="hud-dust"><span class="gold-i"></span><span class="g">0</span><small>${esc(t("ui.gold"))}</small><i></i><span class="n">0</span><small>${esc(t("ui.dust"))}</small></div>
        <div class="hud-edit-hint"><span class="kbd">${esc(KEY_LABELS.edit)}</span>${esc(t("ui.edit"))}</div>
      </div>`));
    const q = (s) => root.querySelector(s);
    els = {
      room: q(".room"), wave: q(".wave"), boss: q(".boss-bar"), bossName: q(".boss-bar .name"), bossTitle: q(".boss-bar .title"),
      bossFill: q(".boss-bar .fill"), bossLag: q(".boss-bar .lag"), prompt: q(".hud-prompt"), held: q(".hud-held"),
      heroName: q(".hero-name"), hpnum: q(".hpnum"), hpFill: q(".hp-bar .fill"), hpLag: q(".hp-bar .lag"), hpShield: q(".hp-bar .shield"),
      sk: Object.fromEntries([...root.querySelectorAll(".sk")].map((n) => [n.dataset.s, n])),
      sockets: Object.fromEntries([...root.querySelectorAll(".slot-col[data-s]")].map((n) => [n.dataset.s, [...n.querySelectorAll(".socket")]])),
      dust: q(".hud-dust .n"), gold: q(".hud-dust .g"), lv: q(".lv"), expFill: q(".exp-bar .fill"), status: q(".hud-status"),
    };
    equipKey = promptKey = heldKey = "";
  }

  /** 技能圖示與精華插槽（配裝變了才重畫）。 */
  function paintEquipment(run, hero) {
    const key = JSON.stringify(run.equipment) + hero.contentId;
    if (key === equipKey) return;
    equipKey = key;
    els.heroName.textContent = t(content.get(hero.contentId).nameKey);
    for (const [slot, node] of Object.entries(els.sk)) {
      const skill = hero.skills[slot];
      node.querySelector(".art").innerHTML = iconImg(skill?.def ?? null);
      delete node.dataset.form; // 有型態的圖示在 paintCooldowns 依目前型態重畫
      node.classList.toggle("empty", !skill);
    }
    for (const slot of ACTIVE_SLOTS) {
      run.equipment.gems[slot].forEach((g, i) => {
        const n = els.sockets[slot][i];
        n.innerHTML = g ? iconImg(content.get(g.id), "gem-icon") : "";
        n.className = `socket ${g ? "filled r-" + (content.get(g.id).rarity ?? "common") : ""}`;
      });
    }
  }

  function paintCooldowns(w, hero) {
    for (const [slot, node] of Object.entries(els.sk)) {
      const s = hero.skills[slot];
      if (!s || slot === "identity") continue;
      if (s.def.iconForms) { // 有型態的記憶（交鋒）：圖示跟著目前型態換，換的時候閃一下
        const form = s.state?.form ?? Object.keys(s.def.iconForms)[0];
        if (node.dataset.form !== form) {
          const first = node.dataset.form === undefined;
          node.dataset.form = form;
          node.querySelector(".art").innerHTML = iconImg({ ...s.def, icon: s.def.iconForms[form] ?? s.def.icon });
          if (!first) blink(node);
        }
      }
      const cd = node.querySelector(".cd"), txt = node.querySelector(".cdtext"), pips = node.querySelector(".pips");
      const multi = s.maxCharges > 1;
      if (pips) {
        const want = multi ? s.maxCharges : 0;
        if (pips.childElementCount !== want) pips.innerHTML = "<i></i>".repeat(want);
        [...pips.children].forEach((p, i) => p.classList.toggle("on", i < s.charges));
      }
      let left = Math.max(0, s.cooldownUntil - w.tick), total = Math.max(1, s.cooldownTotal ?? 1);
      if (multi && s.charges > 0) left = 0; // 還有充能就能放
      if (multi && s.charges === 0 && s.rechargeAt) { left = Math.max(0, s.rechargeAt - w.tick); total = Math.max(left, s.cooldownTotal ?? 1); }
      node.style.setProperty("--p", Math.min(1, left / total).toFixed(3));
      // 充能沒滿、還有剩：背景補充的倒數用小字顯示（不蓋暗色；斷風進這類「一次補滿」的也看得出什麼時候全回來）
      const refill = multi && s.charges > 0 && s.charges < s.maxCharges && s.rechargeAt ? Math.max(0, s.rechargeAt - w.tick) : 0;
      const shown = left || refill;
      if (txt) txt.textContent = shown > 0 ? (shown / 60 >= 1 ? Math.ceil(shown / 60) : (shown / 60).toFixed(1)) : "";
      node.classList.toggle("cooling", left > 0);
      node.classList.toggle("refilling", !left && refill > 0);
      node.classList.toggle("active", !!(s.state?.activeUntil > w.tick || hero.action?.slot === slot));
      // 剛施放：冷卻開始或充能變少
      const prev = lastCd[slot];
      if (prev && (s.cooldownUntil > prev.until + 1 || s.charges < prev.charges)) lastUse[slot] = w.tick;
      lastCd[slot] = { until: s.cooldownUntil, charges: s.charges };
      // 可以再按（迴刃停止、蓄力放出、引爆…：處理器有 recast 且 state.recastUntil 未到）
      const recast = !!(SKILL_HANDLERS[s.def.behavior]?.recast && s.state?.recastUntil > w.tick);
      if (recast && recastSeen[slot] === undefined) recastSeen[slot] = w.tick;
      if (!recast) delete recastSeen[slot];
      node.classList.toggle("recast", recast);
      if (recast) {
        const total = Math.max(1, s.state.recastUntil - recastSeen[slot]);
        node.style.setProperty("--rp", Math.min(1, (s.state.recastUntil - w.tick) / total).toFixed(3));
      }
    }
  }

  /** 選項珠的文字（混沌祭壇、腐化混沌、憎恨強度、墜星的被動）。 */
  function choiceText(prop) {
    const o = prop.option;
    if (prop.source === "hatred") return t(`rmm.hatred.${o.strength}`);
    if (prop.source === "identity") return fmt(t("rmm.identity"), { name: t(content.get(o.id).nameKey) });
    return fmt(t(`rmm.${prop.source}.${o.type}`), { n: o.n, pct: `${Math.round(o.n * 100)}%` });
  }
  const MORE_PROMPTS = {
    choice: (p) => fmt(t("ui.prompt.rmm.choice"), { text: choiceText(p) }),
    locked: () => t("ui.prompt.rmm.locked"),
    pot: () => t("ui.prompt.rmm.pot"),
    disintegration: (p) => { const q = content.get("roommod.spawn_disintegration").params; return fmt(t("ui.prompt.rmm.disintegration"), { n: Math.min(q.hpCostMax, q.hpCostBase + p.uses * q.hpCostPerUse), m: q.maxUses - p.uses }); },
    stash: () => t("ui.prompt.rmm.stash"),
    destiny: (p) => (p.offer ? fmt(t("ui.prompt.rmm.destiny"), { name: t(content.get(p.offer).nameKey), n: destinyCost(content, p) }) : fmt(t("ui.prompt.rmm.destinyEmpty"), { n: destinyCost(content, p) })),
    maw: (p, run) => { const q = content.get("roommod.maw_of_doom").params; return fmt(t("ui.prompt.rmm.maw"), { n: editShrineCost(content, p, null, run), // 含星座折扣
      p: Math.round(Math.min(q.destroyPerUse * p.uses, q.destroyMax) * 100) }); },
    ascension: (p) => fmt(t("ui.prompt.rmm.ascension"), { m: content.get("roommod.spawn_ascension").params.maxUses - p.uses }),
    strayMemory: () => t("ui.prompt.rmm.strayMemory"),
    hatred: () => t("roommod.spawn_hatred.name"),
    fallenStar: () => t("roommod.fallen_star.name"),
    hatredReward: () => t("ui.prompt.rmm.hatredReward"),
  };

  function paintPrompt(session) {
    const w = session.world, run = session.run;
    const near = session.nearby();
    let key = "none", html = "";
    if (near?.kind === "item") {
      const item = near.item;
      const merge = item.kind === "essence" && findGem(run, item.id);
      const gem = merge ? run.equipment.gems[merge.slot][merge.index] : null;
      const extra = merge ? fmt(t("ui.prompt.merge"), { a: gem.quality, b: Math.max(gem.quality + item.quality, Math.max(gem.quality, item.quality) + 1) }) : "";
      key = `item${item.uid}${run.held?.uid ?? ""}`;
      html = `${itemCard(content, item, esc(extra))}
        <div class="prompt-keys"><span><span class="kbd">${KEY_LABELS.interact}</span>${esc(t(run.held ? "ui.prompt.swapHeld" : "ui.prompt.pickup"))}</span>
        <span><span class="kbd">${KEY_LABELS.dismantle}</span>${esc(fmt(t("ui.prompt.dismantle"), { n: dustValue(content, item) }))}</span></div>`;
    } else if (near?.kind === "buy") {
      const g = near.goods;
      key = `buy${g.uid}${(run.gold ?? 0) >= g.price}`;
      html = `${itemCard(content, g)}<div class="prompt-keys"><span><span class="kbd">${KEY_LABELS.interact}</span>${esc(fmt(t("ui.prompt.buy"), { n: g.price }))}</span>${(run.gold ?? 0) < g.price ? `<span class="warn">${esc(t("ui.toast.noGold"))}</span>` : ""}</div>`;
    } else if (near?.kind === "merchant") {
      key = `merchant${run.platinum ?? 0}`;
      html = `<div class="prompt-line"><span class="kbd">${KEY_LABELS.edit}</span>${esc(fmt(t("ui.prompt.merchant"), { k: KEY_LABELS.edit }))}</div>`;
      if ((run.platinum ?? 0) > 0) html += `<div class="prompt-line"><span class="kbd">${KEY_LABELS.interact}</span>${esc(fmt(t("ui.prompt.refreshShop"), { n: run.platinum }))}</div>`; // 白金幣刷新貨架（星座，stars_more）
    } else if (near?.kind === "sell") {
      key = `sell${run.held?.uid}`;
      html = `<div class="prompt-line"><span class="kbd">${KEY_LABELS.interact}</span>${esc(fmt(t("ui.prompt.sell"), { n: sellValue(content, run.held) }))}</div>`;
    } else if (near?.kind === "guidance") {
      key = `guid${near.prop.index}${(run.gold ?? 0) >= near.prop.cost}`;
      html = `<div class="prompt-line"><span class="kbd">${KEY_LABELS.interact}</span>${esc(fmt(t("ui.prompt.guidance"), { n: near.prop.cost }))}${(run.gold ?? 0) < near.prop.cost ? ` <span class="warn">${esc(t("ui.toast.noGold"))}</span>` : ""}</div>`;
    } else if (near?.kind === "cat") {
      key = `cat${near.prop.used}`;
      html = `<div class="prompt-line"><span class="kbd">${KEY_LABELS.interact}</span>${esc(t(near.prop.used ? "ui.prompt.catDone" : "ui.prompt.cat"))}</div>`;
    } else if (near?.kind === "anitya" || near?.kind === "smallSoul") {
      key = `${near.kind}${near.prop.index}`;
      const text = near.kind === "anitya" ? fmt(t("ui.prompt.anitya"), { n: run.anityaPrayers ?? 0, m: content.get("roommod.anitya").params.prayersForChallenge }) : t("ui.prompt.smallSoul");
      html = `<div class="prompt-line"><span class="kbd">${KEY_LABELS.interact}</span>${esc(text)}</div>`;
    } else if (near && MORE_PROMPTS[near.kind]) {
      // 批次 roommods_more 的祭壇（src/run/room_props.js）
      const text = MORE_PROMPTS[near.kind](near.prop, run);
      key = `rmm${near.kind}${near.prop.index}${text}`;
      html = `<div class="prompt-line"><span class="kbd">${near.kind === "maw" || near.kind === "ascension" ? KEY_LABELS.edit : KEY_LABELS.interact}</span>${esc(text)}</div>`;
    } else if (near?.kind === "well") {
      key = "well";
      html = `<div class="prompt-line"><span class="kbd">${KEY_LABELS.edit}</span>${esc(t("ui.prompt.well"))}</div>`;
    } else if (near?.kind === "shrine") {
      key = `shrine${w.loot.shrine.type}`;
      html = `<div class="prompt-line"><span class="kbd">${KEY_LABELS.interact}</span>${esc(t(`ui.prompt.shrine.${w.loot.shrine.type}`))}</div>`;
    } else if (near?.kind === "node") {
      key = `node${w.nodeType}`;
      html = `<div class="prompt-line"><span class="kbd">${KEY_LABELS.interact}</span>${esc(t(w.nodeType === "rest" ? "ui.prompt.rest" : "ui.prompt.event"))}</div>`;
    } else if (near?.kind === "dreamRift") { // 「初始之夢」裂隙（樞光庭入口，src/run/session.js；再按一次確認）
      key = `dreamRift${near.confirm}`;
      html = `<div class="prompt-line"><span class="kbd">${KEY_LABELS.interact}</span>${esc(t(near.confirm ? "ui.prompt.dreamRiftConfirm" : "ui.prompt.dreamRift"))}</div>`;
    } else if (w && nearExit(w)) { // 原版房間：出口要按 F（src/sim/room_sections.js）
      key = "exit";
      html = `<div class="prompt-line"><span class="kbd">${KEY_LABELS.interact}</span>${esc(t("ui.exitPrompt"))}</div>`;
    }
    if (key === promptKey) return;
    promptKey = key;
    els.prompt.classList.toggle("hidden", key === "none");
    els.prompt.innerHTML = html;
  }

  /** 幻膚給的狀態（src/sim/mirage_skin.js）：迷惘 n%、封語（Q/W/E/R 變暗）。 */
  let statusKey = "";
  function paintStatus(w, h) {
    const d = h.statuses.delusional, sil = h.statuses.silenced;
    const secs = (s) => Math.max(0, (s.until - w.tick) / 60).toFixed(1);
    const key = `${d ? d.stacks + secs(d) : ""}|${sil ? secs(sil) : ""}`;
    if (key === statusKey) return;
    statusKey = key;
    els.status.innerHTML = [d ? `<span class="st delusional">${esc(fmt(t("mirage.status.delusional"), { n: d.stacks }))} ${secs(d)}s</span>` : "", sil ? `<span class="st silenced">${esc(t("mirage.status.silenced"))} ${secs(sil)}s</span>` : ""].join("");
    for (const s of ACTIVE_SLOTS) els.sk[s]?.classList.toggle("silenced", !!sil);
  }

  function paintHeld(run) {
    const key = run.held ? `${run.held.uid}` : "";
    if (key === heldKey) return;
    heldKey = key;
    els.held.classList.toggle("hidden", !run.held);
    if (!run.held) { els.held.innerHTML = ""; return; }
    const hint = t(run.held.kind === "skill" ? "ui.held.skillHint" : "ui.held.essenceHint");
    els.held.innerHTML = `<div class="held-title">${esc(t("ui.held"))}</div>${itemCard(content, run.held, esc(hint))}
      <div class="prompt-keys">${ACTIVE_SLOTS.map((s) => `<span class="kbd">${KEY_LABELS[s]}</span>`).join("")}<span>${esc(t("ui.held.place"))}</span>
      <span><span class="kbd">${KEY_LABELS.interact}</span>${esc(t("ui.held.drop"))}</span><span><span class="kbd">${KEY_LABELS.dismantle}</span>${esc(t("ui.held.dismantle"))}</span></div>`;
  }

  function update(session, visible) {
    if (!visible || !session.world) { root.style.display = "none"; return; }
    if (!els) build();
    root.style.display = "";
    const w = session.world, h = w.hero, run = session.run;
    root.classList.toggle("cinematic", !!w.cutscene); // 過場演出時 HUD 淡出（src/sim/cutscene.js）
    lastRun = run;
    els.room.textContent = t(content.get(w.roomId).nameKey);
    const enc = w.encounter;
    els.wave.textContent = enc.kind === "waves" && enc.waveIndex >= 0 && !w.flags.cleared ? fmt(t("ui.wave"), { a: enc.waveIndex + 1, b: enc.waves.length })
      : w.flags.cleared ? (w.flags.altarReady && w.loot.shrine ? t(`ui.shrineHere.${w.loot.shrine.type}`) : w.flags.exitOpen ? t("ui.exitOpen") : "") : "";
    // 憎恨祭壇的詛咒（跨房）：接在波次文字後面
    const curses = (run.curses ?? []).map((c) => `${t(`rmm.curse.${c.id}`)}（${t(`rmm.curse.strength.${c.strength}`)}）${fmt(t(`rmm.curse.${c.type}`), { n: c.need - c.progress })}`).join("、");
    if (curses) els.wave.textContent = [els.wave.textContent, curses].filter(Boolean).join("　");
    const pct = Math.max(0, h.hp / h.maxHp) * 100;
    els.hpFill.style.width = pct + "%";
    els.hpLag.style.width = pct + "%";
    const shield = h.shields.reduce((s, x) => s + x.amount, 0);
    els.hpShield.style.width = Math.min(100, (shield / h.maxHp) * 100) + "%";
    els.hpnum.textContent = `${Math.ceil(Math.max(0, h.hp))} / ${h.maxHp}`;
    els.lv.textContent = `${t("ui.level")} ${h.level}`;
    const need = expToNext(h.level);
    els.expFill.style.width = need ? `${Math.min(100, (h.exp / need) * 100)}%` : "100%";
    paintEquipment(run, h);
    paintCooldowns(w, h);
    paintStatus(w, h);
    els.dust.textContent = run.dust;
    els.gold.textContent = run.gold ?? 0;
    paintPrompt(session);
    paintHeld(run);
    const boss = w.entities.find((e) => e.boss && e.alive && !e.spawning);
    els.boss.classList.toggle("hidden", !boss);
    if (boss) {
      els.bossName.textContent = t(content.get(boss.contentId).nameKey);
      els.bossTitle.textContent = t(`${boss.contentId}.title`) === `${boss.contentId}.title` ? t("enemy.riftcrown.title") : t(`${boss.contentId}.title`); // 每個首領自己的稱號
      const bp = (boss.hp / boss.maxHp) * 100;
      els.bossFill.style.width = bp + "%";
      els.bossLag.style.width = bp + "%";
    }
  }

  return { update, handleEvents };
}
