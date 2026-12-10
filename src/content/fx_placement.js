// 特效的擺法（HD-2D，票 #34）：每個用到的特效在新畫面裡怎麼放進場景——形狀在地面上的「貼地」（ground）、往上長的「立起來」（stand）。
// 這是特效事實的一部分（每個特效自己的事）：從 src/content/fx_facts.js 拿（fxPlace、placeOf、fxMixed）；配方可以用 place 蓋掉單一用法。
// 舊畫面不讀它（只有 ?view=hd2d 的新畫面照它擺）。做法、判斷原則與混合型的清單：docs/hd2d/S6_FX_PLACEMENT.md；拆成兩層（FX_SPLIT）：docs/hd2d/S12_FX_COMPARE.md；
// 貼地時模組自己壓平（FX_FLATTEN）：docs/hd2d/F3_QUAKE_FX_PERF.md。
// 新增一個特效：在下面兩張表挑一張登記（漏寫 tests/fx_placement.test.mjs 會指出是哪一個）。

/**
 * 貼地：舊畫面「俯視」畫的、形狀就是地上那一塊的（刀光、扇形、光束、地裂、毒池），以及有方向、要對上判定長度的（投射物、噴射、連鎖閃電）。
 * 新畫面把整張特效平鋪在地面上（跟舊畫面的座標一樣 1 格 16 像素），不再套用假斜視的壓扁與「腳下圓環前後拉開」。
 */
const GROUND = [
  // 自製的俯視特效
  "custom/arc-sweep", "custom/blade-cyclone", "custom/bolt-link", "custom/claw-rake", "custom/cleave-crack", "custom/cone-wave", "custom/crescent-slash",
  "custom/crescent-wave", "custom/energy-beam", "custom/fire-cone", "custom/frost-cone", "custom/jaw-chomp", "custom/sword-wave",
  "custom/ground-zone", "custom/quake-ring", "custom/spark-pop", "custom/toxic-pool",
  // 有方向的刀光、刺擊、鞭擊（播放時跟著判定的方向旋轉）
  "melee/sword-slash", "melee/claw-swipe", "melee/dagger-flurry", "melee/double-slash", "melee/thrust", "melee/whip-crack", "melee/spin-slash", "melee/uppercut",
  // 噴射、連鎖、飛行的東西（投射物本體）
  "fire/fire-breath", "fire/flamethrower", "ice/frost-breath", "water/water-jet", "lightning/chain-lightning",
  "projectiles/arrow", "projectiles/bullet-tracer", "projectiles/energy-disc", "projectiles/laser-bolt", "projectiles/plasma-shot",
  "fire/fireball", "ice/ice-lance", "nature/vine-whip",
  // 地上的水面、漩渦
  "water/ripples", "water/whirlpool",
];

/**
 * 立起來：側視畫的、往上長的（爆炸、火柱、狀態圖示、光環、漂浮的球、會畫身體的死亡與閃現、營火）。
 * 新畫面當成面向鏡頭的立牌，腳底在特效的原點，前後順序照腳底。
 */
const STAND = [
  "arcane/arcane-orb", "arcane/blink-in", "arcane/blink-out", "arcane/mana-burst", "arcane/spell-charge", "arcane/time-stop", "arcane/portal",
  "critters/ghost", "critters/snake", "critters/wisp",
  "custom/buff-aura",
  "explosions/cartoon-pow", "explosions/grenade", "explosions/implosion", "explosions/plasma-explosion",
  "fire/brazier", "fire/campfire", "fire/spirit-flame",
  "holy/divine-shield", "holy/feather-burst", "holy/halo", "holy/sunburst",
  "ice/freeze", "ice/ice-crystal", "ice/snowflake-burst",
  "impacts/blunt-hit", "impacts/bullet-impact", "impacts/crit-hit", "impacts/hit-flash", "impacts/hit-spark", "impacts/parry", "impacts/ricochet", "impacts/shield-block",
  "lightning/ball-lightning", "lightning/charge-up", "lightning/zap-hit",
  "melee/hammer-smash", "melee/heavy-cleave",
  "nature/healing-bloom", "nature/leaf-storm",
  "pickups/collect-burst", "pickups/heart-pickup", "pickups/loot-beam", "pickups/crystal-shard", "pickups/gem-spin", "pickups/xp-orb",
  "scifi/emp-blast", "scifi/force-field", "scifi/warp-out",
  "shadow/black-hole", "shadow/curse", "shadow/dark-explosion", "shadow/eclipse", "shadow/hex-sigil", "shadow/necro-skulls", "shadow/shadow-flames", "shadow/void-orb",
  "spawn/coin-drop", "spawn/disintegrate", "spawn/dissolve-burn", "spawn/egg-hatch", "spawn/poof", "spawn/shatter-death", "spawn/soul-rise",
  "status/bleeding", "status/burning", "status/charmed", "status/confused", "status/cursed", "status/haste", "status/rage", "status/sleep", "status/stunned",
  "water/splash", "water/water-orb",
];

