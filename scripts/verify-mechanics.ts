// 关键机制回归测试：三合一 / 叠层 / 买一锁全 / 7 羁绊 / 解封扩容
import assert from 'node:assert/strict';
import { GameEngine } from '../src/engine/GameEngine';
import { computeSynergies } from '../src/engine/SynergyManager';
import { buildCombatProfile } from '../src/engine/CombatSystem';
import { createInitialGrid, makeUnit } from '../src/engine/BoardAndBag';
import { CORE_INDEX, WORLD_WIDTH, WORLD_HEIGHT, DIFFICULTIES } from '../src/types';
import { currentAttack, gridCenter } from '../src/engine/TowerEntity';
import { createEnemy, damageEnemy, applyDot, applyStun, updateEnemy } from '../src/engine/EnemyEntity';
import { ENEMY_CONFIGS } from '../src/data/waves';
import { ALL_CORE_UNITS } from '../src/data/coreUnits';
import { ALL_FACTION_RSRS } from '../src/data/factionUnits';
import { SKILL_PARAMS } from '../src/data/skillEffects';
import { PORTRAIT_MANIFEST, pendingPortraitIds, unverifiedPortraitIds } from '../src/data/portraits';
import { N_STACK_UNITS, N_UPGRADE_UNITS } from '../src/data/coreUnits';
import { FACTION_RSRS } from '../src/data/factionUnits';
import { buildSaveData, parseSaveData, restoreRun, packUnit, unpackUnit, writeRun, readRun, hasRun, deleteRun } from '../src/engine/RunSave';
import { selectBySelector, shapeHits } from '../src/engine/TDSkill';
import { TD_SKILL_FIELDS } from '../src/data/tdSkillFields';
import { ParticlePool, VfxSystem } from '../src/canvas/VfxSystem';

function forceBuy(engine: GameEngine, id: string) {
  const cfg = [...N_STACK_UNITS, ...N_UPGRADE_UNITS, ...Object.values(FACTION_RSRS).flat()]
    .find(u => u.id === id);
  assert.ok(cfg, `找不到卡牌 ${id}`);
  engine.gold = 99999;
  engine.shop.slots[0] = cfg;
  const ok = engine.buyShopCard(0);
  assert.ok(ok, `购买 ${id} 失败`);
  return cfg;
}

// 1. 初始状态
{
  const e = new GameEngine();
  assert.equal(e.grid[CORE_INDEX].unit?.config.id, 'ssr_reimu');
  assert.equal(e.grid.filter(c => c.unlocked).length, 5);
  assert.equal(e.bag.unlocked, 6);
  console.log('✓ 初始阵眼 / 四角封印 / 6 格背包');
}

// 2. 三合一 9 张 → 3 星
{
  const e = new GameEngine();
  const cfg = FACTION_RSRS.koumakyou[0];
  for (let i = 0; i < 9; i++) forceBuy(e, cfg.id);
  const all = [...e.bag.items, ...e.grid.map(c => c.unit).filter(Boolean)];
  const merged = all.filter(u => u!.config.id === cfg.id);
  assert.equal(merged.length, 1, '9 张同名卡应合成为 1 张');
  assert.equal(merged[0]!.level, 3, '应升到 3 星');
  console.log('✓ 9 张同名 R 连锁三合一 → 3 星');
}

// 3. N_STACK 叠层与满层停刷
{
  const e = new GameEngine();
  const cfg = N_STACK_UNITS[0];
  for (let i = 0; i < 10; i++) forceBuy(e, cfg.id);
  const stackUnit = [...e.bag.items, ...e.grid.map(c => c.unit).filter(Boolean)]
    .find(u => u?.config.id === cfg.id);
  assert.equal(stackUnit?.stacks, 10);
  assert.ok(e.shop.nStackMaxedIds.has(cfg.id), '满层后应加入停刷名单');
  console.log('✓ N 杂卡叠层到 10 且不再刷新');
}

