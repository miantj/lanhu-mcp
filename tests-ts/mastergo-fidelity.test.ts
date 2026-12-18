import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { convertSketchToHtml } from "../src/transform/sketch-to-html.js";
import { extractDesignTokensResult, extractLayerTreeResult } from "../src/transform/design-tokens.js";
import { extractStructuredLayoutTree } from "../src/transform/layout-summary.js";
import { extractFullAnnotationsFromSketch } from "../src/transform/sketch-annotations.js";

const mocks = vi.hoisted(() => ({
  getDesignSchemaJson: vi.fn(),
  getSketchJson: vi.fn(),
  getSlices: vi.fn(),
  listDesigns: vi.fn(),
}));

vi.mock("../src/lanhu/client.js", () => ({
  LanhuClient: class MockLanhuClient {},
  createLanhuFetch: vi.fn(() => vi.fn()),
  parseLanhuUrl: vi.fn(() => ({
    projectId: "proj-1",
    docId: "img-1",
    imageId: "img-1",
    route: "/item/project/detailDetach",
    kind: "design",
  })),
}));

vi.mock("../src/lanhu/designs.js", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../src/lanhu/designs.js")>();
  return {
    ...actual,
    getDesignSchemaJson: mocks.getDesignSchemaJson,
    getSketchJson: mocks.getSketchJson,
    getSlices: mocks.getSlices,
    listDesigns: mocks.listDesigns,
  };
});

import { registerDesignTool } from "../src/tools/design.js";

