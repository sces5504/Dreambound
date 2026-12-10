// 敵人的動作狀態（只給畫面用）：把模擬裡「正在放哪一招、走到哪個階段」換成新風格繪製器看得懂的姿勢。
// 只讀實體、不在實體上寫任何東西（不改模擬）；多人客端也一樣（動作資料有同步）。
// 唯一的記憶是 lastStrike（畫面自己的）：出手姿勢最後一次出現的時間，用來把手收回來——就算招式已經結束。
// 呼叫者：enemy_pose.js 的 enemyPose。繪製器怎麼用這些欄位：src/render/sprites/style_kit.js 的 motion。

// 招式階段的名字分三類（名字來自 src/sim/enemies/ 與 src/sim/batches/zone_*.js 的 startAction）。沒列到的一律當「收招」。
// 這兩個集合是全遊戲共用的：加名字前先確認別區沒有把同一個名字用成相反的意思；有衝突就用繪製器自己的表（phaseKinds）蓋過去。
/** 蓄勢：身體收起來、武器往後拉，進度 0 → 1。 */
const WINDUP = new Set(["windup", "charge", "call", "channel", "rise", "mark", "aim", "lane", "warn", "seek", "roar", "cast", "lock", "crouch", "stomp", "settle", "descend", "decide"]);
/** 出手中：整段維持「打出去」的姿勢（衝刺、跳躍、連發…）。 */
const HOLD = new Set(["dash", "jump", "blink", "strike", "throw", "volley", "shoot", "sweep", "barrage", "air", "thrust", "spin", "slam", "storm", "teleport", "shift", "land",
  "second", "leap", "bite", "push", "curve", "fan", "rush", "fly"]);
const HOLD_PREFIX = /^(wave|fall|lines|seed|step)/;

/**
 * over＝這隻繪製器自己的「階段名稱 → windup／hold／loop／strike／rest」（沒有就看上面兩個共用集合）；只想改某一招的某個階段就寫「招式名稱.階段名稱」。
 * loop＝跟 hold 一樣維持出手姿勢，但循環格數 cycle 照走（0..15）。strike＝沒有蓄勢的瞬發招式：這個階段一開始就是出手姿勢，停一下再收回。
 */
export function phaseKind(name, over, moveName) { // 也給 src/audio/boss_moves.js 用（首領出手的聲音對上出手姿勢）
  if (!name) return "none";
  const own = over?.[`${moveName}.${name}`] ?? over?.[name];
  if (own) return own;
  if (WINDUP.has(name) || name.startsWith("track")) return "windup";
  if (HOLD.has(name) || HOLD_PREFIX.test(name)) return "hold";
  return "rest";
}

const STRIKE_SECONDS = 0.14; // 「蓄勢完直接命中」的招式（咬擊、砸地）：命中後出手姿勢停留多久
const RECOVER_SECONDS = 0.4; // 出手之後收回平常姿勢要多久（招式的收招比這個短也照樣收完，不會突然跳回待機）
const RECOVER_WALKING = 0.2; // 招式結束馬上開始走的話，收快一點（不然會維持出手姿勢滑行）
const FPS = 8; // 樣板 A：動作每秒 8 格（src/render/sprites/style.js 的 fps）

/** 實體物件 → { at: 畫面時間, move }：最後一次畫出手姿勢的時刻。WeakMap：實體消失就自動清掉，不同世界的實體也不會撞在一起。 */
const lastStrike = new WeakMap();

const clamp01 = (v) => (Number.isFinite(v) ? Math.max(0, Math.min(1, v)) : 0);
/** 進度切成 steps 格（精靈快取才不會每幀一張）。 */
const quantize = (v, steps) => Math.round(clamp01(v) * steps) / steps;

/**
 * 實體 → 姿勢 { state, t, cycle, move }。
 *   state：idle／walk／windup／attack／recover；t：這個狀態的進度（已切格）；cycle：走路與呼吸的循環格數；
 *   move：這一招的動作樣式（moveKinds＝繪製器檔案裡「招式名稱 → 樣式」的表；沒有表或沒列到＝""）。
 * time＝畫面時鐘（秒）：輪播走路與呼吸、計算出手後收回的進度。
 * phaseKinds＝這隻自己的階段分類（選用；同一個階段名字在這隻身上的意思跟共用集合不一樣時才給）。
 */
