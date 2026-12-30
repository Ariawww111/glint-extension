# Glint（拾光）

随手记录 AI 对话中的灵感，并在 Chrome 浏览器侧边栏集中回看。

## 常用命令

> 注：在 Windows PowerShell 中如遇脚本执行策略限制，请使用 `npm.cmd` / `npx.cmd`。

```powershell
npm.cmd install       # 安装依赖
npm.cmd run dev       # 启动开发模式
npm.cmd run build     # 构建扩展（输出到 .output/chrome-mv3）
npm.cmd run zip       # 构建并打包 zip（输出到 .output/glint-*-chrome.zip）
npm.cmd run compile   # TypeScript 类型检查
npm.cmd test          # 运行单元测试与组件测试（Vitest）
npm.cmd run test:e2e  # 构建并运行端到端测试（Playwright）
```

## 在 Chrome 中加载使用

1. 运行 `npm.cmd run build` 生成 `.output/chrome-mv3`。
2. 在 Chrome 地址栏打开 `chrome://extensions`。
3. 开启右上角的**开发者模式**。
4. 点击**加载已解压的扩展程序**，选择项目下的 `.output/chrome-mv3` 目录。
5. 点击浏览器工具栏的 Glint 图标，即可打开侧边栏；如需修改默认快捷键（`Ctrl+Shift+Y`），请前往 `chrome://extensions/shortcuts`。

## 真实 Gemini 页面手动验收清单

- [ ] 在 `gemini.google.com` 对话中选中一段回复，选区右下方出现 `💡 记录` 悬浮按钮，点击后弹出 `"已记录"` 提示。
- [ ] 选中一段回复后按 `Ctrl+Shift+Y`（或右键 → `记录到 Glint`），弹出 `"已记录"` 提示。
- [ ] 点击工具栏 Glint 图标打开侧边栏，新记录实时出现在列表顶部，平台徽章显示 `Gemini`。
- [ ] 对长文本卡片测试“展开 / 收起”；点击“跳转”能回到原对话标签页；点击“复制”可复制原文。
- [ ] 点击“删除”后卡片消失并出现 5 秒“撤销”条，点击“撤销”可恢复记录。
- [ ] 点击“编辑”添加备注与标签后，使用顶部搜索框、平台筛选与标签筛选能准确过滤。
- [ ] 点击“导出 Markdown”，成功下载 `glint-export-YYYYMMDD.md` 且内容完整。
- [ ] 点击顶部“AI 设置”，选择服务商（DeepSeek / OpenAI / Gemini / Kimi 或自定义兼容接口）并填入 API Key 保存。
- [ ] 点击单条卡片上的 `✨ AI 整理`，自动生成一句核心观点写入备注，并推荐 1–3 个标签。
- [ ] 点击顶部 `✨ AI 总结`，对当前筛选（或全部）灵感生成结构化主题综述，支持复制与导出 `glint-ai-summary-YYYYMMDD.md`。
