# 幻想乡循环圈 · 十作核心阵眼 TD（Web 竖屏版）

纯前端静态 H5 塔防：环形跑道 + 自走棋商店 + 3×3 核心阵眼 + 3/4/6/7 羁绊。
**手机竖屏单手操作**，Vite + React 19 + TS + Zustand + Canvas 2D。
桌面浏览器会以居中的"手机框"预览同一套竖屏 UI。

> 本分支已从 master（Godot 版）同步 v4.7 全部核心机制；功能对照与已知差异见根目录 `web-sync-spec.md`。

## 运行

```bash
npm install
npm run dev        # http://localhost:5173
npm run build      # 类型检查 + 生产构建（base: './'，可托管 GitHub Pages）
npm run preview
```

## 验证

```bash
npm run verify     # 26 条机制断言（环形跑道/难度/存档/TD 字段/粒子/Boss 等）
npm run simulate   # 无浏览器跑完 50 波（支持 DIFFICULTY / TRIALS 环境变量）
npm run lint
```

```bash
DIFFICULTY=expert TRIALS=8 npm run simulate   # 指定难度跑 8 组种子
```

## 手机竖屏适配（本轮重点）

- **视口**：`viewport-fit=cover` + 安全区 `env(safe-area-inset-*)`，刘海屏/手势条不遮挡；
  `user-scalable=no`、禁用双击缩放与长按菜单，横竖屏切换不裁切。
- **布局**：逻辑世界为**竖屏 360×480**，跑道为纵向长直道环形，战场按宽度撑满（约 520px 高），
  真正竖向铺满手机；3×3 阵眼纵向收紧、棋子更大间距更小；商店常驻底部；桌面宽屏显示圆角手机框。
- **触摸**：顶栏与商店主按钮均 ≥44px 触摸目标；用 `pointerdown` 响应战场点击，消除 300ms 延迟；
  羁绊徽章改为横向滑动，不换行撑高。
- **PWA**：`manifest.webmanifest`（orientation=portrait、standalone），可添加到主屏全屏运行。
- **自动画质**：按 `hardwareConcurrency`/`deviceMemory` 自动决定高低画质，不再暴露"分辨率/画质"这类桌面设置项。

## 玩法要点（v4.7 规则）

- **判负**：场上怪物总数达 **40** 只即结界崩溃；**取消漏怪判负**，怪物绕满一圈会回到起点继续循环，杀不死的怪反复经过塔。
- **连续出怪**：本波出怪队列清空即结算并进入难度间隔，**不等场上清空**；第 50 波出完后须杀光场上所有怪才通关。
- **难度**：点"开始游戏"后选 轻松/普通/困难/极限（出怪间隔 12/9/7/5 秒，判负上限均 40）。
- 开局灵梦免费坐镇核心阵眼，四边阵眼可直接部署，四角封印需金币或每 10 波 Boss 震碎。
- 商店 3 卡、**50G** 刷新（每次 +25G，过波重置）；买任意 N-可升级自机即永久锁全池并弹"替换灵梦"抉择。
- R/SR 走 9 张同名三合一升 3 星；N 杂卡叠层到 10；3 星 R/SR 才计入羁绊。
- 羁绊 3/4/6 档 + 7 羁绊终极异变；中立隙间之里提供 +1 补正与全队属性。
- 支持本局存档（顶栏 💾 / 标题页"继续上次进度"），存于 localStorage。

## 资源与授权

角色立绘、音乐来自开源同人游戏 Taisei Project（CC BY 4.0 / MIT），署名见 `public/assets/CREDITS.md`。
东方 Project 原作版权归 ZUN；本项目为非商业同人练习作品。

## 文档

- 功能同步规格与差异：`web-sync-spec.md`
- master 侧完整规格：`docs/`（切换 master 分支查看）
