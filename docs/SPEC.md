# 规格总索引 · v4.6-godot

**状态**：设计文档基线 + v4.1 P0 整改 + v4.2 TD 技能体系 + v4.2.1 docs 收尾 +
v4.3 字体艺术化 + v4.4 存档/30 组种子 + v4.5 粒子池/Boss 演出 +
**v4.6 Windows 脚本化设备测试已完成**。代码为 Godot 4.7.2 独立版。
**下一步**：见 `dev/improvement-roadmap.md`（如何进一步完善本项目的想法与排序）。
**运行真值**：`data/game_data.json` + `src/core/GameEngine.gd`。角色文档是目标设计，二者差异在 `design/skill-framework.md` 的“数值对齐”一节集中说明。

## 1. 项目定义

- 单机、离线、横屏 16:9 的东方主题塔防；Windows / Android 直接分发，不经商店。
- 环形跑道 + 自走棋商店 + 3×3 阵眼 + 三合一 + 买一锁全 + 3/4/6/7 羁绊。
- 10 个编队阵营（9 正作主题 + 中立）。阵营是玩法归属，不等同原作登场作品。

## 2. 当前规模

| 项 | 数量 | 位置 |
|---|---|---|
| 单位 | 75 | `game_data.json.units` |
| 技能 | 176 | 同上，均带 `params`；v4.1 已从 84 个 `attack_enhance` 拆为 42 splash_hit / 9 extra_shot / 13 empower / 20 真实机制 |
| 敌人 | 13 | `game_data.json.enemies` |
| 波次 | 50 | `game_data.json.waves` |
| 羁绊 | 10 组 | `game_data.json.synergies` |

## 3. 文档优先级

1. `design/architecture.md`：代码怎么组织，改哪里。
2. `design/skill-framework.md`：技能怎么定义、怎么落地、先改哪批。
   `design/td-skill-system.md`：**v4.2 TD 机制字段契约**（cadence/shape/selector/cap），按 docs 迭代的实施依据。
3. `mechanics/damage-contract.md`、`mechanics/status-systems.md`：一切数值的上位契约。
4. `design/character-expansion.md`、`design/vfx-catalog.md`：扩容与表现。
5. `dev/improvement-roadmap.md`：**下一步完善提案**（缺口、方案、优先级、验收）。
6. 其余角色/波次/UI 文档：具体内容与验收。

冲突处理：机制冲突以 `mechanics/` 契约为准；角色冲突以 `game_data.json` 为运行真值，文档标注“目标值”。

## 4. 本轮新增/重写

| 文件 | 性质 | 说明 |
|---|---|---|
| `README.md` | 重写 | Godot 现状、五条优化主线、文档地图 |
| `design/architecture.md` | 重写 | 场景树、自动加载、数据流、绘制顺序、输入与存档 |
| `design/skill-framework.md` | 新增 | 技能 schema、20 种 effect 现状、新增技能/角色步骤、整改批次 |
| `design/character-expansion.md` | 新增 | 外来客阵营 6 人、3 种敌人、2 个 Boss、精英词缀 |
| `design/vfx-catalog.md` | 新增 | 特效目录、Godot 实现方式、预算与优先级 |
| `waves/design.md` | 重写 | 实际敌人表、波次曲线、难度旋钮、验证矩阵 |
| `mechanics/rarity-growth.md` | 重写 | 实际成长系数、卖出公式、升级阈值 |
| `mechanics/economy-bag.md` | 重写 | 金币来源、利息、经济上限、背包 |
| `mechanics/shop-ng-upgrade.md` | 重写 | 实际概率、保底、买一锁全流程 |
| `mechanics/map-and-board.md` | 重写 | 480×360 世界、路径、阵眼、解封 |
| `ui/godot-ui.md` | 新增 | 1280×720 布局、热区、弹窗、触控 |
| `dev/milestones.md` | 重写 | M0–M6 路线与验收清单 |

## 5. 三条不可违反的约定

1. 引擎不引用表现层；只通过信号与只读数据交互。
2. 技能效果必须由 `params.effect` 显式声明，不解析中文描述。
3. 任何全屏/百分比/斩杀/硬控效果，必须先满足 `mechanics/` 中的上限与 Boss 保护。

## 6. 历史文档

- `design/optimization-v3.8.md`：网页原型时期的总案，数值契约仍有效，Web/GitHub Pages 章节已过时。
- `design/doc_gap_analysis.md`：网页原型时期的差距审计，仅作历史记录。
- `design/audio-manager.md`、`design/portraits.md`：素材与音频说明，仍有效。

## 6.5 v4.2 TD 技能体系（已落地）

