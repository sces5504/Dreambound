// 對照頁的項目清單（架構整理第 2 輪，docs/arch/R2_FX_FACTS.md）：這一輪預定會改到畫面的每一項——哪個記憶／精華、哪一個事件、怎麼讓它發生。
// 呼叫者：tools/fx_compare/capture.mjs（照這份清單錄下解析結果、畫成圖）。之後的票要多改一項，先在這裡加一筆並補截「改之前」。
// 欄位：key＝圖檔名；ticket＝哪張票會改它（null＝備用：這一輪不一定動，先留底）；audit＝稽核文件的哪一節；skillId／gem＝對象；
//       pick(ev)＝要截的事件；nth＝第幾次發生（0＝第一次）；release＝蓄力類第幾個 tick 放開；script／total＝自訂按鍵、總 tick 數；eachTick(i, world)＝每個 tick 先動的手腳（例：把敵人排到衝刺的路上）；
//       note＝這一項哪裡不對（給對照頁看的人）；fixed＝改了什麼、還有什麼要注意（改完才填，顯示在「改之後」那一側的說明）。

// 另外 everyItem(content)＝全部記憶與精華（HD-2D 全部技能的對照頁 demos/hd2d_fx/ 用，票 #35；瀏覽器裡也能載入）。

import { lineUp, castScript } from "../../tests/arena.mjs";

const fxOf = (id, phase, test = () => true) => (ev) => ev.kind === "skill.fx" && ev.skillId === id && ev.phase === phase && !!ev.shape && test(ev);
const strike = (id, test) => fxOf(id, "strike", test);
const zone = (id, test) => fxOf(id, "zone", test);
const proc = (subKind) => (ev) => ev.kind === "essence.proc" && ev.subKind === subKind;
const MIN = 8, FULL = 150; // 蓄力：按下後第幾個 tick 放開（最小／滿蓄）

