// ============================================================
// GameScreen.tsx —— 核心战斗界面（保卫萝卜式 2.5D / v3.6 规则）
// ============================================================
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { GameEngine, type EngineListener } from '@/engine/GameEngine';
import type { SynergySnapshot } from '@/engine/SynergyManager';
import { portraitFor, chibiFor } from '@/data/portraits';
import { ALL_CORE_UNITS } from '@/data/coreUnits';
import { ALL_FACTION_RSRS } from '@/data/factionUnits';
import { FACTION_NAMES, WORLD_WIDTH, WORLD_HEIGHT, DIFFICULTIES, type DeployedUnit, type UnitConfig, type FactionId, type Difficulty } from '@/types';
import { SHOP_LEVEL_COST } from '@/engine/ShopSystem';
import { canPierceWhenBagFull } from '@/engine/BoardAndBag';
import { gridCenter } from '@/engine/TowerEntity';
import { gameAudio } from '@/audio/AudioManager';
import { hasRun } from '@/engine/RunSave';

import {
  clear, drawTrack, drawGrid, drawActors, drawCountdownOverlay,
  getViewport, screenToWorld, type RenderState,
} from '@/canvas/ArenaRenderer';
import { VfxSystem } from '@/canvas/VfxSystem';

import { ReplaceModal } from './ReplaceModal';
import { UnitDetailModal } from './UnitDetailModal';
import { GameOverModal } from './GameOverModal';
import { TutorialModal } from './TutorialModal';
import { DifficultyModal } from './DifficultyModal';
import { useGameStore } from '@/store/useGameStore';
import { tierBonusText } from '@/engine/SynergyManager';

const TUTORIAL_KEY = 'th_core_td_tutorial_v1';

function tutorialSeen(): boolean {
  try { return window.localStorage.getItem(TUTORIAL_KEY) === '1'; } catch { return false; }
}
function markTutorialSeen(): void {
  try { window.localStorage.setItem(TUTORIAL_KEY, '1'); } catch { /* 存储不可用时仅本次生效 */ }
}
const rarityRibbon: Record<string, string> = {
  N_STACK: '#4ecdc4', N_UPGRADE: '#6fc45a', R: '#5aa9ff', SR: '#ff9f43', SSR: '#ff6b6b',
};
const rarityBorder: Record<string, string> = {
  N_STACK: '#2f9e96', N_UPGRADE: '#4caf50', R: '#3b82f6', SR: '#f97316', SSR: '#ef4444',
};

interface Badge { faction: FactionId; tier: number; label: string }

