// 技能的描述標籤（規格 DescriptionTags：Fire/Cold/Dark/Light/Melee/HardCC/Heal/Shield/Attack/Mobility/Summon）＋終極。
// 直接從資料推導，不用手動標（推不出來的才在技能資料寫 descTags）：元素看 params.dmg 的 element；控場看 stun/root/knockup；治療看 heal*/lifesteal；
// 護盾看 shield*；位移看 dash*/distance/blink；「攻擊」＝有任何攻擊效果強度 > 0 的傷害。
// 呼叫者：src/ui/item_view.js、src/ui/screen_codex.js。

/**
 * 規格 DescriptionTags.Mobility（0x200）的技能（catalogs/skills.json tags；規格 sourceRef）。星座「影步」（Husk MovementSkillHaste）照這份清單判定，
 * 不靠參數名猜（例：墨釘的參數沒有 dash／blink，但規格是位移技能）。
 */
export const MOBILITY_REFS = new Set([
  "skill.0001", "skill.0011", "skill.0019", "skill.0036", "skill.0044", "skill.0050", "skill.0053", "skill.0055", "skill.0056", "skill.0063",
  "skill.0065", "skill.0066", "skill.0067", "skill.0068", "skill.0069", "skill.0070", "skill.0071", "skill.0072", "skill.0074", "skill.0076",
  "skill.0079", "skill.0080", "skill.0081", "skill.0092", "skill.0093", "skill.0096", "skill.0098", "skill.0105", "skill.0107", "skill.0111",
  "skill.0119", "skill.0120", "skill.0125", "skill.0128", "skill.0138", "skill.0140", "skill.0144", "skill.0145", "skill.0148", "skill.0152", "skill.0153",
]);

const hasKey = (p, re) => Object.entries(p ?? {}).some(([k, v]) => re.test(k) && (typeof v !== "number" || v > 0));

export function deriveTags(def) {
  if (def.kind !== "skill") return [];
  const p = def.params ?? {};
  const dmg = Object.values(p.dmg ?? {});
  const tags = [];
  if (def.skillType === "ultimate") tags.push("ultimate");
  for (const el of ["fire", "cold", "light", "dark"]) if (dmg.some((d) => d.element === el)) tags.push(el);
  if (dmg.some((d) => d.attackEffect > 0)) tags.push("attack");
  if (hasKey(p, /^(stun|stunMin|stunMax|root|knockup)$/)) tags.push("hardCC");
  if (hasKey(p, /^(heal|killHeal|lifesteal|healAd|healMinimum)/)) tags.push("heal");
  if (hasKey(p, /shield/i)) tags.push("shield");
  if (def.slot !== "movement" && hasKey(p, /^(dash|dashDistance|distance|maxDistance|blink|recoil)$/)) tags.push("mobility");
  for (const t of def.descTags ?? []) if (!tags.includes(t)) tags.push(t); // 資料推不出來的規格標籤（例：寂星定的光）
  return tags;
}
