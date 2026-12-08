// 事件目錄（架構整理第 3 輪；規格 GitHub #21，施工筆記 docs/arch/R3_EVENT_CATALOG.md）：模擬發出的每一個事件——名稱、誰發出、什麼時候發出。
// 事件是模擬對外的 interface：畫面（src/render/event_fx.js 與它轉交的模組）、音效（src/audio/event_sounds.js）、介面、連線都只靠它。
// 新增一個事件：在這裡登記（名稱、誰發出、一句話）→ 要不要特效（配方表加一筆或寫專屬分支）→ 音效表一列（有聲音或刻意安靜）。
// 模擬不讀這個檔案做任何決定。測試執行器（tests/run_all.mjs）把 checkEvent 掛到 emit 上：整套測試期間每一個發出的事件都要在這裡，
// 不在就讓那個測試失敗；tests/event_catalog.test.mjs 再檢查原始碼裡每個發出位置的名稱都在這裡、這裡每個名稱都找得到發出處。
// 呼叫者：tests/run_all.mjs、tests/event_catalog.test.mjs、tools/event_inventory.mjs。

/** 誰發出：sim＝房間裡的模擬（src/sim）；run＝一局的流程（src/run：撿東西、祭壇、編輯配裝、過房…）。兩邊都會發的寫 "sim run"。 */
export const FROM = { sim: "房間模擬", run: "一局流程" };

