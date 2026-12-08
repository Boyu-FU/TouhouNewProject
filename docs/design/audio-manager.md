[← 返回总索引](../SPEC.md) · [v3.8 §1 保留约束](../design/optimization-v3.8.md)

# AudioManager · 背景音乐

> **引擎层新增模块。只做 BGM，不做命中/攻击/购买/施法音效（v3.8 保留约束）。**
> 位置：`src/audio/AudioManager.ts`

---

## 设计约束

- **只做背景音乐**（v3.8 明确：不做音效）
- 用户首次交互（点击/触摸）时**手势解锁**浏览器自动播放限制
- 静音失败**不能阻塞战斗**（catch 里静默）

---

## 三首循环 BGM

| 场景 | Key | 相对路径 |
|---|---|---|
| 菜单 | `menu` | `assets/audio/menu.mp3` |
| 战斗 | `battle` | `assets/audio/stage1.mp3` |
| Boss 波 | `boss` | `assets/audio/stage3boss.mp3` |

---

## API

```ts
gameAudio.unlock()            // 首次用户手势调用
gameAudio.playBgm(key, force?) // 切换/循环 BGM
gameAudio.setMuted(bool)
gameAudio.isMuted()
```

---

## 格式与兼容

- 当前只用 **Opus** 格式
- 生产需准备 **MP3 fallback** 以兼容 iOS Safari 旧版本（旧网页原型待办，尚未完成，保留追溯）
- 播放失败 catch 静默，不阻塞游戏
- **Godot 移植**：改用 Godot `AudioStreamPlayer`。实测 Godot 4.7 不导入 Opus；v4.1 已用 `scripts/convert_audio.py` 把三首 BGM 转为 MP3，`--verify` 断言三首均可被 Godot 加载。旧 `.opus` 原档保留作源。

---

## 待代码修订项

| 项 | 说明 |
|---|---|
| iOS 兼容 | 旧网页原型待办：生产前加 MP3 格式 fallback + 自动探测（未完成）；Godot 移植后改用 Godot AudioStream（.opus/.ogg），需重新验证 |
| 首手势触发点 | Layout 或 App 首次点击时调用 `unlock()` |
| 场景切换 | GameEngine 发 `onWaveStart` 事件时，UI 监听自动切 BGM |
