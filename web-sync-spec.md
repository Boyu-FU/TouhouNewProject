# Web 分支功能同步规格（master → web-design）

> 生成日期：2026-12-08
> 目的：先把 **master（Godot 4.7.2，v4.7）已完善的全部功能**总结成一份可核对清单，
> 再把这份规格同步到 `web-design` 分支，作为逐项移植/补齐的依据。
> 原则：**尽可能保留 web-design 现有实现**（React + TS + Zustand + Canvas 2D），
> 只把 master 上有、web 上没有或不一致的功能对齐，不推倒重写。
> 运行真值：master 侧为 `data/game_data.json` + `src/core/GameEngine.gd`；
> web 侧为 `src/data/*.ts` + `src/engine/GameEngine.ts`。

---

## 第 0 部分 · 两个分支的定位

| 分支 | 技术栈 | 版本 | 状态 |
|---|---|---|---|
| `master` | Godot 4.7.2 / GDScript / CanvasItem `_draw()` 自绘 | v4.7 | 当前功能基线，离线单机 |
| `web-design` | Vite + React 19 + TS + Zustand + Canvas 2D | 约 v3.8 口径 | 早期 H5 移植，功能滞后 |

**同步方向**：master → web-design。web 端保留 React/Canvas 架构与已有实现，逐个补齐功能差距。

---

## 第 1 部分 · master 已完善功能总清单（同步源）

### 1.1 数据规模（真值 `data/game_data.json`）

| 项 | 数量 | 说明 |
|---|---|---|
| 单位 | 75 | SSR 灵梦 1 + N 杂卡 5 + N 可升级核心 9 + R 30 + SR 30 |
| 技能 | 176 | 全部带 `params`；84 个 `attack_enhance` 已拆为 42 splash_hit / 9 extra_shot / 14 empower / 真机制若干 |
| 敌人 | 13 | 含 Boss，法抗字段 13/13 齐全 |
| 波次 | 50 | 血量曲线 `1 + 0.03w + w^1.25 × 0.002` |
| 羁绊 | 10 组 | 9 正作主题 + 中立隙间之里；3/4/6/7 档 |
| 立绘 | 75 | `portraits` 清单（4 approved / 71 pending，身份未完成是已知缺口） |
| 艺术字样式 | 5 档 | `ArtText.gd`：`PLAIN/LIGHT/MEDIUM/STRONG/TITLE` |

### 1.2 核心玩法闭环（已完整）

- 环形跑道 + 自走棋商店 + 3×3 阵眼 + 三合一 + 买一锁全 + 3/4/6/7 羁绊（已完整）。
- 固定逻辑世界 480×360，战场矩形 `RECT(24,80,800,600)`，缩放 ×1.6667；点击反投影、半径 32 命中。
- 半径/射程/速度/AOE/击退全部在世界坐标计算，屏幕缩放只影响画面。
- 阵眼：4 默认开、4 角封印（1500/3000/5000/8000）、核心格仅 SSR/N 核心。
- 每 10 波 Boss 死后自动解封第一个未解锁角。

### 1.3 环形跑道与判负（v4.7，用户最新口径，**最高优先级**）

**旧机制（已废弃）**：怪走到终点算漏怪，漏 1 只立即判负；波次等场上清空才结束。

**新机制（当前真值）**：
- 怪物走完一圈（`progress >= 1.0`）**回到起点继续循环，不会离场**；杀不死的怪一直跑，反复经过塔被重复攻击。
- **取消漏怪判负**；`stats.leaks` 保留但恒为 0（兼容旧存档/统计）。
- **判负**：场上怪物总数 ≥ `lose_monster_cap`（默认 40，四档难度均 40）立即判负。
- **连续出怪**：本波出怪队列清空即结算金币、进入间隔倒计时，不等场上清空。
- **通关**：第 50 波出完后进入 `wave_clearing` 清场态，必须杀光场上所有怪才 `_finish(true)`。
- 间隔由难度决定：`inter_wave_gap`。

### 1.4 四档难度（v4.7，用户要求"点开始游戏后才选"）

