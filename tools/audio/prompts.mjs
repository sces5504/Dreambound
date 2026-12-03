// 每個音檔的生成提示詞（ElevenLabs）。id＝assets/audio/sounds.json 的音效鍵（key 有寫就用 key）／music.json 的槽名；
// cue＝規格包的聲音家族（sodrecomp/deliverables/audio_spec/sound_cue_catalog.json）；use＝試聽頁顯示的「什麼時候播」。
// duration 秒（音效最短 0.5）；takes＝生成幾個候選；loop＝無縫循環；variants＝遊戲裡每次隨機挑一個（只給反覆出現的戰鬥聲；
// 介面、獎勵、提示類一律固定一個檔案，使用者 2026-12-03：按鈕每次不一樣很怪）。
// 預算（使用者 2026-12-03：在現有額度內做完）：音效約 10 點／秒、音樂約 12.5 點／秒。
// 呼叫者：tools/audio/generate.mjs、process.mjs、promote.mjs。

// 共用尾巴：同一套音色（暗色奇幻、俯視角動作），乾淨單發，沒有音樂和人聲。
const SFX = "dark fantasy action game sound effect, single isolated sound, clean, close, no music, no voice, no background ambience";
const SOFT = "fantasy game sound effect, soft and warm, clean, no music, no voice";
const UI = "fantasy game menu UI sound, subtle, short, clean, consistent, no music, no voice";
const NOMETAL = "no metal ring, no blade sound, no sword";

const s = (id, cue, use, duration, takes, prompt, extra = {}) => ({ id, cue, use, duration, takes, prompt, ...extra });
const V = { variants: true };