export const GameScreen: React.FC = () => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const fieldRef = useRef<HTMLDivElement>(null);
  const engineRef = useRef<GameEngine | null>(null);
  const vfxRef = useRef(new VfxSystem());
  const portraitsRef = useRef(new Map<string, HTMLImageElement>());
  const chibisRef = useRef(new Map<string, HTMLImageElement>());
  const hoveredRef = useRef<number | null>(null);
  const rafRef = useRef(0);
  const lastTsRef = useRef(0);
  const toastTimerRef = useRef(0);
  const toastHideTimerRef = useRef(0);

  const [, forceRender] = useState(0);
  const rerender = useCallback(() => forceRender(v => v + 1), []);
  const [engineReady, setEngineReady] = useState(false);
  // 战场按容器可用宽高等比缩放：矮屏（如 360×568）不再靠 overflow 裁切阵眼，
  // 地址栏收起/横竖屏变化时由 ResizeObserver 重新计算。
  const [fieldSize, setFieldSize] = useState({ w: 0, h: 0 });

  const needTutorial = typeof window !== 'undefined' && !tutorialSeen();
  // v4.7 流程：标题 → 点开始游戏 → 难度弹窗 → 教程（首次）→ 开局
  const [showStart, setShowStart] = useState(true);
  const [showDifficulty, setShowDifficulty] = useState(false);
  const [hasRunSave, setHasRunSave] = useState(false);
  // 解锁确认：点击封印格/背包空位先弹确认框，显示当前价格（按解锁次数递增）
  const [pendingUnlock, setPendingUnlock] = useState<{ kind: 'seal'; index: number } | { kind: 'bag'; to: number } | null>(null);
  const [showTutorial, setShowTutorial] = useState(false);
  const [synergy, setSynergy] = useState<SynergySnapshot | null>(null);
  const [gold, setGold] = useState(300);
  const [showReplace, setShowReplace] = useState(false);
  const [replaceCfgId, setReplaceCfgId] = useState<string | null>(null);
  const [hoveredGrid, setHoveredGrid] = useState<number | null>(null);
  const [detailInstanceId, setDetailInstanceId] = useState<string | null>(null);
  const [detailLocation, setDetailLocation] = useState('');
  const [countdown, setCountdown] = useState(4);
  // v4.7：标题/难度/教程期间一律暂停，选完难度且教程结束后才开局
  const [paused, setPaused] = useState(true);
  const [speed, setSpeed] = useState<1 | 2>(1);
  const [autoNext, setAutoNext] = useState(true);
  const [muted, setMuted] = useState(false);
  // 画质自动适配手机：低端设备（低核心数/低内存）默认低画质，不再暴露手动开关
  const [lowQuality] = useState(() => {
    if (typeof navigator === 'undefined') return false;
    const cores = navigator.hardwareConcurrency ?? 4;
    const mem = (navigator as Navigator & { deviceMemory?: number }).deviceMemory ?? 4;
    return cores <= 4 || mem <= 2;
  });
  // RAF 循环只挂载一次，用 ref 读取当前画质，避免闭包拿到过期值
  const lowQualityRef = useRef(lowQuality);
  const [gameOver, setGameOver] = useState(false);
  // 结算后选择"查看战场"：保留最终棋盘，但提供始终可见的重开入口，避免死局
  const [reviewing, setReviewing] = useState(false);
  const [victory, setVictory] = useState(false);
  const [banner, setBanner] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const store = useGameStore();

  const showBanner = useCallback((text: string) => {
    setBanner(text);
    window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setBanner(null), 2800);
  }, []);

  const showToast = useCallback((text: string) => {
    window.clearTimeout(toastHideTimerRef.current);
    setToast(text);
    toastHideTimerRef.current = window.setTimeout(() => setToast(t => (t === text ? null : t)), 1200);
  }, []);

  const openDetail = useCallback((u: DeployedUnit, location: string) => {
    setDetailInstanceId(u.instanceId);
    setDetailLocation(location);
  }, []);

  const restartRun = useCallback(() => {
    const engine = engineRef.current;
    if (!engine) return;
    engine.resetRun();
    setGameOver(false);
    setReviewing(false);
    setPaused(false);
    setDetailInstanceId(null);
    setHoveredGrid(null);
    setSynergy(engine.synergy);
    setGold(engine.gold);
    setHasRunSave(hasRun());
    setBanner(null);
    rerender();
    gameAudio.playBgm('battle');
  }, [rerender]);

  const updateCanvasSize = useCallback(() => {
    const canvas = canvasRef.current;
    const parent = canvas?.parentElement;
    if (!canvas || !parent) return;
    const rect = parent.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.max(1, rect.width * dpr);
    canvas.height = Math.max(1, rect.height * dpr);
    canvas.style.width = rect.width + 'px';
    canvas.style.height = rect.height + 'px';
    canvas.getContext('2d')?.setTransform(dpr, 0, 0, dpr, 0, 0);
  }, []);

  useEffect(() => {
    const field = fieldRef.current;
    if (!field) return;
    const measure = () => {
      const { width, height } = field.getBoundingClientRect();
      if (width <= 0 || height <= 0) return;
      const scale = Math.min(width / WORLD_WIDTH, height / WORLD_HEIGHT);
      setFieldSize(prev => {
        const w = Math.floor(WORLD_WIDTH * scale);
        const h = Math.floor(WORLD_HEIGHT * scale);
        return prev.w === w && prev.h === h ? prev : { w, h };
      });
    };
    measure();
    // 布局（顶栏/背包/商店）在首帧后才稳定，延后一帧测量，避免按未收缩的高度算出 1:1 尺寸
    const schedule = () => requestAnimationFrame(measure);
    const observer = new ResizeObserver(schedule);
    observer.observe(field);
    window.addEventListener('resize', schedule);
    schedule();
    return () => {
      observer.disconnect();
      window.removeEventListener('resize', schedule);
    };
    // 引擎未就绪时组件提前 return null，ref 尚未挂载；ready 后必须重跑一次
  }, [engineReady]);

  useEffect(() => { if (fieldSize.w > 0) updateCanvasSize(); }, [fieldSize.w, fieldSize.h, updateCanvasSize]);

  // 初始化引擎与存档
  useEffect(() => {
    store.load();
    setHasRunSave(hasRun());
    const listeners: EngineListener[] = [{
      onGoldChange: setGold,
      onWaveChange: w => {
        rerender();
        gameAudio.playBgm(w % 10 === 0 ? 'boss' : 'battle');
        store.recordHighest(w);
      },
      onMonstersAliveChange: () => {},
      onSynergyChange: setSynergy,
      onProjectileSpawn: () => {},
      onFloatText: args => vfxRef.current.floats.spawn(args.x, args.y, args.text, args.color),
      onVfx: args => vfxRef.current.spawn(args.kind, args.x, args.y, args.radius),
      onEnemySpawn: () => {},
      onEnemyDeath: () => {},
      onCoreReplaceRequested: cfg => { setReplaceCfgId(cfg.id); setShowReplace(true); },
      onGameOver: v => {
        setGameOver(true);
        setVictory(v);
        store.recordHighest(engineRef.current?.wave ?? 0);
        if (v) store.recordWin();
      },
      onSealUnlocked: () => showBanner('🔓 封印震碎！新阵眼已开启'),
      onBagExpand: to => showBanner(`🎒 背包扩容至 ${to} 格`),
      onSkillCast: (unit, skill) => showToast(`${unit}：「${skill}」`),
      onBanner: showBanner,
      onUnitUnlock: id => store.unlockUnit(id),
      onNStackMaxed: () => showBanner('⚡ 叠层已满，该卡不再刷新'),
    }];

    const engine = new GameEngine(listeners);
    engineRef.current = engine;
    // 开发态暴露引擎引用，便于浏览器实测演出；生产构建由 Vite 摇树移除
    if (import.meta.env.DEV) {
      (window as unknown as { __thtdEngine?: GameEngine }).__thtdEngine = engine;
    }
    setSynergy(engine.synergy);
    setGold(engine.gold);
    gameAudio.playBgm('menu');
    setEngineReady(true);
    rerender();

    // 预载所有卡牌图片：专属立绘 + 程序生成的卡通头像
    const portraits = portraitsRef.current;
    const chibis = chibisRef.current;
    for (const unit of [...ALL_CORE_UNITS, ...ALL_FACTION_RSRS]) {
      const img = new Image();
      img.src = portraitFor(unit.id) ?? '';
      portraits.set(unit.id, img);
      const chibi = new Image();
      chibi.src = chibiFor(unit.id) ?? '';
      chibis.set(unit.id, chibi);
    }

    const handleResize = () => updateCanvasSize();
    handleResize();
    window.addEventListener('resize', handleResize);
    return () => {
      cancelAnimationFrame(rafRef.current);
      window.removeEventListener('resize', handleResize);
      window.clearTimeout(toastTimerRef.current);
      window.clearTimeout(toastHideTimerRef.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // 主渲染循环
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const step = (ts: number) => {
      const last = lastTsRef.current || ts;
      const dt = Math.min(0.05, (ts - last) / 1000);
      lastTsRef.current = ts;
      const engine = engineRef.current;
      if (engine) {
        engine.tick(dt);
        const rounded = Math.ceil(engine.nextWaveCountdown * 10) / 10;
        setCountdown(prev => (prev === rounded ? prev : rounded));
        vfxRef.current.tick(dt);
        const rect = canvas.getBoundingClientRect();
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const viewport = getViewport(rect.width, rect.height);
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.fillStyle = '#b9eaff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.setTransform(dpr * viewport.scale, 0, 0, dpr * viewport.scale,
          dpr * viewport.offsetX, dpr * viewport.offsetY);
        // v4.5 Boss 降临/狂怒地面抖动：只抖战场不抖 UI（UI 是 DOM 层）
        if (vfxRef.current.seismic > 0 && !lowQualityRef.current) {
          const amp = vfxRef.current.seismic * 5 / viewport.scale;
          ctx.translate((Math.random() - 0.5) * amp, (Math.random() - 0.5) * amp);
        }
        clear(ctx, WORLD_WIDTH, WORLD_HEIGHT);
        drawTrack(ctx, WORLD_WIDTH, WORLD_HEIGHT);
        const state: RenderState = {
          width: WORLD_WIDTH,
          height: WORLD_HEIGHT,
          grid: engine.grid,
          enemies: engine.enemies,
          projectiles: engine.projectiles,
          summons: engine.summons,
          floats: vfxRef.current.floats.all(),
          vfx: vfxRef.current.all(),
          particles: vfxRef.current.particles.all(),
          hoveredGridIndex: hoveredRef.current,
          synergy: engine.synergy,
          portraits: portraitsRef.current,
          chibis: chibisRef.current,
          nextWaveCountdown: engine.nextWaveCountdown,
          autoNextWave: engine.autoNextWave,
          waveActive: engine.waveActive,
          nextWave: engine.wave + 1,
          gameOver: engine.gameOver,
          elapsed: engine.elapsed,
        };
        drawGrid(ctx, state);
        drawActors(ctx, state);
        drawCountdownOverlay(ctx, state);
      }
      rafRef.current = requestAnimationFrame(step);
    };
    rafRef.current = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafRef.current);
  }, [engineReady]);

  useEffect(() => { if (engineReady) updateCanvasSize(); }, [engineReady, updateCanvasSize]);
  useEffect(() => { engineRef.current?.setSpeed(speed); }, [speed]);
  useEffect(() => { if (engineRef.current) engineRef.current.paused = paused; }, [paused]);
  useEffect(() => { engineRef.current?.setAutoNextWave(autoNext); }, [autoNext]);
  useEffect(() => { gameAudio.setMuted(muted); }, [muted]);
  useEffect(() => {
    lowQualityRef.current = lowQuality;
    vfxRef.current.setQuality(lowQuality ? 'low' : 'high');
  }, [lowQuality]);
  useEffect(() => { hoveredRef.current = hoveredGrid; }, [hoveredGrid]);
  useEffect(() => {
    if (!detailInstanceId) return;
    if (!engineRef.current?.findUnit(detailInstanceId)) setDetailInstanceId(null);
  }, [detailInstanceId, gold, synergy]);

  // 桌面快捷键（与 master 的 空格暂停 / 回车开波 / Esc 关弹窗 对齐）
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.repeat || e.altKey || e.ctrlKey || e.metaKey) return;
      const target = e.target as HTMLElement | null;
      if (target && (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName))) return;
      const engine = engineRef.current;
      if (!engine || showStart) return;

      if (e.key === 'Escape') {
        e.preventDefault();
        if (gameOver) { setGameOver(false); setReviewing(true); }
        else if (pendingUnlock) setPendingUnlock(null);
        else if (detailInstanceId) setDetailInstanceId(null);
        else if (showReplace) { engine.cancelCoreReplace(); setShowReplace(false); setReplaceCfgId(null); }
        else if (showTutorial) { markTutorialSeen(); setShowTutorial(false); setPaused(false); }
        else if (banner) setBanner(null);
        return;
      }

      const blocked = showDifficulty || showTutorial || showReplace || pendingUnlock
        || detailInstanceId !== null || gameOver || reviewing;
      if (blocked) return;
      if (e.code === 'Space') {
        e.preventDefault();
        setPaused(p => !p);
      } else if (e.key === 'Enter') {
        e.preventDefault();
        engine.startNextWave();
        rerender();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [showStart, showDifficulty, showTutorial, showReplace, pendingUnlock, detailInstanceId,
    gameOver, reviewing, banner, rerender]);

  const onCanvasClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const engine = engineRef.current;
    const canvas = canvasRef.current;
    if (!engine || !canvas) return;
    gameAudio.unlock();
    gameAudio.playBgm(engine.wave % 10 === 0 ? 'boss' : 'battle');
    const rect = canvas.getBoundingClientRect();
    const world = screenToWorld(e.clientX - rect.left, e.clientY - rect.top, rect.width, rect.height);

    let hitIdx: number | null = null;
    for (const c of engine.grid) {
      const center = gridCenter(c.index);
      const radius = 32;
      if (Math.abs(world.x - center.x) < radius && Math.abs(world.y - center.y) < radius) { hitIdx = c.index; break; }
    }

    if (hitIdx !== null) {
      const cell = engine.grid[hitIdx];
      if (cell.unit) {
        openDetail(cell.unit, `场上 · ${hitIdx === 4 ? '核心阵眼' : `${hitIdx} 号阵眼`}`);
        setHoveredGrid(null);
        return;
      }
      if (!cell.unlocked) {
        // 先弹确认框，价格按已解封次数计算；点击时才知道金额
        setPendingUnlock({ kind: 'seal', index: hitIdx });
        rerender();
        return;
      }
      setHoveredGrid(hitIdx);
      showToast(`已选中 ${hitIdx} 号阵眼 → 点击背包卡部署`);
      return;
    }
    setDetailInstanceId(null);
    setHoveredGrid(null);
  };

  const engine = engineRef.current;
  if (!engine) return null;

  const grid = engine.grid;
  const bag = engine.bag;

  // 只显示已激活羁绊；中立 1 成员即显示
  const badges: Badge[] = synergy ? [
    ...(synergy.neutralMembers >= 1 ? [{
      faction: 'sukima_neutral' as FactionId,
      tier: synergy.neutralMembers,
      label: `隙间之里 ${synergy.neutralMembers}/3 · ${synergy.neutralMembers >= 2 ? '全体+1' : '衔接+1'}`,
    }] : []),
    ...engine.shop.activeFactions
      .filter(f => f !== 'sukima_neutral' && synergy.tiers[f] >= 3)
      .map(f => ({ faction: f, tier: synergy.tiers[f], label: `${FACTION_NAMES[f]}·${synergy.tiers[f]}` })),
  ] : [];

  const detailUnit = detailInstanceId ? engine.findUnit(detailInstanceId) : null;
  const detailCellIndex = detailUnit ? grid.findIndex(c => c.unit?.instanceId === detailUnit.instanceId) : -1;
  const canDeployDetail = detailCellIndex < 0 && hoveredGrid !== null
    && !!detailUnit && canPlaceInCell(grid[hoveredGrid], detailUnit.config);

  return (
    <div className="w-full h-full flex flex-col relative"
      style={{ background: 'linear-gradient(180deg,#b9eaff 0%,#7cc9ee 100%)' }}
      onPointerDown={() => { gameAudio.unlock(); gameAudio.playBgm(engine.wave % 10 === 0 ? 'boss' : 'battle'); }}>
      <TopBar
        wave={engine.wave}
        totalWaves={engine.totalWaves}
        monstersAlive={engine.enemies.length}
        maxMonsters={engine.loseMonsterCap}
        gold={gold}
        paused={paused}
        speed={speed}
        autoNext={autoNext}
        muted={muted}
        countdown={countdown}
        difficulty={DIFFICULTIES[engine.difficulty].name}
        onTogglePause={() => setPaused(p => !p)}
        onCycleSpeed={() => setSpeed(s => (s === 1 ? 2 : 1))}
        onStartWave={() => { engine.startNextWave(); rerender(); gameAudio.playBgm(engine.wave % 10 === 0 ? 'boss' : 'battle'); }}
        onToggleAuto={() => setAutoNext(v => !v)}
        onToggleMute={() => setMuted(m => !m)}
        onSave={() => {
          if (engine.saveRun()) { setHasRunSave(true); showToast('本局进度已保存'); }
          else showToast('对局结束后无法保存');
        }}
        waveActive={engine.waveActive}
        badges={badges}
      />

      {/* 战场：360×480 竖屏逻辑世界；按容器可用宽高等比缩放，
          矮屏也不会裁掉上下阵眼。触摸用 pointerdown，避免 300ms 延迟 */}
      <div ref={fieldRef} className="flex-1 min-h-0 w-full flex items-center justify-center relative select-none overflow-hidden">
        {/* 天空装饰：填补竖屏下 4:3 战场上下的留白，让留白读成"天空"而非空块 */}
        <div className="pointer-events-none absolute inset-0 overflow-hidden">
          <div className="absolute left-[12%] top-[8%] w-16 h-4 rounded-full bg-white/55" />
          <div className="absolute left-[18%] top-[6%] w-9 h-4 rounded-full bg-white/65" />
          <div className="absolute right-[14%] top-[14%] w-20 h-5 rounded-full bg-white/45" />
          <div className="absolute left-[8%] bottom-[10%] w-14 h-3.5 rounded-full bg-white/40" />
          <div className="absolute right-[20%] bottom-[7%] w-11 h-3 rounded-full bg-white/50" />
        </div>
        <div className="relative select-none overflow-hidden rounded-xl" style={{
          width: fieldSize.w ? `${fieldSize.w}px` : '100%',
          height: fieldSize.h ? `${fieldSize.h}px` : 'auto',
          aspectRatio: `${WORLD_WIDTH} / ${WORLD_HEIGHT}`,
          boxShadow: '0 6px 0 rgba(74,53,37,0.25)',
        }}>
        <canvas ref={canvasRef} className="absolute inset-0 w-full h-full touch-none"
          onPointerDown={onCanvasClick} />
        {toast && (
          <div className="absolute left-1/2 -translate-x-1/2 top-2 z-20 px-3 py-1 rounded-full bg-[#fffdf6] border-2 border-[#4a3525] text-[11px] text-[#4a3525] whitespace-nowrap pointer-events-none animate-pop" style={{ boxShadow: '0 3px 0 #4a3525' }}>
            {toast}
          </div>
        )}
        {hoveredGrid !== null && (
          <div className="absolute bottom-2 left-1/2 -translate-x-1/2 z-20 px-3 py-1 rounded-lg bg-[#fffdf6] border-2 border-[#4a3525] text-[10px] text-[#4a3525] whitespace-nowrap pointer-events-none" style={{ boxShadow: '0 3px 0 rgba(74,53,37,0.6)' }}>
            已选阵眼 {hoveredGrid} → 点击背包卡部署
          </div>
        )}
        </div>
      </div>

      <BagBar
        bag={bag.items}
        unlocked={bag.unlocked}
        onExpand={to => { setPendingUnlock({ kind: 'bag', to }); rerender(); }}
        onSelectItem={idx => {
          const u = bag.items[idx];
          if (u) openDetail(u, `背包 · 第 ${idx + 1} 格`);
        }}
        hoveredGrid={hoveredGrid}
        engine={engine}
      />

      <ShopBar
        engine={engine}
        gold={gold}
        refreshCost={engine.refreshCost}
        onBuyUpgrade={() => { engine.buyShopUpgrade(); rerender(); }}
        onRefresh={() => { engine.refreshShop(); rerender(); }}
        onBuyCard={idx => { engine.buyShopCard(idx); rerender(); }}
      />

      {detailUnit && (
        <UnitDetailModal
          unit={detailUnit}
          engine={engine}
          gold={gold}
          location={detailLocation}
          onClose={() => setDetailInstanceId(null)}
          onSell={() => {
            if (detailCellIndex >= 0) engine.sellUnitById(detailUnit.instanceId);
            else engine.sellBagItemById(detailUnit.instanceId);
            setDetailInstanceId(null);
            rerender();
          }}
          canDeploy={canDeployDetail}
          onDeploy={() => {
            if (hoveredGrid !== null) engine.deployFromBagById(detailUnit.instanceId, hoveredGrid);
            setHoveredGrid(null);
            rerender();
          }}
          onUltimateMode={mode => {
            engine.setUltimateMode(detailUnit.instanceId, mode);
            rerender();
          }}
          onTargetPriority={priority => {
            engine.setTargetPriority(detailUnit.instanceId, priority);
            rerender();
          }}
          onCastUltimate={() => {
            engine.castUltimateNow(detailUnit.instanceId);
            rerender();
          }}
        />
      )}

      {showReplace && replaceCfgId && (
        <ReplaceModal configId={replaceCfgId} gold={gold}
          onConfirm={() => {
            engine.confirmCoreReplace();
            setShowReplace(false);
            setReplaceCfgId(null);
            showBanner('⚡ 核心阵眼已更替！');
            rerender();
          }}
          onCancel={() => {
            engine.cancelCoreReplace();
            setShowReplace(false);
            setReplaceCfgId(null);
            rerender();
          }} />
      )}

      {reviewing && !gameOver && (
        <div className="absolute top-[2%] left-1/2 -translate-x-1/2 z-40 flex items-center gap-2 px-3 py-1.5 rounded-full bg-[#fffdf6] border-[3px] border-[#4a3525] text-[11px] text-[#4a3525] font-extrabold animate-pop" style={{ boxShadow: '0 3px 0 #4a3525' }}>
          <span>本局已结束 · 战场回顾</span>
          <button onClick={restartRun} className="cartoon-btn h-8 px-2 text-[11px] bg-[#ffd93d]">🔄 再来一局</button>
        </div>
      )}

      {banner && (
        <div className="absolute top-[14%] left-1/2 -translate-x-1/2 z-30 px-4 py-2 rounded-2xl bg-[#fffdf6] border-[3px] border-[#4a3525] text-[#ff6b6b] text-[13px] font-extrabold whitespace-nowrap pointer-events-none animate-pop" style={{ boxShadow: '0 5px 0 #4a3525' }}>
          {banner}
        </div>
      )}

      {showStart && (
        <div className="absolute inset-0 z-[80] flex items-center justify-center bg-gradient-to-b from-[#4a3525]/85 to-[#2e2016]/90 backdrop-blur-[3px]">
          <div className="mx-5 w-full max-w-[440px] bg-[#fffdf6] border-4 border-[#4a3525] rounded-3xl p-7 text-center animate-pop" style={{ boxShadow: '0 10px 0 #4a3525' }}>
            <div className="text-5xl mb-3 animate-bob">🌸</div>
            <div className="art-text-title text-2xl mb-1">幻想乡循环圈</div>
            <div className="text-[11px] text-[#7a6651] mb-5 leading-relaxed">十作核心阵眼塔防 · 环形跑道 · 自走棋商店</div>
            <button
              onClick={() => { setShowStart(false); setShowDifficulty(true); gameAudio.unlock(); }}
              className="cartoon-btn w-full py-3.5 bg-[#ffd93d] text-[#4a3525] text-[15px] font-extrabold"
            >
              ▶ 开始游戏
            </button>
            {hasRunSave && (
              <button
                onClick={() => {
                  if (engine.loadRun()) {
                    engine.deleteSave();
                    setHasRunSave(false);
                    setShowStart(false);
                    setPaused(false);
                    setReviewing(false);
                    setSynergy(engine.synergy);
                    setGold(engine.gold);
                    showToast(`继续第 ${engine.wave + 1} 波 · ${DIFFICULTIES[engine.difficulty].name}`);
                    rerender();
                    gameAudio.unlock();
                  } else {
                    showToast('存档损坏，无法继续');
                  }
                }}
                className="cartoon-btn w-full py-3 mt-2 bg-[#b8ec72] text-[#4a3525] text-[14px] font-extrabold"
              >
                ⏳ 继续上次进度
              </button>
            )}
            <div className="mt-4 text-[10px] text-[#a08b70]">
              最高波次 {store.save.highestWave} · 通关 {store.save.totalWins} 次
            </div>
          </div>
        </div>
      )}

      {showDifficulty && (
        <DifficultyModal
          current={engine.difficulty}
          onConfirm={(d: Difficulty) => {
            engine.setDifficulty(d);
            setShowDifficulty(false);
            if (needTutorial) {
              setShowTutorial(true);
            } else {
              setPaused(false);
            }
            showToast(`难度：${DIFFICULTIES[d].name}`);
            rerender();
          }}
        />
      )}

      {pendingUnlock && (() => {
        const cost = pendingUnlock.kind === 'seal' ? engine.nextSealCost() : engine.nextBagCost();
        const title = pendingUnlock.kind === 'seal'
          ? `解锁 ${pendingUnlock.index + 1} 号阵眼`
          : `扩容背包至 ${pendingUnlock.to} 格`;
        const affordable = gold >= cost;
        return (
          <div className="absolute inset-0 z-[65] flex items-center justify-center bg-[#4a3525]/60 backdrop-blur-[2px]">
            <div className="mx-5 w-full max-w-[320px] bg-[#fffdf6] border-4 border-[#4a3525] rounded-3xl p-5 text-center animate-pop" style={{ boxShadow: '0 8px 0 #4a3525' }}>
              <div className="text-3xl mb-2">🔓</div>
              <div className="art-text-strong text-[15px] mb-2">{title}</div>
              <div className={`text-[13px] font-extrabold mb-4 ${affordable ? 'text-[#d68910]' : 'text-[#ff6b6b]'}`}>
                需要 {cost}G {affordable ? '' : '（金币不足）'}
              </div>
              <div className="flex gap-2">
                <button onClick={() => { setPendingUnlock(null); rerender(); }}
                  className="cartoon-btn flex-1 h-11 bg-white text-[#4a3525] text-[12px] font-extrabold">取消</button>
                <button disabled={!affordable} onClick={() => {
                  if (pendingUnlock.kind === 'seal') {
                    if (engine.unlockSeal(pendingUnlock.index)) showBanner(`🔓 第 ${pendingUnlock.index + 1} 号封印已解封`);
                  } else {
                    engine.expandBag(pendingUnlock.to);
                  }
                  setPendingUnlock(null);
                  rerender();
                }} className="cartoon-btn flex-1 h-11 bg-[#b8ec72] text-[#4a3525] text-[12px] font-extrabold disabled:opacity-50">确认解锁</button>
              </div>
            </div>
          </div>
        );
      })()}

      {showTutorial && (
        <TutorialModal onClose={() => {
          markTutorialSeen();
          setShowTutorial(false);
          setPaused(false);
        }} />
      )}

      {gameOver && (
        <GameOverModal victory={victory} wave={engine.wave} totalWaves={engine.totalWaves}
          highestWave={store.save.highestWave} mvp={engine.getMvp()}
          stats={{
            effectiveDamage: [...engine.damageByUnit.values()].reduce((a, b) => a + b, 0),
            crowdControlSeconds: engine.stats.crowdControlSeconds,
            supportBonus: engine.stats.supportBonus,
            extraGold: engine.stats.extraGold,
          }}
          onRestart={restartRun} onClose={() => { setGameOver(false); setReviewing(true); }} />
      )}
    </div>
  );
};

