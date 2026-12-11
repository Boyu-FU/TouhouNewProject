# 素材来源与授权

本文件对应旧工程 `legacy_web/public/assets/CREDITS.md`，资源已迁入 Godot 项目的 `assets/` 目录。

## 音乐

| 文件 | 来源 | 授权 |
|---|---|---|
| `assets/audio/menu.opus` | Taisei Project / Tuck V | CC BY 4.0 |
| `assets/audio/stage1.opus` | Taisei Project / Tuck V | CC BY 4.0 |
| `assets/audio/stage3boss.opus` | Taisei Project / Tuck V | CC BY 4.0 |

项目仅使用背景音乐，不使用音效。

## 角色立绘

| 路径 | 内容 | 来源 / 授权 |
|---|---|---|
| `assets/art/portraits/{reimu,marisa,youmu,cirno,hina}.webp` | 5 张身份已核对的角色立绘（灵梦 / 魔理沙 / 妖梦 / 琪露诺 / 键山雏） | Taisei Project，CC BY 4.0，作者 afensorm |
| `assets/art/portraits/{sakuya,sanae,alice,patchouli}.webp` | 4 张身份已核对的同人图（咲夜 / 早苗 / 爱丽丝 / 帕秋莉） | ACG图包网公开预览图，Pixiv ID 见下，**授权未确认** |
| `assets/art/portraits/generated/p01.webp` – `p80.webp` | 80 张逐角色生成半身图 | 项目生成，非官方素材，多数标记 `status: pending`，待人工身份审核 |
| `assets/art/chibi/c01.webp` – `c32.webp` | 32 张 Q 版小人 | 项目生成，非官方素材；当前作为备用素材保留 |
| `assets/art/_source/*.png` | 原始 4×4 拼版图集 | 项目生成；`.gdignore` 排除导入，不进入游戏包 |

立绘与角色的对应关系保存在 `data/game_data.json` 的 `portraits` 字段中，一对一分配，不取模复用。

身份核对说明：Taisei 对话立绘共 11 个角色，其中 Scuttle、Elly、Kurumi 等为 Taisei 原创，
不得贴给其他东方角色。本项目只采用身份可逐张核对的 5 个（含键山雏 Hina Kagiyama，
绿发红裙与注连绳特征，见 Taisei Project/Characters）。

### 身份已核对、授权待确认的同人图

以下来自 [ACG图包网](https://www.acgtubao.com/tag/%E4%B8%9C%E6%96%B9project/) 的角色图包公开预览图。
页面标题保证角色身份，文件名保留 Pixiv 作品 ID 供追溯；但**站点未给出授权声明**，
因此清单标记 `status: unverified`，**不视为 CC BY、不用于正式分发**。

| 文件 | 角色 | Pixiv 作品 ID |
|---|---|---|
| `portraits/sakuya.webp` | 十六夜咲夜 | 69432547 |
| `portraits/sanae.webp` | 东风谷早苗 | 56884409 |
| `portraits/alice.webp` | 爱丽丝·玛格特罗依德 | 58024611 |
| `portraits/patchouli.webp` | 帕秋莉·诺蕾姬 | 62608869 |

如原作者主张权利，将立即移除并换回占位图。其余 66 个单位仍用生成图占位（`pending`）。

## 背景

| 文件 | 来源 | 授权 |
|---|---|---|
| `assets/art/bg/fractal_noise.webp` | Taisei Project | MIT |
| `assets/art/key_visual.webp` | 项目生成（Gemini），由原始 JPG 转 WebP | 项目素材，非官方 |

## 字体

| 文件 | 来源 | 授权 |
|---|---|---|
| `assets/fonts/NotoSansSC-VF.ttf` | Noto Sans SC（Google / Adobe） | SIL Open Font License 1.1 |

## 其他

战场背景、阵眼、弹道、八类特效与角色/敌人剪影由 `src/art/BattleView.gd` 使用 Godot Canvas API 程序化绘制，无外部素材依赖。

东方 Project 原作角色与设定版权归 ZUN 所有。本项目为非商业同人练习作品。