- 设计文档：`design/td-skill-system.md`（docs 先行，再改数据与引擎）。
- B1 引擎：`attack_seq`/`cadence`/`selector`/`shape`(fan/line/ring/circle)/`maxTargets`/
  `bonusVsBoss`/`bonusLowHp`/`capPerWave`；新增 `_select_by()`/`_shape_hits()`/`_conditional_damage()`。
- B2 数据：59 单位面板按角色文档重写（R 攻 18–42、SR 37–90、攻速 0.65–1.4）；
  112 技能注入字段（cadence 59 / shape 105 / selector 105 / maxTargets 105）。
- B3 特效：`fan`/`laser`/`ring` 三种形状 VFX。
- B4 验证：`--verify` 46/46；`--balance` 增强策略 50 波通关（改动前同策略第 40 波失败）。
  注意：基础策略仍在第 30 波失败，属策略上限而非数值回退。

## 7. v4.1 已落地整改（2026-12-04）

| 批次 | 内容 | 证据 |
|---|---|---|
| P0-1 契约 | `percent_hp` ≤3A+Boss减半、`buff` 限时≤50%、`gold` 每波≤60+5×波、`gold_damage` ≤6A、`knockback` Boss不位移+4sCD、法抗数据补齐 13/13、`auto_cd` 按技能独立、`stun` Boss 0.45s+3s免疫 | `--verify` 39/39 |
| P0-2 技能 | 84 个 `attack_enhance` 全拆：42 splash_hit、9 extra_shot、13 empower、8 onKill、12 passive 光环；passive 真正生效（atk_aura/speed_aura/spell_aura/global_slow） | `--verify` skill 段 |
| P0-3 7羁绊 | 永夜抄真时停+真伤、风神录金币增伤≤1.5、地灵殿弹道 1.8x、辉针城 Boss 处决 25% 生效、绀珠传 5% 粉碎伤害生效 | `--verify` seven 段 |
| 音频 | 3 首 BGM 从 Opus 转 MP3，Godot 4 可加载 | `--verify` 音频段 |
| 美术 | v4.1/v4.2 特效分层+飘字、立体棋子单位+头顶名称 | 截图 `godot-token-final.png` |

运行验证：`Godot_v4.7.2 --headless --path . --verify` → 39 通过 / 0 失败。

## 8. v4.2.1 docs 收尾（2026-12-06）

扫描 docs 全部"未实现/待办"标记后分三批落地，每批完成即回写文档：

| 批次 | 内容 | 验证 |
|---|---|---|
| 1 准确性 | 修正 skill-framework/vfx-grammar/combat-profile/damage-contract/status-systems/README 中已实现却仍标未实现的条目 | docs 扫描复核 |
| 2 触发器 | `onCast`/`onHit` 接入、`ult_mode` 三态 + UI 手动释放大招 | `--verify` 51/51 |
| 3 画质/UI | `Settings.low_quality` 持久化 + 开关；补 5 处 UI 信息缺口（定位标签/下一星/保底/波次预览/卖出确认） | `--verify` 55/55 |

仍未完成：物理机 Android 安装/听感。分辨率/触摸命中/帧率已由 Windows 脚本化实测覆盖。
v4.4/v4.5 已完成：30 组种子平衡（17/30=57%）、本局存档、粒子池、Boss 降临/狂怒演出。
v4.8 已完成：Boss 龙威封印（在场每 12 秒封印非核心阵眼 5 秒，塔与召唤物停攻，
地面锁链 + 灰度 + 倒计时），`--verify` 91/91。


## 9. v4.3~v4.6 迭代汇总（2026-12-07）

| 版本 | 内容 | 验证 |
|---|---|---|
| v4.3 字体艺术化 | `ArtText` 5 档样式；场上名牌/商店卡/顶栏/飘字统一艺术字；深色底按反馈改白底深字 | `--verify` 55/55 |
| v4.4 存档 + 平衡 | `user://run.save` 存/读档；`--balance-multi` 30 组种子通关 17/30（57%） | `--verify` 60/60 |
| v4.5 粒子 + Boss | 自绘粒子池上限 180；Boss 降临 quake / 半血狂怒 enrage；修 10 个角色文档过时标注 | `--verify` 64/64 |
| v4.6 设备测试 | 五档分辨率 + 20:9 触摸映射误差<0.5px；满场 60 怪逻辑帧 0.119ms；修右侧面板文字重叠 | `--verify` 72/72 |

当前验证命令：
- `Godot --headless --path . --verify` → 72 通过 / 0 失败
- `Godot --headless --path . --balance-multi` → 30 组种子分布
- `Godot --path . --shot=<路径>` → 窗口截图回归

**下一步完善想法集中在 `dev/improvement-roadmap.md`**，含缺口分析、13 项方案、优先级矩阵与实施节奏。
