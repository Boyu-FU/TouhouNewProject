// ============================================================
// TowerEntity.ts —— 防御塔实体（索敌、攻速、蓝量、击杀进化）
// 纯 TS，严禁 DOM/React/Canvas API
// ============================================================
import { WORLD_WIDTH, WORLD_HEIGHT } from '@/types';
import type { DeployedUnit, EnemyInstance, Rarity } from '@/types';

let _towerInstCounter = 0;

export function nextInstance(): string {
  return `U_${++_towerInstCounter}`;
}

/** 根据稀有度/类型计算当前等级下的攻击力 */
export function currentAttack(u: DeployedUnit): number {
  const cfg = u.config;
  let atk = cfg.baseAttack;
  if (cfg.rarity === 'R' || cfg.rarity === 'SR') {
    // v3.8：系数已覆盖技能 A，不再额外对技能倍率升星翻倍
    if (u.level === 2) atk *= 2.1;
    else if (u.level >= 3) atk *= 4.6;
  } else if (cfg.rarity === 'N_STACK') {
    atk *= 1 + 0.16 * ((u.stacks ?? 1) - 1);
  } else if (cfg.rarity === 'N_UPGRADE') {
    atk *= 1 + 0.14 * (u.level - 1);
  } else if (cfg.rarity === 'SSR') {
    atk *= 1 + 0.10 * (u.level - 1);
  }
  return Math.round(atk);
}

/** 攻击间隔（秒） */
export function attackInterval(u: DeployedUnit): number {
  return 1 / u.config.attackSpeed;
}

/** 是否有资格作为羁绊认证（3星的 R/SR、或中路 SSR/N_UPGRADE） */
export function isSynergyValid(u: DeployedUnit, isCoreCell: boolean): boolean {
  if (u.config.rarity === 'SSR') return true;
  if (u.config.rarity === 'N_UPGRADE' && isCoreCell) return true;
  if ((u.config.rarity === 'R' || u.config.rarity === 'SR') && u.level >= 3) return true;
  return false;
}

/** 3x3 网格上某坐标对应的固定世界坐标（竖屏 360×480）
 *  横向铺开、纵向收紧：手机竖屏下单位更大、间隔更小 */
export function gridCenter(index: number): { x: number; y: number } {
  // 3x3，中心点 4 在正中心；x 稍收、y 更收，配合更大的棋子
  const layout = [
    { x: 0.24, y: 0.30 }, // 0 左上封印
    { x: 0.5,  y: 0.30 }, // 1 上
    { x: 0.76, y: 0.30 }, // 2 右上封印
    { x: 0.24, y: 0.50 }, // 3 左
    { x: 0.5,  y: 0.50 }, // 4 核心阵眼
    { x: 0.76, y: 0.50 }, // 5 右
    { x: 0.24, y: 0.70 }, // 6 左下封印
    { x: 0.5,  y: 0.70 }, // 7 下
    { x: 0.76, y: 0.70 }, // 8 右下封印
  ];
  const p = layout[index] ?? layout[4];
  return { x: p.x * WORLD_WIDTH, y: p.y * WORLD_HEIGHT };
}

/** 选择索敌：优先血量最低（便于斩杀），否则最靠前（progress 最大） */
export function pickTarget(
  u: DeployedUnit,
  gx: number,
  gy: number,
  enemies: EnemyInstance[],
  priority: NonNullable<DeployedUnit['targetPriority']> = 'front',
): EnemyInstance | null {
  const range = u.config.range;
  let best: EnemyInstance | null = null;
  let bestScore = -Infinity;
  for (const e of enemies) {
    if (e.hp <= 0) continue;
    const dx = e.x - gx;
    const dy = e.y - gy;
    if (dx * dx + dy * dy > range * range) continue;
    const hpRatio = e.hp / e.maxHp;
    // 同分按生成序号（id 中的自增数字）决定，保证可复现
    const serial = Number(e.id.replace(/\D/g, '')) || 0;
    const score = priority === 'strongest'
      ? e.maxHp * 1000 + serial * 0.001
      : priority === 'lowestHp'
        ? -hpRatio * 1000 + serial * 0.001
        : e.progress * 10 - hpRatio * 0.1 + serial * 0.000001;
    if (score > bestScore) {
      bestScore = score;
      best = e;
    }
  }
  return best;
}

export const RARITY_COLORS: Record<Rarity, string> = {
  N_STACK: '#22C55E',
  N_UPGRADE: '#86efac', // 带金色角标但底色绿色系
  R: '#3B82F6',
  SR: '#F97316',
  SSR: '#EF4444',
};