// 依主題分組，組內大致照名稱的前綴排。每一列：[名稱, 誰發出, 什麼時候發出]。
const SECTIONS = [
  ["英雄的動作與技能", [
    ["swing", "sim", "近戰普攻揮出（揮空也發）；index＝連段第幾下"],
    ["swing.resolve", "sim", "近戰普攻的判定結算（命中另外發 hit）"],
    ["shot", "sim", "遠程普攻射出"],
    ["thrust", "sim", "突刺類位移出手（迅突、刺擊）"],
    ["cast", "sim", "技能或位移起手（skill＝哪一種）；畫面與連線預演都看它"],
    ["dodge", "sim", "迴避開始（不代表躲掉傷害）"],
    ["parry", "sim", "格擋反擊成功"],
    ["block", "sim", "擋下一次攻擊"],
    ["resolve.end", "sim", "決意結束"],
    ["skill.fx", "sim", "所有記憶的統一特效事件（skill_kit 發；phase＝起手、命中…，外觀照記憶資料的特效配方）"],
    ["spin.tick", "sim", "旋轉斬每一圈"],
    ["spin.end", "sim", "旋轉斬結束"],
    ["bomb.throw", "sim", "英雄丟出炸彈"],
    ["wall.slam", "sim", "被擊退的敵人撞牆（撞牆傷害之前）"],
    ["chain", "sim", "連鎖閃電跳了一串（points＝經過的點）"],
    ["mark", "sim", "英雄被動的標記換了目標（targetId 0＝清掉）"],
    ["marks.refill", "sim", "英雄被動把所有標記補滿"],
    ["pip", "sim", "被動標記的層數變化（pips＝剩幾層）"],
    ["vanguard.finish", "sim", "先鋒權疊滿後的終結一擊"],
    ["summon.spawn", "sim", "英雄的召喚物出現"],
    ["hero.pay", "sim", "用生命支付（技能或精華的代價，不是受傷）"],
  ]],
  ["命中、傷害與狀態", [
    ["hit", "sim", "一次正式命中（英雄、敵人、召喚物都是）；揮空不發"],
    ["death", "sim", "敵人（或道具類敵人）死亡一次；英雄的死亡看 hero.death"],
    ["heal", "sim", "回血（reason＝來源）"],
    ["shield", "sim", "得到護盾"],
    ["status", "sim", "狀態上身或刷新（status＝哪一種、on＝開始）"],
    ["stagger", "sim", "失衡（招式被打斷而且暈住）"],
    ["essence.proc", "sim", "精華的被動觸發（subKind＝精華或觸發的種類）"],
  ]],
  ["範圍、預警與投射物", [
    ["telegraph", "sim", "延遲判定區出現（預警的範圍與形狀）"],
    ["telegraph.move", "sim", "會移動的預警換了位置"],
    ["telegraph.cancel", "sim", "預警收掉（expired＝到期，傷害由出手者自己判定）"],
    ["area.hit", "sim", "延遲判定區落下（範圍傷害結算）"],
    ["projectile.spawn", "sim", "投射物射出"],
    ["projectile.end", "sim", "投射物結束（命中、消失或撞牆）"],
  ]],
  ["英雄的一生", [
    ["hero.spawn", "sim", "英雄進房出現"],
    ["hero.rebuild", "sim", "配裝變更後英雄重建"],
    ["exp.gain", "sim", "得到經驗"],
    ["hero.levelUp", "sim", "英雄升級"],
    ["hero.oneShotSave", "sim", "單次致命傷害保護救了一命（留 15% 生命，每房一次）"],
    ["hero.bossHeal", "sim", "打倒首領後 3 秒回滿血"],
    ["hero.death", "sim", "英雄倒下（單人＝這局結束；多人另見 hero.down）"],
    ["hero.down", "sim", "多人：英雄倒地等人救"],
    ["hero.revive", "sim", "多人：倒地的英雄被救起"],
    ["soul.appear", "sim", "多人：倒下的隊友留下靈魂"],
    ["soul.use", "sim", "多人：使用魂燈"],
  ]],
  ["敵人", [
    ["spawn", "sim", "敵人開始出現（孵化中）"],
    ["spawn.done", "sim", "敵人孵化完成"],
    ["enemy.action", "sim", "敵人開始一招（action＝招式名稱；圖鑑預覽用它找每招第一次出現）"],
    ["enemy.charge", "sim", "敵人蓄力（seconds 秒後出手；breakable＝打得斷）"],
    ["enemy.interrupt", "sim", "敵人的招式被打斷（蓄力的光與記號要收掉）"],
    ["enemy.dash", "sim", "敵人衝撞"],
    ["enemy.rush", "sim", "敵人突進"],
    ["enemy.jump", "sim", "敵人跳起（seconds 秒後落地）"],
    ["enemy.land", "sim", "敵人落地"],
    ["enemy.blink", "sim", "敵人瞬移"],
    ["enemy.camo", "sim", "敵人隱身或現身（on）"],
    ["enemy.stalk", "sim", "敵人潛行接近"],
    ["enemy.rage", "sim", "敵人狂暴"],
    ["enemy.roarPulse", "sim", "敵人咆哮的震波"],
    ["enemy.summon", "sim", "敵人召喚小怪"],
    ["enemy.whirl", "sim", "敵人開始旋轉"],
    ["enemy.whirlTick", "sim", "敵人旋轉的每一圈"],
    ["enemy.beamGrow", "sim", "會長出來的光束（長度 from → to）"],
    ["beast.grab", "sim", "野獸抓住英雄"],
    ["beast.bite", "sim", "野獸撲咬（big＝大口）"],
    ["bomb.explode", "sim", "炸彈爆開"],
    ["hunter.buff", "sim", "獵人增益上身（被獵人佔領的房間）"],
    ["hunter.welcome", "sim", "獵人的迎接波開始"],
    ["hunter.welcomeDone", "sim", "獵人的迎接波結束"],
  ]],
  ["首領", [
    ["boss.intro", "sim", "首領登場"],
    ["boss.phase", "sim", "首領轉階段或狂暴"],
    ["boss.charge", "sim", "首領蓄力"],
    ["boss.ultimate", "sim", "首領的大招（畫面上方的招式名稱橫幅）"],
    ["boss.mark", "sim", "首領點名一位英雄"],
    ["boss.beam", "sim", "首領的光束"],
    ["boss.sweep", "sim", "首領的旋轉光掃"],
    ["boss.blades", "sim", "首領的懸鋒"],
    ["boss.blink", "sim", "首領瞬移"],
    ["boss.jump", "sim", "首領跳起"],
    ["boss.land", "sim", "首領落地"],
    ["boss.roar", "sim", "首領咆哮"],
    ["boss.burst", "sim", "首領爆發"],
    ["boss.sealWave", "sim", "封印崩解的波（起手）"],
    ["boss.sealStrike", "sim", "封印崩解落下"],
    ["boss.partnerDown", "sim", "雙首領之一倒下（另一位狂暴）"],
    ["ink.phantom", "sim", "墨影分身出現"],
    ["ink.spear", "sim", "墨矛擲出"],
    ["ink.volley", "sim", "齊射（墨簷哨）"],
    ["ink.zone", "sim", "持續區域落下（style＝箭雨、燃燒、冰地、黑洞…）"],
    ["inkStrike.hit", "sim", "天擊命中"],
    ["lampseer.stage", "sim", "洞燈司祭換階段（燈火換色）"],
    ["lava.roar", "sim", "熔脊首領咆哮"],
    ["lava.breath", "sim", "熔岩吐息"],
    ["lava.ground", "sim", "地面變成熔岩"],
    ["lava.chain", "sim", "熔岩鎖鏈連起兩個敵人"],
    ["lava.shield", "sim", "熔脊首領架起熔岩護盾"],
    ["lava.shieldBreak", "sim", "熔岩護盾破碎"],
    ["primusDoor.knock", "sim", "敲樞光庭的門"],
    ["trioath.ending", "sim", "三誓斷界者的結局演出（stage＝哪一段）"],
  ]],
  ["小頭目與幻膚", [
    ["miniboss.spawn", "sim run", "小頭目出現"],
    ["miniboss.cast", "sim", "小頭目的特技（蓄力或放出）"],
    ["miniboss.zone", "sim", "冰環的區域"],
    ["miniboss.orb", "sim", "法球射出一顆"],
    ["miniboss.thornFly", "sim", "血棘飛出"],
    ["miniboss.bleed", "sim", "血棘讓英雄流血"],
    ["mirage.apply", "sim", "幻膚上身"],
    ["mirage.break", "sim", "幻膚被打破"],
    ["mirage.charge", "sim", "幻膚怪的特殊攻擊蓄力"],
    ["mirage.stomp", "sim", "幻膚踐踏"],
    ["mirage.missile", "sim", "幻膚飛彈"],
    ["mirage.protect", "sim", "幻膚庇護給其他怪物護盾"],
    ["mirage.protectedHit", "sim", "幻膚庇護擋下一擊"],
    ["mirage.shieldBreak", "sim", "幻膚的護盾破碎"],
    ["mirage.heroStun", "sim", "英雄被幻膚暈眩"],
    ["mirage.silenced", "sim", "英雄被封語"],
    ["mirage.delusional", "sim", "英雄陷入迷惘"],
    ["mirage.delusionIgnored", "sim", "迷惘被忽略（這次沒生效）"],
    ["mirage.healReduced", "sim", "迷惘讓治療減少"],
  ]],
  ["房間的流程", [
    ["room.enter", "sim", "進房（房間建好）"],
    ["encounter.start", "sim", "遭遇開始"],
    ["wave.start", "sim", "下一波開始"],
    ["door.seal", "sim", "封門（進戰鬥）"],
    ["door.open", "sim", "門打開"],
    ["section.clear", "sim", "一個區段清完"],
    ["room.clear", "sim", "清房"],
    ["exit.open", "sim", "出口打開"],
    ["link.warp", "sim", "區段之間傳送"],
    ["camera.cue", "sim", "運鏡指令（首領推鏡等）"],
    ["cutscene.start", "sim", "過場開始"],
    ["cutscene.end", "sim", "過場結束"],
    ["cutscene.skip", "sim", "略過過場"],
    ["cutscene.vote", "sim", "多人：投票略過過場"],
  ]],
  ["房間修飾器與房間道具", [
    ["prop.break", "sim", "打碎礦石或道具（subKind＝道具種類，例 dreamStone）"],
    ["guidance.use", "run", "使用指引祭壇"],
    ["guidance.burst", "sim", "指引祭壇 1 秒後的回復圈"],
    ["smallSoul.gain", "run", "得到小魂"],
    ["smallSoul.hit", "sim", "小魂打中敵人"],
    ["anitya.pray", "run", "無常祭壇祈禱一次"],
    ["cat.pet", "run", "摸商人的貓"],
    ["windTrail", "sim", "風痕（純畫面）"],
    ["rmm.warp", "sim", "房間修飾器的傳送"],
    ["rmm.stardust", "sim", "星塵"],
    ["rmm.starfall", "sim", "星落"],
    ["rmm.dreamBurst", "sim", "夢爆（big＝大的）"],
    ["rmm.stoneBroken", "sim", "打碎夢魘之石"],
    ["rmm.spawnerBroken", "sim", "打碎伏擊召喚陣"],
    ["rmm.ambushShot", "sim", "伏擊射手射擊"],
    ["rmm.hunterArrive", "sim", "獵人抵達"],
    ["rmm.curseLifted", "run", "詛咒解除"],
    ["rmm.goldLoss", "sim", "詛咒扣金幣"],
    ["rmm.dustLoss", "sim", "詛咒扣夢塵"],
    ["rmm.use", "run", "房間道具互動（道具的結果沒有寫 event 時的預設名稱）"],
    ["rmm.open", "run", "打開房間道具（憎恨祭壇翻開選項、墜星祭壇…這些沒有專屬名稱的）"],
    ["rmm.chaos", "run", "混沌祭壇或料理鍋的選項生效"],
    ["rmm.pot", "run", "罐子：拿金幣並開啟挑戰"],
    ["rmm.stash", "run", "寶藏（jackpot＝大獎）"],
    ["rmm.gold", "run", "憎恨祭壇給金幣"],
    ["rmm.dust", "run", "憎恨祭壇給夢塵"],
    ["rmm.hatredChoose", "run", "憎恨祭壇選了一項（strength＞0＝帶詛咒）"],
    ["rmm.identity", "run", "換被動的祭壇"],
    ["rmm.strayMemory", "run", "迷途記憶的道具（node＝它指向的地圖節點）"],
    ["rmm.disintegrate", "run", "崩解祭壇（拿生命換金幣與夢塵）"],
    ["rmm.artifact", "run", "拿到遺物"],
    ["rmm.ascend", "run", "昇華祭壇把一件升級"],
    ["rmm.destinyReroll", "run", "命運祭壇重抽"],
    ["rmm.mawUpgrade", "run", "末日之口升級一件"],
    ["rmm.devoured", "run", "末日之口吞掉一件"],
    ["lucid.marsh", "run", "宿命沼的苦難之種選項"],
  ]],
  ["詛咒與清醒夢", [
    ["curse.anchorDrop", "sim", "心錨落下"],
    ["curse.anchorSnap", "sim", "心錨的鍊子扯斷"],
    ["curse.seal", "sim", "技能被詛咒封住"],
    ["curse.silence", "sim", "被詛咒沉默"],
    ["curse.sleepwalk", "sim", "夢遊"],
    ["curse.smite", "sim", "詛咒的天罰"],
    ["curse.zap", "sim", "詛咒的電擊"],
    ["lucid.levelUp", "sim", "清醒夢：升級"],
    ["lucid.lifeline", "sim", "清醒夢：假的救命索"],
    ["lucid.scales", "sim", "清醒夢：魚鱗"],
    ["lucid.whispers", "sim", "清醒夢：低語"],
    ["lucid.whispersAnger", "sim", "清醒夢：低語發怒"],
  ]],
  ["金幣、物品與一局的流程", [
    ["gold.gain", "sim", "得到金幣"],
    ["gold.lose", "sim", "失去金幣（星座的代價）"],
    ["gold.spend", "sim", "花金幣（記憶的代價）"],
    ["dust.gain", "sim", "得到夢塵"],
    ["orb.drop", "sim", "掉出回復球（regen＝回復球；沒有＝其他寶珠）"],
    ["orb.pickup", "sim", "撿到回復球"],
    ["orb.expire", "sim", "回復球消失"],
    ["item.drop", "run", "物品掉到地上"],
    ["item.pickup", "run", "撿起物品（subKind＝記憶或精華；merged＝合併升級）"],
    ["item.buy", "run", "向商人買東西"],
    ["item.sell", "run", "賣出一件"],
    ["item.dismantle", "run", "拆解一件"],
    ["loadout.change", "run", "配裝變更成功"],
    ["loadout.denied", "run", "配裝變更被拒（reason＝原因）"],
    ["shop.refresh", "run", "刷新商店"],
    ["shrine.appear", "run", "祭壇出現"],
    ["shrine.use", "run", "啟動祭壇"],
    ["bossSoul.take", "run", "多人：一位玩家用首領之魂升級一件"],
    ["bossSoul.burst", "run", "首領之魂爆開（全員用過）"],
    ["chaos.appear", "run", "混沌祭壇出現"],
    ["dreamRift.appear", "run", "夢裂出現"],
    ["dreamRift.confirm", "run", "確認進夢裂"],
    ["exit.confirm", "run", "在出口確認離開"],
    ["well.hint", "run", "升級之井的提示"],
    ["coop.give", "run", "多人：把金幣或夢塵給隊友"],
    ["travel.propose", "run", "多人：有人提議過房"],
    ["travel.ready", "run", "多人：一位玩家準備好過房"],
    ["travel.cancel", "run", "多人：過房取消"],
    ["travel.go", "run", "真的過房"],
    ["tutorial.step", "sim run", "教學換下一步"],
    ["tutorial.lessonDone", "run", "教學完成一課"],
    ["tutorial.statue", "sim", "教學的雕像"],
  ]],
];

