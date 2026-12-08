// 事件目錄（架構整理第 3 輪；規格 GitHub #21，施工筆記 docs/arch/R3_EVENT_CATALOG.md）：模擬發出的每一個事件——名稱、誰發出、什麼時候發出。
// 事件是模擬對外的 interface：畫面（src/render/event_fx.js 與它轉交的模組）、音效（src/audio/event_sounds.js）、介面、連線都只靠它。
// 新增一個事件：在這裡登記（名稱、誰發出、一句話、欄位）→ 要不要特效（配方表加一筆或寫專屬分支）→ 音效表一列（有聲音或刻意安靜）。
// 模擬不讀這個檔案做任何決定。測試執行器（tests/run_all.mjs）把 checkEvent 掛到 emit 上：整套測試期間每一個發出的事件都要在這裡，
// 名稱不在、少了一定有的欄位、多了這裡沒寫的欄位，都讓那個測試失敗；tests/event_catalog.test.mjs 再檢查原始碼裡每個發出位置的名稱都在這裡、這裡每個名稱都找得到發出處。
// 呼叫者：tests/run_all.mjs、tests/event_catalog.test.mjs、tools/event_inventory.mjs。

/** 誰發出：sim＝房間裡的模擬（src/sim）；run＝一局的流程（src/run：撿東西、祭壇、編輯配裝、過房…）。兩邊都會發的寫 "sim run"。 */
export const FROM = { sim: "房間模擬", run: "一局流程" };

/**
 * 欄位照「發出之後、消費者看到的樣子」寫（src/sim/world.js 的 emit 會加東西）：
 *   - 每個事件都有的共通欄位寫在 COMMON_FIELDS，不要在每個事件重寫；
 *   - 發出時資料裡如果有 kind（例：道具的種類），emit 把它改放到 subKind——所以欄位寫 subKind，不寫 kind；
 *   - heroId：多人時 emit 自動加（有焦點英雄、資料沒帶時），所以每個事件都可以有；發出處自己一定會帶的才寫進 must。
 */
export const COMMON_FIELDS = {
  must: ["kind", "seq", "tick"], // kind＝事件名稱；seq＝這個世界第幾個事件；tick＝發出的 tick
  may: ["heroId"], // 哪位英雄的（多人自動加）
};