// ---------- 顶部 ----------
interface TopBarProps {
  wave: number; totalWaves: number; monstersAlive: number; maxMonsters: number; gold: number;
  paused: boolean; speed: 1 | 2; autoNext: boolean; muted: boolean; countdown: number;
  difficulty: string;
  onTogglePause: () => void; onCycleSpeed: () => void; onStartWave: () => void;
  onToggleAuto: () => void; onToggleMute: () => void; onSave: () => void;
  waveActive: boolean;
  badges: Badge[];
}

const TopBar: React.FC<TopBarProps> = ({
  wave, totalWaves, monstersAlive, maxMonsters, gold, paused, speed, autoNext, muted, countdown,
  difficulty, onTogglePause, onCycleSpeed, onStartWave, onToggleAuto, onToggleMute, onSave, waveActive, badges,
}) => (
  <div className="bg-[#fffaf0]/95 border-b-[3px] border-[#4a3525] px-2 py-1.5 flex flex-col gap-1.5 text-[11px] shrink-0" style={{ boxShadow: '0 3px 0 rgba(74,53,37,0.14)' }}>
    {/* 第一行：波次 / 金币 / 结界条（手机横屏读数优先） */}
    <div className="flex items-center gap-2">
      <div className="flex flex-col leading-tight shrink-0">
        <span className="art-text-strong text-[13px]">WAVE {wave}/{totalWaves}</span>
        <span className="text-[9px] text-[#7a6651]">结界 {monstersAlive}/{maxMonsters} · {difficulty}</span>
      </div>
      <div className="flex-1 h-3 rounded-full bg-[#e8e0cf] border-2 border-[#4a3525] overflow-hidden">
        <div className="h-full bg-[#ff6b6b] transition-all" style={{ width: `${Math.min(100, monstersAlive / maxMonsters * 100)}%` }} />
      </div>
      <span className="chip bg-[#ffd93d] px-2 py-1 font-extrabold whitespace-nowrap text-[12px]">💰 {gold.toLocaleString()}</span>
    </div>

    {/* 第二行：羁绊徽章（可横向滑动，不换行撑高） */}
    <div className="flex items-center gap-1 overflow-x-auto whitespace-nowrap pb-0.5" style={{ scrollbarWidth: 'none' }}>
      {badges.length === 0
        ? <span className="text-[10px] text-[#9c8873]">羁绊未激活 · 集齐 3 名 3 星角色</span>
        : badges.map(({ faction, tier, label }) => (
          <span key={faction}
            className="chip px-2 py-1 text-[10px] font-extrabold shrink-0"
            style={{
              background: tier >= 7 ? 'linear-gradient(90deg,#ff6b6b,#ffd93d,#4ecdc4)' : tier >= 6 ? '#ffe27a' : tier >= 4 ? '#bfe0ff' : '#eaf7e6',
              color: '#4a3525',
            }}
            title={tierBonusText(faction, tier as 0 | 3 | 4 | 6 | 7)}
          >{label}{tier >= 7 && <span className="ml-0.5">✨</span>}</span>
        ))}
    </div>

    {/* 第三行：主操作按钮，全部 ≥44px 触摸目标 */}
    <div className="flex items-center gap-2">
      <button onClick={onTogglePause} className="cartoon-btn h-11 min-w-11 px-2 text-[16px] shrink-0" title="暂停/继续">
        {paused ? '▶' : '⏸'}
      </button>
      {!waveActive && (
        <button onClick={onStartWave} className="cartoon-btn h-11 flex-1 text-[13px] font-extrabold whitespace-nowrap bg-[#ff9f43] text-white">
          ▶ {autoNext && countdown > 0 ? `开波 ${Math.ceil(countdown)}s` : '立即开波'}
        </button>
      )}
      {waveActive && <div className="flex-1 text-center text-[11px] text-[#8a6d4f] font-bold">本波进行中…</div>}
      <button onClick={onCycleSpeed} className="cartoon-btn h-11 min-w-11 px-2 text-[13px] font-extrabold shrink-0" title="倍速">{speed}x</button>
      <button onClick={onToggleAuto} className={`cartoon-btn h-11 min-w-11 px-2 text-[12px] font-extrabold shrink-0 ${autoNext ? 'bg-[#b8ec72]' : 'bg-white'}`} title="自动开波">自动</button>
      <button onClick={onToggleMute} className="cartoon-btn h-11 min-w-11 px-2 text-[15px] shrink-0" title="音乐">{muted ? '🔇' : '🔊'}</button>
      <button onClick={onSave} className="cartoon-btn h-11 min-w-11 px-2 text-[15px] shrink-0" title="保存进度">💾</button>
    </div>
  </div>
);