const masterGoSketch = {
  meta: {
    device: "iOS @2x",
    sliceScale: 2,
    host: { name: "master", version: "1.0.0" },
  },
  artboard: {
    id: "artboard-1",
    name: "售后退货包裹汇总",
    type: "artboard",
    visible: true,
    origin: "master",
    frame: { left: 0, top: 0, width: 750, height: 1624 },
    style: {
      isEnabled: true,
      fills: [
        {
          isEnabled: true,
          color: {
            r: 0.9607843,
            g: 0.9607843,
            b: 0.9607843,
            a: 1,
            type: "percentage",
            value: "rgba(245.00000059604645,245.00000059604645,245.00000059604645,1)",
          },
        },
      ],
    },
    layers: [
      {
        id: "header",
        name: "搜索栏",
        type: "artboard",
        visible: true,
        origin: "master",
        frame: { left: 0, top: 0, width: 750, height: 112 },
        style: {
          fills: [{ isEnabled: true, color: { value: "rgba(255,255,255,1)" } }],
        },
        layers: [
          {
            id: "search-box",
            name: "搜索组件",
            type: "symbolInstence",
            visible: true,
            origin: "master",
            frame: { left: 24, top: 20, width: 524, height: 68 },
            radius: [],
            paths: [{ radius: { topLeft: 100, topRight: 100, bottomLeft: 100, bottomRight: 100 }, type: "unknown" }],
            style: {
              fills: [{ isEnabled: true, color: { value: "rgba(244.0000006556511,244.0000006556511,244.0000006556511,1)" } }],
            },
            sharedStyle: { fill: { id: "s1", name: "中性色/black1-#f4f4f4" } },
            layers: [
              {
                id: "search-icon",
                name: "通用/搜索",
                type: "symbolInstence",
                visible: true,
                frame: { left: 50, top: 38, width: 32, height: 32 },
                style: { fills: [], borders: [] },
                layers: [
                  {
                    id: "search-icon-path",
                    name: "直线 1（边框）",
                    type: "shapeLayer",
                    visible: true,
                    frame: { left: 52, top: 40, width: 28, height: 28 },
                    style: {
                      fills: [{ isEnabled: true, color: { value: "rgba(17.00000088661909,17.00000088661909,17.00000088661909,1)" } }],
                    },
                    sharedStyle: { fill: { id: "s2", name: "中性色/black9-#111111" } },
                  },
                ],
              },
              {
                id: "divider-v",
                name: "直线 2",
                type: "shapeLayer",
                visible: true,
                rotation: 90,
                frame: { left: 92, top: 37, width: 34, height: 0 },
                realFrame: { left: 92, top: 37, width: 0, height: 34 },
                style: {
                  borders: [
                    {
                      isEnabled: true,
                      lineAlignment: "center",
                      style: "solid",
                      width: 2,
                      color: { value: "rgba(219.0000021457672,219.0000021457672,219.0000021457672,1)" },
                    },
                  ],
                },
              },
            ],
          },
        ],
      },
      {
        id: "card-1",
        name: "包裹卡片",
        type: "artboard",
        visible: true,
        origin: "master",
        frame: { left: 24, top: 136, width: 702, height: 200 },
        radius: [],
        paths: [{ type: "path", radius: { topLeft: 16, topRight: 16, bottomLeft: 16, bottomRight: 16 } }],
        style: {
          fills: [{ isEnabled: true, color: { value: "rgba(255,255,255,1)" } }],
        },
        layers: [
          {
            id: "row-head",
            name: "头部行",
            type: "artboard",
            visible: true,
            frame: { left: 48, top: 160, width: 654, height: 48 },
            layers: [
              {
                id: "order-no",
                name: "SF20261028089044",
                type: "textLayer",
                visible: true,
                frame: { left: 48, top: 160, width: 302, height: 48 },
                sharedStyle: {
                  fill: { id: "f1", name: "中性色/black8-#333333" },
                  text: { id: "t1", name: "32/32-加粗" },
                },
                text: {
                  value: "SF20261028089044",
                  style: {
                    font: {
                      name: "PingFang SC",
                      size: 32,
                      fontWeight: 500,
                      lineHeight: 48,
                      align: "left",
                    },
                    color: {
                      value: "rgba(51.00000075995922,51.00000075995922,51.00000075995922,1)",
                    },
                  },
                },
              },
              {
                id: "arrow-1",
                name: "方向/右",
                type: "symbolInstence",
                visible: true,
                frame: { left: 678, top: 172, width: 24, height: 24 },
                image: {
                  imageUrl: "https://cdn.example.com/arrow.png",
                  svgUrl: "https://cdn.example.com/arrow.svg",
                },
                layers: [
                  {
                    id: "arrow-1-path",
                    name: "路径（边框）",
                    type: "shapeLayer",
                    visible: true,
                    frame: { left: 686, top: 177, width: 8, height: 14 },
                    style: { fills: [{ isEnabled: true, color: { value: "rgba(153,153,153,1)" } }] },
                  },
                ],
              },
            ],
          },
          {
            id: "row-actions",
            name: "操作栏",
            type: "artboard",
            visible: true,
            frame: { left: 48, top: 232, width: 654, height: 80 },
            style: {
              borders: [
                {
                  isEnabled: true,
                  lineAlignment: "inside",
                  style: "solid",
                  width: 1,
                  color: { value: "rgba(0,0,0,0.05000000074505806)" },
                },
              ],
            },
            layers: [
              {
                id: "arrow-2-reused",
                name: "方向/右",
                type: "symbolInstence",
                visible: true,
                frame: { left: 510, top: 272, width: 24, height: 24 },
                layers: [
                  {
                    id: "arrow-2-path",
                    name: "路径（边框）",
                    type: "shapeLayer",
                    visible: true,
                    frame: { left: 518, top: 277, width: 8, height: 14 },
                    style: { fills: [{ isEnabled: true, color: { value: "rgba(153,153,153,1)" } }] },
                  },
                ],
              },
              {
                id: "btn-primary",
                name: "56px",
                type: "symbolInstence",
                visible: true,
                frame: { left: 566, top: 256, width: 136, height: 56 },
                paths: [{ radius: { topLeft: 200, topRight: 200, bottomLeft: 200, bottomRight: 200 } }],
                style: {
                  borders: [
                    {
                      isEnabled: true,
                      lineAlignment: "center",
                      style: "solid",
                      width: 1,
                      color: { value: "rgba(241.00000083446503,54.00000058114529,133.00000727176666,1)" },
                    },
                  ],
                },
                sharedStyle: { stroke: { id: "st1", name: "品牌色v1.0/主题色-C5-#f13685" } },
                layers: [
                  {
                    id: "btn-text",
                    name: "保存",
                    type: "textLayer",
                    visible: true,
                    frame: { left: 586, top: 266, width: 96, height: 36 },
                    text: {
                      value: "商品明细",
                      style: {
                        font: { name: "PingFang SC", size: 24, fontWeight: 400, lineHeight: 36, align: "center" },
                        color: { value: "rgba(241.00000083446503,54.00000058114529,133.00000727176666,1)" },
                      },
                    },
                  },
                ],
              },
            ],
          },
        ],
      },
    ],
  },
};

