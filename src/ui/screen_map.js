// 地圖選路畫面（星圖風格，使用者 2026-11-27 指定外觀；2026-11-29：直線連接、不寫文字改用圖示、目前位置用金色）：
//   深藍紫星空底、直線連接、圓形節點＋線條圖示；目前位置金色發光、可前往的節點與路徑青色發光、首領是紫色菱形。
//   房間修飾器（升級之井、祭壇、危險…）在節點旁用小徽章圖示表示（MOD_BADGE）；滑鼠停在節點上顯示說明卡（房型、每個修飾器的名稱與效果、小頭目、獵人）。
//   規格世界生成的節點圖（可點相鄰節點，含走過的）＋獵人佔領、目前配裝、生命、金幣、夢塵。
// 多人的過房提案（opts.picking）：自己在出口按了 F → 房間還在跑，同一張地圖蓋在上面讓他選全隊的下一個房間（點節點＝提案；「取消」或 Esc＝不選了）。
// 呼叫者：src/ui/ui.js（map 畫面）。

import { t } from "../content/locale.js";
import { heroMaxHp, runZones } from "../run/run.js";
import { hunterStatus } from "../run/mapgen.js";
/** 地圖上不另外列出的修飾器：小頭目（有自己的圖示）、獵人佔領（有獵人記號與說明）。 */
const MAP_HIDDEN_MODS = ["roommod.spawn_miniboss", "roommod.hunted"];
import { nodeRevealed } from "../run/map_fog.js";
import { el, esc, fmt, hoverSounds } from "./dom.js";
import { describe } from "./describe.js";
import { difficultyScale } from "../run/difficulty.js";

/** 標題旁的區域進度點：這一週目的路線（run.zonePlan 每週目換一份），以目前區域在路線上的位置判斷走過／現在／還沒到。 */
function zoneSteps(content, run) {
  const plan = runZones(content, run), cur = Math.max(0, plan.indexOf(run.zoneId));
  return plan.map((z, i) => `<i class="${i < cur ? "done" : i === cur ? "now" : ""}" title="${esc(i <= cur ? t(content.get(z).nameKey) : "？")}"></i>`).join("");
}
import { loadoutStrip } from "./loadout_strip.js";
import { badgesHtml } from "./run_badges.js"; // 清醒夢與詛咒的徽章（滑過看說明）

/** 節點圖示（24×24 線條，畫在節點中心）。 */
const ICON = {
  start: '<path d="M7 12.5l3.2 3.2L17 9" />',
  combat: '<path d="M6 6l12 12M18 6L6 18M5 9l4-4M15 19l4-4M19 9l-4-4M9 19l-4-4" />',
  merchant: '<path d="M5 10h14l-1.5-4h-11zM6 10v8h12v-8M10 18v-4h4v4M5 10c0 1.4 1.3 2 2.3 2s2.3-.6 2.3-2c0 1.4 1.1 2 2.4 2s2.4-.6 2.4-2c0 1.4 1.3 2 2.3 2S19 11.4 19 10" />',
  boss: '<path d="M7 18V10l5-4 5 4v8M10 18v-4h4v4M5 18h14M12 6V3.5" />',
  miniBoss: '<path d="M5 16l1.5-8 3.5 4 2-6 2 6 3.5-4L19 16zM6 18.5h12" />',
  current: '<path d="M12 3.5l2.2 6.3 6.3 2.2-6.3 2.2L12 20.5l-2.2-6.3L3.5 12l6.3-2.2z" />',
  hunter: '<path d="M12 4v4M12 16v4M4 12h4M16 12h4M12 12m-4 0a4 4 0 1 0 8 0a4 4 0 1 0-8 0" />',
  unknown: '<path d="M9.2 9.2a2.9 2.9 0 1 1 4.3 2.5c-.9.5-1.5 1.1-1.5 2.1v.7M12 17.6v.4" />',
};