/**
 * 名稱寫在資料裡的事件：房間道具互動、編輯操作的結果 { ok: true, event: "…" }（src/run/session.js 用 r.event 發出）。名稱 → 寫在哪些檔案。
 */
export const DATA_EVENTS = {
  "item.drop": ["src/run/room_props.js"],
  "lucid.marsh": ["src/run/lucid_run.js"],
  "rmm.artifact": ["src/run/room_props.js"],
  "rmm.ascend": ["src/run/room_props.js"],
  "rmm.chaos": ["src/run/gem_effects.js", "src/run/room_props.js"],
  "rmm.destinyReroll": ["src/run/room_props.js"],
  "rmm.devoured": ["src/run/room_props.js"],
  "rmm.disintegrate": ["src/run/room_props.js"],
  "rmm.dust": ["src/run/room_props.js"],
  "rmm.gold": ["src/run/room_props.js"],
  "rmm.hatredChoose": ["src/run/room_props.js"],
  "rmm.identity": ["src/run/room_props.js"],
  "rmm.mawUpgrade": ["src/run/room_props.js"],
  "rmm.open": ["src/run/room_props.js"],
  "rmm.pot": ["src/run/room_props.js"],
  "rmm.stash": ["src/run/room_props.js"],
  "rmm.strayMemory": ["src/run/room_props.js"],
};

