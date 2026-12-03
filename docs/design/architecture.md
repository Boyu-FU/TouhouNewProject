[← 返回总索引](../SPEC.md) · [v3.8 对齐](../design/optimization-v3.8.md)

# 架构设计（含新增模块）

> 已补齐 CombatSystem / AudioManager / portraits / TutorialModal 四个 v3.8 新增模块。

---

## 技术栈

| 层 | 技术 |
|---|---|
| 构建 | Vite 8 |
| 前端框架 | React 19 + TypeScript 7（Strict Mode） |
| 样式 | Tailwind CSS 4 |
| 状态管理 | Zustand 5 |
| 渲染 | HTML5 Canvas 2D |
| 静态托管 | GitHub Pages |
| 存档 | localStorage（键 `th_core_td_save_v3`） |

## 固定世界坐标（v3.8 新增）

- **逻辑世界 480×360 像素**
- 所有射程/速度/AOE/碰撞在此计算
- Canvas 等比缩放 + letterbox，不改变难度

---

## 目录结构（含新增）

```
src/
├── types/                  # 全局类型（Rarity/FactionId/所有 Entity/CombatProfile）
│   └── index.ts
├── data/                   # 纯静态配置
│   ├── coreUnits.ts          # SSR + 5 杂卡 + 9 自机
│   ├── factionUnits.ts       # 10 势力 × (3R+3SR) = 60 张
│   ├── synergies.ts          # 羁绊档位配置
│   ├── waves.ts              # 50 波怪物
│   └── portraits.ts          # ⭐ v3.8 新增角色立绘映射（禁止取模复用）
├── engine/                 # 纯 TS，严禁 DOM/React/Canvas API
│   ├── GameEngine.ts         # 主循环 + 事件监听
│   ├── BoardAndBag.ts        # 3×3 网格 + 背包 + 合成 + 阵眼替换
│   ├── ShopSystem.ts         # 商店等级 + 势力池 + 买一锁全
│   ├── SynergyManager.ts     # 羁绊实时统计 + 7 羁绊检测
│   ├── CombatSystem.ts       # ⭐ v3.8 新增：羁绊数值 → 战斗属性单一映射
│   ├── TowerEntity.ts        # 攻击系数/索敌/基础攻击
│   ├── EnemyEntity.ts        # 环形跑道 + 伤害公式 + 状态系统
│   └── ProjectilePool.ts     # 对象池复用
├── canvas/                 # Canvas 2D 表现层
│   ├── ArenaRenderer.ts     # 环形跑道 + 3×3 网格 + 单位 + 子弹
│   └── VfxSystem.ts         # 飘字 + 闪光 + 极光 + 特效语法表实现
├── audio/                  # ⭐ v3.8 新增：只做 BGM，不做音效
│   └── AudioManager.ts       # menu/battle/boss 三首 + 手势解锁
├── components/             # 移动端竖屏 UI
│   ├── Layout.tsx            # max-width: 480px 居中手机容器
│   ├── GameScreen.tsx        # 四段式整合（顶栏/Canvas/背包/商店）
│   ├── ReplaceModal.tsx      # 生死二选一弹窗
│   ├── UnitDetailModal.tsx   # 单位详情 + 出售
│   ├── GameOverModal.tsx     # 胜负结算
│   └── TutorialModal.tsx     # ⭐ v3.8 新增：3 页新手教程
└── store/
    └── useGameStore.ts       # Zustand（历史最高/胜场/图鉴 + UI 弹窗开关）
```

---

## 三层解耦契约

```
┌─────────────────────────────────────────────────────────┐
│ UI / Canvas Layer（React + Canvas 2D）                  │
│ 消费 GameEngine 事件，持有 React 状态                    │
│ ✅ 可以调用 DOM / Canvas API / React                    │
└──────────────────────────┬──────────────────────────────┘
                           │ EventListener 接口
┌──────────────────────────▼──────────────────────────────┐
│ GameEngine（纯 TS）                                       │
│ 主循环 / 经济 / 刷怪 / 技能结算                           │
│ ⛔ 严禁 DOM / React / Canvas API                         │
│ 依赖 CombatSystem 做羁绊→战斗属性映射                     │
└──────────────────────────┬──────────────────────────────┘
                           │
┌──────────────────────────▼──────────────────────────────┐
│ Pure Data Layer（纯 TS）                                 │
│ types/ + data/：所有静态配置和类型定义                    │
│ ⛔ 不能 import engine（无运行时依赖）                      │
└─────────────────────────────────────────────────────────┘
```

---

## 架构关键约束（v3.8 补充）

1. **所有战斗数值从 CombatProfile 取**，不直接读 SynergySnapshot
2. **伤害公式独立三类**（物理 / 法术 / 真实），法抗字段真实存在
3. **DOT 三通道**（燃烧 / 毒 / 流血）独立结算
4. **控制上限 + 免疫**（v3.8 明确定值）
5. **世界坐标固定 480×360**
6. **事件 ID 防多弹/连锁重复触发**
7. **N-可升级卡核心额外 ×3 已废弃**
8. **刷新费 50G +25G/次 + 过波重置**
9. **详情绑定 instanceId，不绑数组索引**
10. **localStorage 异常回退内存模式**

---

## 与当前实现的差异（待代码修订总表）

详见 `docs/design/doc_gap_analysis.md` 的 P0 / P1 / P2 分级清单。
