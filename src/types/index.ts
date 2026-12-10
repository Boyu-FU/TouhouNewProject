// ============================================================
// 全局类型定义 —— 所有游戏逻辑的共享契约
// ============================================================

export type Rarity = 'N_STACK' | 'N_UPGRADE' | 'R' | 'SR' | 'SSR';

/** 十大势力 + 中立隙间之里 */
export type FactionId =
  | 'koumakyou'    // 红魔乡
  | 'youyoumu'     // 妖妖梦
  | 'eiyashou'     // 永夜抄
  | 'fuujinroku'   // 风神录
  | 'chireiden'    // 地灵殿
  | 'seirensen'    // 星莲船
  | 'shinreibyou'  // 神灵庙
  | 'kishinjou'    // 辉针城
  | 'kanjuden'     // 绀珠传
  | 'sukima_neutral'; // 中立（隙间之里）

/** 势力中文名映射 */
export const FACTION_NAMES: Record<FactionId, string> = {
  koumakyou: '红魔乡',
  youyoumu: '妖妖梦',
  eiyashou: '永夜抄',
  fuujinroku: '风神录',
  chireiden: '地灵殿',
  seirensen: '星莲船',
  shinreibyou: '神灵庙',
  kishinjou: '辉针城',
  kanjuden: '绀珠传',
  sukima_neutral: '隙间之里',
};

/** 技能触发类型 */
export type SkillTrigger =
  | 'passive'      // 被动常驻
  | 'attack'       // 普攻触发
  | 'auto'         // 定时自动释放
  | 'onKill'       // 击杀触发
  | 'onHit'        // 被命中触发
  | 'ultimate';    // 满蓝手动大招

export type SkillEffect =
  | 'attack_enhance' | 'chain' | 'multi_shot' | 'money_chance' | 'dot'
  | 'slow' | 'stun' | 'armor_shred' | 'pierce' | 'splash' | 'summon'
  | 'mana' | 'gold' | 'gold_damage' | 'percent_hp' | 'knockback'
  | 'area' | 'ultimate_area' | 'barrier' | 'buff' | 'passive'
  // v4.1 拆分的新 effect（master 84 个 attack_enhance 拆分产物）
  | 'splash_hit' | 'extra_shot' | 'empower' | 'atk_aura' | 'spell_aura'
  | 'speed_aura' | 'global_slow' | 'cd_reduce' | 'mr_shred' | 'execute';

/** v4.2 TD 命中形状（master td-skill-system.md 对齐） */
export type SkillShape = 'single' | 'circle' | 'fan' | 'line' | 'ring' | 'chain';
/** v4.2 TD 索敌策略 */
export type SkillSelector =
  | 'target' | 'nearest' | 'front' | 'strongest' | 'lowestHp' | 'densest' | 'slowed';

export interface SkillParams {
  /** 引擎唯一消费的效果类型，不从 description 文本推导 */
  effect: SkillEffect;
  kind?: 'physical' | 'magic' | 'true';
  multiplier?: number;
  radius?: number;
  chance?: number;
  /** 百分比 / 概率 / 基础数值的通用参数 */
  value?: number;
  perStack?: number;
  perLevel?: number;
  duration?: number;
  dps?: number;
  count?: number;
  channel?: DotChannel;
  slow?: number;
  slowPerStack?: number;
  // ---- v4.2 TD 字段（master td-skill-system.md） ----
  /** 每第 N 次普攻触发；1=每次 */
  cadence?: number;
  /** 命中形状 */
  shape?: SkillShape;
  /** 索敌策略 */
  selector?: SkillSelector;
  /** 形状内最多命中数 */
  maxTargets?: number;
  /** 该技能每波收益上限（金币类） */
  capPerWave?: number;
  /** 对精英/Boss 额外倍率 */
  bonusVsBoss?: number;
  /** 对低血目标（≤35%）额外倍率 */
  bonusLowHp?: number;
  /** 独立 CD（秒） */
  cooldown?: number;
  /** 扇形夹角（度） */
  angle?: number;
  /** 覆盖单位索敌偏好 */
  priority?: SkillSelector;
  /** 本次普攻被技能替代 */
  replaceAttack?: boolean;
}

export interface SkillDef {
  id: string;
  name: string;
  trigger: SkillTrigger;
  /** 解锁条件：N_UPGRADE/SSR 需达到的等级，R/SR 保持 1/3 星 */
  unlockLevel?: number;
  description: string;
  /** 显式效果参数（引擎层消费） */
  params?: SkillParams;
}