/** 名稱是算出來的發出位置（emit 的名稱不是字串）：每一處可能產生的名稱全部列在這裡。expr 要跟原始碼一字不差（tests/event_catalog.test.mjs 比對）。 */
export const COMPUTED = [
  { at: "src/sim/batches/zone_despair_boss_hard.js", expr: 'i % 4 === 0 ? "boss.land" : "enemy.land"', names: ["boss.land", "enemy.land"], why: "絕望首領（困難）落下的石塊：每四塊一塊算首領的大落地" },
  { at: "src/sim/curses.js", expr: 'gold ? "rmm.goldLoss" : "rmm.dustLoss"', names: ["rmm.goldLoss", "rmm.dustLoss"], why: "詛咒（src/sim/curses.js 的命運類詛咒）：扣金幣或夢塵" },
  { at: "src/sim/tutorial.js", expr: 'closed ? "door.seal" : "door.open"', names: ["door.seal", "door.open"], why: "教學房的門：關上或打開" },
  { at: "src/run/session.js", expr: 'op.type === "sell" ? "item.sell" : "item.dismantle"', names: ["item.sell", "item.dismantle"], why: "編輯配裝：賣出或拆解" },
  { at: "src/run/session.js", expr: 'r.event', names: Object.keys(DATA_EVENTS), why: "編輯配裝的結果帶的 event（名稱寫在資料裡，見 DATA_EVENTS）" },
  { at: "src/run/session.js", expr: 'r.event ?? "rmm.use"', names: [...Object.keys(DATA_EVENTS), "rmm.use"], why: "房間道具互動的結果帶的 event（見 DATA_EVENTS；沒寫＝rmm.use；item.drop 不從這裡發）" },
];

