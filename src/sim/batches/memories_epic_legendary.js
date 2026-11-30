// 模擬處理器批次「memories_epic_legendary」：skills＝技能處理器（同 src/sim/skills/index.js 的 SKILL_HANDLERS），essences＝精華處理器（同 src/sim/essences.js）。
// 本批次＝可掉落的史詩記憶 skill.0035–0056（規格 St_E_*）；處理器分在 _a（0035–0045）與 _b（0046–0056）兩個檔案。
// 行為名稱一律以 ep 開頭，避免和其他批次撞名。資料在 src/content/batches/memories_epic_legendary.js。
import * as A from "./memories_epic_legendary_a.js";
import * as B from "./memories_epic_legendary_b.js";

const pick = (mod) => Object.fromEntries(Object.entries(mod).filter(([k, v]) => /^ep[A-Z]/.test(k) && v && typeof v === "object"));

export default { skills: { ...pick(A), ...pick(B) }, essences: {} };
