// 區域場景對照頁的「截圖集」分頁：讀 docs/img/hd2d/zones_compare/index.json（capture.js 產生），每一區一段（說明＋每間房一張左右對照圖，點圖開原尺寸）。
// 每張圖標出是哪一版拍的；跟伺服器現在的畫面程式指紋（/__build）不一樣就提示要重拍（build_note.js；#62）。說明＝拍的時候那一區場景主題的 about（舊的 index.json 是 caption）。
// 呼叫者：page.js（切到截圖集分頁時）。

import { buildNote } from "./build_note.js";

const DIR = "../../docs/img/hd2d/zones_compare/";
const GROUP_NAME = { start: "起點", combat: "戰鬥", merchant: "商人", antechamber: "首領前廳", boss: "首領房" };

export async function showGallery(root) {
  if (root.dataset.loaded) return;
  root.textContent = "讀取截圖集…";
  let m;
  try { m = await (await fetch(`${DIR}index.json`, { cache: "no-store" })).json(); } catch { root.textContent = "還沒有截圖（按「重截截圖」產生，見 demos/hd2d_zones/README.md）。"; return; }
  root.dataset.loaded = "1";
  const current = await fetch("/__build", { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)).catch(() => null); // 現在的畫面程式（本機伺服器才有；線上版＝null）
  const el = (tag, props = {}, kids = []) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
  const notes = m.zones.flatMap((z) => z.images.map((im) => buildNote(im.build ?? m.build, current)));
  const stale = notes.filter((n) => n.stale).length;
  root.replaceChildren(el("p", { textContent: `截圖日期 ${m.generated}。英雄站在固定的點、敵人拿掉；G 段（#50，2026-12-11）之前拍的圖左邊是舊畫面（1.10）、右邊是新畫面（HD-2D）。` }));
  if (stale) root.append(el("p", { className: "stale", textContent: `⚠ ${stale}／${notes.length} 張截圖跟現在的畫面程式不一樣（或沒記拍攝版本），要重拍：node tools/serve.mjs --save，再開 /demos/hd2d_zones/?mute=1&capture=1（見 demos/hd2d_zones/README.md）。` }));
  for (const z of m.zones) {
    const about = z.about ?? { text: z.caption?.look ?? "", notes: z.caption?.decisions ?? [] }; // 舊的 index.json（#62 之前）是 caption
    root.append(el("h2", { textContent: z.name }), el("p", { textContent: about.text }));
    if (about.notes.length) root.append(el("ul", {}, about.notes.map((d) => el("li", { textContent: d }))));
    for (const im of z.images) {
      const a = el("a", { href: DIR + im.file, target: "_blank" }, [el("img", { src: DIR + im.file, loading: "lazy", alt: im.name })]);
      const note = buildNote(im.build ?? m.build, current);
      root.append(el("figure", {}, [a, el("figcaption", {}, [`${GROUP_NAME[im.group] ?? im.group}：${im.name}（${im.room}）　`, el("span", { className: note.stale ? "stale" : "fresh", textContent: note.text })])]));
    }
  }
}
