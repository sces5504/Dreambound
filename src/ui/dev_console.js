// 測試用控制台（使用者要求）：按 ~（` 鍵）開關。輸入指令後 Enter；↑↓ 翻歷史、Tab 補完指令名。
// 指令（help 會列出）：butcher、clear（通關房間）、nocd、god、tp、debug、gold、dust、give、up、heal、zone、boss、cls（清空控制台）；
// 多人測試：mp（連線狀態）、drop／back（模擬這一邊斷線）、lag（加延遲）、dropseat（房主：假裝某位玩家斷線）、down／revive（房主：倒地／救起）、
//   op（房主：給其他玩家測試指令的權限）、bot（電腦代為操作：自己，或房主指定座位）。
// debug 叫出可拖曳的浮動選單：拿任何記憶／精華、加任意金幣夢塵、升降配裝的記憶等級與精華品質。
// 實際改動狀態的是 session.dev(op)（src/run/dev_tools.js）；這裡只有介面。呼叫者：src/main.js。
// 控制台只給開發測試用，玩家可見文字直接寫在這裡（不進 locale）。
// 使用者 2026-12-03：平常只開放 reset（刪除存檔重來，要再輸入 yes 確認）；輸入隱藏指令 cton 之後才開放上面的全部指令（只到重新整理頁面為止）。

import { SPAWN_KINDS } from "../run/dev_tools.js";
import { t } from "../content/locale.js";
import { ACTIVE_SLOTS } from "../run/run.js";
import { el, esc } from "./dom.js";
import { iconImg } from "./item_view.js";

