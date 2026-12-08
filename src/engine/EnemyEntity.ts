// ============================================================
// EnemyEntity.ts —— 怪物实体（固定世界坐标 + 环形跑道 + 状态系统）
// 纯 TS，严禁 DOM/React/Canvas API
// ============================================================
import { WORLD_WIDTH, WORLD_HEIGHT } from '@/types';
import type { DotChannel, DotSource, EnemyConfig, EnemyInstance } from '@/types';

/** 环形跑道路径 Waypoints（0~1 归一化进度）
 *  竖屏 360×480：顺时针圆角矩形，左右长直道、上下短边，跑道贴屏幕两侧。
 */
export const TRACK_POINTS: Array<{ t: number; x: number; y: number }> = [
  { t: 0.00, x: 0.5,  y: 0.05 },  // 顶部入口
  { t: 0.10, x: 0.90, y: 0.05 },  // 右上
  { t: 0.13, x: 0.90, y: 0.20 },  // 右中上
  { t: 0.37, x: 0.90, y: 0.80 },  // 右中下（长直道）
  { t: 0.40, x: 0.90, y: 0.95 },  // 右下
  { t: 0.50, x: 0.5,  y: 0.95 },  // 底部
  { t: 0.60, x: 0.10, y: 0.95 },  // 左下
  { t: 0.63, x: 0.10, y: 0.80 },  // 左中下
  { t: 0.87, x: 0.10, y: 0.20 },  // 左中上（长直道）
  { t: 0.90, x: 0.10, y: 0.05 },  // 左上
  { t: 1.00, x: 0.5,  y: 0.05 },  // 回到入口
];

/** 根据归一化进度 t (0-1) 插值当前位置（返回归一化坐标） */
export function trackPosAt(t: number): { x: number; y: number } {
  const p = ((t % 1) + 1) % 1;
  const pts = TRACK_POINTS;
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i];
    const b = pts[i + 1];
    if (p >= a.t && p <= b.t) {
      const seg = (p - a.t) / (b.t - a.t || 1);
      return {
        x: a.x + (b.x - a.x) * seg,
        y: a.y + (b.y - a.y) * seg,
      };
    }
  }
  const last = pts[pts.length - 1];
  return { x: last.x, y: last.y };
}

let _enemyIdCounter = 0;

/** 跑道在固定世界中的周长（像素），与屏幕尺寸无关 */
export const TRACK_LENGTH_WORLD = 1.76 * (WORLD_WIDTH + WORLD_HEIGHT);

export type EnemyTier = 'normal' | 'elite' | 'boss';

export function enemyTier(e: EnemyInstance): EnemyTier {
  if (e.config.isBoss) return 'boss';
  return e.config.baseArmor >= 20 ? 'elite' : 'normal';
}

const CONTROL_LIMITS: Record<EnemyTier, { slowFloor: number; stun: number; immune: number }> = {
  normal: { slowFloor: 0.6, stun: 1.5, immune: 1 },
  elite:  { slowFloor: 0.75, stun: 0.9, immune: 2 },
  boss:   { slowFloor: 0.85, stun: 0.45, immune: 3 },
};

function emptyDots(): Record<DotChannel, DotSource[]> {
  return { burn: [], poison: [], bleed: [] };
}

export function createEnemy(config: EnemyConfig, waveMult: number): EnemyInstance {
  const start = trackPosAt(0);
  const hp = config.baseHp * waveMult;
  return {
    id: `E_${++_enemyIdCounter}`,
    config,
    hp,
    maxHp: hp,
    armor: config.baseArmor,
    magicResist: config.baseMagicResist ?? 0,
    magicResistShred: 0,
    speed: config.baseSpeed,
    progress: 0,
    x: start.x * WORLD_WIDTH,
    y: start.y * WORLD_HEIGHT,
    slowFactor: 1,
    slowTime: 0,
    dots: emptyDots(),
    dotTickAcc: 0,
    stunTime: 0,
    stunImmuneTime: 0,
    lastKnockbackAt: -99,
    armorShred: 0,
  };
}

