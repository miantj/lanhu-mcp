import { describe, expect, it } from "vitest";
import { extractFullAnnotationsFromSketch } from "../src/transform/sketch-annotations.js";
import { convertSketchToHtml, extractSketchLayerAnalysis } from "../src/transform/sketch-to-html.js";

const artboardSketch = {
  device: "iPhone 12 @2x",
  artboard: {
    name: "首页",
    frame: { width: 375, height: 812, x: 0, y: 0 },
    layers: [
      {
        type: "textLayer",
        name: "当前地区总采样",
        visible: true,
        opacity: 1,
        frame: { x: 108, y: 53.5, width: 71.5, height: 10 },
        style: {
          fills: [
            { color: { r: 140, g: 140, b: 140, a: 1, value: "rgba(140,140,140,1)" }, isEnabled: true },
          ],
          borders: [],
          shadows: [],
        },
        text: {
          value: "当前地区总采样：14次",
          style: {
            color: { r: 140, g: 140, b: 140, a: 1, value: "rgba(140,140,140,1)" },
            content: "当前地区总采样：14次",
            font: {
              type: "Medium",
              postScriptName: "PingFang SC-Medium",
              name: "PingFang SC",
              size: 14,
              bold: false,
              italic: false,
              align: "left",
              letterSpacing: { value: 0, unit: "pixels" },
              lineHeight: { value: 20, unit: "pixels" },
            },
          },
          styles: [],
        },
      },
      {
        type: "textLayer",
        name: "首页",
        visible: true,
        opacity: 1,
        frame: { x: 23, y: 380, width: 10, height: 7 },
        style: {
          fills: [
            { color: { r: 38, g: 38, b: 38, a: 1, value: "rgba(38,38,38,1)" }, isEnabled: true },
          ],
          borders: [],
          shadows: [],
        },
        text: {
          value: "首页",
          style: {
            color: { r: 38, g: 38, b: 38, a: 1, value: "rgba(38,38,38,1)" },
            content: "首页",
            font: {
              type: "Bold",
              postScriptName: "PingFang SC-Bold",
              name: "PingFang SC",
              size: 10,
              bold: true,
              italic: false,
              align: "left",
              letterSpacing: { value: 0, unit: "pixels" },
              lineHeight: { value: 14, unit: "pixels" },
            },
          },
          styles: [],
        },
      },
    ],
  },
};

export { artboardSketch };

describe("artboard sketch annotations", () => {
  it("extracts font info from text.style.font path", () => {
    const annotations = extractFullAnnotationsFromSketch(artboardSketch, 2.0);
    expect(annotations).toContain("font-family: PingFang SC");
    expect(annotations).toContain("font-size: 7px");
    expect(annotations).toContain("当前地区总采样：14次");
  });

  it("extracts bold font correctly", () => {
    const annotations = extractFullAnnotationsFromSketch(artboardSketch, 2.0);
    expect(annotations).toContain("font-weight: bold");
    expect(annotations).toContain("首页");
  });

  it("includes font in design summary", () => {
    const annotations = extractFullAnnotationsFromSketch(artboardSketch, 2.0);
    expect(annotations).toContain("字体/字号:");
    expect(annotations).toContain("PingFang SC");
  });

  it("preserves numeric weights and scales shape effects without reporting full opacity as 1%", () => {
    const text = artboardSketch.artboard.layers[0];
    const style = { ...text.text.style, font: { ...text.text.style.font, fontWeight: 600 } };
    const shape = { name: "Panel", type: "shapeLayer", opacity: 1, frame: text.frame,
      style: { shadows: [{ x: 4, y: 2, blur: 8, color: { value: "#111" } }] } };
    const sketch = { artboard: { frame: { width: 750 }, layers: [shape, { ...text, text: { ...text.text, style } }] } };
    const annotations = extractFullAnnotationsFromSketch(sketch, 2);
    expect(annotations).toContain("画布尺寸: 375x31.8");
    expect(annotations).toContain("font-weight: 600");
    expect(annotations).toContain("box-shadow: 2px 1px 4px 0px #111");
    expect(annotations).not.toContain("opacity: 1%");
  });

  it("extracts text color from text.style.color", () => {
    const annotations = extractFullAnnotationsFromSketch(artboardSketch, 2.0);
    expect(annotations).toContain("rgba(140,140,140,1)");
  });
});

