// ============================================================
// synergies.ts —— 十大势力羁绊描述与阶段数值
// ============================================================
import type { FactionId, FactionSynergy } from '@/types';

export const SYNERGY_CONFIGS: Record<FactionId, FactionSynergy> = {
  koumakyou: {
    faction: 'koumakyou',
    tier3Bonus: '全队暴击率 +15%，暴击伤害 +40%',
    tier4Bonus: '全队暴击率 +30%，暴击伤害 +90%',
    tier6Bonus: '全队暴击率 +50%，暴击伤害 +180%',
    tier7Ultimate: '绯红夜宴·无限连击：全队暴击率锁定100%，每次暴击30%概率重置所有技能并追加普攻',
  },
  youyoumu: {
    faction: 'youyoumu',
    tier3Bonus: '幽冥回蓝：全队每秒自动回蓝 +5',
    tier4Bonus: '幽冥回蓝：全队每秒自动回蓝 +12',
    tier6Bonus: '幽冥回蓝：全队每秒自动回蓝 +25，施法后全队增伤25%',
    tier7Ultimate: '反魂蝶·无消耗超载：全队技能蓝耗清零，每1.5秒自动连发主动大招+全屏灵魂追踪弹',
  },
  eiyashou: {
    faction: 'eiyashou',
    tier3Bonus: '全队攻击削减敌人25%双抗，DOT频率+50%',
    tier4Bonus: '削抗45%，DOT伤害+120%',
    tier6Bonus: '削抗70%，DOT伤害+250%',
    tier7Ultimate: '蓬莱永夜·时间停滞：每6秒触发3秒全局时停，期间伤害转化为真实伤害',
  },
  fuujinroku: {
    faction: 'fuujinroku',
    tier3Bonus: '全队基础攻击 +25%，每波额外获信仰金币',
    tier4Bonus: '全队基础攻击 +55%',
    tier6Bonus: '全队基础攻击 +120%',
    tier7Ultimate: '神明降临·金钱即力量：每持有100金币使全队最终伤害+10%（无上限）',
  },
  chireiden: {
    faction: 'chireiden',
    tier3Bonus: '地热攻速：全队攻速 +30%，普攻附带溅射',
    tier4Bonus: '地热攻速：全队攻速 +70%',
    tier6Bonus: '地热攻速：全队攻速 +150%',
    tier7Ultimate: '八咫乌核融·弹道倍增：全队普攻与技能弹道数量×3倍发射并引发地核爆炸',
  },
  seirensen: {
    faction: 'seirensen',
    tier3Bonus: '全队最终伤害 +20%，每累计30次攻击触发飞仓清杂',
    tier4Bonus: '全队最终伤害 +45%',
    tier6Bonus: '全队最终伤害 +100%',
    tier7Ultimate: '圣辇船·全图天罚：飞仓冲击波变常驻领域，怪物每秒承受全队200%攻击力雷击',
  },
  shinreibyou: {
    faction: 'shinreibyou',
    tier3Bonus: '友军每次施法全队叠攻+3%（上限30层）',
    tier4Bonus: '每次施法全队叠攻+6%',
    tier6Bonus: '每次施法全队叠攻+12%',
    tier7Ultimate: '仙人羽化·无限叠层：移除叠层上限，每次施法同时叠加暴击率、暴伤、攻速',
  },
  kishinjou: {
    faction: 'kishinjou',
    tier3Bonus: '对Boss/精英最终伤害 +40%',
    tier4Bonus: '对Boss/精英最终伤害 +90%',
    tier6Bonus: '对Boss/精英最终伤害 +200%',
    tier7Ultimate: '万宝槌许愿·全员巨化：每波开始怪物血量先削40%，所有攻击附带5%粉碎伤害',
  },
  kanjuden: {
    faction: 'kanjuden',
    tier3Bonus: '纯粹斩杀：斩杀线 12% 最大HP',
    tier4Bonus: '纯粹斩杀：斩杀线 20% 最大HP',
    tier6Bonus: '纯粹斩杀：斩杀线 32% 最大HP',
    tier7Ultimate: '纯粹化·绝对死线：斩杀线50%，Boss在25%血量触发终结秒杀',
  },
  sukima_neutral: {
    faction: 'sukima_neutral',
    tier3Bonus: '1成员：场上最高3星势力羁绊计数+1',
    tier4Bonus: '2成员：场上所有已激活势力羁绊计数全部+1（上限6）',
    tier6Bonus: '3成员：全队所有属性额外提升 +60%',
  },
};

/** 根据达成的羁绊数量返回 tier 标识 */
export function getSynergyTier(count: number): 0 | 3 | 4 | 6 | 7 {
  if (count >= 7) return 7;
  if (count >= 6) return 6;
  if (count >= 4) return 4;
  if (count >= 3) return 3;
  return 0;
}
