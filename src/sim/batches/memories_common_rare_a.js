// 模擬處理器批次「memories_common_rare_a」：skills＝技能處理器（同 src/sim/skills/index.js 的 SKILL_HANDLERS），essences＝精華處理器（同 src/sim/essences.js）。
// 常見記憶在 memories_common_rare_a_common.js、稀有記憶在 memories_common_rare_a_rare.js，共用小工具在 memories_common_rare_a_kit.js。
import { COMMON_HANDLERS } from "./memories_common_rare_a_common.js";
import { RARE_HANDLERS } from "./memories_common_rare_a_rare.js";

export default { skills: { ...COMMON_HANDLERS, ...RARE_HANDLERS }, essences: {} };