/** 房間修飾器徽章：圖示（24×24 線條）＋類別色（reward 金、altar 紫、danger 紅、boon 青）。沒列到的用星形。 */
const G = {
  well: '<path d="M12 4c3 4 5 6.5 5 9a5 5 0 0 1-10 0c0-2.5 2-5 5-9zM12 16v-5M9.5 13.5 12 11l2.5 2.5" />',
  altar: '<path d="M6 19h12M8 19v-6h8v6M7 13l5-7 5 7M12 9.5v2" />',
  coin: '<path d="M12 12m-6.5 0a6.5 6.5 0 1 0 13 0a6.5 6.5 0 1 0-13 0M12 8.5v7M10 10.5h3.2a1.3 1.3 0 0 1 0 2.6H10.8a1.3 1.3 0 0 0 0 2.6H14" />',
  skull: '<path d="M7 15v-4a5 5 0 0 1 10 0v4l-2 1v2h-6v-2zM10 12.5h.01M14 12.5h.01M11 18v-2M13 18v-2" />',
  flame: '<path d="M12 4c1 3 5 5 5 9.5a5 5 0 0 1-10 0c0-2 1-3.5 2-4.5 0 2 1 3 2 3 0-3-1-5 1-8z" />',
  clock: '<path d="M12 12m-7 0a7 7 0 1 0 14 0a7 7 0 1 0-14 0M12 8v4l3 2" />',
  eye: '<path d="M3.5 12s3-5.5 8.5-5.5S20.5 12 20.5 12 17.5 17.5 12 17.5 3.5 12 3.5 12zM12 12m-2.2 0a2.2 2.2 0 1 0 4.4 0a2.2 2.2 0 1 0-4.4 0" />',
  star: '<path d="M12 4l2.2 5.1 5.5.5-4.2 3.6 1.3 5.4L12 15.8l-4.8 2.8 1.3-5.4-4.2-3.6 5.5-.5z" />',
  paw: '<path d="M8 10.5a1.6 1.9 0 1 0 0-.1zM16 10.5a1.6 1.9 0 1 0 0-.1zM10.8 7.8a1.5 1.8 0 1 0 0-.1zM13.2 7.8a1.5 1.8 0 1 0 0-.1zM8.5 16.5c0-2.4 1.6-4 3.5-4s3.5 1.6 3.5 4c0 1.4-1.2 2-3.5 2s-3.5-.6-3.5-2z" />',
  rain: '<path d="M6 11a4 4 0 0 1 7.7-1.5A3 3 0 1 1 17 15H7.5A3 3 0 0 1 6 11zM9 17.5l-1 2M13 17.5l-1 2" />',
  bolt: '<path d="M13 3.5 6.5 13H12l-1 7.5L17.5 11H12z" />',
  chest: '<path d="M5 10h14v8H5zM5 10l1.5-4h11L19 10M11 12.5h2v2h-2z" />',
  crown: '<path d="M5 16l1.5-8 3.5 4 2-6 2 6 3.5-4L19 16zM6 18.5h12" />',
  swirl: '<path d="M12 12m-1.5 0a1.5 1.5 0 1 0 3 0a4 4 0 1 0-6.5 3.2M16.5 7.5A6.5 6.5 0 1 1 5.6 9.5" />',
  pot: '<path d="M8 6h8M9 6v2c-2.5 1-4 3-4 5.5A5.5 5.5 0 0 0 10.5 19h3A5.5 5.5 0 0 0 19 13.5C19 11 17.5 9 15 8V6" />',
  rift: '<path d="M12 3.5 15 12l-3 8.5L9 12zM12 8v8" />',
};
const MOD_BADGE = {
  "roommod.spawn_well": ["well", "reward"], "roommod.spawn_guidance": ["altar", "altar"], "roommod.blessed_guidance": ["altar", "altar"], "roommod.lingering_guidance": ["altar", "boon"],
  "roommod.gold_everywhere": ["coin", "reward"], "roommod.stardust_everywhere": ["star", "reward"], "roommod.hidden_stash": ["chest", "reward"], "roommod.harder_fight": ["skull", "danger"],
  "roommod.challenging_fight": ["skull", "danger"], "roommod.ambush": ["eye", "danger"], "roommod.engulfed_in_flame": ["flame", "danger"], "roommod.accelerated_time": ["clock", "danger"],
  "roommod.unstable_veil": ["clock", "danger"], "roommod.warping_field": ["swirl", "danger"], "roommod.black_rain": ["rain", "danger"], "roommod.ink_strike": ["bolt", "danger"],
  "roommod.leaf_puppies": ["paw", "danger"], "roommod.anitya": ["altar", "boon"], "roommod.small_soul": ["star", "boon"], "roommod.guiding_rift": ["rift", "boon"],
  "roommod.stray_memory": ["star", "boon"], "roommod.fallen_star": ["star", "reward"], "roommod.distant_memories": ["eye", "boon"], "roommod.pure_dream": ["star", "boon"],
  "roommod.inversion_sigil": ["swirl", "altar"], "roommod.pot_of_greed": ["pot", "altar"], "roommod.spawn_disintegration": ["altar", "altar"], "roommod.spawn_destiny": ["altar", "altar"],
  "roommod.maw_of_doom": ["skull", "altar"], "roommod.spawn_ascension": ["altar", "altar"], "roommod.spawn_hatred": ["altar", "danger"],
};

