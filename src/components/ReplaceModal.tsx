// ============================================================
// ReplaceModal.tsx —— 买一锁全的“生死抉择”弹窗（卡通风）
// ============================================================
import React from 'react';
import { ALL_CORE_UNITS } from '@/data/coreUnits';
import { portraitFor } from '@/data/portraits';
import { FACTION_NAMES } from '@/types';

interface Props {
  configId: string;
  onConfirm: () => void;
  onCancel: () => void;
  gold: number;
}

export const ReplaceModal: React.FC<Props> = ({ configId, onConfirm, onCancel, gold }) => {
  const cfg = ALL_CORE_UNITS.find(u => u.id === configId);
  if (!cfg) return null;
  const portrait = portraitFor(cfg.id);

  return (
    <div className="absolute inset-0 z-50 flex items-center justify-center bg-[#4a3525]/50 backdrop-blur-[2px]">
      <div className="mx-4 w-full max-w-[420px] bg-[#fffdf6] border-[4px] border-[#4a3525] rounded-3xl p-4 animate-pop" style={{ boxShadow: '0 8px 0 #4a3525' }}>
        <div className="flex items-center justify-between mb-3">
          <span className="chip bg-[#ffd93d] px-2 py-0.5 text-[10px] font-extrabold">⚡ 核心阵眼抉择</span>
          <span className="text-[11px] font-bold text-[#7a6651]">💰 {gold}</span>
        </div>

        <div className="flex items-center gap-3 mb-3">
          <div className="w-16 h-20 rounded-2xl overflow-hidden relative flex items-center justify-center text-2xl font-extrabold border-[3px] border-[#4a3525] bg-[#b8ec72]">
            {portrait ? <img src={portrait} alt={cfg.name} className="w-full h-full object-cover object-top" /> : cfg.name.slice(0, 1)}
          </div>
          <div className="min-w-0">
            <div className="text-base font-extrabold text-[#4a3525] truncate">{cfg.name}</div>
            <div className="text-[11px] text-[#7a6651]">{FACTION_NAMES[cfg.faction]} · {cfg.desc}</div>
            <div className="mt-1 chip bg-[#eaf7e6] px-2 py-0.5 text-[10px] font-bold text-[#4a3525]">击杀进化 Lv.1 → {cfg.maxLevel ?? 10}</div>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-1.5 mb-3">
          {cfg.skills.map(s => (
            <div key={s.id} className="rounded-xl bg-white border-2 border-[#e6d8b8] px-2 py-1">
              <div className="text-[10px] font-extrabold text-[#4a3525] truncate">{s.name}</div>
              <div className="text-[9px] text-[#7a6651] truncate">{s.description}</div>
            </div>
          ))}
        </div>

        <p className="text-[12px] text-[#4a3525] leading-relaxed mb-3">
          让【<span className="font-extrabold text-[#e8563f]">{cfg.name}</span>】替换核心阵眼的 SSR 博丽灵梦？
          <br />
          <span className="text-[10px] text-[#7a6651]">
            · 确认：解锁 {FACTION_NAMES[cfg.faction]} 的 7 羁绊资格，失去灵梦的中立衔接
            <br />
            · 放弃：卡片销毁、金币不退，商店永久不再刷新可升级卡
          </span>
        </p>

        <div className="flex gap-2">
          <button onClick={onCancel} className="cartoon-btn flex-1 py-2.5 bg-white text-[12px] font-extrabold">放弃 · 销毁</button>
          <button onClick={onConfirm} className="cartoon-btn flex-1 py-2.5 bg-[#ff6b6b] text-white text-[12px] font-extrabold">⚡ 确认替换</button>
        </div>
      </div>
    </div>
  );
};