export const ITEMS = [
  // ---- 票 #12：大小設定無效的 12 筆（fit 指到這個特效沒有的選項）----
  { key: "ice_block", ticket: 12, audit: "A2", skillId: "skill.ice_block", pick: strike("skill.ice_block"), note: "冰環的大小設定沒作用，用預設大小（比判定大將近一倍）", fixed: "#12：冰環照判定半徑畫。#18：側視的冰環（一條水平線）換成俯視的圓形冰刺（custom/ice-spike-ring，寒潮俯衝在用的那個），冰刺長滿整個判定圓、一起閃白再碎掉。聲音家族沒變（ice）。雪花沒動" },
  { key: "ice_dash", ticket: 12, audit: "A2", skillId: "skill.ice_dash", pick: strike("skill.ice_dash"), note: "冰環的大小設定沒作用", fixed: "#12：冰環照判定半徑畫。#18：換成俯視的圓形冰刺（custom/ice-spike-ring），看得出前後的範圍。聲音家族沒變（ice）" },
  { key: "bone_crusher_touch", ticket: 12, audit: "A2", skillId: "skill.bone_crusher", pick: strike("skill.bone_crusher", (ev) => ev.shape.r < 2.5), note: "拖行中每次接觸：地震的大小設定沒作用，每一下都是整個大地震", fixed: "#12：地震照每次接觸的小判定畫。#18：側視的地震（一條水平線）換成俯視的地裂（新的 custom/quake-ring，照特效庫的地震圖樣改寫）：小範圍只畫幾道短裂縫。聲音家族沒變（slam）" },
  { key: "bone_crusher_final", ticket: 12, audit: "A2", skillId: "skill.bone_crusher", pick: strike("skill.bone_crusher", (ev) => ev.shape.r >= 2.5), note: "最後的爆炸：地震的大小設定沒作用", fixed: "#12：地震照爆炸的判定畫。#18：換成俯視的地裂（custom/quake-ring）：裂縫從中心往四面八方裂到判定邊緣、外圈有弧形裂縫、石塊震起、邊緣揚塵。聲音家族沒變（slam）" },
  { key: "anvil_sanctum_zone", ticket: 12, audit: "A2", skillId: "skill.anvil_sanctum", pick: zone("skill.anvil_sanctum"), note: "治療圈的大小設定沒作用", fixed: "治療圈改成照聖域的半徑畫" },
  { key: "her_world", ticket: 12, audit: "A2", skillId: "skill.her_world", total: 700, pick: strike("skill.her_world"), note: "這個爆炸沒有大小選項，設定沒作用（約 1.5 倍）", fixed: "暗爆沒有大小選項：整個照判定縮小（約 0.69 倍）" },
  { key: "dusk_rain_zone", ticket: 12, audit: "A2", skillId: "skill.dusk_rain", pick: zone("skill.dusk_rain"), note: "咒印沒有大小選項，設定沒作用（約 2 倍）", fixed: "咒印整個照落點的判定縮小（約 0.57 倍），並往下補：原本浮在落點上方約 3 格，現在圓心在落點上" },
  { key: "warm_rift", ticket: 12, audit: "A2", skillId: "skill.warm_rift", pick: strike("skill.warm_rift"), note: "光芒的大小設定沒作用（這個記憶目前拿不到）", fixed: "光芒整個照判定放大（約 1.29 倍；配方原本就寫只佔扇形的六成）" },
  { key: "echo_ring_zone", ticket: 12, audit: "A2", skillId: "skill.echo_ring", pick: zone("skill.echo_ring"), note: "法陣的大小設定沒作用（這個記憶目前拿不到）", fixed: "法陣整個照判定放大（1.76 倍）" },
  { key: "corrosive_trail_zone", ticket: 12, audit: "A2", skillId: "skill.corrosive_trail", pick: zone("skill.corrosive_trail"), note: "毒池的大小設定沒作用（選項叫寬度）；原本的足跡是側視的毒池", fixed: "#12：毒池改成照判定的寬度畫。#20：留下的足跡改成跟腳下一樣的毒霧（俯視的 custom/poison-fog：一片攤在橢圓上的低矮毒氣，左右＝判定的半徑、前後 0.6；使用者指定用毒霧，不用毒池）" },
  { key: "purgatory_zone", ticket: 12, audit: "A2", skillId: "skill.purgatory", pick: zone("skill.purgatory"), note: "預警的暗焰大小設定沒作用", fixed: "暗焰整個放大到判定寬度的七成（1.74 倍）。火焰是瘦高的，放到一樣寬會高出畫面；放大後火焰變成點狀，不好看的話要換別的特效" },
  { key: "leaf_hound_call_zone", ticket: 12, audit: "A2", skillId: "skill.leaf_hound_call", pick: zone("skill.leaf_hound_call"), note: "葉旋的大小設定沒作用", fixed: "葉旋整個照判定縮小（0.64 倍）" },
  { key: "forge_throw_min", ticket: 12, audit: "A2", skillId: "skill.forge_throw", release: MIN, pick: strike("skill.forge_throw"), note: "落地的雪花大小設定沒作用（最小蓄力）", fixed: "雪花整個照判定縮小（約 0.48 倍）" },
  { key: "forge_throw_full", ticket: 12, audit: "A2", skillId: "skill.forge_throw", release: FULL, pick: strike("skill.forge_throw"), note: "落地的雪花大小設定沒作用（滿蓄）", fixed: "雪花整個照判定縮小（約 0.68 倍）" },

  // ---- 票 #13：稽核 A2（圓形與區域，固定大小）----
  { key: "mist_veil", ticket: 13, audit: "A2", skillId: "skill.mist_veil", pick: strike("skill.mist_veil"), note: "爆炸固定大小，比判定大", fixed: "爆炸整個照判定縮小（0.67 倍）。爆炸的中心本來就在落點上方一點，沒有動" },
  { key: "phase_shift", ticket: 13, audit: "A2", skillId: "skill.phase_shift", pick: strike("skill.phase_shift", (ev) => !ev.secondary), note: "衝擊波固定大小，比判定小", fixed: "衝擊波的半徑跟著判定（56 → 72 像素）" },
  { key: "clutches_of_malice", ticket: 13, audit: "A2", skillId: "skill.clutches_of_malice", pick: strike("skill.clutches_of_malice", (ev) => !ev.secondary), note: "觸手固定大小，不跟著判定", fixed: "抓取的手與觸手整個照判定放大（約 1.26／1.34 倍）；#20：觸手冒出來的那一灘暗池前後拉開" },
  { key: "anti_gravity_zone", ticket: 13, audit: "A2", skillId: "skill.anti_gravity", pick: zone("skill.anti_gravity"), note: "浮空區域固定大小", fixed: "地上的符文圈照判定放大（1.34 倍）；上方的黑洞是浮在空中的，大小本來就接近，沒動" },
  { key: "anti_gravity", ticket: 13, audit: "A2", skillId: "skill.anti_gravity", pick: strike("skill.anti_gravity"), note: "落地的爆炸固定大小", fixed: "#20：土石爆炸換成俯視的 custom/dirt-burst、落地的塵土前後拉開。#13：土石爆炸的半徑跟著判定（67 像素）" },
  { key: "nova_burst_min", ticket: 13, audit: "A2", skillId: "skill.nova_burst", release: MIN, pick: strike("skill.nova_burst"), note: "爆發固定大小：最小蓄力時大很多倍", fixed: "爆發的兩個特效整個照判定縮小（最小蓄力 0.43 倍）" },
  { key: "nova_burst_full", ticket: 13, audit: "A2", skillId: "skill.nova_burst", release: 70, pick: strike("skill.nova_burst"), note: "爆發固定大小：滿蓄才接近", fixed: "爆發的兩個特效整個照判定縮放（滿蓄 0.98 倍，幾乎不變）" },
  { key: "ether_loop", ticket: 13, audit: "A2", skillId: "skill.ether_loop", pick: strike("skill.ether_loop"), note: "爆炸固定大小，偏大", fixed: "爆炸整個照判定縮小（0.83 倍）；纏住的根沒動" },
  { key: "ice_fist_touch", ticket: 13, audit: "A2", skillId: "skill.ice_fist", eachTick: (i, world) => { if (i === 69) lineUp(world, 3, { hold: true }); }, pick: strike("skill.ice_fist", (ev) => ev.shape.kind === "circle"), note: "拳衝每打到一個敵人，都重播一次整套重拳特效", fixed: "拳衝路上每打到一個敵人只播一個小的鈍擊（配方多一條 strike.quiet；出拳本身的整套重拳特效沒變）。聲音家族從 blade 變 blunt" },
  // ---- 票 #13：稽核 A4（精華，固定大小）----
  { key: "gem_crimson_bloom_core", ticket: 13, audit: "A4", gem: "essence.crimson_bloom_core", pick: proc("elCrimsonBurst"), note: "爆炸固定大小（事件沒帶半徑：判定大小取自資料的 radius）", fixed: "爆炸縮成固定 0.4 倍（事件沒帶半徑：照資料的半徑 2 格再留暴擊加成的餘量）" },
  { key: "gem_fever_seed", ticket: 13, audit: "A4", gem: "essence.fever_seed", host: "skill.flaming_whip", pick: proc("elFeverBurst"), note: "爆炸固定大小", fixed: "爆炸的火球照判定縮放（0.65–0.95 倍，層數越多越大）" },
  { key: "gem_ember_step_mine", ticket: 13, audit: "A4", gem: "essence.ember_step_mine", pick: proc("elEmberMine"), note: "爆炸固定大小", fixed: "爆炸的火球照判定縮放（0.93 倍；原本寫死 1.3 倍）" },
  { key: "gem_dusk_core", ticket: 13, audit: "A4", gem: "essence.dusk_core", pick: proc("void"), note: "內爆固定大小（事件沒帶半徑：判定大小取自資料的 radius）", fixed: "內爆縮成固定 0.4 倍（事件沒帶半徑：照資料的半徑 2 格）" },
  { key: "gem_stillflash_seal", ticket: 13, audit: "A4", gem: "essence.stillflash_seal", pick: proc("ecr_stillflash"), note: "光芒固定大小，比判定小", fixed: "光芒整個照判定放大（1.4 倍）" },
  { key: "gem_sealed_arcanum", ticket: 13, audit: "A4", gem: "essence.sealed_arcanum", pick: proc("elArcanumBlast"), note: "光芒固定大小，比判定小", fixed: "光芒整個照判定放大（1.53 倍）" },

  // ---- 票 #14：稽核 A1（扇形）----
  { key: "frost_fan", ticket: 14, audit: "A1", skillId: "skill.frost_fan", pick: strike("skill.frost_fan"), note: "寒風的錐比判定窄，大小固定", fixed: "換成寒霜錐（custom/frost-cone，跟霜盾橫掃同一個）：半徑 104 像素、半角 40° 都照判定，從英雄腳下噴滿整個扇形" },
  { key: "ember_muzzle", ticket: 14, audit: "A1", skillId: "skill.ember_muzzle", pick: strike("skill.ember_muzzle"), note: "火舌只有判定一半寬；近區（內圈）看不出來", fixed: "換成新的火焰錐（custom/fire-cone，照特效庫 fire-breath 改寫）：遠區的錐照判定的半徑與張角噴滿；近區＝同一個錐裡白熱的那一下（半徑 46 像素）" },
  { key: "searing_charge", ticket: 14, audit: "A1", skillId: "skill.searing_charge", pick: strike("skill.searing_charge", (ev) => ev.shape.kind === "arc"), note: "側視的刀光轉向後偏到一邊，蓋不到身前的半圓", fixed: "刀光換成俯視的月牙斬（custom/crescent-slash）：圓心在英雄身上、半徑 32 像素、張角 180° 照判定；火環照舊" },
  { key: "mercy_hammer", ticket: 14, audit: "A1", skillId: "skill.mercy_hammer", pick: strike("skill.mercy_hammer"), note: "被動第四下：側視橫掃，約一半畫在身後", fixed: "橫掃換成俯視的月牙斬：圓心在英雄身上、半徑 93 像素、半角 101° 照判定；羽毛照舊" },
  { key: "steadfast_anvil", ticket: 14, audit: "A1", skillId: "skill.steadfast_anvil", pick: strike("skill.steadfast_anvil"), note: "被動第四下：只有一面小盾，推開的範圍沒有表示", fixed: "不修：使用者 2026-12-05 拿掉了這一下的盾牌特效（「1/4 盾特效移除」），所以不加東西" },
  { key: "flaming_whip", ticket: 14, audit: "A1", skillId: "skill.flaming_whip", pick: strike("skill.flaming_whip"), note: "長度對了，但只有一條鞭線，扇形兩側沒有東西（低優先）", fixed: "鞭線與鞭梢的小火爆照舊，多一道細的火色月牙斬掃過整個扇形（半徑 76 像素、半角 60°）" },
  // ---- 票 #14：稽核 A3（長方形）----
  { key: "wall_breaker", ticket: 14, audit: "A3", skillId: "skill.wall_breaker", pick: strike("skill.wall_breaker"), note: "判定的後段約四成沒有特效", fixed: "砸地從近端搬到判定正中間，半徑＝判定長的一半（48 像素；原本固定 40 像素放在近端）；掌擊照舊" },
  { key: "scorch_slam_min", ticket: 14, audit: "A3", skillId: "skill.scorch_slam", release: MIN, pick: strike("skill.scorch_slam"), note: "只蓋到中間一小段（最小蓄力）", fixed: "多一道沿著整段判定的火色地裂（custom/cleave-crack：長 64、寬 30 像素＝判定）；火環的半徑改成跟著判定（13 像素）；落地塵土照舊" },
  { key: "scorch_slam_full", ticket: 14, audit: "A3", skillId: "skill.scorch_slam", release: 70, pick: strike("skill.scorch_slam"), note: "只蓋到中間一小段（滿蓄）", fixed: "同上，滿蓄：地裂長 146、寬 54 像素＝判定；火環半徑 29 像素" },
  { key: "burning_fist", ticket: 14, audit: "A3", skillId: "skill.burning_fist", pick: strike("skill.burning_fist"), note: "被動：特效只到判定的一半長", fixed: "原本只到一半長的上勾拳換成：拳勁（melee/thrust）＋一股窄的火焰錐，都從判定的近端衝到遠端（長 152 像素＝判定；火在遠端跟判定一樣寬）；鈍擊與火苗照舊" },
  { key: "justice_guillotine", ticket: 14, audit: "A3", skillId: "skill.justice_guillotine", pick: strike("skill.justice_guillotine"), note: "側視的巨劍刀光往前偏，不在判定上", fixed: "側視的巨劍刀光換成俯視的重斬裂地（custom/cleave-crack）：從圓形判定的近緣砍到遠緣（長 102 像素＝直徑）；砸地照舊" },

  // ---- 備用（稽核說大小對、問題在畫法；這一輪不一定動，先留底）----
  { key: "spare_frost_guard_min", ticket: null, audit: "A1（已修）", skillId: "skill.frost_guard", release: MIN, pick: strike("skill.frost_guard"), note: "2026-12-05 已修（寒霜錐照半徑與張角）；最小蓄力" },
  { key: "spare_frost_guard_full", ticket: null, audit: "A1（已修）", skillId: "skill.frost_guard", release: 70, pick: strike("skill.frost_guard"), note: "2026-12-05 已修；滿蓄" },
  { key: "spare_glacial_hammer", ticket: null, audit: "A1／B2", skillId: "skill.glacial_hammer", total: 400, pick: strike("skill.glacial_hammer"), note: "大小對；畫法是平塗扇形" },
  { key: "spare_slice_throat", ticket: null, audit: "A1／B1（已修）", skillId: "skill.slice_throat", pick: strike("skill.slice_throat", (ev) => !ev.secondary), note: "2026-12-05 已換成月牙斬" },
  { key: "spare_shout_of_oblivion", ticket: null, audit: "A1／B2", skillId: "skill.shout_of_oblivion", total: 400, pick: strike("skill.shout_of_oblivion"), note: "大小對；畫法是平塗扇形" },
];

