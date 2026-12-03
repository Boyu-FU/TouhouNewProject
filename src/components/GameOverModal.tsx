// ============================================================
// GameOverModal.tsx —— 胜负结算（卡通风）
// ============================================================
import React from 'react';

interface Props {
  victory: boolean;
  wave: number;
  totalWaves: number;
  highestWave: number;
  mvp: { name: string; damage: number } | null;
  stats: {
    effectiveDamage: number;
    crowdControlSeconds: number;
    supportBonus: number;
    extraGold: number;
  };
  onRestart: () => void;
  onClose: () => void;
}

export const GameOverModal: React.FC<Props> = ({ victory, wave, totalWaves, highestWave, mvp, stats, onRestart, onClose }) => {
  return (
    <div className="absolute inset-0 z-50 flex items-center justify-center bg-[#4a3525]/55">
      <div className="mx-5 w-full max-w-[380px] bg-[#fffdf6] border-4 border-[#4a3525] rounded-3xl p-5 text-center animate-pop" style={{ boxShadow: '0 8px 0 #4a3525' }}>
        <div className="text-4xl mb-1 animate-bob">{victory ? '🏆' : '💀'}</div>
        <div className="text-xl font-extrabold mb-1" style={{ color: victory ? '#e29b12' : '#ff6b6b' }}>
          {victory ? '✨ 幻想守护成功' : '结界崩溃啦'}
        </div>
        <div className="text-[11px] font-bold text-[#7a6651] mb-4">
          {victory ? '你阻止了最终异变！' : `坚持到了第 ${wave} 波`}
        </div>

        <div className="grid grid-cols-3 gap-2 mb-3">
          <div className="bg-white border-2 border-[#e6d8b8] rounded-xl p-2">
            <div className="text-[9px] text-[#7a6651]">完成波次</div>
            <div className="text-base font-extrabold text-[#4a3525]">{wave}/{totalWaves}</div>
          </div>
          <div className="bg-white border-2 border-[#e6d8b8] rounded-xl p-2">
            <div className="text-[9px] text-[#7a6651]">历史最高</div>
            <div className="text-base font-extrabold text-[#e29b12]">{highestWave}</div>
          </div>
          <div className="bg-white border-2 border-[#e6d8b8] rounded-xl p-2">
            <div className="text-[9px] text-[#7a6651]">MVP</div>
            <div className="text-[11px] font-extrabold text-[#4a3525] truncate">{mvp?.name ?? '—'}</div>
          </div>
        </div>
        {mvp && <div className="text-[10px] text-[#7a6651] mb-2 font-bold">MVP 输出 {Math.round(mvp.damage).toLocaleString()}</div>}

        <div className="grid grid-cols-2 gap-2 mb-4">
          <div className="bg-white border-2 border-[#e6d8b8] rounded-xl p-2">
            <div className="text-[9px] text-[#7a6651]">有效伤害</div>
            <div className="text-sm font-extrabold text-[#4a3525]">{Math.round(stats.effectiveDamage).toLocaleString()}</div>
          </div>
          <div className="bg-white border-2 border-[#e6d8b8] rounded-xl p-2">
            <div className="text-[9px] text-[#7a6651]">控场秒数</div>
            <div className="text-sm font-extrabold text-[#4a3525]">{stats.crowdControlSeconds.toFixed(1)}s</div>
          </div>
          <div className="bg-white border-2 border-[#e6d8b8] rounded-xl p-2">
            <div className="text-[9px] text-[#7a6651]">辅助增益</div>
            <div className="text-sm font-extrabold text-[#4a3525]">+{Math.round(stats.supportBonus)}</div>
          </div>
          <div className="bg-white border-2 border-[#e6d8b8] rounded-xl p-2">
            <div className="text-[9px] text-[#7a6651]">额外金币</div>
            <div className="text-sm font-extrabold text-[#e29b12]">+{Math.round(stats.extraGold).toLocaleString()}</div>
          </div>
        </div>

        <div className="flex gap-2">
          <button onClick={onClose} className="cartoon-btn flex-1 py-2.5 bg-white text-[#4a3525] text-[12px] font-extrabold">返回战场</button>
          <button onClick={onRestart} className="cartoon-btn flex-1 py-2.5 bg-[#ffd93d] text-[#4a3525] text-[12px] font-extrabold">🔄 再来一局</button>
        </div>
      </div>
    </div>
  );
};
