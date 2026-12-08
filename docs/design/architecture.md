[返回总索引](../SPEC.md) · [技能框架](./skill-framework.md)

# Godot 架构（v4.0）

> 当前实现：Godot 4.7.2，GL Compatibility，1280×720 设计分辨率，480×360 逻辑世界。
> 旧网页架构见 `web-design` 分支，不在本文范围。

## 1. 场景树

```
Main.tscn (Node2D, src/Main.gd)
├── GameEngine      (Node, 纯逻辑，运行时 new)
├── BattleView      (Node2D, 战场绘制，运行时 new)
├── BGM             (AudioStreamPlayer)
└── UILayer         (CanvasLayer)
    └── GameUI      (Control, 全屏自绘 + 热区命中)
```

自动加载（`project.godot`）：

| 名称 | 脚本 | 职责 |
|---|---|---|
| `GameData` | `src/core/GameData.gd` | 读 `data/game_data.json`，提供单位/敌人/波次/路径/颜色查询 |
| `Settings` | `src/core/Settings.gd` | 分辨率、窗口模式、语言、音乐、教程标记，写 `user://settings.cfg` |

`Main.gd` 不持有游戏规则，只做装配：`new` 三个节点、连线信号、切 BGM、转发键盘快捷键（空格暂停、回车开波、Esc 关弹窗）。

## 2. 数据流

```
data/game_data.json
        │  FileAccess + JSON.parse_string
        ▼
GameData (只读字典/数组)
        │  unit() / enemy_cfg() / wave_config() / track_pos() / grid_center()
        ▼
GameEngine (Dictionary 状态，信号驱动)
        │  changed / toast / banner / game_over / core_replace_requested
        ├──────────────► BattleView._draw()   每帧读 engine 状态
        └──────────────► GameUI._draw()       每帧读 engine 状态 + 画热区
```

要点：

- 引擎状态全部是 `Dictionary`/`Array`，没有自定义 Resource 类；因此**字段名就是契约**，改字段必须同步文档与所有读取点。
- 表现层只读，不反向修改引擎；交互统一走 `GameEngine` 的公开方法（`deploy`、`buy_card`、`refresh_shop` 等）。
- 每帧 `queue_redraw()` 全量重绘，没有节点级缓存；当前规模可接受，扩容前需评估。

## 3. 主循环顺序

`Main._process` → `GameEngine.tick(dt)`：

1. `time_stop` 计时（仅横幅与特效）
2. `_update_spawning`：按 `spawn_queue` 出怪，超过 30 只判负
3. `_update_enemies`：DOT 结算 → 免疫/眩晕 → 减速到期 → 沿路径推进 → 漏怪判负
4. `_update_towers`：冷却 → 索敌 → 暴击/斩杀 → 发射弹体 → `_apply_skills(attack)` → 回蓝
5. `_update_summons`：环绕主人、自动索敌
6. `_update_projectiles`：追踪、命中、溅射、穿透
7. `_update_auto_skills`：`auto` / `ultimate`
8. `_update_seven`：7 羁绊周期效果
9. `_update_vfx`：生命周期
10. `_check_wave_end`：结算金币、重置刷新费、Boss 震碎封印、胜利判定
11. 自动开波倒计时（**现实时间**，不乘倍速）

顺序不能随意换：DOT 必须在移动前结算，否则本帧死亡敌人仍会前进；`_check_wave_end` 必须在所有伤害之后，否则清场判定早一帧。

## 4. 坐标系与缩放

| 概念 | 数值 | 说明 |
|---|---|---|
| 逻辑世界 | 480×360 | 所有射程、速度、半径、路径长度都用它 |
| 战场矩形 | `RECT(24, 80, 800, 600)` | 1280×720 设计坐标 |
| 世界→战场 | `SCALE = 800/480 ≈ 1.667` | `to_screen()` / `to_world()` |
| 设计→视口 | `viewport / 1280×720` | `_view_scale()`，`canvas_items` + `expand` |
| 路径长度 | 1478.4 | `1.76 × (480+360)`，速度换算用 |