/** bot（可選）：{ get(), set(開關) }＝主程式的「電腦代打自己」開關（指令 bot 用）。 */
export function createDevConsole({ content, getSession, refresh, bot = null }) {
  let open = false, menu = null;
  let unlocked = false; // 隱藏指令 cton 打開完整功能（help、Tab 補完也只看得到開放的指令）
  let confirmReset = false; // reset 之後等待確認：下一行輸入 yes 才刪
  const history = [];
  let hIndex = 0;

  const root = el(`<div class="devcon hidden">
    <div class="devcon-log"></div>
    <div class="devcon-row"><span class="devcon-prompt">&gt;</span><input class="devcon-in" spellcheck="false" autocomplete="off" placeholder="輸入指令（help 看可用的指令）"/></div>
  </div>`);
  document.body.appendChild(root);
  const log = root.querySelector(".devcon-log"), input = root.querySelector(".devcon-in");

  const print = (text, cls = "") => {
    const line = document.createElement("div");
    line.className = `devcon-line ${cls}`;
    line.textContent = text;
    log.appendChild(line);
    while (log.childElementCount > 200) log.firstChild.remove();
    log.scrollTop = log.scrollHeight;
  };

  const run = (op) => {
    const s = getSession();
    if (!s?.run) return { ok: false, reason: "先開始一局" };
    const r = s.dev(op);
    refresh();
    return r ?? { ok: false, reason: "沒有回應" };
  };
  const report = (r, okText) => (r.pending ? print("✓ 已送給房主執行（結果看畫面）", "ok") : r.ok ? print(okText(r), "ok") : print(`✗ ${r.reason ?? "失敗"}`, "err"));

  /** 用 id 或名稱（完全相同優先，其次包含）找記憶／精華。 */
  function findItem(q) {
    if (content.has(q)) return content.get(q);
    const all = [...content.all("skill"), ...content.all("essence")];
    return all.find((d) => t(d.nameKey) === q) ?? all.find((d) => t(d.nameKey).includes(q) || d.id.includes(q)) ?? null;
  }

  /** 多人的測試介面（session 替身上的 debug；單人沒有）。 */
  const mpDebug = () => { const d = getSession()?.debug; if (!d) throw new Error("現在不是多人遊戲"); return d; };
  const hostDebug = () => { const d = mpDebug(); if (d.role !== "host") throw new Error("這個指令只有房主能用"); return d; };
  const controls = () => { const c = mpDebug().controls; if (!c) throw new Error("這條連線沒有測試開關"); return c; };

  /** 刪除這台電腦上的遊戲存檔（續玩、多人續玩、玩家檔案＝星座與熟練度、結算紀錄、導覽紀錄），保留設定（音量、震動），然後重新載入。 */
  const KEEP_KEYS = new Set(["dreambound.settings"]);
  function wipeSaves() {
    const keys = [];
    for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k?.startsWith("dreambound.") && !KEEP_KEYS.has(k)) keys.push(k); }
    for (const k of keys) localStorage.removeItem(k);
    print(`✓ 已刪除 ${keys.length} 筆存檔，重新開始…`, "ok");
    setTimeout(() => location.reload(), 600);
  }
  /** 平常就能用的指令（其餘要先輸入 cton）。 */
  const BASIC = new Set(["help", "reset"]);
  const available = () => Object.keys(COMMANDS).filter((k) => unlocked || BASIC.has(k));

  const COMMANDS = {
    help: { usage: "help", desc: "顯示所有指令", fn: () => { for (const k of available()) print(`${COMMANDS[k].usage.padEnd(28)} ${COMMANDS[k].desc}`); } },
    reset: {
      usage: "reset", desc: "刪除存檔重來（續玩、星座、熟練度全部清掉；設定保留）",
      fn: () => { confirmReset = true; print("⚠ 確定要刪除所有存檔、從頭開始嗎？刪除後無法復原。輸入 yes 確認，輸入其他任何東西取消。", "err"); },
    },
    butcher: { usage: "butcher", desc: "殺死場上所有敵人", fn: () => report(run({ type: "butcher" }), (r) => `殺死 ${r.count} 個敵人`) },
    spawn: {
      usage: "spawn <種類>", desc: "在面前放一個互動要素測試（不帶參數＝列出全部：chaos 混沌漩渦、well 井、bossSoul 首領之魂、goldStone 金礦石…）",
      fn: (a) => {
        if (!a[0]) return print(Object.entries(SPAWN_KINDS).map(([k, v]) => `${k}＝${v}`).join("　"));
        report(run({ type: "spawn", kind: a[0] }), (r) => `放了 ${r.name}`);
      },
    },
    miniboss: {
      usage: "miniboss [特技] [敵人id]", desc: "在面前放一隻小頭目（特技：blood_thorn 血棘、ice_aura 冰環、orb_spitter 法球、spinning_arrow 旋箭、unstable_explosive 不穩爆裂；不給＝隨機）",
      fn: (a) => report(run({ type: "miniboss", effect: a[0] || undefined, enemyId: a[1] || undefined }), (r) => `放了小頭目 ${t(r.name)}・${t(`miniboss.effect.${r.effect}.name`)}`),
    },
    clear: { usage: "clear", desc: "直接通關目前房間（剩下的區段一起清掉；祭壇、出口照常出現）", fn: () => report(run({ type: "clear" }), () => "房間通關") },
    nocd: { usage: "nocd [on|off]", desc: "記憶沒有冷卻（充能隨時補滿）", fn: (a) => report(run({ type: "nocd", on: a[0] === undefined ? undefined : a[0] !== "off" }), (r) => `nocd ${r.on ? "開" : "關"}`) },
    god: { usage: "god [on|off]", desc: "無敵：不會死，生命最少鎖 1", fn: (a) => report(run({ type: "god", on: a[0] === undefined ? undefined : a[0] !== "off" }), (r) => `god ${r.on ? "開" : "關"}`) },
    tp: {
      usage: "tp [節點編號]", desc: "不帶數字：地圖可以點任何節點（再打一次關）；帶數字：直接前往那個節點",
      fn: (a) => {
        if (a[0] === undefined) return report(run({ type: "freeTravel" }), (r) => `自由傳送 ${r.on ? "開（地圖上任何節點都能點）" : "關"}`);
        report(run({ type: "tp", node: Number(a[0]) }), (r) => `前往節點 ${r.node}（${t("node." + r.type)}）`);
      },
    },
    scout: { usage: "scout [on|off]", desc: "揭露地圖上所有地點（類型與修飾器；之後的區域也揭露，再打一次關）", fn: (a) => report(run({ type: "scout", on: a[0] === undefined ? undefined : a[0] !== "off" }), (r) => `地圖全揭露 ${r.on ? "開" : "關"}`) },
    debug: { usage: "debug", desc: "叫出浮動選單：拿記憶／精華、加金幣夢塵、升降等級品質", fn: () => toggleMenu(true) },
    gold: { usage: "gold <數量>", desc: "加金幣（負數＝扣）", fn: (a) => report(run({ type: "gold", amount: Number(a[0] ?? 1000) }), () => `金幣 ${getSession().run.gold}`) },
    dust: { usage: "dust <數量>", desc: "加夢塵（負數＝扣）", fn: (a) => report(run({ type: "dust", amount: Number(a[0] ?? 1000) }), () => `夢塵 ${getSession().run.dust}`) },
    give: {
      usage: "give <id或名稱> [等級/品質]", desc: "拿一個記憶（等級）或精華（品質），放在腳邊",
      fn: (a) => {
        const amount = a.length > 1 && !isNaN(Number(a[a.length - 1])) ? Number(a.pop()) : undefined;
        const def = findItem(a.join(" "));
        if (!def) return print(`✗ 找不到「${a.join(" ")}」`, "err");
        report(run({ type: "give", id: def.id, amount }), () => `拿到 ${t(def.nameKey)}（${def.id}）`);
      },
    },
    up: {
      usage: "up <q|w|e|r> [增減] ｜ up <槽> <插槽0-2> <增減>", desc: "記憶等級 ±（預設 +1）；三個參數＝那個插槽的精華品質 ±",
      fn: (a) => {
        const slot = (a[0] ?? "").toLowerCase();
        const gem = a.length >= 3;
        const op = gem ? { type: "upgrade", slot, index: Number(a[1]), delta: Number(a[2]) } : { type: "upgrade", slot, delta: Number(a[1] ?? 1) };
        report(run(op), (r) => (r.level !== undefined ? `${slot} 記憶 → 等級 ${r.level}` : `${slot}[${op.index}] 精華 → 品質 ${r.quality}`));
      },
    },
    heal: { usage: "heal", desc: "補滿生命", fn: () => report(run({ type: "heal" }), () => "生命補滿") },
    zone: { usage: "zone [區域id]", desc: "直接進入下一個區域；給 id 就進那一區（例 zone zone.pivotlight＝樞光庭）", fn: (a) => report(run({ type: "zone", id: a[0] }), (r) => `進入 ${t(content.get(r.zoneId).nameKey)}`) },
    fight: {
      usage: "fight <首領id或名稱>", desc: "直接打任何首領（含特殊首領），例 fight 三誓斷界者",
      fn: (a) => {
        const q = a.join(" ");
        const def = content.has(q) ? content.get(q) : content.all("enemy").filter((d) => d.boss).find((d) => t(d.nameKey) === q || t(d.nameKey).includes(q) || d.id.includes(q));
        if (!def) return print(`✗ 找不到首領「${q}」。首領：${content.all("enemy").filter((d) => d.boss).map((d) => t(d.nameKey)).join("、")}`, "err");
        report(run({ type: "fight", id: def.id }), () => `前往 ${t(def.nameKey)}`);
      },
    },
    boss: { usage: "boss", desc: "直接前往這一區的首領房", fn: () => report(run({ type: "boss" }), () => "前往首領房") },
    // ── 多人測試（只在多人遊戲中有用；drop／back／lag／mp 房主與客端都能用，其餘只有房主）──
    mp: {
      usage: "mp", desc: "多人：顯示連線狀態（房間、座位、每位玩家多久沒消息、模擬速度、收到幾份狀態、輸入排隊與畫面緩衝的數字）",
      fn: () => {
        const d = mpDebug();
        const st = d.status();
        if (st.role === "host") {
          print(`房主　房間 ${st.room}　模擬 ${st.rate === null ? "-" : st.rate.toFixed(0)}/秒　房間世代 ${st.epoch}　tick ${st.tick ?? "-"}`);
          for (const s of st.seats) print(`  座位 ${s.seat}${s.host ? "（房主）" : ""} ${s.name}　${{ ok: "連線中", away: "失聯", left: "已離開" }[s.state]}${s.host ? "" : `　${(s.silentMs / 1000).toFixed(1)} 秒沒消息　排隊輸入 ${s.queued}`}${s.op ? "　［有指令權限］" : ""}${s.bot ? "　［電腦代打］" : ""}${s.input ? `　等不到輸入 ${s.input.starved} 次／補走 ${s.input.caughtUp} 筆／放棄 ${s.input.skipped} 筆／緩衝 ${s.input.target} 筆` : ""}`);
        } else print(`客端　房間 ${st.room}　座位 ${st.seat}　${st.status}　房主 ${(st.silentMs / 1000).toFixed(1)} 秒沒消息　狀態 ${st.stats.snaps} 份／跳號 ${st.stats.gaps}／完整 ${st.stats.keyframes}　未確認輸入 ${st.unacked}（約 ${Math.round(st.unacked * 16.7)} 毫秒來回）`);
        if (st.role !== "host" && st.net) print(`  畫面：別人的位置晚 ${Math.round(st.net.buffer * 16.7)} 毫秒　到達時間抖動 ${st.net.jitterMs} 毫秒　房主速度 ${st.net.hostRate}/秒　往前推 ${st.net.extrapolated} 幀　停住等 ${st.net.underruns} 幀（卡頓時請把這兩行貼給開發者）`, "dim");
        const c = d.controls;
        if (c) print(`  這一邊：${c.muted ? "模擬斷線中" : "正常"}　延遲 ${c.lag}ms ±${c.jitter}`, "dim");
      },
    },
    drop: {
      usage: "drop [秒]", desc: "多人：模擬這一邊斷線（不收不送）。給秒數＝時間到自動恢復；不給＝直到 back。超過 5 秒房主判定失聯、60 秒離開",
      fn: (a) => { const c = controls(); c.mute(Number(a[0]) || 0); print(a[0] ? `✓ 模擬斷線 ${Number(a[0])} 秒` : "✓ 模擬斷線中（輸入 back 恢復）", "ok"); },
    },
    back: { usage: "back", desc: "多人：結束模擬斷線", fn: () => { controls().unmute(); print("✓ 恢復連線", "ok"); } },
    lag: {
      usage: "lag <毫秒> [抖動]", desc: "多人：這一邊送出的訊息加延遲（lag 0 取消）。例：lag 80 20",
      fn: (a) => { const c = controls(); c.setLag(Number(a[0]) || 0, Number(a[1]) || 0); print(`✓ 送出延遲 ${c.lag}ms ±${c.jitter}`, "ok"); },
    },
    dropseat: {
      usage: "dropseat <座位> [秒]", desc: "多人（房主）：假裝某位玩家斷線幾秒（預設 8；填 70 可以看他被移出這一局）。座位編號用 mp 看",
      fn: (a) => { const d = hostDebug(); const i = Number(a[0]), sec = Number(a[1]) || 8; if (!d.silenceSeat(i, sec)) throw new Error("沒有這個座位（房主自己不能用）"); print(`✓ 座位 ${i} 模擬斷線 ${sec} 秒`, "ok"); },
    },
    down: {
      usage: "down [座位]", desc: "多人（房主）：讓某位英雄倒地（不給座位＝自己）。清完房間後祭壇旁會出現遺魂",
      fn: (a) => { const d = hostDebug(); if (!d.down(Number(a[0]) || 0)) throw new Error("沒有這位英雄，或他已經倒地"); print("✓ 倒地", "ok"); },
    },
    revive: {
      usage: "revive [座位]", desc: "多人（房主）：救起倒地的英雄（滿血）",
      fn: (a) => { const d = hostDebug(); if (!d.revive(Number(a[0]) || 0)) throw new Error("他沒有倒地"); print("✓ 救起", "ok"); },
    },
    op: {
      usage: "op <座位> [off]", desc: "多人（房主）：給某位玩家測試控制台的權限（他就能用 clear、give、god…；加 off 收回）。座位編號用 mp 看",
      fn: (a) => { const d = hostDebug(); const i = Number(a[0]), on = a[1] !== "off"; if (!Number.isInteger(i) || !d.op(i, on)) throw new Error("沒有這個座位（房主自己本來就有權限）"); print(on ? `✓ 座位 ${i} 可以用測試指令了` : `✓ 已收回座位 ${i} 的權限`, "ok"); },
    },
    bot: {
      usage: "bot [on|off]｜bot <座位> [off]", desc: "電腦代為操作。不給座位＝自己（再輸入一次或 bot off 關掉；F9 也可以切換）；多人的房主可以指定座位（玩家不在時讓他的英雄繼續打）",
      fn: (a) => {
        if (a[0] !== undefined && /^\d+$/.test(a[0]) && Number(a[0]) > 0) { // 指定別人的座位（房主）
          const d = hostDebug(), i = Number(a[0]), on = a[1] !== "off";
          if (!d.bot(i, on)) throw new Error("沒有這個座位");
          return print(on ? `✓ 座位 ${i} 由電腦代打（bot ${i} off 交還）` : `✓ 座位 ${i} 交還給玩家`, "ok");
        }
        if (!bot) throw new Error("這裡不能切換電腦代打");
        const on = a[0] === "on" ? true : a[0] === "off" ? false : !bot.get();
        bot.set(on);
        print(on ? "✓ 電腦代為操作：開（bot off 關掉）" : "✓ 電腦代為操作：關", "ok");
      },
    },
    cls: { usage: "cls", desc: "清空控制台", fn: () => { log.innerHTML = ""; } },
  };

  function exec(line) {
    const parts = line.trim().split(/\s+/).filter(Boolean);
    if (!parts.length) return;
    print(`> ${line}`, "cmd");
    if (confirmReset) { // reset 的確認：只有 yes 才刪
      confirmReset = false;
      if (["yes", "y"].includes(parts[0].toLowerCase())) return wipeSaves();
      return print("已取消，存檔沒有動。", "dim");
    }
    if (parts[0].toLowerCase() === "cton") { // 隱藏指令：開放完整功能（不列在 help 裡）
      unlocked = true;
      return print("✓ 已開放完整功能（help 看全部指令）", "ok");
    }
    const cmd = available().includes(parts[0].toLowerCase()) ? COMMANDS[parts[0].toLowerCase()] : null;
    if (!cmd) return print(`✗ 沒有「${parts[0]}」這個指令（help 看可用的指令）`, "err");
    try { cmd.fn(parts.slice(1)); } catch (err) { print(`✗ ${err.message}`, "err"); }
  }

  input.addEventListener("keydown", (ev) => {
    ev.stopPropagation(); // 打字時不要觸發遊戲按鍵
    if (ev.code === "Enter") { const v = input.value; if (v.trim()) { history.push(v); hIndex = history.length; } input.value = ""; exec(v); }
    else if (ev.code === "ArrowUp") { hIndex = Math.max(0, hIndex - 1); input.value = history[hIndex] ?? ""; ev.preventDefault(); }
    else if (ev.code === "ArrowDown") { hIndex = Math.min(history.length, hIndex + 1); input.value = history[hIndex] ?? ""; ev.preventDefault(); }
    else if (ev.code === "Tab") {
      ev.preventDefault();
      const m = available().filter((k) => k.startsWith(input.value.trim().toLowerCase()));
      if (m.length === 1) input.value = m[0] + " "; else if (m.length) print(m.join("  "));
    } else if (ev.code === "Backquote" || ev.code === "Escape") { ev.preventDefault(); toggle(false); }
  });

  function toggle(v = !open) {
    open = v;
    root.classList.toggle("hidden", !open);
    if (open) { if (!log.childElementCount) print("控制台：help 看可用的指令。~ 或 Esc 關閉。", "dim"); setTimeout(() => input.focus(), 0); }
    else input.blur();
  }

  // ---------- debug 浮動選單 ----------
  function toggleMenu(v = !menu) {
    if (!v) { menu?.remove(); menu = null; return; }
    if (menu) return;
    menu = el(`<div class="devmenu">
      <div class="dm-head"><b>DEBUG</b><span class="dm-tabs"><button data-tab="skill" class="on">記憶</button><button data-tab="essence">精粹</button><button data-tab="res">資源</button><button data-tab="up">升級</button></span><button class="dm-x">×</button></div>
      <div class="dm-body"></div></div>`);
    document.body.appendChild(menu);
    const body = menu.querySelector(".dm-body");
    let tab = "skill", filter = "", amount = { skill: 1, essence: 100 };
    const draw = () => {
      menu.querySelectorAll(".dm-tabs button").forEach((b) => b.classList.toggle("on", b.dataset.tab === tab));
      if (tab === "skill" || tab === "essence") {
        const list = content.all(tab).filter((d) => !filter || t(d.nameKey).includes(filter) || d.id.includes(filter));
        body.innerHTML = `<div class="dm-tools"><input class="dm-filter" placeholder="搜尋名稱或 id" value="${esc(filter)}"/><label>${tab === "skill" ? "等級" : "品質"} <input class="dm-amt" type="number" value="${amount[tab]}" min="1"/></label></div>
          <div class="dm-list">${list.map((d) => `<button class="dm-item r-${d.rarity ?? "common"}" data-id="${d.id}" title="${esc(d.id)}">${iconImg(d)}<span>${esc(t(d.nameKey))}</span></button>`).join("")}</div>`;
        const f = body.querySelector(".dm-filter");
        f.oninput = () => { filter = f.value.trim(); const pos = f.selectionStart; draw(); const nf = body.querySelector(".dm-filter"); nf.focus(); nf.setSelectionRange(pos, pos); };
        body.querySelector(".dm-amt").oninput = (e) => { amount[tab] = Math.max(1, Number(e.target.value) || 1); };
        body.querySelectorAll(".dm-item").forEach((b) => (b.onclick = () => report(run({ type: "give", id: b.dataset.id, amount: amount[tab] }), () => `拿到 ${t(content.get(b.dataset.id).nameKey)}`)));
      } else if (tab === "res") {
        const r = getSession()?.run;
        body.innerHTML = `<div class="dm-res">${["gold", "dust"].map((k) => `<div class="dm-resrow"><span>${k === "gold" ? "金幣" : "夢塵"} <b>${r?.[k] ?? 0}</b></span><input type="number" value="1000" data-k="${k}"/><button data-k="${k}" data-s="1">＋</button><button data-k="${k}" data-s="-1">－</button></div>`).join("")}
          <div class="dm-resrow"><button data-op="god">god ${getSession()?.devGod ? "（開）" : "（關）"}</button><button data-op="nocd">nocd ${getSession()?.devNoCd ? "（開）" : "（關）"}</button><button data-op="butcher">butcher</button><button data-op="clear">clear</button><button data-op="heal">heal</button><button data-op="freeTravel">自由傳送 ${r?.devFreeTravel ? "（開）" : "（關）"}</button></div>
          <div class="dm-resrow"><span>放置</span><select data-spawn>${Object.entries(SPAWN_KINDS).map(([k, v]) => `<option value="${k}">${v}</option>`).join("")}</select><button data-spawnbtn>放在面前</button></div></div>`;
        body.querySelectorAll("button[data-k]").forEach((b) => (b.onclick = () => { const n = Number(body.querySelector(`input[data-k="${b.dataset.k}"]`).value) || 0; report(run({ type: b.dataset.k, amount: n * Number(b.dataset.s) }), () => "OK"); draw(); }));
        body.querySelectorAll("button[data-op]").forEach((b) => (b.onclick = () => { report(run({ type: b.dataset.op }), () => b.dataset.op + " OK"); draw(); }));
        body.querySelector("[data-spawnbtn]").onclick = () => { const kind = body.querySelector("[data-spawn]").value; report(run({ type: "spawn", kind }), (r) => `放了 ${r.name}`); };
      } else {
        const r = getSession()?.run;
        if (!r) { body.innerHTML = `<p class="dm-empty">先開始一局</p>`; return; }
        body.innerHTML = `<div class="dm-up">${ACTIVE_SLOTS.map((slot) => {
          const sk = r.equipment.slots[slot];
          const gems = r.equipment.gems[slot];
          return `<div class="dm-slot"><div class="dm-sk">${iconImg(sk ? content.get(sk.id) : null)}<span>${slot.toUpperCase()}　${sk ? esc(t(content.get(sk.id).nameKey)) : "（空）"}</span>${sk ? `<b>等級 ${sk.level ?? 1}</b><button data-slot="${slot}" data-d="-1">－</button><button data-slot="${slot}" data-d="1">＋</button><button data-slot="${slot}" data-d="5">＋5</button>` : ""}</div>
            ${gems.map((g, i) => (g ? `<div class="dm-gem">${iconImg(content.get(g.id))}<span>${esc(t(content.get(g.id).nameKey))}</span><b>品質 ${g.quality}</b><button data-slot="${slot}" data-i="${i}" data-d="-10">－10</button><button data-slot="${slot}" data-i="${i}" data-d="10">＋10</button><button data-slot="${slot}" data-i="${i}" data-d="100">＋100</button></div>` : "")).join("")}</div>`;
        }).join("")}</div>`;
        body.querySelectorAll("button[data-slot]").forEach((b) => (b.onclick = () => { report(run({ type: "upgrade", slot: b.dataset.slot, index: b.dataset.i === undefined ? undefined : Number(b.dataset.i), delta: Number(b.dataset.d) }), () => "OK"); draw(); }));
      }
    };
    menu.querySelectorAll(".dm-tabs button").forEach((b) => (b.onclick = () => { tab = b.dataset.tab; draw(); }));
    menu.querySelector(".dm-x").onclick = () => toggleMenu(false);
    menu.addEventListener("keydown", (ev) => ev.stopPropagation());
    // 拖曳標題列移動
    const head = menu.querySelector(".dm-head");
    head.addEventListener("pointerdown", (ev) => {
      if (ev.target.closest("button")) return;
      const r = menu.getBoundingClientRect(), dx = ev.clientX - r.left, dy = ev.clientY - r.top;
      const move = (e) => { menu.style.left = `${e.clientX - dx}px`; menu.style.top = `${e.clientY - dy}px`; menu.style.right = "auto"; };
      const up = () => { window.removeEventListener("pointermove", move); window.removeEventListener("pointerup", up); };
      window.addEventListener("pointermove", move); window.addEventListener("pointerup", up);
    });
    draw();
  }

  return {
    toggle,
    get open() { return open; },
    /** 滑鼠在選單或控制台上時，遊戲不要吃掉點擊。 */
    get capturing() { return open || !!menu?.matches(":hover"); },
    exec,
  };
}
