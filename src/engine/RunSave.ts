// ============================================================
// RunSave.ts —— v4.7 本局存档（对齐 master user://run.save）
// 纯 TS；存储后端通过注入的 Storage 接口，便于无 DOM 的回归脚本测试。
// 保存：阵容/金币/波次/商店/难度；不含场上敌人/弹道（读档从干净战斗态开始）。
// ============================================================
import type { DeployedUnit, GridCell, UnitConfig, Difficulty } from '@/types';
import { ALL_CORE_UNITS } from '@/data/coreUnits';
import { ALL_FACTION_RSRS } from '@/data/factionUnits';
import { makeUnit, nextKillThreshold } from './BoardAndBag';
import { DEFAULT_DIFFICULTY, DIFFICULTIES, CORE_INDEX } from '@/types';

const SAVE_KEY = 'thtd_run_save_v1';
const SAVE_VERSION = 1;

/** 全部单位配置按 id 索引，读档时据此重建实例 */
const UNIT_BY_ID: Record<string, UnitConfig> = {};
for (const u of [...ALL_CORE_UNITS, ...ALL_FACTION_RSRS]) UNIT_BY_ID[u.id] = u;

export interface PackedUnit {
  id: string;
  level: number;
  stacks: number;
  kills: number;
  mp: number;
  grid: number;
  ult_mode: 'auto' | 'hold';
  priority: 'front' | 'strongest' | 'lowestHp';
  spellStacks?: number;
  bonusAttack?: number;
}

export interface RunSaveData {
  version: number;
  difficulty: Difficulty;
  gold: number;
  wave: number;
  shopLevel: number;
  shopSlots: string[];
  activeFactions: string[];
  refreshCost: number;
  upgradeLocked: boolean;
  pityTarget: string;
  pityFail: number;
  seenIds: string[];
  maxedNIds: string[];
  teamKillXp: number;
  bagUnlocked: number;
  grid: Array<{ unlocked: boolean; unit: PackedUnit | null }>;
  bag: PackedUnit[];
}

/** 把运行时单位压成可序列化字典（对齐 master _pack_unit） */
export function packUnit(u: DeployedUnit): PackedUnit {
  return {
    id: u.config.id,
    level: u.level ?? 1,
    stacks: u.stacks ?? 0,
    kills: u.kills ?? 0,
    mp: u.mp ?? 0,
    grid: u.gridIndex ?? -1,
    ult_mode: u.ultimateMode ?? 'auto',
    priority: u.targetPriority ?? 'front',
    spellStacks: u.spellStacks ?? 0,
    bonusAttack: u.bonusAttack ?? 0,
  };
}

/** 从字典重建单位实例（对齐 master _unpack_unit） */
export function unpackUnit(d: PackedUnit, cell: number): DeployedUnit | null {
  const cfg = UNIT_BY_ID[d?.id];
  if (!cfg) return null;
  const u = makeUnit(cfg, cell);
  u.level = Math.max(1, Math.min(cfg.maxLevel ?? 3, Number(d.level) || 1));
  u.stacks = Math.max(0, Math.min(cfg.maxStack ?? 10, Number(d.stacks) || 0));
  u.kills = Math.max(0, Number(d.kills) || 0);
  u.mp = Math.max(0, Math.min(100, Number(d.mp) || 0));
  u.ultimateMode = d.ult_mode === 'hold' ? 'hold' : 'auto';
  u.targetPriority = ['front', 'strongest', 'lowestHp'].includes(d.priority) ? d.priority : 'front';
  u.spellStacks = Math.max(0, Number(d.spellStacks) || 0);
  u.bonusAttack = Math.max(0, Number(d.bonusAttack) || 0);
  u.nextLevelAt = nextKillThreshold(cfg.rarity, u.level);
  return u;
}

/** 从 GameEngine 的公开状态抽取存档数据（避免循环依赖，参数式传入） */
export interface RunSaveSource {
  difficulty: Difficulty;
  gold: number;
  wave: number;
  shop: {
    level: number;
    slots: (UnitConfig | null)[];
    activeFactions: string[];
    nStackMaxedIds: Set<string>;
    pityTargetId?: string;
    pityFailCount: number;
    seenIds: Set<string>;
  };
  refreshCost: number;
  upgradeLockedForever: boolean;
  teamKillXp: number;
  bag: { unlocked: number; items: DeployedUnit[] };
  grid: GridCell[];
}

