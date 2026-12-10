// 自製 pixelfx 模組（同 vendor/pixelfx 的介面）：「格擋的盾牆」——一道立在地上的弧形能量盾，圍在施放者前方：
// 以施放者為圓心、半徑 radius（像素）、朝 aim 張開 2×halfArc；halfArc ≥ π 圍成一整圈（全方位的招架）。盾牆的兩端就是擋得到／擋不到的分界。
// 圖樣照 vendor impacts/shield-block（MIT，Sprite Fusion 的 shield）：玻璃質的底、菱形格紋、轉過去的地方變亮的邊、一道往上掃的光澤、
// 貼地的亮線、偶爾從牆頂飄起的小光點；開場 0.12 秒從地面升起。循環特效：由播放器的 hold 結束（格擋結束就收）。
// vendor 的 shield-block 是側視的半圓頂（只能左右鏡像，朝上下格擋時方向是錯的），所以把同樣的格紋貼在俯視的弧形牆上。
// 斜視角：地上的弧前後壓扁 0.6（同 ice-spike-ring）；在施放者後面的那一段先畫（drawBack，較暗），前面的後畫。
// 取代手寫的青銅弧線（1.10 的 draw_world.js）與幾何光片的 custom/guard-arc（使用者 2026-12-08：手寫畫面裡只有格擋要換；票 #15）。
// 使用者：格擋飛刃 skill.riposte、震退屏障 skill.repulsive_shield、截刃步 skill.parry_guard。
// HD-2D 拆成兩層（票 #35，docs/hd2d/S12_FX_COMPARE.md）：新畫面畫的時候暫時加 part（"ground"＝牆腳那一排亮線、"back"／"front"＝施放者後面／前面那一段牆）
// 與 sq（地上的弧壓多扁，取代 SQUASH：地上那一層給 1＝真的圓，立起來那兩層給鏡頭看到的比例）；沒有 part（舊畫面）一切照舊。這兩個不是 meta 的選項。
import { Particles, P, Rng, fit, clamp, rand, TAU, WHITE } from "../../vendor/pixelfx/core/index.js";

export const meta = {
  name: "Guard wall",
  desc: "A curved wall of energy standing on the ground in front of the caster: a glassy film with a diamond lattice, bright where it turns away, a sheen sweeping up it and a lit line where it meets the floor. Its two ends mark exactly where the guard stops; halfArc ≥ π closes it into a ring.",
  size: [160, 160],
  origin: [80, 90],
  duration: 1.2,
  loop: true,
  fps: 30,
  options: { palette: ["#151a3d", "#212f6b", "#2c58aa", "#3a8bd8", "#62c8f4", "#a6ecff", "#dcfbff", "#ffffff"], radius: 32, halfArc: Math.PI / 2, aim: 0, height: 0, seed: 12 },
};

const SQUASH = 0.6; // 地上的弧：前後 ÷ 左右
const GRID = 0.22; // 菱形格紋的密度（每像素）

/** 角度差（−π..π）。 */
const diff = (a, b) => { let d = (a - b) % TAU; if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU; return d; };

