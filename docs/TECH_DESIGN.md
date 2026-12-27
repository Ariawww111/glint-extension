# Glint（拾光）— 技术方案

> 版本：v0.1 ｜ 状态：草案 ｜ 日期：2026-12-27 ｜ 对应 PRD：[PRD.md](./PRD.md) v0.2

## 1. 范围
本文覆盖 MVP（Chrome 扩展）的技术实现，并为 V1.1 桌面端预留扩展点。V1.1 / V2 只给方向，不做详细设计。

## 2. 技术栈
| 层面 | 选型 | 说明 |
|---|---|---|
| 扩展框架 | WXT（基于 Vite），Manifest V3 | 热更新、自动生成 manifest，原生支持 Side Panel / Content Script UI |
| 语言 | TypeScript（strict） | |
| UI | React 18 + Tailwind CSS | 侧边栏与悬浮按钮 |
| 样式隔离 | Shadow DOM（WXT `createShadowRootUi`） | 悬浮按钮、toast 不受宿主页面 CSS 影响 |
| 存储 | IndexedDB + Dexie.js 4 | 支持索引与排序；用 `liveQuery` 实现跨上下文实时刷新 |
| ID | `crypto.randomUUID()` | 为将来合并/同步做准备 |
| 单元/组件测试 | Vitest + fake-indexeddb + React Testing Library（jsdom） | |
| 端到端测试 | Playwright（Chromium，`--load-extension` 加载构建产物） | |
| 包管理 | npm | |

## 3. 整体架构
```mermaid
flowchart LR
  subgraph Page["网页（Gemini 等）"]
    CS["Content Script<br/>选区监听 / 悬浮按钮 / toast"]
  end
  subgraph Ext["扩展上下文（chrome-extension:// 源）"]
    BG["Background Service Worker<br/>命令 / 右键菜单 / 保存"]
    SP["Side Panel（React）<br/>列表 / 搜索 / 编辑"]
    REPO["GlintRepository<br/>（Dexie 实现）"]
    DB[("IndexedDB")]
  end
  CS -- "runtime.sendMessage: SAVE" --> BG
  BG -- "tabs.sendMessage: GET_SELECTION / SAVED" --> CS
  BG --> REPO
  SP --> REPO
  REPO --> DB
```

关键约束：Content Script 运行在网页的源下，访问不到扩展的 IndexedDB，所以**所有写入都经由 Background 完成**。Side Panel 与 Background 同属扩展源，可以直接通过 Repository 读写同一个库，并通过 Dexie `liveQuery` 自动感知新增数据。

## 4. 目录结构（规划）
项目直接位于仓库根目录。
```
（仓库根目录）
├─ entrypoints/
│  ├─ background.ts          # 命令、右键菜单、消息路由
│  ├─ content/index.tsx      # 选区监听、悬浮按钮、toast
│  └─ sidepanel/             # index.html + main.tsx + App.tsx
├─ src/
│  ├─ core/
│  │  ├─ types.ts            # Glint 等类型
│  │  ├─ platform.ts         # 域名 → 平台识别
│  │  ├─ capture.ts          # 文本规范化、校验、去重逻辑
│  │  └─ markdown.ts         # 导出 Markdown
│  ├─ storage/
│  │  ├─ repository.ts       # GlintRepository 接口
│  │  └─ dexieRepository.ts  # Dexie 实现
│  ├─ messaging.ts           # 消息类型定义与封装
│  └─ ui/                    # 共享 React 组件
├─ tests/
│  ├─ unit/                  # Vitest
│  └─ e2e/                   # Playwright + 本地测试页面 fixtures
└─ wxt.config.ts
```
（`src/core` 不依赖任何浏览器 API，保证可单测，并可在 V1.1 桌面端复用。）

## 5. 数据模型
```ts
type Platform = 'gemini' | 'chatgpt' | 'claude' | 'other';

interface Glint {
  id: string;            // UUID v4
  text: string;          // 选中原文（保留换行，去除首尾空白）
  note: string;          // 备注，默认 ''
  tags: string[];        // 标签，默认 []
  source: {
    url: string;
    title: string;
    platform: Platform;
  };
  createdAt: number;     // ms 时间戳
  updatedAt: number;
  deletedAt: number | null; // 软删除：支持"撤销"，也为将来同步保留删除标记
}
```
Dexie schema（v1）：`glints: 'id, createdAt, updatedAt, deletedAt, source.platform, *tags'`

平台识别（`platform.ts`）：`gemini.google.com` → gemini；`chatgpt.com`、`chat.openai.com` → chatgpt；`claude.ai` → claude；其余 → other。

## 6. Repository 接口
UI 与 Background 只依赖接口，不直接调用 Dexie。V1.1 可以替换为同步实现或 Native Messaging 实现。
```ts
interface ListQuery {
  text?: string;        // 子串匹配 text + note，忽略大小写
  platform?: Platform;
  tag?: string;
  limit?: number;       // 默认 50
  offset?: number;
}

interface GlintRepository {
  add(input: { text: string; source: Glint['source'] }): Promise<Glint>;
  get(id: string): Promise<Glint | undefined>;
  list(q?: ListQuery): Promise<Glint[]>;              // 排除已软删除的记录，createdAt 倒序
  update(id: string, patch: Partial<Pick<Glint, 'note' | 'tags'>>): Promise<Glint>;
  remove(id: string): Promise<void>;                  // 软删除
  restore(id: string): Promise<void>;                 // 撤销删除
  all(): Promise<Glint[]>;                            // 导出用
  purgeDeleted(olderThanMs: number): Promise<number>; // 物理清理软删除记录
}
```
已软删除超过 30 天的记录在启动时物理清理（MVP 可选）。`DexieGlintRepository` 构造函数支持注入 `dbName`、`now`、`newId`，便于测试。

