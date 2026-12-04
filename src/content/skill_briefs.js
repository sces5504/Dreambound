// 角色專屬記憶的「精簡說明」（不寫數字）：大廳選起始配裝、既視感清單平常顯示這一句，按住 Ctrl 才顯示完整數值說明（describe）。
// 使用者 2026-12-03「這邊所有的技能描述不要寫這麼詳細的數字，精簡文本（按 ctrl 才顯示詳細數字）」。
// 鍵：<記憶 id>.brief；locale.js 合併。呼叫者：src/ui/screen_select.js、src/ui/screen_lobby.js（itemBrief）。新增角色記憶時順便補一句；沒寫的就顯示完整說明。

export const SKILL_BRIEFS = {
  // 女武神
  "skill.lunge.brief": "躍向前方，落地時朝最近的敵人刺出劍光；命中縮短迴避冷卻。",
  "skill.fleche.brief": "突刺指定的敵人並接一次普攻；目標隨即倒下時回復生命、縮短冷卻。",
  "skill.resolve.brief": "進入架式：開場爆發，期間攻速提升，每次命中都在目標身上引爆。",
  "skill.riposte.brief": "舉劍格擋，擋下攻擊後射出追蹤飛刃，擊退並暈眩周圍敵人。",
  "skill.guardedge.brief": "附近的敵人帶有破綻；招式打中破綻追加傷害、給你護盾。",
  "skill.vanguard.brief": "標記一名敵人，連續命中傷害越疊越高，第六擊必定暴擊。",
  // 硝徑
  "skill.ember_muzzle.brief": "向前轟出火焰，近距離必定暴擊並擊退，自己被後座力推開。",
  "skill.fire_load.brief": "重置普攻、提升攻速，接下來幾發子彈追加火焰傷害並加速。",
  "skill.gap_shot.brief": "連射三發穿透彈。",
  "skill.fix_star.brief": "蓄力後射出貫穿的光彈，蓄越久射越遠、越痛，還會暈眩。",
  "skill.cannon_core.brief": "提升攻速；每四連的最後一發必定暴擊，並向周圍射出追蹤火彈。",
  "skill.echo_burst.brief": "施放技能或迴避後重置普攻，下一次開火免費多射一發。",
  "skill.blast_artist.brief": "迴避結束時在落點爆炸；炸死敵人會引發更大的連鎖爆炸。",
  "skill.burning_fist.brief": "施放記憶後，下一次普攻變成衝向目標的燃燒之拳。",
  // 寒鑄
  "skill.frost_dome.brief": "放下逐漸擴大的寒霜圓頂，持續傷害敵人、保護自己，結束時爆發並暈眩。",
  "skill.forge_throw.brief": "蓄力後把冰塊砸向游標，蓄越久範圍越大、傷害越高。",
  "skill.frost_guard.brief": "得到護甲與護盾；蓄力後揮出寒冷扇形，蓄越久越大越痛。",
  "skill.ice_fist.brief": "進入架式：普攻變成範圍冰拳，再按可以衝拳擊飛敵人。",
  "skill.frost_vein.brief": "寒冷傷害累積層數，下一次招式命中時引爆寒冷爆發並給你護盾。",
  "skill.storm_fin.brief": "受傷或造成寒冷傷害時充能，滿了會自動向附近敵人射出光彈。",
  "skill.shared_pain.brief": "記憶第一次造成傷害時，把一部分傷害傳給附近的其他敵人。",
  // 鉚影
  "skill.cross_edge.brief": "隨普攻切換型態：衝刺斬過敵人，或原地無敵旋斬。",
  "skill.ink_nail.brief": "射出穿透追影飛釘，再按可以瞬移到被標記的敵人身後。",
  "skill.tide_stance.brief": "進入架式：攻擊力、射程與攻速提升，每次普攻都射出暗潮波。",
  "skill.mist_veil.brief": "瞬移並隱身；現身時在身邊爆發並擊退敵人。",
  "skill.edge_momentum.brief": "多餘的攻速轉成攻擊力；任何位移後短時間內必定暴擊。",
  "skill.wind_scar.brief": "位移後下一次普攻必定暴擊；迴避後的普攻變成前衝斬。",
  "skill.death_quartet.brief": "普攻疊上死印，每第四次普攻引爆全部死印並提升攻速。",
  // 綴頁
  "skill.falling_pages.brief": "對附近的敵人輪流投下爆炸的光頁，並使他們緩速。",
  "skill.ember_ring.brief": "展開跟著你的灼熱火環，環上的敵人持續受到傷害。",
  "skill.open_slash.brief": "書頁朝最近的敵人展開斬擊並擊退；命中後你會加速。",
  "skill.dusk_rain.brief": "蓄力後放出墨點，落在附近的敵人身上，蓄越久越多。",
  "skill.prism_eyes.brief": "普攻改成自動：敵人進入射程，書本就會自己射出稜彈。",
  // 輕語
  "skill.leaf_hound_call.brief": "召喚葉犬從天而降擊飛敵人，之後留下來追咬附近的敵人。",
  "skill.moon_pact_leap.brief": "月獸一直跟著你戰鬥；施放時牠躍向目標，落地暈眩敵人。",
  "skill.grove_command.brief": "命令所有召喚物集中攻擊目標，你和召喚物一起加速。",
  "skill.serpent_blessing.brief": "終極。祝福召喚物或隊友：更硬、更快，攻擊時射出蛇紋彈並回血。",
  "skill.pack_heart.brief": "治療或增益友方時結契，結契者的攻擊會在目標處引發爆炸。",
  "skill.life_circle.brief": "召喚物分享你的屬性；你命中敵人時召喚物回血並延長存在時間。",
  // 赤鐵
  "skill.scorch_slam.brief": "蓄力後把戰錘砸向前方，蓄越久越大越痛；蓄力中不可阻擋。",
  "skill.vow_leap.brief": "躍向敵人並揮下戰錘；攻擊效果觸發時縮短冷卻。",
  "skill.anvil_sanctum.brief": "祝福腳下的土地：給予護盾，站在上面時更硬、攻速更快、不可阻擋。",
  "skill.sun_rite.brief": "在周圍引爆太陽之力並吸引敵人攻擊自己，之後攻擊追加傷害。",
  "skill.steadfast_anvil.brief": "提升最大生命；每第四次普攻必定暴擊，推開並暈眩敵人。",
  "skill.mercy_hammer.brief": "提升攻擊力；每第四次普攻揮出光弧，連續命中提升攻速並回血。",
  // 星屑
  "skill.ether_loop.brief": "射出會飛回來的光梭，再按在光梭處爆炸並定身敵人。",
  "skill.nova_burst.brief": "按住在游標處生成越長越大的星體，放開引爆，蓄滿必定暴擊。",
  "skill.star_cataclysm.brief": "得到護盾與法力加成，期間可以再按，在游標處降下流星。",
  "skill.still_breath.brief": "吟唱片刻：期間無敵，其他技能的冷卻大幅縮短。",
  "skill.exotic_core.brief": "施放記憶累積星塵，下一次普攻一次射出，層數越多爆炸越大。",
  "skill.star_convergence.brief": "施放記憶後提升攻擊力並重置普攻，期間普攻會彈射到附近敵人。",
};
