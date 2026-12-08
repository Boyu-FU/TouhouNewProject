[返回总索引](../SPEC.md) · [架构](./architecture.md) · [伤害契约](../mechanics/damage-contract.md)

# 技能框架与实现思路（v4.1 已落地 P0）

> 目标：让 176 个技能从“名字不同、结算相同”变成“机制不同、可被玩家利用”。
> v4.1 已按 §12 P0 批次改造代码与数据，各 effect 变更见 §14。

## 1. 现状体检

| 指标 | 数值 | 含义 |
|---|---|---|
| 技能总数 | 176 | 全部带 `params`，没有空参数 |
| `attack_enhance` | 84 | 对目标附近另一敌人追加一次 `atk × mult` |
| `area` / `ultimate_area` | 33 / 30 | 半径内全体一次伤害；半径 ≥900 时按 480（≈全屏） |
| `multi_shot` | 5 | 对目标 160 内其他敌人各打一次 `atk` |
| `summon` | 5 | 环绕主人、固定伤害的召唤物 |
| 其余 12 种 | 各 1–2 | 控制、DOT、经济、击退等，覆盖面很窄 |
| 同稀有度基础值 | 完全一致 | 所有 R：A28 / R150 / 1.0；所有 SR：A48 / R170 / 1.0 |

结论：**差异化不在数值，也不在机制，只在文案**。优化必须先改机制，再谈数值。

## 2. 数据 schema

技能是单位字典里的数组，运行时不解析 `description`：

```json
{
  "id": "r_cirno_s3",
  "name": "冻符「完美冻结」",
  "trigger": "auto",
  "unlockLevel": 3,
  "description": "冻结范围内敌人 0.9 秒",
  "params": {
    "effect": "stun",
    "kind": "magic",
    "multiplier": 1.6,
    "radius": 60,
    "duration": 0.9,
    "count": 5,
    "chance": 1.0
  }
}
```

| 字段 | 必填 | 说明 |
|---|---|---|
| `trigger` | 是 | `attack` / `auto` / `ultimate` / `onKill` / `passive` / `onCast` / `onHit`（v4.2 全部可用） |
| `unlockLevel` | 否 | 默认 1；R/SR 用星级，N 核心/SSR 用击杀等级 |
| `params.effect` | 是 | 19 种之一，见 §4；未知值会静默不生效 |
| `multiplier` | 否 | 以当前 A 为基数的倍率 |
| `value` | 否 | 绝对值：金币、MP、减速因子、破甲比例、百分比生命 |
| `radius` | 否 | 世界单位（480×360 坐标系），不是屏幕像素 |
| `count` | 否 | 目标数/弹射数/召唤数 |
| `duration` | 否 | 秒；DOT、控制、召唤存续共用 |
| `chance` / `perStack` | 否 | 触发概率与每层加成 |
| `channel` / `dps` / `slow` | 否 | 仅 DOT 使用 |

约定：

- 所有半径、射程、速度都写**世界单位**；写成 800 会被当成全屏。
- `multiplier` 与 `value` 不要混用表达同一件事，否则调参时无法判断来源。
- 新增字段必须同步 `GameEngine._apply_effect` 与本文表格，否则是死字段。

## 3. 触发器生命周期

| trigger | 触发点 | 现状 | 缺口 |
|---|---|---|---|
| `attack` | 每次普攻，`event_id` 去重 | ✅ 可用 | 多弹/连锁共用一次事件，不能重复计数（正确）；但 `crit_reset` 可把 `cd` 置 0，导致连击失控 |
| `auto` | 每技能独立 CD ≤ 0 | ✅ v4.1 已修 | `u["skill_cd"][skill_id]`，取 `params.cooldown`（默认8），下限2秒 |
| `ultimate` | MP=100 | ✅ v4.2 完整 | auto/hold/manual 三态，manual 由详情弹窗“释放大招”按钮触发 |
| `onKill` | 最后一击归属者 | ✅ 可用 | 只对 `N_UPGRADE`/`SSR` 走击杀成长；R/SR 的 onKill 技能正常 |
| `passive` | 部署/升级时 | ✅ v4.1 已实现 | `_apply_passives()` 写入光环，`_build_profile()` 汇总，出售清理 |
| `onCast` | 友军施法后 | ✅ v4.2 已实现 | `_trigger_on_cast()`，带内置 CD 防循环 |
| `onHit` | 真实命中后 | ✅ v4.2 已实现 | `_trigger_on_hit()`，仅普攻命中触发，DOT/召唤不触发 |

**改造建议已完成**：auto 独立 CD、passive 光环、ult_mode 三态 + UI 手动释放均已在 v4.1/v4.2 落地。