## 7. 核心流程

### 7.1 悬浮按钮保存
1. Content Script 监听 `mouseup` / `keyup`，读取 `window.getSelection()`
2. 选区非空（规范化后长度 ≥ 1）时，在选区矩形右下方显示"💡 记录"按钮（Shadow DOM 内）；选区消失或滚动时隐藏
3. 点击后发送 `{type:'SAVE', text, url, title}` 给 Background
4. Background 执行去重 → `repo.add` → 返回结果 → Content Script 显示 toast"已记录"（1.5s）

注意：按钮的 `mousedown` 中要 `preventDefault()`，防止点击时清除选区。

### 7.2 快捷键保存（`Ctrl+Shift+Y`）
manifest `commands`：`save-selection`，`suggested_key: { default: "Ctrl+Shift+Y", mac: "Command+Shift+Y" }`。
Background 收到命令 → 向当前标签页发送 `GET_SELECTION` → Content Script 返回选中文字 → 后续同 7.1 第 4 步。

### 7.3 右键菜单
`contextMenus.create({ id:'save-selection', title:'记录到 Glint', contexts:['selection'] })`。
点击后优先向 Content Script 请求选区（保留换行）；若失败（如页面无法注入），回退到 `info.selectionText`。

### 7.4 去重
`capture.ts` 提供纯函数 `isDuplicate(last, next, now)`：同一 URL、规范化后文本相同、间隔 < 3000ms 时视为重复。Background 在内存中记录最近一次保存的信息；重复时不写库，toast 仍显示"已记录"。

### 7.5 侧边栏
- `chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true })`：点击扩展图标即打开侧边栏
- 列表用 `liveQuery` 订阅，每页 50 条，滚动到底部时加载更多（无需虚拟列表即可支撑 5000+ 条数据）
- 卡片：原文默认折叠为 6 行（可展开）、平台图标、相对时间；操作包括跳转（`tabs.create`/激活已有标签页）、复制、删除（带 5 秒"撤销"提示）
- P1：备注/标签行内编辑；顶部搜索框（输入防抖 200ms）+ 平台/标签筛选；导出按钮

### 7.6 导出 Markdown（P1）
`markdown.ts` 纯函数，每条记录输出为：
```
> 原文（多行时逐行加 "> "）

- 来源：[页面标题](url) · Gemini · 2026-12-27 00:20
- 标签：#a #b
- 备注：……
---
```
通过 `Blob` + `<a download>` 下载，文件名为 `glint-export-YYYYMMDD.md`。

## 8. 权限（manifest）
- `sidePanel`、`contextMenus`、`unlimitedStorage`
- Content Script 匹配 `http://*/*`、`https://*/*`（悬浮按钮全站可用）
- 不申请 `tabs` 以外的敏感权限；不发起任何网络请求

## 9. 测试策略
| 层 | 工具 | 覆盖 |
|---|---|---|
| 纯逻辑 | Vitest | platform、capture（规范化/去重）、markdown |
| 存储 | Vitest + fake-indexeddb | Repository 增删改查、软删除/恢复、筛选、排序、分页 |
| 组件 | Vitest + RTL | 卡片渲染、折叠、删除撤销、搜索框 |
| 端到端 | Playwright | 加载扩展 → 打开本地 fixture 页 → 选中文字 → 点击悬浮按钮 / 按快捷键 → 在侧边栏页面（`chrome-extension://<id>/sidepanel.html`）看到记录 |

命令约定：`npm test`（单元 + 组件）、`npm run test:e2e`（先构建再运行 E2E）。每次提交前两者都必须通过（见 AGENTS.md）。E2E 不依赖真实的 Gemini 页面，以保证稳定。

## 10. 里程碑
| 阶段 | 内容 |
|---|---|
| M0 | WXT + React + TS + Tailwind 脚手架，Vitest / Playwright 跑通空用例 |
| M1 | core 模块 + Repository（Dexie）+ 单元测试 |
| M2 | 采集：悬浮按钮、快捷键、右键菜单、toast、去重 |
| M3 | 侧边栏列表：展示、跳转、复制、删除/撤销 |
| M4 | P1：备注/标签、搜索/筛选、导出 Markdown |
| M5 | E2E 完善、真实 Gemini 页面手动验收、打包自用 |

## 11. V1.1 桌面端方向（不做详细设计）
- 技术：Tauri（Rust + 复用 `src/core` 与 React 组件），常驻托盘
- 采集：全局快捷键 → 模拟 `Ctrl+C` → 读取剪贴板 → 恢复原剪贴板
- 数据打通倾向方案 B：两端各自存储（桌面端用 SQLite），桌面端开放本地端口，扩展检测到后按 `id` + `updatedAt`（含 `deletedAt`）双向合并；扩展在没装桌面端时也能独立使用
- 当前为此预留：Repository 接口、UUID、`updatedAt`、软删除

## 12. 风险与对策
| 风险 | 对策 |
|---|---|
| Gemini 页面 DOM/样式变化影响悬浮按钮 | 只依赖标准 Selection API + Shadow DOM，不依赖 Gemini 的 DOM 结构 |
| `Ctrl+Shift+Y` 在某些环境下被占用，导致注册失败 | 引导用户到 `chrome://extensions/shortcuts` 修改；侧边栏设置区显示当前绑定的快捷键 |
| MV3 Service Worker 休眠导致内存中的去重状态丢失 | 去重只是锦上添花，状态丢失可接受；必要时可存到 `chrome.storage.session` |
| 部分页面（chrome://、Web Store）无法注入 | 这些页面不支持保存，属于预期行为 |