// 4. 买一锁全 + 放弃销毁
{
  const e = new GameEngine();
  const upgrade = N_UPGRADE_UNITS[0];
  forceBuy(e, upgrade.id);
  assert.equal(e.upgradeLockedForever, true);
  assert.ok(e.shop.slots.every(s => s?.rarity !== 'N_UPGRADE'));
  const before = e.gold;
  assert.equal(e.cancelCoreReplace(), true);
  assert.equal(e.gold, before, '放弃不应退款，也不应重复扣款');
  assert.equal(e.grid[CORE_INDEX].unit?.config.id, 'ssr_reimu');
  e.shop.slots[0] = N_UPGRADE_UNITS[1];
  assert.equal(e.buyShopCard(0), false, '锁定后不能再买可升级卡');
  console.log('✓ 买一锁全 / 放弃销毁 / 中路保留灵梦');
}

// 5. 7 羁绊判定：6 张不同 3 星 + 同势力中路自机
{
  const grid = createInitialGrid();
  const faction = 'chireiden';
  const units = FACTION_RSRS[faction];
  units.forEach((cfg, idx) => {
    const u = makeUnit(cfg, idx === 0 ? 1 : idx);
    u.level = 3;
    const cellIndex = idx === 0 ? 1 : [3, 5, 7, 0, 2][idx - 1];
    grid[cellIndex].unit = u;
    grid[cellIndex].unlocked = true;
  });
  const coreUnit = makeUnit(N_UPGRADE_UNITS.find(u => u.faction === faction)!, CORE_INDEX);
  grid[CORE_INDEX].unit = coreUnit;
  const snap = computeSynergies(grid);
  assert.equal(snap.threeStarCounts[faction], 6);
  assert.equal(snap.tiers[faction], 7, '应达成 7 羁绊');
  const profile = buildCombatProfile(snap, 0);
  assert.equal(profile.projectileMult, 3, '地灵殿 7 羁绊应弹道 ×3');
  console.log('✓ 6 张 3 星 + 中路自机 → 7 羁绊，终极属性生效');

  // 只有 5 张 3 星时不应误判
  grid[7].unit = null;
  const snap2 = computeSynergies(grid);
  assert.notEqual(snap2.tiers[faction], 7);
  console.log('✓ 5 张 3 星不会误触发 7 羁绊');
}

// 6. 背包出售：60% 基础价值 × 星级系数
{
  const e = new GameEngine();
  const cfg = FACTION_RSRS.koumakyou[0];
  forceBuy(e, cfg.id);
  const before = e.gold;
  assert.equal(e.sellBagItem(0), true);
  assert.equal(e.gold - before, Math.round(cfg.basePrice * 0.6));
  assert.equal(e.bag.items.length, 0);
  console.log('✓ 背包出售返还 60% 基础价值（1★）');

  forceBuy(e, cfg.id);
  e.bag.items[0].level = 2;
  const before2 = e.gold;
  e.sellBagItem(0);
  assert.equal(e.gold - before2, Math.round(cfg.basePrice * 1.5 * 0.6));
  console.log('✓ 2★ 出售按 1.5 倍基础价值 × 60%');
}

// 7. 刷新费递增与过波重置
{
  const e = new GameEngine();
  e.gold = 99999;
  assert.equal(e.refreshCost, 50);
  e.refreshShop();
  assert.equal(e.gold, 99949);
  assert.equal(e.refreshCost, 75);
  e.refreshShop();
  assert.equal(e.gold, 99874);
  assert.equal(e.refreshCost, 100);
  e.startNextWave();
  let ticks = 0;
  while (e.waveActive && !e.gameOver && ticks < 6000) { e.tick(1 / 30); ticks++; }
  assert.equal(e.refreshCost, 50, '过波后刷新费应重置为 50G');
  console.log('✓ 刷新费 50→75→100，过波重置为 50');
}

