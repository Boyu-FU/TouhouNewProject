> **历史文档（网页原型时期，2026-12-03）。** 文中 `src/*.ts`、`npm run simulate`、GitHub Pages 等结论已不适用于当前 Godot 工程。
> Godot 版差距与优先级见 `design/skill-framework.md` §1/§4/§12 与 `dev/milestones.md`。

# 文档差异分析报告（2026-12-03）

**基线**：`docs/design/optimization-v3.8.md`（权威修订版）
**对比对象**：拆分后的 26 个 docs + 源码
**审计方式**：可观测资产清单 → 字段级对比 → P0/P1/P2 分级
**范围**：仅文档，不改代码。标注"待代码修订项"给后续实现参考

---

## 一、可观测资产清单（已盘点）

### docs/ 下 26 个文件
| 目录 | 文件 | 状态 |
|---|---|---|
| 根 | SPEC.md, README.md | ✅ |
| design | architecture.md, **optimization-v3.8.md** | ✅ v3.8 是基准 |
| mechanics | map-and-board, economy-bag, shop-ng-upgrade, rarity-growth | ⚠️ 有数值错误 |
| characters | ssr-reimu, n-stack, n-upgrade + factions/*×10 | ⚠️ 缺失伤害契约标注 |
| synergies | rules, tiers-table | ⚠️ 部分 7 机制需细化 |
| waves | design | ✅ 基本对齐 |
| ui | mobile-screen | ⚠️ 缺失自动开波、结算、教程 |
| dev | milestones | ⚠️ 缺失验收 checklist |

### src/ 下 18 .ts + 8 .tsx（含 docs 未覆盖的新文件）
| 层 | 文件 | docs 覆盖？ |
|---|---|---|
| engine | BoardAndBag, EnemyEntity, GameEngine, ProjectilePool, ShopSystem, SynergyManager, TowerEntity | ✅ |
| engine | **CombatSystem.ts** | ❌ architecture.md 未提 |
| data | coreUnits, factionUnits, synergies, waves | ✅ |
| data | **portraits.ts** | ❌ docs 完全没美术章节 |
| audio | **AudioManager.ts** | ❌ 无 audio 章节 |
| canvas | ArenaRenderer, VfxSystem | ✅ |
| components | Layout, GameScreen, GameOverModal, ReplaceModal, UnitDetailModal | ✅ |
| components | **TutorialModal.tsx** | ❌ mobile-screen.md 缺失 |
| types, store | index.ts, useGameStore.ts | ✅ |

---

## 二、P0 级设计契约冲突（必须先修）

### 🔴 2.1 世界坐标体系（v3.8 §3）
| 维度 | v3.8 规定 | docs 当前 | 源码现状 | 差距 |
|---|---|---|---|---|
| 固定逻辑世界 | **480×360** 逻辑像素，所有射程/速度/碰撞在此计算 | 无此概念，用"相对 Canvas 0-1 归一化" | `gridCenter()` 用 `arenaW/arenaH` 缩放，射程像素随屏幕变 | **P0**：需固定世界坐标 + 屏幕缩放层 |

### 🔴 2.2 攻击成长系数（v3.8 §6）
| 类型 | v3.8 规定 | docs 写的（旧） | 源码 TowerEntity.ts |
|---|---|---|---|
| R 星级 | ×1.0 / **×2.1 / ×4.6** | ×1.00 / ×1.12 / ×1.25 | ×1.00 / 1.12 / 1.25 ❌ |
| SR 星级 | 同上 ×1.0/2.1/4.6 | 同上 1.00/1.12/1.25 | 同上 ❌ |
| N_STACK | **A × [1 + 0.16×(层数-1)]** | ×(1 + stacks × 0.25) | ×(1 + stacks × 0.25) ❌ |
| N_UPGRADE | **A × [1 + 0.14×(Lv-1)] · 无额外 ×3** | ×[1 + (Lv-1)×0.18] + 核心 ×3 | 0.18 + gridIndex===4 ×3 ❌ |
| SSR | **A × [1 + 0.10×(Lv-1)]** | ×[1 + (Lv-1)×0.28] | ×0.28 ❌ |

### 🔴 2.3 刷新费用（v3.8 §1 保留约束）
| 维度 | v3.8 规定 | docs 写的 | 源码 types/index.ts |
|---|---|---|---|
| 初始刷新费 | **50G** | **30G** ❌ | 50 ✅ |
| 每次递增 | +25G（第2次75、第3次100…） | 无 | GameEngine.ts: refreshCost=50 ✅ |
| 过波重置 | ✅ | 无 | ✅（GameEngine 实现） |

### 🔴 2.4 BOSS 斩杀豁免（v3.8 §4 / §9 P0 审计）
| 维度 | v3.8 规定 | docs 写的 | 源码现状 |
|---|---|---|---|
| 普通斩杀 | 12%/20%/32%（7羁绊 50%） | 同左 ✅ | — |
| **Boss 斩杀** | **7羁绊专属阈值 25%**（普通斩杀不杀 Boss） | docs 没提 Boss 豁免 | CombatSystem.ts 有 `bossExecutePct=0.25` ✅ 但 docs 缺失 |
| 百分比生命伤害单次上限 | 不超过施法者 **3A** | docs 无 | — |

### 🔴 2.5 DOT 三通道 + 控制免疫（v3.8 §5）
| 维度 | v3.8 规定 | docs 写的 | 源码 EnemyEntity.ts |
|---|---|---|---|
| DOT 通道 | 燃烧/毒/流血 **三个独立通道**，0.5s 结算 | **只写了"毒素 DOT"** | 只有 poisonDps/poisonTime ❌ |
| DOT 同类叠加 | 同来源刷新时长、不叠加 DPS；不同来源每通道取最高两份 | 无 | — |
| 减速上限 | 普通 **40%**、精英 25%、Boss 15% | 无 | slowFactor floor 0.1 但**无上限** ❌ |
| 硬控时长上限 | 普通 1.5s、精英 0.9s、Boss 0.45s | 无 | applyStun 直接 max ❌ |
| 控制免疫 | 普通 1s / 精英 2s / Boss 3s | 无 | — |

### 🔴 2.6 伤害公式完整契约（v3.8 §4）
docs 完全没写伤害公式章节。缺失内容：
- **物理**：`raw × 120/(120+有效护甲)`
- **法术**：`raw × (1-法抗)` —— 需要独立**法抗字段**，不能拿护甲假扮
- **真实伤害**：绕过甲和法抗，不绕过无敌/阶段保护
- **暴击**：基础 5%/倍率 1.5；**总上限 65%/2.5**；DOT/召唤/百分比附伤默认不可暴击
- **分组规则**：增攻/增伤/攻速/易伤 **分组相加，组间相乘**；同名光环取最高
- **攻速上限** 3.5/s、**CD缩减上限** 35%、**最低有效CD** 2s
- **一次多弹/连锁不能重复吃整次击杀/回蓝/金币触发计数**

### 🔴 2.7 共享击杀 vs 归属击杀（v3.8 §5 / §9 P0）
| 维度 | v3.8 规定 | docs 写的 | 源码现状 |
|---|---|---|---|
| 个人击杀收益 | 只给**最终伤害来源** | 无 | killEnemy 所有单位都执行 onKill ❌ |
| 核心升级 | 独立"队伍击杀经验"事件（不共享永久加攻/金币） | 无 | — |

---

## 三、P1 级重要缺失

### 3.1 召唤物规则（v3.8 §5）
docs 完全没有召唤物章节。需补：
- 不占建造位、不挡路、不参与羁绊
- 绑定主人快照，有独立射程/攻速/存续/单主人上限
- 主人出售/合成后清理或明确迁移（禁止悬空）
- 全场上限 20 个
- 表现层：达上限合并视觉，不丢逻辑伤害

### 3.2 商店保底机制（v3.8 §7）
docs shop-ng-upgrade.md 完全没写。需补：
- **自选目标**：已见过的 R/SR 可标记为追求
- 连续 **6 次付费刷新未出现** → 下一次保底一个该角色
- 保底仍需付卡价，不保证其他两格
- 锁全 N-核心不进入保底池

### 3.3 经济技能上限（v3.8 §7）
docs economy-bag.md 完全没写。需补：
- 全队额外金币每波 **max 60 + 5×波次**（超过仅表现不发）
- 波末利息基于**结算前金币快照**，只算一次

### 3.4 CombatSystem.ts（新增引擎层）
architecture.md 未提及此文件。这个文件是**羁绊数值到战斗属性的单一映射点**（CombatProfile），docs 需补充：
- 文件位置：`src/engine/CombatSystem.ts`
- 职责：根据 SynergySnapshot + 金币生成 CombatProfile
- CombatProfile 字段定义（与 types/index.ts 对齐）
- 每个 tier 的具体数值（v3.8 §6 + CombatSystem.ts 有详细 bonus 表）

### 3.5 AudioManager.ts / portraits.ts / TutorialModal.tsx
三个新增文件 docs 完全没覆盖，architecture.md 需补充 + 各建子章节

### 3.6 自动开波 / 教程 / 结算展示
mobile-screen.md 缺失：
- **自动开波**：清场后 4 秒（v3.8 §1），可关闭，2x 不压缩决策时间
- **TutorialModal**：3 页首次教程（TutorialModal.tsx 已有）
- **结算展示扩展**：除了波次/胜场，还要有有效伤害 / 控场秒数 / 辅助增益 / 额外金币（v3.8 §2）

---

## 四、P2 级表现与验收

### 4.1 美术规范
docs 完全没独立美术章节。v3.8 §8 有详细内容，需拆为：
- **画风规范**（道路/平台/光源/足底锚点/地面不剪切成平行四边形）
- **人物立绘规范**（每人独立立绘，禁止顺序分配和取模复用）
- **交付清单模板**（角色ID / 姓名 / 立绘路径 / 场上图 / 作者来源 / 审核状态）
- **敌人**（8 普通类型 + 5 Boss，至少待机/走路/受击/死亡 2-4 帧）

### 4.2 特效语法表（v3.8 §8）
docs VfxSystem 只写了"飘字/闪光/极光"，v3.8 有完整表，需补成：
| 类型 | 视觉标识 | 时间/覆盖限制 |
|---|---|---|
| 单体射击 | 小弹体+短尾迹+命中闪 | 80~120ms |
| 贯穿 | 细线束+两端 | 100~200ms |
| 冰/硬控 | 足底冰圈+头顶雪片/锁链 | 持续时间一致 |
| 毒/燃烧/流血 | 绿气/橙火/暗红标记 | 不同形状 |
| 召唤 | 人偶+符阵 | 足底锚点一致 |
| 支援 | 友军底座细环+图标 | 不盖人物手势区 |
| 斩杀 | 月白断线+收束光 | 120~200ms |
| 大招/7羁绊 | 预兆0.25~0.4s + 实际范围 + 残光 | ≤1.2s |

### 4.3 验收 Checklist
dev/milestones.md 没写验收。v3.8 §9/§10 有，需补：
- **可玩性**：首次教程、禁用存储、320/375/390/480px、DPR1/2、鼠标/触摸、购买/合成/替换取消、1x/2x、暂停/后台、每个 Boss、失败/50波胜利
- **性能预算**：同时 ≤180粒子、80飘字、12持续领域、8光束；首屏 HTML+JS+CSS ≤500KB
- **跨浏览器**：Chrome/Edge/Firefox + iOS Safari 至少各测一次
- **Pages 静态托管**：HTTP 200/正确 MIME/0 404/0 未捕获异常；根域 vs 仓库子路径分别测试

---

## 五、修订优先级排序

| 批次 | 修订内容 | 理由 |
|---|---|---|
| **Batch 1 · 契约正名** | rarity-growth.md 改系数、shop-ng-upgrade.md 改刷新费、新增伤害契约章节、新增状态系统章节 | AI 写代码前必须先对齐数值 |
| **Batch 2 · 缺失章节补齐** | 召唤物、商店保底、经济上限、CombatSystem、AudioManager、portraits、自动开波、结算展示 | v3.8 有但 docs 完全没有 |
| **Batch 3 · 架构覆盖** | architecture.md 补新文件列表 + 新层职责 | 开发者扫一眼就知道新增了什么 |
| **Batch 4 · 美术+验收** | 新增美术规范章节、特效语法表、验收 Checklist | 非引擎层但影响交付质量 |

---

## 六、对后续代码的指引（仅说明，不执行）

v3.8 P0 审计已定位 13 处源码问题，AI 后续编码时需先修：
1. 攻击系数全部按 v3.8 公式改
2. 世界坐标改为固定 480×360
3. DOT 三通道（燃烧/毒/流血）
4. 控制上限 + 免疫帧
5. 物理/法术/真伤 + 独立法抗字段
6. 暴击/攻速/CD 上限 clamp
7. 共享击杀 vs 归属击杀分离
8. 详情绑定 instanceId
9. 存储异常保护
10. CombatSystem 已在，但需接进主循环（目前只 buildCombatProfile 不消费）
11. 伤害事件 ID 防止多弹重复计数
12. 连锁最大距离 + 已访问过滤
13. 固定世界坐标后 canvas 缩放层独立

**本批次文档修订不涉及代码变更。**
