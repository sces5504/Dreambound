// 新風格（樣板 A）的商人與商人的貓（使用者 2026-12-03：「商人用新畫法畫（現在還是舊的）」）。
// 商人（本作設計，規格包沒有外觀參考）：深紫兜帽斗篷的旅行商人，背著堆滿貨的大背包（捲起的鋪蓋、地圖卷軸、吊著的小鍋），
// 赭色披肩、腰間錢袋，畫面右手提著燈籠（燈火登記成發光點，draw_world.js 畫成會閃的暖光）。只有正面（商人站著不動），呼吸 16 格一圈。
// 貓：蜷著尾巴坐著的黑貓，尾巴尖跟著循環擺動；摸過（used）眼睛變成瞇眼的弱光。
// 呼叫者：render/draw_world.js 的 drawMerchant 與道具 cat。畫法規則：docs/VISUAL_STYLE.md；人形骨架：hero_kit.js frame。
import { Sheet, motion, zig, finishSprite } from "./style_kit.js";
import { face, arm, frame, hang, done } from "./hero_kit.js";
import { curve } from "./creature_kit.js";

const M = {
  cloak: "#4a3a5e", hood: "#3c2f4e", lining: "#6e5a86", skin: "#e6c2a0", beard: "#b9b2a6", eye: "#1a1418",
  capelet: "#b0813e", belt: "#5a3c26", pouch: "#c9a24a", pack: "#7a5636", strap: "#4e3522", roll: "#8e9a6a", scroll: "#e8dcb8", pot: "#4c5258", lantern: "#3a3026",
};
const FLAME = [255, 196, 110];

/** 商人。pose：{ cycle }（呼吸循環格數；整數）。回傳 finishSprite 的結果＋ lights（燈火）。 */
export function paintMerchant(pose = {}) {
  const f = frame({ facing: "down", state: "idle", t: 0, cycle: pose.cycle ?? 0 });
  const { s, K, m, cx, hr, hy, sy, hp, fy, sh, hh, fl, lag } = f;
  const br = Math.round(m.breathe * 0.5); // 呼吸：肩膀與背包上下 0～1 像素

  // 背後的大背包：方正的皮背包從肩後探出來，上面綁著捲起的鋪蓋，左邊插一卷地圖，右邊吊一只小鍋
  s.part(() => {
    s.poly([[cx - sh - 3, sy - 7 + br], [cx + sh + 3, sy - 7 + br], [cx + sh + 4, hp + 1], [cx - sh - 4, hp + 1]], M.pack, -0.05);
    s.stroke(cx - sh - 3, sy - 2 + br, cx + sh + 3, sy - 2 + br, M.strap);
  });
  s.part(() => s.limb(cx - sh - 4, sy - 9 + br, cx + sh + 4, sy - 9 + br, 4.5, 4.5, M.roll, 0.05)); // 鋪蓋捲
  s.part(() => { s.stroke(cx - sh - 1, sy - 9 + br, cx - sh - 4, sy - 16 + br, M.scroll, 2); s.px(cx - sh - 5, sy - 17 + br, M.capelet, 2, 1); }); // 地圖卷軸
  s.part(() => { s.stroke(cx + sh + 4, sy - 4 + br, cx + sh + 5, sy + 1 + br, M.strap); s.blob(cx + sh + 5, sy + 3 + br, 2.6, 2.2, M.pot, 0.1); }); // 小鍋

  // 斗篷：一路垂到腳邊的長斗篷，下襬破邊，隨呼吸輕輕擺
  s.part(() => s.poly([[cx - sh, sy], [cx + sh, sy], [cx + hh + fl + 1 + lag * 0.5, fy - 1], ...zig(cx + hh + fl + lag * 0.5, cx - hh - fl + lag * 0.5, fy, 1.5, 7), [cx - hh - fl - 1 + lag * 0.5, fy - 1]], M.cloak, 0.1));
  s.part(() => s.poly([[cx - 1.5, hp], [cx + 1.5, hp], [cx + 2.5, fy - 1], [cx - 2.5, fy - 1]], M.lining, -0.1)); // 斗篷前襟的內裡
  for (const sg of [-1, 1]) s.px(cx + sg * 2.5 - 1, fy, M.strap, 2, 1); // 靴尖

  // 腰帶與錢袋
  s.part(() => {
    s.poly([[cx - hh - 0.5, hp - 2], [cx + hh + 0.5, hp - 2], [cx + hh + 0.5, hp], [cx - hh - 0.5, hp]], M.belt);
    s.blob(cx - 2.5, hp + 2, 1.8, 2, M.pouch, 0.1);
    s.px(cx - 3, hp, M.belt, 2, 1);
  });
  // 赭色披肩：蓋住肩膀到胸口，前面三角形
  s.part(() => s.poly([[cx - sh - 1.5, sy + br], [cx + sh + 1.5, sy + br], [cx + sh + 0.5, sy + 5], [cx, sy + 8], [cx - sh - 0.5, sy + 5]], M.capelet, 0.1));

  // 左手（畫面左邊）垂在身側，扶著錢袋
  const rest = arm(s, K, cx - sh, sy + 2 + br, cx - sh + 1, sy + 2 + hang(K), -1, M.cloak, M.lining);
  s.px(rest.hx - 0.5, rest.hy, M.skin, 2, 1);
  // 右手（畫面右邊）往前提著燈籠：燈籠掛在手下，隨呼吸輕擺
  const hand = arm(s, K, cx + sh, sy + 2 + br, cx + sh + 3, sy + 8, 1, M.cloak, M.lining);
  const lx = Math.round(hand.hx + 1 + m.breathe * 0.6), ly = Math.round(hand.hy + 2);
  s.part(() => {
    s.stroke(hand.hx, hand.hy, lx, ly, M.lantern); // 提環
    s.poly([[lx - 2, ly], [lx + 2, ly], [lx + 2.5, ly + 5], [lx - 2.5, ly + 5]], M.lantern, -0.1); // 燈籠框
    s.px(lx - 1, ly + 1, "#ffd27a", 2, 3); // 燈火（玻璃窗）
    s.px(lx - 2, ly + 5, M.lantern, 5, 1);
  });
  s.px(hand.hx - 0.5, hand.hy - 0.5, M.skin, 2, 1); // 握著提環的手
  s.light(lx, ly + 2.5, 4, FLAME);

  // 頭：深兜帽包住，裡面露出臉、灰白短鬍；帽簷的陰影壓在眼睛上方
  s.part(() => {
    s.poly([[cx - hr * 1.3, hy + hr * 1.2], [cx - hr * 1.2, hy - hr * 0.6], [cx, hy - hr * 1.6], [cx + hr * 1.2, hy - hr * 0.6], [cx + hr * 1.3, hy + hr * 1.2]], M.hood, 0.15);
    s.blob(cx, hy, hr * 1.18, hr * 1.12, M.hood, 0.1);
  });
  face(f, false, M.skin, M.eye);
  s.px(cx - hr * 0.8, hy - hr * 0.25, s.tone(M.hood, -1), Math.round(hr * 1.6), 1); // 帽簷陰影
  s.part(() => { s.px(cx - 2, hy + hr * 0.75, M.beard, 4, 1); s.px(cx - 1, hy + hr * 0.75 + 1, M.beard, 2, 1); }); // 短鬍
  return done(f);
}

