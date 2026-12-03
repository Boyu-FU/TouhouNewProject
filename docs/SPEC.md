# 项目技术规格说明书 · 总索引

**版本**：v3.8（v3.8 权威修订版为基准确认）
**项目定位**：纯前端静态 H5 塔防游戏，托管 GitHub Pages，手机竖屏单手操作。
**AI 开发说明**：本索引是入口。**按右侧"最常修改"表格查找需要的文档**。所有子文档均标注"v3.8 对齐"或"待代码修订"。

---

## 📖 阅读顺序

```
第一次读 → README → SPEC（本文件） → design/optimization-v3.8（权威基准）
开发时查 → 按"最常修改"表格定位子文档
修订旧规则 → 看每个子文档开头的"v3.8 对齐"标记 + 末尾的"待代码修订项"
```

---

## 🎯 最常修改的文档

| 想改什么 | 打开文件 |
|---|---|
| **角色技能数值** | `docs/characters/factions/<faction>.md`（如 `koumakyou.md`） |
| **R/SR/SSR/N 成长系数** | `docs/mechanics/rarity-growth.md` |
| **伤害公式 / 暴击 / 护甲** | `docs/mechanics/damage-contract.md` |
| **DOT / 控制上限 / 召唤物** | `docs/mechanics/status-systems.md` |
| **商店刷新费 / 保底 / 买一锁全** | `docs/mechanics/shop-ng-upgrade.md` |
| **经济预算 / 扩容价格 / 封印** | `docs/mechanics/economy-bag.md` |
| **羁绊数值（CombatProfile）** | `docs/mechanics/combat-profile.md` |
| **10 档羁绊加成** | `docs/synergies/tiers-table.md` |
| **美术资源规范** | `docs/design/portraits.md` |
| **特效视觉语法** | `docs/design/vfx-grammar.md` |
| **UI 比例 / Modal 规则** | `docs/ui/mobile-screen.md` |
| **验收 checklist** | `docs/dev/acceptance-checklist.md` |

---

## 📂 完整文档目录

### 🔧 设计总则
| 文件 | 内容 | v3.8 对齐 |
|---|---|---|
| [design/optimization-v3.8.md](design/optimization-v3.8.md) | **权威修订基准**（P0 审计清单、伤害契约、世界坐标、美术规范、验收标准） | ✅ 基准 |
| [design/architecture.md](design/architecture.md) | 技术栈、目录结构、三层解耦契约、新增模块清单 | ✅ 已补 CombatSystem/AudioManager/portraits/TutorialModal |
| [design/doc_gap_analysis.md](design/doc_gap_analysis.md) | 本轮差异审计报告（P0/P1/P2 分级） | ✅ 新建 |
| [design/audio-manager.md](design/audio-manager.md) | 背景音乐规范（只做 BGM，不做音效） | ✅ 新建 |
| [design/portraits.md](design/portraits.md) | 角色立绘规范（禁止取模复用）+ 交付清单模板 | ✅ 新建 |
| [design/vfx-grammar.md](design/vfx-grammar.md) | 特效语法表 + 画质预算 | ✅ 新建 |

### ⚙️ 核心玩法机制
| 文件 | 内容 | v3.8 对齐 |
|---|---|---|
| [mechanics/world-coordinate.md](mechanics/world-coordinate.md) | **固定 480×360 世界坐标**（P0）+ 索敌 + 技能目标 | ✅ 新建（旧版缺失） |
| [mechanics/damage-contract.md](mechanics/damage-contract.md) | **伤害公式完整契约**：物理/法术/真实/暴击/增益分组 | ✅ 新建（旧版缺失） |
| [mechanics/status-systems.md](mechanics/status-systems.md) | **DOT 三通道** + 控制上限 + 免疫帧 + 召唤物 | ✅ 新建（旧版缺失） |
| [mechanics/rarity-growth.md](mechanics/rarity-growth.md) | R/SR/N/SSR 攻击系数（**v3.8 修正为 2.1/4.6**）+ 升级阈值 | ✅ 已修正系数 |
| [mechanics/shop-ng-upgrade.md](mechanics/shop-ng-upgrade.md) | 商店升级 + **刷新费 50G+25G** + 保底机制 + 买一锁全 | ✅ 已修正刷新费 + 补保底 |
| [mechanics/economy-bag.md](mechanics/economy-bag.md) | 扩容背包 + 三合一 + 波末奖励 + **经济技能上限** | ✅ 已补经济约束 |
| [mechanics/combat-profile.md](mechanics/combat-profile.md) | **CombatSystem 单一映射点**（羁绊→战斗属性） | ✅ 新建 |
| [mechanics/map-and-board.md](mechanics/map-and-board.md) | 3×3 网格 + 四角封印 + 核心阵眼 | ✅ 无变化 |

