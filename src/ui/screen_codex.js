// 圖鑑：角色、記憶（技能）、精華、敵人（含幻膚）、地圖。全部直接讀 content registry（content.all），新增資料自動出現，不用手動登錄。
// 記憶與精華的說明用 describe.js 算出實際數值（角色專屬記憶用該角色的基礎屬性；常見記憶用女武神）。
// 呼叫者：src/ui/ui.js（標題的「圖鑑」按鈕）。

import { t } from "../content/locale.js";
import { difficultyScale } from "../run/difficulty.js";
import { HERO_LOOKS, paintHeroFigure } from "../render/sprites/heroes.js";
import { paintHero } from "../render/sprites/characters.js";
import { PAINTERS } from "../render/draw_world.js";
import { ASSETS_DEFAULT } from "../content/assets.js";
import { el, esc, fmt, hoverSounds } from "./dom.js";
import { iconImg, rarityOf, rulesHtml } from "./item_view.js";
import { TRIGGERS } from "../content/content_rules.js";
import { describe, coefText } from "./describe.js";
import { drawRoomMinimap, MINIMAP_LEGEND } from "./room_minimap.js";

const TABS = ["heroes", "skills", "essences", "stars", "enemies", "rooms", "rules"];

export function codexScreen({ content, audio, actions }, state) {
  state.tab = state.tab ?? "heroes";
  const heroes = content.all("hero");
  const ownerOf = (id) => heroes.find((h) => Object.values(h.slots).some((l) => l.includes(id)) || Object.values(h.refs).includes(id));
  const statsOf = (h) => ({ ...h.params, baseMaxHp: h.params.maxHp });
  const RARITY = ["common", "rare", "epic", "legendary", "unique"];
  const rarityRank = (d) => { const i = RARITY.indexOf(d.rarity ?? "common"); return i < 0 ? 0 : i; };
  /** 依 order（group 的排序鍵）穩定排序，同組保持資料順序。 */
  const grouped = (list) => list.map((x, i) => ({ ...x, i })).sort((a, b) => a.order - b.order || a.i - b.i);

  const entries = listFor(state.tab);
  state.sel = entries.some((e) => e.id === state.sel) ? state.sel : entries[0]?.id;

  function listFor(tab) {
    if (tab === "heroes") return heroes.map((d) => ({ id: d.id, def: d, group: "" }));
    // 記憶：角色專屬的依角色放在一起（角色順序），其他的依稀有度分組（使用者 2026-11-29）
    if (tab === "skills") return grouped(content.all("skill").map((d) => {
      const owner = d.slot === "any" ? null : ownerOf(d.id);
      if (owner) return { id: d.id, def: d, group: t(owner.nameKey), order: heroes.indexOf(owner) };
      return { id: d.id, def: d, group: `${t("ui.codex.general")}・${t("rarity." + (d.rarity ?? "common"))}`, order: 100 + rarityRank(d) };
    }));
    if (tab === "essences") return grouped(content.all("essence").map((d) => ({ id: d.id, def: d, group: t("rarity." + (d.rarity ?? "common")), order: rarityRank(d) })));
    if (tab === "rules") return [{ id: "rules", def: { kind: "rules", nameKey: "rules.title" }, group: "" }];
    if (tab === "stars") return content.all("star").map((d) => ({ id: d.id, def: d, group: t("star.cat." + d.category) }));
    // 敵人：依所屬區域（區域的 tier 順序）分組，首領排在該區最後；幻膚最後
    if (tab === "enemies") {
      const tierKey = (z) => (z.params.tier === undefined || z.params.tier < 0 ? 9 : z.params.tier); // 樞光庭（tier −1，特殊裂隙）排最後
      const zones = content.all("zone").slice().sort((a, b) => tierKey(a) - tierKey(b) || (a.params.specOrder ?? 0) - (b.params.specOrder ?? 0));
      const zoneOf = (id) => zones.findIndex((z) => z.refs?.enemies?.includes(id));
      return [...grouped(content.all("enemy").map((d) => {
        const zi = zoneOf(d.id);
        const zname = zi >= 0 ? t(zones[zi].nameKey) : t("ui.codex.otherEnemies");
        return { id: d.id, def: d, group: d.boss ? `${zname}・${t("ui.codex.boss")}` : zname, order: (zi < 0 ? 99 : zi) * 2 + (d.boss ? 1 : 0) };
      })), ...content.all("mirage").map((d) => ({ id: d.id, def: d, group: t("ui.codex.mirage") }))];
    }
    return roomEntries();
  }

  /**
   * 房間分頁：依區域（地形）分組，區域本身排第一個，接著是該區的房間（起點 → 戰鬥 → 商人 → 首領）；
   * 不在任何區域房間池裡的手做房間（舊存檔用）與房間修飾器放最後。原版房間佈局見 docs/ROOM_LAYOUTS.md。
   */
  function roomEntries() {
    const tierKey = (z) => (z.params.tier === undefined || z.params.tier < 0 ? 9 : z.params.tier);
    const zones = content.all("zone").slice().sort((a, b) => tierKey(a) - tierKey(b) || (a.params.specOrder ?? 0) - (b.params.specOrder ?? 0));
    const ROLE = ["start", "combat", "merchant", "boss"];
    const out = [], used = new Set();
    for (const z of zones) {
      const group = t(z.nameKey);
      out.push({ id: z.id, def: z, group });
      const pools = z.params.roomPools ?? {};
      for (const role of ROLE) for (const id of pools[role] ?? []) {
        if (used.has(id) || !content.has(id)) continue;
        used.add(id);
        out.push({ id, def: content.get(id), group });
        const ante = content.get(id).params.antechamber; // 首領前廳排在首領房後面（src/content/batches/spec_rooms.js）
        if (ante && content.has(ante) && !used.has(ante)) { used.add(ante); out.push({ id: ante, def: content.get(ante), group }); }
      }
    }
    for (const r of content.all("room")) if (!used.has(r.id)) out.push({ id: r.id, def: r, group: t("ui.codex.legacyRooms") });
    for (const m of content.all("roommod")) out.push({ id: m.id, def: m, group: t("ui.codex.roommods") });
    return out;
  }

  function thumb(def) {
    if (def.kind === "skill" || def.kind === "essence" || def.kind === "star" || def.kind === "roommod" || def.kind === "mirage") return iconImg(def);
    if (def.kind === "rules") return `<span class="cx-glyph">規</span>`;
    if (def.kind === "hero" || def.kind === "enemy") return `<canvas class="cx-sprite" width="40" height="40" data-sprite="${def.id}"></canvas>`;
    return `<span class="cx-glyph">${def.kind === "zone" ? "域" : t("room.type." + def.params.type).slice(0, 1)}</span>`;
  }

  function detail(def) {
    if (!def) return "";
    if (def.kind === "hero") {
      const p = def.params;
      const row = (slot) => def.slots[slot].map((id) => { const d = content.get(id); return `<div class="cx-skill">${iconImg(d)}<div><b>${esc(t(d.nameKey))}</b><p>${describe(content, d, { stats: statsOf(def) })}</p></div></div>`; }).join("");
      const fixed = [def.refs.basicAttack, def.refs.movement].map((id) => { const d = content.get(id); return `<div class="cx-skill">${iconImg(d)}<div><b>${esc(t(d.nameKey))}</b><p>${describe(content, d, { stats: statsOf(def) })}</p></div></div>`; }).join("");
      return `<div class="cx-head"><canvas class="cx-big" width="40" height="40" data-sprite="${def.id}"></canvas><div><h2>${esc(t(def.nameKey))}</h2><div class="sub">${esc(t(def.id + ".title"))}</div></div></div>
        <div class="cx-stats">${[["stat.maxHp", p.maxHp], ["stat.attackDamage", p.attackDamage], ["stat.abilityPower", p.abilityPower], ["stat.armor", p.armor], ["stat.moveSpeed", p.moveSpeed]].map(([k, v]) => `<div><small>${esc(t(k))}</small><b>${v}</b></div>`).join("")}</div>
        <h3>${esc(t("ui.codex.slots"))}</h3>${fixed}${row("q")}${row("r")}${row("identity")}`;
    }
    if (def.kind === "skill") {
      const owner = ownerOf(def.id);
      const stats = statsOf(owner ?? content.get("hero.verdedge"));
      const dmg = Object.entries(def.params.dmg ?? {}).map(([k, s]) => `<span class="tag">${esc(k)}：${esc(coefText(s))}</span>`).join("");
      return `<div class="cx-head">${iconImg(def, "big")}<div><h2 style="color:var(--rc)" class="r-${rarityOf(def)}">${esc(t(def.nameKey))}</h2><div class="sub">${esc(t("item.skill"))}・${esc(owner ? t(owner.nameKey) : t("ui.codex.common"))}${def.params.cooldown ? `・${esc(t("ui.cooldown"))} ${def.params.cooldown}s` : ""}</div></div></div>
        <p class="cx-desc">${describe(content, def, { stats })}</p>${rulesHtml(def)}<div class="cx-tags">${dmg}</div>
        <div class="cx-preview" data-preview-host="${def.id}"><span class="cx-preview-label">${esc(t("ui.codex.preview"))}</span></div><div class="cx-ref">${esc(def.sourceRef ?? "")}</div>`;
    }
    if (def.kind === "essence") {
      const q = [30, 100, 300];
      return `<div class="cx-head">${iconImg(def, "big")}<div><h2 class="r-${rarityOf(def)}" style="color:var(--rc)">${esc(t(def.nameKey))}</h2><div class="sub">${esc(t("item.essence"))}・${esc(t("rarity." + (def.rarity ?? "common")))}</div></div></div>
        ${rulesHtml(def)}${q.map((quality) => `<div class="cx-q"><small>${esc(t("ui.quality"))} ${quality}</small><p class="cx-desc">${describe(content, def, { quality })}</p></div>`).join("")}<div class="cx-ref">${esc(def.sourceRef ?? "")}</div>`;
    }
    if (def.kind === "rules") {
      const p = (k) => `<p class="cx-desc">${esc(t(k))}</p>`;
      return `<div class="cx-head"><span class="cx-glyph big">規</span><div><h2>${esc(t("rules.title"))}</h2></div></div>
        ${p("rules.damage")}${p("rules.types")}${p("rules.attackEffect")}${p("rules.proc")}${p("rules.chain")}${p("rules.basic")}${p("rules.elements")}
        ${p("rules.triggers")}<div class="cx-tags">${TRIGGERS.map((k) => `<span class="tag">${esc(t("trigger." + k))}</span>`).join("")}</div>`;
    }
    if (def.kind === "star") {
      const levels = def.params.values.map((_, i) => `<div class="cx-q"><small>${esc(t("ui.stars.level"))} ${i + 1}</small><p class="cx-desc">${describe(content, def, { starLevel: i + 1 })}</p></div>`).join("");
      return `<div class="cx-head">${iconImg(def, "big")}<div><h2>${esc(t(def.nameKey))}</h2><div class="sub">${esc(t("ui.stars"))}・${esc(t("star.cat." + def.category))}</div></div></div>${levels}<div class="cx-ref">${esc(def.sourceRef ?? "")}</div>`;
    }
    if (def.kind === "enemy") {
      const sc = difficultyScale("normal");
      const p = def.params;
      const ad = Math.round((p.ad ?? 0) * sc.damage), ap = Math.round((p.ap ?? 0) * sc.damage);
      const has = (key) => t(key) !== key;
      const moveName = (k) => (has(`${def.id}.move.${k}`) ? t(`${def.id}.move.${k}`) : has("move." + k) ? t("move." + k) : null); // 區域包的招式名：<敵人 id>.move.<招式>
      // 點招式 → 預覽小框直接播那一招（main.js previewMove）；預覽裡重現不了的招式（要特定相位／條件）灰掉
      const foundList = actions.enemyMoves?.(def.id) ?? [];
      const found = new Set(foundList.map((m) => m.key));
      const extra = [...found].filter((k) => !(p.moves ?? {})[k] && moveName(k)).map((k) => [k, {}]); // 資料沒列、但 AI 會用的動作（登場吼叫、瞬移…）
      const moveRow = ([k, m]) => `<div class="cx-move${found.has(k) ? " playable" : " locked"}" data-move="${esc(k)}" title="${esc(t(found.has(k) ? "ui.codex.movePlay" : "ui.codex.moveLocked"))}">${found.has(k) ? '<i class="cx-play">▶</i>' : '<i class="cx-play off">◇</i>'}<b>${esc(moveName(k))}</b>${m.coef ? `<span>${Math.round(m.coef * (m.stat === "ad" ? ad : ap))}（${m.coef} ${m.stat === "ad" ? "AD" : "AP"}）</span>` : ""}${m.cooldown ? `<small>${esc(t("ui.cooldown"))} ${m.cooldown}s</small>` : ""}</div>`;
      const rows = [...Object.entries(p.moves ?? {}).filter(([k]) => moveName(k)), ...extra];
      // 有階段（形態、相位）的首領：招式依出招時的階段分組（src/run/codex_preview.js phaseOf）；找不到的招式放最後「要特定條件」
      const phaseOfMove = new Map(foundList.map((m) => [m.key, m.phase]));
      const phases = [...new Set(foundList.map((m) => m.phase).filter((v) => v !== null && v !== undefined && !["transition", "change", "dead"].includes(v)))];
      const phaseName = (v, i) => (has(`${def.id}.form.${v}`) ? t(`${def.id}.form.${v}`) : has(`${def.id}.phase.${v}`) ? t(`${def.id}.phase.${v}`) : fmt(t("ui.codex.phaseN"), { n: i + 1 }));
      const moves = phases.length < 2 ? rows.map(moveRow).join("")
        : phases.map((v, i) => { const list = rows.filter(([k]) => found.has(k) && phaseOfMove.get(k) === v); return list.length ? `<div class="cx-phase">${esc(phaseName(v, i))}</div>${list.map(moveRow).join("")}` : ""; }).join("")
          + (() => { const rest = rows.filter(([k]) => !found.has(k) || !phases.includes(phaseOfMove.get(k))); return rest.length ? `<div class="cx-phase dim">${esc(t("ui.codex.phaseOther"))}</div>${rest.map(moveRow).join("")}` : ""; })();
      return `<div class="cx-head"><canvas class="cx-big" width="40" height="40" data-sprite="${def.id}"></canvas><div><h2>${esc(t(def.nameKey))}</h2><div class="sub">${esc(has(def.descKey ?? def.id + ".desc") ? t(def.descKey ?? def.id + ".desc") : has(def.id + ".title") ? t(def.id + ".title") : "")}</div></div></div>
        <div class="cx-stats">${[["stat.maxHp", Math.round(p.hp * sc.hp)], ["AD", ad], ["AP", ap], ["stat.moveSpeed", p.speed], ["ui.codex.population", p.cost ?? "—"]].map(([k, v]) => `<div><small>${esc(t(k))}</small><b>${v}</b></div>`).join("")}</div>
        <div class="cx-tags">${p.unstoppable || def.boss ? `<span class="tag">${esc(t("ui.codex.unstoppable"))}</span>` : ""}${def.monsterType === "lesser" ? `<span class="tag">${esc(t("ui.codex.lesser"))}</span>` : ""}</div>
        <div class="cx-preview" data-preview-host="${def.id}"><span class="cx-preview-label">${esc(t("ui.codex.preview"))}</span></div>
        <h3>${esc(t("ui.codex.moves"))}<small class="cx-hint">${esc(t("ui.codex.moveHint"))}</small></h3><div class="cx-moves">${moves}</div>`;
    }
    if (def.kind === "mirage") {
      const p = def.params;
      const note = fmt(t("ui.codex.mirageNote"), { hp: p.maxHealthRatio, shield: p.shieldMaxHealthRatio, stun: p.breakStunDuration });
      const tier = def.tier < 0 ? "—" : def.tier;
      return `<div class="cx-head">${iconImg(def, "big")}<div><h2 style="color:${esc(def.color)}">${esc(t(def.nameKey))}</h2><div class="sub">${esc(t("ui.codex.mirage"))}</div></div></div>
        <p class="cx-desc">${esc(t(def.descKey))}</p>
        <div class="cx-stats"><div><small>${esc(t("ui.codex.mirageHp"))}</small><b>×${p.maxHealthRatio}</b></div><div><small>${esc(t("ui.codex.mirageShield"))}</small><b>×${p.shieldMaxHealthRatio}</b></div><div><small>${esc(t("ui.codex.mirageTier"))}</small><b>${tier}</b></div></div>
        <p class="cx-desc">${esc(note)}</p>
        <div class="cx-tags"><span class="tag">${esc(t("ui.codex.unstoppable"))}</span></div><div class="cx-ref">${esc(def.sourceRef)}</div>`;
    }
    if (def.kind === "roommod") {
      const r = def.record;
      const mode = [t("ui.codex.modeChance"), t("ui.codex.modeCount"), t("ui.codex.modeRatio")][r.spawnType];
      return `<div class="cx-head">${iconImg(def, "big")}<div><h2>${esc(t(def.nameKey))}</h2><div class="sub">${esc(t("ui.codex.roommods"))}</div></div></div>
        <p class="cx-desc">${describe(content, def)}</p>
        <div class="cx-tags"><span class="tag">${esc(mode)} ${r.chance}</span>${r.isMain ? `<span class="tag">${esc(t("ui.codex.mainMod"))}</span>` : ""}${r.modifiesRewards ? `<span class="tag">${esc(t("ui.codex.rewardMod"))}</span>` : ""}</div><div class="cx-ref">${esc(def.sourceRef)}</div>`;
    }
    if (def.kind === "zone") {
      const pool = (def.params.encounters?.combat?.pool ?? []).map((x) => esc(t(content.get(x.enemy).nameKey))).join("、");
      return `<div class="cx-head"><span class="cx-glyph big">域</span><div><h2>${esc(t(def.nameKey))}</h2></div></div>
        <div class="cx-stats"><div><small>${esc(t("ui.codex.layers"))}</small><b>${def.params.world.numOfNodes.x}</b></div><div><small>${esc(t("node.merchant"))}</small><b>${def.params.world.numOfMerchants.x}–${def.params.world.numOfMerchants.y}</b></div></div><h3>${esc(t("ui.codex.pool"))}</h3><p class="cx-desc">${pool}</p>`;
    }
    const p = def.params;
    if (p.layout) { // 原版房間：俯視小地圖（src/ui/room_minimap.js，畫面建好後才畫進 canvas）
      const stat = (k, v) => `<div><small>${esc(t(k))}</small><b>${esc(String(v))}</b></div>`;
      const legend = MINIMAP_LEGEND.map(([c, k]) => `<span class="tag"><i style="display:inline-block;width:8px;height:8px;border-radius:50%;background:${c};margin-right:4px"></i>${esc(t(k))}</span>`).join("");
      return `<div class="cx-head"><span class="cx-glyph big">${esc(t("room.type." + p.type).slice(0, 1))}</span><div><h2>${esc(t(def.nameKey))}</h2><div class="sub">${esc(t("room.type." + p.type))}</div></div></div>
        <div class="cx-stats">${stat("ui.codex.size", `${p.w}×${p.h}`)}${stat("ui.codex.combatSections", p.combatSections)}${stat("ui.codex.specRoom", def.sourceRef.slice(5))}</div>
        <p class="cx-desc">${esc(t("ui.codex.roomHint"))}</p>
        <canvas class="cx-roommap" data-roommap="${def.id}" style="max-width:100%;image-rendering:pixelated;border-radius:6px;display:block;margin:8px 0"></canvas>
        <div class="cx-tags">${legend}</div><div class="cx-ref">${esc(def.sourceRef)}</div>`;
    }
    return `<div class="cx-head"><span class="cx-glyph big">${esc(t("room.type." + p.type).slice(0, 1))}</span><div><h2>${esc(t(def.nameKey))}</h2><div class="sub">${esc(t("room.type." + p.type))}</div></div></div>
      <div class="cx-stats"><div><small>${esc(t("ui.codex.size"))}</small><b>${p.w}×${p.h}</b></div></div>${roomMap(p)}`;
  }

  /** 房間的俯視小地圖（地標＋出口）。 */
  function roomMap(p) {
    const k = 6;
    const shapes = (p.landmarks ?? []).map((l) => (l.r ? `<circle cx="${l.x * k}" cy="${l.y * k}" r="${l.r * k}" class="lm"/>` : `<rect x="${l.x * k}" y="${l.y * k}" width="${l.w * k}" height="${l.h * k}" class="lm"/>`)).join("");
    return `<svg class="cx-map" viewBox="0 0 ${p.w * k} ${p.h * k}"><rect width="${p.w * k}" height="${p.h * k}" class="floor"/>${shapes}<rect x="${(p.w / 2 - 2) * k}" y="0" width="${4 * k}" height="${k}" class="exit"/>${p.altar ? `<circle cx="${p.altar.x * k}" cy="${p.altar.y * k}" r="${k}" class="altar"/>` : ""}</svg>`;
  }

  let lastGroup = null;
  const list = entries.map((e) => {
    const head = e.group && e.group !== lastGroup ? `<div class="cx-group">${esc(e.group)}</div>` : "";
    lastGroup = e.group;
    return `${head}<div class="cx-item ${e.id === state.sel ? "selected" : ""} ${e.def.kind === "skill" || e.def.kind === "essence" ? "r-" + rarityOf(e.def) : ""}" data-id="${e.id}">${thumb(e.def)}<span>${esc(t(e.def.nameKey))}</span></div>`;
  }).join("");

  const node = el(`
    <div class="codex-screen">
      <div class="codex-inner panel">
        <div class="cx-top"><h2>${esc(t("ui.codex"))}</h2>
          <div class="cx-tabs">${TABS.map((k) => `<button class="btn small ${k === state.tab ? "primary" : "ghost"}" data-tab="${k}">${esc(t("ui.codex." + k))}</button>`).join("")}</div>
          <button class="btn small ghost" data-a="back">${esc(t("ui.back"))}</button></div>
        <div class="cx-note">${esc(t("ui.codex.auto"))}・${esc(fmt(t("ui.codex.count"), { n: entries.length }))}</div>
        <div class="cx-body"><div class="cx-list" data-keep-scroll="cx-list-${state.tab}">${list}</div><div class="cx-detail">${detail(entries.find((e) => e.id === state.sel)?.def)}</div></div>
      </div>
    </div>`);
  // 角色與敵人的像素圖
  const pose = { facing: "down", walk: 0, moving: false, action: "idle" };
  node.querySelectorAll("canvas[data-sprite]").forEach((cv) => {
    const def = content.get(cv.dataset.sprite);
    const binding = ASSETS_DEFAULT.bindings.find((b) => b.contentId === def.id && b.event === "sprite");
    let img = null;
    try {
      if (def.kind === "hero") img = def.sourceRef === "hero.0006" ? paintHero(pose) : paintHeroFigure(pose, HERO_LOOKS[def.sourceRef] ?? HERO_LOOKS["hero.0006"]);
      else if (binding && PAINTERS[binding.asset.painter]) img = PAINTERS[binding.asset.painter]({ ...pose, frame: 0, facingLeft: false });
    } catch { img = null; }
    if (!img) return;
    const c = img.buf.toCanvas();
    cv.width = c.width; cv.height = c.height;
    cv.getContext("2d").drawImage(c, 0, 0);
  });
  node.querySelectorAll("canvas[data-roommap]").forEach((cv) => { try { drawRoomMinimap(cv, content, cv.dataset.roommap); } catch (err) { console.warn("房間小地圖", err); } });
  node.querySelectorAll("[data-tab]").forEach((b) => b.onclick = () => { audio.ui("click"); state.tab = b.dataset.tab; state.sel = null; actions.refresh(); });
  node.querySelectorAll(".cx-item").forEach((n) => n.onclick = () => { audio.ui("click"); state.sel = n.dataset.id; actions.refresh(); });
  node.querySelector('[data-a="back"]').onclick = () => { audio.ui("click"); actions.toTitle(); };
  // 選到記憶或敵人時，詳情裡的小框自動播放預覽（不切換畫面）
  const host = node.querySelector("[data-preview-host]");
  if (host) actions.previewSkill(host.dataset.previewHost, host); else actions.stopPreview?.();
  // 敵人招式：點了就在小框播那一招
  node.querySelectorAll(".cx-move.playable").forEach((m) => m.onclick = () => {
    if (!host || !actions.previewMove?.(host.dataset.previewHost, m.dataset.move, host)) return;
    audio.ui("click");
    node.querySelectorAll(".cx-move.on").forEach((x) => x.classList.remove("on"));
    m.classList.add("on");
  });
  hoverSounds(node, audio, "button, .cx-item");
  return node;
}

/** 特效預覽畫面上方的條：技能名稱、說明、返回圖鑑。 */
export function previewBar({ content, audio, actions }, def) {
  const node = el(`<div class="preview-bar panel">${iconImg(def, "big")}<div><b>${esc(t(def.nameKey))}</b><small>${esc(t("ui.codex.previewHint"))}</small></div><button class="btn small primary" data-a="back">${esc(t("ui.codex.backToCodex"))}</button></div>`);
  node.querySelector('[data-a="back"]').onclick = () => { audio.ui("close"); actions.toCodex(); };
  return node;
}
