# 间奏 Interlude · 实现细节

0.3.2 使用帧图集渲染：`src/engine.js` 的 `AtlasEngine` 管理 WebP 帧页加载、按 30 fps 选帧、场景轮换、镜像与冰面合成；`src/controller.js` 管理等待/结冰/冻结/融化状态与事件；`src/settings.js` 管理经校验并持久化到 `localStorage` 的开关与时长；`src/host.js` 负责 DSH React 客户端接线、防御式 composer 定位、输入/悬停事件、草稿 `MutationObserver` 与设置页。

## 验证

- `npm test`：控制器时序、输入判定、设置存储与发送后重新计时共 27 项，引擎帧选择与分层合成 9 项，构建产物一致性及第三方字体/运行时守卫全部通过。
- 原版 `player.js` 冻结态悬停语义：`ice-lake-canvas.is-dimmed{opacity:.22}`、`ice-actor-canvas.is-dimmed{opacity:0}`；候选以两层 canvas 对齐。
- 悬停仅使可见场景变暗并暂停场景时钟，不清除空闲定时器、不改变草稿、不触发融化；移出即恢复，计时继续。
- 仅在 composer 内可编辑元素打字时隐藏。空白、聚焦/失焦、切换标签页及系统配色/动画偏好不取消计时；发送由 Lexical 程序化清空草稿时不触发原生 `input`，改由 `MutationObserver` 在 `waiting` 阶段重新启动空闲计时，使「停止生成」按钮存在时场景仍会出现。
- 设置页通过 `settings.section` 注册，独立控制 `enabled`、`idleMs`（1000–60000，步长 500）、`freezeMs`（1000–15000，步长 500）；「重置为默认」恢复 6000/5500 并清除两个 `sessionStorage` 隐藏键。
- 图集起始帧按原版 `skip-in` 逻辑（首个可见姿态回溯 0.35 秒 = 11 帧）在 opacity > 0.35 阈值下量测：fish 0、hockey 4、kite 22、skate 2、skate2 1。

## 已知差异

- 折射滤镜尚未与线上原版在同一背景下逐像素对照。
- 悬浮提示为 CSS 复现，不是 Angular Material 的 `matTooltip`；浅色主题未逐帧实机截图。
- 图集帧页与冰面/霜花纹理的画面来源为 Google AI Studio 彩蛋，公开再分发权限未获原权利人确认。