### 🃏 角色配置
| 文件 | 内容 |
|---|---|
| [characters/ssr-reimu.md](characters/ssr-reimu.md) | 唯一 SSR 博丽灵梦（技能解锁表 + 羁绊认证） |
| [characters/n-stack.md](characters/n-stack.md) | 5 张 N-杂卡（10 层叠层） |
| [characters/n-upgrade.md](characters/n-upgrade.md) | 9 张 N-可升级自机（归属势力 + 价格） |
| [characters/factions/](characters/factions/) | **10 大势力各一个文件**（羁绊加成 + 7 机制 + 3R + 3SR 详细技能） |

### ⚡ 羁绊体系
| 文件 | 内容 | v3.8 对齐 |
|---|---|---|
| [synergies/rules.md](synergies/rules.md) | 认证规则 + 中立衔接 + 7 羁绊条件 | ✅ |
| [synergies/tiers-table.md](synergies/tiers-table.md) | 十大势力 3/4/6/7 档加成 + 7 终极机制 | ✅ |

### 🌊 波次设计
| 文件 | 内容 |
|---|---|
| [waves/design.md](waves/design.md) | 50 波曲线 + Boss 震碎封印 + 经济预算参考 |

### 📱 UI 规范
| 文件 | 内容 | v3.8 对齐 |
|---|---|---|
| [ui/mobile-screen.md](ui/mobile-screen.md) | 四段式布局 + **自动开波** + **教程** + **结算扩展** | ✅ 已补自动开波/教程/结算 |

### 🚀 开发指引
| 文件 | 内容 | v3.8 对齐 |
|---|---|---|
| [dev/milestones.md](dev/milestones.md) | M1→M4 里程碑 | ✅ |
| [dev/acceptance-checklist.md](dev/acceptance-checklist.md) | **验收 Checklist**（可玩性/构建/跨浏览器/Pages 部署） | ✅ 新建（旧版缺失） |

---

## 🔴 P0 级历史清单（v3.8 前，已全部解决）

> 下表为 v3.8 前的审计清单，旧代码均已修订落地，保留条目仅供追溯，勿作当前待办。

| # | 位置 | 问题 | 打开文档 |
|---|---|---|---|
| 1 | TowerEntity.ts | R/SR 系数 1.12/1.25 → 2.1/4.6 | rarity-growth.md |
| 2 | TowerEntity.ts | N_UPGRADE 核心额外 ×3 废弃 | rarity-growth.md |
| 3 | TowerEntity.ts | 世界坐标用 arenaW/arenaH → 固定 480×360 | world-coordinate.md |
| 4 | EnemyEntity.ts | 只有 poisonDps → 三通道 burn/poison/bleed | status-systems.md |
| 5 | EnemyEntity.ts | 减速/硬控无上限无免疫 | status-systems.md |
| 6 | EnemyInstance | 无 magicResist 字段 | damage-contract.md |
| 7 | GameEngine | 共享击杀 vs 归属击杀分离 | damage-contract.md |
| 8 | 伤害结算 | 无暴击管道、无上限 clamp | damage-contract.md |
| 9 | CombatSystem | 输出无 clamp，主循环未消费 | combat-profile.md |
| 10 | GameScreen | 详情绑数组索引 → instanceId | ui/mobile-screen.md |
| 11 | TutorialModal | localStorage 无异常保护 | ui/mobile-screen.md |
| 12 | portraits.ts | 取模复用 → 每人独立立绘 | portraits.md |
| 13 | GameScreen | 无自动 4 秒开波 | ui/mobile-screen.md |

**以上条目均为 v3.8 前审计清单，旧代码中已全部修订落地（TowerEntity 成长 2.1/4.6、0.16/0.14/0.10；EnemyEntity 三通道 DOT 与分级控制；types 有 magicResist；GameEngine 消费 CombatProfile）。保留条目仅供追溯，勿作当前待办。**

---

## 版本历史

- v3.4：物理拆分 docs 为 26 个文件（2026-12-03）
- **v3.8**：对齐 `design/optimization-v3.8.md` 权威修订，修正 7 类数值冲突、补充 12 个新章节、建立 P0/P1/P2 审计清单（2026-12-03）
