// ============================================================
// coreUnits.ts —— SSR灵梦 + 5张 N-杂卡 + 9张 N-可升级自机
// ============================================================
import type { UnitConfig } from '@/types';

/** 唯一 SSR：博丽灵梦（开局免费部署于正中央阵眼） */
export const SSR_REIMU: UnitConfig = {
  id: 'ssr_reimu',
  name: '博丽灵梦',
  rarity: 'SSR',
  faction: 'sukima_neutral',
  basePrice: 0, // 开局赠送
  baseAttack: 80,
  range: 180,
  attackSpeed: 1.2,
  maxLevel: 15,
  skills: [
    // 击杀 Lv.3 解锁
    { id: 'dream_seal', name: '梦想封印', trigger: 'attack', unlockLevel: 3, description: '攻击有30%概率触发追踪弹幕' },
    // Lv.6 解锁
    { id: 'fantasy_seal', name: '幻想封印', trigger: 'onKill', unlockLevel: 6, description: '击杀后重置普攻间隔+下一次攻击伤害翻倍' },
    // Lv.10 解锁
    { id: 'divergence_barrier', name: '异变结界', trigger: 'auto', unlockLevel: 10, description: '每12秒展开结界，8秒内全队攻速+50%' },
    // Lv.15 终极
    { id: 'dream_born', name: '梦想天生', trigger: 'ultimate', unlockLevel: 15, description: '满蓝大招：全屏发射梦想天生弹幕，清除跑道所有敌人35%血量' },
  ],
  desc: '博丽神社的巫女，中立势力的唯一认证者。',
};

// ---------- 5 张 N-杂卡（上限 10 层叠层） ----------
export const N_STACK_UNITS: UnitConfig[] = [
  {
    id: 'n_mao_yu_tan_ling',
    name: '毛玉·贪婪灵',
    rarity: 'N_STACK',
    faction: 'sukima_neutral',
    basePrice: 100,
    baseAttack: 18,
    range: 120,
    attackSpeed: 1.0,
    maxStack: 10,
    skills: [
      { id: 'money_grab', name: '金钱掠夺', trigger: 'onHit', description: '攻击命中有 10%+层数*4% 概率掠夺金币' },
    ],
    desc: '毛茸茸的贪财小毛玉，越叠越有钱。',
  },
  {
    id: 'n_fairy_arc',
    name: '妖精·连锁电弧',
    rarity: 'N_STACK',
    faction: 'sukima_neutral',
    basePrice: 100,
    baseAttack: 22,
    range: 130,
    attackSpeed: 0.9,
    maxStack: 10,
    skills: [
      { id: 'chain_lightning', name: '连锁电弧', trigger: 'attack', description: '闪电球在敌人之间弹射 1+floor(层数/2) 次，每次衰减10%' },
    ],
    desc: '会放电的小妖精。',
  },
  {
    id: 'n_devil_volley',
    name: '小恶魔·齐射阵列',
    rarity: 'N_STACK',
    faction: 'sukima_neutral',
    basePrice: 100,
    baseAttack: 16,
    range: 140,
    attackSpeed: 0.8,
    maxStack: 10,
    skills: [
      { id: 'multi_shot', name: '多重齐射', trigger: 'attack', description: '同时攻击射程内 1+floor(层数/2) 个不同目标' },
    ],
    desc: '小恶魔们一齐开火。',
  },
  {
    id: 'n_book_bomb',
    name: '魔法书·奥术轰炸',
    rarity: 'N_STACK',
    faction: 'sukima_neutral',
    basePrice: 100,
    baseAttack: 25,
    range: 150,
    attackSpeed: 0.7,
    maxStack: 10,
    skills: [
      { id: 'arcane_bomb', name: '奥术轰炸', trigger: 'auto', description: '每 4.0-层数*0.2 秒引爆法术范围伤害' },
    ],
    desc: '一本会爆炸的魔法书。',
  },
  {
    id: 'n_fairy_poison',
    name: '大妖精·剧毒微风',
    rarity: 'N_STACK',
    faction: 'sukima_neutral',
    basePrice: 100,
    baseAttack: 15,
    range: 115,
    attackSpeed: 1.1,
    maxStack: 10,
    skills: [
      { id: 'poison_breath', name: '剧毒微风', trigger: 'attack', description: '附加毒素DOT（层数*18/秒，4秒）与减速5%+层数*2.5%' },
    ],
    desc: '毒性十足的大妖精。',
  },
];