// 8. 解封与扩容：价格按已解锁次数递增，与选中哪个角无关
{
  const e = new GameEngine();
  e.gold = 20000;
  assert.equal(e.nextSealCost(), 1500, '第一个解封应最便宜');
  // 任选右下角先解锁，同样只花 1500
  const before = e.gold;
  assert.equal(e.unlockSeal(8), true);
  assert.equal(e.grid[8].unlocked, true);
  assert.equal(before - e.gold, 1500, '先解任意角都是 1500');
  assert.equal(e.nextSealCost(), 3000, '第二次解封 3000');
  assert.equal(e.unlockSeal(0), true);
  assert.equal(before - e.gold, 4500, '前两次共 1500+3000');
  assert.equal(e.nextSealCost(), 5000, '第三次解封 5000');
  // 背包同样按次数：先 7 格 3000，再 8 格 6000
  assert.equal(e.nextBagCost(), 3000);
  const g2 = e.gold;
  assert.equal(e.expandBag(7), true);
  assert.equal(g2 - e.gold, 3000);
  assert.equal(e.nextBagCost(), 6000);
  assert.equal(e.expandBag(8), true);
  assert.equal(e.bag.unlocked, 8);
  console.log('✓ 解封/扩容按次数计价（任选首个最便宜）/ 背包扩至 8 格');
}

// 9. 75 单位唯一 ID + 显式技能参数
{
  const units = [...ALL_CORE_UNITS, ...ALL_FACTION_RSRS];
  assert.equal(units.length, 75, '应有 75 个单位');
  assert.equal(new Set(units.map(u => u.id)).size, 75, '角色 ID 必须唯一');
  assert.ok(units.every(u => u.skills.every(s => !!s.params?.effect)), '每个技能必须有显式效果参数');
  console.log('✓ 75 单位 ID 唯一 / 技能参数显式化');
}

// 10. v3.8 成长系数与固定世界坐标
{
  const r = makeUnit(FACTION_RSRS.koumakyou[0], 1);
  r.level = 2;
  assert.equal(currentAttack(r), Math.round(r.config.baseAttack * 2.1));
  r.level = 3;
  assert.equal(currentAttack(r), Math.round(r.config.baseAttack * 4.6));
  const stack = makeUnit(N_STACK_UNITS[0], 1);
  stack.stacks = 10;
  assert.equal(currentAttack(stack), Math.round(stack.config.baseAttack * (1 + 0.16 * 9)));
  const up = makeUnit(N_UPGRADE_UNITS[0], 4);
  up.level = 5;
  assert.equal(currentAttack(up), Math.round(up.config.baseAttack * (1 + 0.14 * 4)), '核心不再有 ×3');
  const center = gridCenter(4);
  assert.equal(center.x, WORLD_WIDTH / 2);
  assert.equal(center.y, WORLD_HEIGHT / 2);
  assert.equal(createEnemy(ENEMY_CONFIGS.slime_s, 1).x, WORLD_WIDTH / 2);
  console.log('✓ 成长系数 / 固定世界坐标');
}

// 11. 伤害契约：法抗独立、暴击与 Boss 斩杀上限
{
  const enemy = createEnemy(ENEMY_CONFIGS.ghost, 1);
  const physical = damageEnemy(enemy, 100, {});
  assert.equal(physical, 100, '幽灵物理护甲为 0');
  const magicEnemy = createEnemy(ENEMY_CONFIGS.ghost, 1);
  const magic = damageEnemy(magicEnemy, 100, { kind: 'magic' });
  assert.equal(magic, 65, '幽灵法抗 35% 独立生效');
  const snap = computeSynergies(createInitialGrid());
  snap.tiers.koumakyou = 7;
  snap.tiers.kanjuden = 7;
  const profile = buildCombatProfile(snap, 999999);
  assert.ok(profile.critChance <= 0.65 && profile.critDamage <= 1.5);
  assert.ok(profile.armorShred <= 0.4 && profile.bossExecutePct <= 0.25);
  console.log('✓ 物理/法术伤害 / 暴击与斩杀上限');
}

// 12. DOT 三通道与硬控上限
{
  const e = createEnemy(ENEMY_CONFIGS.slime_s, 1);
  applyDot(e, 'burn', 'A', 10, 1);
  applyDot(e, 'poison', 'B', 12, 1);
  applyDot(e, 'bleed', 'C', 8, 1);
  assert.equal(e.dots.burn.length + e.dots.poison.length + e.dots.bleed.length, 3);
  updateEnemy(e, 0.5, 0);
  assert.ok(e.hp < e.maxHp, 'DOT 应在 0.5 秒结算');
  const boss = createEnemy(ENEMY_CONFIGS.boss_final, 1);
  assert.equal(applyStun(boss, 3), true);
  assert.ok(boss.stunTime <= 0.45, 'Boss 单次硬控不超过 0.45 秒');
  updateEnemy(boss, 0.5, 0);
  assert.equal(boss.stunImmuneTime, 3, 'Boss 硬控结束后免疫 3 秒');
  assert.equal(applyStun(boss, 3), false, '免疫期不刷新硬控');
  console.log('✓ DOT 三通道 / Boss 控制上限与免疫');
}

