// ============================================================
// BoardAndBag.ts —— 3×3 网格 + 8 格扩容背包 + 三合一 + 阵眼替换
// 纯 TS，严禁 DOM/React/Canvas API
// ============================================================
import type { DeployedUnit, GridCell, UnitConfig } from '@/types';
import { GRID_SIZE, CORE_INDEX, BAG_EXPAND_COSTS, SEAL_UNLOCK_COSTS } from '@/types';
import { SSR_REIMU } from '@/data/coreUnits';
import { nextInstance } from './TowerEntity';

// ---------- Grid ----------
const SEAL_INDICES = [0, 2, 6, 8];

export function createInitialGrid(): GridCell[] {
  const cells: GridCell[] = [];
  // 0,2,6,8 是四角封印；1,3,5,7 四边默认开；4 核心默认开
  for (let i = 0; i < GRID_SIZE; i++) {
    const isSeal = SEAL_INDICES.includes(i);
    cells.push({
      index: i,
      unlocked: !isSeal,
      unit: null,
      sealBroken: !isSeal,
    });
  }
  return cells;
}

/** 四角封印的价格按「已解封数量」递增：先解封任意一个都最便宜。
 *  不再固定左上角 1500 / 右上 3000 —— 玩家可任选第一个解锁的格子。 */
export function sealUnlockCost(cells: GridCell[]): number {
  const unlockedCount = SEAL_INDICES.filter(i => cells[i]?.unlocked).length;
  return SEAL_UNLOCK_COSTS[Math.min(unlockedCount, SEAL_UNLOCK_COSTS.length - 1)];
}

/** 解封四角封印（金币消耗，按解封次数计价） */
export function unlockSealCell(cells: GridCell[], index: number, gold: number): { ok: boolean; newGold: number } {
  const cell = cells[index];
  if (!cell || cell.unlocked || !SEAL_INDICES.includes(index)) return { ok: false, newGold: gold };
  const cost = sealUnlockCost(cells);
  if (gold < cost) return { ok: false, newGold: gold };
  cell.unlocked = true;
  cell.sealBroken = true;
  return { ok: true, newGold: gold - cost };
}

/** Boss 震碎一个封印：找第一个未解封的角 */
export function bossBreakSeal(cells: GridCell[]): number | null {
  const corners = [0, 2, 6, 8];
  for (const idx of corners) {
    const c = cells[idx];
    if (!c.unlocked) {
      c.unlocked = true;
      c.sealBroken = true;
      return idx;
    }
  }
  return null;
}

/** 判断某格是否可以放入某单位
 *  - 核心阵眼 (4) 只允许 SSR 或 N_UPGRADE
 *  - 其他格不允许 SSR / N_UPGRADE
 */
export function canPlaceAt(cell: GridCell, config: UnitConfig): boolean {
  if (!cell.unlocked) return false;
  if (cell.unit) return false;
  if (cell.index === CORE_INDEX) {
    return config.rarity === 'SSR' || config.rarity === 'N_UPGRADE';
  }
  return config.rarity !== 'SSR' && config.rarity !== 'N_UPGRADE';
}

/** 开局免费部署的 SSR 灵梦（中路） */
export function createInitialCoreReimu(): DeployedUnit {
  return makeUnit(SSR_REIMU, CORE_INDEX);
}

/** 创建一个实例化单位 */
export function makeUnit(config: UnitConfig, gridIndex: number): DeployedUnit {
  const u: DeployedUnit = {
    instanceId: nextInstance(),
    config,
    level: 1,
    gridIndex,
    mp: 0,
    maxMp: 100,
  };
  if (config.rarity === 'N_STACK') u.stacks = 1;
  if (config.rarity === 'N_UPGRADE' || config.rarity === 'SSR') {
    u.kills = 0;
    u.nextLevelAt = nextKillThreshold(config.rarity, 1);
  }
  return u;
}

/** N-核心累计击杀阈值：Lv.2~10 */
export const N_UPGRADE_KILL_THRESHOLDS = [6, 15, 28, 45, 66, 91, 120, 153, 190];

export function nextKillThreshold(rarity: UnitConfig['rarity'], currentLevel: number): number {
  if (rarity === 'SSR') return 5 + 5 * currentLevel;
  if (rarity === 'N_UPGRADE') return N_UPGRADE_KILL_THRESHOLDS[currentLevel - 1] ?? 0;
  return 0;
}

/** 由累计击杀换算 N-核心等级，替换中路时保留本局经验 */
export function nUpgradeLevelForKills(kills: number): number {
  let level = 1;
  for (const t of N_UPGRADE_KILL_THRESHOLDS) {
    if (kills >= t) level++;
    else break;
  }
  return level;
}

// ---------- Bag ----------
export function createInitialBag(): { unlocked: number; items: DeployedUnit[] } {
  return { unlocked: 6, items: [] };
}

export function expandBagTo(bag: { unlocked: number; items: DeployedUnit[] }, desired: number, gold: number): { ok: boolean; newGold: number } {
  if (desired <= bag.unlocked || desired > 8) return { ok: false, newGold: gold };
  const cost = BAG_EXPAND_COSTS[desired - 1]; // 第7格 cost 是 3000 (index 6), 第8格是 6000 (index 7)
  if (gold < cost) return { ok: false, newGold: gold };
  bag.unlocked = desired;
  return { ok: true, newGold: gold - cost };
}

