// ============================================================
// ArenaRenderer.ts —— 保卫萝卜式 2.5D 卡通战场
// 地面与道路横平竖直，立体感来自道具厚度、阴影与直立单位
// ============================================================
import type { EnemyInstance, GridCell, Projectile, SummonInstance } from '@/types';
import { CORE_INDEX, WORLD_WIDTH, WORLD_HEIGHT } from '@/types';
import { RARITY_COLORS, gridCenter, currentAttack } from '@/engine/TowerEntity';
import { TRACK_POINTS, trackPosAt } from '@/engine/EnemyEntity';
import type { SynergySnapshot } from '@/engine/SynergyManager';
import type { VfxEvent, Particle } from './VfxSystem';

export interface FloatText {
  x: number; y: number; text: string; color: string; life: number; vy: number;
}

export interface RenderState {
  width: number;
  height: number;
  grid: GridCell[];
  enemies: EnemyInstance[];
  projectiles: Projectile[];
  summons?: SummonInstance[];
  floats: FloatText[];
  vfx?: readonly VfxEvent[];
  particles?: readonly Particle[];
  hoveredGridIndex?: number | null;
  synergy: SynergySnapshot | null;
  portraits?: Map<string, HTMLImageElement>;
  /** 场上单位使用的全身 Q 版小人 */
  chibis?: Map<string, HTMLImageElement>;
  nextWaveCountdown?: number;
  autoNextWave?: boolean;
  waveActive?: boolean;
  nextWave?: number;
  gameOver?: boolean;
  /** 引擎累计秒数，用于计算龙威封印剩余时间 */
  elapsed?: number;
}

const INK = '#4a3525';
const PAPER = '#fffdf6';

/** 世界坐标 → 屏幕：等比缩放 + letterbox，逻辑世界恒为 480×360 */
export interface Viewport { scale: number; offsetX: number; offsetY: number }

export function getViewport(cssW: number, cssH: number): Viewport {
  const scale = Math.min(cssW / WORLD_WIDTH, cssH / WORLD_HEIGHT);
  return {
    scale,
    offsetX: (cssW - WORLD_WIDTH * scale) / 2,
    offsetY: (cssH - WORLD_HEIGHT * scale) / 2,
  };
}

/** 保留投影接口但不再斜切地面：保卫萝卜式平面布局 */
function project(x: number, y: number, _w: number, _h: number) {
  return { x, y };
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath(); ctx.roundRect(x, y, w, h, r);
}

function shade(hex: string, amount: number): string {
  const clean = hex.replace('#', '');
  const full = clean.length === 3 ? clean.split('').map(c => c + c).join('') : clean;
  const num = parseInt(full, 16);
  const r = Math.max(0, Math.min(255, Math.round((num >> 16) + 255 * amount)));
  const g = Math.max(0, Math.min(255, Math.round(((num >> 8) & 0xff) + 255 * amount)));
  const b = Math.max(0, Math.min(255, Math.round((num & 0xff) + 255 * amount)));
  return `rgb(${r},${g},${b})`;
}

