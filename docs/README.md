# 幻想乡循环圈 · 独立版（Godot 4.7.2）

> 现状：Godot 4 独立客户端，横屏 16:9，纯离线，Windows / Android，不经商店分发。
> 旧网页原型已移到 `web-design` 分支，仅作玩法追溯，不再代表当前代码。
> 当前代码为 Godot 4.7.2 独立版 v4.6；`dev/improvement-roadmap.md` 汇总了下一步完善想法。

## 一分钟了解

- **75 个单位**：1 SSR 灵梦 + 5 张 N 杂卡 + 9 张 N 可升级核心 + 30 R + 30 SR。
- **176 个技能**，全部带 `params`；v4.2 起支持 cadence/shape/selector/maxTargets，84 个通用模板已全部拆分。
- **13 种敌人、50 波**，波次血量 `1 + 0.03w + w^1.25 × 0.002`。
- 环形跑道 30 只上限、3×3 阵眼、三合一、买一锁全、3/4/6/7 羁绊、50G 递增刷新。
- 数据驱动：运行真值是 `data/game_data.json`；逻辑在 `src/core/GameEngine.gd`；表现分 `BattleView.gd`（战场）与 `GameUI.gd`（界面）。

## 运行与导出

```bash
# 编辑器
godot --path .

# 直接跑主场景
godot --path . res://scenes/Main.tscn

# 无头回归断言（72 条）
godot --headless --path . --verify

# 30 组种子平衡快测
godot --headless --path . --balance-multi

# 窗口截图回归
godot --path . "--shot=<输出路径>" --shot-delay=1.5
```

- 设计分辨率 **1280×720**，逻辑世界 **480×360**，战场矩形 `RECT(24, 80, 800, 600)`，缩放 `800/480`。
- 导出 Windows：Godot 导出模板 → `export_presets.cfg`；Android：需 Android SDK/JDK，Godot 4.7 使用 GABE 构建环境。
- **音频现状**：3 首 BGM 已转 MP3 并由 Godot 正常加载（`--verify` 断言）；暂无 SFX。

## 当前状态（与代码同步）

| 项目 | 状态 | 证据 / 位置 |
|---|---|---|
| 环形跑道、阵眼、三合一、买一锁全、羁绊 | 已完成 | `GameEngine.gd` |
| 固定 480×360 世界与点击反投影 | 已完成 | `GameData.gd`、`BattleView.gd` |
| 物理/法术/真伤、独立法抗、暴击与削甲上限 | 已完成 | `_damage`、`_build_profile` |
| 三通道 DOT、分级减速/硬控、免疫 | 已完成 | `_apply_dot`、`_control_limits` |
| 标题页、总设置、游戏内设置、教程 | 已完成 | `Settings.gd`、`GameUI.gd` |
| 技能差异化 | ✅ v4.2 完成 | 84 个通用模板已拆；cadence/shape/selector 真实结算 |
| 7 羁绊终极机制 | ✅ v4.1 完成 | 真时停/金币增伤/弹道增伤/Boss 处决/粉碎伤害均已接入 |
| 立绘身份 | **未完成** | 4 张 approved，71 张 pending |
| 本局存档 | ✅ v4.4 完成 | `user://run.save` 存阵容/金币/波次/商店，标题页"继续游戏"+设置弹窗存/读档 |
| BGM | ✅ 已完成 | 3 首 Opus 转 MP3，Godot 可加载（`--verify` 断言） |
| 50 波平衡、帧率 | ✅ 已验证 | 30 组种子通关 17/30；满场 60 怪逻辑帧 0.119ms |

## 下一步优化方向

五条早期主线（技能差异化 / 战斗可读性 / 角色扩容 / 成长经济 / 交付能力）已在 v4.1~v4.6 陆续落地。
**进一步完善请见 `dev/improvement-roadmap.md`**，其中按缺口列出了 13 项方案与优先级：

1. 内容完成度：立绘身份（71/75 待审核）、招牌技能打磨、敌人词缀扩展。
2. 玩法深度：遗物系统、波次随机事件、难度与成就。
3. 工程质量：数据校验工具、测试拆分与 CI、存档迁移、战斗统计。
4. 表现体验：音效体系、打击感、无障碍。
5. 交付：Windows 打包脚本、变更日志。

## 文档地图

| 主题 | 文件 |
|---|---|
| 版本与总索引 | [SPEC.md](./SPEC.md) |
| Godot 架构、场景树、数据流 | [design/architecture.md](./design/architecture.md) |
| 技能框架、实现步骤、整改批次 | [design/skill-framework.md](./design/skill-framework.md) |
| 新角色、新敌人、Boss 设计 | [design/character-expansion.md](./design/character-expansion.md) |
| 特效目录与 Godot 实现方式 | [design/vfx-catalog.md](./design/vfx-catalog.md) |
| 伤害、状态、成长、经济、商店、地图 | [mechanics/](./mechanics/) |
| 50 波曲线与难度验证 | [waves/design.md](./waves/design.md) |
| 界面布局与交互 | [ui/godot-ui.md](./ui/godot-ui.md) |
| 里程碑与验收 | [dev/milestones.md](./dev/milestones.md) |
| **下一步完善提案** | [dev/improvement-roadmap.md](./dev/improvement-roadmap.md) |
| 美术与立绘交付 | [design/portraits.md](./design/portraits.md) |

## 三条硬约定

1. **逻辑与表现分离**：`GameEngine` 不引用 `BattleView` / `GameUI`，只发信号。
2. **数值单一真值**：运行时读 `data/game_data.json`；角色文档描述目标设计，差异必须显式标注，不能各写一套。
3. **技能必须显式**：禁止通过中文 `description` 关键词推导效果，一律走 `params.effect`。