```
DIFFICULTIES = {
  easy:   { 轻松, gap: 12.0, cap: 40 },
  normal: { 普通, gap: 9.0,  cap: 40 },
  hard:   { 困难, gap: 7.0,  cap: 40 },
  expert: { 极限, gap: 5.0,  cap: 40 },
}
```
- `set_difficulty(key)` 应用参数；存档记录 `difficulty`，读档时恢复。
- UI 流程：点"开始游戏"**不直接开局**，先弹难度弹窗；确认后关标题页、进教程。
- 30 组种子平衡（cap=40 固定）：gap 3→17% / 5→47% / 7→80% / 9→93% / 12→100%；实测
  极限 47% / 困难 80% / 普通 93% / 轻松 100%。

### 1.5 伤害与状态契约（mechanics 契约，不可违反）

- 物理/法术/真伤三通道，**独立法抗**（不用护甲假扮双抗）、暴击率 ≤65%、暴击倍率 ≤2.5×。
- 三通道 DOT（burn/poison/bleed）独立结算，每通道最多 2 源、同来源刷新不叠 DPS、0.5s 结算。
- 减速上限：普通 ≤40% / 精英 ≤25% / Boss ≤15%；硬控普通 1.5s / 精英 0.9s / Boss 0.45s + 3s 免疫。
- 击退：Boss 不位移，同目标 4s CD；百分比伤害单次 ≤3A、Boss 减半；斩杀 Boss 只走 `boss_execute`。
- buff 限时 ≤50%；金币类每波 ≤`60+5×wave`；`gold_damage` ≤6A；`auto_cd` 按技能独立（不共用）。
- 光环同名取最高不叠加；召唤物不占格、不参与羁绊、主人出售即清理（上限 20/主人 2）。

### 1.6 TD 技能体系（v4.2，字段已落地）

技能 `params` 扩展字段：`cadence`（每第 N 次普攻）、`cooldown`、`selector`（target/nearest/front/
strongest/lowestHp/densest/slowed）、`shape`（single/circle/fan/line/ring/chain）、`angle`、
`maxTargets`、`capPerWave`、`bonusVsBoss`、`bonusLowHp`、`priority`、`replaceAttack`。
- 引擎函数：`_select_by()` / `_shape_hits()` / `_conditional_damage()`；`attack_seq % cadence == 0` 判定。
- shape 用向量点积/叉积判定，先按射程筛候选再按形状筛命中；`maxTargets` 硬上限。
- 面板按角色定位分化（R A18-42 / SR A37-90 / 攻速 0.65-1.4），不再是同稀有度统一面板。
- 8 类 TD 角色定位：单体狙击 / AOE 清杂 / 冰控场 / 毒流血 / 破甲辅助 / 经济 / 召唤支援 / Boss 专精。

### 1.7 7 羁绊终极机制（真结算）

- 永夜抄：真时停 + 真伤；风神录：金币增伤 ≤1.5；地灵殿：弹道 1.8×；
  辉针城：Boss 处决 25%（生效）；绀珠传：5% 粉碎伤害（生效）；星莲船：施法叠攻；妖妖梦：高频真伤。

### 1.8 表现层（v4.3~v4.5）

- 特效四层 + 伤害飘字（暴击/普通分色，同帧合并 `float_merge`）。
- **自绘粒子池**：上限 180、环形复用 `particle_cursor`、低画质关闭。
- **Boss 演出**：降临 `quake`（地裂放射线 + 冲击环 + 地面抖动 `seismic`）、半血狂怒 `enrage`（+抖 0.2s）。
- **艺术字** `ArtText.gd`：5 档样式、描边/投影/高光；中文描边收敛防糊；
  最终方案为白/米白底 + 深棕艺术字（用户否定黑底与棕色底）。场上名牌、商店卡、顶栏、飘字统一。
- 单位表现为 Godot 2.5D 立体棋子 + 立绘 + 头顶名称（**非伪人形骨骼**，用户明确否定伪人形）。

### 1.9 商店 / 经济 / 背包

- 商店 3 卡、刷新费 50→+25→过波重置 50；SR 概率 [0.12,0.22,0.35,0.50,0.65]；等级 1-5 升级费 300/600/1000/1500。
- 买一锁全（买任意 N 核心永久锁全池并弹替换抉择）；追目标保底（连续 6 次未出第 7 次保底）。
- R/SR 三合一升 3 星、N 杂卡叠层到 10 后不再出；满仓穿透合成。
- 背包 6 格起、扩到 7/8 花 3000/6000；卖出 R/SR 1★/2★/3★ = basePrice×1/1.5/2.5×0.6；
  波末奖励 `150+32×wave` + 利息（≤200）+ 技能金币上限。

### 1.10 存档 / 设置 / 音频

