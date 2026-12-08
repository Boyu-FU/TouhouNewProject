// ============================================================
// skillEffects.ts —— 技能显式效果契约（v3.8 §6）
// 禁止从中文描述推导逻辑；所有可结算效果必须在此声明。
// ============================================================
import type { DotChannel, SkillDef, SkillParams, UnitConfig } from '@/types';
import { ALL_CORE_UNITS } from './coreUnits';
import { ALL_FACTION_RSRS } from './factionUnits';
import { TD_SKILL_FIELDS } from './tdSkillFields';

type Table = Record<string, SkillParams>;

const p = (effect: SkillParams['effect'], extra: Partial<SkillParams> = {}): SkillParams => ({ effect, ...extra });

/** 显式技能参数表：key 为技能 id */
export const SKILL_PARAMS: Table = {
  // ---- SSR ----
  dream_seal: p('attack_enhance', { chance: 0.3, kind: 'magic' }),
  fantasy_seal: p('attack_enhance'),
  divergence_barrier: p('barrier', { duration: 8 }),
  dream_born: p('percent_hp', { value: 0.35 }),

  // ---- N 杂卡 ----
  money_grab: p('money_chance', { chance: 0.1, perStack: 0.04, value: 5, perLevel: 3 }),
  chain_lightning: p('chain', { count: 1, multiplier: 0.9 }),
  multi_shot: p('multi_shot', { count: 1 }),
  arcane_bomb: p('area', { multiplier: 2, radius: 45, perStack: 0.3, duration: 4 }),
  poison_breath: p('dot', {
    channel: 'poison' as DotChannel, dps: 18, perStack: 1, duration: 4,
    slow: 0.05, slowPerStack: 0.025,
  }),

  // ---- N 自机 ----
  knife_barrage: p('attack_enhance'),
  mana_on_kill: p('attack_enhance'),
  mana_on_kill_r: p('attack_enhance'),
  local_the_world: p('stun', { duration: 2, radius: 90, multiplier: 3, kind: 'magic' }),
  global_the_world: p('stun', { duration: 3, radius: 9999, multiplier: 4, kind: 'magic' }),
  ghost_sword: p('multi_shot', { count: 1 }),
  permanent_atk: p('attack_enhance'),
  half_buddy: p('summon', { count: 1, radius: 150, duration: 12 }),
  execute_reset: p('attack_enhance'),
  seal_eye: p('armor_shred', { value: 0.4 }),
  phantom_split: p('summon', { count: 1, radius: 180, duration: 12 }),
  bounce_full: p('chain', { count: 3, multiplier: 0.9 }),
  miracle_shot: p('money_chance', { chance: 0.12, value: 8 }),
  money_burst: p('gold', { value: 20, perLevel: 5, multiplier: 3, radius: 120 }),
  team_miracle: p('buff', { value: 0.2 }),
  gold_as_damage: p('gold_damage', { value: 0.06, kind: 'magic' }),
  fast_gust: p('attack_enhance'),
  tornado_stacks: p('slow', { value: 0.85, duration: 2 }),
  push_back_wind: p('knockback', { value: 40, radius: 9999, multiplier: 2.5, slow: 0.5, duration: 2 }),
  multiplied_bullet: p('multi_shot', { count: 3, radius: 9999, multiplier: 1.5 }),
  laser_straight: p('pierce', { count: 3 }),
  atk_on_kill: p('attack_enhance'),
  wide_laser: p('passive'),
  orbiting_balls: p('summon', { count: 4, radius: 165, duration: 12, multiplier: 2 }),
  doll_shot: p('multi_shot', { count: 1 }),
  summon_on_kill: p('summon', { count: 1, radius: 175, duration: 12 }),
  doll_army: p('summon', { count: 2, radius: 175, duration: 12 }),
  infinite_stacking: p('buff', { value: 10, multiplier: 5, radius: 9999 }),
  camouflage: p('attack_enhance'),
  camouflage_up: p('attack_enhance'),
  heavy_missile: p('multi_shot', { count: 3, radius: 30 }),
  giantify: p('percent_hp', { value: 0.4, multiplier: 5, radius: 9999 }),
  seven_philosophy: p('attack_enhance', { kind: 'magic' }),
  circle_up: p('attack_enhance'),
  seven_magic_circle: p('area', { multiplier: 5, radius: 9999, kind: 'magic' }),
  elemental_meteor: p('area', { multiplier: 7, radius: 9999, kind: 'magic' }),
};

/** R/SR 默认契约：一星为攻击增强，三星觉醒为指定类型范围技 */
function factionSkillParams(skill: SkillDef, rarity: UnitConfig['rarity']): SkillParams {
  if (skill.trigger === 'attack' || skill.trigger === 'passive') {
    return p('attack_enhance', { kind: rarity === 'SR' ? 'magic' : 'physical' });
  }
  return p(skill.trigger === 'ultimate' ? 'ultimate_area' : 'area', {
    multiplier: rarity === 'SR' ? 3 : 2.2,
    radius: skill.trigger === 'ultimate' ? 9999 : 90,
    kind: rarity === 'SR' ? 'magic' : 'physical',
  });
}

/** 把显式参数贴回技能定义，供引擎消费
 *  v4.7：合并 master 提取的 TD 字段覆盖（cadence/shape/selector/maxTargets/cap 等）
 *  合并顺序：默认契约 < SKILL_PARAMS < TD 覆盖（TD 字段最终生效）
 */
export function attachSkillParams(units: UnitConfig[]): UnitConfig[] {
  for (const u of units) {
    for (const s of u.skills) {
      const base = SKILL_PARAMS[s.id] ?? factionSkillParams(s, u.rarity);
      const td = TD_SKILL_FIELDS[s.id];
      s.params = td ? { ...base, ...td } : base;
    }
  }
  return units;
}

attachSkillParams([...ALL_CORE_UNITS, ...ALL_FACTION_RSRS]);
