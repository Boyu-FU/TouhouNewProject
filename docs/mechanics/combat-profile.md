[返回总索引](../SPEC.md) · [技能框架](../design/skill-framework.md) · [羁绊表](../synergies/tiers-table.md)

# 羁绊 → 战斗属性映射（Godot v4.0）

> 运行真值：`GameEngine._build_profile()`（对应旧网页的 `CombatSystem.buildCombatProfile`）。
> 职责：把 `synergy_tiers` + 金币翻译成一份 `profile` 字典，所有伤害/攻速/经济结算只读它。

## 1. 字段与来源

| 字段 | 初始 | 来源 | 上限 |
|---|---|---|---|
| `crit_chance` | 0.05 | 红魔乡 3/4/6/7 档 | 0.65 |
| `crit_damage` | 0.5 | 红魔乡 | 1.5（即 2.5×） |
| `crit_reset` | 0 | 红魔乡 7 档 | 0.30 |
| `attack_mult` | 1.0 | 风神录 | 无 |
| `attack_speed_mult` | 1.0 | 地灵殿 | **未 clamp（目标 3.5）** |
| `damage_mult` | 1.0 | 星莲船 + 风神录 7 档（金币/1000） | 无（目标封顶） |
| `boss_mult` | 1.0 | 辉针城 | 无 |
| `execute` | 0 | 绀珠传 | 0.50 |
| `boss_execute` | 0 | 绀珠传 7 档 | 0.25（**当前未消费**） |
| `armor_shred` | 0 | 永夜抄 | 0.40 |
| `mr_shred` | 0 | —（无来源） | 0.25 |
| `dot_mult` | 1.0 | 永夜抄 | 无 |
| `mp_regen` | 0 | 妖妖梦 | 无 |
| `spell_per_cast` / `spell_max` | 0 | 神灵庙 | 30 / 9999 |
| `projectile_mult` | 1.0 | 地灵殿 7 档 | ×3 |
| `lightning_field` | false | 星莲船 7 档 | — |
| `time_stop_every` / `duration` | 0 | 永夜抄 7 档 | 6s / 3s |
| `gold_per_wave` | 0 | 风神录 ≥3 档 | 30（再受每波经济上限） |
| `hp_shave` | 0 | 辉针城 7 档 | 0.40 |
| `max_hp_damage` | 0 | 辉针城 7 档 | 0.05（**未消费**） |
| `all_stat` | 0 | 中立 3 成员 | 0.60 |
| `seven` | [] | 所有 7 档阵营 | — |

## 2. 档位取值

`_bonus(tier, [3档, 4档, 6档, 7档])`，未达档返回 0。

| 阵营 | 字段 | 3 / 4 / 6 / 7 |
|---|---|---|
| 红魔乡 | crit_chance | 0.15 / 0.30 / 0.50 / 0.95 |
| 红魔乡 | crit_damage | 0.40 / 0.90 / 1.80 / 1.80 |
| 红魔乡 | crit_reset | 0 / 0 / 0 / 0.30 |
| 妖妖梦 | mp_regen | 5 / 12 / 25 / 25 |
| 永夜抄 | armor_shred | 0.25 / 0.45 / 0.70 / 0.70 |
| 永夜抄 | dot_mult | +0.5 / +1.2 / +2.5 / +2.5 |
| 风神录 | attack_mult | +0.25 / +0.55 / +1.20 / +1.20 |
| 风神录 | gold_per_wave | ≥3：+30 |
| 风神录 | damage_mult（7） | `gold / 1000` |
| 地灵殿 | attack_speed_mult | +0.30 / +0.70 / +1.50 / +1.50 |
| 地灵殿 7 | projectile_mult | ×3 |
| 星莲船 | damage_mult | +0.20 / +0.45 / +1.00 / +1.00 |
| 星莲船 7 | lightning_field | true |
| 神灵庙 | spell_per_cast | 0.03 / 0.06 / 0.12 / 0.12 |
| 神灵庙 | spell_max | 30 / 30 / 30 / 9999 |
| 辉针城 | boss_mult | +0.40 / +0.90 / +2.00 / +2.00 |
| 辉针城 7 | hp_shave / max_hp_damage | 0.40 / 0.05 |
| 绀珠传 | execute | 0.12 / 0.20 / 0.32 / 0.50 |
| 绀珠传 7 | boss_execute | 0.25 |

## 3. 消费点

| 结算 | 读取字段 |
|---|---|
| 普攻伤害 | `attack_mult`、`all_stat`、`crit_*`、`boss_mult`、`damage_mult`、`execute` |
| 攻速 | `attack_speed_mult`，以及 `barrier_until` 的 ×1.5 |
| 法术伤害 | 敌人 `mr`（当前数据为 0） |
| DOT | `dot_mult` |
| 技能施法 | `spell_per_cast`、`mp_regen` |
| 弹道数 | `projectile_mult` |
| 波末金币 | `gold_per_wave` |
| 7 羁绊周期 | `seven`、`lightning_field` |

## 4. 当前问题

1. **攻速无上限**：`global_speed` 直接乘 `attack_speed_mult`，地灵殿 6 档 +150% 后没有 3.5 次/秒的 clamp，配合 CD 缩减会爆帧。
2. **金币增伤无上限**：风神录 7 档 `damage_mult += gold/1000`，5000 金币即 +500%，越存越强；建议封顶 +150%。
3. **`boss_execute` ✅ v4.1 已接**：斩杀分支改为 Boss 只读 `boss_execute`（25%），普通怪读 `execute`，不再被 `not is_boss` 阻止。
4. **7 羁绊只结算雷场**：`_update_seven` 只在 `lightning_field` 为真时造成伤害；其余 8 个阵营的 7 档只是属性 + 特效，终极机制名存实亡。
5. **`projectile_mult` 除以弹数**：总伤害不变，只是视觉变多；若定位是“弹道倍增”，应改为每发独立伤害或明确写“仅视觉”。
6. **`max_hp_damage` 未消费**：辉针城 7 档写了 5% 粉碎伤害，代码里没有对应结算。

## 5. 修正建议

| 优先级 | 修改 | 预期 |
|---|---|---|
| P0 | `attack_speed_mult` 与最终攻速 clamp 到 3.5 | 防止后期帧率与 DPS 双爆炸 |
| P0 | `damage_mult` 的金币项封顶（建议 +150%） | 存钱流不再无限强 |
| P0 | 接 `boss_execute` 或删除字段 | 消除“文档有、代码无” |
| P1 | 9 个 7 档各接一个真实行为 | 终极羁绊值得追 |
| P1 | `projectile_mult` 语义二选一 | 避免“看起来强、实际不变” |
| P2 | `mr_shred` 给一个来源 | 目前字段永远是 0 |

## 6. 验收

- 红魔乡 7 档：暴击率显示 100% 但实际 clamp 65%，面板需写“上限 65%”。
- 地灵殿 6 档：攻速不超过 3.5 次/秒，帧率不下降。
- 风神录 7 档：金币 10000 时增伤不超过 +150%。
- 绀珠传 7 档：Boss 在 25% 血量被处决一次，且只一次。