describe("MasterGo design fidelity fixes", () => {
  it("extracts paths[0].radius, root canvas background, border.width, realFrame rotation, and forward order", () => {
    const result = convertSketchToHtml(masterGoSketch, 2, "", "px");

    expect(result.canvasBackground).toBe("rgba(245,245,245,1)");
    expect(result.html).toContain("background-color:rgba(245,245,245,1)");

    // Forward order: 搜索栏 appears before 包裹卡片
    const headerIdx = result.layerAnnotations.findIndex((a) => a.name === "搜索栏");
    const cardIdx = result.layerAnnotations.findIndex((a) => a.name === "包裹卡片");
    expect(headerIdx).toBeGreaterThanOrEqual(0);
    expect(cardIdx).toBeGreaterThan(headerIdx);

    // MasterGo paths[0].radius extracted
    const card = result.layerAnnotations[cardIdx];
    expect(card.css["border-radius"]).toBe("8px");
    const btn = result.layerAnnotations.find((a) => a.name === "56px");
    expect(btn?.css["border-radius"]).toBe("100px");
    expect(btn?.css.border).toBe("0.5px solid rgba(241,54,133,1)");
    expect(btn?.shared_style).toEqual({ stroke: "品牌色v1.0/主题色-C5-#f13685" });

    // Rotated 90deg divider uses realFrame (vertical line) and border.width=2 -> 1px
    const divider = result.layerAnnotations.find((a) => a.name === "直线 2");
    expect(divider?.css).toMatchObject({
      width: "0px",
      height: "17px",
      "border-left": "1px solid rgba(219,219,219,1)",
    });

    // Color float noise eliminated
    expect(JSON.stringify(result.layerAnnotations)).not.toMatch(/\d+\.\d{5,}/);
  });

  it("reuses exported symbol slices across identical instances, preserves svg_url, and marks unexported icons", () => {
    const result = convertSketchToHtml(masterGoSketch, 2, "", "px");

    const arrows = result.layerAnnotations.filter((a) => a.name === "方向/右");
    expect(arrows).toHaveLength(2);
    for (const arrow of arrows) {
      expect(arrow.slice_url).toBe("https://cdn.example.com/arrow.png");
      expect(arrow.svg_url).toBe("https://cdn.example.com/arrow.svg");
    }
    // Dummy child shape of reused slice is NOT emitted
    expect(result.layerAnnotations.some((a) => a.name === "路径（边框）")).toBe(false);

    // Unexported vector icon is flagged instead of emitting a solid black rectangle child
    const searchIcon = result.layerAnnotations.find((a) => a.name === "通用/搜索");
    expect(searchIcon?.icon_unexported).toBe(true);
    expect(searchIcon?.css.color).toBe("rgba(17,17,17,1)");
    expect(searchIcon?.shared_style).toEqual({ fill: "中性色/black9-#111111" });
    expect(result.layerAnnotations.some((a) => a.name === "直线 1（边框）")).toBe(false);
  });

  it("extracts tokens with root bg, MasterGo radii, sharedStyle, hex colors, and unified scale/unit", () => {
    const tokensLogical = extractDesignTokensResult(masterGoSketch, { scale: 2, unit: "px" }).tokens;
    expect(tokensLogical).toContain("rgba(245,245,245,1) (#f5f5f5)");
    expect(tokensLogical).toContain("rgba(51,51,51,1) (#333333)");
    expect(tokensLogical).toContain("PingFang SC / 500 / 16px");
    expect(tokensLogical).toContain("Border Radius");
    expect(tokensLogical).toContain("8px");
    expect(tokensLogical).toContain("100px");
    expect(tokensLogical).toContain("Design System Styles");
    expect(tokensLogical).toContain("品牌色v1.0/主题色-C5-#f13685");
    expect(tokensLogical).not.toMatch(/\d+\.\d{5,}/);

    const tokensRpx = extractDesignTokensResult(masterGoSketch, { scale: 1, unit: "rpx" }).tokens;
    expect(tokensRpx).toContain("PingFang SC / 500 / 32rpx");
    expect(tokensRpx).toContain("16rpx");
  });

  it("infers flex-row, flex-col, justify:space-between, justify:flex-end without left-slack padding, and flex-center", () => {
    const layout = extractStructuredLayoutTree(masterGoSketch, 2, "px");

    expect(layout).toContain("Canvas: 售后退货包裹汇总 375x812px (scale:@2x, unit:px) bg:#f5f5f5");
    expect(layout).toContain("[artboard] 包裹卡片 351x100px @12,68 bg:#ffffff radius:8px flex-col items:center pad:12px gap:12px");
    expect(layout).toContain("[artboard] 头部行 327x24px flex-row justify:space-between items:center");
    expect(layout).toContain("justify:flex-end items:center pad:12px 0 0 gap:16px");
    expect(layout).not.toContain("pad:12px 0 0 231px");
    expect(layout).toContain("flex-center pad:5px 10px");
    expect(layout).toContain("icon:unexported color:#111111");
    expect(layout).toContain("svg=https://cdn.example.com/arrow.svg");
  });

  it("includes container styles and accurate canvas background in sketchAnnotations and scaled layerTree", () => {
    const annot = extractFullAnnotationsFromSketch(masterGoSketch, 2, "px");
    expect(annot).toContain("画布背景色: rgba(245,245,245,1)");
    expect(annot).toContain('bg: rgba(255,255,255,1); border-radius: 8px');
    expect(annot).toContain('border-radius: 100px; border: 0.5px solid rgba(241,54,133,1)');

    const tree = extractLayerTreeResult(masterGoSketch, "all", { scale: 2, unit: "px" }).tree;
    expect(tree).toContain("Artboard: 售后退货包裹汇总 (375x812px) [bg:rgba(245,245,245,1)]");
    expect(tree).toContain("radius:8px");
  });

  it("handles padded space-between rows, artboard stroke icons, slice token skipping, and inside hairline hints", () => {
    const modalSketch = {
      meta: { device: "iOS @2x", host: { name: "master" } },
      artboard: {
        name: "编辑运单号",
        type: "artboard",
        origin: "master",
        visible: true,
        frame: { left: 0, top: 0, width: 750, height: 1624 },
        layers: [
          {
            id: "nav-bar",
            name: "导航栏",
            type: "artboard",
            visible: true,
            frame: { left: 0, top: 0, width: 750, height: 88 },
            layers: [
              { id: "back", name: "左", type: "shapeLayer", visible: true, frame: { left: 24, top: 20, width: 48, height: 48 } },
              {
                id: "title",
                name: "标题",
                type: "textLayer",
                visible: true,
                frame: { left: 263, top: 20, width: 224, height: 48 },
                text: { value: "编辑关联运单号", style: { font: { name: "PingFang SC", size: 32 }, color: { value: "rgba(24,24,24,1)" } } },
              },
              {
                id: "add",
                name: "添加",
                type: "textLayer",
                visible: true,
                frame: { left: 678, top: 32, width: 48, height: 24 },
                text: { value: "添加", style: { font: { name: "PingFang SC", size: 24 }, color: { value: "rgba(51,51,51,1)" } } },
              },
            ],
          },
          {
            id: "list-row",
            name: "左右对齐列表",
            type: "artboard",
            visible: true,
            frame: { left: 24, top: 100, width: 536, height: 96 },
            style: {
              borders: [{ isEnabled: true, width: 1, lineAlignment: "inside", color: { value: "rgba(238,238,238,1)" } }],
            },
            layers: [
              {
                id: "edit-icon",
                name: "编辑图标容器",
                type: "artboard",
                visible: true,
                frame: { left: 24, top: 135, width: 26, height: 26 },
                layers: [
                  {
                    id: "p1",
                    name: "路径",
                    type: "shapeLayer",
                    visible: true,
                    frame: { left: 28, top: 138, width: 15, height: 15 },
                    style: { borders: [{ isEnabled: true, width: 1.625, lineAlignment: "center", color: { value: "rgba(102,102,102,1)" } }] },
                    sharedStyle: { stroke: { id: "s6", name: "中性色/black6-#666666" } },
                  },
                ],
              },
              {
                id: "scan-slice",
                name: "通用/扫描",
                type: "symbolInstence",
                visible: true,
                frame: { left: 528, top: 132, width: 32, height: 32 },
                image: { imageUrl: "https://cdn.example.com/scan.png", svgUrl: "https://cdn.example.com/scan.svg" },
                layers: [
                  {
                    id: "internal-shape",
                    name: "内部圆角噪点",
                    type: "shapeLayer",
                    visible: true,
                    frame: { left: 530, top: 134, width: 28, height: 28 },
                    paths: [{ radius: { topLeft: 76.2, topRight: 76.2, bottomLeft: 76.2, bottomRight: 76.2 } }],
                  },
                ],
              },
            ],
          },
        ],
      },
    };

    const conv = convertSketchToHtml(modalSketch, 2, "", "px");
    const rowAnnot = conv.layerAnnotations.find((a) => a.name === "左右对齐列表");
    expect(rowAnnot?.border_side_hint).toBe("check-preview");

    const editIcon = conv.layerAnnotations.find((a) => a.name === "编辑图标容器");
    expect(editIcon?.icon_unexported).toBe(true);
    expect(editIcon?.css.color).toBe("rgba(102,102,102,1)");
    expect(conv.layerAnnotations.some((a) => a.name === "路径")).toBe(false);

    const tokens = extractDesignTokensResult(modalSketch, { scale: 2, unit: "px" }).tokens;
    expect(tokens).not.toContain("38.1px");
    expect(tokens).not.toContain("0.8px");

    const layout = extractStructuredLayoutTree(modalSketch, 2, "px");
    expect(layout).toContain("[artboard] 导航栏 375x44px @0,0 flex-row justify:space-between items:center pad:10px 12px");
    expect(layout).toContain("border:0.5px solid rgba(238,238,238,1) (inside,check-side-in-preview)");
    expect(layout).toContain("[artboard] 编辑图标容器 13x13px icon:unexported color:#666666");
  });

  it("preserves visible children inside frameless wrapper groups and host radius on exported slice layers", () => {
    const wrappedSketch = {
      meta: { device: "iOS @2x", host: { name: "master" } },
      artboard: {
        name: "WrapperCheck",
        type: "artboard",
        origin: "master",
        visible: true,
        frame: { left: 0, top: 0, width: 750, height: 400 },
        layers: [
          {
            id: "card",
            name: "Card",
            type: "artboard",
            visible: true,
            frame: { left: 24, top: 24, width: 702, height: 200 },
            layers: [
              {
                id: "frameless-group",
                name: "ZeroGroup",
                type: "groupLayer",
                visible: true,
                layers: [
                  {
                    id: "avatar-slice",
                    name: "Avatar",
                    type: "symbolInstence",
                    visible: true,
                    frame: { left: 48, top: 48, width: 80, height: 80 },
                    paths: [{ radius: { topLeft: 40, topRight: 40, bottomLeft: 40, bottomRight: 40 } }],
                    image: { imageUrl: "https://cdn.example.com/avatar.png" },
                    layers: [
                      {
                        id: "avatar-internal",
                        name: "Internal",
                        type: "shapeLayer",
                        visible: true,
                        frame: { left: 48, top: 48, width: 80, height: 80 },
                        paths: [{ radius: { topLeft: 99, topRight: 99, bottomLeft: 99, bottomRight: 99 } }],
                      },
                    ],
                  },
                ],
              },
            ],
          },
        ],
      },
    };

    const layout = extractStructuredLayoutTree(wrappedSketch, 2, "px");
    expect(layout).toContain("[symbolInstence] Avatar 40x40px slice=https://cdn.example.com/avatar.png");

    const tokens = extractDesignTokensResult(wrappedSketch, { scale: 2, unit: "px" }).tokens;
    expect(tokens).toContain("20px");
    expect(tokens).not.toContain("49.5px");
  });

  it("extracts multi-run rich text highlights, fill opacity on gradients, and Gaussian/backdrop blurs", () => {
    const richSketch = {
      meta: { device: "iOS @2x", host: { name: "master" } },
      artboard: {
        name: "物流与空状态",
        type: "artboard",
        origin: "master",
        visible: true,
        frame: { left: 0, top: 0, width: 750, height: 800 },
        layers: [
          {
            id: "rich-text",
            name: "物流文案",
            type: "textLayer",
            visible: true,
            frame: { left: 24, top: 24, width: 600, height: 76 },
            text: {
              value: "快递员：陈开化18520267278，投诉电话：020-23393006",
              style: {
                font: { name: "PingFang SC", size: 26, lineHeight: 38, fontWeight: 400, underline: 0 },
                color: { value: "rgba(17,17,17,1)" },
              },
              styles: [
                {
                  content: "快递员：陈开化",
                  font: { name: "PingFang SC", size: 26, lineHeight: 38, fontWeight: 400, underline: 0 },
                  color: { value: "rgba(17,17,17,1)" },
                },
                {
                  content: "18520267278",
                  font: { name: "PingFang SC", size: 26, lineHeight: 38, fontWeight: 400, underline: 1 },
                  color: { value: "rgba(241.00000083446503,54.00000058114529,133.00000727176666,1)" },
                },
                {
                  content: "，投诉电话：",
                  font: { name: "PingFang SC", size: 26, lineHeight: 38, fontWeight: 400, underline: 0 },
                  color: { value: "rgba(17,17,17,1)" },
                },
                {
                  content: "020-23393006",
                  font: { name: "PingFang SC", size: 26, lineHeight: 38, fontWeight: 400, underline: 1 },
                  color: { value: "rgba(241.00000083446503,54.00000058114529,133.00000727176666,1)" },
                },
              ],
            },
          },
          {
            id: "grad-blur",
            name: "柔光圆",
            type: "shapeLayer",
            visible: true,
            frame: { left: 100, top: 200, width: 120, height: 120 },
            style: {
              fills: [
                {
                  isEnabled: true,
                  opacity: 0.8,
                  type: "gradient",
                  gradient: {
                    type: 0,
                    from: { x: 0.5, y: 0 },
                    to: { x: 0.5, y: 1 },
                    stops: [
                      { position: 0, color: { value: "rgba(255,220,229,1)" } },
                      { position: 1, color: { value: "rgba(255,220,229,0)" } },
                    ],
                  },
                },
              ],
              blurs: [{ isEnabled: true, type: "Gaussian", radius: 7 }],
            },
          },
        ],
      },
    };

    const conv = convertSketchToHtml(richSketch, 2, "", "px");
    const textAnnot = conv.layerAnnotations.find((a) => a.name === "物流文案");
    expect(textAnnot?.text_runs).toHaveLength(4);
    expect(textAnnot?.text_runs?.[1]).toEqual({
      text: "18520267278",
      css: { color: "rgba(241,54,133,1)", "text-decoration": "underline" },
    });
    expect(conv.html).toContain('<span style="color:rgba(241,54,133,1);text-decoration:underline">18520267278</span>');

    const shapeAnnot = conv.layerAnnotations.find((a) => a.name === "柔光圆");
    expect(shapeAnnot?.css["background-image"]).toBe(
      "linear-gradient(180deg, rgba(255,220,229,0.8) 0%, rgba(255,220,229,0) 100%)",
    );
    expect(shapeAnnot?.css.filter).toBe("blur(3.5px)");

    const layout = extractStructuredLayoutTree(richSketch, 2, "px");
    expect(layout).toContain('runs:["18520267278" #f13685 underline; "020-23393006" #f13685 underline]');
    expect(layout).toContain("filter:blur(3.5px)");

    const tokens = extractDesignTokensResult(richSketch, { scale: 2, unit: "px" }).tokens;
    expect(tokens).toContain("rgba(241,54,133,1) (#f13685)");
  });
});