## 4. 19 种 effect 现状

| effect | 实际行为 | 问题 | 建议 |
|---|---|---|---|
| `attack_enhance` | 找目标 140 内**另一个**敌人，追加 `A×mult` | 名不副实；单体技能会漏；84 个技能全挤在这里 | 拆成 `splash`（本次弹体溅射）、`extra_shot`（追加弹）、`empower`（本次伤害×） |
| `chain` | 最近敌人链，固定 130，无已访问集合 | 可能来回弹同一目标；无最大跳数 | 加 `visited`、`max_jumps`、每跳衰减 |
| `multi_shot` | 目标 160 内其他敌人各 `A` | 忽略 `mult`；目标数受 `count` 限制但无去重 | 用 `count` 选最近 N 个不同目标，伤害 `A×mult` |
| `area` | 半径内全体 `A×mult` | 半径 ≥900 时 480，30 个技能等同全屏 | 按技能给 40–110；全屏必须单独 `global` 并加 CD |
| `ultimate_area` | 同上，带大招特效 | 同上；所有大招观感一致 | 按阵营给不同形状：直线/扇形/环形/落点 |
| `stun` | 半径内全体眩晕 + 对目标伤害 | Boss 完全免疫（直接 return）；无递减 | 保留 Boss 免疫，但精英/普通按 1.5/0.9 上限；加免疫帧 |
| `slow` | 设置减速因子 `value` | 只对单目标；无到期恢复以外的叠层规则 | 与 `_apply_slow` 统一，取最强、到期恢复 |
| `dot` | 单通道 `dps`，可带 `slow` | 三通道已有，但 `dot` 只写一个通道 | 支持 `channel: burn/poison/bleed`，每通道最多 2 源 |
| `armor_shred` | `baseArmor × value`，永久 | 无持续时间、无上限、对已破甲重复叠加 | 改为百分比、取最高、8 秒到期、总上限 40% |
| `pierce` | 给已发射弹体加穿透次数 | 只影响“当前这发”，技能描述常写成常驻 | 明确“本次攻击”，或改成 `pierce_bonus` 常驻 |
| `splash` | 给弹体加溅射半径 | 溅射伤害固定 50%，不可配 | 加 `splash_ratio` |
| `summon` | 环绕主人，`max(20, A×mult×0.5)` 伤害 | 召唤物不升级、不继承属性、无数量上限分组 | 绑定主人快照、单主人上限 4、全场上限 20 |
| `mana` | 加 MP | 可被多目标重复触发 | 每次施法只结算一次 |
| `gold` | 加金币 | 无每波上限 | 接 `60 + 5×波次` 全队上限 |
| `money_chance` | 直接加金币 | 无内置 CD，可每击触发 | 加 `cooldown` 与每波上限 |
| `gold_damage` | `gold×value + A×mult` | 金币无上限 → 后期线性爆炸 | 加 `cap_multiplier`（如最多 6A） |
| `percent_hp` | `max_hp × value` 伤害 | **Boss 不豁免、无单次上限** | 单次 ≤3A；Boss 减半；不进斩杀 |
| `knockback` | `progress -= value/1478.4` + 减速 | Boss 也会被推；无每目标 CD | Boss 改为短顿；每目标 4 秒一次 |
| `buff` | 全队 `bonus_atk += value`，永久 | 无上限、可无限叠 | 改为限时光环，同名取最高 |
| `barrier` | 全队攻速 ×1.5 持续 | 只加攻速，描述常写“结界” | 明确效果；加视觉范围 |
| `passive` | 光环静态修正 | ✅ v4.1 已实现 | `atk_aura`/`speed_aura`/`spell_aura`/`global_slow`，部署时写入、出售清理 |

## 5. 索敌与范围

现有 `_pick_target` 支持 `front` / `strongest` / `lowestHp`，按射程圆筛选。缺：

- `densest`：半径内敌人最多处（AOE 角色需要）。
- `lowestAbsolute`：残血绝对值（斩杀流需要）。
- `random`：随机目标（狂气/混乱主题）。
- `ally` / `self`：支援与自身增益。
- `line` / `cone`：贯穿与扇形，需要线段/夹角判定，不能靠“换目标”模拟。

建议在 `params` 增加 `selector` 与 `shape`：

```json
"params": { "effect": "area", "shape": "cone", "angle": 90, "radius": 120, "selector": "densest" }
```

## 6. 上位契约（不可绕过）