/** 兩點之間的直線（使用者 2026-11-29：線用直的）。 */
function line(a, b) {
  return `M${a.x.toFixed(1)} ${a.y.toFixed(1)}L${b.x.toFixed(1)} ${b.y.toFixed(1)}`;
}

/** 背景星點（依種子固定，每次開地圖一樣）。 */
function stars(seed, W, H) {
  let s = (seed >>> 0) || 1;
  const rnd = () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296);
  let out = "";
  for (let i = 0; i < 90; i++) out += `<circle class="star" cx="${(rnd() * W).toFixed(1)}" cy="${(rnd() * H).toFixed(1)}" r="${(0.4 + rnd() * 0.9).toFixed(2)}" style="opacity:${(0.15 + rnd() * 0.55).toFixed(2)}"/>`;
  for (let i = 0; i < 9; i++) { const x = rnd() * W, y = rnd() * H; out += `<path class="star-x" d="M${x - 4} ${y}h8M${x} ${y - 4}v8"/>`; }
  // 淡淡的等高線（地形感）
  for (let i = 0; i < 5; i++) {
    const cx = rnd() * W, cy = rnd() * H, r = 40 + rnd() * 70;
    for (let k = 0; k < 4; k++) out += `<ellipse class="contour" cx="${cx.toFixed(0)}" cy="${cy.toFixed(0)}" rx="${(r + k * 12).toFixed(0)}" ry="${((r + k * 12) * 0.6).toFixed(0)}"/>`;
  }
  return out;
}