export function buildSaveData(src: RunSaveSource): RunSaveData {
  return {
    version: SAVE_VERSION,
    difficulty: src.difficulty,
    gold: src.gold,
    wave: src.wave,
    shopLevel: src.shop.level,
    shopSlots: src.shop.slots.map(s => s?.id ?? ''),
    activeFactions: [...src.shop.activeFactions],
    refreshCost: src.refreshCost,
    upgradeLocked: src.upgradeLockedForever,
    pityTarget: src.shop.pityTargetId ?? '',
    pityFail: src.shop.pityFailCount,
    seenIds: [...src.shop.seenIds],
    maxedNIds: [...src.shop.nStackMaxedIds],
    teamKillXp: src.teamKillXp,
    bagUnlocked: src.bag.unlocked,
    grid: src.grid.map(c => ({
      unlocked: c.unlocked,
      unit: c.unit ? packUnit(c.unit) : null,
    })),
    bag: src.bag.items.map(packUnit),
  };
}

/** 校验存档（版本/难度/字段），失败返回 null */
export function parseSaveData(raw: string | null): RunSaveData | null {
  if (!raw) return null;
  try {
    const d = JSON.parse(raw) as Partial<RunSaveData>;
    if (d.version !== SAVE_VERSION) return null;
    if (!d.difficulty || !DIFFICULTIES[d.difficulty]) d.difficulty = DEFAULT_DIFFICULTY;
    if (!Array.isArray(d.grid) || d.grid.length !== 9) return null;
    if (!Array.isArray(d.bag) || !Array.isArray(d.shopSlots)) return null;
    return d as RunSaveData;
  } catch {
    return null;
  }
}

/** 读取存档数据（传入 Storage，默认浏览器 localStorage） */
export function readRun(storage?: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>): RunSaveData | null {
  const s = storage ?? (typeof localStorage !== 'undefined' ? localStorage : undefined);
  if (!s) return null;
  try { return parseSaveData(s.getItem(SAVE_KEY)); } catch { return null; }
}

export function writeRun(data: RunSaveData, storage?: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>): boolean {
  const s = storage ?? (typeof localStorage !== 'undefined' ? localStorage : undefined);
  if (!s) return false;
  try { s.setItem(SAVE_KEY, JSON.stringify(data)); return true; } catch { return false; }
}

export function hasRun(storage?: Pick<Storage, 'getItem' | 'removeItem'>): boolean {
  const s = storage ?? (typeof localStorage !== 'undefined' ? localStorage : undefined);
  if (!s) return false;
  try { return s.getItem(SAVE_KEY) !== null; } catch { return false; }
}

export function deleteRun(storage?: Pick<Storage, 'removeItem'>): void {
  const s = storage ?? (typeof localStorage !== 'undefined' ? localStorage : undefined);
  try { s?.removeItem(SAVE_KEY); } catch { /* ignore */ }
}

/** 用存档数据重建 grid / bag / shop 槽（返回供 GameEngine 直接接管的结构） */
export function restoreRun(data: RunSaveData): {
  difficulty: Difficulty;
  gold: number;
  wave: number;
  shopLevel: number;
  grid: GridCell[];
  bagItems: DeployedUnit[];
  bagUnlocked: number;
  shopSlots: (UnitConfig | null)[];
  activeFactions: string[];
  seenIds: Set<string>;
  maxedNIds: Set<string>;
  pityTarget: string;
  pityFail: number;
  refreshCost: number;
  upgradeLocked: boolean;
  teamKillXp: number;
} {
  const grid: GridCell[] = data.grid.map((gd, i) => ({
    index: i,
    unlocked: gd.unlocked || i === CORE_INDEX || ![0, 2, 6, 8].includes(i),
    unlockCost: ({ 0: 1500, 2: 3000, 6: 5000, 8: 8000 } as Record<number, number>)[i],
    sealBroken: gd.unlocked,
    unit: gd.unit ? unpackUnit(gd.unit, i) : null,
  }));
  const bagItems = data.bag.map(d => unpackUnit(d, -1)).filter((u): u is DeployedUnit => !!u);
  const shopSlots = data.shopSlots.map(id => UNIT_BY_ID[id] ?? null);
  return {
    difficulty: data.difficulty,
    gold: Math.max(0, Number(data.gold) || 0),
    wave: Math.max(0, Number(data.wave) || 0),
    shopLevel: Math.max(1, Math.min(5, Number(data.shopLevel) || 1)),
    grid,
    bagItems,
    bagUnlocked: Math.max(1, Math.min(8, Number(data.bagUnlocked) || 6)),
    shopSlots,
    activeFactions: data.activeFactions as string[],
    seenIds: new Set(data.seenIds),
    maxedNIds: new Set(data.maxedNIds),
    pityTarget: data.pityTarget ?? '',
    pityFail: Math.max(0, Number(data.pityFail) || 0),
    refreshCost: Math.max(0, Number(data.refreshCost) || 50),
    upgradeLocked: !!data.upgradeLocked,
    teamKillXp: Math.max(0, Number(data.teamKillXp) || 0),
  };
}
