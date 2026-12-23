# 间奏 Interlude

在 DSH 聊天输入栏复刻 Google AI Studio 冬季小人彩蛋的插件。输入栏空闲后逐渐结冰，冰面出现钓鱼小人、风筝、冰球与滑冰场景；输入、按键或点击会在约 0.8 秒内融化场景；右上角按钮可隐藏，状态在同一标签页内保持。

## 版本 0.3.1

0.3.1 修正 1:1 几何与时序：画布按真实卡片宽 + 56px 上延、冰面原生 132px 贴底、角色帧以 1220×232 设计空间右下角锚定并按原生 1:1 绘制；结冰的 5.5 秒内与原版一样推进角色时间；悬停淡化类立即跟随暂停状态；镜像场景只做一次水平翻转。五场景、明暗主题、结冰/融化与镜像均已用浏览器渲染核对。

## 版本 0.3.0

0.3.0 改为帧图集渲染路线：不内嵌原版运行时代码，也不内嵌 Google Symbols 字体（关闭图标改为 SVG 路径）。`assets/*.json` 保存五个场景按 30 fps 抽取的 WebP 帧页，`src/engine.js` 负责帧选择、镜像与合成，`src/controller.js` 负责交互时序，`src/host.js` 负责 DSH 客户端接线。

冰面与角色分两层 canvas：未悬停时两层均为不透明；悬停暂停时冰面淡化到 `0.22`、角色淡出到 `0`，与原版一致。各场景起始帧按原版「跳至首个可见姿态并回溯 0.35 秒」的规则预先对齐（`START_FRAME`）。

## 安装

要求 DSH `0.3.0-rc.4` 或兼容版本。在插件管理器安装本仓库 Release 的 `.tgz`，并确认 bundle `dsh-interlude` 已启用。源码开发：

```powershell
npm test
npm run check
npm run build
```

`npm run build` 从 `src/` 与 `assets/` 生成单文件 `client.js`；`npm run check` 校验产物是否最新。

## 使用

- 输入栏为空且空闲约 6 秒后开始结冰，约 5.5 秒后进入冬季场景。
- 鼠标悬停可暂停并淡化；移开后恢复。点击、普通按键、粘贴或输入法输入会融化场景。Tab 等修饰键只重置空闲计时。
- 右上角关闭按钮隐藏场景，通过 `sessionStorage` 保持；也读取旧键 `ais_frozen_lake_dismissed` 以延续隐藏状态。
- 场景包含冰钓、放风筝、冰球和滑冰四个冬季片段。

## 工作原理

- `cordis.patch.yml` 插入 bundle 行；`package.json` 声明 Web 客户端与注入。
- `client.js` 向 `conversation.input.overlay` 注册 React 组件，负责 DOM 事件、主题、尺寸和卸载清理。
- 每个场景 JSON 含 `x/y/w/h` 场景矩形与 `pages`（Base64 WebP，每页 5×6 帧）。`AtlasEngine` 预加载起始页及后续两页，按 `START_FRAME + floor(sceneTime * 30)` 循环选帧，避免起播停在全透明帧。

## 与原版的差异

- 折射滤镜以 CSS 模糊与饱和度近似，不是原版 SVG 位移滤镜。
- 悬浮提示为 CSS 复现，不是 Angular Material 的 `matTooltip`。
- 浅色主题令牌按原版取值，但未与线上原版逐帧实机截图。

## 卸载与回滚

在插件管理器移除 `dsh-interlude` bundle 即可。若从旧冬季插件迁移，先停用旧包，避免两个 overlay 同时挂载。

## 许可

插件自有源码以 MIT 发布，见 `LICENSE`。`assets/` 中的像素帧页与冰面/霜花纹理取自 Google AI Studio 冬季彩蛋画面，用于本地视觉复刻演示；其版权归原权利人，不包含在原版代码或字体的再分发范围内。