// 13. 归属击杀：个人收益只给最终伤害来源
{
  const e = new GameEngine();
  const owner = makeUnit(N_UPGRADE_UNITS[0], 1);
  const bystander = makeUnit(N_UPGRADE_UNITS[1], 3);
  e.grid[1].unit = owner;
  e.grid[3].unit = bystander;
  const enemy = createEnemy(ENEMY_CONFIGS.slime_s, 1);
  enemy.hp = 1;
  enemy.lastHitBy = owner.instanceId;
  e.enemies.push(enemy);
  damageEnemy(enemy, 5, { kind: 'true' });
  e.tick(1 / 30);
  assert.equal(owner.kills, 1, '最终伤害来源应获得击杀');
  assert.equal(bystander.kills, 0, '旁观单位不应获得个人击杀收益');
  assert.ok(e.teamKillXp >= 1, '队伍经验独立累计');
  console.log('✓ 归属击杀 / 队伍经验分离');
}

// 14. 商店保底与自动开波真实时间
{
  const e = new GameEngine();
  const target = FACTION_RSRS.koumakyou[0];
  e.shop.seenIds.add(target.id);
  assert.equal(e.setPityTarget(target.id), true);
  e.shop.pityFailCount = 6;
  e.gold = 99999;
  e.refreshShop();
  assert.ok(e.shop.slots.some(s => s?.id === target.id), '第 7 次刷新应保底目标');
  assert.equal(e.shop.pityFailCount, 0);

  const tickEngine = new GameEngine();
  tickEngine.speed = 2;
  tickEngine.autoNextWave = true;
  tickEngine.nextWaveCountdown = 4;
  tickEngine.tick(0.5);
  assert.equal(tickEngine.nextWaveCountdown, 3.5, '2x 不压缩决策间隔');
  console.log('✓ 商店保底 / 真实时间自动开波');
}

// ===== v4.7 环形跑道 / 难度（master 对齐） =====

// 15. 怪物绕满一圈回到起点继续循环，不判负
{
  const enemy = createEnemy(ENEMY_CONFIGS.slime_s, 1);
  let loops = 0;
  for (let i = 0; i < 2000; i++) {
    if (updateEnemy(enemy, 0.05, i * 0.05)) loops++;
  }
  assert.ok(loops >= 1, '怪物应至少绕完一圈');
  assert.ok(enemy.progress >= 0 && enemy.progress < 1, '绕圈后 progress 归零继续');
  assert.ok(enemy.hp > 0, '循环不应导致怪物自行消失');
  console.log('✓ v4.7 怪物循环跑圈不消失');
}

// 16. 场上总数达 cap 判负（非漏怪）
{
  const e = new GameEngine();
  e.setDifficulty('normal');
  assert.equal(e.loseMonsterCap, 40, '四档难度 cap 均为 40');
  // 灌入 cap-1 只怪不判负
  for (let i = 0; i < e.loseMonsterCap - 1; i++) {
    e.enemies.push(createEnemy(ENEMY_CONFIGS.slime_s, 1));
  }
  e.tick(1 / 30);
  assert.equal(e.gameOver, false, 'cap-1 不判负');
  e.enemies.push(createEnemy(ENEMY_CONFIGS.slime_s, 1));
  e.tick(1 / 30);
  assert.equal(e.gameOver, true, '达到 cap 立即判负');
  assert.equal(e.victory, false);
  console.log('✓ v4.7 场上总数判负（取消漏怪）');
}

