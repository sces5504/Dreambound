// 技能的描述標籤（規格 DescriptionTags：Fire/Cold/Dark/Light/Melee/HardCC/Heal/Shield/Attack/Mobility/Summon）＋終極。
// 直接從資料推導，不用手動標：元素看 params.dmg 的 element；控場看 stun/root/knockup；治療看 heal*/lifesteal；
// 護盾看 shield*；位移看 dash*/distance/blink；「攻擊」＝有任何攻擊效果強度 > 0 的傷害。
// 呼叫者：src/ui/item_view.js、src/ui/screen_codex.js。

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
  return tags;
}
