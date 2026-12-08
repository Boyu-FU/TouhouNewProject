// ============================================================
// Layout.tsx —— 手机竖屏容器
// 桌面：居中显示 480px 宽的"手机框"；手机：全屏铺满 + 安全区适配。
// ============================================================
import React from 'react';

interface Props { children: React.ReactNode; }

export const Layout: React.FC<Props> = ({ children }) => (
  <div
    className="relative w-full h-full flex items-center justify-center overflow-hidden"
    style={{ paddingTop: 'env(safe-area-inset-top)', paddingBottom: 'env(safe-area-inset-bottom)' }}
  >
    {/* 天空装饰：仅在桌面宽屏可见，手机上由游戏本体渐变接管 */}
    <div className="pointer-events-none absolute inset-0 hidden sm:block">
      <div className="absolute left-[8%] top-[12%] w-28 h-10 rounded-full bg-white/70 blur-[1px]" />
      <div className="absolute left-[14%] top-[9%] w-16 h-10 rounded-full bg-white/80" />
      <div className="absolute right-[9%] top-[22%] w-36 h-12 rounded-full bg-white/60 blur-[1px]" />
      <div className="absolute right-[14%] top-[19%] w-20 h-11 rounded-full bg-white/75" />
      <div className="absolute left-[6%] bottom-[10%] w-24 h-8 rounded-full bg-white/50" />
    </div>

    {/* 手机容器：手机全屏无边框；桌面显示圆角外框 */}
    <div
      className="relative w-full h-full max-w-[480px] overflow-hidden bg-transparent
                 sm:bg-[#fffaf0] sm:rounded-[30px] sm:border-[6px] sm:border-white
                 sm:shadow-[0_18px_45px_rgba(46,92,130,0.35),0_0_0_3px_#4a3525]"
    >
      {children}
    </div>
  </div>
);