// 17. 出怪队列清空即结算，不等场上清空；间隔=难度 gap
{
  const e = new GameEngine();
  e.setDifficulty('hard');
  assert.equal(e.interWaveGap, 7, '困难 gap=7');
  e.startNextWave();
  // 清空出怪队列，但保留一只怪在场上
  e.spawnQueue = [];
  e.enemies.push(createEnemy(ENEMY_CONFIGS.slime_s, 1));
  const goldBefore = e.gold;
  e.checkWaveEndForTest();
  assert.equal(e.waveActive, false, '队列空即结束本波，不等场上清空');
  assert.ok(e.gold > goldBefore, '应结算波次奖励');
  assert.ok(e.enemies.length > 0, '场上怪仍然存活');
  assert.ok(e.nextWaveCountdown >= 7 - 0.01, '倒计时设为难度 gap');
  console.log('✓ v4.7 连续出怪：队列清空即结算 + 难度间隔');
}

// 18. 四档难度参数 + 快照
{
  const e = new GameEngine();
  const expect: Record<string, number> = { easy: 12, normal: 9, hard: 7, expert: 5 };
  for (const key of Object.keys(expect) as Array<keyof typeof expect>) {
    e.setDifficulty(key);
    assert.equal(e.difficulty, key);
    assert.equal(e.interWaveGap, expect[key], `${key} gap`);
    assert.equal(e.loseMonsterCap, 40, `${key} cap`);
  }
  const snap = e.getSnapshot();
  assert.equal(snap.difficulty, 'expert');
  assert.equal(snap.maxMonsters, 40);
  assert.equal(snap.waveClearing, false);
  console.log('✓ v4.7 四档难度参数 / 快照');
}

// 19. 第 50 波清场通关
{
  const e = new GameEngine();
  e.wave = e.totalWaves - 1;
  e.startNextWave(); // 进入第 50 波
  assert.equal(e.wave, e.totalWaves);
  e.spawnQueue = [];
  e.enemies.push(createEnemy(ENEMY_CONFIGS.slime_s, 1));
  e.checkWaveEndForTest();
  assert.equal(e.waveClearing, true, '末波有残怪进入清场态');
  assert.equal(e.gameOver, false, '清场未完成不通关');
  e.enemies = [];
  e.checkWaveEndForTest();
  assert.equal(e.gameOver, true, '杀光场上怪才通关');
  assert.equal(e.victory, true);
  console.log('✓ v4.7 第 50 波清场通关');
}

// 20. 本局存档：打包/解析/重建（对齐 master run.save）
{
  const e = new GameEngine();
  e.setDifficulty('expert');
  e.wave = 17;
  const cfg = FACTION_RSRS.koumakyou[0];
  forceBuy(e, cfg.id);
  e.deployFromBagById(e.bag.items[0].instanceId, 1);
  e.gold = 4321;
  e.grid[1].unit!.level = 3;
  e.grid[1].unit!.mp = 55;
  e.grid[1].unit!.targetPriority = 'lowestHp';
  e.grid[1].unit!.ultimateMode = 'hold';
  const data = buildSaveData(e as unknown as Parameters<typeof buildSaveData>[0]);
  const round = parseSaveData(JSON.stringify(data));
  assert.ok(round, '存档应可解析');
  assert.equal(round!.difficulty, 'expert');
  assert.equal(round!.gold, 4321);
  assert.equal(round!.wave, 17);
  const restored = restoreRun(round!);
  assert.equal(restored.gold, 4321);
  assert.equal(restored.wave, 17);
  const ru = restored.grid[1].unit!;
  assert.equal(ru.config.id, cfg.id);
  assert.equal(ru.level, 3);
  assert.equal(ru.mp, 55);
  assert.equal(ru.targetPriority, 'lowestHp');
  assert.equal(ru.ultimateMode, 'hold');
  assert.equal(restored.grid.filter(c => c.unlocked).length, 5, '四角仍封印');

  // 单位打包/解包往返
  const packed = packUnit(e.grid[1].unit!);
  const unpacked = unpackUnit(packed, 1)!;
  assert.equal(unpacked.config.id, cfg.id);
  assert.equal(unpacked.level, 3);

  // 版本不符拒读
  assert.equal(parseSaveData(JSON.stringify({ version: 99 })), null);
  assert.equal(parseSaveData('not json'), null);
  console.log('✓ v4.7 本局存档打包/解析/重建/版本校验');
}