/**
 * 六種手寫的技能畫面（票 #15）：不在特效配方裡，只能從真的遊戲畫面截（docs/img/fx_compare/before/<key>.png，裁成英雄周圍 300×220）。
 * 截法（2026-12-08）：預覽分頁開 /?mute=1 → __db.freeze(true) → __db.actions.previewSkill(skill)（圖鑑的全畫面預覽：英雄對著木樁反覆施放，不會動到存檔）
 * → 一次 __db.advance(1) 直到 when 成立、再多走 extra 個 tick → 截 #game 畫布 → 以畫面中心裁切。改之後的圖用同一套步驟截到 after/。
 */
export const SCREENSHOTS = [
  { key: "hand_guard_arc", ticket: 15, name: "格擋時面前的青銅弧", where: "src/render/draw_world.js drawHeroBody（hero.guard）", skill: "skill.riposte", when: "hero.guard.until > tick", extra: 6, note: "同時還有配方播的格擋範圍（custom/guard-arc）；手寫的是貼著英雄的那道弧線", fixed: "手寫的青銅弧線刪掉；配方的扇形光片（custom/guard-arc）換成弧形盾牆（custom/guard-wall，照特效庫「盾牌格擋」的菱形格紋改寫）：盾牆的兩端＝擋得到的分界，半徑與張角照舊跟著模擬" },
  { key: "hand_resolve_glow", ticket: 15, name: "架式的腳下青光", where: "src/render/draw_world.js drawHeroBody（resolve 的 activeUntil）", skill: "skill.resolve", when: "這個記憶的 state.activeUntil > tick", extra: 20, note: "同時還有配方播的符文圈（cast.resolve）；手寫的是腳下的青色橢圓" },
  { key: "hand_shield_ring", ticket: 15, name: "護盾的橢圓圈", where: "src/render/draw_world.js drawHeroBody（hero.shields）", skill: "skill.frost_fan", when: "hero.shields.length > 0", extra: 40, note: "英雄身上的白色橢圓圈" },
  { key: "hand_afterimage", ticket: 15, name: "迴避與位移的殘影", where: "src/render/draw_world.js（ghosts／afterimages）", skill: "skill.quickstep", when: "hero.action.kind === \"dash\" 而且 action.t >= 4", extra: 0, note: "英雄身後青綠色的剪影" },
  { key: "hand_charge_glow", ticket: 15, name: "蓄力時武器上的光線", where: "src/render/draw_world.js drawSword 的 glow", skill: "skill.frost_guard", when: "hero.action.kind === \"charge\" 而且 action.t >= 30", extra: 0, note: "英雄頭上那道沿著杖身的亮線（很細）；身上的泡泡與地上的扇形是配方與範圍預覽，不在這次更換的範圍" },
  { key: "hand_mark_reticle", ticket: 15, name: "標記的準星圈", where: "src/render/overlay.js（markers 的 reticle）", skill: "skill.ink_nail", when: "這個記憶的 state.markId 有值而且 recastUntil > tick", extra: 3, note: "被標記的敵人身上橘色的細圈與中心小方塊" },
];

