// ============================================================
// GameEngine.ts —— 游戏主循环、经济、刷怪、技能与羁绊结算
// 纯 TS。通过事件监听接口向外发出事件（供 UI/Canvas 消费）
// ============================================================
import type {
  DeployedUnit, DotChannel, EnemyInstance, GridCell, Projectile, SummonInstance, UnitConfig, SkillDef, FactionId,
} from '@/types';
import {
  LOSE_MONSTER_CAP, DEFAULT_DIFFICULTY, DIFFICULTIES,
  CORE_INDEX, WORLD_WIDTH, WORLD_HEIGHT,
} from '@/types';
import type { Difficulty } from '@/types';
import { ENEMY_CONFIGS, ALL_WAVES, waveScale } from '@/data/waves';
import {
  createEnemy, updateEnemy, damageEnemy, applyDot, applySlow, applyStun, applyKnockback,
} from './EnemyEntity';
import { acquireProjectile, releaseProjectile, updateProjectiles } from './ProjectilePool';
import { currentAttack, pickTarget, gridCenter } from './TowerEntity';
import { computeSynergies } from './SynergyManager';
import type { SynergySnapshot } from './SynergyManager';
import { buildCombatProfile, isElite } from './CombatSystem';
import type { CombatProfile } from './CombatSystem';
import {
  createInitialGrid, createInitialBag, createInitialCoreReimu,
  unlockSealCell, sealUnlockCost, bossBreakSeal, canPlaceAt, makeUnit, nextKillThreshold,
  tryThreeStar, stackNUnit, replaceCore, nUpgradeLevelForKills,
} from './BoardAndBag';
import { createShopContext, refreshSlots, rollActiveFactions, setPityTarget as setShopPityTarget } from './ShopSystem';
import type { ShopContext } from './ShopSystem';
import { buildSaveData, readRun, writeRun, hasRun, deleteRun, restoreRun } from './RunSave';
import type { RunSaveSource } from './RunSave';
import '@/data/skillEffects';

/** Boss 龙威：场上有 Boss 时每 12 秒封印一座非核心阵眼 5 秒（塔与召唤物停攻） */
const DRAGON_SEAL_INTERVAL = 12;
const DRAGON_SEAL_DURATION = 5;

// ============= 事件监听 =============
export interface EngineListener {
  onGoldChange?(gold: number): void;
  onWaveChange?(wave: number): void;
  onMonstersAliveChange?(count: number): void;
  onGameOver?(victory: boolean): void;
  onSynergyChange?(snap: SynergySnapshot): void;
  onProjectileSpawn?(p: Projectile): void;
  onEnemySpawn?(e: EnemyInstance): void;
  onEnemyDeath?(e: EnemyInstance, gold: number): void;
  onFloatText?(args: { x: number; y: number; text: string; color: string }): void;
  onCoreReplaceRequested?(incoming: UnitConfig): void;
  onNStackMaxed?(configId: string): void;
  onBagExpand?(unlockedTo: number, cost: number): void;
  onSealUnlocked?(cellIndex: number): void;
  onSkillCast?(unitName: string, skillName: string): void;
  onVfx?(args: { x: number; y: number; radius: number; kind: 'ultimate' | 'support' | 'stun' | 'summon' | 'execute' | 'quake' | 'enrage' | 'portal' | 'seal'; effect: string }): void;
  onBanner?(text: string): void;
  onUnitUnlock?(configId: string): void;
  /** 怪物绕完一圈回到起点（环形跑道演出，可选监听） */
  onEnemyLoop?(e: EnemyInstance): void;
}

interface ShotOptions {
  piercing?: number;
  splash?: number;
  dotChannel?: DotChannel;
  dotDps?: number;
  dotSeconds?: number;
  slowFactor?: number;
  slowSeconds?: number;
  stunTime?: number;
  moneyChance?: number;
  moneyAmount?: number;
  chain?: number;
  ignoreArmor?: boolean;
  damageMult?: number;
  skillId?: string;
  color?: string;
}

interface AttackResult { raw: number; crit: boolean; execute: boolean; kind: 'physical' | 'magic' | 'true' }

// ============= GameEngine =============
export class GameEngine {
  grid!: GridCell[];
  bag!: { unlocked: number; items: DeployedUnit[] };
  gold = 300;
  wave = 0;
  totalWaves = ALL_WAVES.length;
  enemies: EnemyInstance[] = [];
  projectiles: Projectile[] = [];
  summons: SummonInstance[] = [];
  synergy!: SynergySnapshot;
  shop!: ShopContext;
  speed: 1 | 2 = 1;
  paused = false;
  gameOver = false;
  victory = false;
  upgradeLockedForever = false;

  // ---- v4.7 难度 / 环形跑道 ----
  difficulty: Difficulty = DEFAULT_DIFFICULTY;
  /** 场上怪物总数达此值即判负（无"漏怪"概念） */
  loseMonsterCap = LOSE_MONSTER_CAP;
  /** 出怪队列清空后到下一波的固定间隔（秒） */
  interWaveGap = DIFFICULTIES[DEFAULT_DIFFICULTY].gap;
  /** 第 50 波出完进入清场态：必须杀光场上怪才通关 */
  waveClearing = false;

  /** 商店刷新费：50G 起，每次 +25G，过波重置 */
  refreshCost = 50;

  /** 默认自动倒计时开下一波 */
  autoNextWave = true;
  /** 首波也给玩家 4 秒准备时间 */
  nextWaveCountdown = 4;

  /** 输出统计（结算 MVP） */
  damageByUnit = new Map<string, number>();
  /** 队伍击杀经验：只驱动 SSR 核心升级，不共享永久加攻/金币 */
  teamKillXp = 0;
  /** 控场/辅助/额外金币统计（结算展示） */
  stats = { crowdControlSeconds: 0, supportBonus: 0, extraGold: 0 };

  /** 一次攻击/技能一个事件 ID，防止多弹重复吃整次触发计数 */
  private eventCounter = 0;
  private triggeredEvents = new Set<string>();

  private attackCooldowns = new Map<string, number>();
  /** v4.2：每个单位的普攻序号，用于 cadence（每第 N 次普攻触发） */
  private attackSeq = new Map<string, number>();
  /** v4.5：已触发狂怒的 Boss（半血首次触发一次） */
  private enragedBosses = new Set<string>();
  private skillCooldowns = new Map<string, number>();
  private sevenCooldowns = new Map<string, number>();
  /** Boss 龙威封印冷却：无 Boss 时重置，给下一只满 12 秒 */
  dragonSealCooldown = DRAGON_SEAL_INTERVAL;
  private barrierUntil = 0;
  elapsed = 0;
  private nextAttackDouble = new Set<string>();
  private profile!: CombatProfile;
  private profileDirty = true;
  private pendingCoreReplace?: { unit: UnitConfig; price: number };

  /** 固定逻辑世界；屏幕缩放只发生在渲染层 */
  readonly canvasW = WORLD_WIDTH;
  readonly canvasH = WORLD_HEIGHT;

  private spawnQueue: { configId: string; at: number }[] = [];
  private waveStartAt = 0;
  waveActive = false;

  private listeners: EngineListener[] = [];

  constructor(listeners: EngineListener[] = []) {
    this.listeners = listeners;
    this.resetRun();
  }

