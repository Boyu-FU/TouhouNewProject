[返回总索引](../SPEC.md) · [技能框架](./skill-framework.md) · [特效目录](./vfx-catalog.md)

# TD 技能系统 v4.2（可数据化的塔防机制）

> 目标：把 `docs/characters/` 里"未实现"的目标设计，变成 `game_data.json` 能表达、
> `GameEngine.gd` 能结算、玩家能感知的塔防机制。
> **先有本文的数据契约，再改 JSON 与引擎。** 角色文档是内容源，本文是字段源。

## 1. 为什么需要这一层

v4.1 虽然拆了 84 个 `attack_enhance`，但技能仍然是"普攻强化 + 范围伤害"两件套：
- 同稀有度面板完全一致（R A28/R150/AS1.0，SR A48/R170/AS1.0），没有塔防分工
- 角色文档写了 35 处"每第 N 次普攻"、51 处"CD N 秒"、多种形状与索敌，**运行时一个都不支持**
- 玩家看不出"清杂塔 / 单体狙击 / 破甲辅助 / 控制塔 / 经济塔"的区别

v4.2 引入 4 类新字段：**攻击节拍（cadence）**、**形状（shape）**、**索敌（selector）**、**约束（cap）**。

## 2. 数据 schema（新增字段）

技能 `params` 在 v4.1 基础上扩展，全部可选：

```json
{
  "id": "r_cirno_a1",
  "name": "冰符「冰瀑」",
  "trigger": "attack",
  "unlockLevel": 1,
  "params": {
    "effect": "area",
    "kind": "magic",
    "multiplier": 0.55,
    "radius": 160,
    "count": 3,
    "channel": "poison",
    "dps": 12,
    "duration": 1.5,
    "cadence": 1,
    "selector": "nearest",
    "shape": "fan",
    "angle": 120,
    "maxTargets": 3,
    "cooldown": 9,
    "capPerWave": 45,
    "priority": "front"
  }
}
```

| 字段 | 类型 | 默认 | 含义 |
|---|---|---|---|
| `cadence` | int | 1 | **每第 N 次普攻触发**；1=每次，3=每第3次。引擎按单位 `attack_seq % cadence == 0` 判定 |
| `cooldown` | float | — | 主动/自动技能独立 CD（v4.1 已用于 auto；v4.2 扩展到 onKill/经济内置 CD） |
| `selector` | string | `target` | 选目标方式，见 §3 |
| `shape` | string | `single` | 命中形状，见 §4 |
| `angle` | float | 90 | `fan` 扇形夹角（度） |
| `maxTargets` | int | `count` | 形状内最多命中数，防止 AOE 打满全场 |
| `capPerWave` | int | — | 该技能每波收益上限（金币类） |
| `bonusVsBoss` | float | 0 | 对精英/Boss 的额外倍率 |
| `bonusLowHp` | float | 0 | 对低血目标（≤35%）的额外倍率 |
| `priority` | string | unit 自带 | 覆盖单位索敌偏好 |

约定：
- `radius` 在 `shape=fan/line` 时表示**长度**，`shape=circle/ring` 时表示**半径**。
- `count` 与 `maxTargets` 同时存在时取较小值。
- 所有 `cadence>1` 的技能，**该次普攻仍正常结算**，技能是附加效果，不替换普攻（除非 `replaceAttack=true`）。
- 新增字段必须在 `GameEngine._apply_effect` / `_apply_skills` 中消费，否则视为死字段，禁止写入 JSON。

## 3. selector（索敌策略）

| selector | 含义 | 用途 |
|---|---|---|
| `target` | 当前普攻目标（默认） | 通用 |
| `nearest` | 射程内最近 | 常规 |
| `front` | 路径进度最大（最靠前） | 拦截漏怪 |
| `strongest` | 剩余血量绝对值最高 | 集火 Boss/精英 |
| `lowestHp` | 血量比例最低 | 终结清尾 |
| `densest` | 半径内敌人数量最多处 | AOE 落点 |
| `slowed` | 处于减速状态的敌人 | 协同（蕾蒂对冰目标增伤） |

实现：`GameEngine._select_targets(selector, origin, radius, count)` 返回 `Array[Dictionary]`，
所有 selector 都按射程过滤，不会选到射程外敌人。

## 4. shape（命中形状）

| shape | 判定 | 典型技能 |
|---|---|---|
| `single` | 单目标 | 普攻、追加弹 |
| `circle` | 以落点为圆心 radius 内 | 爆符、核爆 |
| `fan` | 以目标为顶点、angle 度扇形、长度 radius | 猛虎内劲、莱瓦汀 |
| `line` | 从自身到目标方向、长 radius、宽 width 的线段 | 冈格尼尔、贯穿激光、扫描束 |
| `ring` | 半径 radius 环形（内外差 width） | 土著神震荡 |
| `chain` | 沿敌人跳跃，每跳衰减 | 连锁电弧、弹射 |