点击链路：`InputEvent` → `GameUI._local_pos()`（除以视图缩放）→ `BattleView.cell_at()`（再 `to_world`）→ 32 世界单位命中半径。

**不要**把射程写成屏幕像素，也不要在 `BattleView` 里直接改引擎坐标。

## 5. 绘制分层

`BattleView._draw()` 固定顺序：

```
背景天空 → 草地浮岛 → 跑道 → 装饰 → 阵眼 → 敌人 → 召唤物 → 塔 → 弹道 → 特效 → 遮罩
```

- 塔与敌人都用“足底锚点 + 向上绘制”，因此**不需要 y-sort** 也能大致正确；若要严格前后遮挡，应拆成 `YSort` 容器或按 `pos.y` 排序后绘制。
- 单位目前是程序化小人 + 22×24 立绘小像 + 稀有度方框；这是**临时表现**，不是最终美术。
- 特效全部走 `engine.vfx` 数组，`_draw_vfx` 用 `match kind` 分支，上限 220 条、固定 0.55s。扩展方式见 `vfx-catalog.md`。

## 6. UI 与输入

- `GameUI` 是单个 `Control`，全部 `_draw()` 自绘；每次绘制时把可点击区域追加到 `hot` 数组，`_gui_input` 用 `_local_pos` 命中。
- 优点：没有几十个节点，改布局只改一处；缺点：无焦点、无无障碍、文本排版要手写换行（`_wrapped`）。
- 弹窗用 `modal` 字符串状态机：`tutorial` / `replace` / `gameover` / `global_settings` / `game_settings`。
- 当前**只有鼠标/触摸点击**，没有手柄与键盘导航；横屏手机需检查 16:9 之外的 20:9 安全区。

## 7. 设置与存档

- `Settings`：分辨率 5 档、窗口/全屏/最大化、音乐开关与音量、教程已读。写 `user://settings.cfg`（`ConfigFile`）。
- **本局进度没有存档**：阵容、金币、波次、保底计数都在内存，退出即丢。要做“继续游戏”，需新增 `user://run.save` 并把 `GameEngine` 的可序列化字段集中到一个 `to_dict()/from_dict()`。
- 不要直接序列化整个 `Dictionary`：`cfg` 是只读配置引用，恢复时应按 `id` 重新查表，避免配置升级后旧存档带旧数值。

## 8. 音频

- `Main.gd` 用 `AudioStreamPlayer` 循环 BGM，按波次切 `menu/stage1/stage3boss`。
- 资源仍是 `.opus`，Godot 4 不导入 → `ResourceLoader.exists()` 失败 → 当前实际静音。转 `.ogg`/`.mp3` 后改三处路径即可。
- 音量：`linear_to_db(volume × 0.25)`，静音用 `-60dB`；建议改为独立 Audio Bus，避免每帧重复计算。

## 9. 当前架构风险

| 风险 | 位置 | 影响 |
|---|---|---|
| 技能效果集中在 `_apply_effect` 的 `match` | `GameEngine.gd` | 新增机制要改核心文件，易回归 |
| `attack_enhance` 打的是“另一个敌人” | 同上 | 84 个技能名不副实 |
| 所有 `auto` 共用一个 `auto_cd` | `_update_auto_skills` | 多自动技能同帧齐发、冷却不可配 |
| `percent_hp` 无上限、Boss 不豁免 | `_apply_effect` | 后期 Boss 可被百分比删血 |
| `buff` 永久叠 `bonus_atk` 无上限 | 同上 | 辅助角色可无限养大哥 |
| `projectile_mult` 伤害除以弹数 | `_fire_projectile` | 地灵殿 7 羁绊只是视觉变多 |
| 7 羁绊只有雷场真正结算 | `_update_seven` | 其余 8 个终极机制名存实亡 |
| 立绘按 `id` 查 manifest，71 张 pending | `GameData.portrait_path` | 角色辨识度不足 |

修复顺序与验收见 `dev/milestones.md`；技能层改造方案见 `skill-framework.md`。