/** DOT 每 0.5 秒结算一次；回调用于有效伤害归属统计 */
export function updateEnemy(
  e: EnemyInstance,
  dt: number,
  now: number,
  onDotDamage?: (sourceId: string, amount: number) => void,
): boolean {
  e.dotTickAcc += dt;
  while (e.dotTickAcc >= 0.5) {
    e.dotTickAcc -= 0.5;
    for (const channel of ['burn', 'poison', 'bleed'] as DotChannel[]) {
      let sum = 0;
      const contributors: Array<{ sourceId: string; share: number }> = [];
      const keep: DotSource[] = [];
      for (const d of e.dots[channel]) {
        if (d.time <= 0) continue;
        const share = d.dps * 0.5;
        sum += share;
        contributors.push({ sourceId: d.sourceId, share });
        d.time -= 0.5;
        if (d.time > 0) keep.push(d);
      }
      e.dots[channel] = keep;
      if (sum > 0 && e.hp > 0) {
        const dealt = damageEnemy(e, sum, { kind: 'true' });
        for (const c of contributors) onDotDamage?.(c.sourceId, dealt * c.share / sum);
      }
    }
  }

  if (e.stunImmuneTime > 0) e.stunImmuneTime = Math.max(0, e.stunImmuneTime - dt);
  if (e.stunTime > 0) {
    e.stunTime = Math.max(0, e.stunTime - dt);
    if (e.stunTime === 0) e.stunImmuneTime = CONTROL_LIMITS[enemyTier(e)].immune;
    return false;
  }
  if (e.slowTime > 0) {
    e.slowTime = Math.max(0, e.slowTime - dt);
    if (e.slowTime === 0) e.slowFactor = 1;
  }

  const speedPx = e.speed * e.slowFactor;
  e.progress += (speedPx / Math.max(1, TRACK_LENGTH_WORLD)) * dt;
  // v4.7 环形跑道：怪物走完一圈回到起点继续循环，不会离场。
  // 杀不死的怪一直跑，反复经过塔可被重复攻击；判负只看场上总数（见 GameEngine）。
  let looped = false;
  if (e.progress >= 1) {
    e.progress = e.progress % 1;
    looped = true;
  }
  const pos = trackPosAt(e.progress);
  e.x = pos.x * WORLD_WIDTH;
  e.y = pos.y * WORLD_HEIGHT;
  // 返回值语义变更：true=本帧刚绕完一圈（供演出用），不再代表"离场/漏怪"。
  return looped;
}

export type DamageKind = 'physical' | 'magic' | 'true';

export interface DamageOptions {
  kind?: DamageKind;
  /** 等价于真伤（用于斩杀/固定穿透），仍受无敌与阶段保护约束 */
  ignoreArmor?: boolean;
  armorShred?: number;
  magicResistShred?: number;
}

/** 对敌人造成伤害，返回有效伤害（不超过命中前剩余生命） */
export function damageEnemy(e: EnemyInstance, amount: number, opts: DamageOptions = {}): number {
  let actual = amount;
  const kind = opts.ignoreArmor ? 'true' : (opts.kind ?? 'physical');
  if (kind === 'physical') {
    const armor = Math.max(0, e.armor - (opts.armorShred ?? e.armorShred ?? 0));
    actual = amount * 120 / (120 + armor);
  } else if (kind === 'magic') {
    const resist = Math.max(0, Math.min(0.95,
      e.magicResist - (opts.magicResistShred ?? e.magicResistShred ?? 0)));
    actual = amount * (1 - resist);
  }
  actual = Math.max(0, Math.min(actual, e.hp));
  e.hp -= actual;
  return actual;
}

/** 附加 DOT：同源刷新时长不叠 DPS；不同源每通道取伤害最高的两份 */
export function applyDot(
  e: EnemyInstance, channel: DotChannel, sourceId: string, dps: number, seconds: number,
): void {
  if (dps <= 0 || seconds <= 0) return;
  const list = e.dots[channel];
  const same = list.find(d => d.sourceId === sourceId);
  if (same) {
    same.dps = Math.max(same.dps, dps);
    same.time = Math.max(same.time, seconds);
    return;
  }
  list.push({ sourceId, dps, time: seconds });
  list.sort((a, b) => b.dps - a.dps);
  if (list.length > 2) list.length = 2;
}

/** 减速：只取最强一项，按精英/Boss 分级设下限，到期恢复 */
export function applySlow(e: EnemyInstance, factor: number, seconds: number): void {
  const floor = CONTROL_LIMITS[enemyTier(e)].slowFloor;
  const capped = Math.max(floor, Math.min(1, factor));
  if (capped < e.slowFactor || e.slowTime <= 0) {
    e.slowFactor = capped;
    e.slowTime = Math.max(e.slowTime, seconds);
  }
}

/** 硬控：分级时长上限 + 结束后免疫，免疫期不刷新不叠加 */
export function applyStun(e: EnemyInstance, seconds: number): boolean {
  if (e.stunImmuneTime > 0 || e.stunTime > 0) return false;
  const limit = CONTROL_LIMITS[enemyTier(e)];
  const raw = enemyTier(e) === 'boss' ? Math.min(seconds * 0.3, limit.stun) : seconds;
  e.stunTime = Math.max(0, Math.min(limit.stun, raw));
  return e.stunTime > 0;
}

/** 击退以路径距离表示；同一目标 4 秒最多一次；Boss 改为 0.2 秒短顿并仍受免疫 */
export function applyKnockback(e: EnemyInstance, pathPx: number, now: number): void {
  if (now - e.lastKnockbackAt < 4) return;
  e.lastKnockbackAt = now;
  if (e.config.isBoss) {
    if (e.stunImmuneTime <= 0 && e.stunTime <= 0) {
      e.stunTime = 0.2;
      e.stunImmuneTime = CONTROL_LIMITS.boss.immune;
    }
    return;
  }
  e.progress = Math.max(0, e.progress - pathPx / Math.max(1, TRACK_LENGTH_WORLD));
  const pos = trackPosAt(e.progress);
  e.x = pos.x * WORLD_WIDTH;
  e.y = pos.y * WORLD_HEIGHT;
}
