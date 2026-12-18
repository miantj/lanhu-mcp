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

> 基于 [MrDgbot/lanhu-mcp](https://github.com/MrDgbot/lanhu-mcp) 的独立包，npm 已发布 `@miantj/mcp-lanhu@2.1.0`。安装用 `npx -y @miantj/mcp-lanhu`。原包 `mcp-lanhu` 不会自动切换。

相对原版 `2.0.2`，同一项目四张设计稿的 CSS 标注从 20 条增至 **1,081 条（54 倍）**，252 个独立文本图层与原稿 Sketch 一致。批量分析中位数从 1,844ms 降到 **1,096ms（约 1.68 倍）**。画布结构解析从 384ms 降到 1.32ms。细节见[更新日志](docs/CHANGELOG.md)。

### 核心能力

- **设计稿 → 代码**：生成像素级 HTML + CSS，含完整 Design Tokens（颜色、字体、阴影、渐变）
- **结构化 Design Tokens**：提取所有颜色、字体族/字号/字重、阴影、边框、圆角，按使用频率排序
- **PRD 驱动开发**：将 PRD 或 Axure 原型交给 AI，需求感知编码
- **自动切图**：直接从蓝湖提取切图、图标和图片，无需手动导出
- **并发 + 重试**：多设计稿并行分析，网络异常自动重试
- **MCP Resources & Prompts**：内置前端开发和设计走查 Prompt 模板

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
=== Design Tokens ===

Colors (12 unique):
  rgba(140,140,140,1) x48
  rgba(255,255,255,1) x28
  rgba(51,51,51,1) x12
  ...

Fonts (7 unique):
  Source Han Sans CN / Regular / 14px x25
  PingFang SC / Bold / 10px x3
  ...

Shadows (3 unique):
  rgba(0,81,187,0.03) 0px 0px 0px 1px x3
  ...
```

### `lanhu_page` — PRD / 原型

| Mode | 说明 |
|------|------|
| `list` | 列出 PRD 所有页面 |
| `analyze` | PRD/原型 → 结构化分析（默认） |

### `lanhu_resolve_invite` — 解析邀请链接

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

`2.1.0` 已手动发布。后续把版本号和锁文件推到 `main` 之前，先在 npm 配好 Trusted Publishing，否则 Actions 不会代发。版本未变或已经发布会跳过，无需推送标签。详见[发布流程](docs/DEPLOY.md#npm-publish)和[更新日志](docs/CHANGELOG.md)。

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
