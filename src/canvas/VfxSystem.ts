// ============================================================
// VfxSystem.ts —— 特效语法表实现与画质预算（v3.8 §8）
// 粒子上限只限制视觉，不漏结算伤害。
// ============================================================
import type { FloatText } from './ArenaRenderer';

export type VfxKind =
  | 'shot' | 'pierce' | 'stun' | 'dot' | 'summon' | 'support'
  | 'execute' | 'ultimate';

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

/** 闪光/领域/光束/预兆等视觉事件的统一池 */
export class VfxSystem {
  readonly floats = new FloatTextPool();
  private events: VfxEvent[] = [];
  quality: Quality = 'high';

  setQuality(q: Quality) {
    this.quality = q;
    this.floats.quality = q;
    this.trim();
  }

  spawn(kind: VfxKind, x: number, y: number, radius = 30, color = '#f5c842', life = 0.4) {
    const maxLife = kind === 'ultimate' ? Math.min(1.2, Math.max(0.65, life))
      : kind === 'execute' ? Math.min(0.2, Math.max(0.12, life))
        : kind === 'shot' ? Math.min(0.12, Math.max(0.08, life))
          : kind === 'pierce' ? Math.min(0.2, Math.max(0.1, life)) : life;
    this.events.push({ kind, x, y, radius, life: maxLife, maxLife, color });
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
