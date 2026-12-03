[← 返回总索引](../SPEC.md) · [v3.8 §6 权威修订](../design/optimization-v3.8.md)

# CombatSystem · 羁绊数值映射

> **引擎层新增文件。把"羁绊快照"翻译成"全队战斗属性"的单一入口。**
> 位置：`src/engine/CombatSystem.ts`

---

## 职责

1. 接收 `SynergySnapshot` + 当前金币数量
2. 输出统一的 `CombatProfile` 对象
3. **所有战斗结算从 CombatProfile 取数值，不直接读 SynergySnapshot**

---

## CombatProfile 字段定义

| 字段 | 类型 | 说明 | 来源 |
|---|---|---|---|
| critChance | number | 暴击率（基础 0.05 + 羁绊） | 红魔乡 +5%~50% |
| critDamage | number | 暴击倍率（基础 0.5 + 羁绊） | 红魔乡 +40%~180% |
| critResetChance | number | 7羁绊暴击重置技能概率 | 红魔乡 7羁绊 0.30 |
| attackMult | number | 攻击系数 | 风神录 +25%~120% |
| attackSpeedMult | number | 攻速系数（**上限 3.5×**） | 地灵殿 +30%~150% |
| damageMult | number | 最终伤害系数 | 星莲船 +20%~100% + 风神录7羁绊 `gold/1000` |
| bossDamageMult | number | 对 Boss/精英伤害 | 辉针城 +40%~200% |
| executePct | number | 普通斩杀线 | 绀珠传 12%/20%/32%/**50%**（7羁绊） |
| bossExecutePct | number | Boss 专属斩杀线 | 绀珠传 7羁绊 0.25（普通斩杀不杀 Boss） |
| armorShred | number | 物理削减百分比 | 永夜抄 25%~70% |
| dotMult | number | DOT 伤害倍率 | 永夜抄 +50%~250% |
| mpRegen | number | 每秒回蓝 | 妖妖梦 +5/12/25 |
| spellStackPerCast | number | 每次施法叠攻系数 | 神灵庙 3%/6%/12% |
| maxSpellStacks | number | 叠攻上限（7羁绊 9999 无限） | 神灵庙 |
| projectileMult | number | 弹道倍增（7羁绊 ×3） | 地灵殿 7羁绊 |
| lightningField | boolean | 星莲船 7羁绊常驻雷击 | 布尔开关 |
| timeStopEvery / Duration | number | 蓬莱永夜时停周期/时长 | 永夜抄 7羁绊 6s 周期 / 3s 时长 |
| goldPerWave | number | 每波额外金币 | 风神录 ≥3 +30G/波 |
| hpShave | number | 7羁绊每波前削血比例 | 辉针城 7羁绊 0.4 |
| maxHpDamagePct | number | 附加最大生命粉碎伤害 | 辉针城 7羁绊 0.05 |
| allStatBonus | number | 中立 3 成员 60% 属性 | 中立羁绊 |
| sevenFactions | FactionId[] | 当前达成 7 羁绊的势力列表 | 引擎层广播 |

---

## bonus(tier, values) 取值表

每个势力的 tier 对应 values[0]=3档 / [1]=4档 / [2]=6档 / [3]=7档。未达成返回 0。

| 势力 | 字段 | [3档 / 4档 / 6档 / 7档] |
|---|---|---|
| 红魔乡 | critChance | [0.15, 0.30, 0.50, 0.95] |
| 红魔乡 | critDamage | [0.40, 0.90, 1.80, 1.80]（7档保持） |
| 红魔乡 | critResetChance | [0, 0, 0, **0.30**] |
| 妖妖梦 | mpRegen | [5, 12, 25, 25] |
| 永夜抄 | armorShred | [0.25, 0.45, 0.70, 0.70] |
| 永夜抄 | dotMult | [0.5, 1.2, 2.5, 2.5] |
| 风神录 | attackMult | [0.25, 0.55, 1.20, 1.20] |
| 风神录 | goldPerWave | ≥3档固定 +30G |
| 风神录 | damageMult 7档专属 | 每 1000G +10% 伤害（无上限） |
| 地灵殿 | attackSpeedMult | [0.30, 0.70, 1.50, 1.50] |
| 地灵殿 7档 | projectileMult | ×3（覆盖默认 ×1） |
| 星莲船 | damageMult | [0.20, 0.45, 1.00, 1.00] |
| 星莲船 7档 | lightningField | true |
| 神灵庙 | spellStackPerCast | [0.03, 0.06, 0.12, 0.12] |
| 神灵庙 | maxSpellStacks | [30, 30, 30, **9999**] |
| 辉针城 | bossDamageMult | [0.40, 0.90, 2.00, 2.00] |
| 辉针城 7档 | hpShave + maxHpDamagePct | 0.4 / 0.05 |
| 绀珠传 | executePct | [0.12, 0.20, 0.32, 0.50] |
| 绀珠传 7档 | bossExecutePct | 0.25 |

---

## 与当前实现的关系

- `CombatSystem.ts` 已在 `src/engine/` 实现（buildCombatProfile + isElite）
- **当前消费方缺失**：GameEngine 在每次攻击/技能结算时应调用 `buildCombatProfile(synergy, gold)` 取 CombatProfile
- CombatProfile 的上限 clamp（暴击上限 65%、攻速上限 3.5x）应在这里统一做

---

## 待代码修订项

| 位置 | 当前 | 目标 |
|---|---|---|
| GameEngine 结算循环 | 直接读 synergy 字段 | 每次循环前 `buildCombatProfile(synergy, gold)` 取 profile |
| buildCombatProfile | critChance/Damage 无上限 | 输出前 clamp(0, 0.65) / clamp(0, 2.5) |
| buildCombatProfile | attackSpeedMult 无上限 | clamp(0, 3.5) |
