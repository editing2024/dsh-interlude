# 间奏 Interlude

在 DSH 聊天输入栏复刻 Google AI Studio 冬季小人彩蛋的插件。输入栏空闲后逐渐结冰，冰面出现钓鱼小人、帐篷与冬季道具；输入、按键或点击会在约 0.8 秒内融化场景；右上角按钮可隐藏，状态在同一标签页内保持。

## 版本 0.2.0

0.1.0 的简化手绘渲染与线上原版差距明显。0.2.0 把此前经过 0.2.8 实机与逐像素验证的完整渲染核心作为唯一构建来源 `src/parity-runtime.js`，恢复冰面、裂纹、折射、像素小人与道具的还原度。构建产物自包含，不请求外部资源。

## 安装

要求 DSH `0.3.0-rc.4` 或兼容版本。在插件管理器安装本仓库 Release 的 `.tgz`，并确认 bundle `dsh-interlude` 已启用。源码开发：

```powershell
npm install --package-lock-only
npm test
npm run check
npm run build
```

`npm run build` 从 `src/parity-runtime.js` 生成单文件 `client.js`；`npm run check` 校验产物是否最新。

## 使用

- 输入栏为空且空闲约 6 秒后开始结冰，约 5.5 秒后进入冬季场景。
- 鼠标悬停可暂停并淡化；移开后恢复。点击、普通按键、粘贴或输入法输入会融化场景。Tab 等修饰键只重置空闲计时。
- 右上角关闭按钮隐藏场景，通过 `sessionStorage` 保持；也读取旧键 `ais_frozen_lake_dismissed` 以延续隐藏状态。
- 场景包含冰钓、放风筝、冰球和滑冰四个冬季片段。

## 工作原理

- `cordis.patch.yml` 插入 bundle 行；`package.json` 声明 Web 客户端与注入。
- `client.js` 向 `conversation.input.overlay` 注册 React 组件，负责 DOM 事件、主题、尺寸和卸载清理。
- `src/parity-runtime.js` 是已验证的渲染核心及其状态机；历史独立模块保留在 `src/` 供对照，不参与构建。

## 与原版的差异

渲染核心对齐此前验证版本，16 组画布逐像素对照差异为 0。残余差异：关闭按钮提示为 CSS 复现而非 Angular Material 组件；浅色主题与折射滤镜未与线上原版逐帧对照。详见 `docs/DETAIL.md`。

## 卸载与回滚

在插件管理器移除 `dsh-interlude` bundle 即可。若从旧冬季插件迁移，先停用旧包，避免两个 overlay 同时挂载。

## 许可

MIT。见 `LICENSE`。