export const SOUNDS = [
  // ── 英雄普攻（每位角色的武器）──
  s("swing_blade", "combat.swing", "女武神的劍：普攻揮擊", 0.5, 4, `quick light silver sword swing whoosh, thin blade cutting air, very short tail, ${SFX}`, { key: "swing", ...V }),
  s("swing_rivet", "combat.swing", "鉚影的機械細劍：普攻揮擊", 0.5, 3, `fast thin rapier swing whoosh with a tiny mechanical gear click, short, ${SFX}`, V),
  s("swing_claw", "combat.swing", "伊芮的翼爪：普攻揮擊", 0.5, 3, `light airy claw swipe, feathery whoosh with a faint thin metal flutter, short, ${SFX}`, V),
  s("swing_heavy", "combat.swing_heavy", "赤鐵的錘：普攻揮擊", 0.7, 3, `heavy war hammer swing, deep low whoosh with weight, short, ${SFX}`, V),
  s("shot_rifle", "combat.shot", "硝徑的長槍：普攻射擊", 0.6, 3, `old flintlock long rifle single gunshot, crisp short crack with tiny wooden mechanism click, small and not too loud, ${SFX}`, V),
  s("shot_ice", "combat.shot", "寒鑄的法杖冰彈：普攻射擊", 0.5, 3, `small ice shard launched from a magic staff, crisp frosty pop with a cold whoosh, not shrill, ${SFX}`, V),
  s("shot_page", "combat.shot", "綴頁的書頁石彈：普攻射擊", 0.5, 3, `magic book fires a small glowing stone, quick paper page flutter with a soft purple magic pop, ${SFX}`, V),
  s("shot_moss", "combat.shot", "輕語的木杖苔光：普攻射擊", 0.5, 3, `small nature magic mote shot from a wooden staff, soft leafy whoosh with a gentle woody chime, ${SFX}`, V),
  s("shot_star", "combat.shot", "星屑的星晶彈：普攻射擊", 0.5, 3, `tiny star crystal magic bolt, soft sparkling pop, warm not shrill, ${SFX}`, V),
  s("thrust", "combat.thrust", "突刺類招式（弓步刺、疾刺）", 0.5, 3, `fast rapier thrust stab, sharp narrow air pierce, very short, ${SFX}`, V),

  // ── 受擊：依敵人的肉質（src/audio/materials.js）──
  s("hit_flesh", "combat.hit", "打中肉質敵人（野獸、狼、蝙蝠、人形）", 0.5, 4, `blunt punchy impact into a fleshy creature body, meaty thump with a slight wet smack, ${NOMETAL}, ${SFX}`, V),
  s("hit_wood", "combat.hit", "打中木質敵人（棘足、榆槌、藤縛雲軀）", 0.5, 4, `impact on a wooden tree creature, dry woody knock with crunching bark and a little leaf rustle, ${NOMETAL}, ${SFX}`, V),
  s("hit_shell", "combat.hit", "打中甲殼敵人（甲蟲、蜘蛛、鉗蟹、裂冠）", 0.5, 4, `impact on a hard insect carapace, crunchy chitin crack with a hollow click, ${NOMETAL}, ${SFX}`, V),
  s("hit_stone", "combat.hit", "打中岩石敵人（熔岩元素、立柱、泰坦）", 0.5, 4, `impact on a rock golem, heavy stone thud with small gravel crumble, ${NOMETAL}, ${SFX}`, V),
  s("hit_crystal", "combat.hit", "打中晶體敵人（幽晶、冰棱、晶簇）", 0.5, 4, `impact on a crystal creature, short crisp crystal chip with a soft glassy tick, not shrill, ${NOMETAL}, ${SFX}`, V),
  s("hit_spirit", "combat.hit", "打中靈體敵人（墨影兵、幻軀、浮標）", 0.5, 4, `impact on a ghostly ink spirit, soft muffled smack with a dark airy magic puff, ${NOMETAL}, ${SFX}`, V),
  s("hit_metal", "combat.hit", "打中穿甲敵人（北境鐵誓、雙首領、三誓）", 0.5, 4, `impact on a heavily armored warrior, dull heavy armor plate thunk, short, no ringing, ${SFX}`, V),
  s("hit_slime", "combat.hit", "打中軟囊敵人（苔囊、孵化器）", 0.5, 4, `impact on a squishy slime sac creature, wet squelch splat, short, ${NOMETAL}, ${SFX}`, V),
  s("crit_accent", "combat.crit", "暴擊：疊在材質受擊上的一層重音（不另播一般命中）", 0.5, 3, `critical hit accent, deep punchy low boom with a short bright magical spark, very short, ${NOMETAL}, ${SFX}`, V),

  // ── 死亡：依肉質 ──
  s("death_flesh", "enemy.death", "肉質敵人死亡", 0.9, 3, `beast creature dies, short pained animal growl and body collapsing thud, no human voice, ${SFX}`, V),
  s("death_wood", "enemy.death", "木質敵人死亡", 0.9, 3, `wooden forest creature dies, branches cracking and collapsing with leaves rustling, short, ${SFX}`, V),
  s("death_shell", "enemy.death", "甲殼敵人死亡", 0.9, 3, `giant insect dies, carapace cracking and spindly legs clattering as it collapses, short, ${SFX}`, V),
  s("death_stone", "enemy.death", "岩石敵人死亡", 1.0, 3, `rock monster crumbles apart, stones falling with dust, short, ${SFX}`, V),
  s("death_crystal", "enemy.death", "晶體敵人死亡", 0.9, 3, `crystal creature shatters into shards, crisp crystal break with a soft magical shimmer tail, ${SFX}`, V),
  s("death_spirit", "enemy.death", "靈體敵人死亡", 0.9, 3, `ghostly ink spirit dissipates, dark airy whoosh fading away, ${SFX}`, V),
  s("death_metal", "enemy.death", "穿甲敵人死亡", 0.9, 3, `armored warrior collapses, armor pieces clattering to the ground, short, ${SFX}`, V),
  s("death_slime", "enemy.death", "軟囊敵人死亡", 0.8, 3, `slime sac creature bursts, wet pop and splatter, short, ${SFX}`, V),

  // ── 敵人的動作 ──
  s("enemy_warn", "enemy.warn", "一般敵人出招前的預警（很輕）", 0.5, 3, `very short subtle warning swish before an enemy attack, low and soft, ${SFX}`),
  s("enemy_spit", "enemy.release", "敵人吐彈（苔囊、囊砲）", 0.5, 3, `creature spits a glob of acid, short wet spit, ${SFX}`, V),
  s("enemy_bolt", "enemy.release", "敵人放魔法彈", 0.6, 3, `enemy fires a dark magic bolt, low purple whoosh, short, ${SFX}`, V),
  s("enemy_arrow", "enemy.release", "敵人射箭（墨簷哨）", 0.5, 3, `bow releases an arrow, short string twang and whoosh, ${SFX}`, V),
  s("enemy_dash", "enemy.release", "敵人衝撞／突進", 0.6, 3, `monster charges forward, heavy rushing whoosh with scrabbling claws, short, ${SFX}`, V),
  s("enemy_jump", "enemy.release", "敵人跳起", 0.5, 3, `creature leaps into the air, quick effort whoosh, short, ${SFX}`, V),
  s("enemy_land", "boss.land", "一般敵人落地", 0.7, 3, `medium creature lands heavily on the ground, thud with a puff of dust, short, ${SFX}`, V),
  s("enemy_blink", "magic.blink", "敵人瞬移", 0.6, 3, `quick dark teleport, short spatial zip with a soft pop, ${SFX}`, V),
  s("enemy_summon", "enemy.summon", "敵人出現／召喚（一群只播一次）", 1.0, 3, `dark summoning portal, magical swirl as monsters emerge, short, ${SFX}`),

  // ── 首領 ──
  s("boss_intro", "boss.intro", "首領登場", 2.5, 2, `massive boss monster appears, deep ominous low roar with rumble, no words, ${SFX}`),
  s("boss_phase", "boss.phase", "首領轉階段／狂暴", 2.0, 2, `boss enters an enraged second phase, energy surge burst with a deep growl, ${SFX}`),
  s("boss_warn", "boss.warn", "首領大招／重大攻擊的預警", 1.0, 3, `warning cue for an incoming powerful boss attack, deep ominous rising whoosh, short, ${SFX}`),
  s("boss_charge", "boss.charge", "首領／敵人蓄力", 1.2, 2, `dark energy charging up, rising low hum, short, ${SFX}`),
  s("boss_mark", "boss.mark", "點名（被首領鎖定）", 0.6, 3, `target lock-on warning, ominous short pulse ping, ${SFX}`),
  s("boss_land", "boss.land", "首領跳起落地的重撞擊", 1.3, 3, `giant boss monster lands from a jump, massive heavy ground slam, deep thud with rock debris, ${SFX}`, V),
  s("boss_death", "boss.death", "首領倒下", 3.0, 2, `huge monster boss final death, deep fading roar into heavy collapse and rumble, no words, ${SFX}`),

  // ── 首領招式（2026-12-03 第二批，使用者：首領打起來很安靜）：src/audio/boss_moves.js 依「哪位首領、哪一招」挑 ──
  // 起手（招式開始、蓄勢）
  s("boss_tell_melee", "boss.tell", "首領近戰招式起手（舉起武器／爪子往後拉）", 0.8, 3, `huge boss raises a giant weapon to strike, heavy armor and leather creak with a low rising whoosh of weight, tense, ${SFX}`, V),
  s("boss_tell_slam", "boss.tell", "首領重擊／踐踏起手（蓄力要砸地）", 1.0, 3, `giant monster gathers strength before slamming the ground, deep low rumble swelling up with ground tremor, ${SFX}`, V),
  s("boss_beam_charge", "boss.tell", "首領光束／雷射蓄力", 1.5, 3, `powerful energy beam charging up, intense rising electric hum building to a peak, ominous, ${SFX}`),
  s("boss_summon", "boss.tell", "首領召喚小怪／種下東西", 1.5, 3, `dark summoning portal tears open, deep swirling magic whoosh with eerie low resonance, ${SFX}`),
  s("boss_blink", "boss.tell", "首領瞬移／影行", 0.8, 3, `huge boss teleports, heavy air displacement whoosh with a dark magical snap, ${SFX}`, V),
  s("boss_roar", "boss.tell", "首領咆哮（野獸型）", 2.0, 3, `enormous monster beast roar, deep guttural and terrifying, powerful, no human voice, ${SFX}`),
  s("boss_void", "boss.tell", "首領黑洞／吸引／反重力", 2.0, 3, `gravity vortex forming, deep sucking implosion swell with warped low drone, ominous, ${SFX}`),
  s("boss_grab", "boss.tell", "首領抓取／捕捉／牽引", 0.8, 3, `giant claw lunges to grab, fast heavy whoosh ending in a rough grip snatch, ${SFX}`),
  s("boss_guard", "boss.tell", "首領架起護壁／反擊架式", 0.8, 3, `boss raises a heavy magical guard barrier, solid dense whoomp with a shimmering hum, ${SFX}`),
  s("boss_cast_holy", "boss.tell", "首領施法起手：聖光（北極星、曙光守望者、三誓）", 1.2, 3, `holy light magic gathering power, radiant rising choir-like shimmer without voices, bright and threatening, ${SFX}`, V),
  s("boss_cast_ice", "boss.tell", "首領施法起手：冰（霜王）", 1.2, 3, `ice magic gathering power, crackling frost forming with a cold rising whoosh, ${SFX}`, V),
  s("boss_cast_fire", "boss.tell", "首領施法起手：火（赤燼泰坦）", 1.2, 3, `fire magic gathering power, roaring flames swelling with deep heat rumble, ${SFX}`, V),
  s("boss_cast_star", "boss.tell", "首領施法起手：星（暮星織者、厄瑞玻斯）", 1.2, 3, `cosmic star magic gathering power, deep shimmering celestial swell with sparkling resonance, ${SFX}`, V),
  s("boss_cast_dark", "boss.tell", "首領施法起手：暗（燈司祭、噬界者、湮滅獵手、墨首領）", 1.2, 3, `dark shadow magic gathering power, menacing low whispering swirl without words, rising, ${SFX}`, V),
  s("boss_cast_earth", "boss.tell", "首領施法起手：大地（裂冠、地龍）", 1.2, 3, `earth magic gathering power, grinding rocks and rising deep rumble, ${SFX}`, V),
  // 出手瞬間（蓄勢結束、真的打出去）
  s("boss_swing", "boss.strike", "首領近戰出手（大揮擊）", 0.7, 4, `massive boss weapon swing, enormous deep whoosh cutting air, heavy and fast, ${SFX}`, V),
  s("boss_dash", "boss.strike", "首領衝撞／突進出手", 0.8, 3, `giant boss charges forward, heavy rushing whoosh with thundering footsteps, ${SFX}`, V),
  s("boss_beam_fire", "boss.strike", "首領光束發射", 1.8, 3, `massive energy beam fires, powerful sustained blast with crackling roar, ${SFX}`),
  s("boss_volley", "boss.strike", "首領齊射／彈幕放出", 1.0, 3, `boss launches a volley of magic projectiles, rapid series of heavy whooshing launches, ${SFX}`, V),
  // 命中（首領的範圍落下）
  s("boss_slash_impact", "boss.impact", "首領斬擊落地（大刀砍進地面）", 0.7, 4, `giant blade cleaves into the ground, heavy crunching cut with dirt burst, ${SFX}`, V),
  s("boss_quake", "boss.impact", "首領大範圍重擊（大範圍砸地）", 1.5, 3, `colossal ground slam shockwave, huge deep boom with cracking earth and falling debris, ${SFX}`, V),
  s("boss_impact_holy", "boss.impact", "首領聖光範圍命中", 1.0, 4, `big holy light explosion, radiant bright burst with deep thump, ${SFX}`, V),
  s("boss_impact_ice", "boss.impact", "首領冰系範圍命中", 1.0, 4, `big ice explosion, heavy shattering ice burst with cold crunch, ${SFX}`, V),
  s("boss_impact_fire", "boss.impact", "首領火系範圍命中", 1.0, 4, `big fire explosion, lava burst with deep roaring flames, ${SFX}`, V),
  s("boss_impact_star", "boss.impact", "首領星系範圍命中", 1.0, 4, `cosmic star explosion, deep shimmering celestial burst with sparkling tail, ${SFX}`, V),
  s("boss_impact_dark", "boss.impact", "首領暗系範圍命中", 1.0, 4, `dark shadow explosion, deep menacing void burst with whooshing tail, ${SFX}`, V),
  s("boss_impact_earth", "boss.impact", "首領大地範圍命中", 1.0, 4, `rock spikes burst from the ground, heavy crunching stone impact with debris, ${SFX}`, V),
  // 大招（boss.ultimate）
  s("boss_ult_holy", "boss.ultimate", "首領大招：聖光", 3.0, 2, `ultimate holy attack begins, enormous radiant power surge rising to a blinding peak, epic and cinematic, ${SFX}`),
  s("boss_ult_ice", "boss.ultimate", "首領大招：冰", 3.0, 2, `ultimate ice attack begins, blizzard surge with massive ice forming and cracking, epic and cinematic, ${SFX}`),
  s("boss_ult_fire", "boss.ultimate", "首領大招：火", 3.0, 2, `ultimate fire attack begins, volcanic eruption build-up with roaring inferno, epic and cinematic, ${SFX}`),
  s("boss_ult_star", "boss.ultimate", "首領大招：星", 3.0, 2, `ultimate cosmic attack begins, the sky splits with deep celestial resonance and rising star energy, epic and cinematic, ${SFX}`),
  s("boss_ult_dark", "boss.ultimate", "首領大招：暗", 3.0, 2, `ultimate dark attack begins, overwhelming shadow surge with deep void rumble, epic and cinematic, ${SFX}`),
  s("boss_ult_earth", "boss.ultimate", "首領大招：大地", 3.0, 2, `ultimate earth attack begins, the ground heaves with a colossal rumble and cracking rock, epic and cinematic, ${SFX}`),

  // 依屬性的登場／轉階段／倒下（原本的 boss_intro 等是野獸吼叫，不適合聖騎士、星術師）
  ...[
    ["holy", "a radiant holy guardian descends", "majestic bright choir-like swell without voices, heavy armored landing", "holy light shatters and fades away, crystalline collapse with a fading radiant tone"],
    ["ice", "a frost beast king appears", "howling icy wind, deep wolf-like growl, ice cracking", "the ice beast king falls, dying growl as ice shatters into wind"],
    ["fire", "a colossal fire titan rises", "volcanic rumble, roaring flames, grinding stone", "the fire titan collapses, flames dying out with massive stone crumbling"],
    ["star", "a cosmic star sorceress manifests", "deep celestial shimmer swelling with sparkling resonance and a low boom", "the cosmic being disperses, star energy unravels into a fading shimmer and deep boom"],
    ["dark", "a shadow lord emerges", "deep menacing dark swell with wordless whispers and a heavy impact", "the shadow lord dissolves, dark energy implodes and fades into silence"],
    ["earth", "a giant ancient monster bursts from the earth", "ground cracking, deep monstrous roar", "the giant monster's final roar into a heavy collapse with rumbling earth"],
  ].flatMap(([t, who, how, death]) => [
    s(`boss_intro_${t}`, "boss.intro", `首領登場（${t}）`, 2.5, 2, `boss entrance: ${who}, ${how}, epic and cinematic, no words, ${SFX}`),
    s(`boss_phase_${t}`, "boss.phase", `首領轉階段（${t}）`, 2.0, 2, `boss enters an enraged second phase: ${who} surges with power, ${how}, intense, no words, ${SFX}`),
    s(`boss_death_${t}`, "boss.death", `首領倒下（${t}）`, 3.0, 2, `boss death: ${death}, epic and final, no words, ${SFX}`),
  ]),
  // 敵人被控制（英雄打出來的暈眩、定身）
  s("status_stun", "status.stun", "敵人被暈眩", 0.7, 3, `enemy gets stunned, quick dizzy bonk with a short ringing chime swirl, ${SFX}`, V),
  s("status_root", "status.root", "敵人被定身", 0.7, 3, `enemy gets rooted in place, quick snapping vines and grip crunch, ${SFX}`, V),

  // ── 記憶與精華的特效聲（2026-12-03 第二批：依技能特效的種類 src/audio/fx_sounds.js）──
  s("skill_blade", "skill.strike", "斬擊類記憶命中（劍波、爪擊、旋斬）", 0.6, 4, `powerful magic blade slash, sharp energized whoosh with a bright cutting edge, ${SFX}`, V),
  s("skill_slam", "skill.strike", "砸地類記憶命中（重落地、震地、地刺）", 0.8, 4, `heavy magical ground slam, deep punchy boom with rock crunch, ${SFX}`, V),
  s("skill_blunt", "skill.strike", "打擊類記憶命中（重拳、上勾、彈射）", 0.5, 4, `strong punchy magical strike impact, tight thump with a spark, ${NOMETAL}, ${SFX}`, V),
  s("skill_implosion", "skill.strike", "內爆／黑洞類記憶命中", 1.0, 3, `magical implosion, air sucked inward then a deep compressed pop, ${SFX}`, V),
  s("skill_lightning", "skill.strike", "雷電類記憶命中", 0.7, 4, `lightning strike magic, sharp electric crack with crackling zap tail, ${SFX}`, V),
  s("skill_arcane", "skill.strike", "奧術類記憶命中（魔力爆、符文）", 0.7, 4, `arcane magic burst, resonant shimmering pulse with a soft deep thump, ${SFX}`, V),
  s("skill_nature", "skill.strike", "自然類記憶命中（藤蔓、花、毒）", 0.7, 4, `nature magic strike, whipping vines and leaves with an organic woody snap, ${SFX}`, V),
  s("skill_water", "skill.strike", "水系記憶命中（漣漪、水花、漩渦）", 0.7, 4, `water magic splash, heavy watery burst with a bubbly tail, ${SFX}`, V),
  s("skill_beam", "skill.strike", "光束類記憶（能量光束、雷射）", 1.0, 3, `focused energy beam blast, bright humming zap burst, ${SFX}`, V),
  s("lightning_cast", "skill.cast", "雷電類記憶施放", 0.6, 3, `electric magic charging and release, crackling static snap, ${SFX}`, V),
  s("nature_cast", "skill.cast", "自然類記憶施放", 0.6, 3, `nature magic cast, rustling leaves swirl with a soft woody chime, ${SFX}`, V),
  s("water_cast", "skill.cast", "水系記憶施放", 0.6, 3, `water magic cast, swirling water whoosh with gentle bubbles, ${SFX}`, V),
  s("proc_fire", "essence.proc", "精華觸發：火", 0.5, 3, `small fire spark ignite, quick soft flame puff, subtle, ${SFX}`, V),
  s("proc_ice", "essence.proc", "精華觸發：冰", 0.5, 3, `small frost sparkle, quick crisp icy tinkle, subtle, ${SFX}`, V),
  s("proc_holy", "essence.proc", "精華觸發：聖光／治療", 0.5, 3, `small holy sparkle, quick warm bright chime shimmer, subtle, ${SFX}`, V),
  s("proc_impact", "essence.proc", "精華觸發：打擊／爆炸", 0.5, 3, `small extra impact pop, quick punchy thump with a spark, subtle, ${NOMETAL}, ${SFX}`, V),
  s("proc_arcane", "essence.proc", "精華觸發：奧術／其他", 0.5, 3, `small arcane magic blip, quick soft resonant shimmer, subtle, ${SFX}`, V),
  s("proc_lightning", "essence.proc", "精華觸發：雷電", 0.5, 3, `small electric zap, quick tiny crackle, subtle, ${SFX}`, V),
  s("proc_shadow", "essence.proc", "精華觸發：暗", 0.5, 3, `small dark magic puff, quick soft shadowy whoosh, subtle, ${SFX}`, V),
  s("proc_nature", "essence.proc", "精華觸發：自然／水", 0.5, 3, `small nature magic sparkle, quick leafy rustle with a soft chime, subtle, ${SFX}`, V),

  // ── 角色 ──
  s("hero_hurt", "hero.hurt", "自己的英雄受傷（隊友受傷不播這個）", 0.5, 3, `player character takes damage, dull low body thump with a short cloth and armor rattle, no voice, ${SFX}`, { key: "hit_hero", ...V }),
  s("dodge", "hero.dodge", "閃避翻滾／衝刺", 0.5, 3, `fast dodge roll dash, quick cloth swish and air whoosh, light footstep scuff, ${SFX}`, V),
  s("blink", "magic.blink", "英雄瞬移類位移", 0.6, 3, `magical blink teleport, quick airy zip with a soft shimmer, short, ${SFX}`, V),
  s("parry", "hero.parry", "格擋反擊成功", 0.8, 3, `perfect parry, clean bright steel clash with a short ring, satisfying, ${SFX}`),
  s("block", "hero.block", "擋下攻擊（架式／護盾擋住）", 0.5, 3, `small energy shield deflects an attack, short soft thunk with a shimmer, ${SFX}`, V),
  s("shield_up", "hero.shield", "得到護盾", 0.8, 3, `magical shield forming around the player, soft shimmering energy hum, short, ${SOFT}`),
  s("shield_break", "hero.shield_break", "護盾破碎", 0.8, 3, `magical energy shield shatters, crystalline crack, short, ${SFX}`),
  s("stagger", "hero.stagger", "打斷／暈眩／失衡", 0.7, 3, `enemy staggered and stunned, heavy thump with a short dizzy ring, ${SFX}`),
  s("hero_down", "hero.down", "自己的英雄倒地", 1.5, 2, `player character falls down defeated, sinking low tone with a soft body thud, no voice, ${SFX}`),
  s("hero_revive", "hero.revive", "被救起／復活", 1.5, 2, `warm magical revival, gentle rising chime with a soft glow, ${SOFT}`),
  s("heal", "hero.heal", "治療（連續小治療會合併）", 1.0, 3, `gentle healing spell, soft rising sparkle, ${SOFT}`),
  s("pay_life", "hero.pay", "用生命支付（不是受傷）", 0.6, 2, `life energy drained, soft low magical suction, ${SFX}`),
  s("levelup", "hero.levelup", "英雄升級", 2.0, 2, `level up, short uplifting magical chime arpeggio, warm, ${SOFT}`),

  // ── 技能元素 ──
  s("ice_cast", "element.ice", "冰系技能施放", 0.9, 3, `ice magic spell cast, crystals forming quickly with a cold wind burst, crisp but not shrill, ${SFX}`, V),
  s("ice_hit", "element.ice", "冰系技能命中／爆開", 0.8, 3, `ice spell impact, frost burst with crunchy ice crystals, not shrill, ${SFX}`, V),
  s("fire_cast", "element.fire", "火系技能施放", 0.9, 3, `fire spell cast, whoosh of flames igniting, ${SFX}`, V),
  s("fire_hit", "element.fire", "火系技能命中", 0.8, 3, `fireball impact, short burst of flames with crackle, ${SFX}`, V),
  s("light_cast", "element.light", "光／雷系技能施放", 0.9, 3, `holy light and lightning spell cast, bright resonant electric shimmer, ${SFX}`, V),
  s("light_hit", "element.light", "光／雷系技能命中", 0.7, 3, `lightning strike impact, short electric zap crack, ${SFX}`, V),
  s("dark_cast", "element.dark", "暗系技能施放", 0.9, 3, `dark void magic cast, low whoosh gathering shadows, ${SFX}`, V),
  s("dark_hit", "element.dark", "暗系技能命中", 0.7, 3, `dark magic impact, deep muffled void pulse, short, ${SFX}`, V),
  s("magic_cast", "magic.cast", "一般技能施放（沒有元素的）", 0.7, 3, `arcane spell cast, soft magical whoosh with a sparkle, short, ${SFX}`, V),
  s("magic_hit", "magic.impact", "一般技能範圍命中", 0.7, 3, `arcane magic area impact, punchy soft magical burst, short, ${SFX}`, V),
  s("explosion", "combat.explosion", "爆炸（炸彈、隕石）", 1.2, 3, `magical explosion, punchy boom with a fast decay, short tail, ${SFX}`, V),
  s("chain", "combat.chain", "連鎖閃電", 0.6, 3, `chain lightning arcing between targets, crackling electric zip, ${SFX}`, V),
  s("spin", "combat.spin", "旋轉斬（每圈一聲，限頻）", 0.5, 3, `spinning blade whirl, quick circular whoosh, ${SFX}`, V),
  s("buff", "magic.buff", "增益／架式啟動", 1.0, 3, `power-up buff activated, rising magical shimmer, short, ${SOFT}`),
  s("proc", "essence.proc", "精華被動觸發（很輕、限頻）", 0.5, 3, `tiny subtle magical trigger ping, very soft and short, ${SOFT}`),
  s("summon", "enemy.summon", "英雄召喚（葉犬、狼人、幼龍）", 1.0, 3, `friendly summoning, leafy magical spawn swirl, short, ${SOFT}`),

  // ── 房間／物品 ──
  s("door_seal", "world.seal", "封門（進入戰鬥）", 1.2, 3, `magical barrier seals the room exits, low heavy stone gate thud with an energy hum, ${SFX}`),
  s("exit_open", "world.exit", "出口打開", 1.5, 3, `magical portal opens, airy spatial whoosh with soft resonance, ${SOFT}`),
  s("warp", "world.warp", "傳送／過房", 1.5, 3, `teleport travel transition, swirling magical whoosh, ${SOFT}`),
  s("room_clear", "world.clear", "清房", 2.0, 3, "short warm magical reward chime, soft bells and a gentle rising shimmer, fantasy game room cleared, no voice"),
  s("prop_break", "world.prop", "打碎礦石／道具", 0.8, 3, `breaking a glowing ore rock, stone crack with tiny crystal chips, ${SFX}`, V),
  s("campfire", "world.rest", "營火休息", 2.0, 2, `resting at a campfire, warm fire crackle with a soft chime, ${SOFT}`),
  s("shrine_appear", "item.appear", "祭壇／獎勵出現", 1.5, 3, `magical altar appears, soft rising shimmer, ${SOFT}`),
  s("shrine_use", "item.use", "啟動祭壇", 1.5, 3, `activating a magical altar, resonant activation hum rising, ${SOFT}`),
  s("item_drop", "item.drop", "物品掉到地上", 0.6, 3, `magical item drops on the ground, soft thud with a tiny sparkle, ${SOFT}`),
  s("pickup", "item.pickup", "撿起記憶／精華", 0.8, 3, "picking up a magical gem item, short bright sparkle with a soft crystal tone, fantasy game, no voice"),
  s("dismantle_hold", "item.dismantle_loop", "按住 G 分解（循環，放開就停）", 3, 1, `magical crystal being slowly drained, low steady humming energy, ${SFX}`, { loop: true }),
  s("dismantle_break", "item.dismantle", "分解成功", 0.8, 3, `magical gem crushed, crystal break with a sparkle, short, ${SFX}`),
  s("sell", "item.sell", "賣出物品", 0.8, 3, `selling an item, coins clinking into a pouch, ${SOFT}`),
  s("shop_refresh", "item.refresh", "刷新商店", 0.8, 3, `shop restocking, quick card shuffle with a soft chime, ${SOFT}`),
  s("gold", "item.currency", "撿到金幣（短時間內合併）", 0.5, 3, `picking up a few gold coins, light coin clink, ${SOFT}`, V),
  s("dust", "item.currency", "撿到夢塵（短時間內合併）", 0.5, 3, `picking up magical dream dust, soft sparkly twinkle, ${SOFT}`, V),
  s("orb", "item.pickup", "撿到回復球", 0.6, 3, `picking up a healing orb, soft bubbly chime, ${SOFT}`, V),
  s("soul", "item.appear", "靈魂／魂燈出現或使用", 1.2, 2, `ghostly soul appears, soft ethereal whoosh, ${SOFT}`),

  // ── 介面（固定一個檔案，不隨機）──
  s("ui_hover", "ui.hover", "滑鼠移到按鈕上（很輕）", 0.5, 3, `very soft tiny tick, barely audible, dry wooden tap, ${UI}`),
  s("ui_click", "ui.click", "按鈕點擊", 0.5, 3, `soft wooden button click, gentle and clear, ${UI}`),
  s("ui_open", "ui.open", "打開面板／視窗", 0.5, 3, `menu panel opens, soft paper and cloth whoosh upward, ${UI}`),
  s("ui_close", "ui.close", "關閉面板／視窗", 0.5, 3, `menu panel closes, soft paper fold downward, ${UI}`),
  s("ui_equip", "ui.equip", "裝上記憶／精華、換配裝", 0.6, 3, `equipping a magic item, small clasp click with a bright chime, ${UI}`),
  s("ui_deny", "ui.deny", "不能這樣做", 0.5, 3, `action denied, soft low muted thunk, not harsh, ${UI}`),
  s("ui_start", "ui.start", "開始一局", 1.5, 3, `start adventure confirm, short uplifting magical swell, ${UI}`),
  s("ui_claim", "ui.claim", "領取獎勵", 1.5, 3, `claim reward, warm magical chime, ${UI}`),
  s("party_notice", "party.notice", "多人：隊友加入／離開／回來", 0.6, 2, `soft notification chime, friendly, ${UI}`),
  s("party_propose", "party.propose", "多人：有人提議過房", 1.0, 2, `group travel proposal notification, soft horn-like chime, ${UI}`),
  s("party_cancel", "party.cancel", "多人：過房取消", 0.5, 2, `soft descending cancel tone, ${UI}`),
  s("tutorial_done", "tutorial.done", "教學：完成一個目標", 1.0, 2, `small achievement confirm chime, ${UI}`),

  // ── 環境（只在遊戲房間裡、很小聲；標題／大廳沒有）──
  s("amb_duskhusk", "ambience.zone", "暮穗林的環境底聲", 20, 2, "calm dark forest at dusk ambience, gentle wind through leaves, very sparse distant birds, soft and quiet, seamless loop, no music", { loop: true }),
  s("amb_inkcourt", "ambience.zone", "靛痕庭的環境底聲", 20, 1, "dry hollow empty stone courtyard ambience, faint dry wind, very distant soft wooden chimes, quiet, seamless loop, no music", { loop: true }),
  s("amb_darkcave", "ambience.zone", "礦潮穴的環境底聲", 20, 1, "deep cave ambience, cool air hum, sparse echoing water drips, quiet, seamless loop, no music", { loop: true }),
  s("amb_kilnridge", "ambience.zone", "熔脊的環境底聲", 20, 1, "volcanic ridge ambience, low furnace rumble, distant bubbling lava, quiet, seamless loop, no music", { loop: true }),
  s("amb_frostflint", "ambience.zone", "霜燧峰的環境底聲", 20, 1, "snowy mountain peak ambience, cold whistling wind, quiet, seamless loop, no music", { loop: true }),
  s("amb_windmast", "ambience.zone", "風桅群島的環境底聲", 20, 1, "high sky islands ambience, strong airy wind, distant flapping sails, quiet, seamless loop, no music", { loop: true }),
  s("amb_hushbell", "ambience.zone", "寂鐘原的環境底聲", 20, 1, "desolate murky plain ambience, low heavy wind breathing, very distant faint bell resonance, quiet, seamless loop, no music", { loop: true }),
  s("amb_pivotlight", "ambience.zone", "樞光庭的環境底聲", 20, 1, "celestial empty hall ambience, sparse ethereal resonant hum, quiet, seamless loop, no music", { loop: true }),
];

