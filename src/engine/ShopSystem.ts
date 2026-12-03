// ============================================================
// ShopSystem.ts —— 商店等级概率、局内势力池、买一锁全
// 纯 TS
// ============================================================
import type { UnitConfig, FactionId } from '@/types';
import { ALL_CORE_UNITS, SHOP_POOL_CORE_NS, N_UPGRADE_UNITS } from '@/data/coreUnits';
import { FACTION_RSRS } from '@/data/factionUnits';

/** 商店等级（1-5） */
export type ShopLevel = 1 | 2 | 3 | 4 | 5;

/** 局内激活势力：必含中立，随机 4 个正作势力 */
const NON_NEUTRAL: FactionId[] = [
  'koumakyou', 'youyoumu', 'eiyashou', 'fuujinroku', 'chireiden',
  'seirensen', 'shinreibyou', 'kishinjou', 'kanjuden',
];

export function rollActiveFactions(): FactionId[] {
  const pool = [...NON_NEUTRAL];
  const picks: FactionId[] = [];
  for (let i = 0; i < 4; i++) {
    const idx = Math.floor(Math.random() * pool.length);
    picks.push(pool.splice(idx, 1)[0]);
  }
  return ['sukima_neutral', ...picks];
}

/** 根据等级决定稀有度概率（返回 R/SR 加权池）
 *  等级越高 SR 概率越大
 */
function weightedRarity(level: ShopLevel): 'R' | 'SR' {
  const srChance = [0.12, 0.22, 0.35, 0.5, 0.65][level - 1];
  return Math.random() < srChance ? 'SR' : 'R';
}

export interface ShopContext {
  level: ShopLevel;
  activeFactions: FactionId[];
  upgradeLockedForever: boolean;
  /** 商店货架 */
  slots: (UnitConfig | null)[];
  /** N_STACK 已叠满的单位 id（10层上限后不再刷） */
  nStackMaxedIds: Set<string>;
  /** 当前货架剩余 N_UPGRADE（买一锁全瞬间从货架清除） */
  /** 追求目标：已见过的 R/SR，连续 6 次付费刷新未出现则第 7 次保底 */
  pityTargetId?: string;
  pityFailCount: number;
  seenIds: Set<string>;
}

/** 生成一个空商店上下文 */
export function createShopContext(activeFactions: FactionId[]): ShopContext {
  return {
    level: 1,
    activeFactions,
    upgradeLockedForever: false,
    slots: [],
    nStackMaxedIds: new Set(),
    pityFailCount: 0,
    seenIds: new Set(),
  };
}

/** 标记已见过（用于自选追求目标） */
export function markSeen(ctx: ShopContext, id: string): void {
  ctx.seenIds.add(id);
}

/** 设置追求目标；只允许已见过的 R/SR，锁全 N-核心不进入保底池 */
export function setPityTarget(ctx: ShopContext, id: string): boolean {
  const cfg = [...ALL_CORE_UNITS, ...Object.values(FACTION_RSRS).flat()].find(u => u.id === id);
  if (!cfg || (cfg.rarity !== 'R' && cfg.rarity !== 'SR')) return false;
  if (!ctx.seenIds.has(id)) return false;
  ctx.pityTargetId = id;
  ctx.pityFailCount = 0;
  return true;
}

/** 从一个卡池随机抽一张，按稀有度加权 */
function pickWeighted(pool: UnitConfig[], level: ShopLevel, preferRarity?: 'R' | 'SR'): UnitConfig | null {
  if (pool.length === 0) return null;
  const target = preferRarity ?? weightedRarity(level);
  const subset = pool.filter(u => u.rarity === target);
  if (subset.length === 0) return pool[Math.floor(Math.random() * pool.length)];
  return subset[Math.floor(Math.random() * subset.length)];
}

/** 刷新商店货架（3张）
 *  规则：
 *   - 至少 1 张来自激活势力 R/SR 池
 *   - 至少 1 张来自 N_STACK / N_UPGRADE 核心池
 *   - 剩余 1 张从全部激活势力 R/SR 池抽取
 */
