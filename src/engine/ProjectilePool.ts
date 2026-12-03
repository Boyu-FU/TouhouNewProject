// ============================================================
// ProjectilePool.ts —— 子弹对象池
// 纯 TS，严禁 DOM/React/Canvas API
// ============================================================
import type { EnemyInstance, Projectile } from '@/types';

const POOL_MAX = 400;
const _free: Projectile[] = [];
let _id = 0;

/** 从池里获取或新建一颗子弹 */
export function acquireProjectile(
  x: number,
  y: number,
  target: EnemyInstance | null,
  damage: number,
  speed: number,
  color: string,
  owner: string,
  opts: { piercing?: number; splash?: number } = {},
): Projectile {
  const p = _free.pop() ?? ({} as Projectile);
  p.id = `P_${++_id}`;
  p.x = x;
  p.y = y;
  p.targetId = target ? target.id : null;
  p.damage = damage;
  p.speed = speed;
  p.color = color;
  p.owner = owner;
  p.piercing = opts.piercing ?? 0;
  p.splash = opts.splash ?? 0;
  p.alive = true;

  if (target) {
    const dx = target.x - x;
    const dy = target.y - y;
    const d = Math.max(1, Math.hypot(dx, dy));
    p.vx = (dx / d) * speed;
    p.vy = (dy / d) * speed;
  } else {
    p.vx = 0;
    p.vy = -speed;
  }
  return p;
}

/** 回收一颗子弹 */
export function releaseProjectile(p: Projectile) {
  if (_free.length < POOL_MAX) {
    _free.push(p);
  }
  p.alive = false;
}

/** 更新所有子弹，处理命中与穿透。
 *  @returns 本帧需要命中的 (projectile, enemy) 列表，由 GameEngine 消费结算。
 */
export interface HitEvent { projectile: Projectile; enemy: EnemyInstance }

export function updateProjectiles(
  projectiles: Projectile[],
  enemies: EnemyInstance[],
  dt: number,
): HitEvent[] {
  const hits: HitEvent[] = [];
  const enemyMap = new Map<string, EnemyInstance>();
  for (const e of enemies) enemyMap.set(e.id, e);

  for (const p of projectiles) {
    if (!p.alive) continue;
    p.x += p.vx * dt;
    p.y += p.vy * dt;

    // 跟踪目标（若仍存活）
    if (p.targetId) {
      const target = enemyMap.get(p.targetId);
      if (target) {
        const dx = target.x - p.x;
        const dy = target.y - p.y;
        const d = Math.max(1, Math.hypot(dx, dy));
        p.vx = (dx / d) * p.speed;
        p.vy = (dy / d) * p.speed;
      }
    }

    // 命中检测（简单半径 8px）
    for (const e of enemies) {
      if (!enemyMap.has(e.id)) continue;
      const dx = e.x - p.x;
      const dy = e.y - p.y;
      const hitR = e.config.size + 8;
      if (dx * dx + dy * dy < hitR * hitR) {
        hits.push({ projectile: p, enemy: e });
        if (p.piercing > 0) {
          p.piercing--;
          // 让该敌人不再重复当目标
          enemyMap.delete(e.id);
        } else {
          p.alive = false;
        }
        break;
      }
    }

    // 越界回收
    if (p.x < -20 || p.x > 2000 || p.y < -20 || p.y > 2000) {
      p.alive = false;
    }
  }
  return hits;
}