// 全部音樂共用：遊戲配樂、純演奏、可循環（不要結尾淡出）。
const MUS = "instrumental video game soundtrack, seamless loop, steady energy throughout, no ending, no fade out, no vocals";
const BOSS = "intense boss battle music for a dark fantasy top-down action roguelite";
const m = (id, use, seconds, prompt) => ({ id, use, seconds, prompt: `${prompt}, ${MUS}` });

export const MUSIC = [
  m("title", "標題畫面", 60, "melancholic dark fantasy title screen theme, slow and atmospheric, solo piano and soft string ensemble, distant wordless choir pad, dreamlike, 70 bpm"),
  m("lobby", "大廳（選角、星座）與圖鑑", 60, "cozy dark fantasy camp hub music, warm and calm, gentle lute and soft strings, light hand percussion, 80 bpm"),
  m("zone_duskhusk", "暮穗林：地圖與一般房間", 75, "dark fantasy forest exploration music for a top-down action roguelite, mysterious and warm, plucked harp and nylon guitar ostinato, low cello drones, soft frame drum pulse, hints of woodwind melody, 92 bpm"),
  m("zone_inkcourt", "靛痕庭", 60, "mysterious ink-wash courtyard exploration music, guzheng and bamboo flute over soft taiko pulse, tense and elegant, 90 bpm"),
  m("zone_darkcave", "礦潮穴", 60, "deep crystal cave exploration music, echoing marimba and glassy plucks, low droning strings, subtle pulse, 85 bpm"),
  m("zone_kilnridge", "熔脊", 60, "volcanic forge mountain exploration music, driving low drums, deep brass swells, anvil-like metallic percussion, 100 bpm"),
  m("zone_frostflint", "霜燧峰", 60, "frozen mountain peak exploration music, icy celesta and glassy pads, solemn strings, steady pulse, 88 bpm"),
  m("zone_windmast", "風桅群島", 60, "mysterious floating sky islands exploration music, eerie and wondrous, slow breathy low flute over sustained dark string drones, distant wordless choir pad, sparse glassy chimes, minor key, haunting and cold, no cheerful melody, light slow percussion, 80 bpm"), // 2026-12-03 使用者：原本的太歡樂，要神秘
  m("zone_hushbell", "寂鐘原", 60, "desolate plain of silent bells exploration music, eerie bowed bells and low choir drones, sparse unsettling pulse, 76 bpm"),
  m("zone_pivotlight", "樞光庭（最終區）", 60, "celestial final realm exploration music, luminous choir and harp, majestic yet ominous low strings, 84 bpm"),
  m("boss_duskhusk", "暮穗林首領戰（裂冠）", 60, `${BOSS}, ancient forest monster, aggressive taiko and low string ostinato, brass stabs, 140 bpm`),
  m("boss_inkcourt", "靛痕庭首領戰", 60, `${BOSS}, ink courtyard duel, fast taiko and erhu-like lead, aggressive strings, 145 bpm`),
  m("boss_darkcave", "礦潮穴首領戰", 60, `${BOSS}, cave priest, heavy pounding percussion, ominous choir, eerie crystal textures, 135 bpm`),
  m("boss_kilnridge", "熔脊首領戰", 60, `${BOSS}, fire titan, massive war drums, heavy low brass, 150 bpm`),
  m("boss_frostflint", "霜燧峰首領戰", 60, `${BOSS}, winter hunter king, driving strings, war horns, icy percussion, 145 bpm`),
  m("boss_windmast", "風桅群島首領戰", 60, `${BOSS}, star weaver in the sky, sweeping strings, choir, fast arpeggios, 150 bpm`),
  m("boss_hushbell", "寂鐘原首領戰", 60, `${BOSS}, earth dragon, heavy tolling bells, epic choir, pounding drums, 140 bpm`),
  m("boss_final", "最終首領（樞光庭）", 60, `${BOSS}, final boss, epic orchestral choir, relentless percussion, heroic and dark, 150 bpm`),
  m("victory", "結算：勝利", 30, "short triumphant victory theme, warm brass and strings, gentle and calm after the climax, 90 bpm"),
  m("defeat", "結算：失敗", 30, "melancholic defeat theme, soft piano and low strings, somber and quiet, 70 bpm"),
];