  /** 原地重开一局：保留事件监听器与难度选择，重置全部战斗/经济/技能状态 */
  resetRun(): void {
    this.gold = 300;
    this.grid = createInitialGrid();
    this.bag = createInitialBag();
    this.shop = createShopContext(rollActiveFactions());
    const reimu = createInitialCoreReimu();
    this.grid[CORE_INDEX].unit = reimu;
    this.synergy = computeSynergies(this.grid);
    this.profile = buildCombatProfile(this.synergy, this.gold);
    this.wave = 0;
    this.enemies = [];
    this.projectiles = [];
    this.summons = [];
    this.speed = 1;
    this.paused = false;
    this.gameOver = false;
    this.victory = false;
    this.upgradeLockedForever = false;
    this.waveClearing = false;
    this.refreshCost = 50;
    this.autoNextWave = true;
    this.nextWaveCountdown = 4;
    this.damageByUnit.clear();
    this.teamKillXp = 0;
    this.stats = { crowdControlSeconds: 0, supportBonus: 0, extraGold: 0 };
    this.eventCounter = 0;
    this.triggeredEvents.clear();
    this.attackCooldowns.clear();
    this.attackSeq.clear();
    this.enragedBosses.clear();
    this.skillCooldowns.clear();
    this.sevenCooldowns.clear();
    this.dragonSealCooldown = DRAGON_SEAL_INTERVAL;
    this.barrierUntil = 0;
    this.elapsed = 0;
    this.nextAttackDouble.clear();
    this.profileDirty = true;
    this.pendingCoreReplace = undefined;
    this.spawnQueue = [];
    this.waveStartAt = 0;
    this.waveActive = false;
    this.setDifficulty(this.difficulty);
    this.emit('onUnitUnlock', reimu.config.id);
    this.emit('onGoldChange', this.gold);
    this.emit('onSynergyChange', this.synergy);
    refreshSlots(this.shop, false);
  }

  /** @deprecated 世界坐标固定 480×360，不再随屏幕变化 */
  setCanvasSize(_w: number, _h: number) { /* no-op */ }
  addListener(l: EngineListener) { this.listeners.push(l); }
  private emit<K extends keyof EngineListener>(k: K, ...args: unknown[]) {
    for (const l of this.listeners) {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const fn = (l as any)[k];
      if (typeof fn === 'function') fn(...args);
    }
  }

  getProfile(): CombatProfile {
    if (this.profileDirty) {
      this.profile = buildCombatProfile(this.synergy, this.gold);
      this.profileDirty = false;
    }
    return this.profile;
  }

  /** v4.7：应用难度档位（gap + cap），在开局前调用 */
  setDifficulty(key: Difficulty): void {
    const cfg = DIFFICULTIES[key] ?? DIFFICULTIES[DEFAULT_DIFFICULTY];
    this.difficulty = cfg.key;
    this.interWaveGap = cfg.gap;
    this.loseMonsterCap = cfg.cap;
  }

  /** 供 UI 消费的只读快照（含难度/清场/倒计时） */
  getSnapshot() {
    return {
      wave: this.wave,
      totalWaves: this.totalWaves,
      gold: this.gold,
      monstersAlive: this.enemies.length,
      maxMonsters: this.loseMonsterCap,
      difficulty: this.difficulty,
      waveClearing: this.waveClearing,
      countdown: Math.max(0, this.nextWaveCountdown),
      bagUnlocked: this.bag.unlocked,
      bagMax: 8,
      bagItems: this.bag.items,
      board: this.grid.map(c => c.unit),
      boardUnlocked: this.grid.map(c => c.unlocked),
      synergies: this.synergy.counts,
      gameOver: this.gameOver,
      paused: this.paused,
      speed: this.speed,
      upgradeLockedForever: this.upgradeLockedForever,
    };
  }

  private addGold(amount: number) {
    this.gold += amount;
    this.profileDirty = true;
    this.emit('onGoldChange', this.gold);
  }

  private refreshSynergy() {
    const aliveOwners = new Set(this.grid.map(c => c.unit?.instanceId).filter(Boolean));
    this.summons = this.summons.filter(s => aliveOwners.has(s.ownerId));
    const prev = this.synergy;
    this.synergy = computeSynergies(this.grid);
    this.profileDirty = true;
    this.emit('onSynergyChange', this.synergy);
    if (this.synergy.sevenTierFaction && this.synergy.sevenTierFaction !== prev.sevenTierFaction) {
      const name = factionName(this.synergy.sevenTierFaction);
      this.emit('onBanner', `⚡ ${name} · 7 羁绊终极异变！`);
    }
  }

  // ---------- 波次 ----------
  startNextWave() {
    if (this.gameOver || this.waveActive) return;
    if (this.wave >= this.totalWaves) return;
    this.wave++;
    this.waveStartAt = 0;
    this.waveActive = true;
    this.nextWaveCountdown = 0;
    this.spawnQueue = [];
    this.emit('onWaveChange', this.wave);

    const entry = ALL_WAVES[this.wave - 1];
    let t = 0.5;
    for (const grp of entry.enemies) {
      for (let i = 0; i < grp.count; i++) {
        this.spawnQueue.push({ configId: grp.configId, at: t });
        t += grp.interval;
      }
    }
    if (entry.bossConfigId) this.spawnQueue.push({ configId: entry.bossConfigId, at: t + 1 });
  }

  setAutoNextWave(v: boolean) {
    this.autoNextWave = v;
    this.nextWaveCountdown = v && !this.waveActive ? this.interWaveGap : 0;
  }

  // ---------- 主循环 tick ----------
  /** @param dt 秒（已应用倍速由内部处理） */
  tick(dt: number) {
    if (this.paused || this.gameOver) return;
    const scaledDt = dt * this.speed;
    this.elapsed += scaledDt;

    this.updateSpawning(scaledDt);
    this.updateEnemies(scaledDt);
    if (this.gameOver) return;
    this.updateDragonSeal(scaledDt);
    this.updateTowers(scaledDt);
    this.updateSummons(scaledDt);
    this.updateAutoSkills(scaledDt);
    this.updateSevenUltimates(scaledDt);
    this.updateProjectiles(scaledDt);
    this.checkWaveEnd();

    if (this.autoNextWave && !this.waveActive && !this.gameOver && this.wave < this.totalWaves) {
      // v4.7：间隔由难度决定（interWaveGap）；按现实时间计，2x 不压缩决策时间
      this.nextWaveCountdown -= dt;
      if (this.nextWaveCountdown <= 0) this.startNextWave();
    }
  }

  private updateSpawning(dt: number) {
    if (!this.waveActive) return;
    this.waveStartAt += dt;
    const profile = this.getProfile();
    while (this.spawnQueue.length > 0 && this.spawnQueue[0].at <= this.waveStartAt) {
      const s = this.spawnQueue.shift()!;
      // v4.7：场上总数达阈值即判负（难度可调），无漏怪概念
      if (this.enemies.length >= this.loseMonsterCap) {
        this.triggerGameOver(false);
        return;
      }
      const cfg = ENEMY_CONFIGS[s.configId];
      if (!cfg) continue;
      const inst = createEnemy(cfg, waveScale(this.wave));
      if (profile.hpShave > 0) {
        inst.maxHp *= 1 - profile.hpShave;
        inst.hp = inst.maxHp;
      }
      this.enemies.push(inst);
      this.emit('onEnemySpawn', inst);
      // v4.5 Boss 降临演出：地裂 + 碎屑 + 地面抖动
      if (inst.config.isBoss) {
        this.emit('onVfx', { x: inst.x, y: inst.y, radius: inst.config.size * 2.4, kind: 'quake', effect: 'quake' });
      }
    }
  }

