// 區域場景對照頁的「重截截圖」：每一區截起點、2 間戰鬥、商人、首領前廳、首領房（rooms.js captureRooms），一間一張 1600 寬的 JPEG（左舊畫面、右新畫面、上面一條標題），
// 存進 docs/img/hd2d/zones_compare/（伺服器要用 node tools/serve.mjs --save 開，POST /__save/<檔名>），最後寫 index.json（截圖集讀）與 README.md（目錄）。
// 每張圖記下拍的時候的版本（伺服器的 /__build：commit＋畫面程式的指紋 tools/render_stamp.mjs），截圖集照它提示要不要重拍（build_note.js）；說明＝每區場景主題的 about（#62）。
// 不用 requestAnimationFrame 也不等計時器：分頁在背景也照樣截（每張直接推幾十幀再抄畫面）。呼叫者：page.js（按鈕、?capture=1、window.__zonesCapture）。

import { captureRooms, buildZoneOf } from "./rooms.js";

const OUT_W = 1600, HALF = OUT_W / 2, PANE_H = 560, HEAD = 40;
const GROUP_NAME = { start: "起點", combat: "戰鬥", merchant: "商人", antechamber: "首領前廳", boss: "首領房" };

async function post(name, body) {
  const r = await fetch(`/__save/${name}`, { method: "POST", body });
  if (!r.ok) throw new Error(r.status === 403 ? "伺服器沒開存檔：用 node tools/serve.mjs --save 啟動（見 demos/hd2d_zones/README.md）" : `存 ${name} 失敗（${r.status}）`);
}

/** 一個畫面是不是幾乎一片同色（截到黑畫面、還沒畫好）：縮成 32×22 看亮度的標準差。 */
function blank(cv) {
  const s = document.createElement("canvas"); s.width = 32; s.height = 22;
  const g = s.getContext("2d"); g.drawImage(cv, 0, 0, 32, 22);
  const d = g.getImageData(0, 0, 32, 22).data;
  let sum = 0, sq = 0;
  for (let i = 0; i < d.length; i += 4) { const l = d[i] * 0.3 + d[i + 1] * 0.59 + d[i + 2] * 0.11; sum += l; sq += l * l; }
  const n = d.length / 4, sd = Math.sqrt(Math.max(0, sq / n - (sum / n) ** 2));
  return sd < 4;
}

/** 左右拼成一張：上面一條標題（房間名稱、房號），兩半各標舊畫面／新畫面。 */
function compose(title, left, right) {
  const cv = document.createElement("canvas"); cv.width = OUT_W; cv.height = HEAD + PANE_H;
  const g = cv.getContext("2d");
  g.fillStyle = "#121819"; g.fillRect(0, 0, OUT_W, HEAD);
  g.drawImage(left, 0, HEAD); g.drawImage(right, HALF, HEAD);
  g.fillStyle = "#0e1213"; g.fillRect(HALF - 1, HEAD, 2, PANE_H);
  g.font = '600 18px "Noto Sans TC", "PingFang TC", sans-serif'; g.textBaseline = "middle";
  g.fillStyle = "#f0dca8"; g.fillText(title, 14, HEAD / 2);
  g.font = '15px "Noto Sans TC", "PingFang TC", sans-serif';
  for (const [x, label] of [[0, "舊畫面（1.10）"], [HALF, "新畫面（HD-2D）"]]) {
    const w = g.measureText(label).width + 16;
    g.fillStyle = "rgba(14, 18, 19, 0.82)"; g.fillRect(x + 8, HEAD + 8, w, 24);
    g.fillStyle = "#e6e2d4"; g.fillText(label, x + 16, HEAD + 20);
  }
  return cv;
}