- 伤害：物理 `×120/(120+护甲)`、法术 `×(1-法抗)`、真伤绕过双抗；单次有效伤害不超过剩余生命。
- 暴击：5% / 1.5×，总上限 65% / 2.5×；DOT、召唤、百分比附伤默认不暴击。
- 控制：普通减速 ≤40%、精英 25%、Boss 15%；硬控 1.5/0.9/0.45 秒；Boss 硬控免疫；免疫 1/2/3 秒。
- 斩杀：普通 12/20/32%，7 羁绊 50%；**Boss 不执行普通斩杀**，7 羁绊 Boss 阈值 25%。
- 百分比生命：单次 ≤3A，Boss 减半。
- 经济：全队额外金币每波 ≤ `60 + 5×波次`；利息基于结算前金币，只算一次。
- 事件：一次攻击/一次齐射/一次技能各一个 `event_id`；多弹不重复吃回蓝、金币、击杀计数。

详见 `mechanics/damage-contract.md`、`mechanics/status-systems.md`。

## 7. 数值预算

| 稀有度 | 目标 DPS 区间（同费用） | 技能倍率上限 | 说明 |
|---|---|---|---|
| R | 1.0× 基准 | 单体 2.6A / AOE 1.4A×4 | 一星有招牌机制，三星是质变 |
| SR | 1.8–2.2× 基准 | 单体 4.0A / AOE 2.0A×6 | 大招 100MP，等效 12–18 秒一次 |
| N 杂卡 | 0.6–0.9× 基准 | 随层数 1.0→2.4A | 靠叠层与功能，不靠面板 |
| N 核心 | 2.5–3.5× 基准 | 大招 3.5A×5 | 击杀成长，替换灵梦的机会成本 |
| SSR 灵梦 | 2.0× 基准 | 全屏 35% 当前生命（不改） | 开局赠送，成长慢 |

调参原则：先定“每次攻击的期望收益”，再乘攻速；AOE 按命中 3 个目标折算，不得按 6 个满命中做面板。

## 8. 新增一个技能：6 步

1. **定机制**：先写一句“玩家会怎么用它”，例如“冰住最前面 3 个，给后排争取 2 秒”。
2. **选 effect**：从 §4 选最接近的；没有就新增 effect，不要硬套 `attack_enhance`。
3. **写数据**：在对应单位的 `skills` 里加条目，`params` 只写实际消费的字段。
4. **接结算**：在 `_apply_effect` 增加分支；需要新状态就加到敌人字典并在 `_update_enemies` 处理到期。
5. **接表现**：调用 `_add_vfx(kind, pos, color, radius)`；新 kind 要在 `BattleView._draw_vfx` 加分支，见 `vfx-catalog.md`。
6. **写用例**：headless 场景里固定随机种子，断言伤害/状态/金币变化，见 §10。

示例（琪露诺三星冻结，目标形态）：

```gdscript
"stun":
    var hit := 0
    for e in enemies:
        if hit >= count: break
        if e["hp"] > 0.0 and Vector2(e["pos"]).distance_to(target["pos"]) <= radius:
            _apply_stun(e, duration)
            _damage(e, atk * mult, kind, uid, "", {})
            hit += 1
    _add_vfx("ice", target["pos"], Color("#8be9fd"), radius)
```

## 9. 新增一个角色：8 步

1. 定阵营与稀有度；确认不会破坏“7 羁绊需该阵营全部 6 人”的规则（见 `character-expansion.md`）。
2. 在 `game_data.json.units` 加条目：`id` 全局唯一，`faction` 必须在 `faction_names` 与 `synergies` 中存在。
3. 数值按 §7 预算给，不复制同稀有度模板。
4. 两个技能：一星机制 + 三星质变；`unlockLevel` 用 1/3。
5. 立绘：`portraits[unit_id] = {portrait, status}`；`status` 只有 `approved` 才允许进正式包。
6. 商店池：R/SR 自动进入所属阵营池；N 卡需检查 `maxStack`/`maxLevel`。
7. 表现：`BattleView._draw_towers` 的剪影分支需要新 id 时加特征，否则会落到默认圆点。
8. 测试：购买→部署→升级→出售→羁绊计数五条断言。

## 10. 测试夹具

建议新增 `tests/SkillLab.tscn`（headless 可跑）：

- 固定 `seed`，清空随机。
- 造 1 个塔、1 个假人敌人（可设护甲/法抗/血量/是否 Boss）。
- 调用 `_apply_skills` / `_apply_effect`，断言：伤害值、DOT 通道、控制时长、金币增量、事件只结算一次。
- 每个 effect 至少 1 条正例 + 1 条边界（0 目标、Boss、免疫中、多目标上限）。

没有这层夹具，176 个技能无法回归。