  private updateEnemies(dt: number) {
    for (const e of this.enemies) {
      // v4.7：looped=true 仅表示本帧绕完一圈回到起点，不再判负/离场
      const looped = updateEnemy(e, dt, this.elapsed, (sourceId, amount) => {
        this.damageByUnit.set(sourceId, (this.damageByUnit.get(sourceId) ?? 0) + amount);
        if (amount > 0) e.lastHitBy = sourceId;
      });
      if (e.hp <= 0) { this.killEnemy(e); continue; }
      this.checkBossEnrage(e); // 含 DOT 伤害路径（不经过弹道）
      if (looped) {
        this.emit('onEnemyLoop', e);
        this.emit('onVfx', { x: e.x, y: e.y, radius: e.config.size * 1.2, kind: 'portal', effect: 'portal' });
      }
    }
    this.enemies = this.enemies.filter(e => e.hp > 0);
    this.emit('onMonstersAliveChange', this.enemies.length);
    // v4.7：场上怪物总数达阈值即判负（含清场阶段）
    if (this.enemies.length >= this.loseMonsterCap) {
      this.triggerGameOver(false);
    }
  }

  /** Boss 龙威：每 12 秒封印一座非核心已部署阵眼 5 秒 */
  private updateDragonSeal(dt: number): void {
    const bossAlive = this.enemies.some(e => e.hp > 0 && e.config.isBoss);
    if (!bossAlive) {
      this.dragonSealCooldown = DRAGON_SEAL_INTERVAL;
      return;
    }
    this.dragonSealCooldown -= dt;
    if (this.dragonSealCooldown > 0) return;
    this.dragonSealCooldown = DRAGON_SEAL_INTERVAL;
    const candidates = this.grid.filter(c =>
      c.index !== CORE_INDEX && c.unlocked && !!c.unit && !this.isCellSealed(c.index),
    );
    if (candidates.length === 0) return;
    this.applyDragonSeal(candidates[Math.floor(Math.random() * candidates.length)].index);
  }

  /** 封印单座阵眼（公开以便验证脚本直接驱动） */
  applyDragonSeal(cellIndex: number): boolean {
    if (cellIndex < 0 || cellIndex >= this.grid.length || cellIndex === CORE_INDEX) return false;
    const cell = this.grid[cellIndex];
    if (!cell.unlocked || !cell.unit) return false;
    cell.sealedUntil = this.elapsed + DRAGON_SEAL_DURATION;
    const center = gridCenter(cellIndex);
    this.emit('onVfx', { x: center.x, y: center.y, radius: 34, kind: 'seal', effect: 'seal' });
    this.emit('onBanner', `龙威封印 · ${cellIndex + 1} 号阵眼停攻`);
    return true;
  }

  isCellSealed(cellIndex: number): boolean {
    const cell = this.grid[cellIndex];
    return !!cell && (cell.sealedUntil ?? 0) > this.elapsed;
  }

  private updateTowers(dt: number) {
    const profile = this.getProfile();
    const globalSpeed = profile.attackSpeedMult * (this.elapsed < this.barrierUntil ? 1.5 : 1);
    for (const c of this.grid) {
      if (!c.unit) continue;
      if (this.isCellSealed(c.index)) continue; // 龙威封印：塔停攻，冷却也暂停
      const u = c.unit;
      const center = gridCenter(c.index);
      const cd = (this.attackCooldowns.get(u.instanceId) ?? 0) - dt;
      if (cd > 0) { this.attackCooldowns.set(u.instanceId, cd); continue; }

      const target = pickTarget(u, center.x, center.y, this.enemies, u.targetPriority);
      if (!target) continue;
      this.attackSeq.set(u.instanceId, (this.attackSeq.get(u.instanceId) ?? 0) + 1);
      this.fireShot(u, center.x, center.y, target);
      u.mp = Math.min(u.maxMp ?? 100, (u.mp ?? 0) + 12);
      // v3.8：总攻速上限 3.5 次/秒
      const rate = Math.min(3.5, u.config.attackSpeed * globalSpeed);
      this.attackCooldowns.set(u.instanceId, 1 / Math.max(0.1, rate));
    }
  }

  private summonCounter = 0;

  /** 召唤物上限：全场 20，单主人 2；主人快照绑定，主人离场即清理 */
  private spawnSummon(owner: DeployedUnit, x: number, y: number): void {
    const ownerCount = this.summons.filter(s => s.ownerId === owner.instanceId).length;
    if (this.summons.length >= 20 || ownerCount >= 2) return;
    const attack = currentAttack(owner);
    this.summons.push({
      id: `S_${++this.summonCounter}`,
      ownerId: owner.instanceId,
      x, y,
      damage: attack * 0.6,
      range: Math.max(60, owner.config.range),
      interval: 1.2,
      cooldown: 0,
      ttl: 12,
    });
  }

  private updateSummons(dt: number): void {
    const profile = this.getProfile();
    for (const s of this.summons) {
      const ownerCell = this.grid.find(c => c.unit?.instanceId === s.ownerId);
      const owner = ownerCell?.unit;
      if (!owner) { s.ttl = 0; continue; }
      s.ttl -= dt;
      if (ownerCell && this.isCellSealed(ownerCell.index)) continue; // 龙威封印：召唤物停攻
      s.cooldown -= dt;
      if (s.cooldown > 0) continue;
      const target = this.enemies
        .filter(e => e.hp > 0 && Math.hypot(e.x - s.x, e.y - s.y) <= s.range)
        .sort((a, b) => b.progress - a.progress)[0];
      if (!target) continue;
      // 召唤物伤害固定快照，不吃暴击与主人后续成长
      const dealt = damageEnemy(target, s.damage, {
        armorShred: profile.armorShred, magicResistShred: profile.magicResistShred,
      });
      this.damageByUnit.set(s.ownerId, (this.damageByUnit.get(s.ownerId) ?? 0) + dealt);
      target.lastHitBy = s.ownerId;
      if (target.hp <= 0) this.killEnemy(target);
      s.cooldown = s.interval;
    }
    this.summons = this.summons.filter(s => s.ttl > 0);
  }

  /** 计算一次攻击的原始伤害（含暴击、羁绊乘区、斩杀） */
  private computeAttack(u: DeployedUnit, target: EnemyInstance): AttackResult {
    const p = this.getProfile();
    let raw = currentAttack(u) + (u.bonusAttack ?? 0);
    raw *= 1 + (u.spellStacks ?? 0) * p.spellStackPerCast;
    raw *= p.attackMult * (1 + p.allStatBonus);
    const crit = Math.random() < Math.min(0.65, p.critChance);
    if (crit) raw *= 1 + Math.min(1.5, p.critDamage);
    if (isElite(target)) raw *= p.bossDamageMult;
    raw *= p.damageMult;
    if (this.nextAttackDouble.has(u.instanceId)) {
      raw *= 2;
      this.nextAttackDouble.delete(u.instanceId);
    }
    // 普通斩杀绝不对 Boss 生效；Boss 只认 7 羁绊专属阈值
    const executePct = target.config.isBoss ? p.bossExecutePct : p.executePct;
    const execute = executePct > 0 && target.hp / target.maxHp <= executePct;
    if (execute) raw = Math.max(raw, target.hp);
    const kind = unlockedSkills(u).find(s => s.trigger === 'attack' && s.params?.kind === 'magic')?.params?.kind ?? 'physical';
    return { raw, crit, execute, kind };
  }