// ---------- 9 张 N-可升级卡（买一锁全） ----------
export const N_UPGRADE_UNITS: UnitConfig[] = [
  {
    id: 'n_sakuya',
    name: '十六夜咲夜',
    rarity: 'N_UPGRADE',
    faction: 'koumakyou',
    basePrice: 450,
    baseAttack: 35,
    range: 160,
    attackSpeed: 1.5,
    maxLevel: 10,
    skills: [
      { id: 'knife_barrage', name: '飞刀弹幕', trigger: 'attack', unlockLevel: 1, description: '高频飞刀攻击' },
      { id: 'mana_on_kill', name: '击杀回蓝', trigger: 'onKill', unlockLevel: 3, description: '击杀回大量蓝量' },
      { id: 'local_the_world', name: '局部The World', trigger: 'auto', unlockLevel: 6, description: '定时对范围内敌人时停2秒' },
      { id: 'global_the_world', name: '全屏The World', trigger: 'ultimate', unlockLevel: 10, description: '大招：全屏时停3秒，期间所有敌人受到暴击' },
    ],
    desc: '红魔乡的人类女仆长，操控时间。',
  },
  {
    id: 'n_youmu',
    name: '魂魄妖梦',
    rarity: 'N_UPGRADE',
    faction: 'youyoumu',
    basePrice: 350,
    baseAttack: 40,
    range: 150,
    attackSpeed: 1.2,
    maxLevel: 10,
    skills: [
      { id: 'ghost_sword', name: '幽灵剑', trigger: 'attack', unlockLevel: 1, description: '半灵协同攻击' },
      { id: 'permanent_atk', name: '击杀叠攻', trigger: 'onKill', unlockLevel: 3, description: '每次击杀永久+攻击' },
      { id: 'half_buddy', name: '半灵分身', trigger: 'auto', unlockLevel: 6, description: '定时召唤半灵分身协同' },
      { id: 'execute_reset', name: '斩杀刷新', trigger: 'onKill', unlockLevel: 10, description: '斩杀低血量敌人时刷新全部技能CD' },
    ],
    desc: '白玉楼的半人半灵。',
  },
  {
    id: 'n_reisen',
    name: '铃仙·优昙华院·因幡',
    rarity: 'N_UPGRADE',
    faction: 'eiyashou',
    basePrice: 350,
    baseAttack: 30,
    range: 180,
    attackSpeed: 1.3,
    maxLevel: 10,
    skills: [
      { id: 'seal_eye', name: '幻视之眼', trigger: 'attack', unlockLevel: 1, description: '攻击附带减防' },
      { id: 'mana_on_kill_r', name: '击杀回蓝', trigger: 'onKill', unlockLevel: 3, description: '击杀回蓝' },
      { id: 'phantom_split', name: '幻影分裂', trigger: 'auto', unlockLevel: 6, description: '定时分裂出幻影协同' },
      { id: 'bounce_full', name: '月面跳弹', trigger: 'ultimate', unlockLevel: 10, description: '全屏弹射大招' },
    ],
    desc: '永夜抄的月之兔。',
  },
  {
    id: 'n_sanae',
    name: '东风谷早苗',
    rarity: 'N_UPGRADE',
    faction: 'fuujinroku',
    basePrice: 300,
    baseAttack: 28,
    range: 170,
    attackSpeed: 1.1,
    maxLevel: 10,
    skills: [
      { id: 'miracle_shot', name: '奇迹之弹', trigger: 'attack', unlockLevel: 1, description: '攻击有概率爆金币' },
      { id: 'money_burst', name: '击杀爆币', trigger: 'onKill', unlockLevel: 3, description: '击杀掉落大量金币' },
      { id: 'team_miracle', name: '全队奇迹', trigger: 'auto', unlockLevel: 6, description: '全队攻击增益光环' },
      { id: 'gold_as_damage', name: '金钱即力量', trigger: 'ultimate', unlockLevel: 10, description: '大招：金币转化为全屏伤害' },
    ],
    desc: '风神录的现人神。',
  },
  {
    id: 'n_aya',
    name: '射命丸文',
    rarity: 'N_UPGRADE',
    faction: 'chireiden',
    basePrice: 350,
    baseAttack: 25,
    range: 190,
    attackSpeed: 2.2,
    maxLevel: 10,
    skills: [
      { id: 'fast_gust', name: '疾风之箭', trigger: 'attack', unlockLevel: 1, description: '极高攻速' },
      { id: 'tornado_stacks', name: '击杀叠龙卷', trigger: 'onKill', unlockLevel: 3, description: '每次击杀叠加龙卷层数' },
      { id: 'push_back_wind', name: '龙卷风吹飞', trigger: 'auto', unlockLevel: 6, description: '定时全屏龙卷风吹飞减速' },
      { id: 'multiplied_bullet', name: '八咫乌核融', trigger: 'ultimate', unlockLevel: 10, description: '大招：弹道×3 倍增' },
    ],
    desc: '地灵殿的天狗记者。',
  },
  {
    id: 'n_marisa',
    name: '雾雨魔理沙',
    rarity: 'N_UPGRADE',
    faction: 'seirensen',
    basePrice: 400,
    baseAttack: 42,
    range: 165,
    attackSpeed: 1.0,
    maxLevel: 10,
    skills: [
      { id: 'laser_straight', name: '贯通激光', trigger: 'attack', unlockLevel: 1, description: '激光穿透直线敌人' },
      { id: 'atk_on_kill', name: '击杀加攻', trigger: 'onKill', unlockLevel: 3, description: '每次击杀永久加攻击' },
      { id: 'wide_laser', name: '激光倍宽', trigger: 'passive', unlockLevel: 6, description: '激光宽度翻倍，可同时覆盖更多目标' },
      { id: 'orbiting_balls', name: '环绕魔导球', trigger: 'ultimate', unlockLevel: 10, description: '大招：召唤8个魔导球环绕清场' },
    ],
    desc: '星莲船的魔法使。',
  },
  {
    id: 'n_alice',
    name: '爱丽丝·玛格特罗依德',
    rarity: 'N_UPGRADE',
    faction: 'shinreibyou',
    basePrice: 400,
    baseAttack: 32,
    range: 175,
    attackSpeed: 1.2,
    maxLevel: 10,
    skills: [
      { id: 'doll_shot', name: '人偶齐射', trigger: 'attack', unlockLevel: 1, description: '自动人偶协同攻击' },
      { id: 'summon_on_kill', name: '击杀召唤', trigger: 'onKill', unlockLevel: 3, description: '击杀临时召唤自律人偶' },
      { id: 'doll_army', name: '人偶军团', trigger: 'auto', unlockLevel: 6, description: '定时召唤大量人偶协同齐射' },
      { id: 'infinite_stacking', name: '仙人羽化', trigger: 'ultimate', unlockLevel: 10, description: '大招：移除叠层上限，施法同时叠加属性' },
    ],
    desc: '神灵庙的人偶师。',
  },
  {
    id: 'n_hatori',
    name: '河城荷取',
    rarity: 'N_UPGRADE',
    faction: 'kishinjou',
    basePrice: 350,
    baseAttack: 30,
    range: 185,
    attackSpeed: 1.1,
    maxLevel: 10,
    skills: [
      { id: 'camouflage', name: '光学迷彩', trigger: 'passive', unlockLevel: 1, description: '提升基础攻击和攻速' },
      { id: 'camouflage_up', name: '击杀升级迷彩', trigger: 'onKill', unlockLevel: 3, description: '每次击杀进一步强化迷彩' },
      { id: 'heavy_missile', name: '追踪重型导弹', trigger: 'auto', unlockLevel: 6, description: '定时发射多枚追踪导弹齐射' },
      { id: 'giantify', name: '万宝槌·全员巨化', trigger: 'ultimate', unlockLevel: 10, description: '大招：所有敌人血量先削40%，附加5%粉碎伤害' },
    ],
    desc: '辉针城的河童工程师。',
  },
  {
    id: 'n_patchouli',
    name: '帕秋莉·诺蕾姬',
    rarity: 'N_UPGRADE',
    faction: 'kanjuden',
    basePrice: 500,
    baseAttack: 45,
    range: 200,
    attackSpeed: 0.8,
    maxLevel: 10,
    skills: [
      { id: 'seven_philosophy', name: '七曜魔法', trigger: 'attack', unlockLevel: 1, description: '七曜元素循环攻击' },
      { id: 'circle_up', name: '击杀强化法阵', trigger: 'onKill', unlockLevel: 3, description: '击杀提升法阵强度' },
      { id: 'seven_magic_circle', name: '七曜大魔法阵', trigger: 'auto', unlockLevel: 6, description: '全屏七曜法阵持续伤害' },
      { id: 'elemental_meteor', name: '元素流星雨', trigger: 'ultimate', unlockLevel: 10, description: '大招：全屏七曜流星雨' },
    ],
    desc: '绀珠传的知识与元素的魔女。',
  },
];

export const ALL_CORE_UNITS: UnitConfig[] = [
  SSR_REIMU,
  ...N_STACK_UNITS,
  ...N_UPGRADE_UNITS,
];

/** 可在商店刷新的池（N_UPGRADE 买一锁全后会被移除） */
export const SHOP_POOL_CORE_NS: UnitConfig[] = [...N_STACK_UNITS, ...N_UPGRADE_UNITS];
