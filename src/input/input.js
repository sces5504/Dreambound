// 輸入：鍵盤滑鼠 → 每 tick 一份「命令」（與測試、機器人同格式）。
// 預設按鍵（規格觀察到的一組）：WASD 移動、滑鼠瞄準、左鍵普攻、右鍵＝技能槽 1（q）、Q＝槽 2（w）、E＝槽 3（e）、R＝槽 4（r）、
// 空白鍵或 Shift 迴避、F 互動／撿起、G 拆解。Ctrl 編輯模式由 UI 處理（src/ui/）。
// 瞄準座標由顯示層換算成世界座標並量化到 1/16 格（不含鏡頭震動，重播一致）。

import { quantize } from "../sim/geometry.js";
import { t } from "../content/locale.js";

const Q = (v) => quantize(v, 1 / 16);

/** 按鍵顯示名稱（HUD、提示、標題共用同一份；改按鍵時一起改這裡）。q/w/e/r 是邏輯技能槽 1–4。 */
export const KEY_LABELS = { attack: t("key.mouseLeft"), q: t("key.mouseRight"), w: "Q", e: "E", r: "R", dodge: t("key.space"), interact: "F", dismantle: "G", edit: "Ctrl", pause: "Esc", move: "WASD" };

export function createInput(canvas, screenToWorld) {
  const keys = new Set();
  const pressed = new Set(); // 這一 tick 之前新按下的動作
  let mouseX = 0, mouseY = 0, mouseDown = false;
  let enabled = true;
  let mouseEnabled = true; // 編輯配裝面板開著時，滑鼠留給介面

  const actionOf = (code) => ({
    KeyQ: "w", KeyE: "e", KeyR: "r", Space: "dodge", ShiftLeft: "dodge", ShiftRight: "dodge", KeyF: "interact", KeyG: "dismantle",
  })[code];

  window.addEventListener("keydown", (ev) => {
    if (ev.repeat) return;
    keys.add(ev.code);
    const a = actionOf(ev.code) ?? (ev.key === "Shift" ? "dodge" : undefined); // 有些輸入裝置只給 key 不給 code
    if (a) pressed.add(a);
    if (["Space", "ArrowUp", "ArrowDown"].includes(ev.code)) ev.preventDefault();
  });
  window.addEventListener("keyup", (ev) => keys.delete(ev.code));
  window.addEventListener("blur", () => { keys.clear(); mouseDown = false; });
  canvas.addEventListener("mousemove", (ev) => { mouseX = ev.clientX; mouseY = ev.clientY; });
  window.addEventListener("mousemove", (ev) => { mouseX = ev.clientX; mouseY = ev.clientY; });
  canvas.addEventListener("mousedown", (ev) => {
    if (!mouseEnabled) return;
    if (ev.button === 0) { mouseDown = true; pressed.add("attack"); } // 快速點擊也至少揮一刀
    if (ev.button === 2) pressed.add("q");
  });
  window.addEventListener("mouseup", (ev) => { if (ev.button === 0) mouseDown = false; });
  canvas.addEventListener("contextmenu", (ev) => ev.preventDefault());

  return {
    set enabled(v) { enabled = v; if (!v) { keys.clear(); mouseDown = false; pressed.clear(); } },
    get enabled() { return enabled; },
    set mouseEnabled(v) { mouseEnabled = v; if (!v) mouseDown = false; },
    /** 取出這個 tick 的命令。 */
    command() {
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