  private fireShot(u: DeployedUnit, cx: number, cy: number, target: EnemyInstance) {
    const skills = unlockedSkills(u);
    const opts: ShotOptions = { color: shotColor(u.config) };
    let extraTargets = 0;
    let chain = 0;

    const stacks = u.stacks ?? 1;
    const seq = this.attackSeq.get(u.instanceId) ?? 0;
    for (const s of skills) {
      const q = s.params;
      if (!q) continue;
      // v4.2 cadence：每第 N 次普攻才触发该技能（普攻本身照常结算）
      if (s.trigger === 'attack') {
        const cadence = Math.max(1, q.cadence ?? 1);
        if (cadence > 1 && seq % cadence !== 0) continue;
      }
      switch (q.effect) {
        case 'extra_shot':
          extraTargets = Math.max(extraTargets, (q.count ?? 1) + Math.floor(stacks / 2));
          break;
        case 'splash_hit':
          opts.splash = Math.max(opts.splash ?? 0, q.radius ?? 30);
          break;
        case 'empower':
        case 'atk_aura':
        case 'spell_aura':
        case 'speed_aura':
        case 'global_slow':
        case 'cd_reduce':
          // 光环/辅助机制已在 buildCombatProfile 或 handleOnKill 中结算；
          // 普攻触发分支仅保留字段消费，避免重复计算。
          break;
        case 'chain':
          chain = Math.max(chain, (q.count ?? 1) + Math.floor(stacks / 2));
          break;
        case 'multi_shot':
          extraTargets = Math.max(extraTargets, (q.count ?? 1) + Math.floor(stacks / 2));
          break;
        case 'money_chance':
          opts.moneyChance = (q.chance ?? 0) + stacks * (q.perStack ?? 0);
          opts.moneyAmount = (q.value ?? 5) + stacks * (q.perLevel ?? 0);
          break;
        case 'dot':
          opts.dotChannel = q.channel ?? 'poison';
          opts.dotDps = (q.perStack ? (q.dps ?? 0) * stacks * q.perStack : (q.dps ?? 0))
            * this.getProfile().dotMult;
          opts.dotSeconds = q.duration ?? 4;
          if (q.slow) opts.slowFactor = 1 - (q.slow + stacks * (q.slowPerStack ?? 0));
          opts.slowSeconds = q.duration ?? 2;
          break;
        case 'slow':
          opts.slowFactor = q.value ?? 0.85;
          opts.slowSeconds = q.duration ?? 2;
          break;
        case 'stun':
          opts.stunTime = q.duration ?? 1.2;
          break;
        case 'armor_shred':
          target.armorShred = Math.max(target.armorShred, target.armor * (q.value ?? 0.4));
          break;
        case 'pierce':
          opts.piercing = Math.max(opts.piercing ?? 0, q.count ?? 2);
          break;
        case 'splash':
        case 'area':
        case 'ultimate_area':
          opts.splash = Math.max(opts.splash ?? 0, q.radius ?? 30);
          break;
        case 'attack_enhance':
          if (u.config.rarity === 'R' || u.config.rarity === 'SR') extraTargets += 1;
          break;
        default:
          break;
      }
    }

    const profile = this.getProfile();
    const eventId = `EV_${++this.eventCounter}`;
    let critResetDone = false;
    const totalShots = Math.max(1, 1 + extraTargets + Math.round(profile.projectileMult - 1));
    const candidates = this.enemies.filter(e => e.hp > 0);
    candidates.sort((a, b) => {
      const da = Math.hypot(a.x - cx, a.y - cy);
      const db = Math.hypot(b.x - cx, b.y - cy);
      return da - db;
    });

    for (let i = 0; i < totalShots; i++) {
      const tgt = i === 0 ? target : (candidates[i % Math.max(1, candidates.length)] ?? target);
      const res = this.computeAttack(u, tgt);
      if (!critResetDone && res.crit && profile.critResetChance > 0 && Math.random() < profile.critResetChance) {
        this.attackCooldowns.set(u.instanceId, 0);
        critResetDone = true;
      }
      const proj = acquireProjectile(
        cx, cy, tgt, res.raw, 420, opts.color ?? '#f5c842', u.instanceId,
        { piercing: opts.piercing ?? 0, splash: opts.splash ?? 0 },
      );
      proj.meta = {
        crit: res.crit,
        execute: res.execute,
        damageKind: res.kind,
        eventId,
        skillId: skills[0]?.id,
        dotChannel: opts.dotChannel,
        dotDps: opts.dotDps,
        dotSeconds: opts.dotSeconds,
        slowFactor: opts.slowFactor,
        slowSeconds: opts.slowSeconds,
        stunTime: opts.stunTime,
        moneyChance: opts.moneyChance,
        moneyAmount: opts.moneyAmount,
        chain,
      };
      this.projectiles.push(proj);
      this.emit('onProjectileSpawn', proj);
    }
  }

  private updateProjectiles(dt: number) {
    const profile = this.getProfile();
    const hits = updateProjectiles(this.projectiles, this.enemies, dt);
    for (const h of hits) {
      if (!h.projectile.alive && !h.projectile.meta) continue;
      const meta = h.projectile.meta;
      const actual = damageEnemy(h.enemy, h.projectile.damage, {
        ignoreArmor: meta?.execute,
        kind: meta?.damageKind,
        armorShred: profile.armorShred,
        magicResistShred: profile.magicResistShred,
      });
      this.damageByUnit.set(h.projectile.owner, (this.damageByUnit.get(h.projectile.owner) ?? 0) + actual);
      h.enemy.lastHitBy = h.projectile.owner;
      this.checkBossEnrage(h.enemy);
      if (meta?.execute) {
        this.emit('onVfx', { x: h.enemy.x, y: h.enemy.y, radius: 0, kind: 'execute', effect: 'execute' });
      }
      this.emit('onFloatText', {
        x: h.enemy.x, y: h.enemy.y,
        text: meta?.crit ? `暴击 ${Math.round(actual)}` : `${Math.round(actual)}`,
        color: meta?.crit ? '#f97316' : h.projectile.color,
      });

      if (meta?.dotChannel && meta.dotDps) {
        applyDot(h.enemy, meta.dotChannel, h.projectile.owner, meta.dotDps, meta.dotSeconds ?? 4);
      }
      if (meta?.slowFactor && meta.slowFactor < 1) {
        applySlow(h.enemy, meta.slowFactor, meta.slowSeconds ?? 2);
      }
      if (meta?.stunTime && applyStun(h.enemy, meta.stunTime)) {
        this.stats.crowdControlSeconds += h.enemy.stunTime;
      }
      const triggerKey = `${meta?.eventId ?? h.projectile.id}:${h.projectile.owner}`;
      const firstHitOfEvent = !this.triggeredEvents.has(triggerKey);
      if (firstHitOfEvent) this.triggeredEvents.add(triggerKey);
      if (firstHitOfEvent && meta?.moneyChance && Math.random() < meta.moneyChance) {
        const amount = meta.moneyAmount ?? 5;
        this.addGold(amount);
        this.stats.extraGold += amount;
        this.emit('onFloatText', { x: h.enemy.x, y: h.enemy.y - 12, text: `+${amount}`, color: '#f5c842' });
      }

      // 连锁弹射
      if (meta?.chain && meta.chain > 0) {
        let from = h.enemy;
        let dmg = h.projectile.damage * 0.9;
        let left = meta.chain;
        const visited = new Set([from.id]);
        while (left-- > 0) {
          const next = this.enemies
            .filter(e => e.hp > 0 && !visited.has(e.id)
              && Math.hypot(e.x - from.x, e.y - from.y) <= 90)
            .sort((a, b) => Math.hypot(a.x - from.x, a.y - from.y) - Math.hypot(b.x - from.x, b.y - from.y))[0];
          if (!next) break;
          visited.add(next.id);
          const dealt = damageEnemy(next, dmg, {
            kind: meta?.damageKind, armorShred: profile.armorShred,
            magicResistShred: profile.magicResistShred,
          });
          this.damageByUnit.set(h.projectile.owner, (this.damageByUnit.get(h.projectile.owner) ?? 0) + dealt);
          next.lastHitBy = h.projectile.owner;
          this.emit('onFloatText', { x: next.x, y: next.y, text: `${Math.round(dealt)}`, color: '#60a5fa' });
          if (next.hp <= 0) this.killEnemy(next);
          from = next;
          dmg *= 0.9;
        }
      }

      // 溅射
      if (h.projectile.splash > 0) {
        for (const other of this.enemies) {
          if (other.id === h.enemy.id || other.hp <= 0) continue;
          if (Math.hypot(other.x - h.enemy.x, other.y - h.enemy.y) > h.projectile.splash) continue;
          const dealt = damageEnemy(other, h.projectile.damage * 0.6, {
            kind: meta?.damageKind, armorShred: profile.armorShred,
            magicResistShred: profile.magicResistShred,
          });
          this.damageByUnit.set(h.projectile.owner, (this.damageByUnit.get(h.projectile.owner) ?? 0) + dealt);
          other.lastHitBy = h.projectile.owner;
          if (other.hp <= 0) this.killEnemy(other);
        }
      }
      if (h.enemy.hp <= 0) this.killEnemy(h.enemy);
    }
    for (const p of this.projectiles) if (!p.alive) releaseProjectile(p);
    this.projectiles = this.projectiles.filter(p => p.alive);
    this.enemies = this.enemies.filter(e => e.hp > 0);
    this.emit('onMonstersAliveChange', this.enemies.length);
  }

