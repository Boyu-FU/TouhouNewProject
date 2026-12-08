// ============================================================
// TutorialModal.tsx —— 首次进入的 3 页新手教程
// ============================================================
import React, { useState } from 'react';

interface Props { onClose: () => void; }

const PAGES = [
  {
    icon: '🥕',
    title: '欢迎来到幻想乡循环圈',
    lines: [
      '怪物从上方洞口出现，沿沙路绕圈奔跑。绕满一圈不会消失，会回到起点继续跑，杀不死的怪会反复经过塔。',
      '场上怪物总数达到 40 只，结界才会崩溃（难度不同，出怪间隔不同）；漏怪不再判负。',
      '本波出怪结束就结算并进入间隔倒计时，不等场上清空；最后一波需杀光所有怪才通关。',
    ],
  },
  {
    icon: '🃏',
    title: '商店与买一锁全',
    lines: [
      '商店每波提供 3 张卡，刷新 50G 起、每次 +25G、过波重置；同名 R/SR 三合一升星。',
      '只有 3 星角色才会计入势力羁绊（3/4/6/7 档）。',
      'N-可升级卡（自机）不显示价格：购买时直接扣款，并永久锁死全池；随后必须选择是否让它替换中路灵梦。',
    ],
  },
  {
    icon: '💰',
    title: '部署与出售',
    lines: [
      '点击战场空格选中阵眼，再点背包卡打开详情，点【部署到选中阵眼】确认。',
      '点击场上或背包中的单位可查看详情，包括技能、索敌优先级与大招自动/保留。',
      '出售返还基础价值的 60%（星级越高返还越多）：1★=100%、2★=150%、3★=250% 后再取 60%。灵梦不可出售。',
    ],
  },
];

export const TutorialModal: React.FC<Props> = ({ onClose }) => {
  const [page, setPage] = useState(0);
  const p = PAGES[page];
  return (
    <div className="absolute inset-0 z-[60] flex items-center justify-center bg-[#4a3525]/55 backdrop-blur-[2px]">
      <div className="mx-5 w-full max-w-[420px] bg-[#fffdf6] border-4 border-[#4a3525] rounded-3xl p-5 animate-pop" style={{ boxShadow: '0 8px 0 #4a3525' }}>
        <div className="flex items-center justify-between mb-3">
          <span className="chip bg-[#ffd93d] px-2 py-0.5 text-[10px] font-extrabold">新手教程 {page + 1}/3</span>
          <button onClick={onClose} className="cartoon-btn w-7 h-7 text-[#4a3525] leading-none">×</button>
        </div>
        <div className="text-4xl text-center mb-2 animate-bob">{p.icon}</div>
        <div className="text-base font-extrabold text-[#4a3525] text-center mb-3">{p.title}</div>
        <div className="space-y-2 mb-4">
          {p.lines.map((line, i) => (
            <div key={i} className="bg-white border-2 border-[#e6d8b8] rounded-xl px-3 py-2 text-[11px] font-bold leading-relaxed text-[#7a6651]">
              {line}
            </div>
          ))}
        </div>
        <div className="flex gap-2">
          {page > 0 && (
            <button onClick={() => setPage(v => v - 1)} className="cartoon-btn flex-1 py-2.5 bg-white text-[#4a3525] text-[12px] font-extrabold">上一步</button>
          )}
          <button
            onClick={() => { if (page < PAGES.length - 1) setPage(v => v + 1); else onClose(); }}
            className="cartoon-btn flex-1 py-2.5 bg-[#ffd93d] text-[#4a3525] text-[12px] font-extrabold"
          >
            {page < PAGES.length - 1 ? '下一步' : '开始守护！'}
          </button>
        </div>
      </div>
    </div>
  );
};
