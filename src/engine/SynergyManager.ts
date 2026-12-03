// ============================================================
// SynergyManager.ts —— 实时羁绊统计与 7 羁绊检测
// 纯 TS
// ============================================================
import type { DeployedUnit, FactionId, GridCell } from '@/types';
import { CORE_INDEX } from '@/types';
import { getSynergyTier, SYNERGY_CONFIGS } from '@/data/synergies';
import { isSynergyValid } from './TowerEntity';

const NON_NEUTRAL: FactionId[] = [
  'koumakyou', 'youyoumu', 'eiyashou', 'fuujinroku', 'chireiden',
  'seirensen', 'shinreibyou', 'kishinjou', 'kanjuden',
];
const ALL_FACTIONS: FactionId[] = [...NON_NEUTRAL, 'sukima_neutral'];

function emptyCounts(): Record<FactionId, number> {
  return {
    koumakyou: 0, youyoumu: 0, eiyashou: 0, fuujinroku: 0, chireiden: 0,
    seirensen: 0, shinreibyou: 0, kishinjou: 0, kanjuden: 0, sukima_neutral: 0,
  };
}

export interface SynergySnapshot {
  /** 计入补正后的各势力人数（3 星不同名 + 中路认证） */
  counts: Record<FactionId, number>;
  /** 各势力已达成 tier (0|3|4|6|7) */
  tiers: Record<FactionId, 0 | 3 | 4 | 6 | 7>;
  /** 最高 tier 是谁 */
  highestFaction: FactionId | null;
  highestTier: number;
  /** 7羁绊达成的势力 */
  sevenTierFaction: FactionId | null;
  /** 中立 1/2/3 成员 */
  neutralMembers: number;
  /** 中立对所有势力的 +1 补正（2成员时） */
  neutralGlobalBuff: boolean;
  /** 中立 3 成员的全队属性加成 */
  allStatsBonus: number;
  /** 不含中路自机、不含中立补正的纯 3 星人数（7 羁绊判定用） */
  threeStarCounts: Record<FactionId, number>;
}

/** 重新计算所有羁绊 */
export function computeSynergies(board: GridCell[]): SynergySnapshot {
  const counts = emptyCounts();
  const threeStarCounts = emptyCounts();
  const seenIds = {} as Record<FactionId, Set<string>>;
  for (const f of ALL_FACTIONS) seenIds[f] = new Set();

  const core = board[CORE_INDEX];
  let coreUpgradeFaction: FactionId | null = null;
  if (core.unit?.config.rarity === 'N_UPGRADE') coreUpgradeFaction = core.unit.config.faction;

  for (const c of board) {
    if (!c.unit) continue;
    const u: DeployedUnit = c.unit;
    if (!isSynergyValid(u, c.index === CORE_INDEX)) continue;
    const f = u.config.faction;
    if (seenIds[f].has(u.config.id)) continue;
    seenIds[f].add(u.config.id);
    counts[f]++;
    // 只有非中路的 3 星 R/SR 计入“6 张不同 3 星角色”的硬条件
    if ((u.config.rarity === 'R' || u.config.rarity === 'SR') && u.level >= 3 && c.index !== CORE_INDEX) {
      threeStarCounts[f]++;
    }
  }

  // 中立成员：中路 SSR 灵梦自带 1 个 + 场上 3 星中立 R/SR（最多 3）
  let neutralMembers = 0;
  if (core.unit?.config.id === 'ssr_reimu') neutralMembers++;
  for (const c of board) {
    if (c.index === CORE_INDEX || !c.unit) continue;
    const u = c.unit;
    if (u.config.faction === 'sukima_neutral'
      && (u.config.rarity === 'R' || u.config.rarity === 'SR')
      && u.level >= 3) {
      const key = `${u.config.id}`;
      if (!seenIds.sukima_neutral.has(`neutral_${key}`)) {
        seenIds.sukima_neutral.add(`neutral_${key}`);
        neutralMembers++;
      }
    }
  }
  neutralMembers = Math.min(3, neutralMembers);

  // 1 成员：3 星人数最多的势力 +1；2 成员：所有已激活势力 +1（上限 6）
  if (neutralMembers >= 1) {
    let best: FactionId | null = null;
    let bestCount = 0;
    for (const f of NON_NEUTRAL) {
      if (counts[f] > bestCount) { bestCount = counts[f]; best = f; }
    }
    if (best) counts[best] = Math.min(6, counts[best] + 1);
  }
  let neutralGlobalBuff = false;
  if (neutralMembers >= 2) {
    neutralGlobalBuff = true;
    for (const f of NON_NEUTRAL) if (counts[f] > 0) counts[f] = Math.min(6, counts[f] + 1);
  }

  const tiers: Record<FactionId, 0 | 3 | 4 | 6 | 7> = emptyCounts() as Record<FactionId, 0 | 3 | 4 | 6 | 7>;
  let sevenTierFaction: FactionId | null = null;
  for (const f of NON_NEUTRAL) {
    const hasAll6 = threeStarCounts[f] >= 6;
    const coreMatches = coreUpgradeFaction === f;
    if (hasAll6 && coreMatches) {
      tiers[f] = 7;
      sevenTierFaction = f;
    } else {
      tiers[f] = getSynergyTier(counts[f]);
    }
  }
  tiers.sukima_neutral = getSynergyTier(neutralMembers);

  let highestTier = 0;
  let highestFaction: FactionId | null = null;
  for (const f of ALL_FACTIONS) {
    if (tiers[f] > highestTier) { highestTier = tiers[f]; highestFaction = f; }
  }

  return {
    counts,
    tiers,
    highestFaction,
    highestTier,
    sevenTierFaction,
    neutralMembers,
    neutralGlobalBuff,
    allStatsBonus: neutralMembers >= 3 ? 0.6 : 0,
    threeStarCounts,
  };
}

/** 获得某势力当前的加成文案 */
export function tierBonusText(faction: FactionId, tier: 0 | 3 | 4 | 6 | 7): string {
  const cfg = SYNERGY_CONFIGS[faction];
  if (!cfg || tier === 0) return '';
  if (tier === 3) return cfg.tier3Bonus;
  if (tier === 4) return cfg.tier4Bonus;
  if (tier === 6) return cfg.tier6Bonus;
  if (tier === 7) return cfg.tier7Ultimate ?? '';
  return '';
}