export function create(o) {
  const C = fit(o.palette, 8), R = new Rng(o.seed), S = o.seed | 0, ps = new Particles({ rng: R });
  let t = 0, acc = 0;
  const dims = () => {
    const r = clamp(o.radius ?? 32, 8, 150), half = Math.min(Math.PI, o.halfArc ?? Math.PI / 2);
    return { r, half, full: half >= Math.PI - 1e-3, aim: o.aim ?? 0, h: o.height > 0 ? o.height : clamp(r * 0.55, 10, 26) };
  };

  /** 盾牆的一半：back＝在施放者後面的那一段（螢幕上方，較暗）；否則是前面那一段。z0／z1＝只畫這幾排（牆腳＝0）；sq＝地上的弧前後壓多扁。 */
  function wall(p, back, { z0 = 0, z1 = Infinity, sq = SQUASH } = {}) {
    const { r, half, full, aim, h } = dims(), rise = clamp(t / 0.12), H = Math.min(h * rise, z1);
    const step = 0.7 / r; // 沿弧每 0.7 像素一根直條
    for (let th = -half; th <= half; th += step) {
      const a = aim + th, sn = Math.sin(a), cs = Math.cos(a);
      if (sn < 0 !== back) continue;
      const x = cs * r, y0 = sn * r * sq, s = th * r; // s：沿弧走了幾像素
      const side = Math.abs(cs); // 牆面轉成側對鏡頭的程度（左右兩端＝1）：越側越亮（shield-block 的 rim）
      const end = !full && half - Math.abs(th) < 1.6 / r; // 兩端的邊線
      for (let z = z0; z <= H; z++) {
        const y = y0 - z, top = z > h * rise - 1.2;
        const u = (s + z) * GRID, v = (s - z) * GRID, fu = u - Math.floor(u), fv = v - Math.floor(v);
        const line = Math.min(fu, 1 - fu, fv, 1 - fv) < 0.14;
        const sheen = Math.abs((((z / h) * 0.8 - th * 0.25 - t * 0.9) % 1 + 1) % 1 - 0.5) < 0.06;
        const tw = rand(Math.floor(u), Math.floor(v), S + Math.floor(t * 6)) > 0.93; // 偶爾有一格閃一下
        if (back) { // 後面那一段：看到的是牆的內側，暗一階
          if (top || end) p.dot(x, y, sheen ? C[6] : C[5], 0.9);
          else if (line) p.dot(x, y, sheen || tw ? C[5] : C[3], 0.75);
          else p.blend(x, y, C[2], 0.16);
          continue;
        }
        if (top || end) p.dot(x, y, sheen ? WHITE : C[6], 0.95);
        else if (z < 1) p.dot(x, y, C[5], 0.85);
        else if (line) p.dot(x, y, sheen || tw ? C[6] : side > 0.75 ? C[5] : side > 0.4 ? C[4] : C[3], 0.9);
        else p.blend(x, y, sheen ? C[6] : C[3], Math.min(0.6, 0.1 + 0.22 * side * side + (sheen ? 0.2 : 0)));
      }
    }
  }

  return {
    update(dt) {
      t += dt;
      const { r, half, aim, h } = dims();
      acc += dt * Math.min(10, (r * half) / 50);
      while (acc > 1) { // 牆頂飄起的小光點
        acc -= 1;
        const a = aim + R.range(-half, half);
        ps.spawn(P.MOTE, Math.cos(a) * r, Math.sin(a) * r * SQUASH - h, R.range(-4, 4), -R.range(8, 20), R.range(0.25, 0.5), R.chance(0.5) ? C[6] : C[5], 1);
      }
      ps.update(dt);
    },
    drawBack(p, _t, opt) {
      const part = opt?.part;
      if (!part) wall(p, true);
      else if (part === "ground") wall(p, true, { z1: 0, sq: opt.sq ?? SQUASH });
      else if (part === "back") wall(p, true, { z0: 1, sq: opt.sq ?? SQUASH });
    },
    draw(p, _t, opt) {
      const part = opt?.part;
      if (part === "ground") { wall(p, false, { z1: 0, sq: opt.sq ?? SQUASH }); return; }
      if (part === "back") return;
      const sq = part ? opt.sq ?? SQUASH : SQUASH;
      wall(p, false, part ? { z0: 1, sq } : undefined);
      const { r, half, full, aim, h } = dims();
      // 光：正前方牆面的柔光（整圈＝腳下一圈淡光）
      if (full) p.glow(0, -h * 0.4, r, C[4], 0.12);
      else p.glow(Math.cos(aim) * r * 0.8, Math.sin(aim) * r * sq * 0.8 - h * 0.5, Math.max(10, r * Math.min(1, half) * 0.7), C[4], 0.2);
      ps.draw(p);
    },
  };
}