/** 截全部（zones＝sceneZones；frames＝兩個畫面的 __frame；panes＝兩個 iframe）。回傳 { images, warnings }。 */
export async function captureAll({ zones, frames, panes, onProgress = () => {} }) {
  if ((await fetch("/__save/probe", { method: "POST" })).status === 403) throw new Error("伺服器沒開存檔：用 node tools/serve.mjs --save 啟動（見 demos/hd2d_zones/README.md）"); // 先試存檔有沒有開（檔名不合格：開著回 400、沒開回 403，不寫任何檔）
  const keep = panes.map((p) => p.getAttribute("style") ?? "");
  panes.forEach((p) => { p.style.width = `${HALF}px`; p.style.height = `${PANE_H}px`; p.style.aspectRatio = "auto"; });
  await new Promise((r) => setTimeout(r, 300)); // 等 iframe 換大小（畫面每幀自己檢查大小）
  const date = new Date().toISOString().slice(0, 10);
  const build = await fetch("/__build", { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)).catch(() => null); // 拍的時候的版本（伺服器給；沒有＝不記）
  const stamp = build ? { commit: build.commit, dirty: build.dirty, stamp: build.stamp, date } : null;
  const manifest = { generated: date, build: stamp, zones: [] }, warnings = [];
  let images = 0;
  try {
    for (const z of zones) {
      const entry = { id: z.id, name: z.name, about: z.about, images: [] };
      const list = captureRooms(z);
      const missing = Object.keys(GROUP_NAME).filter((g) => !list.some((r) => r.group === g));
      if (missing.length) warnings.push(`${z.name}沒有${missing.map((g) => GROUP_NAME[g]).join("、")}`);
      for (const [i, r] of list.entries()) {
        onProgress(`截圖中：${z.name} ${i + 1}/${list.length}　${r.name}…`);
        const opts = { zone: buildZoneOf(z, r), room: r.id, nodeType: r.nodeType, group: r.group };
        let p, a, b;
        try { // 建不起來、畫不出來的房間跳過（列在 warnings），其他照截
          p = frames[1].load(opts);
          frames[0].load({ ...opts, ...p });
          [a, b] = [frames[0].capture(HALF, PANE_H), frames[1].capture(HALF, PANE_H)];
        } catch (err) { warnings.push(`${r.name}（${r.id}）沒截到：${err.message}`); continue; }
        if (blank(a) || blank(b)) throw new Error(`${r.name}（${r.id}）的${blank(a) ? "舊" : "新"}畫面是一片空白：沒截到畫面`);
        const file = `${z.id.replace(/^zone\./, "")}_${String(i + 1).padStart(2, "0")}_${r.group}_${r.id.slice(5)}.jpg`;
        const blob = await new Promise((ok) => compose(`${r.name}（${r.id.slice(5)}）　英雄在 (${p.x.toFixed(1)}, ${p.y.toFixed(1)})`, a, b).toBlob(ok, "image/jpeg", 0.88));
        await post(file, blob);
        entry.images.push({ file, room: r.id, name: r.name, group: r.group, hero: [Math.round(p.x * 10) / 10, Math.round(p.y * 10) / 10], ...(stamp ? { build: stamp } : {}) });
        images++;
      }
      manifest.zones.push(entry);
    }
    await post("index.json", JSON.stringify(manifest, null, 1));
    await post("README.md", readme(manifest));
  } finally {
    panes.forEach((p, i) => p.setAttribute("style", keep[i]));
  }
  return { images, warnings };
}

/** README.md：怎麼重截＋每一區一個表（房間、種類、圖）。 */
function readme(m) {
  const lines = [
    "# 各區 HD-2D 場景：舊畫面 ↔ 新畫面", "",
    `每張圖左邊是舊畫面（1.10）、右邊是新畫面（HD-2D），同一間房、英雄站同一個點、敵人拿掉。產生日期 ${m.generated}；` + (m.build ? `拍攝版本 ${m.build.commit ?? "（不明）"}${m.build.dirty ? "＋未提交的改動" : ""}（畫面程式指紋 \`${m.build.stamp}\`）。` : "沒記拍攝版本。"),
    "要不要重拍：開對照頁的「截圖集」分頁，跟現在的程式比對（現在的指紋：`node tools/render_stamp.mjs`）。",
    "這個資料夾整個由區域場景對照頁產生（不要手改）：重截的步驟見 `demos/hd2d_zones/README.md`；即時看＝`npm start` 後開 `/demos/hd2d_zones/?mute=1`。", "",
  ];
  for (const z of m.zones) {
    lines.push(`## ${z.name}（\`${z.id}\`）`, "", z.about.text, "", ...z.about.notes.map((d) => `- ${d}`), ...(z.about.notes.length ? [""] : []));
    lines.push("| 房間 | 種類 | 圖 |", "| --- | --- | --- |");
    for (const im of z.images) lines.push(`| ${im.name}（\`${im.room}\`） | ${GROUP_NAME[im.group] ?? im.group} | [${im.file}](${im.file}) |`);
    lines.push("");
  }
  return lines.join("\n");
}
