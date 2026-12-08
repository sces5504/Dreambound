// 世界物件的繪製：草叢、樹幹／石頭／遺跡、英雄（含軍刀、殘影、格擋弧）、敵人（含發光部位）、
// 投射物、祭壇、門與出口、樹冠、閃電。全部依素材清單查繪製器，缺素材時用替代圖。
// 兩段：update(world, c)＝更新這些東西的畫面狀態（殘影、受擊彈性到期、投射物本體、祭壇光柱、敵人姿勢、樹冠淡出；renderer.update 每幀呼叫一次）；
// draw*＝只讀畫面狀態、畫出來（renderer.drawFrame）。畫的函式不能改畫面狀態（docs/hd2d/S1_UPDATE_DRAW_SPLIT.md）。
import { drawOre } from "./interact_marks.js";
import { PX } from "./ground.js";
import { HERO_LOOKS, paintHeroFigure } from "./sprites/heroes.js";
import { STYLED_HEROES, paintStyledHero } from "./sprites/hero_styled.js";
import { paintHero } from "./sprites/characters.js";
import { FOREST_PAINTERS, FOREST_MOVE_KINDS } from "./sprites/forest.js";
import { enemyAnim, summonAnim } from "./enemy_anim.js";
import { ZONE_PAINTERS, ZONE_THEMES, ZONE_PROJECTILES, ZONE_STYLED } from "./zone_packs/index.js";
import { INK_PAINTERS, INK_STYLED } from "./sprites/ink.js";
import { paintLittleBaam, paintMoltenWhelp } from "./sprites/summons.js";
import { paintLeafHound, paintMoonWolf, SUMMON_MOVES } from "./sprites/summons_styled.js";
import { paintMerchant, paintMerchantCat } from "./sprites/merchant_styled.js";
import { paintTrunk, paintCanopy, paintRock, paintPillar, paintCampfireBase, paintShrine, paintBrazier, paintBrokenBough, paintAltar, paintGroundItem, paintShrineCore, RARITY_COLOR } from "./sprites/props.js";
import { drawHunterMark } from "./hunter_fx.js";

/** 靛痕庭樹冠色（墨藍紫，亮部帶淡紫）。 */
const INK_LEAF = ["#0e1020", "#181a34", "#242650", "#333468", "#4b4886", "#7a70b0"];

export const PAINTERS = { hero: paintHero, heroStyled: paintStyledHero, heroFigure: (pose) => paintHeroFigure(pose, HERO_LOOKS[pose.look] ?? HERO_LOOKS["hero.0006"]),
  littleBaam: paintLittleBaam, moltenWhelp: paintMoltenWhelp,
  leafHound: paintLeafHound, moonWolf: paintMoonWolf, // 新風格的召喚物：輕語的葉犬、月契狼（sprites/summons_styled.js）
  ...ZONE_PAINTERS, // 區域包的敵人繪製器（src/render/zone_packs/）
  ...FOREST_PAINTERS, ...INK_PAINTERS }; // 新風格（外觀翻新）的繪製器：暮穗林、靛痕庭的敵人與首領

/**
 * 新風格的繪製器（繪製器名稱 → { moves: 招式 → 動作樣式, phases: 自己的階段分類 }）。有列在這裡的會拿到動畫姿勢（src/render/enemy_anim.js）。
 * 暮穗林在 sprites/forest.js、靛痕庭在 sprites/ink.js，其餘各區由區域包登記（zone_packs/index.js 的 ZONE_STYLED）。
 */
export const STYLED = { ...Object.fromEntries(Object.keys(FOREST_PAINTERS).map((k) => [k, { moves: FOREST_MOVE_KINDS[k] }])), ...INK_STYLED, ...ZONE_STYLED,
  leafHound: { moves: SUMMON_MOVES }, moonWolf: { moves: SUMMON_MOVES } };