// 21. Save/load 端到端（内存 Storage）
{
  const e = new GameEngine();
  e.setDifficulty('hard');
  e.gold = 8888;
  e.wave = 9;
  const mem = new Map<string, string>();
  const storage = {
    getItem: (k: string) => mem.get(k) ?? null,
    setItem: (k: string, v: string) => { mem.set(k, v); },
    removeItem: (k: string) => { mem.delete(k); },
  };
  // 直接测试底层持久化（引擎方法用浏览器 localStorage，无 DOM 时返回 false）
  assert.equal(writeRun(buildSaveData(e as unknown as Parameters<typeof buildSaveData>[0]), storage), true);
  assert.equal(hasRun(storage), true);
  const loaded = readRun(storage);
  assert.equal(loaded?.gold, 8888);
  assert.equal(loaded?.difficulty, 'hard');
  deleteRun(storage);
  assert.equal(hasRun(storage), false);
  console.log('✓ v4.7 存档读写/删除端到端（内存 Storage）');
}

// 22. v4.2 TD 字段覆盖 + shape/selector 结算
{
  // master 提取的 TD 字段应覆盖关键技能
  assert.ok(Object.keys(TD_SKILL_FIELDS).length >= 100, 'TD 字段覆盖 ≥100 技能');
  const sakuya = TD_SKILL_FIELDS['knife_barrage']!;
  assert.equal(sakuya.shape, 'line', '飞刀弹幕为 line 形状');
  assert.equal(sakuya.selector, 'front');
  assert.equal(sakuya.maxTargets, 3);
  assert.ok(TD_SKILL_FIELDS['money_grab']!.capPerWave, '经济技能带 capPerWave');

  // 造几个敌人测 selector
  const mk = (id: string, prog: number, hp: number, slow = 1) => {
    const e = createEnemy(ENEMY_CONFIGS.slime_s, 1);
    e.id = id; e.progress = prog; e.hp = hp; e.maxHp = 100; e.slowFactor = slow;
    e.x = prog * 400; e.y = 100;
    return e;
  };
  const cands = [mk('a', 0.2, 90), mk('b', 0.8, 30), mk('c', 0.5, 60, 0.7)];
  const origin = { x: 0, y: 100 };
  assert.equal(selectBySelector(cands, 'front', origin, 1)[0].id, 'b', 'front 选进度最大');
  assert.equal(selectBySelector(cands, 'strongest', origin, 1)[0].id, 'a', 'strongest 选血最高');
  assert.equal(selectBySelector(cands, 'lowestHp', origin, 1)[0].id, 'b', 'lowestHp 选血比例最低');
  assert.equal(selectBySelector(cands, 'slowed', origin, 1)[0].id, 'c', 'slowed 选减速目标');

  // shape：circle 以目标为圆心
  const target = cands[1];
  const circle = shapeHits('circle', origin, target, cands, 50, 90, 24, 3);
  assert.ok(circle.includes(target), 'circle 必含目标');
  assert.ok(circle.length <= 3, 'maxTargets 上限');
  // fan：扇形命中数受 maxTargets 限制
  const fan = shapeHits('fan', origin, target, cands, 200, 120, 24, 2);
  assert.ok(fan.length <= 2, 'fan maxTargets 硬上限');
  // single 只命中目标
  const single = shapeHits('single', origin, target, cands, 50);
  assert.equal(single.length, 1);
  assert.equal(single[0].id, target.id);
  console.log('✓ v4.2 TD 字段覆盖 / shape / selector 结算');
}

// 23. v4.5 粒子池 + Boss 演出事件
{
  const pool = new ParticlePool();
  pool.emit(100, 100, '#ff4d6d', 14, 140, 0.8);
  assert.equal(pool.all().length, 14);
  pool.tick(0.4);
  assert.ok(pool.all().length <= 14, '粒子随寿命衰减');
  // 超预算环形复用，不会超过 180
  for (let i = 0; i < 30; i++) pool.emit(50, 50, '#fff', 20);
  assert.ok(pool.all().length <= 180, '粒子池上限 180');

  const vfx = new VfxSystem();
  vfx.spawn('quake', 200, 100, 20);
  assert.equal(vfx.seismic, 0.45, 'Boss 降临触发抖动');
  assert.ok(vfx.all().some(e => e.kind === 'quake'));
  assert.ok(vfx.particles.all().length > 0, 'Boss 降临喷射碎屑');
  vfx.spawn('enrage', 200, 100, 18);
  assert.ok(vfx.all().some(e => e.kind === 'enrage'));
  vfx.setQuality('low');
  vfx.tick(0.016);
  assert.equal(vfx.seismic, 0, '低画质关闭抖动');
  console.log('✓ v4.5 粒子池上限 / Boss 降临·狂怒演出');
}

