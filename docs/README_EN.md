<div align="center">

# 🎨 Lanhu MCP Server

**lanhumcp | lanhu-mcp | Lanhu AI Integration | MCP Server for Lanhu**

[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://opensource.org/licenses/MIT)
[![Node.js 20+](https://img.shields.io/badge/node-20+-339933.svg)](https://nodejs.org/)
[![TypeScript](https://img.shields.io/badge/TypeScript-strict-blue.svg)](https://www.typescriptlang.org/)
[![MCP](https://img.shields.io/badge/MCP-Compatible-green.svg)](https://modelcontextprotocol.io/)
[![PRs Welcome](https://img.shields.io/badge/PRs-welcome-brightgreen.svg)](CONTRIBUTING.md)
[![GitHub Stars](https://img.shields.io/github/stars/miantj/lanhu-mcp?style=social)](https://github.com/miantj/lanhu-mcp/stargazers)

English | [简体中文](../README.md)

[Quick Start](#-quick-start) • [Features](#-key-features) • [Usage](#-usage-guide) • [Contributing](#-contributing)

</div>

---

## 🌟 Highlights

A powerful [Model Context Protocol (MCP)](https://modelcontextprotocol.io/) server for the Lanhu design collaboration platform, built with TypeScript.

🔥 **Core Innovations**:
- 📋 **Smart Requirement Analysis**: Auto-extract Axure prototypes, three analysis modes (Developer/Tester/Explorer), >95% accuracy
- 🌳 **Design Structure Tree**: Extract full design hierarchy from Sketch/XD (layer names/types/sizes/positions/fonts/colors)
- 🎨 **UI Design Support**: Auto-download designs, smart slice extraction, semantic naming; get precise font-size/spacing/color/font parameters with HTML+CSS code output
- ⚡ **Performance**: Reuse listed version IDs and fetch requested previews, Sketch and DDS data concurrently.

This fork of [MrDgbot/lanhu-mcp](https://github.com/MrDgbot/lanhu-mcp) is published as `@miantj/mcp-lanhu@2.2.0`. Install with `npx -y @miantj/mcp-lanhu`. Existing `mcp-lanhu` installs do not switch over.

Against `mcp-lanhu@2.0.2` on the same four designs: CSS annotations went from 20 to **1,081 (54×)**, and **252/252** standalone text layers matched the raw Sketch JSON. Median batch analysis dropped from 1,844ms to **1,096ms (~1.68×)**. Canvas-structure parsing dropped from 384ms to 1.32ms. In `2.2.0`, we further added full MasterGo non-DDS fidelity fixes, Flexbox/box-model layout inference (`structured_layout`), unified `scale`/`unit` (`px`/`rpx`), catalog-first context guards, and `tid`-free `stage` catalog listing. See the [changelog](CHANGELOG.md).

---

## 🔀 Why This Fork & Comparison

There are two well-known Lanhu MCP servers in the community: the lightweight [MrDgbot/lanhu-mcp](https://github.com/MrDgbot/lanhu-mcp) (this fork's upstream) and the full-featured [dsphper/lanhu-mcp](https://github.com/dsphper/lanhu-mcp). We forked `MrDgbot/lanhu-mcp` to keep its zero-install `npx` / 3-tool Node.js footprint while solving real-world frontend fidelity and context issues on non-DDS MasterGo designs.

| Dimension | `@miantj/mcp-lanhu` (`2.2.0`) | [MrDgbot/lanhu-mcp](https://github.com/MrDgbot/lanhu-mcp) (`2.0.2`) | [dsphper/lanhu-mcp](https://github.com/dsphper/lanhu-mcp) |
|---|---|---|---|
| **Stack & Install** | Node.js ≥20 + TS (2 deps), zero-install `npx` | Node.js ≥20 + TS (2 deps), zero-install `npx` | Python 3.10+ + FastMCP + Playwright/Chromium + Pillow |
| **Tool Surface** | 3 unified tools (minimal schema overhead) | 3 unified tools | 17–18 tools (designs, region crops, team board) |
| **Non-DDS / MasterGo Fidelity** | ✅ Full support (`paths[0].radius`, root bg, forward order, rich-text `runs`, `sharedStyle`, SVG reuse, icon folding, hairline side hints) | ⚠️ Loses nested layers, radii, root bg & order | ✅ Strong visual evidence via Playwright crops |
| **Layout Output** | ✅ Inferred Flex/box-model tree (`structured_layout`) + absolute CSS | Flat `position: absolute` coordinates only | Region crops + text blocks / specs |
| **Scale & Units** | ✅ Unified `scale` & `unit` (`px` / `rpx`) across all outputs | ❌ Fixed device scale; mixed raw/logical units | Pixel-based; no built-in `rpx` baseline |
| **Context Guards & URLs** | ✅ `list` → filter (max 5), no default `html`, `stage` works without `tid` | ⚠️ Default `html`, `all` floods context, fails without `tid` | ✅ Pinned snapshots, tiled long pages & region crops |
| **Browser Crops / Disk Cache / Collab** | ❌ No persistent version cache, headless crop, or message board yet | ❌ No | ✅ Playwright tiles/crops, versioned multi-account cache, `lanhu_say*` board |

- **Choose `@miantj/mcp-lanhu`** for zero-install `npx` setup and high-fidelity frontend/mini-program code generation from non-DDS MasterGo/Sketch designs without installing Python or Chromium.
- **Choose `dsphper/lanhu-mcp`** when you need headless Playwright rendering, ultra-long Axure prototype tiling/region crops, versioned disk caching, multi-account server hosting, or AI team message-board workflows.
- **Choose `MrDgbot/lanhu-mcp`** only if you want the original upstream baseline on standard DDS-enabled projects.

🎯 **Works with**:
- ✅ Cursor + Lanhu
- ✅ Windsurf + Lanhu
- ✅ Claude Code + Lanhu
- ✅ Any MCP-compatible AI development tool

---

## ✨ Key Features

### 📋 Requirement Document Analysis
- **Smart Extraction**: Auto-download and parse all Axure prototype pages, resources, and interactions
- **Three Modes**:
  - 🔧 **Developer**: Detailed field rules, business logic, global flowcharts
  - 🧪 **Tester**: Test scenarios, test cases, boundary values, validation rules
  - 🚀 **Explorer**: Core function overview, module dependencies, review points

### 🎨 UI Design Support
- **Design Viewing**: Batch download and display UI designs
- **Schema → HTML+CSS**: Auto-convert design Schema to code, matching Lanhu export quality
- **Sketch Annotation Fallback**: When Schema is unavailable, auto-extract full annotations from Sketch JSON
- **Design Structure Tree**: Extract full design hierarchy from Sketch/XD JSON
- **Slice Extraction**: Auto-identify and export design slices and icon assets
- **Structured Design Tokens**: Extract all colors, font families/sizes/weights, shadows, borders, border radii — sorted by usage frequency

### ⚡ Performance & Integration
- **Concurrent Processing**: Multiple designs analyzed in parallel (5 concurrent) with automatic retry
- **MCP Resources**: Design lists exposed as MCP Resource templates for discovery
- **MCP Prompts**: Built-in `frontend-dev` and `design-review` prompt templates

---

## 🚀 Quick Start

### Fastest Way: Let AI Install It

Copy this and send it to your AI assistant (Cursor / Claude Code / Windsurf):

> Install the Lanhu MCP server for me: https://github.com/miantj/lanhu-mcp

The AI will read the repo and configure everything automatically. You just need to provide your Lanhu Cookie.

---

### Manual Setup

### Prerequisites

- **Node.js 20+** (required)
- Lanhu account and Cookie (required)

> 💡 Get Cookie: Log in to [Lanhu web](https://lanhuapp.com), open browser DevTools (F12), copy Cookie from request headers. See [GET-COOKIE-TUTORIAL.md](GET-COOKIE-TUTORIAL.md) for details.

### Zero-Install (npx)

No cloning or building needed. Just configure your AI client:

**Cursor / Windsurf** (`.cursor/mcp.json` or `.windsurf/mcp.json`):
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

**Claude Desktop** (`claude_desktop_config.json`):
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

**Claude Code**:
```bash
claude mcp add lanhu -- npx -y @miantj/mcp-lanhu
```

### Local Development

```bash
git clone https://github.com/miantj/lanhu-mcp.git
cd lanhu-mcp
npm install
npm run build
npm start
```

| Variable | Description | Required |
|----------|-------------|----------|
| `LANHU_COOKIE` | Lanhu web Cookie | Yes |
| `DDS_COOKIE` | DDS Cookie (defaults to LANHU_COOKIE) | No |

---

## 📖 Usage Guide

### Requirement Document Analysis

```
Please analyze this requirement document:
https://lanhuapp.com/web/#/item/project/product?tid=xxx&pid=xxx&docId=xxx
```

### UI Design Viewing

```
Please analyze this design:
https://lanhuapp.com/web/#/item/project/stage?tid=xxx&pid=xxx
```

### Slice Download

```
Download all slices from "Homepage Design"
```

---

## 🛠️ Available Tools

### `lanhu_design` — Design Analysis

Unified design tool with `mode` parameter:

| Mode | Description |
|------|-------------|
| `list` | Lightweight catalog (`index` / `id` / `name` / size); start here when unsure which design to open |
| `analyze` | **Selected design(s) only** (default); `all` + `image_id` focuses that design; up to 5 without focus, larger projects return catalog |
| `tokens` | Extract design tokens only (fonts, colors, borders, radii, `sharedStyle`) |
| `slices` | Extract icon & image assets for download |

When unsure which artboard to open: call `mode=list` for the catalog, match by name/id, then `analyze` only those designs (max 5). `stage` URLs can fetch the full project catalog even without `tid`; `design_names='all'` with `image_id` focuses that design, and without `image_id` it only runs when the catalog fits the batch limit.

The `analyze` mode supports an `include` parameter to control output: `html`, `image`, `tokens`, `layout`, `layers`, `slices`. Default: `["tokens", "layers", "image"]`. For `layers`, set `layer_depth` to `4` (default), `0` for top-level layers only, or `"all"` for the complete tree. Each design reports `success`, `partial_success`, or `error`, returning structured CSS in `layer_annotations` and an inferred Flexbox/box-model hierarchy in `structured_layout`.

Optional `scale` and `unit` (`"px"` default, or `"rpx"`) parameters unify all outputs (`structured_layout`, `layer_tree`, `layer_annotations`, `tokens`) under one scale/unit — omit to auto-scale by `meta.device`, pass `scale: 1` for raw design pixels (e.g. 750px), or pass `unit: "rpx"` to map canvas width to a `750rpx` baseline.

To skip DDS, request `include: ["layers", "tokens", "slices"]` and add `image` only when needed. `layer_depth` limits the raw layer tree, not `layer_annotations` or `structured_layout`. MasterGo non-DDS exports are fully supported, including `paths[0].radius`, root artboard background, forward visual order, `realFrame` rotated dividers, multi-run rich text (`text_runs` / underline), `sharedStyle` design-system tokens, `fill.opacity` & Gaussian/backdrop blurs, same-component SVG slice reuse, unexported vector icon folding (`icon_unexported`), and preview-check hints for MasterGo `inside` hairline dividers.

When `html_source` is `sketch`, nested HTML uses parent-relative coordinates for clipping and opacity, and `layout_source: "sketch"` returns the inferred Flex/box-model layout tree. `layer_annotations` keeps canvas-relative positions. Exported groups render once, conflicting slice names get unique paths, and the preview is a separate asset rather than a page background.

### `lanhu_page` — PRD / Prototype Analysis

| Mode | Description |
|------|-------------|
| `list` | List all pages in a PRD document |
| `analyze` | PRD / Axure → Structured analysis (default) |

### `lanhu_resolve_invite_link` — Resolve Invite Links

Parse Lanhu invite/share links into usable project URLs.

---

## 📁 Project Structure

```
lanhu-mcp/
├── src/                          # TypeScript source
│   ├── server.ts                 # MCP server entry
│   ├── config.ts                 # Configuration
│   ├── lanhu/                    # Lanhu API client
│   ├── tools/                    # MCP tool registration
│   ├── transform/                # Data transformation
│   └── shared/                   # Shared modules
├── tests-ts/                     # Vitest tests
├── dist/                         # Build output (gitignored)
├── package.json                  # Dependencies
├── tsconfig.json                 # TypeScript config
├── config.example.env            # Environment template
└── README.md
```

---

## 🧪 Development

```bash
npm run check    # Type check
npm test         # Run tests
npm run dev      # Dev mode
```

---

## Publishing

`2.2.0` is already on npm. Before later releases from `main`, add a GitHub Actions trusted publisher on the package: owner `miantj`, repository `lanhu-mcp`, workflow `publish.yml`, no environment. Until that is set, Actions will not publish.

For later releases, run `npm version patch --no-git-tag-version`, update the [changelog](CHANGELOG.md) and push the manifest and lockfile to `main`. The workflow skips unchanged or already published versions. New releases run checks and tests, then build via `prepublishOnly` before publishing. No Git tag or long-lived npm token is needed.

## 🔒 Security

- ⚠️ **Cookie Security**: Never commit `.env` files to public repos
- 🔐 **Access Control**: Deploy in private network recommended
- 📝 **Data Privacy**: Cache stored locally, keep it safe

---

## 🤝 Contributing

Contributions welcome! See [CONTRIBUTING.md](CONTRIBUTING.md)

---

## 📄 License

MIT License - see [LICENSE](../LICENSE) file

---

## 📞 Contact

- GitHub Issues: [Submit Issue](https://github.com/miantj/lanhu-mcp/issues)
- GitHub Discussions: [Discussions](https://github.com/miantj/lanhu-mcp/discussions)

---

## ⚠️ Disclaimer

This project is a **third-party open source project**, independently developed and maintained by community developers, and **is NOT an official Lanhu product**.

- No official affiliation with Lanhu (蓝湖)
- Interacts through public web interfaces only
- Requires a legitimate Lanhu account
- For learning and research purposes; users assume all risks
- Data processed locally; credentials stored in your environment only
- MIT Licensed, provided "as is" without warranty