export function refreshSlots(
  ctx: ShopContext,
  upgradeLockedForever: boolean,
  paidRefresh = false,
  isPityEligible: (cfg: UnitConfig) => boolean = () => true,
): boolean {
  ctx.upgradeLockedForever = upgradeLockedForever;
  const factionPool = ctx.activeFactions.flatMap(f => FACTION_RSRS[f] ?? []);
  const nPool = upgradeLockedForever
    ? SHOP_POOL_CORE_NS.filter(u => u.rarity === 'N_STACK' && !ctx.nStackMaxedIds.has(u.id))
    : SHOP_POOL_CORE_NS.filter(u => u.rarity === 'N_STACK' || u.rarity === 'N_UPGRADE').filter(u => !ctx.nStackMaxedIds.has(u.id));

  const newSlots: (UnitConfig | null)[] = [];

  // slot 0：N 核心池
  if (nPool.length > 0) {
    const r = Math.random();
    if (!upgradeLockedForever && r < 0.5) {
      // 50% 概率刷 N_UPGRADE
      const ups = nPool.filter(u => u.rarity === 'N_UPGRADE');
      if (ups.length > 0) newSlots.push(ups[Math.floor(Math.random() * ups.length)]);
      else newSlots.push(nPool[Math.floor(Math.random() * nPool.length)]);
    } else {
      newSlots.push(nPool[Math.floor(Math.random() * nPool.length)]);
    }
  } else if (factionPool.length > 0) {
    newSlots.push(pickWeighted(factionPool, ctx.level));
  } else {
    newSlots.push(null);
  }

  // slot 1, 2：势力 R/SR
  for (let i = 0; i < 2; i++) {
    if (factionPool.length > 0) newSlots.push(pickWeighted(factionPool, ctx.level));
    else newSlots.push(null);
  }

  // 保底：连续 6 次付费刷新未出现目标 → 下一次锁定一格
  let pityTriggered = false;
  const target = ctx.pityTargetId
    ? [...ALL_CORE_UNITS, ...Object.values(FACTION_RSRS).flat()].find(u => u.id === ctx.pityTargetId)
    : undefined;
  if (paidRefresh && target && isPityEligible(target)) {
    if (ctx.pityFailCount >= 6) {
      const replaceIdx = newSlots.findIndex(s => s?.rarity === 'R' || s?.rarity === 'SR');
      newSlots[replaceIdx >= 0 ? replaceIdx : 1] = target;
      ctx.pityFailCount = 0;
      pityTriggered = true;
    } else if (newSlots.some(s => s?.id === target.id)) {
      ctx.pityFailCount = 0;
    } else {
      ctx.pityFailCount++;
    }
  }
  for (const s of newSlots) if (s) markSeen(ctx, s.id);
  ctx.slots = newSlots;
  return pityTriggered;
}

/** 标记某 N_STACK 叠满（10 层），不再刷 */
export function markNStackMaxed(ctx: ShopContext, id: string) {
  ctx.nStackMaxedIds.add(id);
}

/** 升商店等级（花费金币） */
export const SHOP_LEVEL_COST: Record<number, number> = { 2: 300, 3: 600, 4: 1000, 5: 1500 };

export function tryUpgradeLevel(ctx: ShopContext, gold: number): { ok: boolean; newGold: number } {
  if (ctx.level >= 5) return { ok: false, newGold: gold };
  const cost = SHOP_LEVEL_COST[ctx.level + 1];
  if (gold < cost) return { ok: false, newGold: gold };
  ctx.level = (ctx.level + 1) as ShopLevel;
  return { ok: true, newGold: gold - cost };
}

/** 返回所有可在商店里出现的配置（用于检查某卡是否在池里） */
export function currentShopPool(ctx: ShopContext): UnitConfig[] {
  const faction = ctx.activeFactions.flatMap(f => FACTION_RSRS[f] ?? []);
  const nPool = ctx.upgradeLockedForever
    ? ALL_CORE_UNITS.filter(u => u.rarity === 'N_STACK' && !ctx.nStackMaxedIds.has(u.id))
    : ALL_CORE_UNITS.filter(u => (u.rarity === 'N_STACK' || u.rarity === 'N_UPGRADE') && u.id !== 'ssr_reimu').filter(u => !ctx.nStackMaxedIds.has(u.id));
  return [...faction, ...nPool];
}

export { N_UPGRADE_UNITS };