// 24. Boss 半血狂怒事件（引擎侧）
{
  const bossCfg = Object.values(ENEMY_CONFIGS).find(c => c.isBoss)!;
  assert.ok(bossCfg, '存在 Boss 配置');
  const e = new GameEngine();
  const events: string[] = [];
  e.addListener({ onVfx: a => events.push(a.kind) });
  const boss = createEnemy(bossCfg, 1);
  boss.hp = boss.maxHp * 0.4; // 直接压到半血以下
  e.enemies.push(boss);
  e.tick(1 / 30);
  assert.ok(events.includes('enrage'), 'Boss 半血应触发狂怒演出');
  events.length = 0;
  e.tick(1 / 30);
  assert.ok(!events.includes('enrage'), '狂怒只触发一次');
  console.log('✓ v4.5 Boss 半血狂怒单次触发');
}

// 25. 原地重开：清空战斗态、保留难度选择
{
  const e = new GameEngine();
  e.setDifficulty('expert');
  e.gold = 4321;
  e.wave = 7;
  e.startNextWave();
  e.enemies.push(createEnemy(Object.values(ENEMY_CONFIGS)[0]!, 1));
  e.paused = true;
  e.gameOver = true;
  e.upgradeLockedForever = true;
  e.refreshCost = 175;
  e.resetRun();
  assert.equal(e.wave, 0, '重开后波次归零');
  assert.equal(e.gold, 300, '重开后金币恢复初始');
  assert.equal(e.enemies.length, 0, '重开后场上清空');
  assert.equal(e.gameOver, false, '重开后结束态清除');
  assert.equal(e.paused, false, '重开后不再暂停');
  assert.equal(e.waveActive, false, '重开后无进行中波次');
  assert.equal(e.upgradeLockedForever, false, '重开后核心锁全解除');
  assert.equal(e.refreshCost, 50, '重开后刷新费重置');
  assert.equal(e.difficulty, 'expert', '重开保留难度选择');
  assert.equal(e.interWaveGap, DIFFICULTIES.expert.gap, '重开后难度间隔仍生效');
  assert.equal(e.grid.filter(c => c.unlocked).length, 5, '重开后封印复位');
  assert.equal(e.bag.unlocked, 6, '重开后背包复位');
  console.log('✓ 原地重开清空战斗态并保留难度');
}

// 26. 失败购买不污染商店已见记录
{
  const e = new GameEngine();
  const cfg = FACTION_RSRS.koumakyou[0];
  e.shop.slots[0] = cfg;
  e.gold = 0;
  assert.equal(e.buyShopCard(0), false, '金币不足应购买失败');
  assert.ok(!e.shop.seenIds.has(cfg.id), '失败购买不应把卡标记为已见');
  console.log('✓ 失败购买不污染保底统计');
}

// 27. Boss 龙威封印：封印非核心阵眼、停攻、到期解除
{
  const e = new GameEngine();
  const kinds: string[] = [];
  e.addListener({ onVfx: a => kinds.push(a.kind) });
  const bossCfg = Object.values(ENEMY_CONFIGS).find(c => c.isBoss)!;
  assert.ok(bossCfg, '存在 Boss 配置');
  const boss = createEnemy(bossCfg, 1);
  const c1 = gridCenter(1);
  boss.x = c1.x; boss.y = c1.y;
  e.enemies.push(boss);
  e.grid[1].unit = makeUnit(FACTION_RSRS.koumakyou[0], 1);
  e.dragonSealCooldown = 0.01;
  e.updateDragonSealForTest(0.02);
  assert.ok(e.isCellSealed(1), 'Boss 在场冷却到期后封印非核心阵眼');
  assert.ok(!e.isCellSealed(CORE_INDEX), '核心阵眼不会被龙威封印');
  assert.ok(e.dragonSealCooldown > 11.9, '封印后冷却重置为 12 秒');
  assert.ok(kinds.includes('seal'), '封印生成 seal 演出事件');
  const seqBefore = e.attackSequenceForTest(1);
  e.updateTowersForTest(0.1);
  assert.equal(e.attackSequenceForTest(1), seqBefore, '封印期间塔停止攻击');
  e.elapsed += 5.1;
  assert.ok(!e.isCellSealed(1), '5 秒后封印自动解除');
  console.log('✓ Boss 龙威封印：选格/停攻/演出/到期解除');
}

