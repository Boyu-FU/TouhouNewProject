// ============================================================
// CombatSystem.ts —— 羁绊数值到战斗属性的映射
// 纯 TS，不依赖 DOM / React / Canvas
// ============================================================
import type { EnemyInstance, FactionId } from '@/types';
import type { SynergySnapshot } from './SynergyManager';

export interface CombatProfile {
  critChance: number;
  critDamage: number;
  critResetChance: number;
  attackMult: number;
  attackSpeedMult: number;
  damageMult: number;
  bossDamageMult: number;
  executePct: number;
  bossExecutePct: number;
  armorShred: number;
  magicResistShred: number;
  dotMult: number;
  mpRegen: number;
  spellStackPerCast: number;
  maxSpellStacks: number;
  projectileMult: number;
  lightningField: boolean;
  timeStopEvery: number;
  timeStopDuration: number;
  goldPerWave: number;
  hpShave: number;
  maxHpDamagePct: number;
  allStatBonus: number;
  sevenFactions: FactionId[];
}

function bonus(tier: number, values: [number, number, number, number]): number {
  if (tier === 3) return values[0];
  if (tier === 4) return values[1];
  if (tier === 6) return values[2];
  if (tier === 7) return values[3];
  return 0;
}

/** 根据当前羁绊快照与金币，合成全队战斗属性 */
export function buildCombatProfile(snap: SynergySnapshot, gold: number): CombatProfile {
  const t = (f: FactionId) => snap.tiers[f];
  const p: CombatProfile = {
    critChance: 0.05,
    critDamage: 0.5,
    critResetChance: 0,
    attackMult: 1,
    attackSpeedMult: 1,
    damageMult: 1,
    bossDamageMult: 1,
    executePct: 0,
    bossExecutePct: 0,
    armorShred: 0,
    magicResistShred: 0,
    dotMult: 1,
    mpRegen: 0,
    spellStackPerCast: 0,
    maxSpellStacks: 0,
    projectileMult: 1,
    lightningField: false,
    timeStopEvery: 0,
    timeStopDuration: 0,
    goldPerWave: 0,
    hpShave: 0,
    maxHpDamagePct: 0,
    allStatBonus: snap.allStatsBonus,
    sevenFactions: [],
  };

  // ① 红魔乡
  p.critChance += bonus(t('koumakyou'), [0.15, 0.30, 0.50, 0.95]);
  p.critDamage += bonus(t('koumakyou'), [0.40, 0.90, 1.80, 1.80]);
  if (t('koumakyou') === 7) p.critResetChance = 0.30;
  // ② 妖妖梦
  p.mpRegen += bonus(t('youyoumu'), [5, 12, 25, 25]);
  // ③ 永夜抄
  p.armorShred += bonus(t('eiyashou'), [0.25, 0.45, 0.70, 0.70]);
  p.dotMult += bonus(t('eiyashou'), [0.5, 1.2, 2.5, 2.5]);
  if (t('eiyashou') === 7) { p.timeStopEvery = 6; p.timeStopDuration = 3; }
  // ④ 风神录
  p.attackMult += bonus(t('fuujinroku'), [0.25, 0.55, 1.20, 1.20]);
  if (t('fuujinroku') >= 3) p.goldPerWave += 30;
  if (t('fuujinroku') === 7) p.damageMult += gold / 1000; // 每 100G +10%，无上限
  // ⑤ 地灵殿
  p.attackSpeedMult += bonus(t('chireiden'), [0.30, 0.70, 1.50, 1.50]);
  if (t('chireiden') === 7) p.projectileMult *= 3;
  // ⑥ 星莲船
  p.damageMult += bonus(t('seirensen'), [0.20, 0.45, 1.00, 1.00]);
  if (t('seirensen') === 7) p.lightningField = true;
  // ⑦ 神灵庙
  p.spellStackPerCast = bonus(t('shinreibyou'), [0.03, 0.06, 0.12, 0.12]);
  p.maxSpellStacks = t('shinreibyou') === 7 ? 9999 : bonus(t('shinreibyou'), [30, 30, 30, 30]);
  // ⑧ 辉针城
  p.bossDamageMult += bonus(t('kishinjou'), [0.40, 0.90, 2.00, 2.00]);
  if (t('kishinjou') === 7) { p.hpShave = 0.4; p.maxHpDamagePct = 0.05; }
  // ⑨ 绀珠传
  p.executePct = bonus(t('kanjuden'), [0.12, 0.20, 0.32, 0.50]);
  if (t('kanjuden') === 7) p.bossExecutePct = 0.25;

  for (const f of ['koumakyou','youyoumu','eiyashou','fuujinroku','chireiden','seirensen','shinreibyou','kishinjou','kanjuden'] as FactionId[]) {
    if (t(f) === 7) p.sevenFactions.push(f);
  }

  // v3.8 §4 统一上限：暴击 65%/2.5x、削甲 40%、减法抗 25 个百分点、总易伤 35%
  p.critChance = Math.min(0.65, p.critChance);
  p.critDamage = Math.min(1.5, p.critDamage); // 1 + critDamage ≤ 2.5
  p.armorShred = Math.min(0.4, p.armorShred);
  p.magicResistShred = Math.min(0.25, Math.max(0, p.magicResistShred));
  p.executePct = Math.min(0.5, p.executePct);
  p.bossExecutePct = Math.min(0.25, p.bossExecutePct);
  return p;
}

/** 是否为 Boss / 精英 */
export function isElite(e: EnemyInstance): boolean {
  return !!e.config.isBoss;
}
