// ============================================================
// waves.ts —— 50 波怪物配置（循环圈大数值经济匹配）
// ============================================================
import type { EnemyConfig, WaveEntry } from '@/types';

export const ENEMY_CONFIGS: Record<string, EnemyConfig> = {
  slime_s: {
    id: 'slime_s', name: '小史莱姆',
    baseHp: 80, baseArmor: 0, baseSpeed: 55, goldReward: 8,
    color: '#4ade80', size: 10,
  },
  slime_m: {
    id: 'slime_m', name: '大史莱姆',
    baseHp: 180, baseArmor: 0, baseSpeed: 50, goldReward: 15,
    color: '#22c55e', size: 14,
  },
  fairy_s: {
    id: 'fairy_s', name: '妖精',
    baseHp: 120, baseArmor: 2, baseMagicResist: 0.1, baseSpeed: 70, goldReward: 10,
    color: '#60a5fa', size: 11,
  },
  fairy_fast: {
    id: 'fairy_fast', name: '高速妖精',
    baseHp: 100, baseArmor: 1, baseSpeed: 95, goldReward: 12,
    color: '#38bdf8', size: 10,
  },
  youkai_wall: {
    id: 'youkai_wall', name: '墙之妖',
    baseHp: 450, baseArmor: 25, baseSpeed: 35, goldReward: 28,
    color: '#a855f7', size: 16,
  },
  yuki_onna: {
    id: 'yuki_onna', name: '雪女',
    baseHp: 280, baseArmor: 8, baseMagicResist: 0.25, baseSpeed: 60, goldReward: 20,
    color: '#e0f2fe', size: 13,
  },
  wolf: {
    id: 'wolf', name: '饿狼',
    baseHp: 320, baseArmor: 10, baseSpeed: 75, goldReward: 22,
    color: '#78716c', size: 14,
  },
  ghost: {
    id: 'ghost', name: '幽灵',
    baseHp: 240, baseArmor: 0, baseMagicResist: 0.35, baseSpeed: 65, goldReward: 18,
    color: '#e5e7eb', size: 12,
  },
  boss_wolf: {
    id: 'boss_wolf', name: '狼王·赤髪',
    baseHp: 1400, baseArmor: 20, baseMagicResist: 0.15, baseSpeed: 32, goldReward: 300, isBoss: true,
    color: '#dc2626', size: 24,
  },
  boss_oni: {
    id: 'boss_oni', name: '鬼王',
    baseHp: 2500, baseArmor: 35, baseMagicResist: 0.2, baseSpeed: 28, goldReward: 600, isBoss: true,
    color: '#f97316', size: 28,
  },
  boss_tengu: {
    id: 'boss_tengu', name: '天狗·迦楼罗',
    baseHp: 4000, baseArmor: 55, baseMagicResist: 0.3, baseSpeed: 28, goldReward: 1200, isBoss: true,
    color: '#0ea5e9', size: 32,
  },
  boss_dragon: {
    id: 'boss_dragon', name: '龙·赤龙',
    baseHp: 5000, baseArmor: 70, baseMagicResist: 0.35, baseSpeed: 22, goldReward: 2500, isBoss: true,
    color: '#b91c1c', size: 36,
  },
  boss_final: {
    id: 'boss_final', name: '最终异变·神之使者',
    baseHp: 5000, baseArmor: 100, baseMagicResist: 0.4, baseSpeed: 18, goldReward: 6000, isBoss: true,
    color: '#facc15', size: 44,
  },
};

/** v3.8：取消全队共鸣后，难度改由温和血量曲线 + 出怪节奏 + 抗性控制 */
export function waveScale(wave: number): number {
  return 1 + wave * 0.03 + Math.pow(wave, 1.25) * 0.002;
}

/** 生成 50 波配置 */
export function buildAllWaves(): WaveEntry[] {
  const waves: WaveEntry[] = [];
  for (let w = 1; w <= 50; w++) {
    const isBossWave = w % 10 === 0;
    const enemies: WaveEntry['enemies'] = [];
    let bossId: string | undefined;

    if (w <= 5) {
      enemies.push({ configId: 'slime_s', count: 8 + w, interval: 0.9 });
    } else if (w <= 10) {
      enemies.push({ configId: 'slime_m', count: 5 + (w - 5) * 2, interval: 0.8 });
      enemies.push({ configId: 'fairy_s', count: 3, interval: 0.6 });
      if (isBossWave) bossId = 'boss_wolf';
    } else if (w <= 20) {
      enemies.push({ configId: 'fairy_fast', count: 6, interval: 0.5 });
      enemies.push({ configId: 'yuki_onna', count: 4 + Math.floor(w / 5), interval: 0.9 });
      enemies.push({ configId: 'ghost', count: 3, interval: 0.8 });
      if (isBossWave) bossId = 'boss_oni';
    } else if (w <= 30) {
      enemies.push({ configId: 'wolf', count: 6, interval: 0.6 });
      enemies.push({ configId: 'youkai_wall', count: 3, interval: 1.2 });
      enemies.push({ configId: 'ghost', count: 5, interval: 0.5 });
      if (isBossWave) bossId = 'boss_tengu';
    } else if (w <= 40) {
      enemies.push({ configId: 'fairy_fast', count: 10, interval: 0.4 });
      enemies.push({ configId: 'youkai_wall', count: 5, interval: 1.0 });
      enemies.push({ configId: 'wolf', count: 6, interval: 0.5 });
      if (isBossWave) bossId = 'boss_dragon';
    } else {
      enemies.push({ configId: 'wolf', count: 8, interval: 0.4 });
      enemies.push({ configId: 'youkai_wall', count: 6, interval: 0.8 });
      enemies.push({ configId: 'yuki_onna', count: 8, interval: 0.5 });
      if (isBossWave) bossId = 'boss_final';
    }

    waves.push({ wave: w, enemies, bossConfigId: bossId });
  }
  return waves;
}

export const ALL_WAVES: WaveEntry[] = buildAllWaves();