// 28. 核心单位旗舰技能：effect 与 master game_data.json 一致，不再千技一面
{
  const flagship: Record<string, string> = {
    dream_seal: 'splash_hit', local_the_world: 'stun', execute_reset: 'cd_reduce',
    bounce_full: 'chain', gold_as_damage: 'gold_damage', push_back_wind: 'knockback',
    laser_straight: 'pierce', doll_army: 'summon', heavy_missile: 'multi_shot',
    seven_magic_circle: 'area',
  };
  for (const [id, effect] of Object.entries(flagship)) {
    assert.equal(SKILL_PARAMS[id]?.effect, effect, `${id} 旗舰 effect 应与 master 一致`);
  }
  const coreIds = [...ALL_CORE_UNITS.flatMap(u => u.skills.map(s => s.id))];
  const distinct = new Set(coreIds.map(id => SKILL_PARAMS[id]?.effect));
  assert.ok(distinct.size >= 20, `核心 40 技能应覆盖 ≥20 种 effect，实际 ${distinct.size}`);
  console.log(`✓ 核心旗舰技能 effect 对齐 master（${distinct.size} 种机制）`);
}

// 29. 立绘身份：已核对身份的角色使用明确授权素材，不被生成图覆盖
{
  const approved = Object.values(PORTRAIT_MANIFEST)
    .filter(a => a.status === 'approved')
    .map(a => a.id)
    .sort();
  const expected = ['n_marisa', 'n_youmu', 'r_cirno', 'r_keyaki', 'ssr_reimu'];
  assert.deepEqual(approved, expected, '已审核立绘应为 5 个身份可追溯的角色');
  for (const id of expected) {
    const a = PORTRAIT_MANIFEST[id];
    assert.equal(a.license, 'CC BY 4.0', `${id} 应有明确授权`);
    assert.equal(a.source, 'Taisei Project', `${id} 应有明确来源`);
    assert.ok(!a.portrait.includes('/generated/'), `${id} 不应使用生成图`);
  }
  assert.equal(pendingPortraitIds().length, 0, '全部 75 个单位均有外部图，无生成图占位');

  // 身份已核对、授权待确认的同人图：不得冒充 CC BY，但来源必须可追溯
  const unverified = unverifiedPortraitIds().sort();
  const expectedUnverified = ['n_alice', 'n_patchouli', 'n_sakuya', 'n_sanae'];
  assert.equal(unverified.length, 70, '共 70 个单位使用身份已核对的同人图');
  for (const id of expectedUnverified) {
    const a = PORTRAIT_MANIFEST[id];
    assert.ok(a.originId?.startsWith('pixiv:'), `${id} 应保留 Pixiv ID 供追溯`);
  }
  for (const id of unverified) {
    const a = PORTRAIT_MANIFEST[id];
    assert.ok(a.identityVerified, `${id} 身份应已逐张核对`);
    assert.ok(a.originId?.startsWith('pixiv:') || a.originId?.startsWith('danbooru:'),
      `${id} 应有可追溯来源 ID`);
    assert.ok(a.license.includes('授权未确认'), `${id} 不得冒充已授权`);
    assert.ok(!a.portrait.includes('/generated/'), `${id} 不应使用生成图`);
  }
  console.log(`✓ 立绘身份：${approved.length} CC BY / ${unverified.length} 身份已核对·授权待确认 / ${pendingPortraitIds().length} 占位`);
}

console.log('\n全部关键机制验证通过 ✅');
