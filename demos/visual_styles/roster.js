// 新風格預覽頁的「全部敵人與首領」區：60 個單位一格一張小卡，自動輪播待機 → 走路 → 蓄勢 → 出手 → 收回，
// 每輪換一個招式樣式，全部樣式播完換下一個外觀旗標（形態、階段、姿態）。全部用遊戲裡的繪製器與登記表，只是展示用，不碰模擬。
// 呼叫者：index.html。名單來自素材綁定（src/content/assets.js）＋新風格登記（sprite_registry.js 的 STYLED），新增單位會自動出現。
import { PAINTERS, STYLED } from "../../src/render/sprite_registry.js";
import { ASSETS_DEFAULT } from "../../src/content/assets.js";
import { t } from "../../src/content/locale.js";

const SEQ = [["idle", 1.2], ["walk", 1.6], ["windup", 0.45], ["attack", 0.14], ["recover", 0.4], ["idle", 0.4]];
const TOTAL = SEQ.reduce((a, [, d]) => a + d, 0);
const GROUPS = [ // 區域標題：看繪製器名稱的開頭（沒對到的歸到第一組或最後一組）
  ["靛痕庭", /^(hangblade|rentsleeve|hookspear|inkeave|emberhorn|flintseal|foldedge)$/], ["礦潮穴", /^dc/], ["熔脊", /^lava/], ["霜燧峰", /^snow/],
  ["風桅群島", /^sky/], ["寂鐘原", /^despair/], ["特殊首領／樞光庭", /^(sp[A-Z]|polaris|obliviax|erebos|light)/],
];
const groupOf = (painter) => GROUPS.find(([, re]) => re.test(painter))?.[0] ?? "暮穗林";

/** 這隻的破甲圖跟平常不一樣嗎（一樣就不用多播一輪）。 */
function breaks(painter, flags) {
  const a = PAINTERS[painter]({ action: "idle", frame: 0, flags }).buf, b = PAINTERS[painter]({ action: "idle", frame: 0, flags, armorBroken: true }).buf;
  return a.w !== b.w || a.h !== b.h || a.data.some((v, i) => v !== b.data[i]);
}

/** 這隻要輪播的東西：招式樣式（""＝通用出手，一定有）× 外觀（旗標＋破不破甲）。 */
function playlist(painter, st) {
  const kinds = ["", ...new Set(Object.values(st.moves ?? {}))], looks = [];
  for (const flags of st.looks?.length ? st.looks : [null]) {
    looks.push({ flags, armorBroken: false });
    if (breaks(painter, flags)) looks.push({ flags, armorBroken: true });
  }
  return { kinds, looks };
}

/** 這一刻的姿勢：第幾輪決定招式樣式與外觀。 */
function poseAt(time, list) {
  const round = Math.floor(time / TOTAL), move = list.kinds[round % list.kinds.length], { flags, armorBroken } = list.looks[Math.floor(round / list.kinds.length) % list.looks.length];
  let rest = time % TOTAL;
  for (const [state, d] of SEQ) {
    if (rest < d) return { state, t: Math.round((rest / d) * 6) / 6, cycle: Math.floor(time * 8) % (state === "walk" ? 4 : 16), move, flags, facingLeft: false, moving: state === "walk", action: "idle", frame: 0, armorBroken };
    rest -= d;
  }
}

const host = document.getElementById("roster");
const cards = [];
let lastGroup = null;
for (const b of ASSETS_DEFAULT.bindings) {
  const painter = b.event === "sprite" && b.contentId?.startsWith("enemy.") ? b.asset?.painter : null, st = STYLED[painter];
  if (!st || !PAINTERS[painter]) continue;
  const group = groupOf(painter);
  if (group !== lastGroup) { const h = document.createElement("h2"); h.textContent = group; host.appendChild(h); lastGroup = group; }
  const rest = PAINTERS[painter]({ action: "idle", frame: 0 }), big = rest.top > 56 || rest.buf.w > 72; // 首領與大型單位用大卡
  const W = big ? 190 : 100, H = big ? 150 : 84;
  const card = document.createElement("figure"), cv = document.createElement("canvas"), cap = document.createElement("figcaption");
  cv.width = W; cv.height = H; cv.style.width = W * 2 + "px";
  card.append(cv, cap);
  host.appendChild(card);
  cards.push({ painter, list: playlist(painter, st), ctx: cv.getContext("2d"), cap, W, H, name: t(`${b.contentId}.name`) });
}

function tick(ms) {
  const time = ms / 1000;
  for (const c of cards) {
    const top = c.ctx.canvas.getBoundingClientRect().top;
    if (top > innerHeight || top < -400) continue; // 畫面外的卡不畫
    const pose = poseAt(time, c.list), r = PAINTERS[c.painter](pose), gx = Math.round(c.W / 2), gy = c.H - 12;
    c.ctx.clearRect(0, 0, c.W, c.H);
    c.ctx.fillStyle = "rgba(4,6,8,0.45)";
    c.ctx.beginPath(); c.ctx.ellipse(gx, gy + 1, Math.min(22, r.buf.w * 0.3), 3, 0, 0, Math.PI * 2); c.ctx.fill();
    c.ctx.drawImage(r.buf.toCanvas(), gx - Math.round(r.ax), gy - Math.round(r.ay));
    c.cap.textContent = `${c.name}｜${pose.move || "通用"}` + (pose.flags ? `｜${Object.values(pose.flags).join(" ")}` : "") + (pose.armorBroken ? "｜破甲" : "");
  }
  requestAnimationFrame(tick);
}
requestAnimationFrame(tick);
