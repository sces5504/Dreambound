// 敵人的動作狀態（只給畫面用）：把模擬裡「正在放哪一招、走到哪個階段」換成新風格繪製器看得懂的姿勢。
// 只讀實體、不寫任何東西（不改模擬）；同樣的實體狀態一定算出同樣的結果，多人客端也一樣（動作資料有同步）。
// 呼叫者：draw_world.js 的 enemyPose。繪製器怎麼用這些欄位：src/render/sprites/style_kit.js 的 motion。

// 招式階段的名字分三類（名字來自 src/sim/enemies/ 與 src/sim/batches/zone_*.js 的 startAction）。沒列到的一律當「收招」。
/** 蓄勢：身體收起來、武器往後拉，進度 0 → 1。 */
const WINDUP = new Set(["windup", "charge", "call", "channel", "rise", "mark", "aim", "lane", "warn", "seek", "roar", "cast"]);
/** 出手中：整段維持「打出去」的姿勢（衝刺、跳躍、連發…）。 */
const HOLD = new Set(["dash", "jump", "blink", "strike", "throw", "volley", "shoot", "sweep", "barrage", "air", "thrust", "spin", "slam", "stomp", "storm", "step", "teleport", "shift", "land"]);
const HOLD_PREFIX = /^(wave|fall|lines|seed)/;

function phaseKind(name) {
  if (!name) return "none";
  if (WINDUP.has(name) || name.startsWith("track")) return "windup";
  if (HOLD.has(name) || HOLD_PREFIX.test(name)) return "hold";
  return "rest";
}

const STRIKE_SECONDS = 0.14; // 「蓄勢完直接命中」的招式（咬擊、砸地）：命中後出手姿勢停留多久
const RECOVER_SECONDS = 0.4; // 收回平常姿勢要多久（招式的收招比這個長就站著等，比這個短就被下一個動作接走）
const FPS = 8; // 樣板 A：動作每秒 8 格（src/render/sprites/style.js 的 fps）

const clamp01 = (v) => (Number.isFinite(v) ? Math.max(0, Math.min(1, v)) : 0);
/** 進度切成 steps 格（精靈快取才不會每幀一張）。 */
const quantize = (v, steps) => Math.round(clamp01(v) * steps) / steps;

/**
 * 實體 → 姿勢 { state, t, cycle, move }。
 *   state：idle／walk／windup／attack／recover；t：這個狀態的進度（已切格）；cycle：走路與呼吸的循環格數；
 *   move：這一招的動作樣式（moveKinds＝繪製器檔案裡「招式名稱 → 樣式」的表；沒有表或沒列到＝""）。
 * time＝畫面時鐘（秒），只用來輪播走路與呼吸。
 */
export function enemyAnim(e, world, time, moveKinds = null) {
  const beat = Math.floor((Number.isFinite(time) ? time : 0) * FPS + (Number(e.id) || 0));
  const loop = (state) => ({ state, t: 0, cycle: ((beat % (state === "walk" ? 4 : 16)) + 16) % 16, move: "" });
  const resting = () => loop(e.moving ? "walk" : "idle");
  const a = e.action;
  if (!a) return resting();
  const move = moveKinds?.[a.name] ?? "";
  const kind = phaseKind(a.phaseName);
  const before = phaseKind(a.phases?.[a.index - 1]?.name); // 上一個階段是哪一類（客端也有 phases 的名字）
  const since = Number.isFinite(a.t) ? Math.max(0, a.t) : 0; // 這個階段已經過了幾秒

  if (kind === "windup") {
    if (before === "windup") return { state: "windup", t: 1, cycle: 0, move }; // 連續兩段蓄勢（標記 → 蓄力）：第二段維持收到底，不重來
    const left = Math.max(0, ((a.until ?? 0) - (world.enemyClock ?? 0)) / 60); // until 是敵人時鐘的 tick（每秒 60）
    return { state: "windup", t: quantize(since / (since + left), 6), cycle: 0, move };
  }
  if (kind === "hold") return { state: "attack", t: 1, cycle: 0, move };
  // 收招：先把「打出去」的姿勢停一下（只有蓄勢完直接命中的招式需要，衝刺類在衝的時候已經是出手姿勢），再收回
  const strike = before === "windup" ? STRIKE_SECONDS : 0;
  if (before === "windup" && since < strike) return { state: "attack", t: since < strike / 2 ? 0.5 : 1, cycle: 0, move };
  if ((before === "windup" || before === "hold") && since < strike + RECOVER_SECONDS) {
    return { state: "recover", t: Math.floor(clamp01((since - strike) / RECOVER_SECONDS) * 4) / 4, cycle: 0, move };
  }
  return resting();
}