/** 静态卡牌配置（商店、合成、初始源） */
export interface UnitConfig {
  id: string;
  name: string;
  rarity: Rarity;
  faction: FactionId;
  /** 基础价格（金币） */
  basePrice: number;
  /** 基础攻击 */
  baseAttack: number;
  /** 射程（像素） */
  range: number;
  /** 攻速（每秒攻击次数） */
  attackSpeed: number;
  /** 技能列表 */
  skills: SkillDef[];
  /** SSR/N_UPGRADE 的等级上限，默认 3 星 */
  maxLevel?: number;
  /** N_STACK 叠层上限 */
  maxStack?: number;
  /** 描述 */
  desc: string;
}

/** 场上/背包里的实例化单位 */
export interface DeployedUnit {
  instanceId: string;
  config: UnitConfig;
  /** R/SR 当前星级 1-3；N_UPGRADE/SSR 当前击杀等级 1-maxLevel；N_STACK 当前层数 1-maxStack */
  level: number;
  /** 所属网格索引；-1 表示在背包 */
  gridIndex: number;
  /** 当前层数（N_STACK 专用） */
  stacks?: number;
  /** 当前击杀数（N_UPGRADE/SSR 专用） */
  kills?: number;
  /** 击杀升级阈值（累计到下一级所需击杀） */
  nextLevelAt?: number;
  /** 当前蓝量 */
  mp?: number;
  /** 最大蓝量 */
  maxMp?: number;
  /** 施法叠加的额外攻击系数（神灵庙羁绊 / 仙人羽化） */
  spellStacks?: number;
  /** 永久叠加的攻击加成（击杀成长类自机） */
  bonusAttack?: number;
  /** 满蓝大招：自动释放或保留手动释放 */
  ultimateMode?: 'auto' | 'hold';
  /** 索敌优先级：最前 / 最强 / 最低血比例 */
  targetPriority?: 'front' | 'strongest' | 'lowestHp';
}

/** 3×3 网格状态 */
export interface GridCell {
  index: number;        // 0-8
  unlocked: boolean;   // 四角默认锁；1,3,5,7,4 默认开
  unlockCost?: number;  // 四角解封价格
  unit: DeployedUnit | null;
  /** 是否已激活封印（Boss 震碎标记） */
  sealBroken?: boolean;
  /** Boss 龙威封印到期时刻（引擎 elapsed 秒），期间塔与召唤物停攻 */
  sealedUntil?: number;
}

/** 敌人类型 */
export interface EnemyConfig {
  id: string;
  name: string;
  baseHp: number;
  baseArmor: number;
  /** 独立法抗（0-1），不用护甲假扮双抗 */
  baseMagicResist?: number;
  baseSpeed: number;   // 每秒像素
  goldReward: number;
  isBoss?: boolean;
  color: string;
  size: number;
}

export interface WaveEntry {
  wave: number;
  enemies: { configId: string; count: number; interval: number }[];
  bossConfigId?: string;
}

export type DotChannel = 'burn' | 'poison' | 'bleed';

export interface DotSource {
  sourceId: string;
  /** 施加时快照的每秒伤害，不再吃每帧增伤 */
  dps: number;
  time: number;
}

export interface EnemyInstance {
  id: string;
  config: EnemyConfig;
  /** 当前血量 */
  hp: number;
  maxHp: number;
  armor: number;
  /** 独立法抗，独立于护甲 */
  magicResist: number;
  /** 减法抗（百分点，上限 25） */
  magicResistShred: number;
  speed: number;
  /** 当前路径进度 0-1 */
  progress: number;
  /** 当前位置 x */
  x: number;
  y: number;
  /** 减速系数（<1 即减速），到期自动恢复 1 */
  slowFactor: number;
  /** 减速剩余秒 */
  slowTime: number;
  /** 燃烧/毒/流血三通道，每通道最多保留伤害最高的两份 */
  dots: Record<DotChannel, DotSource[]>;
  /** DOT 统一 0.5 秒结算累加器 */
  dotTickAcc: number;
  /** 锁定状态剩余秒 */
  stunTime: number;
  /** 硬控结束后的免疫剩余秒 */
  stunImmuneTime: number;
  /** 最近一次击退的游戏内时间（同一目标 4 秒最多一次） */
  lastKnockbackAt: number;
  /** 被削减的护甲（由削抗/减防技能施加） */
  armorShred: number;
  /** 最终伤害来源（用于归属击杀与个人收益） */
  lastHitBy?: string;
  /** 是否已结算过击杀奖励 */
  rewarded?: boolean;
}