describe("lanhu_design scale and unit options", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.listDesigns.mockResolvedValue({
      totalDesigns: 1,
      projectName: "售后",
      source: "detailDetach",
      designs: [{ index: 1, id: "img-1", name: "售后退货包裹汇总", source: "detailDetach", raw: {} }],
      params: { projectId: "proj-1", docId: "img-1", imageId: "img-1" },
    });
    mocks.getSketchJson.mockResolvedValue({
      imageId: "img-1",
      versionId: "v1",
      jsonUrl: "https://cdn.example.com/master.json",
      documentInfo: { id: "img-1", name: "售后退货包裹汇总", versions: [] },
      sketch: masterGoSketch,
    });
  });

  function getHandler() {
    let handler!: (args: Record<string, unknown>) => Promise<Record<string, unknown>>;
    registerDesignTool({
      registerTool: (_name: string, _def: unknown, cb: typeof handler) => {
        handler = cb;
      },
    } as unknown as McpServer);
    return handler;
  }

  it("supports scale=1 for raw 750px design specs and unit=rpx for 750rpx baseline", async () => {
    const handler = getHandler();

    const rawRes = await handler({
      url: "https://lanhuapp.com/web/#/item/project/detailDetach?pid=proj-1&image_id=img-1",
      mode: "analyze",
      include: ["tokens", "layers"],
      scale: 1,
    });
    const rawDesign = (rawRes.structuredContent as Record<string, any>).designs[0];
    const orderRaw = rawDesign.layer_annotations.find((a: any) => a.text === "SF20261028089044");
    expect(orderRaw.css).toMatchObject({
      width: "302px",
      height: "48px",
      "font-size": "32px",
      "line-height": "48px",
      "font-weight": "500",
      color: "rgba(51,51,51,1)",
    });
    expect(rawDesign.scale).toBe(1);
    expect(rawDesign.unit).toBe("px");
    expect(rawDesign.canvas_background).toBe("rgba(245,245,245,1)");
    expect(rawDesign.structured_layout).toContain("302x48px");
    expect(rawDesign.design_tokens).toContain("PingFang SC / 500 / 32px");

    const rpxRes = await handler({
      url: "https://lanhuapp.com/web/#/item/project/detailDetach?pid=proj-1&image_id=img-1",
      mode: "analyze",
      include: ["tokens", "layers"],
      unit: "rpx",
    });
    const rpxDesign = (rpxRes.structuredContent as Record<string, any>).designs[0];
    const orderRpx = rpxDesign.layer_annotations.find((a: any) => a.text === "SF20261028089044");
    expect(orderRpx.css).toMatchObject({
      width: "302rpx",
      height: "48rpx",
      "font-size": "32rpx",
      "line-height": "48rpx",
    });
    expect(rpxDesign.unit).toBe("rpx");
    expect(rpxDesign.structured_layout).toContain("302x48rpx");
    expect(rpxDesign.design_tokens).toContain("PingFang SC / 500 / 32rpx");
  });
});