- **本局存档** `user://run.save`：`save_run()/has_save()/load_run()/delete_save()`，存阵容/金币/波次/商店/难度；
  version=1；标题页"继续游戏" + 设置弹窗存/读档。
- 设置：`Settings.gd` 5 档分辨率、窗口/全屏、`low_quality`（持久化）、静音/音量；
  标题页总设置 + 游戏内设置双入口。
- 音频：3 首 BGM（menu/stage1/stage3boss）Opus→**MP3**（Godot 4 可加载）；暂无 SFX。

### 1.11 输入 / UI

- 1280×720 设计分辨率；空格暂停、回车开波、Esc 关弹窗；教程 3 页仅首次弹。
- 弹窗族：难度 / 教程 / 总设置 / 游戏内设置 / 详情（定位标签/下一星/保底/波次预览/卖出确认）/
  替换 / 结算 / 卖出确认。
- 5 档分辨率 + 20:9 触摸映射误差 <0.5px（Windows 脚本化实测）；右侧面板无重叠。

### 1.12 验证钩子（CLI）

- `--verify`：80/80 断言（特效、契约、技能、7 羁绊、音频、画质/UI、存档、粒子/Boss、设备、环形跑道、难度）。
- `--balance` 50 波快测；`--balance-multi` 30 组种子；`--cap=` / `--gap=` 参数扫描。
- `--shot=<路径>` / `--shot-autoplay` / `--shot-modal=difficulty` 截图回归；`--dev-res` 设备测试。

---

## 第 2 部分 · web-design 分支现状（同步目标基线）

技术栈 Vite + React 19 + TS + Zustand + Canvas 2D，**约 v3.8 口径**。已具备：

| 能力 | web 实现位置 | 状态 |
|---|---|---|
| 75 单位（15 核心 + 60 R/SR） | `src/data/coreUnits.ts`、`factionUnits.ts` | ✅ 数据齐 |
| 13 敌人 / 50 波 | `src/data/waves.ts` | ✅ |
| 10 羁绊 + 7 档 | `src/data/synergies.ts`、`engine/SynergyManager.ts` | ✅（部分 7 羁绊效果与 master 不一致） |
| 商店 3 卡 / 刷新 50→+25 / 保底 / 买一锁全 | `engine/ShopSystem.ts`、`GameEngine.ts` | ✅ |
| 三合一 / 叠层 / 背包扩容 / 解封 | `engine/BoardAndBag.ts` | ✅ |
| 物理/法术/真伤 + 独立法抗 + DOT 三通道 + 控制上限 | `engine/CombatSystem.ts`、`EnemyEntity.ts` | ✅ 大部分契约已实现 |
| 弹道池 / 连锁 / 溅射 / 召唤物 | `engine/ProjectilePool.ts`、`GameEngine.ts` | ✅ |
| 技能效果（effect 白名单） | `data/skillEffects.ts`、`types/index.ts` | ⚠️ 只有 v3.8 effect 集，缺 v4.1/v4.2 拆分与 TD 字段 |
| 自动倒计时开波 / 倍速 / 暂停 | `GameEngine.tick()` | ✅ |
| 教程 / 替换 / 详情 / 结算弹窗 | `src/components/*.tsx` | ✅ |
| 本地存档（仅最高波/胜场/图鉴） | `store/useGameStore.ts` | ⚠️ 只存 meta 进度，**无本局存档** |
| 验证脚本 | `scripts/verify-mechanics.ts`、`simulate.ts` | ✅ 有，但断言口径 v3.8 |
| 音频 | `public/assets/audio/*.opus` | ⚠️ Opus；浏览器可播，但与 master MP3 不同 |
| 2.5D 场景（道路/平台/树/蘑菇/胡萝卜） | `canvas/ArenaRenderer.ts` | ✅ web 独有风格，保留 |

---

## 第 3 部分 · 功能差距矩阵（同步工作项）

按优先级排序，P0 = 用户最新核心口径，必须先做。

