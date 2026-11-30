// 模擬處理器批次「essences_common_rare」：skills＝技能處理器（同 src/sim/skills/index.js 的 SKILL_HANDLERS），essences＝精華處理器（同 src/sim/essences.js）。
// 處理器分在 essences_common_rare_a.js（0001–0072）與 _b.js（0073–0100），共用工具在 _kit.js。資料在 src/content/batches/essences_common_rare.js。
import { HANDLERS_A } from "./essences_common_rare_a.js";
import { HANDLERS_B } from "./essences_common_rare_b.js";

export default { skills: {}, essences: { ...HANDLERS_A, ...HANDLERS_B } };
