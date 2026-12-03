# 幻想乡循环圈 · Godot 独立版

环形跑道 + 自走棋商店 + 3×3 阵眼的东方主题塔防。本项目是从旧网页原型（Vite + React + TypeScript）迁移而来的 **Godot 4 独立游戏**，目标平台为 **Windows 桌面** 与 **Android 手机（横屏）**。

- 引擎：Godot 4.7.2 stable（GDScript，GL Compatibility 渲染）
- 逻辑基线：`docs/design/optimization-v3.8.md`（v3.8 已取消全队 +22% 共鸣）
- 旧网页工程：`legacy_web/`（**已被 .gitignore 忽略**，仅作参考，不参与构建）

## 运行

1. 用 Godot 4.7.2 打开根目录的 `project.godot`。
2. 直接按 `F5` 运行主场景 `scenes/Main.tscn`；首次启动会显示 3 页玩法引导。
3. 命令行无头验证：

```powershell
.\Godot_v4.7.2-stable_win64_console.exe --headless --path . --quit-after 120
```

调试用参数：`--skip-tutorial` 跳过引导，便于自动化截图/测试。

## 操作

| 操作 | 方式 |
|---|---|
| 买卡 | 点击右侧商店卡片 |
| 部署 | 点击背包卡片选中，再点击战场阵眼 |
| 三合一 | 三张同名同星 R/SR 自动合成升星 |
| 叠层 | N 杂卡同名自动叠层，上限 10 层 |
| 详情 | 点击已部署单位，可切换索敌优先级（最前/最强/残血）与大招自动/保留 |
| 封印 | 点击四角阵眼花费金币解封，或等待每 10 波 Boss 震碎 |
| 波次 | 默认 4 秒倒计时自动开波，也可点「立即开波」 |
| 快捷键 | `空格` 暂停、`Enter` 开波、`1/2` 切换倍速、`Esc` 关闭弹窗 |

## 导出

`export_presets.cfg` 已提供两套预设：

- **Windows Desktop**：输出 `export/windows/THTD.exe`。安装 Godot Windows 导出模板后，在「项目 → 导出」中选择该预设即可。
- **Android**：输出 `export/android/THTD.apk`，默认横屏（`screen/orientation=1`）、沉浸模式。需要 Android SDK / JDK 与 Godot Android 导出模板；正式发布需配置签名密钥。

导出时会排除 `assets/art/_source/`（原始 4×4 拼版大图，不进首屏包）。

## 目录

```text
project.godot            项目配置（autoload: GameData）
export_presets.cfg       Windows / Android 导出预设
data/game_data.json      由旧工程 TS 数据表导出的 75 单位 / 50 波 / 13 敌人 / 羁绊 / 立绘清单
src/core/GameData.gd     数据读取、跑道与网格几何、配色
src/core/GameEngine.gd   纯逻辑引擎：经济、商店、背包、羁绊、战斗、技能、波次
src/art/BattleView.gd    战场绘制：夜空/跑道/装饰/阵眼/角色/敌人/弹道/八类特效
src/ui/GameUI.gd         全屏 UI：顶栏/商店/背包/羁绊/弹窗/触摸热区
src/Main.gd              装配入口、BGM 切换、快捷键
assets/art/              立绘（4 张 CC BY + 80 张生成图）、Q 版小人、背景纹理
assets/audio/            三首循环 BGM（Opus）
assets/fonts/            Noto Sans SC（SIL OFL），保证中文与 Android 端一致渲染
legacy_web/              旧网页原型（Git 忽略，仅供参考）
docs/                    设计规格与机制文档（含 v3.8 基线）
```

数据来源：旧工程数据表通过 `legacy_web/scripts/export-godot-data.ts` + rolldown 导出为 `data/game_data.json`，避免手工转写导致数值偏差。若要同步旧工程数值，可在根目录执行：

```powershell
./node_modules/.bin/rolldown.cmd legacy_web/scripts/export-godot-data.ts --platform node --format esm --file .tmp/export.mjs
node .tmp/export.mjs data/game_data.json
```

## 美术与音频资源

新项目直接复用了旧工程的全部 121 张 WebP 立绘/Q 版/背景图与 3 首 BGM，并做了以下强化：

1. 按 `portraits.ts` 清单一对一挂载本人立绘，修正资源路径到 `assets/art/`，商店/背包/详情/战场小像均显示本人素材。
2. 战场角色与敌人采用「程序化剪影 + 本人立绘小像」组合：不同势力有独立轮廓（巫女帽、妖精翅膀、鬼角、岩石六边形、雪晶等），Boss 有光环与王冠。
3. 八类特效语法（射击/贯穿/冰控/三色 DOT/召唤/支援/斩杀/大招）与高低画质预算由 `BattleView.gd` 统一绘制。
4. 原始 4×4 拼版图集保留在 `assets/art/_source/`，以 `.gdignore` 排除导入，供后续切图与审核。
5. 打包开源中文字体，避免 Windows/Android 中文缺字。

> 注意：Godot 4 内置解码器支持 Ogg Vorbis / MP3 / WAV，不支持 Opus。旧工程 BGM 以 `.opus` 原档保留在 `assets/audio/`；若需要播放，请先用 ffmpeg 转成 `.ogg` 或 `.mp3`，并把 `src/Main.gd` 中 `_load_audio()` 的路径后缀同步修改。未转换时游戏静音运行，不影响玩法。

素材来源与授权见 [`assets/CREDITS.md`](./assets/CREDITS.md)。东方 Project 原作版权归 ZUN；本项目为非商业同人练习。

## 验证

```powershell
# 项目解析 / 运行（无错误无警告）
.\Godot_v4.7.2-stable_win64_console.exe --headless --path . --quit-after 120

# 逐脚本语法检查
.\Godot_v4.7.2-stable_win64_console.exe --headless --path . --check-only --script src/core/GameEngine.gd
.\Godot_v4.7.2-stable_win64_console.exe --headless --path . --check-only --script src/art/BattleView.gd
.\Godot_v4.7.2-stable_win64_console.exe --headless --path . --check-only --script src/ui/GameUI.gd

# 画面抽查（生成 PNG 帧到 .tmp/）
.\Godot_v4.7.2-stable_win64_console.exe --path . --skip-tutorial --write-movie .tmp/shot.png --quit-after 60 --fixed-fps 20
```