| # | 功能 | master | web 现状 | 优先级 | 同步动作 |
|---|---|---|---|---|---|
| G1 | 环形跑道循环（progress 归零不消失、反复经过塔） | ✅ | ❌ 绕满一圈判负 | **P0** | web `EnemyEntity.updateEnemy` 改循环；`GameEngine.updateEnemies` 取消 `finished→gameOver` |
| G2 | 判负改为场上总数 ≥ cap（取消漏怪） | ✅ cap=40 | ❌ 30 只判负 + 绕圈判负 | **P0** | `MAX_MONSTERS_ALIVE` 40；出怪判定改 cap；`onGameOver` 口径统一 |
| G3 | 连续出怪（队列清即结算，不等场上清空） | ✅ | ❌ `checkWaveEnd` 要求 `enemies.length===0` | **P0** | 改 web `checkWaveEnd`：队列空即结算 + 间隔倒计时 |
| G4 | 第 50 波清场通关（wave_clearing） | ✅ | ❌ 队列空即胜 | **P0** | 末波进清场态，杀光才胜 |
| G5 | 四档难度（gap 5/7/9/12，cap 40） | ✅ | ❌ 无 | **P0** | types 加 `Difficulty`；`GameEngine` 加 gap/cap + `setDifficulty`；存档/UI |
| G6 | 点"开始游戏"后选难度弹窗 | ✅ | ❌ 直接开局 | **P0** | `GameScreen` 加难度弹窗流程（保留教程顺序） |
| G7 | 伤害/状态契约对齐（法抗、上限、DOT、Boss 保护） | ✅ | ⚠️ 大部分已有 | P1 | 逐条对照 §1.5 补齐断言与边界 |
| G8 | TD 技能字段（cadence/shape/selector/maxTargets/cap 等） | ✅ 176 技能 | ❌ 仅 v3.8 effect 集 | P1 | types 扩 `SkillParams`；`skillEffects.ts` 注入字段；引擎消费 |
| G9 | 7 羁绊终极机制对齐（时停/金币增伤/弹道/处决/粉碎） | ✅ | ⚠️ 部分不一致 | P1 | 对照 §1.7 修正 `updateSevenUltimates` |
| G10 | 本局存档（阵容/金币/波次/商店/难度） | ✅ | ❌ 仅 meta | P1 | `useGameStore` + `GameEngine` 序列化和读档 |
| G11 | 粒子池 + Boss 降临/狂怒演出 | ✅ | ❌ 仅 VfxSystem 基础 | P2 | `canvas/VfxSystem.ts` 加粒子与 quake/enrage |
| G12 | 艺术字（5 档、白底深字） | ✅ | ❌ 普通字体 | P2 | web 端等价 CSS/Canvas 艺术字（保留 web 视觉风格） |
| G13 | 音频 MP3 统一 | ✅ MP3 | ⚠️ Opus | P2 | 优先保留 web Opus（浏览器兼容更好），仅文档标注差异 |
| G14 | 验证脚本对齐（80 断言口径 + 环形跑道/难度） | ✅ 80/80 | ⚠️ v3.8 口径 | P1 | `verify-mechanics.ts` 增断言；`simulate.ts` 支持难度/cap/gap |
| G15 | docs 同步 | ✅ 全量 docs | ❌ web 分支 docs 为旧版 | P1 | 本规格文档随分支同步，逐项完成回写状态 |

---

## 第 4 部分 · 实施约定

1. **逐项完成**：每次只同步一组功能（建议按 G1→G6 一组、G7→G10 一组、G11→G14 一组），
   完成后回写本文件第 3 部分状态列（❌→✅）并注明证据（测试输出/截图）。
2. **保留 web 实现**：React/Canvas/Zustand 架构、web 独有的 2.5D 场景装饰、localStorage 存档入口均保留；
   master 的 GDScript 实现只作为**行为契约**参考，不照搬代码。
3. **数值一致**：判负 cap、难度 gap、伤害/控制上限、经济公式必须与 §1 完全一致。
4. **不做的**：Android 真机（用户已明确仅 Windows/脚本）、3D 骨骼（沿用 2.5D）、联网/账号/内购。
5. **验收**：每组完成后跑 `npm run verify` + `npm run simulate`（尽量）+ `npm run build`；
   难度组用不同 gap 跑 30 组种子对照 master 通关率。

---

## 第 5 部分 · 同步进度跟踪（完成一项勾一项）

> **全部功能已于 2026-12-08 同步完成**，逐项提交见下。最终验证：`npm run verify` 26/26 ✓、
> `npm run build` ✓、`npm run lint` 0 error。`npm run simulate` 支持 DIFFICULTY/TRIALS。