  /** v4.5 Boss 半血狂怒：首次跌破 50% 触发红色脉冲 + 碎屑 + 抖动 */
  private checkBossEnrage(e: EnemyInstance) {
    if (!e.config.isBoss || this.enragedBosses.has(e.id)) return;
    if (e.hp > 0 && e.hp <= e.maxHp * 0.5) {
      this.enragedBosses.add(e.id);
      this.emit('onVfx', { x: e.x, y: e.y, radius: e.config.size * 2.0, kind: 'enrage', effect: 'enrage' });
    }
  }

  private killEnemy(e: EnemyInstance) {
    if (e.rewarded) return;
    e.rewarded = true;
    e.hp = 0;
    // 队伍击杀经验是独立事件，不把个人收益发给全场
    this.teamKillXp += e.config.isBoss ? 10 : (e.maxHp >= 400 ? 2 : 1);
    this.updateSsrCoreLevel();
    this.addGold(e.config.goldReward);
    this.emit('onFloatText', { x: e.x, y: e.y, text: `+${e.config.goldReward}`, color: '#f5c842' });
    this.emit('onEnemyDeath', e, e.config.goldReward);

    const ownerId = e.lastHitBy;
    if (!ownerId) return;
    const cell = this.grid.find(c => c.unit?.instanceId === ownerId);
    const u = cell?.unit;
    // 主人已出售/合成：已有 DOT 可以走完，但不再触发成长或经济被动
    if (!u) return;
    if (u.config.rarity === 'N_UPGRADE') {
      u.kills = (u.kills ?? 0) + 1;
      if ((u.kills ?? 0) >= (u.nextLevelAt ?? 6) && u.level < (u.config.maxLevel ?? 10)) {
        u.level++;
        u.nextLevelAt = nextKillThreshold(u.config.rarity, u.level);
        const center = gridCenter(cell!.index);
        this.emit('onFloatText', { x: center.x, y: center.y, text: `Lv.${u.level}!`, color: '#f5c842' });
        this.refreshSynergy();
      }
    }
    this.handleOnKill(u, e);
  }

  /** SSR 使用共享队伍经验：累计 Lv.3=25 / Lv.6=100 / Lv.10=270 / Lv.15=595 */
  private updateSsrCoreLevel(): void {
    const core = this.grid[CORE_INDEX].unit;
    if (!core || core.config.rarity !== 'SSR') return;
    let level = 1;
    const max = core.config.maxLevel ?? 15;
    while (level < max && this.teamKillXp >= 5 * level * (level + 1) / 2) level++;
    if (level !== core.level) {
      core.level = level;
      core.kills = this.teamKillXp;
      const center = gridCenter(CORE_INDEX);
      this.emit('onFloatText', { x: center.x, y: center.y - 20, text: `灵梦 Lv.${level}`, color: '#f5c842' });
    }
  }

  private handleOnKill(u: DeployedUnit, e: EnemyInstance) {
    const skills = unlockedSkills(u).filter(s => s.trigger === 'onKill');
    for (const s of skills) {
      switch (s.id) {
        case 'fantasy_seal':
          this.attackCooldowns.set(u.instanceId, 0);
          this.nextAttackDouble.add(u.instanceId);
          break;
        case 'mana_on_kill':
        case 'mana_on_kill_r':
          u.mp = Math.min(u.maxMp ?? 100, (u.mp ?? 0) + 40);
          break;
        case 'permanent_atk': u.bonusAttack = (u.bonusAttack ?? 0) + 2; break;
        case 'money_burst': this.addGold(10 + u.level * 2); break;
        case 'tornado_stacks':
          for (const enemy of this.enemies) applySlow(enemy, 0.85, 2);
          break;
        case 'atk_on_kill': u.bonusAttack = (u.bonusAttack ?? 0) + 3; break;
        case 'summon_on_kill': {
          const cell = this.grid.find(c => c.unit?.instanceId === u.instanceId);
          if (cell) {
            const p = gridCenter(cell.index);
            this.spawnSummon(u, p.x, p.y - 12);
          }
          break;
        }
        case 'camouflage_up': u.bonusAttack = (u.bonusAttack ?? 0) + 2; break;
        case 'circle_up': u.spellStacks = (u.spellStacks ?? 0) + 0.02; break;
        case 'execute_reset':
          if (e.hp / e.maxHp < 0.2) this.attackCooldowns.set(u.instanceId, 0);
          break;
        default:
          u.mp = Math.min(u.maxMp ?? 100, (u.mp ?? 0) + 10);
      }
    }
  }

  private updateAutoSkills(dt: number) {
    const profile = this.getProfile();
    for (const c of this.grid) {
      const u = c.unit;
      if (!u) continue;
      u.mp = Math.min(u.maxMp ?? 100, (u.mp ?? 0) + profile.mpRegen * dt);
      for (const s of unlockedSkills(u)) {
        if (s.trigger !== 'auto' && s.trigger !== 'ultimate') continue;
        const key = `${u.instanceId}_${s.id}`;
        const cd = (this.skillCooldowns.get(key) ?? 0) - dt;
        if (cd > 0) { this.skillCooldowns.set(key, cd); continue; }
        if (s.trigger === 'ultimate' && ((u.mp ?? 0) < (u.maxMp ?? 100) || u.ultimateMode === 'hold')) continue;
        const center = gridCenter(c.index);
        const target = pickTarget(u, center.x, center.y, this.enemies, u.targetPriority);
        if (!target) continue;
        this.castSkill(u, s, target);
        u.mp = 0;
        this.skillCooldowns.set(key, s.trigger === 'ultimate' ? 6 : skillCooldown(s, u));
      }
    }
  }

