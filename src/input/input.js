// 輸入：鍵盤滑鼠 → 每 tick 一份「命令」（與測試、機器人同格式）。
// 預設按鍵（規格觀察到的一組）：WASD 移動、滑鼠瞄準、左鍵普攻、右鍵＝技能槽 1（q）、Q＝槽 2（w）、E＝槽 3（e）、R＝槽 4（r）、
// 空白鍵或 Shift 迴避、F 互動／撿起、G 拆解。Ctrl 編輯模式由 UI 處理（src/ui/）。
// 瞄準座標由顯示層換算成世界座標並量化到 1/16 格（不含鏡頭震動，重播一致）。

import { quantize } from "../sim/geometry.js";
import { t } from "../content/locale.js";

const Q = (v) => quantize(v, 1 / 16);

/** 按鍵顯示名稱（HUD、提示、標題共用同一份；改按鍵時一起改這裡）。q/w/e/r 是邏輯技能槽 1–4。 */
export const KEY_LABELS = { attack: t("key.mouseLeft"), q: t("key.mouseRight"), w: "Q", e: "E", r: "R", dodge: t("key.space"), interact: "F", dismantle: "G", edit: "Ctrl", pause: "Esc", move: "WASD" };

/** 分解要按住 G 幾秒（使用者 2026-12-01：要按住一下下才分解）。 */
export const DISMANTLE_HOLD = 0.45;