const BY_NAME = new Map();
const PROBLEMS = []; // 目錄自己寫錯的地方（重複的名稱、不認得的發出者、沒寫說明、算出來的名稱沒登記）；tests/event_catalog.test.mjs 要求是空的
for (const [section, rows] of SECTIONS) for (const [name, from, desc] of rows) {
  if (BY_NAME.has(name)) PROBLEMS.push(`「${name}」登記了兩次`);
  if (!/^[a-zA-Z]\w*(\.\w+)*$/.test(name)) PROBLEMS.push(`「${name}」不像事件名稱（英文、用 . 分段）`);
  if (!from.split(" ").every((f) => f in FROM)) PROBLEMS.push(`「${name}」的發出者「${from}」不是 ${Object.keys(FROM).join("／")}`);
  if (!desc) PROBLEMS.push(`「${name}」沒寫什麼時候發出`);
  BY_NAME.set(name, { name, from: from.split(" "), desc, section, computedAt: [] });
}
for (const c of COMPUTED) for (const name of c.names) {
  if (BY_NAME.has(name)) BY_NAME.get(name).computedAt.push(`${c.at}：${c.expr}`);
  else PROBLEMS.push(`${c.at} 會算出「${name}」，但目錄裡沒有這個名稱`);
}

/** 目錄自己的問題（空的＝沒問題）。 */
export function catalogProblems() {
  return [...PROBLEMS];
}

/** 全部事件（照目錄的順序）：[{ name, from: ["sim"|"run"], desc, section, computedAt: [名稱是從哪個運算式算出來的] }]。 */
export function allEvents() {
  return [...BY_NAME.values()];
}

/** 一個事件的資料；不在目錄＝null。 */
export function eventInfo(name) {
  return BY_NAME.get(name) ?? null;
}

/** 檢查一個已經發出的事件（emit 之後的樣子）：沒問題＝null，有問題＝一句說明（指到這個檔案）。這一版只檢查名稱。 */
export function checkEvent(event) {
  if (!BY_NAME.has(event?.kind)) return `事件「${event?.kind}」不在事件目錄裡：到 src/sim/event_catalog.js 登記（名稱、誰發出、一句話說明），再決定要不要特效與聲音`;
  return null;
}
