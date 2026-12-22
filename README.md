# 间奏 Interlude

一个可独立构建、MIT 许可的 DeepSeek Harness Web 客户端插件。聊天输入栏空闲时，冰湖逐渐结冻；短暂停留后，湖面出现手绘冬季小人场景。输入、按键或点击会融化画面并恢复普通输入。

本包是独立实现：冰面、人物、道具、场景编排、交互状态机和关闭按钮均由本仓库源码生成。构建产物不引用任何第三方运行时脚本、抓取代码或外部字体。

## 安装

要求 DSH `0.3.0-rc.4` 或兼容的后续版本。在 DSH Plugin Manager 中安装本仓库 Release 的 `.tgz`，或通过插件管理器从本地目录安装源码。安装后确认 bundle `dsh-interlude` 已启用。

源码开发：

```powershell
npm install --package-lock-only
npm test
npm run check
npm run build
```

`npm run build` 从 `src/` 生成单文件 `client.js`。`npm run check` 只校验产物是否最新，不改写文件。

## 使用

- 输入栏为空且空闲约 6 秒后开始结冰；结冰约 5.5 秒后进入冬季场景。
- 鼠标悬停在场景上会暂停并淡化；移开后恢复。
- 点击、普通按键、粘贴或输入法输入会在约 0.8 秒内融化场景。Tab 等修饰键只重置空闲计时。
- 右上角的关闭按钮隐藏场景；同一标签页内的隐藏状态通过 `sessionStorage` 保持。
- 场景包含冰钓、放风筝、冰球和滑冰四个冬季片段。

## 工作原理

- `cordis.patch.yml` 插入一个 DSH bundle 行。
- `package.json` 的 `dsh.client` 声明 Web 客户端和所需注入。
- `client.js` 向 `conversation.input.overlay` 注册一个 React 组件。
- `src/host.js` 只负责 DOM 事件、主题、尺寸和卸载清理。
- `src/controller.js` 管理空闲、结冰、冻结、悬停暂停、解冻和隐藏状态。
- `src/ice.js`、`src/sprites.js`、`src/scenes.js` 和 `src/palette.js` 用 Canvas 2D 程序化绘制冰面与人物。

## 与原版的差异

交互时序和输入栏行为参考已验证的冬季彩蛋。画面是独立程序化实现，不使用原版运行时、字体或图形资源；因此像素细节、折射滤镜和个别角色姿态不能保证与原版逐帧一致。已知差异见 `docs/DETAIL.md`。

## 卸载与回滚

在 DSH Plugin Manager 中移除 `dsh-interlude` bundle 即可。若从旧版冬季插件迁移，先停用旧包再启用本包，避免两个 overlay 同时挂载。本包会读取旧隐藏状态键 `ais_frozen_lake_dismissed` 以延续关闭状态，但不会写回该键。

## 许可

MIT。见 `LICENSE`。