const RARITY = ["common", "rare", "epic", "legendary", "unique"]; // 同圖鑑（src/ui/screen_codex.js）的稀有度順序
const rarityRank = (d) => Math.max(0, RARITY.indexOf(d.rarity ?? "common"));

/**
 * 全部記憶與精華，照圖鑑分組排好（HD-2D 全部技能的對照頁，票 #35）：角色專屬的記憶依角色、通用記憶依稀有度、精華依稀有度。
 * 每一項：{ key, id, kind（"skill"／"essence"）, def, hero（角色 id；通用＝null）, rarity, group（分組的鍵：角色 id、"skill:<稀有度>"、"essence:<稀有度>"）, order,
 *         cast（施放場要裝的記憶）, gems（插在 Q 槽的精華）, script（施放場的按鍵腳本 { total, keys(i) }） }。
 * 怎麼放出來跟特效解析快照一樣（tests/arena.mjs 的 castWorld／castScript）：記憶裝在它的槽，精華插在秘法匕首上一直普攻＋放三次 Q。
 */
export function everyItem(content) {
  const heroes = content.all("hero");
  const ownerOf = (id) => heroes.find((h) => Object.values(h.slots).some((l) => l.includes(id)) || Object.values(h.refs ?? {}).includes(id)) ?? null; // 同圖鑑
  const dagger = content.get("skill.mystic_dagger");
  const items = [];
  for (const def of content.all("skill")) {
    const owner = ownerOf(def.id), r = def.rarity ?? "common";
    items.push({ key: def.id, id: def.id, kind: "skill", def, hero: owner?.id ?? null, rarity: r, group: owner ? owner.id : `skill:${r}`, order: owner ? heroes.indexOf(owner) : 100 + rarityRank(def), cast: def.id, gems: [], script: castScript(def) });
  }
  for (const def of content.all("essence")) {
    const r = def.rarity ?? "common";
    items.push({ key: def.id, id: def.id, kind: "essence", def, hero: null, rarity: r, group: `essence:${r}`, order: 200 + rarityRank(def), cast: dagger.id, gems: [def.id], script: castScript(dagger, { gem: true }) });
  }
  return items.map((it, i) => ({ it, i })).sort((a, b) => a.it.order - b.it.order || a.i - b.i).map((x) => x.it);
}