实现约束：
- `fan`/`line` 用向量点积/叉积判定，**不能用"换目标"模拟**（docs/characters 多处明确要求）
- 形状判定必须与射程独立：先按射程筛候选，再按形状筛命中
- `maxTargets` 硬上限，超出不结算

## 5. 攻击节拍（cadence）

引擎为单位维护 `u["attack_seq"]`（每次成功普攻 +1）。`_apply_skills` 在 trigger=`attack` 时检查：

```gdscript
var cadence: int = maxi(1, int(params.get("cadence", 1)))
if int(u["attack_seq"]) % cadence != 0:
    continue
```

- `cadence=1`：每次普攻触发（当前所有技能行为）
- `cadence=3`：每第 3 次触发（红美铃猛虎内劲、蕾米莉亚冈格尼尔）
- `cadence=4/5`：低频高收益技能（文疾风、帝开运）
- `replaceAttack=true`：本次普攻被技能替代（如"每第4次普攻替换为 2.0A 重击"）

**重要**：`attack_seq` 用取模判定，因此 CD 与 cadence 互不干扰；多技能同 cadence 可同时触发。

## 6. 目标分工（TD 角色定位）

按 `docs/characters/` 的定位，把 75 单位归入 8 类塔防角色。同稀有度面板**必须不同**：

| 定位 | 面板倾向 | 技能机制 | 代表角色 |
|---|---|---|---|
| 单体狙击 | 高 A / 低 AS / 长 R | line 贯穿、lowestHp 终结 | 蕾米莉亚、清兰 |
| AOE 清杂 | 中 A / 中 AS / 中 R | fan/circle、maxTargets 3–6 | 芙兰朵露、琪露诺 |
| 冰控场 | 低 A / 高 AS / 中 R | 冻结/减速 + circle | 琪露诺、蕾蒂 |
| 毒/流血 | 中 A / 中 AS / 中 R | DOT 三通道 + 上限 | 梅蒂欣、影狼 |
| 破甲辅助 | 中 A / 中 AS / 中 R | armor_shred/mr_shred + 光环 | 露米娅、米斯蒂娅 |
| 经济 | 低 A / 中 AS / 中 R | capPerWave 金币 | 早苗、因幡帝、秋静叶 |
| 召唤/支援 | 中 A / 中 AS / 中 R | summon、回蓝、atk_aura | 妖梦、爱丽丝、娜兹玲 |
| Boss 专精 | 高 A / 低 AS / 中 R | bonusVsBoss、斩杀、percent_hp | 少名针妙丸、纯狐 |

数值预算：`docs/design/skill-framework.md` §7 不变（R 1.0× / SR 1.8–2.2× 基准）。

## 7. 契约不变量（不可绕过）

- 所有 shape 判定都在射程内；`maxTargets` 硬上限
- `cadence>1` 的技能不得因为暴击/CD 刷新而多触发（`triggered_events` 按 event_id + skill_id 去重）
- DOT 三通道独立，每通道最多 2 源，同来源刷新时长
- 控制上限：普通 40% / 精英 25% / Boss 15%；Boss 硬控 0.45s + 3s 免疫
- 百分比伤害单次 ≤3A、Boss 减半；斩杀 Boss 只走 boss_execute
- 金币类必须带 `capPerWave`，并受全队 `60 + 5×wave` 上限约束
- 同名光环取最高，不叠加

## 8. 落地批次

**B1 · 引擎字段**：`attack_seq`、`cadence`、`selector`、`shape`（single/circle/fan/line/ring）、
`maxTargets`、`capPerWave`、`bonusVsBoss`、`bonusLowHp`、`replaceAttack`。

**B2 · 数据重写**：按 `docs/characters/` 的 60 张 R/SR 目标表，逐单位改面板（A/AS/R）
与两个技能，N 卡按 `n-stack.md`/`n-upgrade.md`，灵梦按 `ssr-reimu.md`。

**B3 · 特效**：shape 对应 VFX（`fan` 扇形气浪、`line` 光束、`ring` 环形波），
见 `vfx-catalog.md`；新增 `selector` 不改变视觉。

**B4 · 验收**：`--verify` 增加每类 shape 1 条正例 + 1 条边界（超 maxTargets、Boss 控制、
经济上限）；实测 2x 20 秒确认无报错、波次推进正常。

## 9. 与现有文档的关系

- `skill-framework.md` §4 是 **effect 字典**（做什么），本文是 **如何选目标/何时触发**（对谁做、什么时候做）
- 角色文档给 **具体内容**（哪个角色用什么机制），本文给 **字段写法**
- 冲突优先级：mechanics 契约 > 本文 schema > 角色文档目标值 > 运行 JSON
