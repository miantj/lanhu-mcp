# 更新日志 / Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

后续优先做：按设计稿版本缓存、按组件提取标注、实现页与设计稿截图对比、输出软预算续拉。单张复杂稿仍可能较大，默认已去掉 html。

## [2.2.0] - 2026-12-18

### 无 DDS / MasterGo 还原度与布局反推

- **MasterGo 样式补全**：支持 `paths[0].radius`（含四角独立圆角）、根画布 `artboard.style.fills` 背景色、`border.width` 描边粗细、`realFrame` 旋转包围盒（竖/横分隔线输出 `border-left`/`border-top`）、`fill.opacity` 透明度叠乘、`style.blurs`（`filter: blur` / `backdrop-filter`），以及 RGBA 浮点噪声清洗与不透明 Hex 色值对照。
- **正序遍历与多段富文本**：MasterGo 稿按从上到下正序遍历；解析 `text.styles` 多段富文本及 `underline`/`linethrough`，在 `layer_annotations.text_runs`、回退 HTML `<span>`、`structured_layout` 与 `Design Tokens` 中保留局部高亮样式。
- **Flex / 盒模型布局反推（`structured_layout`）**：从嵌套容器几何自动反推 `flex-row` / `flex-col` / `flex-center`、`justify:space-between` / `flex-end` / `center`、`items:center`、`pad`、`gap`（自动展平无 `frame` 包装组，避免子节点丢失）。
- **设计系统规范与切图优化**：提取 `sharedStyle` 设计系统 Token；同组件/同尺寸 `symbolInstence` 自动复用已导出切图并保留 `svg_url`；未切图小矢量图标（`symbolInstence`/`artboard`/`groupLayer`）折叠为 `icon_unexported` 避免误渲染实心黑块；Tokens 跳过已导出切图与折叠图标内部碎路径；MasterGo 无圆角 `inside` 细分割线输出 `check-side-in-preview` 提示。
- **统一倍率与单位（`scale` / `unit`）**：`lanhu_design` 新增可选参数 `scale`（如 `1` 输出 750 原稿像素）与 `unit`（`"px"` / `"rpx"`，`rpx` 自动映射 `750rpx` 基准），统一作用于 `structured_layout`、`layer_tree`、`layer_annotations` 与 `tokens`。
- **文本上下文去重**：`layers` 与 Sketch `layout` 同开时不再重复打印布局树，已有 `structured_layout` 时文本区省略冗余长版 `Sketch Annotations`（`structuredContent` 保持向后兼容）。

### 选稿与上下文（目录 → 按名筛选 → 按需详情）

- `design_names='all'`：URL 带 `image_id` 时只分析 Focus（兼容旧 detailDetach/stage 用法）；无 Focus 且稿数 ≤5 才整批拉；更大项目返回轻量 catalog，避免灌爆上下文。
- 不确定目标时：先 `mode=list` 拿目录，再按 name/id/index（支持唯一子串）analyze；多命中返回 `candidates`，不盲拉。
- `stage` 链接不带 `tid` 也可直接调 `/api/project/images` 拉取全项目目录（受限项目含 `image_id` 时自动降级单稿）；URL 含 `image_id` 时可省略 `design_names`（Focus）。
- 进程内 `pid → tid` 缓存；analyze 默认 `include` 改为 `tokens/layers/image`（html 按需）。
- 单次 analyze/tokens/slices 最多 5 张。

## [2.1.0] - 2026-12-18

相对原版 `mcp-lanhu@2.0.2`。同一蓝湖项目、相同四张设计稿实测。npm 包为 `@miantj/mcp-lanhu@2.1.0`，命令名仍是 `mcp-lanhu`。没有新增依赖。

#### 解决的问题

原版只抽出顶层少量图层，嵌套画板和组件子层丢失，坐标被父子重复偏移，样式和切图也对不齐。

| 问题 | 结果 |
|---|---|
| 嵌套画板、组件、分组子图层丢失 | 递归解析 |
| 父子坐标重复偏移 | CSS 标注使用根画布坐标 |
| 整组切图把内部图层再渲染一遍 | 保留切图，不重复展开 |
| 容器裁剪、透明度无法作用到子元素 | 回退 HTML 按父子嵌套，定位相对父容器 |
| 整张预览图叠成页面背景 | 预览图单独返回，不再作为背景 |
| 同名切图互相覆盖 | 本地路径冲突时自动加后缀 |
| Sketch 图片未关联 CSS | 支持 PNG、SVG |
| 容器背景、线性渐变、圆角、边框、阴影不全 | 补齐 |
| 透明度 `1` 被当成 1% | 按 0–1 与 0–100 两种刻度识别 |
| 字重 600 被写成 bold | 保留数值字重 |
| 忽略 `meta.device` 倍率 | 按设备倍率换算逻辑像素 |
| 重复拉版本列表、串行请求、重复生成标注、已知尺寸仍遍历全图层 | 复用版本号和标注，按需并行，跳过冗余计算 |