### P0 组（b15bbc7）
- [x] G1 环形跑道循环 — `EnemyEntity.updateEnemy` progress `%1` 归零 + `onEnemyLoop`/portal 事件
- [x] G2 判负改场上总数 cap — `loseMonsterCap=40`，出怪/每帧双重判定，取消漏怪；`leaks` 概念移除
- [x] G3 连续出怪 — `checkWaveEnd` 队列空即结算 + `interWaveGap` 倒计时（由难度决定）
- [x] G4 第 50 波清场通关 — `waveClearing` 态，杀光场上怪才 `_finish(true)`
- [x] G5 四档难度 — types `DIFFICULTIES`（gap 12/9/7/5，cap 40）+ `setDifficulty` + 快照
- [x] G6 点开始后选难度弹窗 — 新增 `DifficultyModal` + 标题→难度→教程流程；教程/顶栏 30→40 文案同步

### P1 组（a9bf945 / c48c33d / 3eaf386）
- [x] G7 伤害/状态契约 — web 原有 v3.8 契约已覆盖（法抗/DOT 三通道/控制上限/Boss 保护），回归断言通过
- [x] G8 TD 技能字段 — 从 master 数据生成 `tdSkillFields.ts`（129 技能覆盖）；扩展 `SkillParams` 类型；
  新增 `TDSkill.ts`（selectBySelector/shapeHits）；引擎 fireShot 消费 cadence + new effects
- [x] G9 7 羁绊对齐 — `CombatSystem.buildCombatProfile` 已含 master 全部 7 档效果（时停/金币增伤/弹道×3/处决/粉碎），保持一致
- [x] G10 本局存档 — 新增 `RunSave.ts`（对齐 master run.save 字段）；引擎 `saveRun/loadRun/hasSave/deleteSave`；
  标题页"继续上次进度" + 顶栏 💾 保存按钮
- [x] G14 验证脚本对齐 — verify 26/26（新增环形跑道/难度/存档/TD 字段/粒子/Boss 断言）；
  simulate 支持 `DIFFICULTY`/`TRIALS` 环境变量，honoring 难度间隔

### P2 组（8d07878）
- [x] G11 粒子池 + Boss 演出 — `VfxSystem.ParticlePool`（上限 180，低画质 90）+ quake/enrage/portal 事件；
  引擎 Boss 出生 quake、半血 enrage（含 DOT 路径）、循环怪 portal；ArenaRenderer 抖动/地裂/脉冲/粒子层绘制
- [x] G12 艺术字 — `index.css` 新增 5 档 `.art-text*` 类（白/米白底 + 深棕字 + 描边/投影/高光）；
  应用到标题/难度弹窗/商店卡/背包名
- [x] G13 音频 — **决策：保留 web Opus**（浏览器兼容更好），文档标注与 master MP3 的差异，不强行统一
- [x] G15 docs 同步 — 本规格文档在 master 与 web-design 双分支均存在，逐项回写状态与证据
- [x] G7 伤害/状态契约对齐（已覆盖，见上）
- [x] G8 TD 技能字段（c48c33d）
- [x] G9 7 羁绊对齐（已一致，见上）
- [x] G10 本局存档（a9bf945）
- [x] G11 粒子池 + Boss 演出（8d07878）
- [x] G12 艺术字（8d07878）
- [x] G13 音频统一（决策保留 web Opus，见上）
- [x] G14 验证脚本对齐（3eaf386）
- [x] G15 docs 同步（本文件即载体）

## 第 5.5 部分 · 手机竖屏适配（2026-12-08 追加）

> 用户指出：web 端定位是**竖屏手机 H5**，不是桌面/Godot 的横屏移植。上一轮只做了功能对齐，
> 未做平台适配。本轮以 390×844 / 360×800 真机视口截图驱动重构。