  private castSkill(u: DeployedUnit, skill: SkillDef, target: EnemyInstance) {
    const p = this.getProfile();
    const center = target ? { x: target.x, y: target.y } : { x: this.canvasW / 2, y: this.canvasH / 2 };
    const teamAttack = [...this.grid].reduce((sum, c) => sum + (c.unit ? currentAttack(c.unit) : 0), 0);
    const unitPower = currentAttack(u) * (1 + (u.spellStacks ?? 0) * p.spellStackPerCast) * p.attackMult;
    this.emit('onSkillCast', u.config.name, skill.name);
    this.emit('onFloatText', { x: center.x, y: center.y - 18, text: `「${skill.name}」`, color: '#f5c842' });
    const q0 = skill.params;
    const vfxKind = q0?.effect === 'barrier' || q0?.effect === 'buff' ? 'support'
      : q0?.effect === 'stun' ? 'stun'
        : q0?.effect === 'summon' ? 'summon'
          : skill.trigger === 'ultimate' || q0?.effect === 'percent_hp' || q0?.effect === 'gold_damage' ? 'ultimate'
            : null;
    if (vfxKind) {
      this.emit('onVfx', {
        x: center.x, y: center.y,
        radius: q0?.radius ?? (skill.trigger === 'ultimate' ? 9999 : 90),
        kind: vfxKind, effect: q0?.effect ?? 'area',
      });
    }

    const areaDamage = (multiplier: number, radius: number) => {
      for (const e of this.enemies) {
        if (e.hp <= 0) continue;
        if (Math.hypot(e.x - center.x, e.y - center.y) > radius) continue;
        const dealt = damageEnemy(e, unitPower * multiplier, {
          kind: skill.params?.kind, armorShred: p.armorShred, magicResistShred: p.magicResistShred,
        });
        this.damageByUnit.set(u.instanceId, (this.damageByUnit.get(u.instanceId) ?? 0) + dealt);
        e.lastHitBy = u.instanceId;
        if (e.hp <= 0) this.killEnemy(e);
      }
    };
    /** 百分比生命伤害：单次不超过施法者 3A */
    const percentDamage = (e: EnemyInstance, pct: number) => {
      const raw = Math.min(e.maxHp * pct, currentAttack(u) * 3);
      const dealt = damageEnemy(e, raw, { ignoreArmor: true });
      this.damageByUnit.set(u.instanceId, (this.damageByUnit.get(u.instanceId) ?? 0) + dealt);
      e.lastHitBy = u.instanceId;
      if (e.hp <= 0) this.killEnemy(e);
    };

    const q = skill.params;
    switch (q?.effect) {
      case 'percent_hp':
        for (const e of [...this.enemies]) percentDamage(e, q.value ?? 0.3);
        if (q.multiplier) areaDamage(q.multiplier, q.radius ?? 9999);
        break;
      case 'barrier':
        this.barrierUntil = this.elapsed + (q.duration ?? 8);
        this.stats.supportBonus += q.duration ?? 8;
        break;
      case 'stun':
        for (const e of this.enemies) {
          if (Math.hypot(e.x - center.x, e.y - center.y) <= (q.radius ?? 90)
            && applyStun(e, q.duration ?? 1.2)) this.stats.crowdControlSeconds += e.stunTime;
        }
        areaDamage(q.multiplier ?? 2.6, q.radius ?? 90);
        break;
      case 'gold': {
        const amount = (q.value ?? 20) + u.level * (q.perLevel ?? 0);
        this.addGold(amount);
        this.stats.extraGold += amount;
        areaDamage(q.multiplier ?? 3, q.radius ?? 120);
        break;
      }
      case 'gold_damage':
        for (const e of this.enemies) {
          const dealt = damageEnemy(e, this.gold * (q.value ?? 0.06), {
            kind: q.kind ?? 'magic', armorShred: p.armorShred, magicResistShred: p.magicResistShred,
          });
          e.lastHitBy = u.instanceId;
          this.damageByUnit.set(u.instanceId, (this.damageByUnit.get(u.instanceId) ?? 0) + dealt);
          if (e.hp <= 0) this.killEnemy(e);
        }
        break;
      case 'knockback':
        for (const e of this.enemies) {
          applySlow(e, q.slow ?? 0.5, q.duration ?? 2);
          applyKnockback(e, q.value ?? 40, this.elapsed);
        }
        areaDamage(q.multiplier ?? 2.6, q.radius ?? 9999);
        break;
      case 'summon':
        for (let i = 0; i < (q.count ?? 1); i++) {
          this.spawnSummon(u, center.x + i * 12, center.y - 12);
        }
        if (q.multiplier) areaDamage(q.multiplier, q.radius ?? 9999);
        break;
      case 'buff':
        this.stats.supportBonus += q.value ?? 0;
        if ((q.value ?? 0) >= 10) u.spellStacks = (u.spellStacks ?? 0) + (q.value ?? 0);
        if (q.multiplier) areaDamage(q.multiplier, q.radius ?? 9999);
        break;
      case 'dot':
        for (const e of this.enemies) {
          if (Math.hypot(e.x - center.x, e.y - center.y) > (q.radius ?? 90)) continue;
          applyDot(e, q.channel ?? 'poison', u.instanceId,
            (q.dps ?? 0) * p.dotMult, q.duration ?? 4);
          if (q.slow) applySlow(e, q.slow, q.duration ?? 2);
        }
        break;
      case 'slow':
        for (const e of this.enemies) applySlow(e, q.value ?? 0.85, q.duration ?? 2);
        break;
      case 'armor_shred':
        for (const e of this.enemies) e.armorShred = Math.max(e.armorShred, e.armor * (q.value ?? 0.4));
        break;
      case 'money_chance': {
        const amount = (q.value ?? 5) * (u.stacks ?? 1);
        this.addGold(amount);
        this.stats.extraGold += amount;
        break;
      }
      default:
        areaDamage(q?.multiplier ?? (skill.trigger === 'ultimate' ? 2.6 : 2.2),
          q?.radius ?? (skill.trigger === 'ultimate' ? 9999 : 90));
        break;
    }
    // 星莲船羁绊叠攻（每次施法）
    if (p.spellStackPerCast > 0 && p.maxSpellStacks > 0) {
      const gridUnit = this.grid.find(c => c.unit?.instanceId === u.instanceId)?.unit;
      if (gridUnit) {
        gridUnit.spellStacks = Math.min(p.maxSpellStacks, (gridUnit.spellStacks ?? 0) + 1);
      }
    }
    // 团队攻击用于部分终极异变的倍率参考（保留接口）
    void teamAttack;
  }

  private updateSevenUltimates(dt: number) {
    const p = this.getProfile();
    if (!p.sevenFactions.length) return;
    const intervalMap: Record<string, number> = { youyoumu: 1.5, seirensen: 1.0, eiyashou: p.timeStopEvery || 6 };
    for (const f of p.sevenFactions) {
      const key = f;
      const cd = (this.sevenCooldowns.get(key) ?? 0) - dt;
      if (cd > 0) { this.sevenCooldowns.set(key, cd); continue; }
      this.sevenCooldowns.set(key, intervalMap[f] ?? 3);
      const teamAttack = [...this.grid].reduce((sum, c) => sum + (c.unit ? currentAttack(c.unit) : 0), 0);
      if (f === 'youyoumu' || f === 'seirensen') {
        const mult = f === 'youyoumu' ? 0.9 : 2;
        for (const e of this.enemies) {
          const dealt = damageEnemy(e, teamAttack * mult, { ignoreArmor: true });
          this.emit('onFloatText', { x: e.x, y: e.y - 10, text: `${Math.round(dealt)}`, color: '#a855f7' });
          if (e.hp <= 0) this.killEnemy(e);
        }
      } else if (f === 'eiyashou') {
        for (const e of this.enemies) applyStun(e, p.timeStopDuration);
      }
    }
  }

  /** 验证钩子：驱动龙威封印冷却 */
  updateDragonSealForTest(dt: number) { this.updateDragonSeal(dt); }
  /** 验证钩子：驱动塔攻击，确认封印期间停攻 */
  updateTowersForTest(dt: number) { this.updateTowers(dt); }
  attackSequenceForTest(cellIndex: number): number {
    const u = this.grid[cellIndex]?.unit;
    return u ? (this.attackSeq.get(u.instanceId) ?? 0) : 0;
  }

  /** 波次结算检查（公开以便回归脚本直接驱动） */
  checkWaveEndForTest() { this.checkWaveEnd(); }

