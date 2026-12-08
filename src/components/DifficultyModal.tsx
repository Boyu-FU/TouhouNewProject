// ============================================================
// DifficultyModal.tsx —— v4.7 难度选择（点"开始游戏"后弹出）
// 四档轻松/普通/困难/极限，对齐 master DIFFICULTIES。
// ============================================================
import React from 'react';
import { DIFFICULTIES, type Difficulty } from '@/types';

interface Props {
  current: Difficulty;
  onConfirm: (d: Difficulty) => void;
}

const ORDER: Difficulty[] = ['easy', 'normal', 'hard', 'expert'];
const DESC: Record<Difficulty, string> = {
  easy: '波间隔 12 秒 · 从容布阵',
  normal: '波间隔 9 秒 · 推荐体验',
  hard: '波间隔 7 秒 · 节奏紧凑',
  expert: '波间隔 5 秒 · 极限挑战',
};

export const DifficultyModal: React.FC<Props> = ({ current, onConfirm }) => {
  const [selected, setSelected] = React.useState<Difficulty>(current);
  return (
    <div className="absolute inset-0 z-[70] flex items-center justify-center bg-[#4a3525]/60 backdrop-blur-[2px]">
      <div className="mx-4 w-full max-w-[420px] bg-[#fffdf6] border-4 border-[#4a3525] rounded-3xl p-5 animate-pop" style={{ boxShadow: '0 8px 0 #4a3525' }}>
        <div className="text-center mb-1">
          <span className="chip bg-[#ffd93d] px-2 py-0.5 text-[10px] font-extrabold">难度选择</span>
        </div>
        <div className="text-lg font-extrabold text-[#4a3525] text-center mb-1">选择你的挑战</div>
        <div className="text-[10px] text-[#7a6651] text-center mb-4 leading-relaxed">
          场上怪物达到 40 只结界崩溃；怪物绕圈不会消失，杀不死的会一直跑。
        </div>

        <div className="space-y-2 mb-4">
          {ORDER.map(key => {
            const cfg = DIFFICULTIES[key];
            const active = selected === key;
            return (
              <button
                key={key}
                onClick={() => setSelected(key)}
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-2xl border-[3px] text-left transition-colors ${
                  active ? 'bg-[#eaf7e2] border-[#4caf50]' : 'bg-white border-[#e6d8b8]'
                }`}
              >
                <span className={`w-6 h-6 rounded-full border-2 flex items-center justify-center text-[13px] ${
                  active ? 'bg-[#4caf50] border-[#3d9140] text-white' : 'border-[#c9b79a] text-transparent'
                }`}>✓</span>
                <span className="flex-1">
                  <span className="block text-[13px] font-extrabold text-[#4a3525]">{cfg.name}</span>
                  <span className="block text-[10px] text-[#7a6651]">{DESC[key]}</span>
                </span>
                <span className="text-[10px] font-bold text-[#8a6d4f]">通关率 {cfg.clearRate}</span>
              </button>
            );
          })}
        </div>

        <button
          onClick={() => onConfirm(selected)}
          className="cartoon-btn w-full py-3 bg-[#ffd93d] text-[#4a3525] text-[13px] font-extrabold"
        >
          ⚔️ 开始守护 · {DIFFICULTIES[selected].name}
        </button>
      </div>
    </div>
  );
};