## 11. 数值对齐（当前 JSON vs 目标）

| 项 | 当前 JSON | 目标 | 处理 |
|---|---|---|---|
| 所有 R | A28 / R150 / 1.0 | 按角色 22–42 / 145–185 / 0.65–1.4 | 分批改，先改 10 个代表 |
| 所有 SR | A48 / R170 / 1.0 | 37–72 / 160–200 / 0.5–1.45 | 同上 |
| 琪露诺 | 28 / 150 / 1.0 | 22 / 160 / 1.1（多目标冰控） | 与“多目标”机制一起改 |
| 灵梦 | 80 / 180 / 1.2 | 保持 | 不动 |
| 技能倍率 | 多为 2–3 的通用值 | 按 §7 预算 | 跟 effect 改造同批 |

角色文档（`characters/`）写的是**目标值**；在 JSON 未同步前，以本文表格为准做差异判断，不要两边各信一半。

## 12. 整改批次

**P0（先做，收益最大）**

1. 把 84 个 `attack_enhance` 分类：溅射 30、追加弹 24、强化本次 20、其余 10 改真实机制。
2. `percent_hp` 加 3A 上限与 Boss 减半；`buff` 改限时；`gold`/`money_chance` 接每波上限。
3. `auto` 冷却改为按技能配置；`passive` 至少实现静态属性修正。
4. 7 羁绊逐个接真实效果，至少让 9 个阵营各有一个可感知的终极行为。

**P1**

5. `chain` 加 visited/最大跳数；`multi_shot` 用 `mult` 且去重。
6. 新增 `selector`（densest/lowestAbsolute）与 `shape`（line/cone）。
7. `summon` 绑定主人快照与单主人上限。
8. 精英词缀（护盾/再生/抗控）接入，见 `character-expansion.md`。

**P2**

9. ~~大招手动释放与 `ult_mode` UI。~~ ✅ v4.2 已完成。
10. 技能升级预览（详情页显示下一星变化）。
11. 每个 effect 的专属特效与音效（音效按基线不做）。

## 13. 验收口径

- 同费用下，单体塔对 Boss 的输出应为清杂塔的 1.3–1.8 倍；清杂塔对 4 目标总输出为单体 1.5–2.5 倍。
- 任一技能在“0 目标 / Boss / 免疫中 / 目标已死”四种边界下不得报错、不得白拿收益。
- 176 个技能中，至少 120 个能在截图上仅凭特效形状区分，不靠读名字。
- 全屏技能占比从 30/176 降到 ≤8 个，且每个都有 ≥18 秒 CD 或 100MP 约束。

## 14. v4.1 已落地变更（2026-12-04）

- **84 个 `attack_enhance` 已拆分**：42 `splash_hit`（半径70、count3、0.8A）、9 `extra_shot`（1.2A）、
  13 `empower`（1.5A）、8 个 onKill 改真实效果（mana/buff/cd_reduce/spell_aura）、12 个 passive 改光环。
- **新增引擎 effect**：`splash_hit` / `extra_shot` / `empower` / `cd_reduce` / `atk_aura` / `speed_aura` /
  `spell_aura` / `global_slow` / `passive`。
- **passive 真正生效**：部署时 `_apply_passives()` 写入单位光环，`_build_profile()` 汇总；
  出售时 `profile_dirty=true` 清理。
- **auto 技能独立 CD**：`u["skill_cd"][skill_id]`，取 `params.cooldown`（默认8），下限2秒。
- **数据体检**：176 个技能的 `params.effect` 全部在引擎分支白名单内，unknown=0。

## 15. v4.2 TD 机制字段（已落地）

见 `td-skill-system.md`。本轮把角色文档"未实现"的 TD 机制变成可运行字段：

- **面板差异化**：59 个 R/SR 单位按 `docs/characters/` 目标表重写 `baseAttack`/`attackSpeed`/`range`，
  同稀有度不再统一面板（R 15 档、SR 18 档、攻速 11 档）。
- **cadence**：59 个技能注入"每第 N 次普攻"节拍，引擎按 `attack_seq % cadence` 判定。
- **shape**：105 个 AOE 技能注入 `fan`/`line`/`circle`/`ring`，引擎用向量判定而非换目标模拟。
- **selector**：105 个技能注入 `front`/`densest`/`slowed`/`lowestHp`/`strongest`。
- **maxTargets**：AOE 硬上限（R 3 / SR 6），防止全屏打满。
- **条件增伤**：`bonusVsBoss`/`bonusLowHp` 由 `_conditional_damage()` 结算。
- **验证**：`--verify` 46/46；`--balance` 50 波通关。
