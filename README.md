<div align="center">

# 🎨 蓝湖 MCP Server

**让 AI 编程助手直接读取蓝湖设计稿、提取代码、解析需求文档**

[![npm version](https://img.shields.io/npm/v/@miantj/mcp-lanhu)](https://www.npmjs.com/package/@miantj/mcp-lanhu)
[![npm downloads](https://img.shields.io/npm/dm/@miantj/mcp-lanhu)](https://www.npmjs.com/package/@miantj/mcp-lanhu)
[![MIT License](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)
[![Node.js](https://img.shields.io/badge/node-%3E%3D20-brightgreen)](https://nodejs.org)

[English](docs/README_EN.md)

</div>

---

## 这是什么

`@miantj/mcp-lanhu` 是蓝湖的 [MCP](https://modelcontextprotocol.io/) 服务器，装上之后 **Cursor、Windsurf、Claude Desktop、Claude Code** 都能直接连接蓝湖。AI 可以读取设计稿、提取 HTML/CSS、解析 PRD、下载切图，全程不用离开编辑器。

> 基于 [MrDgbot/lanhu-mcp](https://github.com/MrDgbot/lanhu-mcp) 的独立包，npm 已发布 `@miantj/mcp-lanhu@2.2.0`。安装用 `npx -y @miantj/mcp-lanhu`。原包 `mcp-lanhu` 不会自动切换。

相对原版 `2.0.2`，同一项目四张设计稿的 CSS 标注从 20 条增至 **1,081 条（54 倍）**，252 个独立文本图层与原稿 Sketch 一致。批量分析中位数从 1,844ms 降到 **1,096ms（约 1.68 倍）**。画布结构解析从 384ms 降到 1.32ms。细节见[更新日志](docs/CHANGELOG.md)。

### 核心能力

- **无 DDS / MasterGo 高还原解析**：递归解析嵌套画板与组件，补齐圆角（`paths[0].radius`）、根背景色、旋转分隔线、多段富文本（`text_runs`/下划线）、渐变透明度与模糊、同组件 SVG 复用与未切图图标折叠
- **Flex / 盒模型布局反推（`structured_layout`）**：从嵌套几何自动推导出 `flex-row`/`flex-col`、`justify`/`items`、`padding` 与 `gap`，无需 AI 对着绝对坐标猜布局
- **设计系统与统一单位**：提取 `sharedStyle` 团队设计规范与 Hex 色板，支持 `scale` / `unit`（`px` / `rpx`）统一所有输出单位
- **可控选稿防爆上下文**：`list` 轻量目录 → 名称/ID/唯一子串筛稿（单次上限 5 张）→ 默认精简输出；`stage` 链接不带 `tid` 也能拉全项目目录
- **PRD / 切图 / 并发重试**：支持 Axure 原型解析、切图提取、并发拉取与异常重试，内置前端开发和设计走查 Prompt 模板

---

## 为什么做这个二开 & 方案对比

社区里已有两个很有代表性的蓝湖 MCP 实现：轻量的 [MrDgbot/lanhu-mcp](https://github.com/MrDgbot/lanhu-mcp)（本仓库上游）和功能很全的 [dsphper/lanhu-mcp](https://github.com/dsphper/lanhu-mcp)。实际前端业务落地中，我们遇到了三类痛点：

1. **大量设计稿来自 MasterGo 且没有 DDS**：原版 `MrDgbot/lanhu-mcp@2.0.2` 在无 DDS / MasterGo 稿上嵌套图层大量丢失、圆角和根背景漏读、整页倒序、未切图图标变成实心黑块，且只输出扁平 `position: absolute` 坐标，AI 还原出的页面走样严重。
2. **上下文失控与链接/倍率不匹配**：百页大项目误传 `all` 容易灌爆上下文；分享出来的 `stage` 链接经常不带 `tid`；前端工程同时存在 `375px`、`750px` 和小程序 `750rpx` 多种基准，原版写死倍率且 Tokens 与标注单位混用。
3. **团队需要零安装轻客户端**：希望开发者一行 `npx` 即装即用、只占 3 个精简工具位，而不必为每个前端本机维护 Python 虚拟环境 + 数百 MB 的 Playwright/Chromium。

因此基于 `MrDgbot/lanhu-mcp` 的纯 Node.js/TypeScript 极简底座做深度二开，重点攻克 **无 DDS/MasterGo 还原度、Flex 布局反推、多倍率/单位统一与防爆上下文**。

### 三方横向对比

| 维度 | `@miantj/mcp-lanhu`（当前 `2.2.0`） | [MrDgbot/lanhu-mcp](https://github.com/MrDgbot/lanhu-mcp)（上游 `2.0.2`） | [dsphper/lanhu-mcp](https://github.com/dsphper/lanhu-mcp) |
|---|---|---|---|
| **技术栈与安装** | Node.js ≥20 + TS（2 依赖），`npx` 零安装 | Node.js ≥20 + TS（2 依赖），`npx` 零安装 | Python 3.10+ + FastMCP + Playwright/Chromium + Pillow，需本地装脚本/浏览器 |
| **工具面大小** | 3 个核心工具（极低 tool schema 占用） | 3 个核心工具 | 17~18 个工具（含设计、区域裁剪、团队留言板等） |
| **无 DDS / MasterGo 还原度** | ✅ 深度适配（圆角/背景/正序/富文本/`sharedStyle`/SVG复用/图标折叠/单边线提示） | ⚠️ 仅顶层少量图层，缺圆角与嵌套坐标修复 | ✅ 支持区域截图与结构提取，偏重视觉裁剪路线 |
| **布局输出形式** | ✅ 几何反推 Flex + Padding + Gap 树（`structured_layout`）+ 绝对坐标标注 | 仅扁平 `position: absolute` 坐标 | 文本块/区域截图 + 标注信息 |
| **多倍率与单位** | ✅ `scale` / `unit`（`px` / `rpx`）全局统一 | ❌ 写死按设备倍率，且树/Tokens 与标注单位混用 | 按像素/区域输出，无内置 `rpx` 切换 |
| **防爆上下文与选稿** | ✅ 目录→筛选→上限 5 张、默认去 `html`、`stage` 无 `tid` 也可列全项目 | ⚠️ 默认带 `html`，`all` 易整项目灌爆，缺 `tid` 报错 | ✅ 支持版本快照固定、长页切块与区域裁剪 |
| **长页截图 / 本地缓存 / 协作** | ❌ 暂无持久化版本缓存、无无头浏览器局部裁剪与留言板 | ❌ 无 | ✅ Playwright 长页/区域裁剪、版本化磁盘缓存、多账号隔离、留言板/飞书通知 |

### 各自的优缺点与选型建议

- **`@miantj/mcp-lanhu`（当前项目）**
  - **优点**：`npx` 零安装、零浏览器依赖、工具精简；针对国内常见的 **MasterGo 无 DDS 移动端/H5/小程序稿** 还原度与布局可读性大幅领先，上下文克制。
  - **局限**：暂无持久化版本缓存与按组件/区域裁剪截图，超长 Axure 原型可视化不如带 Playwright 的方案；MasterGo JSON 本身未导出的单边分割线方向和未切图矢量路径仍需配合预览图核对。
  - **适合**：日常使用 Cursor / Claude Code / Windsurf 做前端与小程序页面还原、希望开箱即用且不折腾 Python/Chromium 的团队。
- **`MrDgbot/lanhu-mcp`（上游原版）**
  - **优点**：架构干净轻量，确立了 3 工具极简设计与 `npx` 零安装范式。
  - **局限**：对嵌套画板、MasterGo 导出格式、无 DDS 布局推理和大项目上下文保护覆盖不足。
  - **适合**：仅需查看标准 DDS 稿或轻度尝鲜。
- **`dsphper/lanhu-mcp`**
  - **优点**：能力最全面，Playwright 渲染 + 局部区域视觉裁剪 + 版本缓存 + 多账号 + 团队协作留言板非常成熟。
  - **局限**：部署链路重（Python + Chromium），工具数量多，对只想要轻量“设计稿 → 前端代码”的个人/团队显得偏重。
  - **适合**：重度解析超长 Axure 原型、需要局部高清截图证据、多账号服务端部署或团队 AI 留言协作的场景。

---

## 安装

### 最快方式：让 AI 帮你装

复制下面这段话，发给你的 AI 助手（Cursor / Claude Code / Windsurf）：

> 帮我安装蓝湖 MCP 服务器：https://github.com/miantj/lanhu-mcp

AI 会自动读取仓库说明并完成配置，你只需要提供蓝湖 Cookie。

---

### 手动配置

无需 clone 代码，`npx` 自动安装。

**Cursor / Windsurf** — 编辑 `.cursor/mcp.json`（或 `.windsurf/mcp.json`）：

```json
{
  "mcpServers": {
    "lanhu": {
      "command": "npx",
      "args": ["-y", "@miantj/mcp-lanhu"],
      "env": { "LANHU_COOKIE": "your_cookie_here" }
    }
  }
}
```

**Claude Desktop** — 编辑 `claude_desktop_config.json`：

```json
{
  "mcpServers": {
    "lanhu": {
      "command": "npx",
      "args": ["-y", "@miantj/mcp-lanhu"],
      "env": { "LANHU_COOKIE": "your_cookie_here" }
    }
  }
}
```

**Claude Code**：

```bash
claude mcp add lanhu -- npx -y @miantj/mcp-lanhu
```

然后设置环境变量 `LANHU_COOKIE`。

### 获取 Cookie

1. 登录 [蓝湖](https://lanhuapp.com)
2. F12 打开开发者工具 → Network 标签
3. 复制任意请求的 `Cookie` 请求头

配置完成后重启客户端，粘贴蓝湖链接即可使用。

---

## 工具

### `lanhu_design` — 设计稿

通过 `mode` 参数切换功能：

| Mode | 说明 |
|------|------|
| `list` | 轻量目录（index / id / name / 尺寸），不确定目标稿时先用这个 |
| `analyze` | **只对选中稿**拉详情（默认）；`all` + `image_id` 只拉 Focus；无 Focus 时最多 5 张，更大项目退回 catalog |
| `tokens` | 仅提取 Design Tokens（字体、颜色、阴影等） |
| `slices` | 提取切图资源 |

**推荐工作流（不确定是哪张稿）：** `mode=list` 拿全量目录名 → 按名称/id 筛选 → `analyze` 只传命中的 name/id（单次最多 5 张）。`stage` 链接即使不带 `tid` 也可直接拉取项目目录；URL 已带 `image_id` 时可省略 `design_names`，直接分析该稿。

`analyze` 支持 `include`：`html`、`image`、`tokens`、`layout`、`layers`、`slices`。默认 `["tokens", "layers", "image"]`（需要 HTML 时再显式加 `html`）。`layer_depth` 默认 `4`，`0` 仅顶层，`"all"` 完整图层树。每稿返回 `success` / `partial_success` / `error`，结构化标注在 `layer_annotations`，盒模型与 Flex 布局树在 `structured_layout`。

支持可选参数 `scale` 与 `unit`（`"px"` 默认 / `"rpx"`）：省略时按 `meta.device` 自动换算逻辑像素（如 `@2x` 除以 2）；需要 750 原稿尺寸可传 `scale: 1`，小程序/750 基准可传 `unit: "rpx"`（自动按画布宽映射到 `750rpx`）。所有输出（`structured_layout`、`layer_tree`、`layer_annotations`、`tokens`）统一使用同一倍率与单位。

只需 Sketch/MasterGo 标注时，用 `include: ["layers", "tokens", "slices"]`，需要预览再加 `image`；不请求 `html` 和 `layout` 即跳过 DDS。`layer_depth` 只限制图层树，不截断 CSS 标注和 `structured_layout`。完整支持 MasterGo 导出格式：`paths[0].radius` 圆角、画板根背景、正序遍历、`realFrame` 旋转分隔线、多段富文本（`text_runs` / 下划线）、`sharedStyle` 设计系统规范 Token、`fill.opacity` 与 `blur`、同组件 SVG 切图复用、未切图矢量图标折叠（`icon_unexported`），以及单边细分割线预览核对提示（`check-side-in-preview`）。

DDS 不可用时，`html_source: "sketch"` 表示回退 HTML，`layout_source: "sketch"` 返回基于几何反推的 Flex/盒模型布局树。嵌套容器保留裁剪和透明度，HTML 定位相对父容器，`layer_annotations` 仍相对根画布。预览图只用于单独比对，不叠加为背景；重名切图映射会自动避让。

**Design Tokens 输出示例：**

```
=== Design Tokens (scale: @2x, unit: px) ===

Colors (14 unique):
  rgba(153,153,153,1) (#999999) x29
  rgba(51,51,51,1) (#333333) x23
  rgba(241,54,133,1) (#f13685) x6
  ...

Fonts (7 unique):
  PingFang SC / 400 / 12px x18
  PingFang SC / 500 / 16px x3
  ...

Border Radius (4 unique):
  100px x7
  8px x3
  ...

Design System Styles (14 unique):
  fill: 中性色/black8-#333333 x11
  text: 32/32-加粗 x3
  stroke: 品牌色v1.0/主题色-C5-#f13685 x3
  ...
```

### `lanhu_page` — PRD / 原型

| Mode | 说明 |
|------|------|
| `list` | 列出 PRD 所有页面 |
| `analyze` | PRD/原型 → 结构化分析（默认） |

### `lanhu_resolve_invite_link` — 解析邀请链接

将蓝湖分享链接解析为可用的项目 URL。

---

## MCP Resources & Prompts

| 类型 | 名称 | 说明 |
|------|------|------|
| Resource | `project-designs` | 项目设计稿列表（`lanhu://project/{pid}/designs?tid={tid}`） |
| Prompt | `frontend-dev` | 根据设计稿生成像素级前端代码 |
| Prompt | `design-review` | 审查设计一致性和可实现性 |

---

## 使用场景

- **前端开发**：粘贴蓝湖链接 → AI 生成与设计稿匹配的组件代码
- **设计走查**：对比实现与 Design Tokens（间距、颜色、字体）
- **需求实现**：将 PRD 交给 AI，需求驱动的功能开发
- **资源导出**：批量提取图标和图片

---

## 兼容性

| 客户端 | 支持 | 传输 |
|--------|------|------|
| Cursor | ✅ | stdio |
| Windsurf | ✅ | stdio |
| Claude Desktop | ✅ | stdio |
| Claude Code | ✅ | stdio |
| 其他 MCP 兼容 IDE | ✅ | stdio |

---

## 开发

```bash
git clone https://github.com/miantj/lanhu-mcp.git && cd lanhu-mcp
npm install && cp config.example.env .env  # 填入 LANHU_COOKIE
npm run dev    # 开发模式
npm run build  # 构建
npm test       # 测试
```

---

## 发布

`2.2.0` 已手动发布。后续把版本号和锁文件推到 `main` 之前，先在 npm 配好 Trusted Publishing，否则 Actions 不会代发。版本未变或已经发布会跳过，无需推送标签。详见[发布流程](docs/DEPLOY.md#npm-publish)和[更新日志](docs/CHANGELOG.md)。

## FAQ

**Q: 什么是 MCP？**
A: [Model Context Protocol](https://modelcontextprotocol.io/)，让 AI 助手安全连接外部工具的开放标准。

**Q: 支持哪些蓝湖套餐？**
A: 任何可网页访问的蓝湖账号，通过浏览器 Cookie 认证。

**Q: `analyze` 返回太大怎么办？**
A: 用 `include` 缩小范围，例如 `["tokens"]` 只返回 Design Tokens；不需要预览图时不要包含 `image`。一张复杂稿的结构化标注可以到约 273KB（不含预览图和 HTML）。目前还不能按组件截取。

**Q: 不用 Cursor 也能用？**
A: 能。支持所有 MCP 客户端。

---

## License

[MIT](LICENSE) © [MrDgbot](https://github.com/MrDgbot)
