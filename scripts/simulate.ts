// 无浏览器全流程模拟：验证 50 波循环圈是否可通关
// 运行：npm run simulate
import { GameEngine } from '../src/engine/GameEngine';
import { canPlaceAt } from '../src/engine/BoardAndBag';
import { FACTION_NAMES, DIFFICULTIES } from '../src/types';
import type { UnitConfig, FactionId, Difficulty } from '../src/types';

const verbose = process.env.VERBOSE === '1';
let seed = 1;
/** 可复现的伪随机数，方便对比不同数值方案 */
function seededRandom() {
  seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
  return seed / 4294967296;
}
const nativeRandom = Math.random;
function setSeed(s: number) { seed = s; Math.random = seededRandom; }
function restoreRandom() { Math.random = nativeRandom; }

const DIFFICULTY = (process.env.DIFFICULTY ?? 'normal') as Difficulty;

function run(seedLabel: string, replaceCore: boolean) {
  let pendingReplace: UnitConfig | null = null;
  const engine = new GameEngine([{
    onCoreReplaceRequested: cfg => { pendingReplace = cfg; },
  }]);
  engine.setDifficulty(DIFFICULTY in DIFFICULTIES ? DIFFICULTY : 'normal');
  // v4.7：连续出怪后 waveActive 会在队列清空时变 false，但场上仍有残怪。
  // 模拟器的开波循环改为「本波已开且队列/场上均处理完」才推进，
  // 等间隔倒计时到点即开下一波，与真实 autoNextWave 行为一致。
  engine.autoNextWave = false;
  const focus = engine.shop.activeFactions.find(f => f !== 'sukima_neutral') as FactionId;

  const log = (...args: unknown[]) => { if (verbose) console.log(...args); };

  function deployAll() {
    for (let i = engine.bag.items.length - 1; i >= 0; i--) {
      const u = engine.bag.items[i];
      if (!u) continue; // 三合一可能移除其他背包项，导致索引偏移
      const cellIdx = engine.grid.findIndex(c => canPlaceAt(c, u.config));
      if (cellIdx >= 0) engine.deployFromBag(i, cellIdx);
    }
  }

  function shopPhase() {
    // 优先买能合成的卡，其次买同势力卡和 N 杂卡
    for (let pass = 0; pass < 3; pass++) {
      for (let i = 0; i < 3; i++) {
        const cfg = engine.shop.slots[i];
        if (!cfg) continue;
        if (engine.gold < cfg.basePrice) continue;
        if (cfg.rarity === 'N_UPGRADE') {
          // 买一锁全：只在策略允许且经济成型后购买（验证替换路线）
          if (!replaceCore || engine.wave < 12 || engine.gold < 1800) continue;
          engine.buyShopCard(i);
          if (pendingReplace) engine.confirmCoreReplace();
          pendingReplace = null;
          continue;
        }
        const same = engine.bag.items.filter(b => b.config.id === cfg.id).length
          + engine.grid.filter(c => c.unit?.config.id === cfg.id).length;
        const isFocus = cfg.faction === focus;
        const full = engine.bag.items.length >= engine.bag.unlocked;
        if (full && same < 2 && cfg.rarity !== 'N_UPGRADE') continue;
        // 金币充裕时优先聚焦势力；早期什么都买，先铺满场上
        if (cfg.rarity === 'R' || cfg.rarity === 'SR') {
          if (engine.gold > 2000 && !isFocus && same < 2) continue;
        }
        engine.buyShopCard(i);
        deployAll();
      }
      if (engine.gold > 700 && pass < 2) engine.refreshShop();
    }

    // 商店升级
    while (engine.shop.level < 5 && engine.gold > (engine.shop.level < 3 ? 800 : 2200)) {
      if (!engine.buyShopUpgrade()) break;
    }
    // 解封四角
    for (const idx of [0, 2, 6, 8]) {
      const cell = engine.grid[idx];
      if (!cell.unlocked && engine.gold > (cell.unlockCost ?? 99999) + 400) {
        engine.unlockSeal(idx);
      }
    }
    deployAll();
  }

  let ticks = 0;
  let soldTooMany = 0;
  while (!engine.gameOver && engine.wave < 50) {
    shopPhase();
    // v4.7：出怪队列清空后进入难度间隔倒计时；期间循环怪仍在场上被塔攻击
    if (engine.wave > 0) {
      const gapTicks = Math.ceil(engine.interWaveGap * 30);
      for (let g = 0; g < gapTicks && !engine.gameOver; g++) {
        engine.tick(1 / 30);
        ticks++;
      }
    }
    if (engine.gameOver) break;
    const tickBefore = engine.wave;
    engine.startNextWave();
    while (engine.waveActive && !engine.gameOver && ticks < 200000) {
      engine.tick(1 / 30);
      ticks++;
    }
    if (engine.wave === tickBefore) break;
    const threeStar = Object.entries(engine.synergy.threeStarCounts).filter(([, n]) => n > 0).map(([f, n]) => `${FACTION_NAMES[f as FactionId]}3★×${n}`).join(' ');
    log(`W${String(engine.wave).padStart(2)} ${engine.victory ? 'WIN' : engine.gameOver ? 'LOSE' : 'OK '} 金${String(engine.gold).padStart(6)} 怪${String(engine.enemies.length).padStart(2)} 三星[${threeStar}] 7羁绊=${engine.synergy.sevenTierFaction ?? '-'}`);
    if (ticks >= 200000) break;
  }

  const surviving = engine.grid.filter(c => c.unit).length;
  const mvp = engine.getMvp();
  console.log(`[${seedLabel}] 结果=${engine.victory ? '通关' : '失败'} 波次=${engine.wave}/50 剩余金币=${engine.gold} 上场=${surviving} 7羁绊=${engine.synergy.sevenTierFaction ?? '无'} MVP=${mvp?.name ?? '-'}/${Math.round(mvp?.damage ?? 0)} 模拟帧=${ticks}${soldTooMany ? '' : ''}`);
  return { victory: engine.victory, wave: engine.wave };
}

const trials = Number(process.env.TRIALS ?? 2);
let wins = 0;
let total = 0;
for (let trial = 0; trial < trials; trial++) {
  setSeed(trial + 1);
  const a = run(`种子${trial + 1}-常规`, false);
  setSeed(trial + 101);
  const b = run(`种子${trial + 1}-替换`, true);
  wins += Number(a.victory) + Number(b.victory);
  total += 2;
}
restoreRandom();
console.log(`通关率：${wins}/${total}`);
