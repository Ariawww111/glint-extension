# Glint（拾光）

随手记录 AI 对话中的灵感，并在浏览器侧边栏集中回看。

## 常用命令

> 注：在 Windows PowerShell 中如遇脚本执行策略限制，请使用 `npm.cmd` / `npx.cmd`。

```powershell
npm.cmd install       # 安装依赖
npm.cmd run dev       # 启动开发模式
npm.cmd run build     # 构建扩展（输出到 .output/chrome-mv3）
npm.cmd test          # 运行单元测试与组件测试（Vitest）
npm.cmd run test:e2e  # 构建并运行端到端测试（Playwright）
```

## 在 Chrome 中加载试用

1. 运行 `npm.cmd run build` 生成 `.output/chrome-mv3`。
2. 在 Chrome 地址栏打开 `chrome://extensions`。
3. 开启右上角的**开发者模式**。
4. 点击**加载已解压的扩展程序**，选择项目下的 `.output/chrome-mv3` 目录。
5. 点击浏览器工具栏的 Glint 图标，即可打开侧边栏。
