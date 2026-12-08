// 特效的擺法（HD-2D，票 #34）：每個用到的特效在新畫面裡怎麼放進場景——形狀在地面上的「貼地」（ground）、往上長的「立起來」（stand）。
// 這是特效事實的一部分（每個特效自己的事）：從 src/content/fx_facts.js 拿（fxPlace、placeOf、fxMixed）；配方可以用 place 蓋掉單一用法。
// 舊畫面不讀它（只有 ?view=hd2d 的新畫面照它擺）。做法、判斷原則與混合型的清單：docs/hd2d/S6_FX_PLACEMENT.md。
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

export const FX_PLACEMENT = { ground: GROUND, stand: STAND };
export const FX_MIXED = MIXED;
