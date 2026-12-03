[← 返回总索引](../SPEC.md)

# 开发里程碑

> M1 → M4 分阶段交付内容。M1 完成则进入 M2，以此类推。

---

## M1 · 引擎核心 ✅ 已完成

**目标**：游戏模拟闭环跑通，Canvas 能渲染但 UI 还是半成品。

| 交付 | 路径 |
|---|---|
| 3×3 网格 + 四角解封 | `src/engine/BoardAndBag.ts` |
| 8 格扩容背包 + 三合一 + 穿透合成 | `src/engine/BoardAndBag.ts` |
| 商店等级 + 局内 10 选 5 势力池 | `src/engine/ShopSystem.ts` |
| **"买一锁全" + 生死抉择** | `src/engine/ShopSystem.ts` + `GameEngine.ts` |
| 羁绊统计（3 星认证 + 中立衔接） | `src/engine/SynergyManager.ts` |
| 7 羁绊检测逻辑 | `src/engine/SynergyManager.ts` |
| 主循环 / 经济 / 刷怪 / 怪物上限 | `src/engine/GameEngine.ts` |

## M2 · UI 壳 + Canvas 渲染 ✅ 已完成

**目标**：竖屏四段式布局完整可交互，但数据内容可以是占位。

| 交付 | 路径 |
|---|---|
| 竖屏居中手机容器 | `src/components/Layout.tsx` |
| Canvas 环形跑道渲染 | `src/canvas/ArenaRenderer.ts` |
| Canvas 3×3 网格 + 封印 + 单位绘制 | `src/canvas/ArenaRenderer.ts` |
| 四段式布局整合 | `src/components/GameScreen.tsx` |
| UnitDetailModal | `src/components/UnitDetailModal.tsx` |
| ReplaceModal | `src/components/ReplaceModal.tsx` |

## M3 · 数据填充 ✅ 已完成

**目标**：所有角色/羁绊/波次数据完整可用。

| 交付 | 路径 |
|---|---|
| SSR 灵梦 + 5 杂卡 + 9 自机 | `src/data/coreUnits.ts` |
| 十大势力 × (3R + 3SR) = 60 张 | `src/data/factionUnits.ts` |
| 十大势力羁绊 + 中立衔接 + 7 羁绊 | `src/data/synergies.ts` |
| 50 波怪物（含 Boss 震碎封印节奏） | `src/data/waves.ts` |

## M4 · 打磨闭环 ✅ 已完成

**目标**：所有终极机制 + 表现层 + 存档。

| 交付 | 路径 |
|---|---|
| 9 大势力 7 羁绊专属战斗逻辑 | `src/engine/GameEngine.ts` |
| Canvas 粒子演出（闪光 / 极光 / 飘字） | `src/canvas/VfxSystem.ts` |
| 单位出售回收逻辑 | `src/engine/GameEngine.ts` |
| 本地存档闭环（历史最高波次 / 图鉴） | `src/store/useGameStore.ts` |

## 验证记录（v3.5，历史版本记录，非当前基线证据）

- `npm run verify`：三合一连锁、N 杂卡满层、买一锁全、7 羁绊判定、解封扩容全部通过。
- `npm run simulate`：常规路线与替换自机路线在 16 组固定种子下 16/16 全部通过 50 波；最终 Boss 击败后判定胜利。
- `npm run build` / `npm run lint`：类型检查与生产构建通过，lint 0 error。
- 浏览器静态产物实测（斜视角版）：2x 自动推进 45 秒到达第 6 波，点击封印坐标与投影地块对齐，无页面错误。

> 注：以上 16/16 通关与 45 秒第 6 波记录属 v3.5 历史版本；`design/optimization-v3.8.md` §9 已明确其非 v3.8 实测，不作为当前基线证据。

## v3.6 实测记录

- 首次进入教程 3 页正常显示并暂停战斗，完成后存档不再弹出。
- 顶栏仅显示已激活羁绊（开局只有「隙间之里 1/3 · 衔接+1」）。
- 商店卡全部显示图片；N-可升级卡只显示「核心自机」、无价格与技能文本。
- 点击背包单位弹出详情，出售规则回归测试通过（1★ 60%、2★ 1.5×60%）。
- 音频仅保留 BGM，已移除全部音效资源与调用。
- 浏览器 2x 自动实测 45 秒推进到第 6 波，无页面错误。

## v3.7 实测记录

- 4 张 Taisei CC BY 立绘 + 80 张项目生成立绘 + 32 张透明背景 Q 版小人已进入构建产物。
- 商店卡与背包均显示角色自身立绘；背包立绘外圈为稀有度方框。
- 刷新费实测 50→75→100，过波重置回归测试通过。
- 场上核心单位显示全身 Q 版小人，带底座投影与明暗高光。
- 浏览器 2x 自动实测 45 秒推进到第 6 波，无页面错误。