describe("artboard sketch-to-html", () => {
  it("keeps canvas coordinates, styled containers and exported slices without duplicating their contents", () => {
    const frame = { left: 40, top: 80, width: 300, height: 120 };
    const text = artboardSketch.artboard.layers[0];
    const color = { value: "#123456" };
    const sketch = { artboard: { layers: [{ type: "artboard", name: "Card", frame, layers: [
      { type: "artboard", frame, isVisible: false, layers: [text] },
      { type: "artboard", frame, name: "Icon", image: { svgUrl: "https://cdn.example.com/icon.svg" }, layers: [text] },
      { type: "groupLayer", layers: [{ type: "symbolInstence", name: "Badge", frame, radius: [8, 8, 8, 8],
        opacity: 0.5, clipped: true, style: {
          fills: [{ isEnabled: false, color: { value: "red" } }, { color }],
          borders: [{ thickness: 2, color }], shadows: [{ x: 0, y: 2, blur: 6, color }],
        }, layers: [text] }] },
    ] }] } };
    const { html, layerAnnotations } = convertSketchToHtml(sketch, 2);
    expect(extractSketchLayerAnalysis(sketch, 2).layerAnnotations).toEqual(layerAnnotations);
    expect(layerAnnotations.map(a => a.name)).toEqual(["Card", "Badge", text.name, "Icon"]);
    expect(layerAnnotations[1].css).toMatchObject({
      "background-color": "#123456", "border-radius": "4px", overflow: "hidden", opacity: "0.5",
      border: "1px solid #123456", "box-shadow": "0px 1px 3px 0px #123456",
    });
    expect(layerAnnotations[2].css).toMatchObject({ left: "54px", top: "26.8px", "font-size": "7px" });
    expect(layerAnnotations[3].slice_url).toBe("https://cdn.example.com/icon.svg");
    expect(html).toContain("background-color:#123456");
    expect(html).toMatch(/\.el2\{[^}]*opacity:0\.5[^}]*overflow:hidden/);
    expect(html).toMatch(/\.el3\{[^}]*left:33px;top:-14\.2px/);
    expect(html).toMatch(/title="Badge"[^>]*>\s*<div class="el3"[^>]*>[^<]+<\/div>\s*<\/div>\s*<img class="el4"/);
    expect(html.match(/<img /g)).toHaveLength(1);
  });

  it("keeps all slice URLs when a generated suffix is already taken", () => {
    const layers = ["icon", "icon", "icon_3"].map((name, i) => ({
      name, type: "bitmapLayer", frame: { width: 20, height: 20 },
      image: { imageUrl: `https://cdn.example.com/${i}.png` },
    }));
    const { imageUrlMapping } = convertSketchToHtml({ artboard: { layers } });
    expect(Object.values(imageUrlMapping).sort()).toEqual(layers.map(layer => layer.image.imageUrl));
  });

  it("reads artboard linear stops and skips disabled fills", () => {
    const gradient = { type: 0, from: { x: 0.5, y: 0 }, to: { x: 0.5, y: 1 }, stops: [
      { position: 0.8, color: { value: "transparent" } }, { position: 1, color: { value: "#111" } },
    ] };
    const layer = { type: "artboard", frame: { width: 720, height: 400 }, style: { fills: [{ gradient }] } };
    const [a] = extractSketchLayerAnalysis({ artboard: { layers: [layer] } }).layerAnnotations;
    expect(a.css["background-image"]).toBe("linear-gradient(180deg, transparent 80%, #111 100%)");
  });

  it("produces HTML from artboard format sketch", () => {
    const result = convertSketchToHtml(artboardSketch, 2.0);
    expect(result.html).toContain("<!DOCTYPE html>");
    expect(result.html).toContain("当前地区总采样：14次");
    expect(result.html).toContain("首页");
  });

  it("extracts font CSS from artboard text layers", () => {
    const result = convertSketchToHtml(artboardSketch, 2.0);
    expect(result.html).toContain("font-size:7px");
    expect(result.html).toContain('font-family:"PingFang SC"');
  });

  it("sets correct board dimensions from artboard.frame", () => {
    const result = convertSketchToHtml(artboardSketch, 2.0);
    expect(result.html).toContain("width:187.5px");
    expect(result.html).toContain("height:406px");
  });

  it("generates layer annotations for artboard layers", () => {
    const result = convertSketchToHtml(artboardSketch, 2.0);
    expect(result.layerAnnotations.length).toBe(2);
    const textAnnot = result.layerAnnotations.find((a) => a.name === "当前地区总采样");
    expect(textAnnot).toBeDefined();
    expect(textAnnot!.text).toBe("当前地区总采样：14次");
    expect(textAnnot!.css["font-size"]).toBe("7px");
  });
});
