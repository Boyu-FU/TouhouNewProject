# 幻想乡循环圈 · 十作核心阵眼 TD

纯前端静态 H5 塔防游戏：环形跑道 + 自走棋商店 + 3×3 核心阵眼 + 3/4/6/7 星级羁绊，手机竖屏单手操作，Vite + React + TS + Zustand + Canvas 2D。

## 运行

```bash
npm install
npm run dev        # http://localhost:5173
npm run build      # 类型检查 + 生产构建（base: './'，可直接托管 GitHub Pages）
npm run preview
```

## 验证

```bash
npm run verify     # 三合一 / 叠层 / 买一锁全 / 7 羁绊 / 解封扩容 回归测试
npm run simulate   # 无浏览器跑完 50 波，输出是否通关（含替换自机路线）
npm run lint
```

## 玩法要点

- 场上有 30 只怪即结界崩溃；敌人绕满一圈同样判负。
- 开局灵梦免费坐镇核心阵眼，四边阵眼可直接部署，四角封印需金币或每 10 波 Boss 震碎。
- 商店 3 卡、30G 刷新；买任意 1 张 N-可升级自机即永久锁全池，并弹出“替换灵梦”抉择。
- R/SR 走 9 张同名三合一升 3 星；N 杂卡叠层到 10；3 星 R/SR 才计入羁绊。
- 羁绊分为 3/4/6 档与 7 羁绊终极异变；中立隙间之里提供 +1 补正与全队属性。
- 为平衡 50 波血量曲线，新增**结界共鸣**：每过 1 波全队伤害 +22%（顶部状态栏可见）。
- 默认自动倒计时开波；画面采用保卫萝卜式 2.5D：道路与建造平台横平竖直，立体感来自道具厚度、直立单位与地面阴影，并加入树木、蘑菇、胡萝卜等场景装饰。

## 资源与授权

幻想乡主题角色立绘、音乐与音效来自开源同人游戏 Taisei Project，按 CC BY 4.0 / MIT 授权使用并保留署名。详见 [`public/assets/CREDITS.md`](./public/assets/CREDITS.md)。

东方 Project 原作角色与设定版权归 ZUN 所有；本项目为非商业同人练习作品。

## 文档

完整规格见 [`docs/SPEC.md`](./docs/SPEC.md)，机制拆分文档在 `docs/mechanics/`、`docs/synergies/`、`docs/waves/`、`docs/ui/`。
