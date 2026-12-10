// ============================================================
// VfxSystem.ts —— 特效语法表实现与画质预算（v3.8 §8）
// 粒子上限只限制视觉，不漏结算伤害。
// ============================================================
import type { FloatText } from './ArenaRenderer';

export type VfxKind =
  | 'shot' | 'pierce' | 'stun' | 'dot' | 'summon' | 'support'
  | 'execute' | 'ultimate'
  // v4.5 Boss 演出 / 环形跑道（master 对齐）
  | 'quake' | 'enrage' | 'portal' | 'seal';

export interface VfxEvent {
  kind: VfxKind;
  x: number;
  y: number;
  radius: number;
  life: number;
  maxLife: number;
  color: string;
}

export type Quality = 'high' | 'low';

const BUDGET: Record<Quality, { floats: number; particles: number; fields: number; beams: number }> = {
  high: { floats: 80, particles: 180, fields: 12, beams: 8 },
  low: { floats: 40, particles: 90, fields: 6, beams: 4 },
};

/** 飘字池：低画质合并同目标同 0.2 秒的重复伤害 */
export class FloatTextPool {
  private list: FloatText[] = [];
  quality: Quality = 'high';

  spawn(x: number, y: number, text: string, color: string) {
    if (this.quality === 'low') {
      const recent = this.list.find(f => f.text === text && Math.hypot(f.x - x, f.y - y) < 16 && f.life > 1.0);
      if (recent) { recent.text = `${text}+`; return; }
    }
    this.list.push({ x, y, text, color, life: 1.2, vy: -30 });
    const cap = BUDGET[this.quality].floats;
    while (this.list.length > cap) this.list.shift();
  }

  tick(dt: number) {
    for (const f of this.list) { f.life -= dt; f.y += f.vy * dt; }
    this.list = this.list.filter(f => f.life > 0);
  }

  all(): FloatText[] { return this.list; }
}

/** v4.5 自绘粒子池：环形复用，上限 180（低画质 90） */
export interface Particle {
  x: number; y: number;
  vx: number; vy: number;
  life: number; maxLife: number;
  color: string;
  size: number;
}

export class ParticlePool {
  private list: Particle[] = [];
  private cursor = 0;
  quality: Quality = 'high';

  /** 在 pos 附近喷射 amount 个粒子；超出预算时环形覆盖最旧的 */
  emit(x: number, y: number, color: string, amount: number, speed = 90, life = 0.55) {
    const cap = BUDGET[this.quality].particles;
    for (let i = 0; i < amount; i++) {
      const angle = Math.random() * Math.PI * 2;
      const v = speed * (0.4 + Math.random() * 0.6);
      const p: Particle = {
        x, y,
        vx: Math.cos(angle) * v,
        vy: Math.sin(angle) * v - 20,
        life, maxLife: life,
        color,
        size: 1.5 + Math.random() * 2,
      };
      if (this.list.length < cap) this.list.push(p);
      else { this.list[this.cursor % cap] = p; this.cursor++; }
    }
  }

  tick(dt: number) {
    for (const p of this.list) {
      p.life -= dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 120 * dt; // 轻微重力
    }
    this.list = this.list.filter(p => p.life > 0);
    if (this.cursor >= this.list.length) this.cursor = 0;
  }

  all(): readonly Particle[] { return this.list; }
}

/** 闪光/领域/光束/预兆等视觉事件的统一池 */
export class VfxSystem {
  readonly floats = new FloatTextPool();
  readonly particles = new ParticlePool();
  /** Boss 降临/狂怒地面抖动剩余时间（低画质不抖） */
  seismic = 0;
  private events: VfxEvent[] = [];
  quality: Quality = 'high';

  setQuality(q: Quality) {
    this.quality = q;
    this.floats.quality = q;
    this.particles.quality = q;
    this.trim();
  }

  spawn(kind: VfxKind, x: number, y: number, radius = 30, color = '#f5c842', life = 0.4) {
    const maxLife = kind === 'ultimate' ? Math.min(1.2, Math.max(0.65, life))
      : kind === 'execute' ? Math.min(0.2, Math.max(0.12, life))
        : kind === 'shot' ? Math.min(0.12, Math.max(0.08, life))
          : kind === 'pierce' ? Math.min(0.2, Math.max(0.1, life))
            : kind === 'quake' ? 0.7 : kind === 'enrage' ? 1.0 : kind === 'portal' ? 0.45
            : kind === 'seal' ? 5.0 : life;
    this.events.push({ kind, x, y, radius, life: maxLife, maxLife, color });
    // v4.5：Boss 演出同步触发碎屑粒子 + 地面抖动
    if (kind === 'quake') {
      this.particles.emit(x, y, '#ff8a5c', 14, 140, 0.8);
      this.seismic = 0.45;
    } else if (kind === 'enrage') {
      this.particles.emit(x, y, '#ff4d6d', 12, 120, 0.6);
      this.seismic = Math.max(this.seismic, 0.2);
    }
    this.trim();
  }

  private trim() {
    const b = BUDGET[this.quality];
    const fields = this.events.filter(e => e.kind === 'stun' || e.kind === 'dot' || e.kind === 'summon' || e.kind === 'support');
    const beams = this.events.filter(e => e.kind === 'pierce' || e.kind === 'execute');
    if (fields.length > b.fields) {
      const excess = fields.length - b.fields;
      for (let i = 0; i < excess; i++) {
        const idx = this.events.indexOf(fields[i]);
        if (idx >= 0) this.events.splice(idx, 1);
      }
    }
    if (beams.length > b.beams) {
      const excess = beams.length - b.beams;
      for (let i = 0; i < excess; i++) {
        const idx = this.events.indexOf(beams[i]);
        if (idx >= 0) this.events.splice(idx, 1);
      }
    }
    if (this.events.length > b.particles) this.events.splice(0, this.events.length - b.particles);
  }

  tick(dt: number) {
    for (const e of this.events) e.life -= dt;
    this.events = this.events.filter(e => e.life > 0);
    this.floats.tick(dt);
    this.particles.tick(dt);
    if (this.quality === 'low') this.seismic = 0;
    else this.seismic = Math.max(0, this.seismic - dt);
  }

  all(): readonly VfxEvent[] { return this.events; }
}

/** 三合一闪光（保留旧接口） */
export interface FlashFx { x: number; y: number; r: number; life: number; color: string }
export class FlashFxPool {
  private list: FlashFx[] = [];
  spawn(x: number, y: number, color = '#F5C842') { this.list.push({ x, y, r: 30, life: 0.5, color }); }
  tick(dt: number) { for (const f of this.list) { f.life -= dt; f.r += dt * 80; } this.list = this.list.filter(f => f.life > 0); }
  all(): FlashFx[] { return this.list; }
}

/** 7羁绊全屏流光（保留旧接口） */
export interface AuroraFx { life: number }
export class AuroraFxPool {
  private list: AuroraFx[] = [];
  burst() { this.list.push({ life: 1.2 }); }
  tick(dt: number) { for (const a of this.list) a.life -= dt; this.list = this.list.filter(a => a.life > 0); }
  all(): AuroraFx[] { return this.list; }
}
