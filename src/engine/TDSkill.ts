// ============================================================
// TDSkill.ts —— v4.2 TD 技能字段结算（对齐 master _select_by/_shape_hits）
// 纯 TS。shape 判定用向量点积/叉积，先按射程筛候选再按形状筛命中。
// ============================================================
import type { EnemyInstance, SkillSelector, SkillShape } from '@/types';

export interface ShapeOrigin {
  x: number;
  y: number;
}

/** 单位向量点积 */
function dot(ax: number, ay: number, bx: number, by: number): number { return ax * bx + ay * by; }
/** 二维叉积模长 */
function cross(ax: number, ay: number, bx: number, by: number): number { return Math.abs(ax * by - ay * bx); }
function norm(x: number, y: number): number { return Math.hypot(x, y) || 1; }

/**
 * 按 selector 从候选（已按射程过滤）中选择目标。
 * 对齐 master td-skill-system.md §3。
 */
export function selectBySelector(
  candidates: EnemyInstance [],
  selector: SkillSelector | undefined,
  origin: ShapeOrigin,
  count = 1,
): EnemyInstance[] {
  const list = candidates.filter(e => e.hp > 0);
  if (list.length === 0) return [];
  const s = selector ?? 'target';
  let sorted: EnemyInstance[];
  switch (s) {
    case 'front':
      sorted = [...list].sort((a, b) => b.progress - a.progress);
      break;
    case 'strongest':
      sorted = [...list].sort((a, b) => b.hp - a.hp);
      break;
    case 'lowestHp':
      sorted = [...list].sort((a, b) => (a.hp / a.maxHp) - (b.hp / b.maxHp));
      break;
    case 'densest': {
      // 选择周围敌人最多的那个点
      const density = (e: EnemyInstance) => list.filter(o => Math.hypot(o.x - e.x, o.y - e.y) <= 90).length;
      sorted = [...list].sort((a, b) => density(b) - density(a));
      break;
    }
    case 'slowed':
      sorted = [...list].sort((a, b) => (b.slowFactor < 1 ? 1 : 0) - (a.slowFactor < 1 ? 1 : 0) || b.progress - a.progress);
      break;
    case 'nearest':
    case 'target':
    default:
      sorted = [...list].sort((a, b) =>
        Math.hypot(a.x - origin.x, a.y - origin.y) - Math.hypot(b.x - origin.x, b.y - origin.y));
      break;
  }
  return sorted.slice(0, Math.max(1, count));
}

/**
 * 按 shape 判定命中（候选先按射程筛）。
 * - circle：落点 radius 内
 * - fan：以 origin→target 方向为轴，angle 度扇形，长度 radius
 * - line：origin→target 方向，长 radius，宽 width 线段
 * - ring：目标点 radius 环形，内外差 width
 * - single / chain：仅目标本身
 */
export function shapeHits(
  shape: SkillShape | undefined,
  origin: ShapeOrigin,
  target: EnemyInstance,
  candidates: EnemyInstance[],
  radius: number,
  angleDeg = 90,
  width = 24,
  maxTargets = 99,
): EnemyInstance[] {
  const s = shape ?? 'single';
  const list = candidates.filter(e => e.hp > 0);
  let hits: EnemyInstance[];

  if (s === 'single' || s === 'chain') {
    hits = [target];
  } else if (s === 'circle') {
    hits = list.filter(e => Math.hypot(e.x - target.x, e.y - target.y) <= radius);
    if (!hits.includes(target)) hits.unshift(target);
  } else if (s === 'fan') {
    const dx = target.x - origin.x;
    const dy = target.y - origin.y;
    const len = norm(dx, dy);
    const ux = dx / len;
    const uy = dy / len;
    const cosHalf = Math.cos((angleDeg / 2) * Math.PI / 180);
    hits = list.filter(e => {
      const ex = e.x - origin.x;
      const ey = e.y - origin.y;
      const d = norm(ex, ey);
      if (d > radius || d === 0) return false;
      const c = dot(ex, ey, ux, uy) / d;
      return c >= cosHalf;
    });
    if (!hits.includes(target)) hits.unshift(target);
  } else if (s === 'line') {
    const dx = target.x - origin.x;
    const dy = target.y - origin.y;
    const len = norm(dx, dy);
    const ux = dx / len;
    const uy = dy / len;
    hits = list.filter(e => {
      const ex = e.x - origin.x;
      const ey = e.y - origin.y;
      const along = dot(ex, ey, ux, uy);
      if (along < 0 || along > radius) return false;
      return cross(ex, ey, ux, uy) <= width;
    });
    if (!hits.includes(target)) hits.unshift(target);
  } else if (s === 'ring') {
    hits = list.filter(e => {
      const d = Math.hypot(e.x - target.x, e.y - target.y);
      return d <= radius && d >= Math.max(0, radius - width);
    });
  } else {
    hits = [target];
  }

  return hits.slice(0, Math.max(1, maxTargets));
}
