# 发布与回滚指南

1. 确认 `package.json` 的版本、名称 `dsh-interlude` 和许可 MIT。
2. 在干净目录运行 `npm install --package-lock-only`、`npm test`、`npm run check`。
3. 运行 `npm pack --dry-run --json` 检查文件清单，再运行 `npm pack` 生成 tgz。
4. 在隔离 DSH 安装该 tgz；验证新会话、插件启用、输入栏空闲触发、输入退出、关闭持久化、主题和卸载。迁移场景需先停用旧包。
5. 记录 tgz 的 SHA-256，创建同名版本标签与 GitHub Release，上传同一 tgz。
6. 从公开 Release 下载 tgz，比较 SHA-256，再在干净环境重装并复验。
7. 若发布失败，保留本地 tgz，不要覆盖已有 Release；修复后使用新版本或明确记录的修订标签。
8. 若安装后宿主异常，在 Plugin Manager 移除 `dsh-interlude`，恢复旧 bundle 行与启用状态；再新建会话验证。

本仓库不需要 npm 账号发布。GitHub 发布只使用本机已有 git/gh 凭据；没有凭据时只完成本地交付并列出需要用户完成的一步。