export function createWorldDrawer(rc) {
  const { recoil, fx, juice, markers, flashUntil, afterimages, ghosts, looping, sprite, fallbackSprite, asset } = rc;

  function blit(ctx, s, x, y, alpha = 1) {
    ctx.globalAlpha = alpha;
    ctx.drawImage(s.canvas, Math.round(x - s.ax), Math.round(y - s.ay));
    ctx.globalAlpha = 1;
  }

  function shadow(ctx, x, y, rx, ry, a = 0.38) {
    ctx.fillStyle = `rgba(4,6,8,${a})`;
    ctx.beginPath(); ctx.ellipse(Math.round(x), Math.round(y), rx, ry, 0, 0, Math.PI * 2); ctx.fill();
  }

  function drawTufts(ctx, world, c) {
    const h = world.hero;
    if (!rc.ground.tuftsLit) {
      rc.ground.tuftsLit = true;
      const suns = rc.ground.lights.filter((l) => l.sun);
      for (const tf of rc.ground.tufts) tf.sunlit = suns.some((l) => Math.hypot(tf.x - l.x, tf.y - l.y) < l.r * 0.75);
    }
    const t = juice.time;
    for (const tf of rc.ground.tufts) {
      const sx = tf.x * PX - c.x, sy = tf.y * PX - c.y;
      if (sx < -8 || sy < -8 || sx > rc.W + 8 || sy > rc.H + 8) continue;
      const dh = Math.hypot(tf.x - h.x, tf.y - h.y);
      const push = dh < 1.2 ? (tf.x < h.x ? -1 : 1) * (1.2 - dh) * 3 : 0;
      const sway = Math.sin(t * 1.6 + tf.phase) * 1.2 + push;
      const themeTufts = ZONE_THEMES[world.room.theme]?.tufts; // 區域包主題可換草叢色（4 組 × 3 階：暗、中、亮，第 4 組是光照下）
      const cols = (themeTufts ?? [["#2a4a2c", "#3f6a3a", "#5f8a48"], ["#2f4f2a", "#4a7038", "#7a9a4a"], ["#26402a", "#355c34", "#4f7a3e"], ["#3f5a2a", "#6f8f3a", "#b4c25a"]])[tf.sunlit ? 3 : tf.tint];
      const blades = 3 + tf.size;
      for (let i = 0; i < blades; i++) {
        const bx = Math.round(sx + (i - blades / 2) * 1.6);
        const hgt = 4 + tf.size * 2 + (i % 2) * 2;
        for (let j = 0; j < hgt; j++) {
          const k = j / hgt;
          ctx.fillStyle = cols[k < 0.4 ? 0 : k < 0.8 ? 1 : 2];
          ctx.fillRect(Math.round(bx + sway * k * k + (i - blades / 2) * k * 0.6), Math.round(sy - j), 1, 1);
        }
      }
    }
  }

  function drawProp(ctx, em, p, c, world) {
    const x = p.x * PX - c.x, y = p.y * PX - c.y;
    if (x < -120 || y < -120 || x > rc.W + 120 || y > rc.H + 160) return;
    // 區域包主題可以換掉場景物件的畫法：theme.props[kind](pose) 回傳精靈（同 PixelBuffer→sprite 格式，錨點在腳底）
    const themeProp = ZONE_THEMES[world.room.theme]?.props?.[p.kind];
    if (themeProp) {
      const s = sprite(`zp:${world.room.theme}:${p.kind}:${p.r ?? p.w}:${p.h ?? ""}:${p.variant}`, () => themeProp(p));
      const ax = x + (p.w ? p.w * PX / 2 : 0), ay = y + (p.h ? p.h * PX : 3); // 圓形：中心；矩形：底邊中點（x,y 是左上角）
      shadow(ctx, ax, p.w ? ay - 1 : y + 1, (p.r ?? (p.w ?? 1) / 2) * PX * 1.2, (p.r ?? (p.h ?? 1) / 2) * PX * 0.55, 0.3);
      blit(ctx, s, ax, ay);
      return;
    }
    switch (p.kind) {
      case "tree": case "bigTree": {
        const s = sprite(`trunk${p.r}${p.variant}`, () => paintTrunk(p.r, p.variant));
        shadow(ctx, x, y + 1, p.r * PX * 1.4, p.r * PX * 0.6);
        blit(ctx, s, x, y + 3);
        break;
      }
      case "rock": {
        const s = sprite(`rock${p.r}${p.variant}`, () => paintRock(p.r, p.variant));
        shadow(ctx, x, y + 2, p.r * PX * 1.1, p.r * PX * 0.5, 0.3);
        blit(ctx, s, x, y + p.r * PX * 0.6);
        break;
      }
      case "ruinPillar": case "ruinWall": {
        const s = sprite(`pillar${p.w}${p.h}${p.variant}`, () => paintPillar(p.w, p.h, p.variant));
        shadow(ctx, x + (p.w * PX) / 2, y + p.h * PX, (p.w * PX) / 2 + 4, 4, 0.3);
        ctx.drawImage(s.canvas, Math.round(x - 3), Math.round(y + p.h * PX - s.ay));
        break;
      }
      case "campfire": {
        const s = sprite("campfire", paintCampfireBase);
        blit(ctx, s, x, y + 4);
        break;
      }
      case "shrine": {
        const s = sprite("shrine", paintShrine);
        shadow(ctx, x, y + 3, 14, 5);
        blit(ctx, s, x, y + 6);
        const pulse = 0.6 + 0.4 * Math.sin(juice.time * 2);
        em.fillStyle = `rgba(110,220,255,${0.7 * pulse * (world.flags.altarReady ? 1 : 0.3)})`;
        for (let i = 0; i < 5; i++) em.fillRect(Math.round(x - 2), Math.round(y + 6 - s.ay + 12 + i * 4), 4, 2);
        break;
      }
      case "brazier": {
        const s = sprite("brazier", paintBrazier);
        blit(ctx, s, x, y + 4);
        break;
      }
      case "brokenBough": {
        const s = sprite(`bough${p.variant}`, () => paintBrokenBough(p.r, p.variant));
        shadow(ctx, x, y + 2, p.r * PX * 1.3, p.r * PX * 0.5);
        blit(ctx, s, x, y + 4);
        break;
      }
      default: break;
    }
  }

  function heroSpriteFor(h, world) {
    const a = asset(h.contentId, "sprite");
    const deg = (h.dir * 180) / Math.PI;
    const facing = deg > -135 && deg < -45 ? "up" : deg > 45 && deg < 135 ? "down" : "side";
    const painter = PAINTERS[a?.painter];
    if (!painter) return { s: sprite(`fallback-hero`, () => fallbackSprite(h.r, "#6ad0c8")), facing, left: false };
    if (a.painter === "heroStyled") return styledHeroSprite(h, a, facing);
    const left = Math.cos(h.dir) < -0.01;
    const walk = Math.floor(juice.time * 10) % 4;
    const action = h.action?.kind === "swing" || h.action?.kind === "shoot" ? "attack" : h.action?.kind ?? "idle";
    const key = `hero|${a.painter}|${a.look ?? ""}|${JSON.stringify(a.palette ?? {})}|${facing}|${h.moving ? walk : 0}|${h.moving}|${action}`;
    const s = sprite(key, () => painter({ facing, walk, moving: !!h.moving, action, palette: a.palette, look: a.look }));
    return { s, facing, left };
  }

  /**
   * 新風格的角色（src/render/sprites/hero_styled.js）。武器採「混合」：
   *   沒在出手（armed）→ 武器畫在圖裡的手上；出手中 → 圖裡不畫、手往前伸，drawSword 從那隻手畫出跟著瞄準方向的武器。
   * 正面與背面不左右翻轉（造型不對稱：持武器的手、披風偏一側；瞄準稍微偏左偏右就整個人鏡射會很閃），只有側面才翻。
   * 走路 4 格、待機 16 格（頭髮與披風輕擺），每秒 8 格（樣板 A）。
   */
  function styledHeroSprite(h, a, facing) {
    const armed = !h.action, moving = !!h.moving;
    const cycle = Math.floor(juice.time * 8) % (moving ? 4 : 16);
    const s = sprite(`heroStyled|${a.look}|${facing}|${moving ? 1 : 0}|${cycle}|${armed ? 1 : 0}`, () => paintStyledHero({ look: a.look, facing, moving, cycle, armed }));
    return { s, facing, left: facing === "side" && Math.cos(h.dir) < -0.01, armed, styled: true };
  }

  function drawHero(ctx, em, h, c, world) {
    if (h.left) return; // 多人：已經離開這一局的玩家不畫
    if (h.knockedOut || h.away) { // 多人：倒地／失聯的隊友畫成半透明
      ctx.save(); ctx.globalAlpha *= h.knockedOut ? 0.35 : 0.55;
      try { return drawHeroBody(ctx, em, h, c, world); } finally { ctx.restore(); }
    }
    return drawHeroBody(ctx, em, h, c, world);
  }
  function drawHeroBody(ctx, em, h, c, world) {
    const x = h.x * PX - c.x, y = h.y * PX - c.y;
    const look = heroSpriteFor(h, world);
    const { s, facing, left } = look;
    // 殘影（迴避、躍刺；update 的 trailGhosts 留下、到期收掉）
    for (let i = ghosts.length - 1; i >= 0; i--) {
      const g = ghosts[i];
      const age = juice.time - g.born;
      if (age > 0.25) continue;
      em.globalAlpha = 0.5 * (1 - age / 0.25);
      drawSpriteFlipped(em, g.s.ghost, g.x * PX - c.x, g.y * PX - c.y, g.s.ax, g.s.ay, g.left);
      em.globalAlpha = 1;
    }
    shadow(ctx, x, y + 1, 7, 3);
    const blinking = h.invulnUntil > (world.tick) && !h.dodgeInvuln && Math.floor(juice.time * 20) % 2 === 0;
    // 面向上：武器畫在身體後面。浮空的書／星晶例外（不然出手時會被頭與帽子擋住）
    const floating = look.styled && WEAPONS[STYLED_HEROES[asset(h.contentId, "sprite")?.look]?.weapon]?.float;
    const swordBehind = facing === "up" && !floating;
    if (swordBehind) drawSword(ctx, em, h, x, y, world, look);
    drawSpriteFlipped(ctx, s.canvas, x, y, s.ax, s.ay, left);
    if ((flashUntil.get(h.id) ?? 0) > juice.time || blinking) {
      ctx.globalAlpha = blinking ? 0.35 : 0.85;
      drawSpriteFlipped(ctx, s.white, x, y, s.ax, s.ay, left);
      ctx.globalAlpha = 1;
    }
    if (!swordBehind) drawSword(ctx, em, h, x, y, world, look);
    if (s.meta.lights) for (const L of s.meta.lights) { // 新風格角色的發光點（紅眼、冰晶、星晶…）
      em.fillStyle = `rgba(${L.c[0]},${L.c[1]},${L.c[2]},${0.28 + 0.06 * Math.sin(juice.time * 4 + h.id)})`;
      em.beginPath(); em.arc(x + (left ? s.ax - L.x : L.x - s.ax), y - s.ay + L.y, L.r, 0, Math.PI * 2); em.fill();
    }
    // 格擋的範圍不在這裡畫：由記憶的特效配方播 custom/guard-wall（弧形盾牆；票 #15 拿掉了原本手寫的青銅弧）
    // 凜決架式：腳下青光
    if (Object.values(h.skills).some((sk) => sk.def.behavior === "resolve" && sk.state.activeUntil > world.tick)) {
      em.fillStyle = `rgba(90,230,240,${0.25 + 0.1 * Math.sin(juice.time * 8)})`;
      em.beginPath(); em.ellipse(x, y, 12, 5, 0, 0, Math.PI * 2); em.fill();
    }
    // 護盾
    if (h.shields.length) {
      em.strokeStyle = `rgba(140,220,255,${0.5 + 0.2 * Math.sin(juice.time * 6)})`;
      em.lineWidth = 1;
      const tall = look.styled ? s.top : 24; // 新風格的人形比較高：護盾圈跟著身高（舊圖維持原本的大小）
      em.beginPath(); em.ellipse(x, y - tall / 2, look.styled ? 13 : 11, tall / 2 + 3, 0, 0, Math.PI * 2); em.stroke();
    }
  }

  function drawSpriteFlipped(ctx, img, x, y, ax, ay, left) {
    if (left) {
      ctx.save();
      ctx.translate(Math.round(x), Math.round(y));
      ctx.scale(-1, 1);
      ctx.drawImage(img, -ax, -ay);
      ctx.restore();
    } else ctx.drawImage(img, Math.round(x - ax), Math.round(y - ay));
  }

  /** 武器：依角色外觀（HERO_LOOKS 的 weapon）畫軍刀、長槍、叉杖或短刃；揮擊沿弧線轉動，射擊對準瞄準方向並有後座。 */
  const WEAPONS = {
    saber: { len: 13, swingLen: 14, critLen: 16, blade: "#c9d6d4", edge: "#eef8f4", grip: "#c49863", glow: "rgba(190,250,240,0.55)" },
    shortBlade: { len: 9, swingLen: 11, critLen: 12, blade: "#b8b0c8", edge: "#f0e8ff", grip: "#795249", glow: "rgba(200,170,255,0.6)" },
    // 新風格角色（src/render/sprites/hero_styled.js 的 weapon）：只在出手時畫（平常武器畫在角色的圖裡）；長度、顏色對齊圖裡的武器。
    //   back＝手後面還有多長（槍托、杖尾）；head＝武器頭的方塊（鍛錘）；float＝不是握在手上，是浮在瞄準方向的東西（書、星晶）
    longsword: { len: 14, swingLen: 15, critLen: 17, blade: "#d5dde6", edge: "#ffffff", grip: "#e2aa3e", glow: "rgba(200,230,255,0.55)" },
    slimBlade: { len: 16, swingLen: 17, critLen: 19, blade: "#cfd4da", edge: "#ffffff", grip: "#c9973e", glow: "rgba(255,130,130,0.5)" },
    rifle: { len: 17, swingLen: 17, critLen: 17, back: 7, blade: "#80502c", edge: "#a2a8b2", grip: "#d0a045", glow: "rgba(255,200,120,0.5)", ranged: true },
    crystalStaff: { len: 16, swingLen: 16, critLen: 16, back: 12, blade: "#22222a", edge: "#34343e", grip: "#5a4034", glow: "rgba(150,220,255,0.6)", ranged: true, gem: "#6fd0ff" },
    branchStaff: { len: 15, swingLen: 15, critLen: 15, back: 12, blade: "#6a5034", edge: "#8f6e46", grip: "#f1ccac", glow: "rgba(200,255,180,0.5)", ranged: true, gem: "#f8f4e4" },
    hammer: { len: 12, swingLen: 13, critLen: 14, back: 3, blade: "#4e3626", edge: "#6e4c36", grip: "#5e4436", glow: "rgba(255,160,80,0.55)", head: "#8f8780" },
    book: { len: 10, swingLen: 10, critLen: 10, ranged: true, float: "book", glow: "rgba(200,170,255,0.5)" },
    star: { len: 10, swingLen: 10, critLen: 10, ranged: true, float: "star", glow: "rgba(200,150,255,0.6)" },
    gun: { len: 14, swingLen: 14, critLen: 14, blade: "#3a3a38", edge: "#8a8478", grip: "#6a4a2a", glow: "rgba(255,200,120,0.5)", ranged: true },
    forkStaff: { len: 16, swingLen: 16, critLen: 16, blade: "#5a4636", edge: "#a8cdd4", grip: "#3b2e25", glow: "rgba(170,230,255,0.6)", ranged: true, tip: "#e6f9f6" },
  };
  function drawSword(ctx, em, h, x, y, world, heroLook) {
    if (heroLook?.styled && heroLook.armed) return; // 新風格的角色沒在出手：武器已經畫在圖裡的手上
    const lookId = asset(h.contentId, "sprite")?.look, styled = heroLook?.styled ? STYLED_HEROES[lookId] : null;
    const look = styled ?? HERO_LOOKS[lookId];
    const W = WEAPONS[look?.weapon] ?? WEAPONS.saber;
    const a = h.action;
    let angle = h.dir + (Math.cos(h.dir) < 0 ? -0.9 : 0.9); // 待機：斜下
    let len = W.len;
    let glow = false, recoil = 0;
    if (W.ranged) angle = h.dir + (Math.cos(h.dir) < 0 ? -0.35 : 0.35);
    if (a?.kind === "swing") {
      const half = ((h.skills.basic.params.arcDeg ?? 180) * Math.PI) / 360 * 0.6; // 只畫弧的 60%，避免看起來甩過頭
      const flip = a.index % 2 === 1 ? -1 : 1;
      const k = a.hit ? 1 : a.t / a.windup;
      angle = W.ranged ? a.dir : a.dir - half * flip + 2 * half * flip * Math.min(1, k);
      len = a.crit ? W.critLen : W.swingLen;
      glow = true;
    } else if (a?.kind === "shoot" || a?.kind === "charge" || a?.kind === "cast") {
      angle = a.dir ?? h.dir;
      recoil = a.fired ? Math.max(0, 3 - (a.t - a.windup)) : 0;
      glow = a.kind === "charge";
    } else if (a?.kind === "lunge" || a?.kind === "dash") {
      angle = h.dir; len = W.len + 2; glow = a.kind === "lunge";
    } else if (a?.kind === "guard") {
      angle = h.dir + Math.PI / 2; len = 14;
    }
    // 握武器的位置：新風格用圖裡那隻往前伸的手（繪製器回傳的 hand，相對腳底；面向左要鏡射），舊圖用固定高度
    const grip = styled ? heroLook.s.meta.hand : null;
    const hx = grip ? x + (heroLook.left ? -grip.x : grip.x) - Math.cos(angle) * recoil : x + Math.cos(h.dir) * (3 - recoil);
    const hy = grip ? y + grip.y : y - 11;
    const ex = hx + Math.cos(angle) * len, ey = hy + Math.sin(angle) * len * 0.85;
    if (W.float) { // 浮在瞄準方向的書／星晶：輕輕上下浮
      const fx = Math.round(ex), fy = Math.round(ey - 2 + Math.sin(juice.time * 3 + h.id) * 1.2);
      if (W.float === "book") { // 攤開的書：畫法對齊 sprites/hero_leafstitch.js 的 book
        ctx.fillStyle = "#0d1216"; ctx.fillRect(fx - 7, fy - 4, 15, 9);
        ctx.fillStyle = "#4d3172"; ctx.fillRect(fx - 6, fy - 3, 13, 7);
        ctx.fillStyle = "#f2e9cc"; ctx.fillRect(fx - 5, fy - 2, 5, 4); ctx.fillRect(fx + 1, fy - 2, 5, 4);
        ctx.fillStyle = "#c2c6d2"; ctx.fillRect(fx - 6, fy - 3, 1, 1); ctx.fillRect(fx + 6, fy - 3, 1, 1); ctx.fillRect(fx - 6, fy + 3, 1, 1); ctx.fillRect(fx + 6, fy + 3, 1, 1);
      } else {
        ctx.fillStyle = "#0d1216"; ctx.fillRect(fx - 1, fy - 4, 3, 9); ctx.fillRect(fx - 4, fy - 1, 9, 3);
        ctx.fillStyle = "#b06ae0"; ctx.fillRect(fx, fy - 3, 1, 7); ctx.fillRect(fx - 3, fy, 7, 1);
        ctx.fillStyle = "#f0d8ff"; ctx.fillRect(fx, fy, 1, 1);
      }
      em.fillStyle = W.glow;
      em.beginPath(); em.arc(fx, fy, glow ? 6 : 4, 0, Math.PI * 2); em.fill();
      return;
    }
    const bx = hx - Math.cos(angle) * (W.back ?? 0), by = hy - Math.sin(angle) * (W.back ?? 0) * 0.85; // 手後面的那一段（槍托、杖尾）
    pixelLine(ctx, bx, by, ex, ey, W.blade);
    pixelLine(ctx, bx, by - 1, ex, ey - 1, W.edge);
    ctx.fillStyle = W.grip;
    ctx.fillRect(Math.round(hx) - 1, Math.round(hy) - 1, 3, 2);
    if (W.head) { // 鍛錘的錘頭：柄的末端一塊厚方塊
      ctx.fillStyle = "#0d1216"; ctx.fillRect(Math.round(ex) - 4, Math.round(ey) - 4, 8, 7);
      ctx.fillStyle = W.head; ctx.fillRect(Math.round(ex) - 3, Math.round(ey) - 3, 6, 5);
      em.fillStyle = "rgba(255,150,60,0.7)"; em.fillRect(Math.round(ex) - 1, Math.round(ey) - 1, 2, 1);
    }
    if (W.gem) { // 杖頭的冰晶／白花
      ctx.fillStyle = "#0d1216"; ctx.fillRect(Math.round(ex) - 2, Math.round(ey) - 3, 5, 6);
      ctx.fillStyle = W.gem; ctx.fillRect(Math.round(ex) - 1, Math.round(ey) - 2, 3, 4);
      em.fillStyle = W.glow; em.beginPath(); em.arc(Math.round(ex) + 0.5, Math.round(ey), 3.5, 0, Math.PI * 2); em.fill();
    }
    if (W.tip) { // 叉杖頂端的冰晶叉口
      ctx.fillStyle = W.tip;
      ctx.fillRect(Math.round(ex) - 1, Math.round(ey) - 2, 1, 3);
      ctx.fillRect(Math.round(ex) + 1, Math.round(ey) - 2, 1, 3);
      em.fillStyle = "rgba(190,240,255,0.7)"; em.fillRect(Math.round(ex), Math.round(ey) - 1, 1, 1);
    }
    if (glow) {
      em.strokeStyle = W.glow;
      em.lineWidth = 2;
      em.beginPath(); em.moveTo(hx, hy); em.lineTo(ex, ey); em.stroke();
    }
    em.fillStyle = "rgba(255,255,255,0.8)";
    em.fillRect(Math.round(ex), Math.round(ey), 1, 1);
  }

  function pixelLine(ctx, x0, y0, x1, y1, color) {
    ctx.fillStyle = color;
    const steps = Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)));
    for (let i = 0; i <= steps; i++) {
      const t = i / Math.max(1, steps);
      ctx.fillRect(Math.round(x0 + (x1 - x0) * t), Math.round(y0 + (y1 - y0) * t), 1, 1);
    }
  }

  /** painterName＝這隻用的繪製器；新風格的才多算動畫姿勢（state／t／cycle／move）。 */
  function enemyPose(e, world, painterName) {
    const ph = e.action?.phaseName ?? "";
    let action = "idle";
    if (ph === "windup" || ph === "lane" || ph === "mark" || ph.startsWith("track")) action = "windup";
    if (ph === "charge" || ph === "rise" || ph === "call") action = "charge";
    if (ph === "dash") action = "dash";
    // hover：浮空的召喚物（芒童、幼龍）靜止時也輪播影格；armorBroken／drawFlags：模擬給繪製器的外觀狀態（破甲裂殼、區域包自訂旗標）
    const pose = { action, moving: !!e.moving, hover: !!e.hover, frame: Math.floor(juice.time * 8 + e.id) % 4, facingLeft: Math.cos(e.dir) < 0, armorBroken: !!e.armorBroken, flags: e.drawFlags ?? null };
    const st = STYLED[painterName];
    if (!st) return pose;
    return Object.assign(pose, e.type === "summon" ? summonAnim(e, juice.time) : enemyAnim(e, world, juice.time, st.moves, st.phases)); // 召喚物的動作資料跟敵人不一樣
  }

  function drawEnemy(ctx, em, e, c, world) {
    const x = e.x * PX - c.x, y = e.y * PX - c.y;
    if (x < -120 || y < -150 || x > rc.W + 120 || y > rc.H + 60) return;
    if (e.hidden) return; // 隱身位移中（靛痕庭的閃步、刻輪光掃、斜鋒步）：只留殘影特效
    if (e.look) return drawModLook(ctx, em, e, c); // 房間修飾器的不動實體（夢魘之石、伏擊召喚陣）
    const a = asset(e.contentId, "sprite");
    const painter = PAINTERS[a?.painter];
    const pose = poses.get(e.id) ?? enemyPose(e, world, a?.painter); // update 算好的（沒算到的：別的呼叫者直接畫，例：HD-2D 試作）
    let s;
    if (painter) {
      // 快取鍵要包含姿勢的每個變化：舊繪製器看 action＋走路影格；新風格看 state＋進度＋循環格＋招式樣式（都已切格）
      const frameKey = pose.state ? `${pose.state}:${pose.t}:${pose.cycle}:${pose.move}` : `${pose.action}|${pose.moving || pose.hover ? pose.frame : 0}`;
      const key = `${e.contentId}|${a.painter}|${frameKey}|${pose.facingLeft}|${e.elite}|${pose.armorBroken ? 1 : 0}|${pose.flags ? JSON.stringify(pose.flags) : ""}`;
      s = sprite(key, () => painter(pose, a.palette));
    } else {
      s = sprite(`fallback-${e.contentId}`, () => fallbackSprite(e.r, "#c86a50"));
    }
    const scaleUp = scaleUpOf(e); // 小頭目 1.3 × 獵人增益的體型（src/sim/hunted.js）
    // 出生：從種殼裡長出來
    if (e.spawning) {
      const k = 1 - Math.max(0, (e.spawnUntil - world.tick) / 45);
      ctx.save();
      ctx.beginPath(); ctx.rect(x - 80, y - s.ay * k * scaleUp - 2, 160, s.ay * k * scaleUp + 6); ctx.clip();
      drawScaled(ctx, s.canvas, x, y, s.ax, s.ay, scaleUp, 0.5 + k * 0.5);
      ctx.restore();
      em.fillStyle = `rgba(255,170,80,${0.5 * (1 - k)})`;
      em.beginPath(); em.ellipse(x, y, e.r * PX * 1.4, e.r * PX * 0.6, 0, 0, Math.PI * 2); em.fill();
      return;
    }
    // 磐鉗跳躍：身體沿弧線升起，影子留在地面縮小
    const lift = (e.jumpHeight ?? 0) * 34;
    const alpha = e.alpha ?? 1; // 偽裝／半隱形（模擬設定）：影子與發光部位也跟著淡，不然看得到一團影子和兩顆眼睛
    shadow(ctx, x, y + 1, e.r * PX * 1.2 * (1 - lift / 200), e.r * PX * 0.5 * (1 - lift / 200), 0.38 * alpha);
    // 榆槌狂怒：腳下紅色怒氣
    if (e.speedBonusUntil > world.enemyClock) {
      em.fillStyle = `rgba(255,70,40,${0.22 + 0.1 * Math.sin(juice.time * 9)})`;
      em.beginPath(); em.ellipse(x, y, e.r * PX * 1.7, e.r * PX * 0.8, 0, 0, Math.PI * 2); em.fill();
    }
    if (e.elite) {
      em.fillStyle = `rgba(255,190,90,${0.18 + 0.08 * Math.sin(juice.time * 5)})`;
      em.beginPath(); em.ellipse(x, y, e.r * PX * 1.6, e.r * PX * 0.75, 0, 0, Math.PI * 2); em.fill();
    }
    const stunned = !!e.statuses?.stun;
    const rk = recoilOf(e);
    // 身體的位置：受擊後仰、暈眩抖動、跳躍升空（lift）都算進去；下面疊在身上的東西（閃白、幻膚、獵人外框、發光點）都用這個位置
    const bx = x + rk.ox + (stunned ? Math.sin(juice.time * 40) : 0), by = y + rk.oy - lift;
    drawScaled(ctx, s.canvas, bx, by, s.ax, s.ay, scaleUp, alpha, rk.sx, rk.sy);
    if ((flashUntil.get(e.id) ?? 0) > juice.time) drawScaled(ctx, s.white, bx, by, s.ax, s.ay, scaleUp, e.boss ? 0.45 : 0.85, rk.sx, rk.sy);
    // 頭上的記號從「頭頂」往上排：血條（受傷才有）→ 幻膚護盾條 → 幻膚菱形 → 獵人三角，互不重疊
    const head = headTopOf(e);
    const barRoom = (e.hp < e.maxHp ? 6 : 0) + (e.shields?.some((sh) => sh.mirage) ? 4 : 0);
    if (e.mirage || e.statuses?.mirageProtected) rc.mirage?.drawEnemy(ctx, em, e, bx, by, s, scaleUp, world, head + barRoom); // 幻膚光澤與記號（src/render/mirage_fx.js）
    if (e.hunter) drawHunterMark(ctx, em, e, bx, by, s, scaleUp, juice.time, head + barRoom + (e.mirage ? 7 : 0)); // 獵人增益：紅色外框與記號（src/render/hunter_fx.js）
    if (e.limboBoss) rc.limboFx?.drawBossAura(ctx, em, e, bx, by, s, scaleUp); // 靈薄獄的首領裝飾（src/render/limbo_fx.js）
    if (e.statuses?.chill) drawScaled(ctx, s.white, bx, by, s.ax, s.ay, scaleUp, 0.25 * alpha, rk.sx, rk.sy);
    if (alpha < 0.5) return; // 偽裝中：不畫發光部位
    // 發光部位
    const m = s.meta;
    const lx = (px) => bx + (px - s.ax) * scaleUp, ly = (py) => by + (py - s.ay) * scaleUp;
    if (m.eye) { em.fillStyle = "rgba(255,230,160,0.9)"; em.fillRect(Math.round(lx(m.eye.x)), Math.round(ly(m.eye.y)), 1, 1); }
    if (m.glow) {
      const pulse = pose.action === "windup" ? 0.75 : 0.35 + 0.1 * Math.sin(juice.time * 3 + e.id);
      em.fillStyle = `rgba(170,230,90,${pulse})`;
      em.beginPath(); em.ellipse(lx(m.glow.x), ly(m.glow.y), m.glow.r * 0.8, m.glow.r * 0.9, 0, 0, Math.PI * 2); em.fill();
    }
    const charging = markers.find((mk) => mk.kind === "charge" && mk.id === e.id);
    const chargeK = charging ? Math.min(1, charging.t / charging.life) : 0; // 大招蓄力的進度
    // 發光點（靛痕庭敵人的眼、刃、燃角…）；首領狂暴時更亮；chargeGlow（裂冠）：蓄力越久越亮、第二階段更亮
    const glowBoost = m.chargeGlow ? chargeK * 0.8 + (e.ai?.phase2 ? 0.25 : 0) : 0;
    if (m.lights) for (const L of m.lights) {
      const winding = pose.state ? pose.state === "windup" : pose.action === "windup"; // 新風格：任何蓄勢階段都變亮
      const k = (winding ? 1 : 0.6) + 0.15 * Math.sin(juice.time * 4 + e.id) + (e.raging ? 0.3 : 0) + glowBoost;
      em.fillStyle = `rgba(${L.c[0]},${L.c[1]},${L.c[2]},${Math.min(1, 0.55 * k)})`;
      em.beginPath(); em.arc(lx(pose.facingLeft ? s.canvas.width - L.x : L.x), ly(L.y), L.r * scaleUp, 0, Math.PI * 2); em.fill();
    }
    if (e.raging) { // 狂暴：腳下暗紅怒氣
      em.fillStyle = `rgba(255,60,90,${0.2 + 0.08 * Math.sin(juice.time * 7)})`;
      em.beginPath(); em.ellipse(x, y, e.r * PX * 2.2, e.r * PX, 0, 0, Math.PI * 2); em.fill();
    }
    if (m.crack) {
      const k = chargeK;
      em.fillStyle = `rgba(255,200,100,${0.2 + k * 0.9})`;
      em.fillRect(Math.round(lx(m.crack.x)) - 1, Math.round(ly(m.crack.y)) - 6, 2 + Math.round(k * 2), 12);
    }
    if (charging && m.chargeGlow) { // 裂冠大招蓄力：往身上收縮的光環
      const r = 20 + 30 * (1 - chargeK);
      em.strokeStyle = `rgba(255,180,90,${0.6 * chargeK})`;
      em.lineWidth = 2;
      em.beginPath(); em.ellipse(x, y - 40, r, r * 0.8, 0, 0, Math.PI * 2); em.stroke();
    }
  }

  /** k：等比縮放；sx/sy：額外的橫／縱擠壓（受擊彈性）。錨點保持在腳底。 */
  function drawScaled(ctx, img, x, y, ax, ay, k, alpha, sx = 1, sy = 1) {
    ctx.globalAlpha = alpha;
    const kx = k * sx, ky = k * sy;
    if (kx === 1 && ky === 1) ctx.drawImage(img, Math.round(x - ax), Math.round(y - ay));
    else ctx.drawImage(img, Math.round(x - ax * kx), Math.round(y - ay * ky), Math.round(img.width * kx), Math.round(img.height * ky));
    ctx.globalAlpha = 1;
  }

  /** 受擊彈性：被打的瞬間橫向壓扁、往後仰，0.14 秒內彈回。回傳 { sx, sy, ox, oy }。 */
  function recoilOf(e) {
    const r = recoil.get(e.id);
    if (!r) return { sx: 1, sy: 1, ox: 0, oy: 0 };
    const t = (juice.time - r.t) / (r.heavy ? 0.2 : 0.14);
    if (t >= 1) return { sx: 1, sy: 1, ox: 0, oy: 0 }; // 到期的由 update 收掉
    const k = Math.sin((1 - t) * Math.PI * 0.5) * (r.heavy ? 1.6 : 1) * (e.boss ? 0.35 : 1);
    return { sx: 1 + 0.16 * k, sy: 1 - 0.14 * k, ox: Math.cos(r.dir) * 2.5 * k, oy: Math.sin(r.dir) * 1.5 * k };
  }

  /** 敵人死亡：白閃 → 往擊退方向傾倒並由上而下化為發光餘燼。 */
  /** 敵人的站姿精靈（屍體與 pixelfx 死亡／閃現特效的身體共用）。 */
  function idleSprite(contentId, dir, elite, flags = null) {
    const a = asset(contentId, "sprite");
    const painter = PAINTERS[a?.painter];
    const facingLeft = Math.cos(dir) < 0;
    // flags：模擬給繪製器的外觀旗標（首領的形態…）——死亡、閃現的身體要跟當下的形態一樣（北辰魔物形態不能溶成白色的聖形態）
    return painter
      ? sprite(`${contentId}|${a.painter}|idle|0|${facingLeft}|${elite}|${flags ? JSON.stringify(flags) : ""}`, () => painter({ action: "idle", moving: false, frame: 0, facingLeft, flags }, a.palette))
      : sprite(`fallback-${contentId}`, () => fallbackSprite(0.5, "#c86a50"));
  }
  /** fx_player 用：實體 → 精靈（{ canvas, ax, ay }）。 */
  const spriteOf = (e) => (e?.contentId ? idleSprite(e.contentId, e.dir ?? 0, e.elite, e.drawFlags ?? null) : null);
  /** 英雄現在這一格的精靈（特效要用英雄自己的身體時：瞬移的消散／現形；配方寫 actor: "hero"）。 */
  const heroSpriteOf = (h, world) => (h ? heroSpriteFor(h, world).s : null);
  /** 敵人畫出來放大幾倍（小頭目 1.3 × 獵人增益的體型 renderScale）。 */
  const scaleUpOf = (e) => (e.miniBoss ? 1.3 : 1) * (e.renderScale ?? 1);
  /**
   * 這隻敵人的頭頂離腳下幾像素（用待機姿勢量，不會跟著出招跳動；含放大）：血條、幻膚護盾條、頭上的名稱與記號共用（overlay.js、mirage_fx.js、hunter_fx.js）。
   * 以前用判定半徑估（r × 2.6），換成新風格後很多隻不準：血條畫在身體裡（殘響影、熔柱）或飄在頭上很遠（絕望孵巢、鍛拳）。
   */
  const headTopOf = (e) => { const s = spriteOf(e); return Math.round((s?.ay ?? e.r * PX * 2.6) * scaleUpOf(e)); };

  function drawCorpse(ctx, em, cp, c) {
    const s = idleSprite(cp.contentId, cp.dir, cp.elite, cp.flags ?? null);
    const t = (juice.time - cp.born) / cp.life;
    const k = cp.scale ?? (cp.elite ? 1.3 : 1);
    const x = cp.x * PX - c.x + Math.cos(cp.kickDir) * 6 * Math.min(1, t * 3), y = cp.y * PX - c.y + t * 3;
    const h = s.ay * k;
    const cut = Math.max(0, Math.min(1, (t - 0.15) / 0.85)); // 由上往下溶解的比例
    ctx.save();
    ctx.beginPath();
    ctx.rect(x - 200, y - h + h * cut - 1, 400, h * (1 - cut) + 8);
    ctx.clip();
    drawScaled(ctx, s.canvas, x, y, s.ax, s.ay, k, 1 - cut * 0.4, 1 + t * 0.1, 1 - t * 0.15);
    if (t < 0.2) drawScaled(ctx, s.white, x, y, s.ax, s.ay, k, 1 - t / 0.2);
    ctx.restore();
    // 溶解邊緣的發光線
    if (cut > 0 && cut < 1) {
      const ey = Math.round(y - h + h * cut);
      // 發光的溶解邊緣：亮芯 2 像素＋外暈，寬度約為身形寬度
      const half = Math.round(s.ax * k * 0.55), ex = Math.round(x);
      em.fillStyle = `rgba(255,${cp.boss ? 150 : 190},90,${0.55 * (1 - cut * 0.5)})`;
      em.fillRect(ex - half - 2, ey - 2, half * 2 + 4, 5);
      em.fillStyle = `rgba(255,240,200,${1 - cut * 0.5})`;
      em.fillRect(ex - half, ey - 1, half * 2, 2);
      if (Math.random() < 0.6) vfxEmber(x + (Math.random() - 0.5) * s.ax * k, ey);
    }
  }
  let vfxEmber = () => {};

  /** 投射物：區域包可自己畫；其他一律是 pixelfx 本體（update 呼叫 fx_player.ensureProjectile，配方在 fx_recipes.js PROJECTILE_FX／技能 proj），這裡只畫地上的影子。 */
  function drawProjectile(ctx, em, p, c, world) {
    if (ZONE_PROJECTILES[p.style]) return ZONE_PROJECTILES[p.style](ctx, em, p, c, world); // 區域包的投射物畫法（src/render/zone_packs/）
    shadow(ctx, p.x * PX - c.x, p.y * PX - c.y, 3, 1.5, 0.25);
  }

  /** 祭壇（戰鬥房清房後依佇列出現）：記憶祭壇金光、精華祭壇青光；用過就熄。 */
  function drawAltar(ctx, em, world, c) {
    const shrine = world.loot.shrine;
    const a = shrine ?? world.room.altar;
    const x = a.x * PX - c.x, y = a.y * PX - c.y;
    const s = sprite("altar", paintAltar);
    shadow(ctx, x, y + 2, 12, 4);
    blit(ctx, s, x, y + 4);
    if (!shrine) return;
    const live = world.flags.altarReady; // 光柱由 update 的 altarBeam 生成
    const core = sprite(`shrineCore|${shrine.type}`, () => paintShrineCore(shrine.type));
    const bob = live ? Math.sin(juice.time * 2.4) * 1.5 : 0;
    ctx.globalAlpha = live ? 1 : 0.35;
    blit(ctx, core, x, y - 12 + bob);
    ctx.globalAlpha = 1;
    if (live) {
      const pulse = 0.6 + 0.4 * Math.sin(juice.time * 3);
      em.fillStyle = shrine.type === "skill" ? `rgba(255,205,110,${0.8 * pulse})` : shrine.type === "bossSoul" ? `rgba(255,150,70,${0.9 * pulse})` : `rgba(120,235,255,${0.8 * pulse})`;
      em.beginPath(); em.ellipse(x, y - 17 + bob, 5, 6, 0, 0, Math.PI * 2); em.fill();
    }
  }

  /** 地上物品：漂浮、稀有度光柱、靠近時外框加亮。 */
  function drawGroundItem(ctx, em, item, c, world) {
    const def = world.content.get(item.id);
    const s = sprite(`item|${item.kind}|${def.icon?.hue}|${def.rarity ?? "common"}`, () => paintGroundItem(item.kind, def.icon?.hue, def.rarity ?? "common"));
    const x = item.x * PX - c.x, y = item.y * PX - c.y;
    const phase = (item.uid % 7) * 0.9;
    const bob = Math.sin(juice.time * 2.2 + phase) * 1.5;
    shadow(ctx, x, y + 1, 5, 2, 0.3);
    blit(ctx, s, x, y - 4 + bob);
    const rim = RARITY_COLOR[def.rarity ?? "common"] ?? "#ffffff";
    const near = Math.hypot(world.hero.x - item.x, world.hero.y - item.y) < 1.6;
    // 光柱：稀有以上更高更亮
    const tall = { common: 10, rare: 16, epic: 22, legendary: 28 }[def.rarity ?? "common"] ?? 10;
    const g = em.createLinearGradient(0, y - tall - 6, 0, y);
    g.addColorStop(0, "rgba(255,255,255,0)");
    g.addColorStop(1, hexA(rim, near ? 0.6 : 0.35));
    em.fillStyle = g;
    em.fillRect(Math.round(x - 1), Math.round(y - tall - 6), 3, tall + 6);
    em.fillStyle = hexA(def.icon?.hue ?? rim, (near ? 0.75 : 0.45) + 0.15 * Math.sin(juice.time * 4 + phase));
    em.beginPath(); em.ellipse(x, y - 11 + bob, 5, 5, 0, 0, Math.PI * 2); em.fill();
  }

  /** 回復球：漂浮的紅色光球（規格 Pickup_RegenOrb）。 */
  function drawPickup(ctx, em, p, c) {
    const x = p.x * PX - c.x, y = p.y * PX - c.y;
    if (p.kind === "stardust") { // 星塵遍地：粉紅星屑結晶，緩慢旋轉閃爍
      const tw = 0.6 + 0.4 * Math.sin(juice.time * 4 + p.id * 1.7), bob = Math.sin(juice.time * 2 + p.id) * 1.2;
      shadow(ctx, x, y + 1, 3, 1.2, 0.25);
      ctx.fillStyle = "#6a1f3a"; ctx.beginPath(); ctx.moveTo(x, y - 10 + bob); ctx.lineTo(x + 3, y - 6 + bob); ctx.lineTo(x, y - 2 + bob); ctx.lineTo(x - 3, y - 6 + bob); ctx.closePath(); ctx.fill();
      em.fillStyle = `rgba(255,120,170,${0.55 * tw})`; em.beginPath(); em.arc(x, y - 6 + bob, 4.5, 0, Math.PI * 2); em.fill();
      em.fillStyle = `rgba(255,230,240,${tw})`; em.fillRect(Math.round(x), Math.round(y - 8 + bob), 1, 3); em.fillRect(Math.round(x) - 1, Math.round(y - 7 + bob), 3, 1);
      return;
    }
    const bob = Math.sin(juice.time * 3 + p.id) * 1.5;
    shadow(ctx, x, y + 1, 3, 1.5, 0.3);
    em.fillStyle = `rgba(255,90,90,${0.35 + 0.15 * Math.sin(juice.time * 5 + p.id)})`;
    em.beginPath(); em.arc(x, y - 7 + bob, 6, 0, Math.PI * 2); em.fill();
    ctx.fillStyle = "#7a1414"; ctx.beginPath(); ctx.arc(x, y - 7 + bob, 3.5, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#ff6a6a"; ctx.beginPath(); ctx.arc(x - 0.5, y - 7.5 + bob, 2.5, 0, Math.PI * 2); ctx.fill();
    em.fillStyle = "#ffe0e0"; em.fillRect(Math.round(x) - 2, Math.round(y - 9 + bob), 1, 1);
  }


  /** 金礦石（遍地黃金）：受擊時搖晃，剩餘次數越少裂得越多。 */
  function drawGoldStone(ctx, em, e, c) {
    if (e.kind === "phantom") { // 遙憶的幻影：半透明、偏紅的敵人身影
      ctx.save(); ctx.globalAlpha = 0.42 + 0.12 * Math.sin(juice.time * 3 + e.id); drawEnemy(ctx, em, { ...e, kind: undefined }, c, PHANTOM_WORLD); ctx.restore();
      em.fillStyle = "rgba(160,40,40,0.18)"; em.beginPath(); em.arc(e.x * PX - c.x, e.y * PX - c.y - 8, 10, 0, Math.PI * 2); em.fill();
      return;
    }
    if (e.kind === "dreamStone" || e.kind === "goldStone") return drawOre(ctx, em, e, c, juice.time, recoilOf(e)); // 礦石：src/render/interact_marks.js
    const x = e.x * PX - c.x, y = e.y * PX - c.y;
    const r = recoilOf(e);
    shadow(ctx, x, y + 1, 8, 3);
    ctx.fillStyle = "#4a3c22"; ctx.beginPath(); ctx.moveTo(x - 8 + r.ox, y); ctx.lineTo(x - 5 + r.ox, y - 9); ctx.lineTo(x + 3 + r.ox, y - 11); ctx.lineTo(x + 8 + r.ox, y - 4); ctx.lineTo(x + 7 + r.ox, y); ctx.closePath(); ctx.fill();
    ctx.fillStyle = "#e8b84a";
    for (const [dx, dy] of [[-3, -6], [2, -8], [4, -3], [-1, -3]]) ctx.fillRect(Math.round(x + dx + r.ox), Math.round(y + dy), 2, 2);
    em.fillStyle = `rgba(255,215,110,${0.5 + 0.3 * Math.sin(juice.time * 4 + e.id)})`;
    em.fillRect(Math.round(x + 2 + r.ox), Math.round(y - 8), 1, 1);
    for (let i = 0; i < e.maxHp - e.hp; i++) { ctx.fillStyle = "#1a140c"; ctx.fillRect(Math.round(x - 4 + i * 3 + r.ox), Math.round(y - 7 + (i % 2) * 2), 1, 4); }
  }

  /** 房間修飾器的不動實體（模擬裡的敵方／道具實體）：夢魘之石、伏擊召喚陣、夢塵石。 */
  function drawModLook(ctx, em, e, c) {
    const x = e.x * PX - c.x, y = e.y * PX - c.y, r = recoilOf(e), t = juice.time, ox = r.ox;
    const cracks = e.maxHp > 0 ? 1 - e.hp / e.maxHp : 0;
    if (e.look === "soul") { // 遺魂（多人：倒地隊友留下的魂火，在旁邊按 F 救起；src/sim/knockout.js）
      shadow(ctx, x, y + 2, 8, 3);
      const k = 0.6 + 0.4 * Math.sin(t * 3 + e.id), bob = Math.round(Math.sin(t * 2 + e.id) * 2);
      em.fillStyle = `rgba(150,220,255,${0.10 * k})`; em.beginPath(); em.arc(x, y - 10 + bob, 13, 0, Math.PI * 2); em.fill();
      em.fillStyle = `rgba(190,235,255,${0.55 + 0.3 * k})`; em.beginPath(); em.moveTo(x, y - 20 + bob); em.lineTo(x + 5, y - 9 + bob); em.lineTo(x, y - 4 + bob); em.lineTo(x - 5, y - 9 + bob); em.closePath(); em.fill();
      em.fillStyle = "rgba(255,255,255,0.9)"; em.fillRect(Math.round(x - 1), Math.round(y - 13 + bob), 2, 4);
      ctx.strokeStyle = `rgba(150,220,255,${0.35 + 0.25 * k})`; ctx.lineWidth = 1; ctx.beginPath(); ctx.ellipse(x, y + 1, 10, 4, 0, 0, Math.PI * 2); ctx.stroke();
      return;
    }
    if (e.look === "nightmareStone") { // 暗紅裂石，裂縫隨受擊變多
      shadow(ctx, x, y + 2, 12, 4);
      ctx.fillStyle = "#3a1a1c"; ctx.beginPath(); ctx.moveTo(x - 11 + ox, y); ctx.lineTo(x - 7 + ox, y - 16); ctx.lineTo(x + 2 + ox, y - 21); ctx.lineTo(x + 10 + ox, y - 11); ctx.lineTo(x + 9 + ox, y); ctx.closePath(); ctx.fill();
      ctx.fillStyle = "#6a2a28"; ctx.beginPath(); ctx.moveTo(x - 7 + ox, y - 16); ctx.lineTo(x + 2 + ox, y - 21); ctx.lineTo(x + 1 + ox, y - 14); ctx.closePath(); ctx.fill(); // 受光面
      ctx.fillStyle = "#8a3a34"; ctx.fillRect(Math.round(x - 5 + ox), Math.round(y - 15), 7, 2);
      em.fillStyle = `rgba(255,90,70,${0.6 + 0.3 * Math.sin(t * 3)})`; em.fillRect(Math.round(x - 1 + ox), Math.round(y - 12), 2, 2); // 核心
      const k = 0.5 + 0.4 * Math.sin(t * 2.2);
      em.fillStyle = `rgba(230,60,50,${0.35 + 0.4 * cracks * k})`;
      for (let i = 0; i < Math.ceil(cracks * 8); i++) em.fillRect(Math.round(x - 7 + ((i * 5) % 14) + ox), Math.round(y - 4 - ((i * 7) % 14)), 1, 4);
      em.fillStyle = `rgba(200,40,40,${0.08 * k})`; em.beginPath(); em.arc(x + ox, y - 10, 12, 0, Math.PI * 2); em.fill();
      return;
    }
    if (e.look === "ambushSpawner") { // 旋轉的靛紫召喚陣＋中央尖碑
      shadow(ctx, x, y + 2, 14, 5);
      const a = t * 0.45;
      ctx.strokeStyle = "#3a3d6a"; ctx.lineWidth = 2; ctx.beginPath(); ctx.ellipse(x, y, 15, 6, 0, 0, Math.PI * 2); ctx.stroke();
      em.fillStyle = "rgba(140,150,230,0.55)";
      for (let i = 0; i < 6; i++) { const q = a + (i / 6) * Math.PI * 2; em.fillRect(Math.round(x + Math.cos(q) * 13), Math.round(y + Math.sin(q) * 5), 2, 2); }
      ctx.fillStyle = "#23254a"; ctx.beginPath(); ctx.moveTo(x - 5 + ox, y); ctx.lineTo(x + ox, y - 24); ctx.lineTo(x + 5 + ox, y); ctx.closePath(); ctx.fill();
      em.fillStyle = `rgba(170,180,255,${0.6 + 0.3 * Math.sin(t * 5)})`; em.fillRect(Math.round(x - 1 + ox), Math.round(y - 18), 2, 6);
      // 生命條（規格 IForceHeroicHealthbar）
      ctx.fillStyle = "rgba(0,0,0,0.6)"; ctx.fillRect(Math.round(x) - 14, Math.round(y) - 30, 28, 3);
      ctx.fillStyle = "#9aa2ff"; ctx.fillRect(Math.round(x) - 14, Math.round(y) - 30, Math.round(28 * (1 - cracks)), 3);
      return;
    }
    // 夢塵石：青藍結晶簇
    shadow(ctx, x, y + 1, 7, 3);
    ctx.fillStyle = "#1c3a55";
    for (const [dx, h, w] of [[-4, 9, 4], [0, 13, 5], [4, 8, 4]]) { ctx.beginPath(); ctx.moveTo(x + dx - w / 2 + ox, y); ctx.lineTo(x + dx + ox, y - h); ctx.lineTo(x + dx + w / 2 + ox, y); ctx.closePath(); ctx.fill(); }
    em.fillStyle = `rgba(90,210,255,${0.45 + 0.3 * Math.sin(t * 3 + e.id)})`; em.fillRect(Math.round(x + ox), Math.round(y - 11), 1, 6);
    for (let i = 0; i < e.maxHp - e.hp; i++) { ctx.fillStyle = "#0a1420"; ctx.fillRect(Math.round(x - 3 + i * 3 + ox), Math.round(y - 6), 1, 3); }
  }

  /** 選項珠（混沌祭壇、腐化混沌、憎恨強度、墜星的被動）的顏色。 */
  const CHOICE_COLOR = { chaos: [120, 170, 255], corrupted: [220, 70, 90], hatred: [230, 60, 80], identity: [255, 220, 140] };
  /** 這批修飾器的祭壇外觀；回傳 true 表示畫好了。 */
  function drawMoreRoomProp(ctx, em, p, x, y) {
    const t = juice.time, lit = !p.used, k = 0.6 + 0.4 * Math.sin(t * 2.6 + p.x);
    const dim = p.lockedNow ? 0.35 : 1; // 清房前鎖住：暗一點（session syncLoot 標記）
    const glow = (rgb, a, r, gy = 14) => { em.fillStyle = `rgba(${rgb[0]},${rgb[1]},${rgb[2]},${a * dim})`; em.beginPath(); em.arc(x, y - gy, r, 0, Math.PI * 2); em.fill(); };
    switch (p.kind) {
      case "choice": {
        const col = CHOICE_COLOR[p.source] ?? [200, 200, 255], bob = Math.sin(t * 2.4 + p.x) * 2;
        if (["chaos", "corrupted"].includes(p.source)) { // 混沌漩渦的選項：浮在漩渦下方，沒有台座（漩渦在 interact_marks.js）
          glow(col, 0.3, 7, 16 - bob);
          em.fillStyle = `rgb(${col[0]},${col[1]},${col[2]})`; em.beginPath(); em.arc(x, y - 16 + bob, 3.5, 0, Math.PI * 2); em.fill();
          em.fillStyle = "rgba(255,255,255,0.9)"; em.fillRect(Math.round(x) - 1, Math.round(y - 18 + bob), 1, 1);
          return true;
        }
        ctx.fillStyle = "#2a2838"; ctx.fillRect(Math.round(x) - 5, Math.round(y) - 3, 10, 3);
        glow(col, 0.35, 8, 12 - bob);
        em.fillStyle = `rgb(${col[0]},${col[1]},${col[2]})`; em.beginPath(); em.arc(x, y - 12 + bob, 3.5, 0, Math.PI * 2); em.fill();
        em.fillStyle = "rgba(255,255,255,0.9)"; em.fillRect(Math.round(x) - 1, Math.round(y - 14 + bob), 1, 1);
        return true;
      }
      case "pot": // 金色大壺
        ctx.fillStyle = "#5a3a18"; ctx.beginPath(); ctx.ellipse(x, y - 6, 8, 7, 0, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = "#8a6024"; ctx.fillRect(Math.round(x) - 5, Math.round(y) - 14, 10, 3);
        if (lit) glow([255, 200, 90], 0.5 * k, 5, 15);
        return true;
      case "disintegration": // 碎裂的紅石台
        ctx.fillStyle = "#3a2420"; ctx.fillRect(Math.round(x) - 7, Math.round(y) - 12, 14, 12);
        ctx.fillStyle = "#6a3a30"; ctx.fillRect(Math.round(x) - 8, Math.round(y) - 13, 16, 2);
        if (lit) { em.fillStyle = `rgba(255,110,80,${0.7 * k})`; for (let i = 0; i < 4; i++) em.fillRect(Math.round(x - 5 + i * 3), Math.round(y - 10 + ((i * 3) % 5)), 1, 4); }
        return true;
      case "backpack": // 商人撤離留下的背包（獵人佔領的商人房，src/run/hunted_room.js）
        ctx.fillStyle = "#4a3020"; ctx.fillRect(Math.round(x) - 6, Math.round(y) - 10, 12, 10);
        ctx.fillStyle = "#6e4a2c"; ctx.fillRect(Math.round(x) - 5, Math.round(y) - 12, 10, 3);
        ctx.fillStyle = "#2e1c12"; ctx.fillRect(Math.round(x) - 4, Math.round(y) - 6, 8, 1);
        ctx.fillStyle = "#c8a070"; ctx.fillRect(Math.round(x) - 1, Math.round(y) - 8, 2, 2);
        if (lit) glow([255, 210, 140], 0.3 * k, 6, 8);
        return true;
      case "stash": // 上鎖的寶箱
        ctx.fillStyle = "#4a3418"; ctx.fillRect(Math.round(x) - 8, Math.round(y) - 9, 16, 9);
        ctx.fillStyle = "#6a4a20"; ctx.fillRect(Math.round(x) - 8, Math.round(y) - 12, 16, 4);
        ctx.fillStyle = "#d8b060"; ctx.fillRect(Math.round(x) - 1, Math.round(y) - 9, 2, 3);
        if (lit) glow([255, 220, 120], 0.35 * k, 6, 8);
        return true;
      case "destiny": { // 藍色石碑，上方漂著展示中的精華
        ctx.fillStyle = "#1e2a44"; ctx.fillRect(Math.round(x) - 5, Math.round(y) - 18, 10, 18);
        ctx.fillStyle = "#33507e"; ctx.fillRect(Math.round(x) - 6, Math.round(y) - 20, 12, 3);
        if (p.offer) { glow([90, 160, 255], 0.5 * k, 5, 26); em.fillStyle = "#cfe2ff"; em.fillRect(Math.round(x) - 1, Math.round(y) - 28, 2, 3); }
        return true;
      }
      case "maw": // 紫色巨口
        ctx.fillStyle = "#26143a"; ctx.beginPath(); ctx.ellipse(x, y - 7, 11, 8, 0, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = "#0a0410"; ctx.beginPath(); ctx.ellipse(x, y - 7, 7, 3 + 2 * Math.abs(Math.sin(t * 1.5)), 0, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = "#e8e0f0"; for (let i = -2; i <= 2; i++) ctx.fillRect(Math.round(x + i * 2.5), Math.round(y - 10), 1, 2);
        glow([150, 90, 255], 0.3 * k, 12, 7);
        return true;
      case "ascension": // 金色台座＋上升的光點
        ctx.fillStyle = "#4a3a1a"; ctx.fillRect(Math.round(x) - 7, Math.round(y) - 6, 14, 6);
        ctx.fillStyle = "#8a6a28"; ctx.fillRect(Math.round(x) - 5, Math.round(y) - 10, 10, 4);
        if (lit) { for (let i = 0; i < 3; i++) { const h = ((t * 12 + i * 7) % 20); em.fillStyle = `rgba(255,200,80,${0.8 * (1 - h / 20)})`; em.fillRect(Math.round(x - 3 + i * 3), Math.round(y - 12 - h), 1, 2); } }
        return true;
      case "hatred": case "hatredReward": { // 暗紅荊棘碑／獎賞光球
        if (p.kind === "hatred") {
          ctx.fillStyle = "#2a0e14"; ctx.beginPath(); ctx.moveTo(x - 7, y); ctx.lineTo(x - 2, y - 20); ctx.lineTo(x + 2, y - 20); ctx.lineTo(x + 7, y); ctx.closePath(); ctx.fill();
          if (lit) glow([230, 50, 70], 0.45 * k, 5, 22);
        } else {
          ctx.fillStyle = "#3a2430"; ctx.fillRect(Math.round(x) - 5, Math.round(y) - 4, 10, 4);
          if (lit) { const col = [[200, 200, 200], [120, 200, 255], [190, 120, 255], [255, 170, 60]][p.strength ?? 0]; glow(col, 0.55 * k, 6, 11); }
        }
        return true;
      }
      case "strayMemory": case "fallenStar": { // 淡藍迷憶石／金色墜星殘片
        const col = p.kind === "strayMemory" ? [170, 190, 255] : [255, 220, 150];
        ctx.fillStyle = p.kind === "strayMemory" ? "#28304a" : "#4a3a22";
        ctx.beginPath(); ctx.moveTo(x - 6, y); ctx.lineTo(x - 3, y - 11); ctx.lineTo(x + 4, y - 13); ctx.lineTo(x + 6, y); ctx.closePath(); ctx.fill();
        if (lit) glow(col, 0.5 * k, 5, 16);
        return true;
      }
      default: return false;
    }
  }

  /** 房間修飾器的祭壇：指引祭壇（綠光、用過就暗）、升級之井（石井＋青光水面）。 */
  function drawRoomProp(ctx, em, p, c) {
    const x = p.x * PX - c.x, y = p.y * PX - c.y;
    shadow(ctx, x, y + 2, 10, 4);
    if (drawMoreRoomProp(ctx, em, p, x, y)) return; // 批次 roommods_more 的祭壇
    if (p.kind === "well") {
      ctx.fillStyle = "#3c444b"; ctx.beginPath(); ctx.ellipse(x, y - 2, 10, 5, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "#5d666c"; ctx.beginPath(); ctx.ellipse(x, y - 4, 10, 5, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "#143a48"; ctx.beginPath(); ctx.ellipse(x, y - 4, 7, 3.2, 0, 0, Math.PI * 2); ctx.fill();
      em.fillStyle = `rgba(120,220,255,${0.55 + 0.25 * Math.sin(juice.time * 2.5)})`; em.beginPath(); em.ellipse(x, y - 4, 6, 2.6, 0, 0, Math.PI * 2); em.fill();
      return;
    }
    if (p.kind === "cat") {
      // 商人的貓（本作設計；新風格 sprites/merchant_styled.js）：蜷著尾巴坐著，尾巴尖輕輕擺動；摸過後瞇眼
      const cycle = Math.floor(juice.time * 8 + p.x * 3) % 16;
      const sp = sprite(`merchantCat|${cycle}|${p.used ? 1 : 0}`, () => paintMerchantCat({ cycle, used: !!p.used }));
      shadow(ctx, x, y + 1, 6, 2.2, 0.3);
      blit(ctx, sp, x, y);
      glowLights(em, sp, x, y, 0.55);
      return;
    }
    if (p.kind === "anitya" || p.kind === "smallSoul") {
      // 靛痕庭的祠：祈願祠＝深墨石碑＋紫色燭光；小魂祠＝低矮石龕，裡面浮著淡白魂火
      const lit = !p.used, k = 0.6 + 0.4 * Math.sin(juice.time * 2.6 + p.x);
      if (p.kind === "anitya") {
        ctx.fillStyle = "#23203a"; ctx.fillRect(Math.round(x) - 6, Math.round(y) - 22, 12, 22);
        ctx.fillStyle = "#3a3560"; ctx.fillRect(Math.round(x) - 7, Math.round(y) - 24, 14, 3);
        ctx.fillStyle = "#4a4478"; ctx.fillRect(Math.round(x) - 3, Math.round(y) - 18, 6, 10);
        if (lit) { em.fillStyle = `rgba(190,150,255,${0.85 * k})`; em.beginPath(); em.arc(x, y - 28, 3, 0, Math.PI * 2); em.fill(); em.fillStyle = "rgba(190,150,255,0.18)"; em.fillRect(Math.round(x) - 1, Math.round(y) - 44, 2, 16); }
      } else {
        ctx.fillStyle = "#2a2838"; ctx.fillRect(Math.round(x) - 8, Math.round(y) - 12, 16, 12);
        ctx.fillStyle = "#14121e"; ctx.fillRect(Math.round(x) - 5, Math.round(y) - 10, 10, 8);
        if (lit) { em.fillStyle = `rgba(230,225,255,${0.9 * k})`; em.beginPath(); em.arc(x, y - 7 - 2 * Math.sin(juice.time * 3), 2.5, 0, Math.PI * 2); em.fill(); }
      }
      return;
    }
    const lit = !p.used;
    ctx.fillStyle = "#4b5a48"; ctx.fillRect(Math.round(x) - 5, Math.round(y) - 14, 10, 14);
    ctx.fillStyle = "#6f8e5f"; ctx.fillRect(Math.round(x) - 6, Math.round(y) - 15, 12, 2);
    if (lit) {
      const k = 0.6 + 0.4 * Math.sin(juice.time * 3);
      const g = p.blessed ? "255,225,140" : "150,255,170"; // 祝福指引：金色
      em.fillStyle = `rgba(${g},${0.85 * k})`; em.beginPath(); em.arc(x, y - 19, 3.5, 0, Math.PI * 2); em.fill();
      em.fillStyle = `rgba(${g},0.25)`; em.fillRect(Math.round(x) - 1, Math.round(y) - 34, 2, 16);
    }
  }

  /** 燃燒的樹（林火）：樹根周圍的火苗。 */
  function drawTreeFire(ctx, em, t, c) {
    const x = t.x * PX - c.x, y = t.y * PX - c.y;
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2 + juice.time * 0.6;
      const fx = x + Math.cos(a) * t.r * PX * 0.9, fy = y + Math.sin(a) * t.r * PX * 0.45;
      const h = 4 + 3 * Math.abs(Math.sin(juice.time * 7 + i * 1.7));
      em.fillStyle = `rgba(255,${120 + (i % 3) * 30},40,0.85)`; em.fillRect(Math.round(fx), Math.round(fy - h), 2, h);
      em.fillStyle = "rgba(255,230,150,0.9)"; em.fillRect(Math.round(fx), Math.round(fy - 2), 1, 2);
    }
  }

  /** 新風格圖的發光點（燈火、貓眼）畫在發光層；alpha＝亮度（會輕輕閃）。 */
  function glowLights(em, sp, x, y, alpha) {
    for (const L of sp.meta.lights ?? []) {
      em.fillStyle = `rgba(${L.c[0]},${L.c[1]},${L.c[2]},${alpha})`;
      em.beginPath(); em.arc(x - sp.ax + L.x, y - sp.ay + L.y, L.r, 0, Math.PI * 2); em.fill();
    }
  }

  /** 商人（站在 altar 位置）：新風格的兜帽旅行商人＋背包＋提燈（sprites/merchant_styled.js）。 */
  function drawMerchant(ctx, em, at, c) {
    const x = at.x * PX - c.x, y = at.y * PX - c.y;
    const cycle = Math.floor(juice.time * 8) % 16;
    const sp = sprite(`merchant|${cycle}`, () => paintMerchant({ cycle }));
    shadow(ctx, x, y + 1, 9, 3.2);
    blit(ctx, sp, x, y);
    glowLights(em, sp, x, y, 0.75 * (0.8 + 0.2 * Math.sin(juice.time * 9))); // 燈火閃爍
  }

  /** 手上拿著的物品：浮在英雄頭上。 */
  function drawHeldItem(ctx, em, world, c) {
    const held = world.loot.held, h = world.hero;
    if (!held || !h.alive) return;
    const def = world.content.get(held.id);
    const s = sprite(`item|${held.kind}|${def.icon?.hue}|${def.rarity ?? "common"}`, () => paintGroundItem(held.kind, def.icon?.hue, def.rarity ?? "common"));
    const look = heroSpriteFor(h, world);
    const tall = look.styled ? look.s.top : 24; // 新風格的人形比較高（36）：物品浮在頭頂上方，不要蓋住頭（舊圖維持原本的高度）
    const x = h.x * PX - c.x, y = h.y * PX - c.y - tall - 6 + Math.sin(juice.time * 3) * 1;
    blit(ctx, s, x, y);
    em.fillStyle = hexA(def.icon?.hue ?? "#ffffff", 0.5);
    em.beginPath(); em.ellipse(x, y - 8, 5, 5, 0, 0, Math.PI * 2); em.fill();
  }

  function drawDoors(ctx, em, world, c) {
    const room = world.room;
    if (room.grid) return drawSpecRoomMarks(ctx, world, c); // 原版房間：房門與傳送門的特效在 room_fx.js（pixelfx），這裡只畫石座
    const gx = (room.w / 2 - 2) * PX - c.x;
    // 封門：入口處的發光荊棘
    if (world.flags.sealed) {
      const y = room.h * PX - c.y;
      for (let i = 0; i < 16; i++) {
        const px = gx + i * 4 + Math.sin(juice.time * 3 + i) * 1;
        ctx.fillStyle = "#3a1a14"; ctx.fillRect(Math.round(px), Math.round(y - 10 + (i % 3) * 2), 2, 12);
        em.fillStyle = `rgba(255,${100 + (i % 3) * 30},70,${0.6 + 0.3 * Math.sin(juice.time * 5 + i)})`;
        em.fillRect(Math.round(px), Math.round(y - 10 + (i % 3) * 2), 1, 3);
      }
    }
    // 出口：開啟時的光門
    const y0 = -c.y;
    if (world.flags.exitOpen) {
      for (let i = 0; i < 18; i++) {
        const k = (juice.time * 0.8 + i / 18) % 1;
        em.fillStyle = `rgba(150,255,230,${0.7 * (1 - k)})`;
        em.fillRect(Math.round(gx + 4 + ((i * 37) % 56)), Math.round(y0 - k * 30), 1, 3);
      }
      em.fillStyle = "rgba(110,240,220,0.35)";
      em.fillRect(Math.round(gx), Math.round(y0 - 6), 64, 8);
    } else {
      ctx.fillStyle = "rgba(10,14,16,0.85)";
      ctx.fillRect(Math.round(gx), Math.round(y0 - 8), 64, 10);
      if (world.encounter.state === "cleared") { // 出口充能中
        em.fillStyle = `rgba(120,240,220,${0.3 + 0.3 * Math.sin(juice.time * 10)})`;
        em.fillRect(Math.round(gx), Math.round(y0 - 2), 64, 2);
      }
    }
  }

  /** 原版房間的出口石環與傳送祭壇石台（場景美術，不是特效）。 */
  function drawSpecRoomMarks(ctx, world, c) {
    const ring = (x, y, r, n, color, shade) => {
      const cx = x * PX - c.x, cy = y * PX - c.y;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2;
        const sx = Math.round(cx + Math.cos(a) * r * PX), sy = Math.round(cy + Math.sin(a) * r * PX * 0.75);
        ctx.fillStyle = shade; ctx.fillRect(sx - 2, sy - 1, 5, 4);
        ctx.fillStyle = color; ctx.fillRect(sx - 2, sy - 2, 4, 3);
      }
    };
    const ex = world.room.exitAt;
    ring(ex.x, ex.y, 1.3, 10, world.flags.exitOpen ? "#8fa6a0" : "#5e5a52", "#22201c");
    for (const l of world.room.links) ring(l.from.x, l.from.y, 0.8, 8, "#7d7890", "#1e1c26");
  }

  function drawCanopies(ctx, world, c) {
    const h = world.hero;
    for (const cp of rc.ground.canopies) {
      const theme = world.room.theme;
      const zt = ZONE_THEMES[theme];
      const leaf = theme === "ink" ? INK_LEAF : zt?.canopy; // 靛痕庭：墨色樹冠；區域包主題可給自己的樹冠色，或用 paintCanopy 整個換掉（例：鐘乳石、雪松）
      const s = sprite(`canopy${Math.round(cp.size)}${cp.variant}${leaf || zt?.paintCanopy ? theme : ""}`, () => (zt?.paintCanopy ? zt.paintCanopy(cp.size, cp.variant) : paintCanopy(cp.size, cp.variant, leaf)));
      const x = cp.x * PX - c.x, y = cp.y * PX - c.y;
      if (x < -s.ax - 10 || y < -s.ay - 10 || x > rc.W + s.ax || y > rc.H + s.ay) continue;
      const sway = Math.sin(juice.time * 0.7 + cp.variant) * 0.8;
      blit(ctx, s, x + sway, y, cp.alpha ?? 1); // 淡出的程度由 update 的 fadeCanopies 算
    }
  }

  // ---------- 更新步驟（renderer.update 每幀呼叫一次；畫的函式只讀這裡留下的狀態）----------
  const poses = new Map(); // 實體 id → 這一幀的姿勢（enemyPose；畫面上看得到的敵人、召喚物、幻影才有）

  /** 畫面上會畫出身體的實體（drawEnemy 前面那幾個「不畫」的條件反過來）：在畫面範圍內、沒有隱身、不是房間修飾器的不動實體。 */
  function bodyShown(e, c) {
    const x = e.x * PX - c.x, y = e.y * PX - c.y;
    return !(x < -120 || y < -150 || x > rc.W + 120 || y > rc.H + 60) && !e.hidden && !e.look;
  }
  const PHANTOM_WORLD = { tick: 0, enemyClock: Infinity }; // 遙憶的幻影：不跟著房間的時鐘（drawGoldStone 用同一個）

  /** 英雄的殘影：迴避、躍刺時每走 0.45 格留一個（最多 8 個），0.25 秒後收掉。 */
  function trailGhosts(h, world) {
    const { s, left } = heroSpriteFor(h, world);
    const after = afterimages.some((a) => a.until > juice.time);
    const lastGhost = ghosts[ghosts.length - 1];
    if (after && (!lastGhost || Math.hypot(lastGhost.x - h.x, lastGhost.y - h.y) > 0.45)) {
      ghosts.push({ x: h.x, y: h.y, born: juice.time, s, left });
      if (ghosts.length > 8) ghosts.shift();
    }
    for (let i = ghosts.length - 1; i >= 0; i--) if (juice.time - ghosts[i].born > 0.25) ghosts.splice(i, 1);
  }

  /** 祭壇的光柱（記憶祭壇金光、精華祭壇青光、首領之魂琥珀魂火）：亮著的祭壇沒有光柱就生成一個。 */
  function altarBeam(world) {
    const shrine = world.loot.shrine;
    if (!shrine || !world.flags.altarReady) return;
    const a = shrine;
    const key = `altar${world.loot.node}`;
    if (!looping.get(key) || looping.get(key).fx.done()) { // 播完（用過）後同一個節點又出現祭壇（教學房的第二座）也會再亮
      const effect = asset("*", "altar");
      const palette = shrine.type === "skill" ? ["#2a1a06", "#7a4e12", "#d49a3a", "#ffd27a", "#fff4d0"] : shrine.type === "bossSoul" ? ["#2a0e06", "#7a3010", "#e07a2a", "#ffc070", "#fff0d0"] : effect?.palette; // 首領之魂：琥珀魂火
      looping.set(key, fx.spawn(effect?.effect ?? "pickups/loot-beam", a.x * PX, a.y * PX - 6, { light: 0.45, ...(palette ? { palette } : {}) }, { until: () => !world.flags.altarReady || world.loot.node !== Number(key.slice(5)) }));
    }
  }

  /** 樹冠：英雄或敵人在樹冠下就慢慢淡出（保留輪廓），離開再慢慢回來。畫面外的樹冠不動（跟原本一樣）。 */
  function fadeCanopies(world, c) {
    const h = world.hero;
    for (const cp of rc.ground.canopies) {
      const theme = world.room.theme;
      const zt = ZONE_THEMES[theme];
      const leaf = theme === "ink" ? INK_LEAF : zt?.canopy;
      const s = sprite(`canopy${Math.round(cp.size)}${cp.variant}${leaf || zt?.paintCanopy ? theme : ""}`, () => (zt?.paintCanopy ? zt.paintCanopy(cp.size, cp.variant) : paintCanopy(cp.size, cp.variant, leaf)));
      const x = cp.x * PX - c.x, y = cp.y * PX - c.y;
      if (x < -s.ax - 10 || y < -s.ay - 10 || x > rc.W + s.ax || y > rc.H + s.ay) continue;
      const isUnder = (e) => Math.abs(e.x * PX - c.x - x) < s.ax * 0.95 && e.y * PX - c.y < y + s.ay * 0.75 && e.y * PX - c.y > y - s.ay * 1.1;
      const heroUnder = isUnder(h);
      const enemyUnder = !heroUnder && world.entities.some((e) => e.alive && e.type === "enemy" && isUnder(e));
      cp.alpha = cp.alpha ?? 1;
      cp.alpha += ((heroUnder ? 0.22 : enemyUnder ? 0.45 : 1) - cp.alpha) * 0.18;
    }
  }

  /**
   * 更新步驟：c＝這一幀的鏡頭（renderer.update 算好的）。順序照原本畫的順序（實體 → 祭壇 → 樹冠）。
   * 受擊彈性（recoil）照時間到期就收掉（原本是畫到那隻敵人時才收；畫面外的只差在死亡特效的方向，見施工筆記）。
   */
  function update(world, c) {
    poses.clear();
    for (const e of world.entities) {
      if (!e.alive) continue;
      if (e.type === "hero") { if (!e.left) trailGhosts(e, world); }
      else if (e.type === "enemy" || e.type === "summon") { if (bodyShown(e, c)) poses.set(e.id, enemyPose(e, world, asset(e.contentId, "sprite")?.painter)); }
      else if (e.type === "projectile") { if (!ZONE_PROJECTILES[e.style]) rc.fxp?.ensureProjectile(e, world); }
      else if (e.type === "prop" && e.kind === "phantom" && !e.look) { const copy = { ...e, kind: undefined }; if (bodyShown(copy, c)) poses.set(e.id, enemyPose(copy, PHANTOM_WORLD, asset(e.contentId, "sprite")?.painter)); } // 幻影：每幀一份新的複本（跟原本一樣，不記出手姿勢）
    }
    altarBeam(world);
    for (const [id, r] of recoil) if ((juice.time - r.t) / (r.heavy ? 0.2 : 0.14) >= 1) recoil.delete(id);
    fadeCanopies(world, c);
  }

  /** 讓溶解邊緣噴出餘燼（renderer 沒接：死亡特效改由 pixelfx 播，見 event_fx.death）。 */
  function setEmberSink(fn) { vfxEmber = fn; }

  /** "#rrggbb" → [r, g, b]。 */
  function hexToRgb(hex) { const n = parseInt(hex.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }

  /** "#rrggbb" ＋透明度 → rgba()。 */
  function hexA(hex, a) {
    const n = parseInt(hex.slice(1), 16);
    return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${Math.max(0, Math.min(1, a)).toFixed(3)})`;
  }

  return { update, spriteOf, heroSpriteOf, headTopOf, drawCorpse, setEmberSink, blit, shadow, drawTufts, drawProp, drawHero, drawEnemy, drawProjectile, drawAltar, drawGroundItem, drawHeldItem, drawPickup, drawMerchant, drawGoldStone, drawRoomProp, drawTreeFire, drawDoors, drawCanopies, drawSpriteFlipped };
}