  private checkWaveEnd() {
    if (!this.waveActive) return;
    // v4.7：出怪队列清空即结算本波，不等场上怪物清空（怪物会循环跑到被杀）
    if (this.spawnQueue.length > 0) return;

    // 最后一波：进入清场态，必须杀光场上所有怪才通关
    if (this.wave >= this.totalWaves) {
      if (this.enemies.length === 0) {
        this.waveActive = false;
        this.waveClearing = false;
        this.triggerGameOver(true);
      } else {
        this.waveClearing = true;
      }
      return;
    }

    // 连续出怪：队列空后进入固定间隔倒计时，不等场上清空
    this.waveActive = false;
    this.waveClearing = false;
    this.refreshCost = 50;
    this.triggeredEvents.clear();
    if (this.wave % 10 === 0) {
      const idx = bossBreakSeal(this.grid);
      if (idx !== null) this.emit('onSealUnlocked', idx);
    }
    // v3.8 §7：波末奖励 150+32×波次；经济技能每波上限 60+5×波次；利息只按结算前快照算一次
    const snapshot = this.gold;
    const interest = Math.min(200, Math.floor(snapshot * 0.05));
    const skillGold = Math.min(this.getProfile().goldPerWave, 60 + 5 * this.wave);
    const bonus = 150 + 32 * this.wave + interest + skillGold;
    this.addGold(bonus);
    this.nextWaveCountdown = this.interWaveGap;
  }

  private triggerGameOver(victory: boolean) {
    if (this.gameOver) return;
    this.gameOver = true;
    this.victory = victory;
    this.emit('onGameOver', victory);
  }

  getMvp(): { name: string; damage: number } | null {
    let best: { name: string; damage: number } | null = null;
    for (const [id, damage] of this.damageByUnit) {
      const unit = this.grid.find(c => c.unit?.instanceId === id)?.unit;
      const name = unit?.config.name ?? '已退场单位';
      if (!best || damage > best.damage) best = { name, damage };
    }
    return best;
  }

  // ---------- 操作 API ----------
  /** 详情面板按稳定实例 ID 定位，避免合成/出售后索引指向别的单位 */
  findUnit(instanceId: string): DeployedUnit | null {
    return this.grid.find(c => c.unit?.instanceId === instanceId)?.unit
      ?? this.bag.items.find(u => u.instanceId === instanceId)
      ?? null;
  }

  setUltimateMode(instanceId: string, mode: 'auto' | 'hold'): boolean {
    const u = this.findUnit(instanceId);
    if (!u) return false;
    u.ultimateMode = mode;
    return true;
  }

  setTargetPriority(instanceId: string, priority: NonNullable<DeployedUnit['targetPriority']>): boolean {
    const u = this.findUnit(instanceId);
    if (!u) return false;
    u.targetPriority = priority;
    return true;
  }

  castUltimateNow(instanceId: string): boolean {
    const cell = this.grid.find(c => c.unit?.instanceId === instanceId);
    const u = cell?.unit;
    if (!u || (u.mp ?? 0) < (u.maxMp ?? 100)) return false;
    const ultimate = unlockedSkills(u).find(s => s.trigger === 'ultimate');
    if (!ultimate) return false;
    const key = `${u.instanceId}_${ultimate.id}`;
    if ((this.skillCooldowns.get(key) ?? 0) > 0) return false;
    const center = gridCenter(cell!.index);
    const target = pickTarget(u, center.x, center.y, this.enemies, u.targetPriority) ?? this.enemies[0];
    if (!target) return false;
    this.castSkill(u, ultimate, target);
    u.mp = 0;
    this.skillCooldowns.set(key, 6);
    return true;
  }

  sellUnitById(instanceId: string): boolean {
    const idx = this.grid.findIndex(c => c.unit?.instanceId === instanceId);
    return idx >= 0 && this.sellUnit(idx);
  }

  sellBagItemById(instanceId: string): boolean {
    const idx = this.bag.items.findIndex(u => u.instanceId === instanceId);
    return idx >= 0 && this.sellBagItem(idx);
  }

  deployFromBagById(instanceId: string, cellIndex: number): boolean {
    const idx = this.bag.items.findIndex(u => u.instanceId === instanceId);
    return idx >= 0 && this.deployFromBag(idx, cellIndex);
  }

  buyShopUpgrade(): boolean {
    if (this.shop.level >= 5) return false;
    const cost = [300, 600, 1000, 1500][this.shop.level - 1];
    if (this.gold < cost) return false;
    this.addGold(-cost);
    this.shop.level = (this.shop.level + 1) as 1 | 2 | 3 | 4 | 5;
    refreshSlots(this.shop, this.upgradeLockedForever);
    return true;
  }

  refreshShop(): boolean {
    const cost = this.refreshCost;
    if (this.gold < cost) return false;
    this.addGold(-cost);
    this.refreshCost += 25;
    const pity = refreshSlots(this.shop, this.upgradeLockedForever, true,
      cfg => !this.hasThreeStar(cfg.id));
    if (pity) this.emit('onBanner', `🎯 追求目标保底：${this.shop.slots.find(s => s?.id === this.shop.pityTargetId)?.name ?? ''}`);
    return true;
  }

  private hasThreeStar(configId: string): boolean {
    return [...this.grid, ...this.bag.items.map(u => ({ unit: u }))]
      .some(c => c.unit?.config.id === configId && c.unit.level >= 3);
  }

  setPityTarget(id: string): boolean {
    return setShopPityTarget(this.shop, id);
  }

  buyShopCard(index: number): boolean {
    const cfg = this.shop.slots[index];
    if (!cfg || this.gold < cfg.basePrice) return false;
    // seenIds 由 refreshSlots 在发牌时统一标记；失败购买不应污染保底统计

    if (cfg.rarity === 'N_UPGRADE') {
      if (this.upgradeLockedForever) return false;
      this.addGold(-cfg.basePrice);
      this.upgradeLockedForever = true;
      this.shop.upgradeLockedForever = true;
      this.shop.slots = this.shop.slots.map(s => s?.rarity === 'N_UPGRADE' ? null : s);
      this.pendingCoreReplace = { unit: cfg, price: cfg.basePrice };
      this.emit('onUnitUnlock', cfg.id);
      this.emit('onCoreReplaceRequested', cfg);
      return true;
    }

    if (cfg.rarity === 'N_STACK') {
      const stackTarget = stackNUnit(this.grid, this.bag, cfg);
      const maxed = this.grid.some(c => c.unit?.config.id === cfg.id && (c.unit.stacks ?? 0) >= (cfg.maxStack ?? 10))
        || this.bag.items.some(b => b.config.id === cfg.id && (b.stacks ?? 1) >= (cfg.maxStack ?? 10));
      if (!stackTarget && maxed) return false;
      if (!stackTarget && this.bag.items.length >= this.bag.unlocked) return false;
      this.addGold(-cfg.basePrice);
      if (!stackTarget) this.bag.items.push(makeUnit(cfg, -1));
      if (maxed) {
        this.shop.nStackMaxedIds.add(cfg.id);
        this.emit('onNStackMaxed', cfg.id);
      }
      this.emit('onUnitUnlock', cfg.id);
      this.shop.slots[index] = null;
      return true;
    }

    // R / SR：三合一 + 满仓穿透
    const bagFull = this.bag.items.length >= this.bag.unlocked;
    const inst = makeUnit(cfg, -1);
    const result = tryThreeStar(inst, this.bag, this.grid);
    if (!result.didStar && bagFull) return false;
    if (!result.didStar && !bagFull) this.bag.items.push(inst);
    else if (result.didStar) {
      if (result.survivorCellIndex !== undefined) {
        this.grid[result.survivorCellIndex].unit = inst;
        inst.gridIndex = result.survivorCellIndex;
      } else {
        this.bag.items.push(inst);
      }
    }
    this.addGold(-cfg.basePrice);
    this.emit('onUnitUnlock', cfg.id);
    if (result.didStar) {
      this.emit('onFloatText', { x: this.canvasW / 2, y: this.canvasH / 2, text: `★${result.starLevel} 合成!`, color: '#f5c842' });
      this.emit('onBanner', `✨ ${cfg.name} 升至 ${result.starLevel} 星`);
    }
    this.refreshSynergy();
    this.shop.slots[index] = null;
    return true;
  }