export function createInput(canvas, screenToWorld) {
  const keys = new Set();
  const pressed = new Set(); // 這一 tick 之前新按下的動作
  let mouseX = 0, mouseY = 0, mouseDown = false;
  let enabled = true;
  let mouseEnabled = true; // 編輯配裝面板開著時，滑鼠留給介面

  const actionOf = (code) => ({
    KeyQ: "w", KeyE: "e", KeyR: "r", Space: "dodge", ShiftLeft: "dodge", ShiftRight: "dodge", KeyF: "interact",
  })[code];
  // G（分解）要按住一下才送出（使用者 2026-12-01）：按住 DISMANTLE_HOLD 秒 → 送出一次 dismantle；中途放開就取消。
  // 只在輸入層計時，模擬收到的還是同一個 dismantle 指令（回放、機器人不變）。
  // 計時只算「同一個目標」（main.js 用 holdKeyOf 告訴這裡現在按住 G 會拆哪一件）：旁邊沒有東西時不計時、換了目標就從頭算——
  // 不然對著 A 按到一半走到 B 旁邊，B 會沿用進度馬上被拆掉（2026-12-03 修）。
  // tapDismantle：main.js 設成 true 時（多人的過房提案進行中、旁邊沒有東西可拆）按一下 G 就送出（＝取消提案），不用按住。
  let holdStart = 0, holdFired = false, holdKey = null, holdKeyOf = () => "any", tapDismantle = false;
  // 蓄力＝按住（使用者 2026-12-05：「按住才蓄力，放掉就相當於目前的再按一次」）：模擬照舊只收「再按一次」。
  //   每 tick 看：這個槽正在蓄力（main.js 的 chargingOf）而按鍵已經放開 → 送一次按下＝放出。用「現況」判斷而不是放開那一瞬間，
  //   快速點一下（蓄力在下一 tick 才開始）、多人客端（蓄力晚一點才回來）都對；送出後還在蓄力就隔 RELEASE_RESEND 毫秒再送（按鍵被吃掉時的保險）。
  //   1 秒：多人客端看到的蓄力狀態晚一個來回，間隔太短會在房主已經放出之後又多按一次。
  const RELEASE_RESEND = 1000;
  let chargingOf = () => false, rightDown = false;
  const releaseSent = {};
  const slotHeld = (slot) => (slot === "q" ? rightDown : keys.has({ w: "KeyQ", e: "KeyE", r: "KeyR" }[slot]));
  const syncHold = () => {
    const key = holdKeyOf() ?? null;
    if (key === holdKey) return;
    holdKey = key;
    if (holdStart) holdStart = performance.now(); // 換了目標：從頭計時
  };
  const holding = () => holdStart && !holdFired && holdKey !== null && keys.has("KeyG");

  window.addEventListener("keydown", (ev) => {
    if (ev.repeat) return;
    keys.add(ev.code);
    if (ev.code === "KeyG") { holdStart = performance.now(); holdFired = false; if (tapDismantle && enabled) { holdFired = true; pressed.add("dismantle"); } }
    const a = actionOf(ev.code) ?? (ev.key === "Shift" ? "dodge" : undefined); // 有些輸入裝置只給 key 不給 code
    if (a) pressed.add(a);
    if (["Space", "ArrowUp", "ArrowDown"].includes(ev.code)) ev.preventDefault();
  });
  window.addEventListener("keyup", (ev) => { keys.delete(ev.code); if (ev.code === "KeyG") holdStart = 0; });
  window.addEventListener("blur", () => { keys.clear(); mouseDown = false; rightDown = false; });
  canvas.addEventListener("mousemove", (ev) => { mouseX = ev.clientX; mouseY = ev.clientY; });
  window.addEventListener("mousemove", (ev) => { mouseX = ev.clientX; mouseY = ev.clientY; });
  canvas.addEventListener("mousedown", (ev) => {
    if (!mouseEnabled) return;
    if (ev.button === 0) { mouseDown = true; pressed.add("attack"); } // 快速點擊也至少揮一刀
    if (ev.button === 2) { rightDown = true; pressed.add("q"); }
  });
  window.addEventListener("mouseup", (ev) => { if (ev.button === 0) mouseDown = false; if (ev.button === 2) rightDown = false; });
  canvas.addEventListener("contextmenu", (ev) => ev.preventDefault());

  return {
    set enabled(v) { enabled = v; if (!v) { keys.clear(); mouseDown = false; rightDown = false; pressed.clear(); } },
    get enabled() { return enabled; },
    set mouseEnabled(v) { mouseEnabled = v; if (!v) mouseDown = false; },
    /** G 按住的進度 0–1（0＝沒在按或已送出）；HUD 的圈與按住音效用。 */
    get dismantleHold() { syncHold(); return holding() ? Math.min(1, (performance.now() - holdStart) / 1000 / DISMANTLE_HOLD) : 0; },
    /** fn()＝現在按住 G 會拆的那一件的代號（物品 uid、"held"；沒有＝null）。沒設＝不分目標（舊行為）。 */
    set holdKeyOf(fn) { holdKeyOf = fn; },
    set tapDismantle(v) { tapDismantle = !!v; },
    /** fn(slot)＝自己的英雄這個槽正在蓄力（放開按鍵＝放出）。 */
    set chargingOf(fn) { chargingOf = fn; },
    /** 取出這個 tick 的命令。 */
    command() {
      syncHold();
      if (holding() && performance.now() - holdStart >= DISMANTLE_HOLD * 1000) { holdFired = true; pressed.add("dismantle"); }
      const now = performance.now();
      for (const slot of ["q", "w", "e", "r"]) {
        if (!chargingOf(slot) || slotHeld(slot)) { releaseSent[slot] = 0; continue; }
        if (now - (releaseSent[slot] || 0) >= RELEASE_RESEND) { pressed.add(slot); releaseSent[slot] = now; }
      }
      let mx = 0, my = 0;
      if (keys.has("KeyA") || keys.has("ArrowLeft")) mx -= 1;
      if (keys.has("KeyD") || keys.has("ArrowRight")) mx += 1;
      if (keys.has("KeyW") || keys.has("ArrowUp")) my -= 1;
      if (keys.has("KeyS") || keys.has("ArrowDown")) my += 1;
      if (mx && my) { mx *= Math.SQRT1_2; my *= Math.SQRT1_2; }
      const aim = screenToWorld(mouseX, mouseY);
      const cmd = {
        mx: Q(mx), my: Q(my), ax: Q(aim.x), ay: Q(aim.y),
        attack: enabled && (mouseDown || pressed.has("attack")),
        q: pressed.has("q"), w: pressed.has("w"), e: pressed.has("e"), r: pressed.has("r"),
        dodge: pressed.has("dodge"), interact: pressed.has("interact"), dismantle: pressed.has("dismantle"),
      };
      pressed.clear();
      if (!enabled) return { ...cmd, mx: 0, my: 0, attack: false, q: false, w: false, e: false, r: false, dodge: false, interact: false, dismantle: false };
      return cmd;
    },
    isDown: (code) => keys.has(code),
  };
}
