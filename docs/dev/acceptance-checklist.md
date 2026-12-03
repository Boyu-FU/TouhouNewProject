[← 返回总索引](../SPEC.md) · [v3.8 §9/§10 权威修订](../design/optimization-v3.8.md)

# 验收 Checklist

> **文档通过不代表程序通过。必须跑完以下清单才能宣称完成。**
>
> **[部分只对旧网页原型适用]** 本清单中的 `localStorage`、竖屏宽度、GitHub Pages 条目属于旧网页版。Godot 独立版的已完成/未完成项见 [`docs/README.md`](../README.md) 的「Godot 独立版实现状态」表。

---

## 可玩性（v3.8 §9）

- [ ] **首次教程**：首次进入显示 3 页 Modal，关闭后 localStorage 标记已见
- [ ] **禁用 localStorage**：手动禁用存储后仍能开始游戏（无崩溃）
- [ ] **四档手机宽度**：320px / 375px / 390px / 480px 竖屏分别测试
- [ ] **DPR**：1x / 2x
- [ ] **鼠标 + 触摸**：桌面端鼠标和移动端触摸操作均可
- [ ] **购买流程**：购买 → 满仓穿透合成 → 部署 → 详情 → 出售
- [ ] **买一锁全**：买 N-自机 → 弹窗 → 确认替换 / 放弃销毁
- [ ] **1x / 2x 倍速**：切换正确
- [ ] **暂停 / 后台返回**：暂停后 CPU 不跑逻辑；后台返回不崩
- [ ] **每个 Boss**：击败 / 震碎封印 / 结算正确
- [ ] **失败**：30 上限 / 走完全程触发 GameOver
- [ ] **50 波胜利**：全清后结算显示

## 构建与静态资源

- [ ] `npm run build` 零错误零警告
- [ ] `dist/` 体积 ≤ 500KB
- [ ] 所有资源 URL 相对路径（无 `/assets/...` 绝对根）
- [ ] 无跨域 API / 第三方鉴权请求

## 跨浏览器（v3.8 §10）

- [ ] Chrome（Windows/Mac）
- [ ] Edge（Windows）
- [ ] Firefox（Windows/Mac）
- [ ] **iOS Safari**（必须，音频手势兼容）
- [ ] 桌面 Chrome DevTools 设备模拟

## GitHub Pages 部署（v3.8 §10）

- [ ] **GitHub Actions upload dist/**（Vite 编译型项目必须上传构建后的 `dist/`；不能用 `main /root` 源码作 Pages 发布源）
- [ ] 根路径访问正常（`https://<user>.github.io/`）
- [ ] 仓库子路径访问正常（`https://<user>.github.io/<repo>/`）
- [ ] 刷新子路径不报 404
- [ ] HTTP 200 / 正确 MIME / 0 404 / 0 未捕获异常
- [ ] 音频用户手势后才能播放（iOS Safari）
- [ ] localStorage 按 origin 隔离（不同仓库独立）

> 新 Godot 独立项目不走 GitHub Pages：使用 `export/` 导出 Windows / Android 安装包发布。

## 性能

- [ ] Canvas 帧时间稳定 60 FPS（i5+ 桌面）
- [ ] 30 只怪 + 满屏弹道无卡顿
- [ ] 粒子上限遵守（180 高画质 / 90 低画质）
- [ ] 无内存泄漏（连续 10 局不崩）

## 技能覆盖

- [ ] 每个角色至少 1 个技能实际触发
- [ ] 7 羁绊每个势力达成后触发专属终极机制
- [ ] 商店保底机制验证（6 次未出 → 第 7 次保底）
- [ ] DOT 三通道独立结算（燃烧/毒/流血各取最高）
- [ ] 控制免疫帧生效（Boss 被冻 0.45s 后 3s 免疫）

---

## GitHub Pages 发布步骤（v3.8 §10）

1. Node/包管理器版本与 `package.json` engines 一致
2. 提交可复现 lock 文件（package-lock.json）
3. 独立执行：`npm install` → `npm run build` → `npm run preview` → 手工回归
4. 上传**构建后的 dist 内容**为 Pages artifact（不要上传 src）
5. Source 选择 GitHub Actions（Vite 编译型项目必须上传 `dist/`，不可用 `main /root` 源码作发布源）
6. **根路径和仓库子路径分别测试**（`./` base 适配两者，但需分别验证）
7. 无深层路由时无需 SPA 回退

**官方依据（2026-12-03 查阅）：**
- Vite 静态部署：https://vite.dev/guide/static-deploy.html
- GitHub Pages 自定义工作流：https://docs.github.com/zh/pages/using-custom-workflows-with-github-pages
