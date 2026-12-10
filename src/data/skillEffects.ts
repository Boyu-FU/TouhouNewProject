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
  // ---- SSR（同步 master game_data.json 显式 params）----
  dream_seal: p('splash_hit', { kind: 'magic', multiplier: 0.8, radius: 70, count: 3, chance: 0.3, shape: 'circle', maxTargets: 3, selector: 'front' }), // 博丽灵梦 · 梦想封印
  fantasy_seal: p('empower', { multiplier: 0.5 }), // 博丽灵梦 · 幻想封印
  divergence_barrier: p('barrier', { duration: 8 }), // 博丽灵梦 · 异变结界
  dream_born: p('percent_hp', { value: 0.35 }), // 博丽灵梦 · 梦想天生

  // ---- N 杂卡 ----
  money_grab: p('money_chance', { chance: 0.1, perStack: 0.04, value: 5, perLevel: 3 }),
  chain_lightning: p('chain', { count: 1, multiplier: 0.9 }),
  multi_shot: p('multi_shot', { count: 1 }),
  arcane_bomb: p('area', { multiplier: 2, radius: 45, perStack: 0.3, duration: 4 }),
  poison_breath: p('dot', {
    channel: 'poison' as DotChannel, dps: 18, perStack: 1, duration: 4,
    slow: 0.05, slowPerStack: 0.025,
  }),

  knife_barrage: p('splash_hit', { kind: 'physical', multiplier: 0.8, radius: 70, count: 3, shape: 'line', maxTargets: 3, selector: 'front' }), // 十六夜咲夜 · 飞刀弹幕
  mana_on_kill: p('mana', { value: 12 }), // 十六夜咲夜 · 击杀回蓝
  local_the_world: p('stun', { duration: 2, radius: 90, multiplier: 3, kind: 'magic' }), // 十六夜咲夜 · 局部The World
  global_the_world: p('stun', { duration: 3, radius: 9999, multiplier: 4, kind: 'magic' }), // 十六夜咲夜 · 全屏The World
  ghost_sword: p('multi_shot', { count: 1 }), // 魂魄妖梦 · 幽灵剑
  permanent_atk: p('buff', { value: 0.05, duration: 8 }), // 魂魄妖梦 · 击杀叠攻
  half_buddy: p('summon', { count: 1, radius: 150, duration: 12 }), // 魂魄妖梦 · 半灵分身
  execute_reset: p('cd_reduce', { value: 1 }), // 魂魄妖梦 · 斩杀刷新
  seal_eye: p('armor_shred', { value: 0.4 }), // 铃仙·优昙华院·因幡 · 幻视之眼
  mana_on_kill_r: p('mana', { value: 12 }), // 铃仙·优昙华院·因幡 · 击杀回蓝
  phantom_split: p('summon', { count: 1, radius: 180, duration: 12 }), // 铃仙·优昙华院·因幡 · 幻影分裂
  bounce_full: p('chain', { count: 3, multiplier: 0.9 }), // 铃仙·优昙华院·因幡 · 月面跳弹
  miracle_shot: p('money_chance', { chance: 0.12, value: 8, capPerWave: 45 }), // 东风谷早苗 · 奇迹之弹
  money_burst: p('gold', { value: 20, perLevel: 5, multiplier: 3, radius: 120, capPerWave: 45 }), // 东风谷早苗 · 击杀爆币
  team_miracle: p('buff', { value: 0.2 }), // 东风谷早苗 · 全队奇迹
  gold_as_damage: p('gold_damage', { value: 0.06, kind: 'magic' }), // 东风谷早苗 · 金钱即力量
  fast_gust: p('splash_hit', { kind: 'physical', multiplier: 0.8, radius: 70, count: 3, shape: 'line', maxTargets: 3, selector: 'front' }), // 射命丸文 · 疾风之箭
  tornado_stacks: p('slow', { value: 0.85, duration: 2 }), // 射命丸文 · 击杀叠龙卷
  push_back_wind: p('knockback', { value: 40, radius: 9999, multiplier: 2.5, slow: 0.5, duration: 2 }), // 射命丸文 · 龙卷风吹飞
  multiplied_bullet: p('multi_shot', { count: 3, radius: 9999, multiplier: 1.5 }), // 射命丸文 · 八咫乌核融
  laser_straight: p('pierce', { count: 3 }), // 雾雨魔理沙 · 贯通激光
  atk_on_kill: p('buff', { value: 0.05, duration: 8 }), // 雾雨魔理沙 · 击杀加攻
  wide_laser: p('passive'), // 雾雨魔理沙 · 激光倍宽
  orbiting_balls: p('summon', { count: 4, radius: 165, duration: 12, multiplier: 2 }), // 雾雨魔理沙 · 环绕魔导球
  doll_shot: p('multi_shot', { count: 1 }), // 爱丽丝·玛格特罗依德 · 人偶齐射
  summon_on_kill: p('summon', { count: 1, radius: 175, duration: 12 }), // 爱丽丝·玛格特罗依德 · 击杀召唤
  doll_army: p('summon', { count: 2, radius: 175, duration: 12 }), // 爱丽丝·玛格特罗依德 · 人偶军团
  infinite_stacking: p('buff', { value: 10, multiplier: 5, radius: 9999 }), // 爱丽丝·玛格特罗依德 · 仙人羽化
  camouflage: p('atk_aura', { value: 0.2 }), // 河城荷取 · 光学迷彩
  camouflage_up: p('buff', { value: 0.08, duration: 8 }), // 河城荷取 · 击杀升级迷彩
  heavy_missile: p('multi_shot', { count: 3, radius: 30 }), // 河城荷取 · 追踪重型导弹
  giantify: p('percent_hp', { value: 0.4, multiplier: 5, radius: 9999 }), // 河城荷取 · 万宝槌·全员巨化
  seven_philosophy: p('extra_shot', { kind: 'magic', multiplier: 1.2 }), // 帕秋莉·诺蕾姬 · 七曜魔法
  circle_up: p('spell_aura', { value: 0.05 }), // 帕秋莉·诺蕾姬 · 击杀强化法阵
  seven_magic_circle: p('area', { multiplier: 5, radius: 9999, kind: 'magic', shape: 'circle', maxTargets: 3, selector: 'front' }), // 帕秋莉·诺蕾姬 · 七曜大魔法阵
  elemental_meteor: p('area', { multiplier: 7, radius: 9999, kind: 'magic', shape: 'circle', maxTargets: 3, selector: 'front' }), // 帕秋莉·诺蕾姬 · 元素流星雨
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
