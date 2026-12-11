# 素材来源与授权

本项目使用的幻想乡主题美术与音乐均来自开源东方同人游戏 **Taisei Project**，并按其授权要求保留署名。

- 项目主页：https://taisei-project.org/
- 源码与授权声明：https://github.com/taisei-project/taisei/blob/master/COPYING.txt
- 本项目只复制了下列静态素材，未复制其游戏代码。

## 音乐（CC BY 4.0）

原声音乐由 **Tuck V** 创作，授权协议 [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)。

| 本地文件 | 来源 |
|---|---|
| `audio/menu.opus` | `resources/00-taisei.pkgdir/bgm/menu.opus` |
| `audio/stage1.opus` | `resources/00-taisei.pkgdir/bgm/stage1.opus` |
| `audio/stage3boss.opus` | `resources/00-taisei.pkgdir/bgm/stage3boss.opus` |

作者频道：https://www.youtube.com/channel/UCaw73cuHLnFCSpjOtt_9pyg

## 角色立绘（CC BY 4.0）

对话立绘由 **afensorm** 绘制，授权协议 [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)。

| 本地文件 | 角色 | 来源 |
|---|---|---|
| `portraits/reimu.webp` | 博丽灵梦 | `atlas/portraits/dialog/reimu.webp` |
| `portraits/marisa.webp` | 雾雨魔理沙 | `atlas/portraits/dialog/marisa.webp` |
| `portraits/youmu.webp` | 魂魄妖梦 | `atlas/portraits/dialog/youmu.webp` |
| `portraits/cirno.webp` | 琪露诺 | `atlas/portraits/dialog/cirno.webp` |
| `portraits/hina.webp` | 键山雏（Hina Kagiyama） | `atlas/portraits/dialog/hina.webp` |

作者主页：https://afens.surge.sh · https://pixiv.me/afens

## 项目内生成的角色插画

- `portraits/generated/p01.webp` ~ `p80.webp`：为本项目补充的角色半身立绘，由图像生成模型按统一画风批量生成后裁切，非原作官方素材。
- `chibi/c01.webp` ~ `c32.webp`：场上单位使用的全身 Q 版小人，同样为本项目生成，带轻微 2.5D 明暗与透明背景。

生成素材仅用于本同人练习项目，未声称与 ZUN 或任何官方作品存在关联。

### 身份已核对、授权待确认的同人图

以下 4 张来自 [ACG图包网](https://www.acgtubao.com/tag/%E4%B8%9C%E6%96%B9project/) 的角色图包公开预览图。
站点页面标题保证角色身份，文件名保留 Pixiv 作品 ID 供追溯；但**站点未给出授权声明**，
原作者授权状态未确认，因此清单标记为 `unverified`，**不视为 CC BY，不用于正式分发**。

| 本地文件 | 角色 | Pixiv 作品 ID |
|---|---|---|
| `portraits/sakuya.webp` | 十六夜咲夜 | 69432547 |
| `portraits/sanae.webp` | 东风谷早苗 | 56884409 |
| `portraits/alice.webp` | 爱丽丝·玛格特罗依德 | 58024611 |
| `portraits/patchouli.webp` | 帕秋莉·诺蕾姬 | 62608869 |

如原作者主张权利，将立即移除并换回占位图。

### Danbooru 角色图（59 张）

`portraits/danbooru/*.webp` 共 59 张，来自 [Danbooru](https://danbooru.donmai.us/) 的角色标签检索，
按角色标签取 safe 级、单人优先的投稿，统一裁成 600×800 竖版。
`src/data/danbooruPortraits.ts` 逐条保留 Danbooru 帖子 ID 供追溯，并在取图时排除漫画、黑白、
明显成人化倾向的标签。这些是同人作品、版权归各自画师，清单标记 `unverified`，
**不视为 CC BY、不用于正式分发**；如原作者主张权利将立即移除。

后续又补入 5 个单位：小恶魔（koakuma）、妖精·连锁电弧（蓝色妖精）、大妖精·剧毒微风（绿色妖精）、
宫古芳香（jiangshi）、鬼人正邪（kijin_seija），帖子 ID 同样记录在映射表中。

最后 2 个原创泛用怪用相近概念示意图补齐：
`danbooru/n_mao_yu_tan_ling.webp`（圆毛球主体特写 → 毛玉，帖子 11515230）、
`danbooru/n_book_bomb.webp`（帕秋莉与魔法书 → 奥术轰炸，帖子 12737861）。
二者是概念示意、非专属角色立绘，同样标记 `unverified`。
至此 75 个单位全部使用外部图，无生成图占位。

### 身份核对说明

Taisei 的对话立绘共 11 个角色，其中部分为 Taisei 原创（如 Scuttle、Elly、Kurumi），
**不得贴给其他角色**。本项目仅采用身份可逐张核对的 5 个：灵梦、魔理沙、妖梦、琪露诺、
键山雏（Hina Kagiyama，绿发红裙与注连绳特征，见 Taisei Project/Characters）。
另有 68 个单位使用身份已核对、授权待确认的同人图（见上两节），
其余 2 个单位为待审核生成图，均不冒充 CC BY 素材。

## 背景纹理

来自 Taisei Project 仓库（MIT 许可的软件资源部分），用于界面氛围层：

- `bg/fractal_noise.webp` — `resources/00-taisei.pkgdir/gfx/fractal_noise.webp`

当前项目**仅使用背景音乐，不使用音效**。

Taisei Project 软件版权：Copyright (c) 2011-2026 Lukas Weber、Copyright (c) 2012-2026 Andrei Alexeyev。

## 说明

东方 Project 原作角色与设定版权归 ZUN 所有；本项目为非商业同人练习作品，使用同人素材时保留上述署名。