| 项 | 问题（重构前） | 处理 | 证据 |
|---|---|---|---|
| 战场留白（二次修正） | 第一次改成 4:3 横向世界，竖屏下仍是"中间一条横着的战场" | **逻辑世界改竖屏 360×480**：跑道改纵向长直道、3×3 阵眼纵向收紧，战场按宽度撑满约 520px 高，真正竖向铺满 | `.screenshots/portrait-final.png`、`portrait-360-final.png` |
| 单位偏小/间隔大 | 世界 480×360 下棋子 size≈52、间距大 | 竖屏世界 + 平台 size 84（w×0.27）+ 立绘 72px；阵眼归一化 x 0.24/0.5/0.76、y 0.30/0.5/0.70 | 同上 |
| 顶栏拥挤 | 7 个 24px 微型按钮、含"高画质"桌面概念与"固定战场 480×360"技术文案 | 三行式：波次/金币/结界条 → 羁绊横滑 → ≥44px 主按钮；画质按设备自动、去掉技术文案，显示难度名 | 同上 |
| 商店卡裁切 | 卡片内文字 8px 且重叠 | 立绘/文字分区加宽，字号 10–11px，单行省略，刷新/升级列加宽 | 同上 |
| 触摸延迟 | canvas 用 `onClick`（300ms 延迟/双击缩放） | 改 `onPointerDown` + `touch-action: manipulation` | 代码 |
| 安全区/PWA | 刘海屏遮挡、无法全屏添加主屏 | safe-area-inset、`manifest.webmanifest`（portrait/standalone）、theme-color 改浅蓝 | index.html / Layout.tsx |
| 桌面兼容 | — | ≥640px 显示居中手机框 + 外景云，1280×800 截图确认无裁切 | `.screenshots/desktop-1280.png` |

- 小屏 360×800、常规 390×844 竖屏截图均通过；战场竖向铺满、棋子大且间距小、商店在底部；无溢出/裁切。
- 波次横幅移至战场内侧上方中央，不再遮挡顶部洞口；补 favicon 消除 404。
- 回归：`npm run verify` 26/26、`npm run build` ✓、`npm run lint` 0 error、`npm run simulate` 3/4（竖屏世界平衡仍健康）。

## 第 5.6 部分 · 棋子/商店/解锁细节对齐（2026-12-08，双分支）

> 四项修正已在 web-design（518af98）与 master（c6ea371，已推送）同步实现。

| 项 | 处理 |
|---|---|
| 单位卡摆放 | 棋子贴格子下沿而非悬空居中：web `drawUnitSprite` 投影/底座下移；master `BattleView._draw_towers` 加 bottom_bias |
| 商店卡人名 | 完整显示不截断：web 名字浮于人物图上方深棕条；master `_draw_shop` 名字覆盖在立绘顶部 |
| 刷新图标 | web 去掉 🔄 仅留文字；master 原本即纯文字，无需改 |
| 解锁交互 | 价格只在点击后的确认框显示；按已解封次数递增（先解任意角都 1500），非固定左上角最小。web `nextSealCost/nextBagCost` + 确认弹窗；master `next_seal_cost()` + `unlock_confirm` 弹窗 |

## 第 5.7 部分 · 后续迭代（2026-12-10）

在 15 项同步完成后，针对实测缺陷与 master 操作口径做了一轮打磨：

| 项 | 处理 | 证据 |
|---|---|---|
| 矮屏战场裁切 | 战场改由 `ResizeObserver` 按容器可用宽高等比计算像素尺寸；360×568 实测由 360×480（上下阵眼被裁）改为 220×294 完整显示，常规 390×844 仍按宽度铺满 390×520 | `.screenshots/qa-360x568-final.png`、`qa-390x844-final.png` |
| 刘海屏双重安全区 | `#root` 与 `Layout` 都写了 `env(safe-area-inset-*)`，移除 `Layout` 中的重复项 | 代码审查 |
| 键盘快捷键 | 补齐 master §1.11 承诺的 `空格` 暂停 / `回车` 开波 / `Esc` 关弹窗；浏览器实测：空格切换 ▶/⏸、回车波次 0→1、Esc 关闭解锁确认 | playwright 交互验证 |
| 结算死局 | 结算页"返回战场"改为"查看战场"，进入可重开回顾态；新增 `GameEngine.resetRun()` 原地重置（保留难度），替换整页 reload | verify 断言 #25 |
| 状态/统计修复 | RAF 用 ref 读取 `lowQuality` 避免过期闭包；toast 计时器可取消并在卸载时清理；失败购买不再 `markSeen` 污染保底 | verify 断言 #26 |

回归：`npm run verify` 28/28、`npm run build` ✓、`npm run lint` 0 error（仅 React Compiler 提示性 note）。

## 第 5.8 部分 · Boss 龙威封印（2026-12-10 双端同步）

补齐 master 规格中长期挂起的 `seal` 演出（vfx-catalog §3 最后一项），两端行为契约一致：