export interface Projectile {
  id: string;
  x: number;
  y: number;
  targetId: string | null;
  vx: number;
  vy: number;
  damage: number;
  speed: number;
  color: string;
  owner: string;
  piercing: number;  // 剩余穿透次数
  splash: number;    // 溅射半径
  alive: boolean;
  /** 弹道携带的技能效果，命中时由引擎结算 */
  meta?: {
    crit?: boolean;
    execute?: boolean;
    damageKind?: 'physical' | 'magic' | 'true';
    /** 一次攻击/技能的事件 ID，防止多弹连锁重复计数 */
    eventId?: string;
    skillId?: string;
    dotChannel?: DotChannel;
    dotDps?: number;
    dotSeconds?: number;
    slowFactor?: number;
    slowSeconds?: number;
    stunTime?: number;
    moneyChance?: number;
    moneyAmount?: number;
    chain?: number;
    nextAttackDouble?: boolean;
  };
}

/** 召唤物：不占建造位、不挡路、不参与羁绊，绑定主人快照 */
export interface SummonInstance {
  id: string;
  ownerId: string;
  x: number;
  y: number;
  damage: number;
  range: number;
  interval: number;
  cooldown: number;
  ttl: number;
}

/** 羁绊阶段 */
export type SynergyTier = 0 | 3 | 4 | 6 | 7;

export interface FactionSynergy {
  faction: FactionId;
  tier3Bonus: string;
  tier4Bonus: string;
  tier6Bonus: string;
  tier7Ultimate?: string;
}

/** 运行时游戏状态快照（供 UI 消费） */
export interface GameSnapshot {
  wave: number;
  totalWaves: number;
  gold: number;
  monstersAlive: number;
  maxMonsters: number;
  difficulty: Difficulty;
  /** 最后一波出完后清场中：必须杀光场上怪才通关 */
  waveClearing: boolean;
  countdown: number;
  bagUnlocked: number;
  bagMax: number;
  bagItems: DeployedUnit[];
  board: (DeployedUnit | null)[];
  boardUnlocked: boolean[];
  synergies: Record<FactionId, number>;  // 各势力已达成星级
  gameOver: boolean;
  paused: boolean;
  speed: 1 | 2;
  upgradeLockedForever: boolean;
}

export const SHOP_UPGRADE_COST = [0, 300, 600, 1000, 1500];
export const SHOP_REFRESH_COST = 50;
export const BAG_EXPAND_COSTS = [0, 0, 3000, 6000]; // 第 n 格的解锁价格（n 从 0 开始）
export const SEAL_UNLOCK_COSTS = [1500, 3000, 5000, 8000];
/**
 * v4.7 环形跑道：场上怪物总数达到该阈值即判负（不再有"漏怪"概念）。
 * 四档难度共用 cap=40；保留旧名别名，避免破坏历史调用方。
 */
export const LOSE_MONSTER_CAP = 40;
export const MAX_MONSTERS_ALIVE = LOSE_MONSTER_CAP;
export const GRID_SIZE = 9;
export const CORE_INDEX = 4;
/** 固定逻辑世界（竖屏 3:4）：射程/速度/AOE/碰撞均在此坐标系计算。
 *  手机竖屏版采用纵向跑道，世界高大于宽，战场铺满屏幕而非横向条带。 */
export const WORLD_WIDTH = 360;
export const WORLD_HEIGHT = 480;

// ============================================================
// v4.7 难度档位（master DIFFICULTIES 对齐）
// gap = 出怪队列清空后到下一波的固定间隔（秒）；cap = 判负阈值
// ============================================================
export type Difficulty = 'easy' | 'normal' | 'hard' | 'expert';

export interface DifficultyConfig {
  key: Difficulty;
  name: string;
  gap: number;
  cap: number;
  /** 展示给玩家的通关率（master 30 组种子实测） */
  clearRate: string;
}

export const DIFFICULTIES: Record<Difficulty, DifficultyConfig> = {
  easy:   { key: 'easy',   name: '轻松', gap: 12, cap: 40, clearRate: '100%' },
  normal: { key: 'normal', name: '普通', gap: 9,  cap: 40, clearRate: '93%' },
  hard:   { key: 'hard',   name: '困难', gap: 7,  cap: 40, clearRate: '80%' },
  expert: { key: 'expert', name: '极限', gap: 5,  cap: 40, clearRate: '47%' },
};

export const DEFAULT_DIFFICULTY: Difficulty = 'normal';
