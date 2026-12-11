// ============================================================
// skillIcons.ts —— 技能效果到图标 / 分类的映射（详情窗口展示用）
// 仅用于展示，不参与结算；结算仍由 SKILL_PARAMS 契约驱动。
// ============================================================
import type { SkillDef, SkillEffect } from '@/types';

export type SkillCategory = 'attack' | 'magic' | 'support';

export interface SkillVisual {
  icon: string;
  category: SkillCategory;
  label: string;
}

const ATTACK_EFFECTS = new Set<SkillEffect>([
  'multi_shot', 'chain', 'pierce', 'splash', 'splash_hit', 'extra_shot',
  'execute', 'knockback', 'attack_enhance',
]);

const MAGIC_EFFECTS = new Set<SkillEffect>([
  'dot', 'stun', 'percent_hp', 'area', 'ultimate_area', 'spell_aura',
  'global_slow', 'gold_damage', 'mr_shred', 'armor_shred',
]);

const ICONS: Partial<Record<SkillEffect, string>> = {
  multi_shot: '🏹', chain: '⚡', pierce: '➶', splash: '💥', splash_hit: '💥',
  extra_shot: '🎯', execute: '⚔️', knockback: '🌪️', attack_enhance: '⚔️',
  dot: '☠️', stun: '💫', percent_hp: '🩸', area: '🔥', ultimate_area: '🌠',
  spell_aura: '🔮', global_slow: '❄️', gold_damage: '💰', mr_shred: '📖',
  armor_shred: '🛡️',
  slow: '🐌', summon: '🧸', mana: '💧', gold: '🪙', barrier: '🛡️',
  buff: '⬆️', passive: '♾️', cd_reduce: '⏱️', atk_aura: '📣', speed_aura: '💨',
  money_chance: '🍀',
};

const CATEGORY_LABELS: Record<SkillCategory, string> = {
  attack: '攻击',
  magic: '魔法',
  support: '辅助',
};

const CATEGORY_COLORS: Record<SkillCategory, string> = {
  attack: '#ff8a65',
  magic: '#7e8cff',
  support: '#66c4a0',
};

/** 依据显式效果契约推导展示分类，不读取中文描述文本 */
export function skillVisual(skill: SkillDef): SkillVisual {
  const effect = skill.params?.effect;
  const kind = skill.params?.kind;
  let category: SkillCategory;
  if (effect && ATTACK_EFFECTS.has(effect)) category = 'attack';
  else if (effect && MAGIC_EFFECTS.has(effect)) category = 'magic';
  else if (kind === 'magic') category = 'magic';
  else if (kind === 'physical') category = 'attack';
  else category = 'support';

  // 大招独立图标，其余按效果类型
  let icon = skill.trigger === 'ultimate' ? '🌟' : (effect ? ICONS[effect] : undefined);
  if (!icon) {
    icon = category === 'attack' ? '⚔️' : category === 'magic' ? '🔮' : '✨';
  }
  return { icon, category, label: CATEGORY_LABELS[category] };
}

export function categoryColor(category: SkillCategory): string {
  return CATEGORY_COLORS[category];
}

/** 详情窗口顶部的攻/魔/辅技能数量统计 */
export function countSkillCategories(skills: SkillDef[]): Record<SkillCategory, number> {
  const counts: Record<SkillCategory, number> = { attack: 0, magic: 0, support: 0 };
  for (const s of skills) counts[skillVisual(s).category]++;
  return counts;
}