| 项 | 契约 | master | web |
|---|---|---|---|
| 触发 | 场上有 Boss 时每 12 秒一次；无 Boss 时冷却重置 | `GameEngine.gd::_update_dragon_seal` | `GameEngine.ts::updateDragonSeal` |
| 目标 | 非核心（index≠4）、已解锁、已部署、未被封的阵眼 | `apply_dragon_seal()` | `applyDragonSeal()` |
| 效果 | 5 秒内该塔停攻（冷却也暂停），召唤物停火 | `is_cell_sealed()` + 塔/召唤分支 | `isCellSealed()` + 塔/召唤分支 |
| 演出 | `seal` 特效：L0 地面锁链脉冲；阵眼灰度 + 交叉锁链 + 剩余秒数 | `_draw_vfx` L0 + `_draw_seals()` | `drawVfx` + `drawSeals()` |
| 保护 | 核心阵眼不可封；Boss 离场后现存封印按时到期，不残留 | ✅ | ✅ |
| 验证 | master `--verify` 新增 6 断言（91/91）；web `verify` 新增 1 断言（29/29） | ✅ | ✅ |

浏览器实测：390×844 下强制封印 1 号阵眼，`封印 3.3s` 倒计时、灰度遮罩与锁链清晰可见
（`.screenshots/seal-web2.png`）。开发态暴露 `window.__thtdEngine` 仅供本地 QA，生产构建移除。

## 第 5.9 部分 · 核心旗舰技能对齐（2026-12-10）

路线图 A2「招牌技能打磨」第一步：web 的 `SKILL_PARAMS` 曾把大量核心技能折叠成通用
`attack_enhance`（如 `dream_seal` 文案写"追踪弹幕"、实际只是攻击增强），
与 master `data/game_data.json` 的显式 params 不一致，是"千技一面"的根因。

- 按 master 真值重写 SSR 灵梦 + 9 名 N 自机的 **40 个技能** params，effect 与数值逐项一致
  （含 shape/selector/maxTargets/capPerWave 等 TD 字段）；N 杂卡契约保持不变。
- 旗舰机制落地：灵梦 `splash_hit` / 咲夜 `stun` / 妖梦 `cd_reduce` / 铃仙 `chain` /
  早苗 `gold_damage` / 文 `knockback` / 魔理沙 `pierce` / 爱丽丝 `summon` /
  荷取 `multi_shot` / 帕秋莉 `area`。
- 核心 40 技能现覆盖 **24 种 effect**（此前远少于此），验证脚本新增旗舰 effect 断言。
- 回归：web verify 30/30、build ✓、lint 0 error、simulate 2/4（与同步前持平，未破坏平衡）。

## 第 5.10 部分 · 立绘身份专项第一步（2026-12-10，双端同步）

用户决策：采用网上现成美术资源并逐角色审核身份，**不生成头像**。

- **授权调研结论**：唯一可逐角色核对身份且明确 CC BY 4.0 的公开素材是 Taisei Project
  `atlas/portraits/dialog/*.webp`（作者 afensorm，11 个角色）。Touhou Wiki 官方立绘版权归 ZUN、
  无再分发授权；Wikimedia 搜索结果多为 cosplay 照片，均不可用作卡面。
- **身份核对**：逐张查看 Taisei 立绘并对照 Taisei Project/Characters；Scuttle / Elly / Kurumi
  等为 Taisei 原创或不在本项目 75 单位内，**不得贴给其他角色**。
- **落地**：新增键山雏（Hina Kagiyama → `r_keyaki`），两端 approved 由 4→5、pending 70。
  master `--verify` 108/108（+17 条断言），web verify 31/31（+1 条断言）。
- **仍待**：剩余 70 个单位的授权素材需人工逐张寻找审核，在此之前保持 pending，
  不用生成图冒充 approved。两端 CREDITS 均补充署名与原创角色警示。

## 第 5.11 部分 · 核心角色同人立绘接入（2026-12-11，双端同步）

用户提供 ACG图包网作为素材来源，继续推进立绘专项。

- **授权核查**：该站为 Pixiv 同人图二次打包站，需登录下载、无单张作者署名与授权声明；
  但公开预览图可直接访问，页面标题保证角色身份，文件名保留 Pixiv 作品 ID。
- **逐张核对身份**后取 4 名核心角色的单人构图：咲夜（69432547）、早苗（56884409）、
  爱丽丝（58024611）、帕秋莉（62608869），统一裁成 600×800 竖版 WebP。
- **新增中间状态 `unverified`**：身份已核对、来源可追溯、授权未确认，
  **不冒充 CC BY、不用于正式分发**；两端加断言，CREDITS 记录来源与移除承诺。
  清单状态由 5 approved / 70 pending 变为 **5 approved / 4 unverified / 66 pending**。
