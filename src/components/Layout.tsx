// ============================================================
// Layout.tsx —— 卡通手机竖屏容器（桌面端居中，max-width 480px）
// ============================================================
import React from 'react';

interface Props { children: React.ReactNode; }

export const Layout: React.FC<Props> = ({ children }) => (
  <div className="relative w-full h-full flex items-center justify-center overflow-hidden">
    {/* 天空装饰 */}
    <div className="pointer-events-none absolute inset-0">
      <div className="absolute left-[8%] top-[12%] w-28 h-10 rounded-full bg-white/70 blur-[1px]" />
      <div className="absolute left-[14%] top-[9%] w-16 h-10 rounded-full bg-white/80" />
      <div className="absolute right-[9%] top-[22%] w-36 h-12 rounded-full bg-white/60 blur-[1px]" />
      <div className="absolute right-[14%] top-[19%] w-20 h-11 rounded-full bg-white/75" />
      <div className="absolute left-[6%] bottom-[10%] w-24 h-8 rounded-full bg-white/50" />
    </div>

    {/* 手机外框 */}
    <div
      className="relative w-full h-full bg-[#fffaf0] overflow-hidden"
      style={{
        maxWidth: 480,
        borderRadius: 30,
        border: '6px solid #ffffff',
        boxShadow: '0 18px 45px rgba(46, 92, 130, 0.35), 0 0 0 3px #4a3525',
      }}
    >
      {children}
    </div>
  </div>
);
