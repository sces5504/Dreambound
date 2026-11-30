// 模擬處理器批次「memories_rare_b」：skills＝技能處理器（同 src/sim/skills/index.js 的 SKILL_HANDLERS），essences＝精華處理器（同 src/sim/essences.js）。
// 處理器分三個檔：memories_rare_b_rare.js（稀有）、_legendary.js（傳說）、_unique.js（獨特）；共用小工具在 _kit.js。
import * as rare from "./memories_rare_b_rare.js";
import * as legendary from "./memories_rare_b_legendary.js";
import * as unique from "./memories_rare_b_unique.js";

export default { skills: { ...rare, ...legendary, ...unique }, essences: {} };