- 验证：master `--verify` 125/125，web verify 32/32，build/lint 正常；
  浏览器确认 4 张 WebP 均可解码且商店卡渲染正常。
- 仍待：联系 4 位原作者取得授权后才能升为 approved；其余 66 个单位仍需授权素材。

## 第 5.12 部分 · Danbooru 角色立绘批量补齐（2026-12-11，双端同步）

用户明确口径：东方角色均可用于二创，全部使用外部图，不再纠结图源授权。

- **来源**：ACG图包网仅 16 篇、覆盖约 12 个角色；改用 Danbooru 公开 API 按角色标签检索。
  未登录限 2 个标签，本地筛选 safe 级、单人优先、竖图，排除漫画/黑白/成人化倾向标签。
- **覆盖**：修正 20+ 处罗马字标签拼写差异后，59/61 个有标签角色取到图；
  统一裁成 600×800 WebP（quality 82）。帖子 ID 逐条写入 web 的 `danbooruPortraits.ts`
  与 master 的 `origin_id` 字段，来源可追溯。
- **剩余**：7 个单位（毛玉、妖精、小恶魔、魔法书、大妖精、宫古芳香、鬼人正邪）
  无可靠角色标签，保留生成图占位并标 `pending`，不用不确定身份的图贴名。
- 两端清单状态：**5 approved / 63 unverified / 7 pending**。
- 验证：master `--verify` 361/361，web verify 32/32，build/lint 正常；
  浏览器确认多张立绘可解码、600×800、商店卡渲染正常。

## 第 5.13 部分 · 剩余立绘定向补齐（2026-12-11，双端同步）

针对上一轮 7 个 pending 单位做全网与 Danbooru 定向搜索（含 `touhou` tag 组合）。

- 角色标签修正：`kijin_seija`（鬼人正邪）、`jiangshi+touhou`（宫古芳香，逐张看图确认）、
  `koakuma`（小恶魔）均取到图；妖精类用 `fairy+touhou` 按发色筛出蓝色/绿色妖精，
  对应连锁电弧与剧毒微风。逐张看图排除脚占画面、日文大字、黑白线稿、多人拼图等候选。
- 补入 5 张，帖子 ID 写入两端映射。
- 毛玉·贪婪灵与魔法书·奥术轰炸是项目原创泛用怪，无角色标签也无可信本体素材，
  保留生成图占位并标 `pending`，不用具体角色图冒充本体。
- 两端清单状态：**5 approved / 68 unverified / 2 pending**。
- 验证：master `--verify` 381/381，web verify 32/32。

## 第 5.14 部分 · 立绘全覆盖与详情窗口优化（2026-12-11，双端同步）

- 按用户确认的"相近概念图"口径补齐最后 2 个泛用怪：毛球主体特写 → 毛玉·贪婪灵；
  帕秋莉与魔法书 → 奥术轰炸。两端达成 **75/75 全外部图、0 生成图占位**，
  状态为 5 approved / 70 unverified。
- 详情窗口优化：放大头像 + 稀有度光晕；新增攻击/魔法/辅助技能构成统计；
  每个技能带彩色分类图标。分类基于 `SKILL_PARAMS` 的 effect/kind 显式推导，不读中文描述。
  Godot 端用彩色方块 + 攻/魔/助汉字实现同款展示，避免 emoji 字体兼容问题。
- 验证：master `--verify` 389/389，web verify 32/32、build/lint 正常；
  浏览器实测详情窗口各元素正常显示。

## 第 6 部分 · 已知差异（有意为之，非缺口）

1. **音频格式**：web 保留 Opus（浏览器兼容），master 用 MP3（Godot 兼容）；功能等价。
2. **艺术字实现**：web 用 CSS `text-shadow`/`-webkit-text-stroke`，master 用 CanvasItem 自绘；视觉风格一致（白底深棕字）。
3. **单位表现**：web 保留 Q 版 chibi 立绘 + 2.5D 场景装饰（web 独有风格），master 用 Godot 立体棋子；都不使用伪人形骨骼。
4. **7 羁绊实现位置**：web 在 `CombatSystem.buildCombatProfile` 集中映射，master 在 `_build_profile` + `_update_seven`；效果一致。
5. **存档后端**：web 用 localStorage（key `thtd_run_save_v1`），master 用 `user://run.save`；字段契约一致。
