// HD-2D 鏡頭換算（issue #30）：鏡頭姿態與「螢幕點 ↔ 地面點」是純函式（src/render/hd2d/camera.js）。
// 驗的是對外行為：焦點在畫面正中、焦點那一排左右剛好 38.75 單位、畫面往上＝世界 y 變小；
// 來回換算不偏（畫面四角與邊緣、縮放、震動中——震動放在同一個姿態裡）。
// 「滑鼠指的地面點＝送進模擬的瞄準點」在 tests/hd2d_view.test.mjs（經過真的畫面與真的輸入）。

import { cameraPose, groundToScreen, screenToGround, VIEW_W, PITCH } from "../src/render/hd2d/camera.js";

const near = (a, b, eps = 1e-6) => Math.abs(a - b) <= eps;
const FOCUS = { x: 20, y: 14 };

export default {
  "固定的數字：俯角 70°、焦點那一排 38.75 單位寬": (t) => {
    t.eq(PITCH, 70);
    t.eq(VIEW_W, 38.75);
  },

  "焦點在畫面正中；焦點左右各 19.375 單位剛好在畫面左右邊緣": (t) => {
    for (const aspect of [4 / 3, 16 / 9, 1]) {
      const pose = cameraPose({ focus: FOCUS, aspect });
      const c = groundToScreen(pose, FOCUS.x, FOCUS.y);
      t.ok(near(c.nx, 0.5) && near(c.ny, 0.5), `aspect ${aspect}：焦點不在正中 ${JSON.stringify(c)}`);
      const l = groundToScreen(pose, FOCUS.x - 19.375, FOCUS.y), r = groundToScreen(pose, FOCUS.x + 19.375, FOCUS.y);
      t.ok(near(l.nx, 0) && near(r.nx, 1), `aspect ${aspect}：左右邊緣 ${l.nx} ${r.nx}`);
      t.ok(near(l.ny, 0.5) && near(r.ny, 0.5), "同一排的點在同一個高度");
    }
  },

  "畫面往上＝世界 y 變小（往遠處）；遠處的同樣寬度在畫面上比較窄（透視）": (t) => {
    const pose = cameraPose({ focus: FOCUS, aspect: 4 / 3 });
    const far = groundToScreen(pose, FOCUS.x, FOCUS.y - 5), nearP = groundToScreen(pose, FOCUS.x, FOCUS.y + 5);
    t.ok(far.ny < 0.5 && nearP.ny > 0.5, `遠 ${far.ny}、近 ${nearP.ny}`);
    const wFar = groundToScreen(pose, FOCUS.x + 1, FOCUS.y - 5).nx - far.nx, wNear = groundToScreen(pose, FOCUS.x + 1, FOCUS.y + 5).nx - nearP.nx;
    t.ok(wFar < wNear, `遠處 1 單位 ${wFar}、近處 ${wNear}`);
    // 16:9 的畫面：1.10 的 2D 看得到前後 21.8 單位；70° 俯角下地面的前後距離在畫面上剩 94%，所以看得到大約 21.8 ÷ 0.94 ≈ 23 單位
    const wide = cameraPose({ focus: FOCUS, aspect: 16 / 9 });
    const top = screenToGround(wide, 0.5, 0), bottom = screenToGround(wide, 0.5, 1);
    t.ok(bottom.y - top.y > 22 && bottom.y - top.y < 24.5, `看得到的前後距離 ${bottom.y - top.y}`);
  },

  "縮放：zoom 2 時焦點那一排只看到一半寬，焦點仍在正中": (t) => {
    const pose = cameraPose({ focus: FOCUS, aspect: 4 / 3, zoom: 2 });
    const l = groundToScreen(pose, FOCUS.x - 19.375 / 2, FOCUS.y), r = groundToScreen(pose, FOCUS.x + 19.375 / 2, FOCUS.y);
    t.ok(near(l.nx, 0) && near(r.nx, 1), `${l.nx} ${r.nx}`);
    const c = groundToScreen(pose, FOCUS.x, FOCUS.y);
    t.ok(near(c.nx, 0.5) && near(c.ny, 0.5));
  },

  "震動：整個鏡頭平移，焦點在畫面上偏掉；地面點跟著反方向移動": (t) => {
    const pose = cameraPose({ focus: FOCUS, aspect: 4 / 3, shake: { x: 0.3, y: 0 } });
    const c = groundToScreen(pose, FOCUS.x, FOCUS.y);
    t.ok(c.nx < 0.5 && near(c.ny, 0.5), `鏡頭往右移 → 焦點在畫面偏左 ${JSON.stringify(c)}`);
    const p = groundToScreen(pose, FOCUS.x + 0.3, FOCUS.y);
    t.ok(near(p.nx, 0.5) && near(p.ny, 0.5), "震動後的中心＝焦點＋震動位移");
  },

  "來回換算不偏：螢幕 → 地面 → 螢幕、地面 → 螢幕 → 地面（四角、邊緣、縮放、震動中）": (t) => {
    const cases = [
      { aspect: 4 / 3 }, { aspect: 16 / 9 }, { aspect: 0.75 },
      { aspect: 4 / 3, zoom: 0.8 }, { aspect: 4 / 3, zoom: 1.35 },
      { aspect: 4 / 3, shake: { x: 0.42, y: -0.31 } }, { aspect: 16 / 9, zoom: 1.2, shake: { x: -0.2, y: 0.5 } },
    ];
    const pts = [0, 0.001, 0.25, 0.5, 0.75, 0.999, 1];
    let n = 0;
    for (const c of cases) {
      const pose = cameraPose({ focus: FOCUS, ...c });
      for (const nx of pts) for (const ny of pts) {
        const g = screenToGround(pose, nx, ny);
        const s = groundToScreen(pose, g.x, g.y);
        t.ok(near(s.nx, nx, 1e-9) && near(s.ny, ny, 1e-9), `${JSON.stringify(c)} (${nx}, ${ny}) → ${JSON.stringify(g)} → ${JSON.stringify(s)}`);
        const back = screenToGround(pose, s.nx, s.ny);
        t.ok(near(back.x, g.x, 1e-9) && near(back.y, g.y, 1e-9), "地面 → 螢幕 → 地面");
        n++;
      }
    }
    t.ok(n === 7 * 49);
  },
};