  confirmCoreReplace(): boolean {
    if (!this.pendingCoreReplace) return false;
    const old = this.grid[CORE_INDEX].unit;
    // 晚替换不能永久落后：继承本局共享核心经验（队伍击杀经验）
    const carriedKills = old?.config.rarity === 'N_UPGRADE'
      ? Math.max(old.kills ?? 0, this.teamKillXp) : this.teamKillXp;
    replaceCore(this.grid, makeUnit(this.pendingCoreReplace.unit, CORE_INDEX));
    const core = this.grid[CORE_INDEX].unit!;
    core.kills = carriedKills;
    core.level = nUpgradeLevelForKills(carriedKills);
    core.nextLevelAt = nextKillThreshold(core.config.rarity, core.level);
    this.pendingCoreReplace = undefined;
    this.refreshSynergy();
    return true;
  }

  cancelCoreReplace(): boolean {
    if (!this.pendingCoreReplace) return false;
    this.pendingCoreReplace = undefined;
    return true;
  }

  deployFromBag(bagIndex: number, cellIndex: number): boolean {
    const item = this.bag.items[bagIndex];
    const cell = this.grid[cellIndex];
    if (!item || !cell || !canPlaceAt(cell, item.config)) return false;
    item.gridIndex = cellIndex;
    cell.unit = item;
    this.bag.items.splice(bagIndex, 1);
    const result = tryThreeStar(item, this.bag, this.grid);
    if (result.didStar && result.survivorCellIndex !== undefined && result.survivorCellIndex !== cellIndex) {
      this.grid[result.survivorCellIndex].unit = item;
      item.gridIndex = result.survivorCellIndex;
      cell.unit = null;
    }
    this.refreshSynergy();
    return true;
  }

  sellUnit(cellIndex: number): boolean {
    const c = this.grid[cellIndex];
    if (!c.unit || c.unit.config.rarity === 'SSR') return false;
    this.addGold(this.sellValue(c.unit));
    c.unit = null;
    this.refreshSynergy();
    return true;
  }

  sellBagItem(bagIndex: number): boolean {
    const u = this.bag.items[bagIndex];
    if (!u) return false;
    this.addGold(this.sellValue(u));
    this.bag.items.splice(bagIndex, 1);
    return true;
  }

  private sellValue(u: DeployedUnit): number {
    if (u.config.rarity === 'R' || u.config.rarity === 'SR') {
      const mult = u.level === 1 ? 1 : u.level === 2 ? 1.5 : 2.5;
      return Math.round(u.config.basePrice * mult * 0.6);
    }
    if (u.config.rarity === 'N_STACK') return Math.round(u.config.basePrice * (u.stacks ?? 1) * 0.5);
    if (u.config.rarity === 'N_UPGRADE') return Math.round(u.config.basePrice * (1 + (u.level - 1) * 0.15) * 0.5);
    return 0;
  }

  expandBag(to: number): boolean {
    if (to <= this.bag.unlocked || to > 8) return false;
    const cost = this.nextBagCost();
    if (!cost || this.gold < cost) return false;
    this.addGold(-cost);
    this.bag.unlocked = to;
    this.emit('onBagExpand', to, cost);
    return true;
  }

  /** 下一个封印的解封价格（按已解封次数递增，与选哪个角无关） */
  nextSealCost(): number { return sealUnlockCost(this.grid); }
  /** 下一次背包扩容价格（0 表示已满） */
  nextBagCost(): number {
    if (this.bag.unlocked >= 8) return 0;
    return [3000, 6000][this.bag.unlocked - 6] ?? 0;
  }

  unlockSeal(cellIndex: number): boolean {
    const r = unlockSealCell(this.grid, cellIndex, this.gold);
    if (!r.ok) return false;
    this.gold = r.newGold;
    this.profileDirty = true;
    this.emit('onGoldChange', this.gold);
    this.emit('onSealUnlocked', cellIndex);
    return true;
  }

  setSpeed(s: 1 | 2) { this.speed = s; }
  togglePause() { this.paused = !this.paused; }

  // ---------- v4.7 本局存档 ----------
  private saveSource(): RunSaveSource {
    return {
      difficulty: this.difficulty,
      gold: this.gold,
      wave: this.wave,
      shop: this.shop,
      refreshCost: this.refreshCost,
      upgradeLockedForever: this.upgradeLockedForever,
      teamKillXp: this.teamKillXp,
      bag: this.bag,
      grid: this.grid,
    };
  }

  /** 保存本局进度到 localStorage；结束后不可存 */
  saveRun(): boolean {
    if (this.gameOver) return false;
    return writeRun(buildSaveData(this.saveSource()));
  }

  hasSave(): boolean { return hasRun(); }
  deleteSave(): void { deleteRun(); }

  /** 读取本局存档并从干净战斗态恢复；失败返回 false */
  loadRun(): boolean {
    const data = readRun();
    if (!data) return false;
    const r = restoreRun(data);
    this.setDifficulty(r.difficulty);
    this.gold = r.gold;
    this.wave = r.wave;
    this.shop.level = r.shopLevel as 1 | 2 | 3 | 4 | 5;
    this.shop.activeFactions = r.activeFactions as ShopContext['activeFactions'];
    this.shop.slots = r.shopSlots;
    this.shop.nStackMaxedIds = r.maxedNIds;
    this.shop.pityTargetId = r.pityTarget || undefined;
    this.shop.pityFailCount = r.pityFail;
    this.shop.seenIds = r.seenIds;
    this.shop.upgradeLockedForever = r.upgradeLocked;
    this.refreshCost = r.refreshCost;
    this.upgradeLockedForever = r.upgradeLocked;
    this.teamKillXp = r.teamKillXp;
    this.grid = r.grid;
    this.bag.items = r.bagItems;
    this.bag.unlocked = r.bagUnlocked;
    // 战斗态重置
    this.enemies = [];
    this.projectiles = [];
    this.summons = [];
    this.waveActive = false;
    this.waveClearing = false;
    this.gameOver = false;
    this.victory = false;
    this.paused = false;
    this.nextWaveCountdown = this.interWaveGap;
    this.attackCooldowns.clear();
    this.skillCooldowns.clear();
    this.sevenCooldowns.clear();
    this.triggeredEvents.clear();
    this.enragedBosses.clear();
    this.attackSeq.clear();
    this.damageByUnit.clear();
    this.barrierUntil = 0;
    this.teamKillXp = r.teamKillXp;
    this.profileDirty = true;
    this.refreshSynergy();
    return true;
  }
}

// ---------- 工具 ----------
function unlockedSkills(u: DeployedUnit): SkillDef[] {
  return u.config.skills.filter(s => s.unlockLevel === undefined || s.unlockLevel <= u.level);
}

function skillCooldown(s: SkillDef, u: DeployedUnit): number {
  if (s.id === 'arcane_bomb') return Math.max(2, 4 - (u.stacks ?? 1) * 0.2);
  if (s.trigger === 'ultimate') return 6;
  return 5;
}

function shotColor(config: UnitConfig): string {
  if (config.rarity === 'SSR') return '#ef4444';
  if (config.rarity === 'SR') return '#f97316';
  if (config.rarity === 'R') return '#3b82f6';
  return '#22c55e';
}

function factionName(f: FactionId): string {
  const map: Record<FactionId, string> = {
    koumakyou: '红魔乡', youyoumu: '妖妖梦', eiyashou: '永夜抄', fuujinroku: '风神录',
    chireiden: '地灵殿', seirensen: '星莲船', shinreibyou: '神灵庙', kishinjou: '辉针城',
    kanjuden: '绀珠传', sukima_neutral: '隙间之里',
  };
  return map[f];
}