export function enemyAnim(e, world, time, moveKinds = null, phaseKinds = null) {
  const now = Number.isFinite(time) ? time : 0;
  const beat = Math.floor(now * FPS + (Number(e.id) || 0));
  const loop = (state) => ({ state, t: 0, cycle: beat % (state === "walk" ? 4 : 16), move: "" });
  const a = e.action;
  const striking = (t, move) => { lastStrike.set(e, { at: now, move }); return { state: "attack", t, cycle: 0, move }; };
  /** 沒在蓄勢也沒在出手：剛出過手就收回，不然走路或待機。 */
  const settling = () => {
    const s = lastStrike.get(e);
    if (s) {
      const k = (now - s.at) / (e.moving && !a ? RECOVER_WALKING : RECOVER_SECONDS);
      if (k >= 0 && k < 1) return { state: "recover", t: Math.floor(k * 4) / 4, cycle: 0, move: s.move };
      lastStrike.delete(e);
    }
    return loop(e.moving ? "walk" : "idle");
  };
  if (!a) return settling();
  const move = moveKinds?.[a.name] ?? "";
  const kind = phaseKind(a.phaseName, phaseKinds, a.name);
  const before = phaseKind(a.phases?.[a.index - 1]?.name, phaseKinds, a.name); // 上一個階段是哪一類（客端也有 phases 的名字）
  const since = Number.isFinite(a.t) ? Math.max(0, a.t) : 0; // 這個階段已經過了幾秒

  if (kind === "windup") {
    lastStrike.delete(e);
    if (before === "windup") return { state: "windup", t: 1, cycle: 0, move }; // 連續兩段蓄勢（標記 → 蓄力）：第二段維持收到底，不重來
    const left = Math.max(0, ((a.until ?? 0) - (world.enemyClock ?? 0)) / 60); // until 是敵人時鐘的 tick（每秒 60）
    return { state: "windup", t: quantize(since / (since + left), 6), cycle: 0, move };
  }
  if (kind === "hold") return striking(1, move);
  if (kind === "loop") { lastStrike.set(e, { at: now, move }); return { state: "attack", t: 1, cycle: beat % 16, move }; } // 出手中但圖要繼續動（滾動、浮空的長引導）
  // 收招：蓄勢完直接命中的招式（沒有「出手中」的階段）與瞬發招式（strike），先把打出去的姿勢停一下，再收回
  if ((before === "windup" || kind === "strike") && since < STRIKE_SECONDS) return striking(since < STRIKE_SECONDS / 2 ? 0.5 : 1, move);
  return settling();
}

/** 召喚物上一幀還在蓄勢（實體 → 樣式）：蓄勢結束的那一刻用它知道「剛出手」。 */
const summonWound = new WeakMap();
/** 召喚物剛出手的時刻（實體 → { at, move }）。 */
const summonStruck = new WeakMap();
const LEAP_PREP_TICKS = 12; // 月契狼起跳前的準備（skill.moon_pact_leap 的 leapPrep 0.2 秒；只影響蓄勢姿勢收多快）

/**
 * 英雄召喚物（輕語的葉犬、月契狼）→ 姿勢，欄位同 enemyAnim。它們的動作資料跟敵人不一樣（src/sim/batches/heroes_more_summons.js）：
 *   普攻＝{ kind: "attack", t, windup }（都是 tick；蓄勢完當下判定，action 直接清掉，沒有「出手中」的階段）→ 蓄勢、出手姿勢停一下、收回。
 *   月契狼的跳躍＝{ kind: "leap", phaseName: "windup" → "dash" }（heroes_more_nachia.js）→ 蹬低、整段伸展、落地收回。
 * 呼叫者：draw_world.js 的 enemyPose。
 */
/** 召喚物原地轉一圈（星座「迴斬契」的月獸撕裂；skill_fx.js 收到 strike.spin 事件時呼叫）：seconds 秒內左右快速翻面＋出手姿勢。 */
const summonSpin = new Map(); // 實體 id → { at, seconds }
export function startSummonSpin(id, time, seconds) { summonSpin.set(id, { at: time, seconds }); }

export function summonAnim(e, time) {
  const now = Number.isFinite(time) ? time : 0;
  const spin = summonSpin.get(e.id);
  if (spin) {
    const k = (now - spin.at) / spin.seconds;
    if (k >= 0 && k < 1) return { state: "attack", t: k < 0.5 ? 0.5 : 1, cycle: 0, move: "bite", facingLeft: Math.floor(k * 6) % 2 === 1 }; // 轉一圈＝左右翻 6 次
    summonSpin.delete(e.id);
  }
  const beat = Math.floor(now * FPS + (Number(e.id) || 0));
  const a = e.action;
  if (a?.kind === "leap") {
    summonWound.delete(e);
    if (a.phaseName === "dash") { lastStrike.set(e, { at: now, move: "leap" }); return { state: "attack", t: 1, cycle: 0, move: "leap" }; }
    return { state: "windup", t: quantize(a.t / LEAP_PREP_TICKS, 4), cycle: 0, move: "leap" };
  }
  if (a?.kind === "attack") {
    summonWound.set(e, "bite");
    return { state: "windup", t: quantize(a.t / Math.max(1, a.windup), 4), cycle: 0, move: "bite" };
  }
  if (summonWound.has(e)) { // 上一幀還在蓄勢、現在沒有動作＝剛咬下去（被暈眩打斷的不算）
    if (!e.statuses?.stun) summonStruck.set(e, { at: now, move: summonWound.get(e) });
    summonWound.delete(e);
  }
  const hit = summonStruck.get(e);
  if (hit) {
    const since = now - hit.at;
    if (since >= 0 && since < STRIKE_SECONDS) { lastStrike.set(e, { at: now, move: hit.move }); return { state: "attack", t: since < STRIKE_SECONDS / 2 ? 0.5 : 1, cycle: 0, move: hit.move }; }
    summonStruck.delete(e);
  }
  const s = lastStrike.get(e);
  if (s) {
    const k = (now - s.at) / (e.moving ? RECOVER_WALKING : RECOVER_SECONDS);
    if (k >= 0 && k < 1) return { state: "recover", t: Math.floor(k * 4) / 4, cycle: 0, move: s.move };
    lastStrike.delete(e);
  }
  const state = e.moving ? "walk" : "idle";
  return { state, t: 0, cycle: beat % (state === "walk" ? 4 : 16), move: "" };
}