/** 小花 / 小草丛 */
function flower(ctx: CanvasRenderingContext2D, x: number, y: number, s: number, color: string) {
  ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
  ctx.fillStyle = 'rgba(40,80,30,0.2)';
  ctx.beginPath(); ctx.ellipse(1, 3, 5, 2, 0, 0, Math.PI * 2); ctx.fill();
  for (let i = 0; i < 5; i++) {
    const a = (Math.PI * 2 / 5) * i;
    ctx.fillStyle = color;
    ctx.beginPath(); ctx.arc(Math.cos(a) * 4, Math.sin(a) * 4, 3.2, 0, Math.PI * 2); ctx.fill();
  }
  ctx.fillStyle = '#ffd93d';
  ctx.beginPath(); ctx.arc(0, 0, 2.4, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

/** 卡通小树：树干 + 三层树冠 + 高光 */
function tree(ctx: CanvasRenderingContext2D, x: number, y: number, scale = 1) {
  ctx.save(); ctx.translate(x, y); ctx.scale(scale, scale);
  ctx.fillStyle = 'rgba(35,70,30,0.25)';
  ctx.beginPath(); ctx.ellipse(2, 4, 15, 6, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#9a6438'; ctx.strokeStyle = INK; ctx.lineWidth = 2;
  roundRect(ctx, -4, -6, 8, 14, 3); ctx.fill(); ctx.stroke();
  const layers: Array<[number, number, string]> = [
    [0, -18, '#4fa34a'], [-11, -10, '#62bb52'], [11, -10, '#62bb52'], [0, -10, '#78cf5f'],
  ];
  for (const [dx, dy, c] of layers) {
    ctx.fillStyle = c; ctx.beginPath(); ctx.arc(dx, dy, 12, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = INK; ctx.lineWidth = 2; ctx.stroke();
  }
  ctx.fillStyle = 'rgba(255,255,255,0.35)';
  ctx.beginPath(); ctx.ellipse(-5, -22, 5, 3, -0.4, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

/** 小蘑菇 */
function mushroom(ctx: CanvasRenderingContext2D, x: number, y: number, scale = 1) {
  ctx.save(); ctx.translate(x, y); ctx.scale(scale, scale);
  ctx.fillStyle = 'rgba(35,70,30,0.2)';
  ctx.beginPath(); ctx.ellipse(1, 3, 9, 3, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#fff3d6'; ctx.strokeStyle = INK; ctx.lineWidth = 2;
  roundRect(ctx, -3, -4, 6, 8, 2); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#ff6b6b';
  ctx.beginPath(); ctx.arc(0, -4, 9, Math.PI, 0); ctx.lineTo(9, -4); ctx.lineTo(-9, -4); ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#fff';
  ctx.beginPath(); ctx.arc(-3, -7, 1.8, 0, Math.PI * 2); ctx.arc(3, -6, 1.5, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

/** 胡萝卜（保卫萝卜标志元素） */
function carrot(ctx: CanvasRenderingContext2D, x: number, y: number, scale = 1) {
  ctx.save(); ctx.translate(x, y); ctx.scale(scale, scale);
  ctx.fillStyle = 'rgba(35,70,30,0.22)';
  ctx.beginPath(); ctx.ellipse(1, 8, 11, 4, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#4fa34a'; ctx.strokeStyle = INK; ctx.lineWidth = 2;
  for (const dx of [-5, 0, 5]) {
    ctx.beginPath(); ctx.moveTo(dx * 0.3, -6); ctx.lineTo(dx, -18); ctx.lineTo(dx + 3, -6); ctx.closePath(); ctx.fill(); ctx.stroke();
  }
  const g = ctx.createLinearGradient(-8, -4, 8, 8);
  g.addColorStop(0, '#ffb057'); g.addColorStop(1, '#f47b2e');
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.moveTo(-8, -5); ctx.lineTo(8, -5); ctx.lineTo(0, 10); ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,0.6)'; ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.moveTo(-3, -2); ctx.lineTo(-1, 4); ctx.moveTo(3, -2); ctx.lineTo(5, 3); ctx.stroke();
  ctx.restore();
}

/** 草地浮岛 + 花草树木装饰 */
export function clear(ctx: CanvasRenderingContext2D, w: number, h: number) {
  const sky = ctx.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, '#b9eaff'); sky.addColorStop(1, '#7cc9ee');
  ctx.fillStyle = sky; ctx.fillRect(0, 0, w, h);

  // 云
  const t = Date.now() / 6000;
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  for (let i = 0; i < 3; i++) {
    const cx = ((i * 0.42 + t * 0.015) % 1.3 - 0.15) * w;
    const cy = (0.03 + i * 0.04) * h;
    ctx.beginPath(); ctx.arc(cx, cy, 11, 0, Math.PI * 2);
    ctx.arc(cx + 14, cy - 5, 15, 0, Math.PI * 2);
    ctx.arc(cx + 31, cy, 10, 0, Math.PI * 2); ctx.fill();
  }

  const pad = 7, depth = 16, r = 26;
  const x = pad, y = pad, iw = w - pad * 2, ih = h - pad * 2 - depth;

  // 岛投影与侧面
  ctx.fillStyle = 'rgba(40,80,70,0.25)';
  ctx.beginPath(); ctx.ellipse(w / 2, h - 3, iw * 0.48, 12, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#4a9a3e';
  roundRect(ctx, x + 3, y + depth, iw, ih, r); ctx.fill();
  const front = ctx.createLinearGradient(0, y + ih, 0, y + ih + depth);
  front.addColorStop(0, '#63b04f'); front.addColorStop(1, '#3d8734');
  ctx.fillStyle = front; ctx.strokeStyle = INK; ctx.lineWidth = 3;
  roundRect(ctx, x, y, iw, ih + depth, r); ctx.fill(); ctx.stroke();

  // 顶面草地
  const top = ctx.createLinearGradient(0, y, 0, y + ih);
  top.addColorStop(0, '#b6ed87'); top.addColorStop(1, '#7bcc60');
  ctx.fillStyle = top; ctx.strokeStyle = INK; ctx.lineWidth = 3;
  roundRect(ctx, x, y, iw, ih, r); ctx.fill(); ctx.stroke();

  // 草地格纹
  ctx.save();
  roundRect(ctx, x, y, iw, ih, r); ctx.clip();
  ctx.fillStyle = 'rgba(255,255,255,0.08)';
  const tile = 26;
  for (let gy = y; gy < y + ih; gy += tile) {
    for (let gx = x + ((gy - y) / tile % 2) * tile / 2; gx < x + iw; gx += tile) {
      ctx.fillRect(gx, gy, tile / 2, tile / 2);
    }
  }
  ctx.restore();

  // 装饰（不挡核心玩法区）
  tree(ctx, w * 0.09, h * 0.16, 0.75);
  tree(ctx, w * 0.91, h * 0.16, 0.75);
  tree(ctx, w * 0.08, h * 0.82, 0.7);
  tree(ctx, w * 0.92, h * 0.82, 0.7);
  mushroom(ctx, w * 0.18, h * 0.5, 0.8);
  mushroom(ctx, w * 0.82, h * 0.5, 0.8);
  carrot(ctx, w * 0.5, h * 0.87, 0.85);
  for (const [nx, ny, s, c] of [
    [0.16, 0.12, 0.8, '#ffb3c1'], [0.84, 0.12, 0.8, '#ffffff'],
    [0.2, 0.88, 0.9, '#ffe08a'], [0.8, 0.88, 0.9, '#ff9ecd'],
    [0.42, 0.08, 0.7, '#ffffff'], [0.62, 0.08, 0.7, '#ffd1dc'],
  ] as Array<[number, number, number, string]>) flower(ctx, nx * w, ny * h, s, c);
}

function trackPath(ctx: CanvasRenderingContext2D, w: number, h: number, dy = 0) {
  ctx.beginPath();
  for (let i = 0; i < TRACK_POINTS.length - 1; i++) {
    const a = TRACK_POINTS[i], b = TRACK_POINTS[i + 1];
    if (i === 0) ctx.moveTo(a.x * w, a.y * h + dy);
    else ctx.lineTo(a.x * w, a.y * h + dy);
    ctx.lineTo(b.x * w, b.y * h + dy);
  }
  ctx.closePath();
}

/** 横平竖直的环形沙路（保卫萝卜式传送带） */
export function drawTrack(ctx: CanvasRenderingContext2D, w: number, h: number) {
  ctx.save();
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';

  // 厚度侧壁
  ctx.lineWidth = 46; ctx.strokeStyle = 'rgba(40,80,35,0.28)';
  trackPath(ctx, w, h, 14); ctx.stroke();
  ctx.lineWidth = 44; ctx.strokeStyle = '#9a6438';
  trackPath(ctx, w, h, 8); ctx.stroke();
  ctx.lineWidth = 44; ctx.strokeStyle = '#c98c4c';
  trackPath(ctx, w, h, 4); ctx.stroke();

  // 顶面：棕边 + 沙色路面 + 高光
  for (const [width, color] of [[48, INK], [40, '#e8b46a'], [32, '#ffe6ae']] as Array<[number, string]>) {
    ctx.lineWidth = width; ctx.strokeStyle = color;
    trackPath(ctx, w, h); ctx.stroke();
  }
  ctx.lineWidth = 10; ctx.strokeStyle = 'rgba(255,255,255,0.4)';
  trackPath(ctx, w, h); ctx.stroke();

  // 传送带横纹
  ctx.lineWidth = 2; ctx.strokeStyle = 'rgba(180,125,60,0.45)';
  for (let i = 0; i < 30; i++) {
    const t = i / 30;
    const a = trackPosAt(t), b = trackPosAt((t + 0.012) % 1);
    ctx.beginPath();
    ctx.moveTo(a.x * w, a.y * h);
    ctx.lineTo(b.x * w, b.y * h);
    ctx.stroke();
  }
  // 中线虚线
  ctx.lineWidth = 2; ctx.strokeStyle = 'rgba(170,115,55,0.8)';
  ctx.setLineDash([9, 11]); trackPath(ctx, w, h); ctx.stroke(); ctx.setLineDash([]);

  // 路缘石
  for (const t of [0.06, 0.18, 0.3, 0.44, 0.58, 0.7, 0.82, 0.94]) {
    const p = trackPosAt(t);
    ctx.fillStyle = '#fff3cf'; ctx.strokeStyle = INK; ctx.lineWidth = 1.5;
    roundRect(ctx, p.x * w - 3, p.y * h - 3, 6, 6, 2); ctx.fill(); ctx.stroke();
  }
  // 方向箭头
  ctx.fillStyle = 'rgba(200,120,50,0.85)';
  for (const t of [0.12, 0.26, 0.38, 0.52, 0.66, 0.8, 0.9]) {
    const a = trackPosAt(t), b = trackPosAt((t + 0.008) % 1);
    const angle = Math.atan2((b.y - a.y) * h, (b.x - a.x) * w);
    ctx.save(); ctx.translate(a.x * w, a.y * h); ctx.rotate(angle);
    ctx.beginPath(); ctx.moveTo(7, 0); ctx.lineTo(-3, -4.5); ctx.lineTo(-3, 4.5);
    ctx.closePath(); ctx.fill(); ctx.restore();
  }
  ctx.restore();
}

/** 带垂直厚度的立体小地块 */
function drawBlock(ctx: CanvasRenderingContext2D, x: number, y: number, size: number, depth: number,
  top: string, right: string, front: string) {
  const r = 11;
  const left = x - size / 2, ty = y - size / 2;
  ctx.fillStyle = 'rgba(35,65,30,0.24)';
  ctx.beginPath(); ctx.ellipse(x + 3, y + size / 2 + 8, size * 0.46, 8, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = right;
  roundRect(ctx, left + 3, ty + depth, size, size, r); ctx.fill();
  ctx.fillStyle = front;
  roundRect(ctx, left, ty + depth, size, size - depth, r); ctx.fill();
  const g = ctx.createLinearGradient(left, ty, left + size, ty + size);
  g.addColorStop(0, '#ffffff55'); g.addColorStop(1, '#00000015');
  ctx.fillStyle = top; ctx.strokeStyle = INK; ctx.lineWidth = 2.5;
  roundRect(ctx, left, ty, size, size, r); ctx.fill(); ctx.stroke();
  ctx.fillStyle = g; roundRect(ctx, left, ty, size, size, r); ctx.fill();
}

/** 横平竖直的 3×3 建造平台 */
export function drawGrid(ctx: CanvasRenderingContext2D, state: RenderState) {
  const { width: w, height: h, grid, synergy } = state;
  // 竖屏：棋子更大、间距更小
  const size = Math.min(84, w * 0.27, h * 0.19);
  const now = Date.now() / 1000;

  for (const c of grid) {
    const { x, y } = gridCenter(c.index);
    ctx.save(); ctx.translate(x, y);

    if (!c.unlocked) {
      drawBlock(ctx, 0, 0, size, 12, '#ffb3c1', '#d66d86', '#e88ba2');
      ctx.fillStyle = '#ff6b81';
      ctx.fillRect(-size / 2, -4, size, 8); ctx.fillRect(-4, -size / 2, 8, size);
      // 锁图标：价格不在格子上显示，点击后由确认框给出（按解封次数递增）
      ctx.fillStyle = '#ffd93d'; ctx.strokeStyle = INK; ctx.lineWidth = 2;
      roundRect(ctx, -11, -10, 22, 20, 6); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.arc(0, -10, 6, Math.PI, 0); ctx.stroke();
      ctx.fillStyle = PAPER; ctx.strokeStyle = INK;
      roundRect(ctx, -18, size / 2 - 9, 36, 18, 9); ctx.fill(); ctx.stroke();
      ctx.fillStyle = INK; ctx.font = 'bold 9px sans-serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText('点击解锁', 0, size / 2);
    } else if (c.index === CORE_INDEX) {
      const glow = ctx.createRadialGradient(0, 0, 4, 0, 0, size);
      glow.addColorStop(0, 'rgba(255,217,61,0.85)'); glow.addColorStop(1, 'rgba(255,217,61,0)');
      ctx.fillStyle = glow; ctx.fillRect(-size, -size, size * 2, size * 2);
      drawBlock(ctx, 0, 3, size + 6, 16, '#f2c96e', '#b78036', '#d99d49');
      drawBlock(ctx, 0, -2, size - 2, 11, '#ffe9a8', '#c99a4a', '#e8bb68');
      // 鸟居
      ctx.fillStyle = '#e8563f'; ctx.strokeStyle = INK; ctx.lineWidth = 2;
      for (const dx of [-14, 14]) {
        roundRect(ctx, dx - 4, -size / 2 - 2, 8, size / 2 + 8, 3); ctx.fill(); ctx.stroke();
        ctx.fillStyle = 'rgba(255,255,255,0.28)'; ctx.fillRect(dx - 3, -size / 2 - 1, 2, size / 2 + 5);
        ctx.fillStyle = '#e8563f';
      }
      ctx.strokeStyle = '#e8563f'; ctx.lineWidth = 6;
      ctx.beginPath(); ctx.moveTo(-size / 2 - 2, -size / 2);
      ctx.quadraticCurveTo(0, -size / 2 - 12, size / 2 + 2, -size / 2); ctx.stroke();
    } else {
      drawBlock(ctx, 0, 0, size, 10, '#87d56a', '#4e9940', '#66b851');
      if (!c.unit) {
        // 小苗 + 加号：典型保卫萝卜建造位
        ctx.strokeStyle = '#4a3525'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(0, 6); ctx.lineTo(0, -2); ctx.stroke();
        ctx.fillStyle = '#4fa34a';
        ctx.beginPath(); ctx.ellipse(-5, -4, 5, 3, -0.5, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.ellipse(5, -7, 5, 3, 0.5, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = 'rgba(74,53,37,0.45)'; ctx.font = 'bold 13px sans-serif';
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('+', 0, 12);
      }
    }

    if (state.hoveredGridIndex === c.index) {
      ctx.strokeStyle = '#4ecdc4'; ctx.lineWidth = 3; ctx.setLineDash([5, 4]);
      roundRect(ctx, -size / 2 - 3, -size / 2 - 3, size + 6, size + 6, 15); ctx.stroke();
      ctx.setLineDash([]);
      if (c.unit) {
        ctx.fillStyle = 'rgba(78,205,196,0.14)';
        ctx.beginPath(); ctx.arc(0, 0, c.unit.config.range, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = 'rgba(78,205,196,0.7)'; ctx.lineWidth = 2; ctx.stroke();
      }
    }
    ctx.restore();
  }

  if (synergy?.sevenTierFaction) {
    const p = project(w / 2, h / 2, w, h);
    const rx = Math.min(w, h) * 0.44;
    const colors = ['#ff6b6b', '#ffd93d', '#4ecdc4', '#a66cff'];
    for (let i = 0; i < 4; i++) {
      ctx.strokeStyle = colors[i]; ctx.lineWidth = 3; ctx.globalAlpha = 0.65;
      ctx.beginPath(); ctx.arc(p.x, p.y + 6, rx + i * 3, now + i, now + i + Math.PI * 1.4); ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }
}

/** 出怪口：立在路面上的 3D 山洞 */
function drawGate(ctx: CanvasRenderingContext2D, w: number, h: number) {
  const p = project(w / 2, h * 0.06, w, h);
  ctx.save(); ctx.translate(p.x, p.y - 8);
  ctx.fillStyle = 'rgba(35,60,30,0.3)';
  ctx.beginPath(); ctx.ellipse(2, 14, 30, 10, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#7a4f24';
  ctx.beginPath(); ctx.arc(4, 2, 26, Math.PI, 0); ctx.lineTo(30, 18); ctx.lineTo(-22, 18); ctx.closePath(); ctx.fill();
  ctx.fillStyle = INK;
  ctx.beginPath(); ctx.arc(0, 0, 26, Math.PI, 0); ctx.lineTo(26, 16); ctx.lineTo(-26, 16); ctx.closePath(); ctx.fill();
  const cave = ctx.createRadialGradient(-6, -8, 2, 0, 0, 24);
  cave.addColorStop(0, '#c08cff'); cave.addColorStop(0.55, '#8555c0'); cave.addColorStop(1, '#4d2b78');
  ctx.fillStyle = cave;
  ctx.beginPath(); ctx.arc(0, 0, 20, Math.PI, 0); ctx.lineTo(20, 12); ctx.lineTo(-20, 12); ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.22)'; ctx.fillRect(-22, -2, 5, 14);
  ctx.fillStyle = '#ffffff';
  ctx.beginPath(); ctx.arc(-7, -1, 4.2, 0, Math.PI * 2); ctx.arc(7, -1, 4.2, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = INK;
  ctx.beginPath(); ctx.arc(-6, 0, 2, 0, Math.PI * 2); ctx.arc(8, 0, 2, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = INK; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(26, 16); ctx.lineTo(26, -24); ctx.stroke();
  ctx.fillStyle = '#ff6b6b';
  ctx.beginPath(); ctx.moveTo(26, -24); ctx.lineTo(48, -18); ctx.lineTo(26, -11); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = INK; ctx.lineWidth = 2; ctx.stroke();
  ctx.fillStyle = '#ffffff'; ctx.font = 'bold 8px sans-serif';
  ctx.textAlign = 'center'; ctx.fillText('GO!', 36, -17);
  ctx.restore();
}

/** 立在建造位上的单位牌 */
function drawUnitSprite(ctx: CanvasRenderingContext2D, state: RenderState, cell: GridCell, w: number, h: number) {
  const u = cell.unit!;
  const world = gridCenter(cell.index);
  const p = project(world.x, world.y, w, h);
  const isGold = (u.config.rarity === 'R' || u.config.rarity === 'SR') && u.level >= 3
    || u.config.rarity === 'SSR' || (u.config.rarity === 'N_UPGRADE' && cell.index === CORE_INDEX);
  const bob = isGold ? Math.sin(Date.now() / 400 + cell.index) * 2 : 0;

  ctx.save(); ctx.translate(p.x, p.y);
  // 棋子贴着格子底部摆放（而非居中悬空）：投影落在格子下沿
  ctx.fillStyle = 'rgba(30,50,25,0.3)';
  ctx.beginPath(); ctx.ellipse(2, 32, 20, 7, 0, 0, Math.PI * 2); ctx.fill();
  ctx.translate(0, 16 + bob);

  const ring = ctx.createLinearGradient(-20, -10, 20, 16);
  ring.addColorStop(0, '#fff7cf'); ring.addColorStop(0.5, '#f5d98a'); ring.addColorStop(1, '#b98a3c');
  ctx.fillStyle = ring; ctx.strokeStyle = isGold ? '#ff9f43' : INK; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.ellipse(0, 14, 21, 9, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();

  const chibi = state.chibis?.get(u.config.id);
  if (chibi && chibi.complete && chibi.naturalWidth > 0) {
    // 全身小人立绘：带底座投影、轻微 3D 明暗与边缘高光
    ctx.fillStyle = 'rgba(30,50,25,0.28)';
    ctx.beginPath(); ctx.ellipse(1, 12, 15, 5, 0, 0, Math.PI * 2); ctx.fill();
    const size = 72;
    ctx.drawImage(chibi, -size / 2, -size + 16, size, size);
    const gloss = ctx.createLinearGradient(-22, -42, 22, 12);
    gloss.addColorStop(0, 'rgba(255,255,255,0.28)');
    gloss.addColorStop(0.45, 'rgba(255,255,255,0)');
    gloss.addColorStop(1, 'rgba(40,25,15,0.18)');
    ctx.fillStyle = gloss;
    roundRect(ctx, -size / 2, -size + 16, size, size, 8); ctx.fill();
    ctx.strokeStyle = isGold ? '#ffd93d' : 'rgba(74,53,37,0.55)';
    ctx.lineWidth = 2;
    roundRect(ctx, -size / 2, -size + 16, size, size, 8); ctx.stroke();
  } else {
    ctx.save(); ctx.beginPath(); ctx.arc(0, -5, 17, 0, Math.PI * 2); ctx.clip();
    const portrait = state.portraits?.get(u.config.id);
    if (portrait && portrait.complete && portrait.naturalWidth > 0) {
      const scale = Math.max(34 / portrait.width, 34 / portrait.height);
      const pw = portrait.width * scale, ph = portrait.height * scale;
      ctx.drawImage(portrait, -pw / 2, -5 - ph * 0.42, pw, ph);
    } else {
      ctx.fillStyle = RARITY_COLORS[u.config.rarity];
      ctx.fillRect(-18, -23, 36, 36);
      ctx.fillStyle = '#ffffff'; ctx.font = 'bold 15px sans-serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(u.config.name.slice(0, 1), 0, -5);
    }
    const gloss = ctx.createLinearGradient(-16, -20, 14, 10);
    gloss.addColorStop(0, 'rgba(255,255,255,0.45)'); gloss.addColorStop(0.5, 'rgba(255,255,255,0)');
    ctx.fillStyle = gloss; ctx.fillRect(-18, -23, 36, 36);
    ctx.restore();
    ctx.strokeStyle = isGold ? '#ffd93d' : INK; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(0, -5, 17, 0, Math.PI * 2); ctx.stroke();
  }

  ctx.fillStyle = INK; roundRect(ctx, -18, 11, 36, 14, 7); ctx.fill();
  ctx.fillStyle = '#ffffff'; ctx.font = 'bold 9px sans-serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  const label = u.config.rarity === 'R' || u.config.rarity === 'SR'
    ? '★'.repeat(u.level) : u.config.rarity === 'N_STACK' ? `x${u.stacks ?? 1}` : `Lv${u.level}`;
  ctx.fillText(label, 0, 18);
  if (state.hoveredGridIndex === cell.index) {
    ctx.fillStyle = INK; ctx.font = 'bold 10px sans-serif';
    ctx.fillText(`${u.config.name} ATK${currentAttack(u)}`, 0, -30);
  }
  ctx.restore();
}

/** 站立式 3D 小怪 */
function drawEnemySprite(ctx: CanvasRenderingContext2D, e: EnemyInstance) {
  const r = e.config.size;
  ctx.save();
  ctx.fillStyle = 'rgba(35,60,30,0.32)';
  ctx.beginPath(); ctx.ellipse(2, 2, r * 1.05, r * 0.4, 0, 0, Math.PI * 2); ctx.fill();
  ctx.translate(0, -r * 0.55);

  ctx.fillStyle = shade(e.config.color, -0.28); ctx.strokeStyle = INK; ctx.lineWidth = 1.8;
  for (const dir of [-1, 1]) {
    roundRect(ctx, dir * r * 0.42 - 3, r * 0.15, 6, r * 0.55, 3); ctx.fill(); ctx.stroke();
  }
  for (const dir of [-1, 1]) {
    ctx.save(); ctx.translate(dir * r * 0.85, 0); ctx.rotate(dir * 0.35);
    roundRect(ctx, -3, -r * 0.1, 6, r * 0.55, 3); ctx.fill(); ctx.stroke();
    ctx.restore();
  }
  ctx.fillStyle = e.config.color;
  for (const dir of [-1, 1]) {
    ctx.beginPath(); ctx.moveTo(dir * r * 0.5, -r * 0.55);
    ctx.lineTo(dir * r * 0.9, -r * 1.35); ctx.lineTo(dir * r * 0.12, -r * 0.82);
    ctx.closePath(); ctx.fill(); ctx.stroke();
  }
  const body = ctx.createLinearGradient(-r, -r, r, r);
  body.addColorStop(0, '#ffffff'); body.addColorStop(0.28, e.config.color);
  body.addColorStop(1, shade(e.config.color, -0.38));
  ctx.fillStyle = body; ctx.strokeStyle = INK; ctx.lineWidth = 2;
  roundRect(ctx, -r * 0.78, -r * 0.85, r * 1.56, r * 1.75, r * 0.6); ctx.fill(); ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.35)';
  ctx.beginPath(); ctx.ellipse(-r * 0.32, -r * 0.35, r * 0.24, r * 0.42, -0.2, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath(); ctx.arc(-r * 0.3, -r * 0.28, r * 0.24, 0, Math.PI * 2);
  ctx.arc(r * 0.3, -r * 0.28, r * 0.24, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = INK;
  ctx.beginPath(); ctx.arc(-r * 0.26, -r * 0.24, r * 0.12, 0, Math.PI * 2);
  ctx.arc(r * 0.34, -r * 0.24, r * 0.12, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath(); ctx.arc(-r * 0.29, -r * 0.28, r * 0.04, 0, Math.PI * 2);
  ctx.arc(r * 0.31, -r * 0.28, r * 0.04, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = 'rgba(255,120,140,0.65)';
  ctx.beginPath(); ctx.ellipse(-r * 0.58, r * 0.12, r * 0.17, r * 0.1, 0, 0, Math.PI * 2);
  ctx.ellipse(r * 0.58, r * 0.12, r * 0.17, r * 0.1, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = INK; ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.arc(0, r * 0.02, r * 0.2, 0.2, Math.PI - 0.2); ctx.stroke();
  if (e.config.isBoss) {
    ctx.fillStyle = '#ffd93d'; ctx.strokeStyle = INK; ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-r * 0.7, -r * 0.85); ctx.lineTo(-r * 0.85, -r * 1.6);
    ctx.lineTo(-r * 0.25, -r * 1.1); ctx.lineTo(0, -r * 1.8);
    ctx.lineTo(r * 0.25, -r * 1.1); ctx.lineTo(r * 0.85, -r * 1.6);
    ctx.lineTo(r * 0.7, -r * 0.85); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.55)'; ctx.fillRect(-r * 0.6, -r * 1.35, r * 0.16, r * 0.35);
  }
  if (e.slowFactor < 1) {
    ctx.strokeStyle = '#4ecdc4'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.ellipse(0, r * 0.5, r * 0.9, r * 0.35, 0, 0, Math.PI * 2); ctx.stroke();
  }
  if (e.dots.burn.length > 0) {
    ctx.fillStyle = '#ff8a3d';
    ctx.beginPath();
    ctx.moveTo(r * 0.5, 0); ctx.lineTo(r * 0.8, -r * 0.9); ctx.lineTo(r * 1.05, 0);
    ctx.closePath(); ctx.fill();
  }
  if (e.dots.poison.length > 0) {
    ctx.fillStyle = '#7bd95c';
    ctx.beginPath(); ctx.arc(r * 0.8, -r * 0.9, 4, 0, Math.PI * 2); ctx.fill();
  }
  if (e.dots.bleed.length > 0) {
    ctx.fillStyle = '#9f1239';
    ctx.fillRect(-r * 0.5, -r * 0.95, 3, 7);
    ctx.fillRect(r * 0.4, -r * 0.8, 3, 7);
  }
  ctx.restore();
}

function drawEnemy(ctx: CanvasRenderingContext2D, e: EnemyInstance, w: number, h: number) {
  const p = project(e.x, e.y, w, h);
  drawEnemySprite(ctx, { ...e, x: p.x, y: p.y });
  const r = e.config.size;
  const barW = r * 2.4;
  const bx = p.x, by = p.y - r * 1.9;
  ctx.fillStyle = '#3a2a1c'; roundRect(ctx, bx - barW / 2 - 1, by - 1, barW + 2, 10, 5); ctx.fill();
  ctx.fillStyle = PAPER; roundRect(ctx, bx - barW / 2, by, barW, 8, 4); ctx.fill();
  const ratio = Math.max(0, e.hp / e.maxHp);
  ctx.fillStyle = ratio > 0.5 ? '#5fd46a' : ratio > 0.25 ? '#ffd93d' : '#ff6b6b';
  if (ratio > 0) roundRect(ctx, bx - barW / 2 + 1, by + 1, (barW - 2) * ratio, 6, 3); ctx.fill();
}

function drawProjectile(ctx: CanvasRenderingContext2D, p: Projectile, w: number, h: number) {
  const s = project(p.x, p.y, w, h);
  const sx = project(p.x - p.vx * 0.04, p.y - p.vy * 0.04, w, h);
  ctx.save();
  ctx.strokeStyle = `${p.color}88`; ctx.lineWidth = 5; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(sx.x, sx.y - 5); ctx.lineTo(s.x, s.y - 5); ctx.stroke();
  const r = p.splash > 0 ? 7 : 5;
  const g = ctx.createRadialGradient(s.x - r * 0.35, s.y - r * 0.4, 0.5, s.x, s.y - 5, r);
  g.addColorStop(0, '#ffffff'); g.addColorStop(0.45, p.color); g.addColorStop(1, shade(p.color, -0.25));
  ctx.fillStyle = g; ctx.strokeStyle = 'rgba(255,255,255,0.9)'; ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.arc(s.x, s.y - 5, r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  ctx.restore();
}

function drawFloat(ctx: CanvasRenderingContext2D, f: FloatText, w: number, h: number) {
  const p = project(f.x, f.y, w, h);
  ctx.save();
  ctx.globalAlpha = Math.max(0, Math.min(1, f.life));
  const width = Math.max(30, f.text.length * 9);
  ctx.fillStyle = 'rgba(74,53,37,0.3)'; roundRect(ctx, p.x - width / 2 + 1, p.y - 8, width, 19, 9); ctx.fill();
  ctx.fillStyle = PAPER; ctx.strokeStyle = INK; ctx.lineWidth = 2;
  roundRect(ctx, p.x - width / 2, p.y - 10, width, 19, 9); ctx.fill(); ctx.stroke();
  ctx.fillStyle = f.color === '#f5c842' ? '#e29b12' : f.color;
  ctx.font = 'bold 12px "Nunito", sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(f.text, p.x, p.y);
  ctx.restore();
}

/** 屏幕 CSS 点击坐标 → 固定世界坐标 */
export function screenToWorld(sx: number, sy: number, cssW: number, cssH: number) {
  const v = getViewport(cssW, cssH);
  return { x: (sx - v.offsetX) / v.scale, y: (sy - v.offsetY) / v.scale };
}

/** v3.8 特效语法：不同事件使用不同形状，不只靠颜色区分 */
function drawVfx(ctx: CanvasRenderingContext2D, state: RenderState) {
  const { width: w, height: h } = state;
  const now = Date.now() / 1000;
  for (const e of state.vfx ?? []) {
    const p = project(e.x, e.y, w, h);
    const t = Math.max(0, e.life / e.maxLife);
    ctx.save(); ctx.translate(p.x, p.y); ctx.globalAlpha = t;
    ctx.strokeStyle = e.color; ctx.fillStyle = e.color; ctx.lineWidth = 3;
    switch (e.kind) {
      case 'shot':
        ctx.beginPath(); ctx.arc(0, -6, 3, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.moveTo(-10, -6); ctx.lineTo(0, -6); ctx.stroke();
        break;
      case 'pierce':
        ctx.lineWidth = 4;
        ctx.beginPath(); ctx.moveTo(-e.radius, -20); ctx.lineTo(e.radius, -20); ctx.stroke();
        ctx.beginPath(); ctx.arc(-e.radius, -20, 4, 0, Math.PI * 2); ctx.arc(e.radius, -20, 4, 0, Math.PI * 2); ctx.fill();
        break;
      case 'stun':
        ctx.beginPath(); ctx.ellipse(0, 2, e.radius * 0.6, e.radius * 0.25, 0, 0, Math.PI * 2); ctx.stroke();
        for (const dx of [-8, 0, 8]) {
          ctx.beginPath(); ctx.moveTo(dx, -34); ctx.lineTo(dx - 3, -28); ctx.lineTo(dx + 3, -28); ctx.closePath(); ctx.fill();
        }
        break;
      case 'dot':
        ctx.beginPath(); ctx.moveTo(-6, -8); ctx.lineTo(0, -22); ctx.lineTo(6, -8); ctx.closePath(); ctx.fill();
        break;
      case 'summon':
        ctx.beginPath(); ctx.ellipse(0, 2, 16, 6, 0, 0, Math.PI * 2); ctx.stroke();
        ctx.beginPath(); ctx.arc(0, -18, 6, 0, Math.PI * 2); ctx.stroke();
        break;
      case 'support':
        ctx.lineWidth = 2;
        ctx.beginPath(); ctx.ellipse(0, 2, 22, 8, 0, 0, Math.PI * 2); ctx.stroke();
        ctx.fillRect(-3, -30, 6, 10);
        break;
      case 'execute':
        ctx.strokeStyle = '#f8fafc'; ctx.lineWidth = 5;
        ctx.beginPath(); ctx.moveTo(-26, -34); ctx.lineTo(26, 4); ctx.stroke();
        ctx.beginPath(); ctx.arc(0, -14, 6 * (1 - t), 0, Math.PI * 2); ctx.stroke();
        break;
      case 'ultimate': {
        // 预兆 0.25~0.4s：先画范围轮廓，后回落残光；总时长 ≤1.2s
        const premonition = e.life > e.maxLife * 0.7;
        ctx.globalAlpha = premonition ? 0.35 + t * 0.3 : t * 0.5;
        ctx.lineWidth = premonition ? 2 : 5;
        ctx.beginPath(); ctx.arc(0, -12, Math.min(140, e.radius), 0, Math.PI * 2); ctx.stroke();
        if (!premonition) {
          ctx.globalAlpha = t * 0.18;
          ctx.beginPath(); ctx.arc(0, -12, Math.min(140, e.radius), 0, Math.PI * 2); ctx.fill();
        }
        break;
      }
      case 'quake': {
        // Boss 降临：地裂放射线 + 扩散冲击环
        ctx.lineWidth = 3;
        for (let i = 0; i < 8; i++) {
          const a = (i / 8) * Math.PI * 2;
          const r0 = e.radius * (1 - t) * 0.2;
          const r1 = e.radius * (1 - t * 0.4);
          ctx.beginPath();
          ctx.moveTo(Math.cos(a) * r0, Math.sin(a) * r0 * 0.4);
          ctx.lineTo(Math.cos(a) * r1, Math.sin(a) * r1 * 0.4);
          ctx.stroke();
        }
        ctx.globalAlpha = t * 0.6;
        ctx.beginPath(); ctx.ellipse(0, 0, e.radius * (1 - t * 0.5), e.radius * 0.35 * (1 - t * 0.5), 0, 0, Math.PI * 2); ctx.stroke();
        break;
      }
      case 'enrage': {
        // Boss 半血狂怒：红色脉冲环
        ctx.lineWidth = 5;
        ctx.globalAlpha = t * 0.8;
        ctx.beginPath(); ctx.arc(0, -12, e.radius * (1 - t * 0.5), 0, Math.PI * 2); ctx.stroke();
        ctx.globalAlpha = t * 0.25;
        ctx.beginPath(); ctx.arc(0, -12, e.radius * (1 - t * 0.5), 0, Math.PI * 2); ctx.fill();
        break;
      }
      case 'portal': {
        // 循环怪回到起点：紫色传送环
        ctx.lineWidth = 2;
        ctx.beginPath(); ctx.ellipse(0, 0, e.radius * t, e.radius * 0.4 * t, 0, 0, Math.PI * 2); ctx.stroke();
        break;
      }
      case 'seal': {
        // 龙威封印：地面脉冲环 + 六向锁链（持续 5 秒）
        const fade = Math.min(1, t * 6);
        ctx.globalAlpha = fade * 0.9;
        ctx.lineWidth = 4;
        ctx.beginPath(); ctx.arc(0, 0, e.radius * (1 + 0.06 * Math.sin(now * 3)), 0, Math.PI * 2); ctx.stroke();
        ctx.lineWidth = 3;
        for (let i = 0; i < 6; i++) {
          const a = (i / 6) * Math.PI * 2 + now * 0.25;
          ctx.beginPath();
          ctx.moveTo(Math.cos(a) * e.radius * 0.45, Math.sin(a) * e.radius * 0.45);
          ctx.lineTo(Math.cos(a) * e.radius * 1.15, Math.sin(a) * e.radius * 1.15);
          ctx.stroke();
        }
        break;
      }
    }
    ctx.restore();
  }
  // 粒子层（最后绘制，覆盖在特效之上）
  for (const p of state.particles ?? []) {
    const pos = project(p.x, p.y, w, h);
    ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
    ctx.fillStyle = p.color;
    ctx.fillRect(pos.x - p.size / 2, pos.y - p.size / 2, p.size, p.size);
  }
  ctx.globalAlpha = 1;
}

/** 龙威封印：被封阵眼灰度 + 交叉锁链 + 剩余秒数（画在塔之上） */
export function drawSeals(ctx: CanvasRenderingContext2D, state: RenderState): void {
  const { width: w, height: h, elapsed = 0 } = state;
  const size = Math.min(84, w * 0.27, h * 0.19);
  for (const c of state.grid) {
    const remain = (c.sealedUntil ?? 0) - elapsed;
    if (remain <= 0) continue;
    const { x, y } = gridCenter(c.index);
    ctx.save(); ctx.translate(x, y);
    ctx.fillStyle = 'rgba(38,26,48,0.62)';
    roundRect(ctx, -size / 2, -size / 2, size, size, 11); ctx.fill();
    ctx.strokeStyle = '#24160e'; ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.moveTo(-size * 0.4, -size * 0.4); ctx.lineTo(size * 0.4, size * 0.4);
    ctx.moveTo(size * 0.4, -size * 0.4); ctx.lineTo(-size * 0.4, size * 0.4);
    ctx.stroke();
    ctx.strokeStyle = '#b9a7c9'; ctx.lineWidth = 3; ctx.stroke();
    ctx.fillStyle = '#24160e';
    for (const [dx, dy] of [[-0.26, -0.26], [0, 0], [0.26, 0.26], [0.26, -0.26], [-0.26, 0.26]]) {
      ctx.beginPath(); ctx.arc(dx * size, dy * size, 3, 0, Math.PI * 2); ctx.fill();
    }
    ctx.fillStyle = '#ffd93d'; ctx.font = 'bold 11px sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(`封印 ${remain.toFixed(1)}s`, 0, size / 2 - 7);
    ctx.restore();
  }
}

/** 地面之上的直立对象 */
export function drawActors(ctx: CanvasRenderingContext2D, state: RenderState) {
  const { width: w, height: h } = state;
  drawGate(ctx, w, h);
  for (const c of state.grid) if (c.unit) drawUnitSprite(ctx, state, c, w, h);
  drawSeals(ctx, state); // 龙威封印覆盖在塔上，直观表达"停攻"
  for (const s of state.summons ?? []) {
    const p = project(s.x, s.y, w, h);
    ctx.save(); ctx.translate(p.x, p.y);
    ctx.strokeStyle = '#a855f7'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.ellipse(0, 2, 13, 5, 0, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = '#f3e8ff'; ctx.strokeStyle = INK;
    roundRect(ctx, -7, -20, 14, 20, 5); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#a855f7';
    ctx.beginPath(); ctx.arc(0, -23, 4, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }
  for (const e of state.enemies) drawEnemy(ctx, e, w, h);
  for (const p of state.projectiles) drawProjectile(ctx, p, w, h);
  for (const f of state.floats) drawFloat(ctx, f, w, h);
  drawVfx(ctx, state);
}

/** 自动开波倒计时 */
export function drawCountdownOverlay(ctx: CanvasRenderingContext2D, state: RenderState) {
  if (state.gameOver || state.waveActive || !state.autoNextWave) return;
  const t = state.nextWaveCountdown ?? 0;
  if (t <= 0) return;
  const w = state.width, h = state.height;
  // 竖屏：横幅置于跑道内侧上方中央，避免遮挡顶部洞口
  const cx = w * 0.5, cy = h * 0.17;
  const pulse = 1 + Math.sin(Date.now() / 140) * 0.03;
  ctx.save(); ctx.translate(cx, cy); ctx.scale(pulse, pulse);
  ctx.fillStyle = 'rgba(74,53,37,0.25)'; roundRect(ctx, -80, -16, 164, 40, 20); ctx.fill();
  ctx.fillStyle = PAPER; ctx.strokeStyle = INK; ctx.lineWidth = 3;
  roundRect(ctx, -82, -20, 164, 40, 20); ctx.fill(); ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.6)'; roundRect(ctx, -78, -17, 156, 12, 6); ctx.fill();
  ctx.fillStyle = '#ff6b6b'; ctx.beginPath(); ctx.arc(-62, 0, 10, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#ffffff'; ctx.font = 'bold 12px sans-serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(`${Math.ceil(t)}`, -62, 1);
  ctx.fillStyle = INK; ctx.font = 'bold 13px sans-serif';
  ctx.fillText(`第 ${state.nextWave ?? 1} 波即将来袭`, 10, -5);
  ctx.fillStyle = 'rgba(74,53,37,0.15)'; roundRect(ctx, -48, 6, 116, 5, 3); ctx.fill();
  ctx.fillStyle = '#ffd93d'; roundRect(ctx, -48, 6, 116 * (1 - t / 4), 5, 3); ctx.fill();
  ctx.restore();
}