/**
 * 混合型：地上一層＋往上長的一層（地上的衝擊環＋煙柱、地上的橢圓＋冒出來的刺）。要拆成兩層各擺各的（票 #35）；
 * 這張票先用一種：值＝暫時的擺法。判斷：地上那一層是「照判定縮放的範圍」（fit 的大小就是它）就先貼地，往上長的才是主角就先立起來。
 */
const MIXED = {
  "lightning/thunderclap": "ground", "impacts/ground-slam": "ground", "impacts/heavy-landing": "ground", "shadow/shadow-tendrils": "ground", // 特效庫畫得很扁的腳下圓環（事實 flat）＋往上的東西
  "holy/heal-aoe": "ground", "fire/fire-ring": "ground", "spawn/spawn-portal": "ground", "arcane/rune-circle": "ground",
  "custom/dirt-burst": "ground", "custom/ice-spike-ring": "ground", "custom/thorn-ring": "ground", "custom/poison-fog": "ground", "custom/flame-trail": "ground",
  "custom/earth-spike": "stand", "custom/icicle-drop": "stand", "custom/ice-hammer": "stand", "custom/guard-wall": "stand",
  "explosions/small-explosion": "stand", "explosions/big-explosion": "stand", "fire/meteor": "stand", "arcane/star-fall": "stand",
  "lightning/lightning-strike": "stand", "holy/smite": "stand", "holy/heal": "stand",
  "nature/acid-splash": "stand", "nature/root-snare": "stand", "nature/thorns": "stand", "shadow/grasping-hands": "stand",
};

/**
 * 拆成兩層（票 #35 的代表作）：混合型裡已經做出「貼地的部分貼地、往上長的部分立起來」的。只有新畫面的特效頁讀（src/render/hd2d/fx_paint.js）；
 * 播放器記的擺法（MIXED 的暫時值）不變，所以特效解析快照不動。沒拆的混合型照暫時的擺法整張擺。
 *   how: "band"＝特效庫的特效（不能改檔）：畫兩次——地上那一層（原點上下、特效事實 flat 算出來的厚度）前後拉成真的圓貼地，比它高的部分與半透明的煙塵立起來。要有特效事實 flat；地上那一層只能有很扁的圓環（試過砸地、重落地：立在地上的衝擊波、地上的石子會被拉成直條）。
 *   how: "part"＝自製模組：模組自己的選項 part 分開畫（"ground" 地上、"back" 身後的往上長、"front" 身前的往上長）；立起來的那兩層把地上的位置壓成鏡頭看到的比例（選項 sq）。
 */
const SPLIT = {
  // lightning/thunderclap 原本是 band 的代表作（2026-12-10 拿掉，改成 PAINT_PLACE 整張立起來）：閃電往下劈到地面的那一截、打在地上彈開的火花與碎石
  //   都在地上那一層的厚度裡，被前後拉長 5.5 倍變成一大片方塊（使用者回報：小頭目登場的特效破圖）
  "custom/ice-spike-ring": { how: "part" }, // 地上的霜光貼地；冰刺（身後、身前兩層）立起來
  "custom/guard-wall": { how: "part" }, // 牆腳的亮線貼地；盾牆（身後、身前兩層）立起來
  "custom/earth-spike": { how: "part" }, // 地上發光的裂縫貼地；岩刺、碎石、塵土（後面、前面兩層）立起來
};

/**
 * 貼地時模組自己壓平（票 #53）：貼地的自製模組裡，畫的那一刻認得選項 part: "ground"＋sq 的——地上的位置照 sq 重新壓（新畫面給 1＝真的圓），
 * 「往上」的東西（震起來的石塊、跳起來的碎石）不往上畫。新畫面就不用把整塊前後拉長 1 ÷ tilt（拉長的像素看起來像立著的方塊、往上跳變成往北飄）。
 * 只有新畫面的特效頁讀（src/render/hd2d/fx_paint.js 的 layersOf）；舊畫面不給 part，模組照舊。
 */
const FLATTEN = ["custom/quake-ring"];

/**
 * 新畫面整張的擺法覆寫（不拆兩層；只有新畫面的特效頁讀，播放器記的擺法不變 → 特效解析快照不動）。
 * 混合型裡照高度切不乾淨的：整張照這裡擺。
 */
const PAINT_PLACE = {
  "lightning/thunderclap": "stand", // 閃電、火花、碎石都會落到地上那一層的厚度裡（見上面 SPLIT 的說明）：整張立起來，跟 1.10 的樣子一樣
};

export const FX_PLACEMENT = { ground: GROUND, stand: STAND };
export const FX_MIXED = MIXED;
export const FX_SPLIT = SPLIT;
export const FX_FLATTEN = FLATTEN;
export const FX_PAINT_PLACE = PAINT_PLACE;