DDS 返回「版本数据不存在」时，仍可从 Sketch 得到元素级 CSS。此时 `html_source` 为 `sketch`。`layer_annotations` 保持相对根画布；回退 HTML 的定位相对父容器。

#### 实测结果

CSS 标注合计 **20 → 1,081（54.05 倍）**。对照原始 Sketch JSON，不看 MCP 自己的输出：

| 指标 | 修复前 | 修复后 |
|---|---:|---:|
| 文本内容、坐标、尺寸、字号 | 1/252 | 252/252 |
| 行高 | 1/252 | 252/252 |
| 字重 | 1/252 | 252/252 |
| 颜色 | 1/251 | 251/251 |
| 切图与 CSS 图层 | 0/15 | 15/15 |

其中一个文本属于已导出的整组切图，不重复计入独立文本。

| 设计稿 | 修复前 CSS | 修复后 CSS |
|---|---:|---:|
| 商品详情_图片分类展示 | 13 | 553 |
| 首页_猜你喜欢常规_专场卡片 | 3 | 305 |
| 商品详情_本款搭配h5_小程序 | 2 | 115 |
| 商品详情_本款搭配h5 | 2 | 108 |

以「商品详情_本款搭配h5」标题为例，修复前只有 `布局` 和 `bg`。修复后可以直接拿到：文案「本款搭配」、`left: 155.5px`、`top: 60px`、`64×20`、`font-size: 16px`、PingFang SC、`font-weight: 600`、`line-height: 20px`、居中、`rgba(255,255,255,1)`。

相同参数各跑三轮：批量分析中位数 **1,844ms → 1,096ms（约 1.68 倍）**，请求 **21 → 17** 次。画布结构解析中位数 **384ms → 1.32ms（约 291 倍）**。整体还没到 10 倍，主要仍受蓝湖接口和图片下载限制。标注数量提升不等于页面像素还原提升，本轮没有做逐像素对比。

#### 发布

- MCP 默认报告 `package.json` 版本，仍可用 `MCP_SERVER_VERSION` 覆盖。
- `2.1.0` 已公开到 npm。后续版本推到 `main` 前，需先配好 Trusted Publishing，见 [部署指南](DEPLOY.md#npm-publish)。

---

### [2.0.0] - 2026-04-08

#### ⚡ Breaking Changes
- **Tools merged from 6 to 3**: `lanhu_design` (replaces list_designs + analyze_designs + get_slices), `lanhu_page` (replaces list_pages + analyze_pages), `lanhu_resolve_invite` (unchanged)
- Design analysis now uses `mode` parameter instead of separate tools
- Default output no longer includes base64 images (use `include: ["image"]` to opt in)

#### ✨ Added
- **Structured Design Tokens**: Extracts all colors, fonts, shadows, borders, border radii — sorted by usage frequency
- **Artboard format support**: Correctly reads `text.style.font` path for font extraction in artboard-format Sketch JSON
- **Concurrent processing**: Multiple designs analyzed in parallel (5 concurrent) with automatic retry
- **MCP Resources**: `project-designs` resource template for design list discovery
- **MCP Prompts**: `frontend-dev` and `design-review` built-in prompt templates
- **Output control**: `include` parameter in analyze mode for selective output (html, image, tokens, layout, layers, slices)

#### 🐛 Fixed
- Font data missing from artboard-format Sketch JSON (was reading wrong path `textStyle.font` instead of `text.style.font`)
- Layer coordinates all zero in artboard format (was reading `frame.x/y` instead of `frame.left/top`)
- Invalid color values (containing `undefined`/`NaN`) no longer appear in design tokens

---

## Version History

### [1.4.0] - 2026-03-26

#### Changed
- 文档与配置示例持续同步（README、元数据、格式整理）

### [1.1.0] - 2026-02-27

#### 设计图分析能力升级（Design Analysis）
- **设计图分析能力质的提升**
  - 分析设计图时可获取**详细设计参数**：组件尺寸、间距、颜色值、字体大小等精确数值，便于还原设计
  - **设计图转代码**：自动将蓝湖设计 Schema 转为 HTML+CSS，与蓝湖原生导出效果对齐，AI 可直接参考实现
  - 支持按**序号**（如 `6` 表示第 6 个）或**完整名称**（如 `6_friend页_挂件墙`）指定要分析的设计图
  - 返回结果中图片与代码一一对应，便于 AI 关联视觉与实现
- 新增依赖：htmlmin（HTML 压缩）

### [1.0.0] - 2025-12-17

#### 🎉 首次发布

首个开源版本，包含核心功能：
- ✅ Axure 原型分析
- ✅ UI 设计图查看
- ✅ 切图导出
- ✅ 设计层级结构树

---

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md) for details on how to contribute to this project.

## License

This project is licensed under the MIT License - see the [LICENSE](LICENSE) file for details.

<!-- Last checked: 2026-03-31 08:56 -->