export function mapScreen({ content, audio, actions }, run, { picking = false } = {}) {
  const nodes = run.map.nodes;
  // 可前往：相鄰節點（測試控制台的自由傳送 run.devFreeTravel：任何節點）
  const reach = new Set(run.phase === "map" || picking ? (run.devFreeTravel ? nodes.map((n) => n.index).filter((i) => i !== run.currentNode) : nodes[run.currentNode].edges) : []);
  const W = 1000, H = 560;
  const pos = (n) => ({ x: 70 + n.x * (W - 140), y: 56 + n.y * (H - 120) });
  let edges = "", circles = "";
  for (const n of nodes) {
    const a = pos(n);
    for (const e of n.edges) {
      if (e < n.index) continue; // 無向邊只畫一次
      const b = pos(nodes[e]);
      const open = (n.index === run.currentNode && reach.has(e)) || (e === run.currentNode && reach.has(n.index));
      const walked = run.visited.includes(n.index) && run.visited.includes(e);
      const known = run.visited.includes(n.index) || run.visited.includes(e);
      const d = line(open && e === run.currentNode ? b : a, open && e === run.currentNode ? a : b);
      edges += `<path class="map-edge ${open ? "open" : walked ? "walked" : known ? "known" : ""}" d="${d}"/>`;
      if (open) edges += `<path class="map-edge-flow" d="${d}"/>`;
    }
  }
  const labels = [];
  for (const n of nodes) {
    const p = pos(n);
    const hunt = hunterStatus(run.map, n.index);
    const cleared = run.cleared.includes(n.index);
    const isCur = n.index === run.currentNode;
    const seen = nodeRevealed(run, n.index); // 地圖迷霧（src/run/map_fog.js）：沒揭露的節點只顯示「？」
    const kind = isCur ? "current" : n.type === "boss" ? "boss" : !seen ? "unknown" : n.modifier === "miniBoss" && !cleared ? "miniBoss" : cleared && n.type !== "merchant" ? "start" : n.type;
    const cls = ["map-node", seen ? `t-${n.type}` : "t-unknown", `k-${kind}`, run.visited.includes(n.index) ? "visited" : "", cleared ? "cleared" : "", isCur ? "current" : "", reach.has(n.index) ? "reachable" : "", hunt >= 100 ? "hunted" : hunt === 1 ? "hunt-soon" : ""].join(" ");
    const modNames = (n.mods ?? []).filter((id) => !MAP_HIDDEN_MODS.includes(id) && content.has(id)).map((id) => t(content.get(id).nameKey));
    const label = !seen ? t("node.unknown") + (hunt >= 100 ? `・${t("node.hunted")}` : hunt === 1 ? `・${t("node.huntSoon")}` : "") : t("node." + n.type) + (modNames.length && !cleared ? `・${modNames.join("・")}` : "") + (n.modifier === "miniBoss" && !cleared ? `・${t("node.miniBoss")}` : "") + (hunt >= 100 ? `・${t("node.hunted")}` : "");
    // 修飾器徽章（揭露後才顯示；清掉的房間不顯示）
    const mods = seen && !cleared ? (n.mods ?? []).filter((id) => !MAP_HIDDEN_MODS.includes(id) && MOD_BADGE[id]) : [];
    const badges = (r) => mods.map((id, i) => {
      const [g, cat] = MOD_BADGE[id];
      const a = -Math.PI / 4 + i * 0.85, bx = p.x + Math.cos(a) * (r + 9), by = p.y + Math.sin(a) * (r + 9);
      return `<g class="mod-badge c-${cat}"><circle cx="${bx.toFixed(1)}" cy="${by.toFixed(1)}" r="8.5"/><g transform="translate(${(bx - 6).toFixed(1)} ${(by - 6).toFixed(1)}) scale(.5)">${G[g]}</g></g>`;
    }).join("");
    const tip = ""; // 說明改用滑鼠停留的說明卡（下面 nodeCard）；label 留給說明卡標題
    labels[n.index] = label;
    const iconAt = (k, size) => `<g class="icon" transform="translate(${p.x - size / 2} ${p.y - size / 2}) scale(${size / 24})">${ICON[k] ?? ICON.combat}</g>`;
    let body;
    if (n.type === "boss") {
      const s = 30;
      body = `<path class="diamond-halo" d="M${p.x} ${p.y - s - 10}L${p.x + s + 10} ${p.y}L${p.x} ${p.y + s + 10}L${p.x - s - 10} ${p.y}Z"/>
        <path class="diamond" d="M${p.x} ${p.y - s}L${p.x + s} ${p.y}L${p.x} ${p.y + s}L${p.x - s} ${p.y}Z"/>
        <path class="diamond-in" d="M${p.x} ${p.y - s + 7}L${p.x + s - 7} ${p.y}L${p.x} ${p.y + s - 7}L${p.x - s + 7} ${p.y}Z"/>${iconAt("boss", 22)}${tip}`;
    } else {
      const r = isCur ? 19 : 14;
      body = `${isCur ? `<circle class="glow" cx="${p.x}" cy="${p.y}" r="${r + 16}"/><circle class="orbit" cx="${p.x}" cy="${p.y}" r="${r + 8}"/>` : ""}
        ${reach.has(n.index) ? `<circle class="reach-ring" cx="${p.x}" cy="${p.y}" r="${r + 6}"/>` : ""}
        <circle class="ring" cx="${p.x}" cy="${p.y}" r="${r}"/>${iconAt(kind, isCur ? 22 : 15)}
        ${hunt === 1 ? `<circle class="hunt-soon-halo" cx="${p.x}" cy="${p.y}" r="${r + 7}"/><g class="hunt-soon-mark" transform="translate(${p.x + r - 4} ${p.y - r - 10})"><path d="M7 0L14 12H0Z"/><path class="ex" d="M7 4V8M7 9.6V10.4"/></g>` : ""}
        ${hunt >= 100 ? `<g class="hunter-mark"><circle cx="${p.x - r + 1}" cy="${p.y - r + 1}" r="6"/><g transform="translate(${p.x - r - 5} ${p.y - r - 5}) scale(.5)">${ICON.hunter}</g></g>` : ""}
        ${badges(r)}${tip}`;
    }
    circles += `<g class="${cls}" data-i="${n.index}">${body}</g>`;
  }
  const maxHp = heroMaxHp(content, run);
  const node = el(`
    <div class="map-screen">
      <div class="map-inner starmap">
        <div class="map-head"><h2>${esc(t(content.get(run.zoneId).nameKey))}</h2>${(run.loopIndex ?? 0) > 0 ? `<span class="loop-badge">${esc(fmt(t("ui.loop"), { n: run.loopIndex + 1 }))}</span>` : ""}<span class="zone-steps">${zoneSteps(content, run)}</span>
          <div class="meta"><span class="hp"><i></i>${Math.round(run.hp)} / ${maxHp}</span><span class="gold"><i></i>${run.gold ?? 0} ${esc(t("ui.gold"))}</span><span class="dust"><i></i>${run.dust} ${esc(t("ui.dust"))}</span><span>${esc(t("ui.map.toBoss"))} ${nodes[run.currentNode].toExit}</span><span>${esc(run.limbo ? fmt(t("limbo.badge"), { n: run.limbo.depth }) : t("difficulty." + (run.difficulty ?? "normal")))}</span><span>${esc(t("ui.seed"))} ${esc(run.seed)}</span></div>${badgesHtml(run)}${picking ? `<div class="map-pick"><span class="prompt-line">${esc(t("mp.map.pick"))}</span><button class="btn small ghost" data-a="cancelPick">${esc(t("mp.hud.cancel"))}</button></div>` : ""}</div>
        <svg class="map-svg" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid meet">
          <defs>
            <radialGradient id="mapGlowCur"><stop offset="0" stop-color="#ffc860" stop-opacity=".6"/><stop offset="1" stop-color="#ffc860" stop-opacity="0"/></radialGradient>
            <radialGradient id="mapGlow"><stop offset="0" stop-color="#6ff0d8" stop-opacity=".55"/><stop offset="1" stop-color="#6ff0d8" stop-opacity="0"/></radialGradient>
            <linearGradient id="diamondFill" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#3a2a66"/><stop offset="1" stop-color="#1a1236"/></linearGradient>
            <filter id="softGlow" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="2.4" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>
          </defs>
          <g class="sky">${stars(run.seed + run.zoneIndex * 977, W, H)}</g>
          <path class="frame-line" d="M14 10H${W - 14}M14 ${H - 10}H${W - 14}"/>
          <path class="frame-dot" d="M10 10l4-4 4 4-4 4zM${W - 18} 10l4-4 4 4-4 4zM10 ${H - 10}l4-4 4 4-4 4zM${W - 18} ${H - 10}l4-4 4 4-4 4z"/>
          ${edges}${circles}
        </svg>
        <div class="map-foot">${loadoutStrip(content, run.equipment)}<span style="flex:1"></span><span class="map-legend"><span class="lg-cur"><svg viewBox="0 0 24 24">${ICON.current}</svg>${esc(t("ui.map.here"))}</span>${["combat", "merchant", "miniBoss", "hunter"].map((k) => `<span><svg viewBox="0 0 24 24">${ICON[k]}</svg>${esc(t(k === "hunter" ? "node.hunted" : k === "miniBoss" ? "node.miniBoss" : "node." + k))}</span>`).join("")}<span class="lg-soon"><svg viewBox="0 0 14 13"><path d="M7 0L14 12H0Z"/><path class="ex" d="M7 4V8M7 9.6V10.4"/></svg>${esc(t("node.huntSoon"))}</span>${["reward", "altar", "danger", "boon"].map((c) => `<span class="lg-badge c-${c}"><i></i>${esc(t("ui.map.mod." + c))}</span>`).join("")}</span><button class="btn small ghost" data-a="menu">${esc(t("ui.menu"))}</button></div>
      </div>
    </div>`);
  node.querySelectorAll(".map-node.reachable").forEach((g) => g.addEventListener("click", () => { audio.ui("click"); actions.chooseNode(Number(g.dataset.i)); }));
  // 節點說明卡：房型＋每個修飾器的名稱（依類別上色）與效果說明、小頭目、獵人（「危險」到底會怎樣）
  const card = el(`<div class="map-card hidden"></div>`);
  node.querySelector(".map-inner").appendChild(card);
  const zoneHp = difficultyScale(run.difficulty ?? "normal", run.zoneIndex ?? 0, content.get(run.zoneId)).hp; // 修飾器說明的 {zp.…}（伏擊召喚陣生命，跟模擬同一個倍率）
  const nodeCard = (i) => {
    const n = nodes[i], seen = nodeRevealed(run, i), cleared = run.cleared.includes(i), hunt = hunterStatus(run.map, i);
    const rows = [];
    if (seen && !cleared) for (const id of (n.mods ?? []).filter((m) => !MAP_HIDDEN_MODS.includes(m) && content.has(m))) {
      const def = content.get(id), cat = MOD_BADGE[id]?.[1] ?? "boon";
      rows.push(`<div class="mc-mod c-${cat}"><b>${esc(t(def.nameKey))}</b><span class="mc-cat">${esc(t("ui.map.mod." + cat))}</span><p>${describe(content, def, { zoneHp })}</p></div>`);
    }
    if (seen && n.modifier === "miniBoss" && !cleared) rows.push(`<div class="mc-mod c-danger"><b>${esc(t("node.miniBoss"))}</b><p>${esc(t("ui.map.miniBossDesc"))}</p></div>`);
    if (hunt >= 100) rows.push(`<div class="mc-mod c-danger"><b>${esc(t("node.hunted"))}</b><p>${esc(t("ui.map.huntedDesc"))}</p></div>`);
    else if (hunt === 1) rows.push(`<div class="mc-mod c-soon"><b>${esc(t("node.huntSoon"))}</b><p>${esc(t("ui.map.huntSoonDesc"))}</p></div>`);
    if (!rows.length) rows.push(`<p class="mc-none">${esc(t(seen ? (cleared ? "ui.map.clearedDesc" : "ui.map.plainDesc") : "ui.map.unknownDesc"))}</p>`);
    return `<h4>${esc(labels[i].split("・")[0])}</h4>${rows.join("")}`;
  };
  node.querySelectorAll(".map-node").forEach((g) => {
    g.addEventListener("mouseenter", () => {
      card.innerHTML = nodeCard(Number(g.dataset.i));
      card.classList.remove("hidden");
      const r = g.getBoundingClientRect(), host = card.parentElement.getBoundingClientRect();
      const left = r.right - host.left + 12, right = host.right - r.left + 12;
      if (r.right + 300 < host.right) { card.style.left = `${left}px`; card.style.right = "auto"; } else { card.style.right = `${right}px`; card.style.left = "auto"; }
      card.style.top = `${Math.max(8, Math.min(host.height - card.offsetHeight - 8, r.top - host.top - 10))}px`;
    });
    g.addEventListener("mouseleave", () => card.classList.add("hidden"));
  });
  node.querySelector('[data-a="menu"]').onclick = () => actions.pause();
  if (picking) node.querySelector('[data-a="cancelPick"]').onclick = () => { audio.ui("close"); actions.cancelPick(); };
  hoverSounds(node, audio, ".map-node.reachable, button");
  return node;
}