// ---------- 背包 ----------
interface BagBarProps {
  bag: DeployedUnit[];
  unlocked: number;
  onExpand: (to: number) => void;
  onSelectItem: (idx: number) => void;
  hoveredGrid: number | null;
  engine: GameEngine;
}

const BagBar: React.FC<BagBarProps> = ({ bag, unlocked, onExpand, onSelectItem, hoveredGrid, engine }) => {
  const slots: Array<DeployedUnit | null> = Array.from({ length: 8 }, (_, i) => bag[i] ?? null);
  return (
    <div className="bg-[#fff3d6]/95 border-t-[3px] border-[#4a3525] px-2 py-2 shrink-0">
      <div className="flex items-center gap-1.5">
        {slots.map((u, i) => {
          if (i >= unlocked) {
            // 金额只在点击后的确认框显示，格子上只显示锁
            return (
              <button key={i} onClick={() => onExpand(i + 1)}
                className="cartoon-btn aspect-square flex-1 min-w-0 flex flex-col items-center justify-center bg-[#ffe9a8]">
                <span className="text-[18px] leading-none">🔒</span>
                <span className="text-[8px] font-extrabold text-[#4a3525] leading-none mt-0.5">解锁</span>
              </button>
            );
          }
          if (!u) return <div key={i} className="aspect-square flex-1 min-w-0 rounded-xl bg-[#e7d9b8] border-[3px] border-[#c9b48a] opacity-70" />;
          const portrait = portraitFor(u.config.id);
          const canPlace = hoveredGrid !== null && canPlaceInCell(engine.grid[hoveredGrid], u.config);
          return (
            <button key={i} onClick={() => onSelectItem(i)}
              className="cartoon-btn aspect-square flex-1 min-w-0 relative overflow-hidden p-[3px] bg-[#fff7e2]"
              style={{
                borderColor: canPlace ? '#ffd93d' : '#4a3525',
                boxShadow: canPlace ? '0 0 0 3px #ffd93d, 0 4px 0 #4a3525' : '0 4px 0 #4a3525',
              }}>
              <div className="w-full h-full rounded-lg overflow-hidden border-[3px]" style={{ borderColor: rarityBorder[u.config.rarity] }}>
                {portrait && <img src={portrait} alt="" className="w-full h-full object-cover object-top" />}
              </div>
              <div className="absolute inset-x-0 bottom-0 h-1/2 flex flex-col items-center justify-end bg-gradient-to-t from-[#4a3525]/85 to-transparent pointer-events-none">
                <span className="art-text-medium text-[10px] font-extrabold text-white leading-none drop-shadow">{u.config.name.slice(0, 3)}</span>
                <span className="text-[10px] text-[#ffd93d] leading-none">
                  {u.config.rarity === 'R' || u.config.rarity === 'SR' ? '★'.repeat(u.level)
                    : u.config.rarity === 'N_STACK' ? `x${u.stacks ?? 1}` : `Lv${u.level}`}
                </span>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
};

function canPlaceInCell(cell: { unlocked: boolean; unit: DeployedUnit | null; index: number } | undefined, config: UnitConfig): boolean {
  if (!cell || !cell.unlocked || cell.unit) return false;
  if (cell.index === 4) return config.rarity === 'SSR' || config.rarity === 'N_UPGRADE';
  return config.rarity !== 'SSR' && config.rarity !== 'N_UPGRADE';
}

// ---------- 商店 ----------
interface ShopBarProps {
  engine: GameEngine; gold: number; refreshCost: number;
  onBuyUpgrade: () => void; onRefresh: () => void; onBuyCard: (idx: number) => void;
}

const ShopBar: React.FC<ShopBarProps> = ({ engine, gold, refreshCost, onBuyUpgrade, onRefresh, onBuyCard }) => {
  const shopLevelCost = engine.shop.level >= 5 ? 0 : SHOP_LEVEL_COST[engine.shop.level + 1];
  return (
    <div className="bg-[#fffaf0]/95 border-t-[3px] border-[#4a3525] px-2 py-2 flex gap-2 shrink-0">
      <div className="flex flex-col gap-1.5 w-[70px] shrink-0">
        <button disabled={engine.shop.level >= 5 || gold < shopLevelCost} onClick={onBuyUpgrade}
          className="cartoon-btn flex-1 flex flex-col items-center justify-center bg-[#ffd93d]">
          <span className="text-[10px] text-[#4a3525] leading-none">商店 Lv.{engine.shop.level}</span>
          <span className="text-[11px] font-extrabold text-[#4a3525] leading-none mt-1">{engine.shop.level >= 5 ? 'MAX' : `${shopLevelCost}G`}</span>
        </button>
        <button disabled={gold < refreshCost} onClick={onRefresh}
          className="cartoon-btn flex-1 flex flex-col items-center justify-center bg-[#b8ec72]">
          <span className="text-[10px] text-[#4a3525] leading-none">刷新</span>
          <span className="text-[11px] font-extrabold text-[#4a3525] leading-none mt-1">{refreshCost}G</span>
        </button>
      </div>

      <div className="flex-1 flex gap-1.5 min-w-0">
        {engine.shop.slots.map((cfg, idx) => {
          if (!cfg) return <div key={idx} className="flex-1 rounded-xl bg-[#efe6d2] border-[3px] border-dashed border-[#c9b48a]" />;
          const bagFull = engine.bag.items.length >= engine.bag.unlocked;
          const pierce = bagFull && canPierceWhenBagFull(cfg, engine.bag, engine.grid);
          const stackable = cfg.rarity === 'N_STACK' && (
            engine.grid.some(c => c.unit?.config.id === cfg.id) || engine.bag.items.some(b => b.config.id === cfg.id)
          );
          const disabled = gold < cfg.basePrice || (cfg.rarity === 'N_UPGRADE' && engine.upgradeLockedForever)
            || (bagFull && !pierce && !stackable && cfg.rarity !== 'N_UPGRADE');
          const portrait = portraitFor(cfg.id);
          const isUpgrade = cfg.rarity === 'N_UPGRADE';
          return (
            <button key={idx} disabled={disabled} onClick={() => onBuyCard(idx)}
              className="cartoon-btn flex-1 min-w-0 relative text-left overflow-hidden p-0 bg-white"
              style={{ borderColor: pierce ? '#4ecdc4' : '#4a3525' }}>
              <div className="absolute top-0 left-0 right-0 h-1.5" style={{ background: rarityRibbon[cfg.rarity] }} />
              {portrait && <img src={portrait} alt="" className="absolute left-0 top-1.5 h-[calc(100%-6px)] w-[52%] object-cover object-top" />}
              {/* 名称浮于人物图像上方：整条显示不截断 */}
              <div className="absolute top-1.5 left-0 right-0 z-10 px-1 py-0.5 bg-[#4a3525]/70 pointer-events-none">
                <div className="art-text font-extrabold text-[10px] leading-tight text-white whitespace-nowrap text-center">{cfg.name}</div>
              </div>
              <div className="absolute bottom-0 right-0 top-1.5 w-[50%] flex flex-col justify-end items-end pr-1.5 pb-1 gap-0.5">
                <div className="text-[9px] text-[#7a6651] leading-tight text-right">
                  {cfg.rarity === 'R' || cfg.rarity === 'SR' ? FACTION_NAMES[cfg.faction] : isUpgrade ? '核心自机' : 'N 杂卡'}
                </div>
                {!isUpgrade && <div className="text-[11px] font-extrabold text-[#d68910]">💰{cfg.basePrice}</div>}
              </div>
              {pierce && <div className="absolute bottom-0 right-0 text-[9px] font-extrabold text-white bg-[#4ecdc4] px-1.5 rounded-tl-lg">可合成</div>}
              {bagFull && !pierce && !stackable && <div className="absolute bottom-0 right-0 text-[9px] font-extrabold text-white bg-[#ff6b6b] px-1.5 rounded-tl-lg">背包满</div>}
            </button>
          );
        })}
      </div>
    </div>
  );
};