/** 商人的貓：蜷著尾巴坐著（圖面向右）。pose：{ cycle（0..15）, used（摸過＝瞇眼） }。 */
export function paintMerchantCat(pose = {}) {
  const s = new Sheet(36, 30), m = motion({ state: "idle", cycle: pose.cycle ?? 0 });
  const gx = 18, gy = 26, C = { fur: "#2e2838", belly: "#4a4256", eye: pose.used ? "#8a6a40" : "#ffd870", nose: "#c98a9a" };
  const wave = Math.round(Math.sin(((pose.cycle ?? 0) / 16) * Math.PI * 2) * 1.5);
  // 尾巴：從屁股繞到身體前面，尾巴尖翹起來擺動
  s.part(() => curve(s, [[gx - 4, gy - 1], [gx - 8, gy - 2], [gx - 9, gy - 6], [gx - 8 + wave, gy - 10]], 2.2, 1.6, C.fur, -0.1));
  // 身體（坐姿的梨形）與前腳
  s.part(() => {
    s.blob(gx - 1, gy - 5 + Math.round(m.breathe * 0.4), 5, 5, C.fur, 0.05);
    s.blob(gx + 1, gy - 4, 2.5, 3, C.belly, 0);
    s.limb(gx + 2, gy - 4, gx + 2.5, gy - 0.5, 1.8, 1.6, C.fur, 0.1);
    s.limb(gx + 4, gy - 4, gx + 4.5, gy - 0.5, 1.8, 1.6, C.fur, -0.1);
  });
  // 頭與尖耳
  const hx = gx + 3, hy = gy - 12;
  s.part(() => {
    s.poly([[hx - 3, hy - 1], [hx - 2.5, hy - 5], [hx - 0.5, hy - 2]], C.fur, 0.1);
    s.poly([[hx + 0.5, hy - 2], [hx + 2.5, hy - 5], [hx + 3, hy - 1]], C.fur, -0.05);
    s.blob(hx, hy, 3.4, 3, C.fur, 0.1);
  });
  if (pose.used) { s.px(hx - 1.5, hy, C.eye, 1, 1); s.px(hx + 1.5, hy, C.eye, 1, 1); } // 瞇眼：一條細線
  else { s.px(hx - 1.5, hy - 0.5, C.eye, 1, 2); s.px(hx + 1.5, hy - 0.5, C.eye, 1, 2); s.light(hx, hy, 2.5, [255, 220, 120]); }
  s.px(hx, hy + 1.5, C.nose);
  return finishSprite(s, gx, gy, 16, false);
}