export function bagIsFull(bag: { unlocked: number; items: DeployedUnit[] }): boolean {
  return bag.items.length >= bag.unlocked;
}

/** 向背包添加（放入）一个实例。R/SR 直接占格；N_STACK 若场上已有同名单位则直接叠层。
 *  返回：是否添加成功、以及需要额外做的合成动作信息
 */
export interface AddResult {
  ok: boolean;
  /** N_STACK 叠层：已找到场上/包内同名单位直接叠加 */
  stackedOnGrid?: DeployedUnit;
  /** R/SR 三合一升星（可能发生连锁） */
  starUpChain?: DeployedUnit[];
  /** 新添加到背包的单位（R/SR 未合成时） */
  addedToBag?: DeployedUnit;
}

export interface ThreeStarResult {
  didStar: boolean;
  starLevel: number;
  affected: DeployedUnit[];
  freedBagSpots: number;
  /** 若被牺牲的单位里有场上的，升星结果优先回到该格，避免背包溢出 */
  survivorCellIndex?: number;
}

/** 尝试三合一：3 张同星级同名 → 1 张高一级，可连锁到 3 星。
 *  支持背包 + 场上的任意组合；优先保留场上位置。
 */
export function tryThreeStar(
  incoming: DeployedUnit,
  bag: { unlocked: number; items: DeployedUnit[] },
  board: GridCell[],
): ThreeStarResult {
  if (incoming.config.rarity !== 'R' && incoming.config.rarity !== 'SR') {
    return { didStar: false, starLevel: 0, affected: [], freedBagSpots: 0 };
  }

  const same: DeployedUnit[] = [];
  for (const b of bag.items) if (b.config.id === incoming.config.id && b.level < 3) same.push(b);
  for (const c of board) if (c.unit && c.unit.config.id === incoming.config.id && c.unit.level < 3) same.push(c.unit);
  same.push(incoming);

  const level1s = same.filter(u => u.level === 1);
  const level2s = same.filter(u => u.level === 2);
  let targetLevel = 0;
  let sacrifices: DeployedUnit[] = [];

  if (incoming.level === 1 && level1s.length >= 3) {
    targetLevel = 2;
    sacrifices = level1s.filter(u => u.instanceId !== incoming.instanceId).slice(0, 2);
    if (level2s.length + 1 >= 3) {
      targetLevel = 3;
      sacrifices = sacrifices.concat(level2s.slice(0, 2));
    }
  } else if (incoming.level === 2 && level2s.length >= 3) {
    targetLevel = 3;
    sacrifices = level2s.filter(u => u.instanceId !== incoming.instanceId).slice(0, 2);
  }

  if (targetLevel === 0 || sacrifices.length === 0) {
    return { didStar: false, starLevel: 0, affected: [], freedBagSpots: 0 };
  }

  let freedBagSpots = 0;
  let survivorCellIndex: number | undefined;
  for (const s of sacrifices) {
    const bagIdx = bag.items.findIndex(b => b.instanceId === s.instanceId);
    if (bagIdx >= 0) {
      bag.items.splice(bagIdx, 1);
      freedBagSpots++;
    } else {
      const cell = board.find(c => c.unit?.instanceId === s.instanceId);
      if (cell) {
        if (survivorCellIndex === undefined) survivorCellIndex = cell.index;
        cell.unit = null;
      }
    }
  }
  incoming.level = targetLevel;
  return {
    didStar: true,
    starLevel: targetLevel,
    affected: [...sacrifices, incoming],
    freedBagSpots,
    survivorCellIndex,
  };
}

/** N_STACK 叠层：优先飞到场上同名单位，否则叠在背包里的同名卡 */
export function stackNUnit(
  board: GridCell[],
  bag: { unlocked: number; items: DeployedUnit[] },
  config: UnitConfig,
): DeployedUnit | null {
  if (config.rarity !== 'N_STACK') return null;
  const candidates: DeployedUnit[] = [];
  for (const c of board) {
    if (c.unit?.config.id === config.id && (c.unit.stacks ?? 0) < (config.maxStack ?? 10)) candidates.push(c.unit);
  }
  for (const b of bag.items) {
    if (b.config.id === config.id && (b.stacks ?? 0) < (config.maxStack ?? 10)) candidates.push(b);
  }
  if (candidates.length === 0) return null;
  const target = candidates[0];
  target.stacks = (target.stacks ?? 1) + 1;
  return target;
}

/** 判断某个商店卡是否可在背包已满时穿透购买 */
export function canPierceWhenBagFull(
  config: UnitConfig,
  bag: { unlocked: number; items: DeployedUnit[] },
  board: GridCell[],
): boolean {
  if (config.rarity !== 'R' && config.rarity !== 'SR') return false;
  const same: DeployedUnit[] = bag.items.filter(b => b.config.id === config.id);
  for (const c of board) if (c.unit?.config.id === config.id) same.push(c.unit);
  return same.filter(u => u.level === 1).length >= 2 || same.filter(u => u.level === 2).length >= 2;
}

// ---------- Core 阵眼替换 ----------
/** 玩家选择用 N_UPGRADE 替换中路灵梦：返回被踢出的单位（用于出售回收） */
export function replaceCore(
  cells: GridCell[],
  newUnit: DeployedUnit,
): DeployedUnit | null {
  const cell = cells[CORE_INDEX];
  const old = cell.unit;
  cell.unit = newUnit;
  newUnit.gridIndex = CORE_INDEX;
  return old;
}