// 依主題分組，組內大致照名稱的前綴排。每一列：[名稱, 誰發出, 什麼時候發出, { must: "一定有的欄位", may: "有時有的欄位" }]（欄位用空白分開；沒有就省略）。
const SECTIONS = [
  ["英雄的動作與技能", [
    ["swing", "sim", "近戰普攻揮出（揮空也發）；index＝連段第幾下", { must: "heroId index dir heavy range arcDeg x y" }],
    ["swing.resolve", "sim", "近戰普攻的判定結算（命中另外發 hit）", { must: "heroId index hits dir" }],
    ["shot", "sim", "遠程普攻射出", { must: "heroId x y dir crit style extra empowered" }],
    ["thrust", "sim", "突刺類位移出手（迅突、刺擊）", { must: "heroId x y dir length width hits" }],
    ["cast", "sim", "技能或位移起手（skill＝哪一種）；畫面與連線預演都看它", { must: "heroId skill x y", may: "dir stage physical seconds targetId distance duration" }],
    ["dodge", "sim", "迴避開始（不代表躲掉傷害）", { must: "heroId x y dir distance skillId" }],
    ["parry", "sim", "格擋反擊成功", { must: "heroId x y dir blades" }],
    ["block", "sim", "擋下一次攻擊", { must: "x y dir", may: "entityId first" }],
    ["resolve.end", "sim", "決意結束", { must: "heroId" }],
    ["skill.fx", "sim", "所有記憶的統一特效事件（skill_kit 發；phase＝起手、命中…，外觀照記憶資料的特效配方）", { must: "skillId phase", may: "x y stacks seconds empowered shape success r halfArc dir targetId power distance inner count length charge index tx ty secondary quiet stage physical heavy crit form reveal summonId centerX centerY single variant entityId squash" }],
    ["spin.tick", "sim", "旋轉斬每一圈", { must: "heroId x y r ry" }],
    ["spin.end", "sim", "旋轉斬結束", { must: "heroId" }],
    ["bomb.throw", "sim", "英雄丟出炸彈", { must: "fromX fromY x y seconds" }],
    ["wall.slam", "sim", "被擊退的敵人撞牆（撞牆傷害之前）", { must: "x y" }],
    ["chain", "sim", "連鎖閃電跳了一串（points＝經過的點）", { must: "points" }],
    ["mark", "sim", "英雄被動的標記換了目標（targetId 0＝清掉）", { must: "targetId", may: "stacks" }],
    ["marks.refill", "sim", "英雄被動把所有標記補滿", { must: "heroId" }],
    ["pip", "sim", "被動標記的層數變化（pips＝剩幾層）", { must: "targetId pips x y" }],
    ["vanguard.finish", "sim", "先鋒權疊滿後的終結一擊", { must: "targetId x y" }],
    ["summon.spawn", "sim", "英雄的召喚物出現", { must: "entityId contentId x y subKind", may: "teleport" }],
    ["hero.pay", "sim", "用生命支付（技能或精華的代價，不是受傷）", { must: "heroId amount x y" }],
  ]],
  ["命中、傷害與狀態", [
    ["hit", "sim", "一次正式命中（英雄、敵人、召喚物都是）；揮空不發", { must: "targetId sourceId amount absorbed crit dmgType x y dir heavy tag targetTeam element slot dot", may: "targetType" }],
    ["death", "sim", "敵人（或道具類敵人）死亡一次；英雄的死亡看 hero.death", { must: "targetId contentId x y team boss miniBoss", may: "vanish" }],
    ["heal", "sim", "回血（reason＝來源）", { must: "targetId amount x y reason" }],
    ["shield", "sim", "得到護盾", { may: "targetId amount x y" }],
    ["status", "sim", "狀態上身或刷新（status＝哪一種、on＝開始）", { must: "targetId status on", may: "stacks" }],
    ["stagger", "sim", "失衡（招式被打斷而且暈住）", { must: "entityId x y" }],
    ["essence.proc", "sim", "精華的被動觸發（subKind＝精華或觸發的種類）", { must: "subKind x y", may: "dir r seconds" }],
  ]],
  ["範圍、預警與投射物", [
    ["telegraph", "sim", "延遲判定區出現（預警的範圍與形狀）", { must: "areaId shape style clock startTick hitTick", may: "sourceId team element beam zone" }],
    ["telegraph.move", "sim", "會移動的預警換了位置", { must: "areaId x y" }],
    ["telegraph.cancel", "sim", "預警收掉（expired＝到期，傷害由出手者自己判定）", { must: "areaId", may: "expired" }],
    ["area.hit", "sim", "延遲判定區落下（範圍傷害結算）", { must: "areaId shape style team tag", may: "element" }],
    ["projectile.spawn", "sim", "投射物射出", { must: "projId style x y dir team" }],
    ["projectile.end", "sim", "投射物結束（命中、消失或撞牆）", { must: "projId style x y reason team" }],
  ]],
  ["英雄的一生", [
    ["hero.spawn", "sim", "英雄進房出現", { must: "heroId x y" }],
    ["hero.rebuild", "sim", "配裝變更後英雄重建", { must: "heroId" }],
    ["exp.gain", "sim", "得到經驗", { must: "amount x y" }],
    ["hero.levelUp", "sim", "英雄升級", { must: "heroId level x y" }],
    ["hero.oneShotSave", "sim", "單次致命傷害保護救了一命（留 15% 生命，每房一次）", { must: "heroId x y" }],
    ["hero.bossHeal", "sim", "打倒首領後 3 秒回滿血", { must: "heroId x y seconds" }],
    ["hero.death", "sim", "英雄倒下（單人＝這局結束；多人另見 hero.down）", { must: "x y" }],
    ["hero.down", "sim", "多人：英雄倒地等人救", { must: "heroId x y byId" }],
    ["hero.revive", "sim", "多人：倒地的英雄被救起", { must: "heroId x y ratio" }],
    ["soul.appear", "sim", "多人：倒下的隊友留下靈魂", { must: "entityId heroId x y" }],
    ["soul.use", "sim", "多人：使用魂燈", { must: "x y heroId byId" }],
  ]],
  ["敵人", [
    ["spawn", "sim", "敵人開始出現（孵化中）", { must: "entityId contentId x y elite miniBoss boss spawnTicks" }],
    ["spawn.done", "sim", "敵人孵化完成", { must: "entityId" }],
    ["enemy.action", "sim", "敵人開始一招（action＝招式名稱；圖鑑預覽用它找每招第一次出現）", { must: "entityId action" }],
    ["enemy.charge", "sim", "敵人蓄力（seconds 秒後出手；breakable＝打得斷）", { must: "entityId seconds", may: "rage" }],
    ["enemy.interrupt", "sim", "敵人的招式被打斷（蓄力的光與記號要收掉）", { must: "entityId action" }],
    ["enemy.dash", "sim", "敵人衝撞", { must: "entityId dir", may: "boss x y" }],
    ["enemy.rush", "sim", "敵人突進", { must: "entityId x y dir r ahead seconds" }],
    ["enemy.jump", "sim", "敵人跳起（seconds 秒後落地）", { must: "entityId fromX fromY toX toY seconds" }],
    ["enemy.land", "sim", "敵人落地", { must: "x y", may: "entityId" }],
    ["enemy.blink", "sim", "敵人瞬移", { must: "entityId fromX fromY toX toY", may: "style" }],
    ["enemy.camo", "sim", "敵人隱身或現身（on）", { must: "entityId on" }],
    ["enemy.stalk", "sim", "敵人潛行接近", { must: "entityId seconds" }],
    ["enemy.rage", "sim", "敵人狂暴", { must: "entityId", may: "x y seconds" }],
    ["enemy.roarPulse", "sim", "敵人咆哮的震波", { must: "entityId x y" }],
    ["enemy.summon", "sim", "敵人召喚小怪", { must: "entityId" }],
    ["enemy.whirl", "sim", "敵人開始旋轉", { must: "entityId x y r seconds element" }],
    ["enemy.whirlTick", "sim", "敵人旋轉的每一圈", { must: "entityId x y r element" }],
    ["enemy.beamGrow", "sim", "會長出來的光束（長度 from → to）", { must: "entityId x y dir from to seconds" }],
    ["beast.grab", "sim", "野獸抓住英雄", { must: "entityId x y" }],
    ["beast.bite", "sim", "野獸撲咬（big＝大口）", { must: "entityId x y dir big" }],
    ["bomb.explode", "sim", "炸彈爆開", { must: "x y r" }],
    ["hunter.buff", "sim", "獵人增益上身（被獵人佔領的房間）", { must: "entityId x y" }],
    ["hunter.welcome", "sim", "獵人的迎接波開始", { must: "x y waves" }],
    ["hunter.welcomeDone", "sim", "獵人的迎接波結束", { must: "x y" }],
  ]],
  ["首領", [
    ["boss.intro", "sim", "首領登場", { must: "entityId contentId x y", may: "dual" }],
    ["boss.phase", "sim", "首領轉階段或狂暴", { must: "entityId x y rage" }],
    ["boss.charge", "sim", "首領蓄力", { must: "entityId seconds", may: "x y move" }],
    ["boss.ultimate", "sim", "首領的大招（畫面上方的招式名稱橫幅）", { must: "subKind", may: "entityId" }],
    ["boss.mark", "sim", "首領點名一位英雄", { must: "targetId seconds", may: "entityId" }],
    ["boss.beam", "sim", "首領的光束", { must: "x y dir length", may: "seconds laneId entityId" }],
    ["boss.sweep", "sim", "首領的旋轉光掃", { must: "entityId x y start sweep seconds length width" }],
    ["boss.blades", "sim", "首領的懸鋒", { must: "entityId count" }],
    ["boss.blink", "sim", "首領瞬移", { must: "entityId fromX fromY toX toY" }],
    ["boss.jump", "sim", "首領跳起", { must: "entityId", may: "toX toY" }],
    ["boss.land", "sim", "首領落地", { must: "x y", may: "entityId shieldBreak wallStun" }],
    ["boss.roar", "sim", "首領咆哮", { must: "entityId x y" }],
    ["boss.burst", "sim", "首領爆發", { must: "entityId count" }],
    ["boss.sealWave", "sim", "封印崩解的波（起手）", { must: "entityId seconds circles" }],
    ["boss.sealStrike", "sim", "封印崩解落下", { must: "x y" }],
    ["boss.partnerDown", "sim", "雙首領之一倒下（另一位狂暴）", { must: "x y survivorId" }],
    ["ink.phantom", "sim", "墨影分身出現", { must: "x y seconds", may: "dir sourceId" }],
    ["ink.spear", "sim", "墨矛擲出", { must: "x y" }],
    ["ink.volley", "sim", "齊射（墨簷哨）", { must: "x y tx ty" }],
    ["ink.zone", "sim", "持續區域落下（style＝箭雨、燃燒、冰地、黑洞…）", { must: "x y r seconds", may: "style sourceId" }],
    ["inkStrike.hit", "sim", "天擊命中", { must: "x y r" }],
    ["lampseer.stage", "sim", "洞燈司祭換階段（燈火換色）", { must: "entityId stage x y" }],
    ["lava.roar", "sim", "熔脊首領咆哮", { must: "entityId x y" }],
    ["lava.breath", "sim", "熔岩吐息", { must: "entityId seconds" }],
    ["lava.ground", "sim", "地面變成熔岩", { must: "x y r seconds skill" }],
    ["lava.chain", "sim", "熔岩鎖鏈連起兩個敵人", { must: "fromId toId x y" }],
    ["lava.shield", "sim", "熔脊首領架起熔岩護盾", { must: "entityId pillars" }],
    ["lava.shieldBreak", "sim", "熔岩護盾破碎", { must: "entityId x y" }],
    ["primusDoor.knock", "sim", "敲樞光庭的門", { must: "x y" }],
    ["trioath.ending", "sim", "三誓斷界者的結局演出（stage＝哪一段）", { must: "stage", may: "x y seconds" }],
  ]],
  ["小頭目與幻膚", [
    ["miniboss.spawn", "sim run", "小頭目出現", { must: "entityId contentId x y effect" }],
    ["miniboss.cast", "sim", "小頭目的特技（蓄力或放出）", { must: "entityId effect phase x y", may: "seconds r" }],
    ["miniboss.zone", "sim", "冰環的區域", { must: "areaId x y r seconds" }],
    ["miniboss.orb", "sim", "法球射出一顆", { must: "entityId x y tx ty seconds" }],
    ["miniboss.thornFly", "sim", "血棘飛出", { must: "x y tx ty seconds" }],
    ["miniboss.bleed", "sim", "血棘讓英雄流血", { must: "targetId x y seconds" }],
    ["mirage.apply", "sim", "幻膚上身", { must: "entityId skin x y" }],
    ["mirage.break", "sim", "幻膚被打破", { must: "entityId skin x y dir" }],
    ["mirage.charge", "sim", "幻膚怪的特殊攻擊蓄力", { must: "entityId seconds r skin" }],
    ["mirage.stomp", "sim", "幻膚踐踏", { must: "entityId dir seconds" }],
    ["mirage.missile", "sim", "幻膚飛彈", { must: "entityId x y tx ty seconds skin" }],
    ["mirage.protect", "sim", "幻膚庇護給其他怪物護盾", { must: "entityId sourceId" }],
    ["mirage.protectedHit", "sim", "幻膚庇護擋下一擊", { must: "entityId sourceId x y" }],
    ["mirage.shieldBreak", "sim", "幻膚的護盾破碎", { must: "x y amount" }],
    ["mirage.heroStun", "sim", "英雄被幻膚暈眩", { must: "x y seconds" }],
    ["mirage.silenced", "sim", "英雄被封語", { must: "x y seconds" }],
    ["mirage.delusional", "sim", "英雄陷入迷惘", { must: "x y stacks first" }],
    ["mirage.delusionIgnored", "sim", "迷惘被忽略（這次沒生效）", { must: "x y" }],
    ["mirage.healReduced", "sim", "迷惘讓治療減少", { must: "x y stacks" }],
  ]],
  ["房間的流程", [
    ["room.enter", "sim", "進房（房間建好）", { must: "roomId nodeType w h" }],
    ["encounter.start", "sim", "遭遇開始", { must: "subKind waves", may: "section" }],
    ["wave.start", "sim", "下一波開始", { must: "index total count" }],
    ["door.seal", "sim", "封門（進戰鬥）", { may: "section doors tutorial" }],
    ["door.open", "sim", "門打開", { may: "section tutorial" }],
    ["section.clear", "sim", "一個區段清完", { must: "section left" }],
    ["room.clear", "sim", "清房", { must: "altar x y boss" }],
    ["exit.open", "sim", "出口打開", { must: "x y" }],
    ["link.warp", "sim", "區段之間傳送", { must: "fromX fromY x y" }],
    ["camera.cue", "sim", "運鏡指令（首領推鏡等）", { must: "focus zoom seconds", may: "shape" }],
    ["cutscene.start", "sim", "過場開始", { must: "id seconds skippable shots title letterbox" }],
    ["cutscene.end", "sim", "過場結束", { must: "id skipped" }],
    ["cutscene.skip", "sim", "略過過場", { must: "id" }],
    ["cutscene.vote", "sim", "多人：投票略過過場", { must: "id votes need" }],
  ]],
  ["房間修飾器與房間道具", [
    ["prop.break", "sim", "打碎礦石或道具（subKind＝道具種類，例 dreamStone）", { must: "x y subKind gold dust" }],
    ["guidance.use", "run", "使用指引祭壇", { must: "x y heal" }],
    ["guidance.burst", "sim", "指引祭壇 1 秒後的回復圈", { must: "x y r" }],
    ["smallSoul.gain", "run", "得到小魂", { must: "x y stacks" }],
    ["smallSoul.hit", "sim", "小魂打中敵人", { must: "x y i" }],
    ["anitya.pray", "run", "無常祭壇祈禱一次", { must: "x y count need challenge" }],
    ["cat.pet", "run", "摸商人的貓", { must: "x y gained" }],
    ["windTrail", "sim", "風痕（純畫面）", { must: "x y dir length" }],
    ["rmm.warp", "sim", "房間修飾器的傳送", { must: "id x y dir d" }],
    ["rmm.stardust", "sim", "星塵", { must: "x y" }],
    ["rmm.starfall", "sim", "星落", { must: "x y r" }],
    ["rmm.dreamBurst", "sim", "夢爆（big＝大的）", { must: "x y big" }],
    ["rmm.stoneBroken", "sim", "打碎夢魘之石", { must: "x y" }],
    ["rmm.spawnerBroken", "sim", "打碎伏擊召喚陣", { must: "x y" }],
    ["rmm.ambushShot", "sim", "伏擊射手射擊", { must: "x y tx ty" }],
    ["rmm.hunterArrive", "sim", "獵人抵達", { must: "x y id" }],
    ["rmm.curseLifted", "run", "詛咒解除", { must: "x y id" }],
    ["rmm.goldLoss", "sim", "詛咒扣金幣", { must: "x y amount" }],
    ["rmm.dustLoss", "sim", "詛咒扣夢塵", { must: "x y amount" }],
    ["rmm.use", "run", "房間道具互動（道具的結果沒有寫 event 時的預設名稱）", { must: "x y subKind gold dust hpCost option strength curse jackpot node id" }],
    ["rmm.open", "run", "打開房間道具（憎恨祭壇翻開選項、墜星祭壇…這些沒有專屬名稱的）", { must: "x y subKind gold dust hpCost option strength curse jackpot node id" }],
    ["rmm.chaos", "run", "混沌祭壇或料理鍋的選項生效", { must: "x y subKind gold dust hpCost option strength curse jackpot node id" }],
    ["rmm.pot", "run", "罐子：拿金幣並開啟挑戰", { must: "x y subKind gold dust hpCost option strength curse jackpot node id" }],
    ["rmm.stash", "run", "寶藏（jackpot＝大獎）", { must: "x y subKind gold dust hpCost option strength curse jackpot node id" }],
    ["rmm.gold", "run", "憎恨祭壇給金幣", { must: "x y subKind gold dust hpCost option strength curse jackpot node id" }],
    ["rmm.dust", "run", "憎恨祭壇給夢塵", { must: "x y subKind gold dust hpCost option strength curse jackpot node id" }],
    ["rmm.hatredChoose", "run", "憎恨祭壇選了一項（strength＞0＝帶詛咒）", { must: "x y subKind gold dust hpCost option strength curse jackpot node id" }],
    ["rmm.identity", "run", "換被動的祭壇", { must: "x y subKind gold dust hpCost option strength curse jackpot node id" }],
    ["rmm.strayMemory", "run", "迷途記憶的道具（node＝它指向的地圖節點）", { must: "x y subKind gold dust hpCost option strength curse jackpot node id" }],
    ["rmm.disintegrate", "run", "崩解祭壇（拿生命換金幣與夢塵）", { must: "x y subKind gold dust hpCost option strength curse jackpot node id" }],
    ["rmm.artifact", "run", "拿到遺物", { must: "x y subKind gold dust hpCost option strength curse jackpot node id" }],
    ["rmm.ascend", "run", "昇華祭壇把一件升級", { must: "x y ok cost event from to" }],
    ["rmm.destinyReroll", "run", "命運祭壇重抽", { must: "x y ok cost destroyed event offer" }],
    ["rmm.mawUpgrade", "run", "末日之口升級一件", { must: "x y ok cost destroyed event" }],
    ["rmm.devoured", "run", "末日之口吞掉一件", { must: "x y ok cost destroyed event" }],
    ["lucid.marsh", "run", "宿命沼的苦難之種選項", { must: "x y subKind gold dust hpCost option strength curse jackpot node id" }],
  ]],
  ["詛咒與清醒夢", [
    ["curse.anchorDrop", "sim", "心錨落下", { must: "x y" }],
    ["curse.anchorSnap", "sim", "心錨的鍊子扯斷", { must: "x y ax ay" }],
    ["curse.seal", "sim", "技能被詛咒封住", { must: "x y slot seconds" }],
    ["curse.silence", "sim", "被詛咒沉默", { must: "x y seconds" }],
    ["curse.sleepwalk", "sim", "夢遊", { must: "x y slot" }],
    ["curse.smite", "sim", "詛咒的天罰", { must: "x y r" }],
    ["curse.zap", "sim", "詛咒的電擊", { must: "x y seconds" }],
    ["lucid.levelUp", "sim", "清醒夢：升級", { must: "entityId x y level" }],
    ["lucid.lifeline", "sim", "清醒夢：假的救命索", { must: "x y" }],
    ["lucid.scales", "sim", "清醒夢：魚鱗", { must: "x y amount" }],
    ["lucid.whispers", "sim", "清醒夢：低語", { must: "entityId x y" }],
    ["lucid.whispersAnger", "sim", "清醒夢：低語發怒", { must: "entityId x y" }],
  ]],
  ["金幣、物品與一局的流程", [
    ["gold.gain", "sim", "得到金幣", { must: "x y amount", may: "star" }],
    ["gold.lose", "sim", "失去金幣（星座的代價）", { must: "x y amount" }],
    ["gold.spend", "sim", "花金幣（記憶的代價）", { must: "x y amount" }],
    ["dust.gain", "sim", "得到夢塵", { must: "x y amount" }],
    ["orb.drop", "sim", "掉出回復球（regen＝回復球；沒有＝其他寶珠）", { must: "x y", may: "entityId regen" }],
    ["orb.pickup", "sim", "撿到回復球", { must: "x y" }],
    ["orb.expire", "sim", "回復球消失", { must: "x y" }],
    ["item.drop", "run", "物品掉到地上", { must: "x y subKind id", may: "unique claim bought miniBoss" }],
    ["item.pickup", "run", "撿起物品（subKind＝記憶或精華；merged＝合併升級）", { must: "x y subKind merged held" }],
    ["item.buy", "run", "向商人買東西", { must: "x y price subKind id" }],
    ["item.sell", "run", "賣出一件", { must: "x y gained" }],
    ["item.dismantle", "run", "拆解一件", { must: "x y gained" }],
    ["loadout.change", "run", "配裝變更成功", { must: "subKind" }],
    ["loadout.denied", "run", "配裝變更被拒（reason＝原因）", { must: "reason", may: "slot" }],
    ["shop.refresh", "run", "刷新商店", { must: "x y left" }],
    ["shrine.appear", "run", "祭壇出現", { must: "x y type" }],
    ["shrine.use", "run", "啟動祭壇", { must: "x y type" }],
    ["bossSoul.take", "run", "多人：一位玩家用首領之魂升級一件", { must: "x y upgraded" }],
    ["bossSoul.burst", "run", "首領之魂爆開（全員用過）", { must: "x y gold dust upgraded" }],
    ["chaos.appear", "run", "混沌祭壇出現", { must: "x y" }],
    ["dreamRift.appear", "run", "夢裂出現", { must: "x y" }],
    ["dreamRift.confirm", "run", "確認進夢裂", { must: "x y" }],
    ["exit.confirm", "run", "在出口確認離開", { must: "x y" }],
    ["well.hint", "run", "升級之井的提示", { must: "x y" }],
    ["coop.give", "run", "多人：把金幣或夢塵給隊友", { must: "from to currency amount" }],
    ["travel.propose", "run", "多人：有人提議過房", { must: "by seconds dest" }],
    ["travel.ready", "run", "多人：一位玩家準備好過房", { must: "by" }],
    ["travel.cancel", "run", "多人：過房取消", { must: "by" }],
    ["travel.go", "run", "真的過房", { must: "by dest" }],
    ["tutorial.step", "sim run", "教學換下一步", { must: "stage prompt", may: "lesson step" }],
    ["tutorial.lessonDone", "run", "教學完成一課", { must: "lesson" }],
    ["tutorial.statue", "sim", "教學的雕像", { must: "x y" }],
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

/** DATA_EVENTS 裡只從編輯配裝（升級類祭壇）回來的名稱；其餘的從房間道具互動回來（item.drop 兩邊都不發，掉出來的物品另外字面發出）。 */
export const EDIT_SHRINE_EVENTS = ["rmm.ascend", "rmm.destinyReroll", "rmm.mawUpgrade", "rmm.devoured"];

/** 名稱是算出來的發出位置（emit 的名稱不是字串）：每一處可能產生的名稱全部列在這裡。expr 要跟原始碼一字不差（tests/event_catalog.test.mjs 比對）。 */
export const COMPUTED = [
  { at: "src/sim/batches/zone_despair_boss_hard.js", expr: 'i % 4 === 0 ? "boss.land" : "enemy.land"', names: ["boss.land", "enemy.land"], why: "絕望首領（困難）落下的石塊：每四塊一塊算首領的大落地" },
  { at: "src/sim/curses.js", expr: 'gold ? "rmm.goldLoss" : "rmm.dustLoss"', names: ["rmm.goldLoss", "rmm.dustLoss"], why: "詛咒（src/sim/curses.js 的命運類詛咒）：扣金幣或夢塵" },
  { at: "src/sim/tutorial.js", expr: 'closed ? "door.seal" : "door.open"', names: ["door.seal", "door.open"], why: "教學房的門：關上或打開" },
  { at: "src/run/session.js", expr: 'op.type === "sell" ? "item.sell" : "item.dismantle"', names: ["item.sell", "item.dismantle"], why: "編輯配裝：賣出或拆解" },
  { at: "src/run/session.js", expr: 'r.event', names: EDIT_SHRINE_EVENTS, why: "編輯配裝時在升級類祭壇（昇華、命運、末日之口：src/run/room_props.js useEditShrine）升級的結果帶的 event；資料整包展開（ok、cost、event…）" },
  { at: "src/run/session.js", expr: 'r.event ?? "rmm.use"', names: [...Object.keys(DATA_EVENTS).filter((n) => !EDIT_SHRINE_EVENTS.includes(n) && n !== "item.drop"), "rmm.use"], why: "房間道具互動的結果帶的 event（見 DATA_EVENTS；沒寫＝rmm.use；item.drop 不從這裡發，掉出來的每一件另外字面發出）" },
];

const BY_NAME = new Map();
const PROBLEMS = []; // 目錄自己寫錯的地方（重複的名稱、不認得的發出者、沒寫說明、算出來的名稱沒登記）；tests/event_catalog.test.mjs 要求是空的
const fieldList = (text) => (text ? text.split(" ") : []);
const COMMON_ALL = new Set([...COMMON_FIELDS.must, ...COMMON_FIELDS.may]);
for (const [section, rows] of SECTIONS) for (const [name, from, desc, fields = {}] of rows) {
  if (BY_NAME.has(name)) PROBLEMS.push(`「${name}」登記了兩次`);
  if (!/^[a-zA-Z]\w*(\.\w+)*$/.test(name)) PROBLEMS.push(`「${name}」不像事件名稱（英文、用 . 分段）`);
  if (!from.split(" ").every((f) => f in FROM)) PROBLEMS.push(`「${name}」的發出者「${from}」不是 ${Object.keys(FROM).join("／")}`);
  if (!desc) PROBLEMS.push(`「${name}」沒寫什麼時候發出`);
  const must = fieldList(fields.must), may = fieldList(fields.may);
  for (const k of Object.keys(fields)) if (k !== "must" && k !== "may") PROBLEMS.push(`「${name}」的欄位只能分 must／may，不認得「${k}」`);
  for (const f of [...must, ...may]) {
    if (!/^[a-zA-Z]\w*$/.test(f)) PROBLEMS.push(`「${name}」的欄位「${f}」不像欄位名稱`);
    if (f === "kind") PROBLEMS.push(`「${name}」寫了欄位 kind：資料裡的 kind 發出後在 subKind，寫 subKind`);
    else if (COMMON_FIELDS.must.includes(f)) PROBLEMS.push(`「${name}」重寫了共通欄位「${f}」（寫在 COMMON_FIELDS 就好）`);
  }
  for (const f of new Set([...must, ...may])) if ([...must, ...may].filter((x) => x === f).length > 1) PROBLEMS.push(`「${name}」的欄位「${f}」寫了兩次`);
  const mustAll = [...new Set([...COMMON_FIELDS.must, ...must])];
  BY_NAME.set(name, { name, from: from.split(" "), desc, section, computedAt: [], must, may, mustAll, allowed: new Set([...COMMON_ALL, ...must, ...may]) });
}
for (const name of Object.keys(DATA_EVENTS)) if (name !== "item.drop" && !COMPUTED.some((c) => c.names.includes(name))) PROBLEMS.push(`資料裡寫的名稱「${name}」沒有登記是從哪一處發出（COMPUTED）`);
for (const c of COMPUTED) for (const name of c.names) {
  if (BY_NAME.has(name)) BY_NAME.get(name).computedAt.push(`${c.at}：${c.expr}`);
  else PROBLEMS.push(`${c.at} 會算出「${name}」，但目錄裡沒有這個名稱`);
}

/** 目錄自己的問題（空的＝沒問題）。 */
export function catalogProblems() {
  return [...PROBLEMS];
}

/** 全部事件（照目錄的順序）：[{ name, from: ["sim"|"run"], desc, section, computedAt: [名稱是從哪個運算式算出來的], must: [欄位], may: [欄位] }]（must／may 不含共通欄位）。 */
export function allEvents() {
  return [...BY_NAME.values()];
}

/** 一個事件的資料；不在目錄＝null。 */
export function eventInfo(name) {
  return BY_NAME.get(name) ?? null;
}

/** 檢查一個已經發出的事件（emit 之後的樣子）：沒問題＝null，有問題＝一句說明（指到這個檔案）。看名稱、少了一定有的欄位、多了目錄沒寫的欄位。 */
export function checkEvent(event) {
  const info = BY_NAME.get(event?.kind);
  if (!info) return `事件「${event?.kind}」不在事件目錄裡：到 src/sim/event_catalog.js 登記（名稱、誰發出、一句話說明、欄位），再決定要不要特效與聲音`;
  const missing = info.mustAll.filter((f) => !(f in event));
  const extra = Object.keys(event).filter((f) => !info.allowed.has(f));
  if (!missing.length && !extra.length) return null;
  const parts = [];
  if (missing.length) parts.push(`少了一定有的欄位 ${missing.join("、")}`);
  if (extra.length) parts.push(`帶了目錄沒寫的欄位 ${extra.join("、")}${extra.includes("subKind") ? "（subKind＝發出時資料裡的 kind）" : ""}`);
  return `事件「${info.name}」${parts.join("；")}：發出處漏帶就補上，目錄寫漏就到 src/sim/event_catalog.js 補欄位（must＝一定有、may＝有時有）`;
}
