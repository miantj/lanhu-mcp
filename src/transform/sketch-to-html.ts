import type { UnknownRecord } from "../shared/types.js";
import { minifyHtml } from "../shared/html.js";
import { artboardOpacity, artboardStyle } from "./sketch-style.js";
import {
  getSketchLayerFrame,
  getSketchLayerType,
  hasVisibleSketchLayerData,
  isSketchLayerVisible,
  resolveSketchStructure,
} from "./sketch-structure.js";
import {
  collectSketchTextWarnings,
  normalizeSketchTextLayer,
  sketchColorToCss,
  type SketchTextSource,
} from "./sketch-text.js";

export interface LayerAnnotation {
  name: string;
  type: string;
  css: Record<string, string>;
  text?: string;
  text_source?: SketchTextSource;
  slice_url?: string;
}

export interface SketchToHtmlResult {
  html: string;
  imageUrlMapping: Record<string, string>;
  layerAnnotations: LayerAnnotation[];
  warnings: string[];
}

function isRecord(value: unknown): value is UnknownRecord {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function px(value: unknown, scale: number): number {
  if (value == null) return 0;
  return Math.round((Number(value) / scale) * 10) / 10;
}

function colorCss(c: unknown, opacity = 100): string | null {
  return isRecord(c) ? sketchColorToCss(c, opacity) ?? null : null;
}

function getOpacity(layer: UnknownRecord): number {
  const bo = isRecord(layer.blendOptions) ? layer.blendOptions : {};
  if ("opacity" in bo) {
    const op = bo.opacity;
    return isRecord(op) ? Number(op.value ?? 100) : Number(op ?? 100);
  }
  return 100;
}

function extractBorderRadius(layer: UnknownRecord, scale: number): string | null {
  const path = isRecord(layer.path) ? layer.path : {};
  const comps = Array.isArray(path.pathComponents) ? path.pathComponents : [];
  if (comps.length === 0) return null;
  const origin = isRecord(comps[0]) && isRecord(comps[0].origin) ? comps[0].origin : {};
  const radii = Array.isArray(origin.radii) ? origin.radii : null;
  if (!radii) return null;
  const r = radii.map((v: unknown) => px(v, scale));
  if (new Set(r).size === 1 && r[0] > 0) return `${r[0]}px`;
  if (r.some((v: number) => v > 0)) return `${r[0]}px ${r[1]}px ${r[2]}px ${r[3]}px`;
  return null;
}

function extractShadow(effects: UnknownRecord, scale: number): string | null {
  const shadows: string[] = [];
  for (const key of ["dropShadow", "innerShadow"] as const) {
    const fx = isRecord(effects[key]) ? effects[key] : null;
    if (!fx || !(fx as UnknownRecord).enabled) continue;
    const fxRec = fx as UnknownRecord;
    const c = isRecord(fxRec.color) ? fxRec.color : {};
    let color = colorCss(c);
    if (!color) continue;

    const opObj = fxRec.opacity;
    const opVal = isRecord(opObj) ? Number(opObj.value ?? 100) : 100;
    if (opVal < 100) {
      const r = Math.round(Number(c.red ?? c.r ?? 0));
      const g = Math.round(Number(c.green ?? c.g ?? 0));
      const b = Math.round(Number(c.blue ?? c.b ?? 0));
      color = `rgba(${r},${g},${b},${Math.round((opVal / 100) * 100) / 100})`;
    }

    const angleObj = fxRec.localLightingAngle;
    const angleDeg = isRecord(angleObj) ? Number(angleObj.value ?? 90) : 90;
    const angleRad = (angleDeg * Math.PI) / 180;
    const dist = px(fxRec.distance ?? 0, scale);
    const blur = px(fxRec.blur ?? 0, scale);
    const spread = px(fxRec.chokeMatte ?? 0, scale);
    const ox = Math.round(-dist * Math.cos(angleRad) * 10) / 10;
    const oy = Math.round(dist * Math.sin(angleRad) * 10) / 10;

    const inset = key === "innerShadow" ? "inset " : "";
    const spreadStr = spread ? ` ${spread}px` : "";
    shadows.push(`${inset}${ox}px ${oy}px ${blur}px${spreadStr} ${color}`);
  }
  return shadows.length > 0 ? shadows.join(",") : null;
}

function extractBorder(effects: UnknownRecord, scale: number): string | null {
  const stroke = isRecord(effects.frameFX)
    ? effects.frameFX
    : isRecord(effects.solidFill)
      ? effects.solidFill
      : null;
  if (!stroke || !(stroke as UnknownRecord).enabled) return null;
  const s = stroke as UnknownRecord;
  const size = px(s.size ?? 1, scale);
  const c = isRecord(s.color) ? s.color : {};
  const color = colorCss(c);
  return color ? `${size}px solid ${color}` : null;
}

function safeAttr(text: string): string {
  return text.replace(/"/g, "&quot;");
}

function safeContent(text: string): string {
  return text.replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/\r/g, "\n");
}

interface FlatLayer extends UnknownRecord {
  __visible: true;
  __parentIndex?: number;
}

function flattenLayers(rawLayers: unknown[], scale: number): FlatLayer[] {
  const result: FlatLayer[] = [];

  const flatten = (layer: unknown): void => {
    if (!isRecord(layer)) return;
    if (layer.visible === false) return;

    const w = Number(layer.width ?? 0) || 0;
    const h = Number(layer.height ?? 0) || 0;
    if (w === 0 && h === 0) {
      const children = Array.isArray(layer.layers) ? layer.layers : [];
      for (let i = children.length - 1; i >= 0; i--) flatten(children[i]);
      return;
    }

    const ltype = String(layer.type ?? "");
    if (ltype === "layerSection") {
      const images = isRecord(layer.images) ? layer.images : {};
      if (images.png_xxxhd || images.svg) {
        result.push(layer as FlatLayer);
      } else {
        const children = Array.isArray(layer.layers) ? layer.layers : [];
        for (let i = children.length - 1; i >= 0; i--) flatten(children[i]);
      }
      return;
    }

    result.push(layer as FlatLayer);
  };

  for (let i = rawLayers.length - 1; i >= 0; i--) {
    flatten(rawLayers[i]);
  }
  return result;
}

function flattenArtboardLayers(rawLayers: unknown[]): FlatLayer[] {
  const result: FlatLayer[] = [];
  const flatten = (layer: unknown, parentIndex?: number): void => {
    if (!isRecord(layer) || !isSketchLayerVisible(layer)) return;
    // Lanhu frames are already canvas-relative, even inside nested artboards.
    const { x, y, width, height } = getSketchLayerFrame(layer);
    const type = getSketchLayerType(layer);
    const image = isRecord(layer.image) ? layer.image : {};
    const url = image.imageUrl || image.svgUrl;
    if (width || height) {
      const mapped: FlatLayer = {
        ...layer, type, left: x, top: y, width, height, __visible: true, __parentIndex: parentIndex,
      };
      if (url) mapped.images = image.imageUrl ? { png_xxxhd: url } : { svg: url };
      parentIndex = result.push(mapped) - 1;
      // Exported slices and compound vector paths already include their children.
      if (url || !["artboard", "groupLayer", "symbolInstence", "symbolInstance", "layerSection"].includes(type)) return;
    }
    const children = Array.isArray(layer.layers) ? layer.layers : [];
    for (let i = children.length - 1; i >= 0; i--) flatten(children[i], parentIndex);
  };
  for (let i = rawLayers.length - 1; i >= 0; i--) flatten(rawLayers[i]);
  return result;
}

function flattenLegacyInfoLayers(rawLayers: unknown[]): FlatLayer[] {
  const result: FlatLayer[] = [];

  const flatten = (layer: unknown): void => {
    if (!isRecord(layer) || layer.visible === false || layer.isVisible === false) return;

    const frame = getSketchLayerFrame(layer);
    const type = getSketchLayerType(layer);
    const children = Array.isArray(layer.layers) ? layer.layers : [];
    const ddsImage = isRecord(layer.ddsImage) ? layer.ddsImage : {};
    const image = isRecord(layer.image) ? layer.image : {};
    const imageUrl = String(
      ddsImage.imageUrl ?? ddsImage.svgUrl ?? image.imageUrl ?? image.svgUrl ?? "",
    );

    if (["groupLayer", "layerSection", "symbolInstence"].includes(type) && !imageUrl) {
      for (let index = children.length - 1; index >= 0; index--) flatten(children[index]);
      return;
    }
    if (frame.width === 0 && frame.height === 0 && !imageUrl) {
      for (let index = children.length - 1; index >= 0; index--) flatten(children[index]);
      return;
    }

    const mapped: UnknownRecord = {
      ...layer,
      type,
      left: frame.x,
      top: frame.y,
      width: frame.width,
      height: frame.height,
      __visible: true,
    };

    if (imageUrl) {
      mapped.images = {
        ...(isRecord(layer.images) ? layer.images : {}),
        [imageUrl.endsWith(".svg") ? "svg" : "png_xxxhd"]: imageUrl,
      };
    }

    if (!isRecord(mapped.fill)) {
      const style = isRecord(layer.style) ? layer.style : {};
      const fills = Array.isArray(layer.fills)
        ? layer.fills.filter(isRecord)
        : Array.isArray(style.fills)
          ? style.fills.filter(isRecord)
          : [];
      const fill = fills.find((entry) => entry.isEnabled !== false);
      if (fill && isRecord(fill.color)) mapped.fill = { color: fill.color };
    }

    result.push(mapped as FlatLayer);
  };

  for (let index = rawLayers.length - 1; index >= 0; index--) flatten(rawLayers[index]);
  return result;
}

function analyzeSketch(
  sketchData: UnknownRecord,
  designScale = 2.0,
  designImgUrl = "",
  renderHtml = true,
): SketchToHtmlResult {
  const scale = designScale || 2.0;
  const structure = resolveSketchStructure(sketchData);
  const boardW = px(structure.width || 750, scale);
  const boardH = px(structure.height || 1334, scale);
  const layers = structure.kind === "board"
    ? flattenLayers(structure.layers, scale)
    : structure.kind === "artboard"
      ? flattenArtboardLayers(structure.layers)
      : flattenLegacyInfoLayers(structure.layers);

  if (hasVisibleSketchLayerData(structure.layers) && layers.length === 0) {
    throw new Error(
      `Unsupported Sketch ${structure.kind} layer structure: ` +
      "found visible layer data but no renderable layers.",
    );
  }

  const cssRules: string[] = [];
  const htmlParts: string[] = [];
  let openParent: number | undefined;
  const imageUrlMapping: Record<string, string> = {};
  if (designImgUrl) imageUrlMapping["./assets/designs/design.png"] = designImgUrl;
  const layerAnnotations: LayerAnnotation[] = [];
  const warnings = collectSketchTextWarnings(sketchData);
  const textOptions = { allowLegacyLayerName: structure.kind === "info" };

  for (let idx = 0; idx < layers.length; idx++) {
    const L = layers[idx];
    const cls = `el${idx + 1}`;
    const ltype = String(L.type ?? "");
    const name = String(L.name ?? "");
    const left = px(L.left ?? 0, scale);
    const top = px(L.top ?? 0, scale);
    const w = px(L.width ?? 0, scale);
    const h = px(L.height ?? 0, scale);

    const isArtboard = structure.kind === "artboard";
    const opacity = isArtboard ? artboardOpacity(L) : getOpacity(L);
    const effects = isRecord(L.layerEffects) ? L.layerEffects : {};

    const annot: LayerAnnotation = {
      name,
      type: ltype,
      css: {
        position: "absolute",
        left: `${left}px`,
        top: `${top}px`,
        width: `${w}px`,
        height: `${h}px`,
      },
    };

    if (opacity < 100) annot.css.opacity = String(Math.round(opacity * 10) / 1000);

    const br = extractBorderRadius(L, scale);
    if (br) annot.css["border-radius"] = br;

    const shadow = extractShadow(effects, scale);
    if (shadow) {
      annot.css["box-shadow"] = shadow;
    }

    const border = extractBorder(effects, scale);
    if (border) {
      annot.css.border = border;
    }

    let textContent = "";
    let isSlice = false;
    let sliceUrl = "";

    const images = isRecord(L.images) ? L.images : {};
    if (images.png_xxxhd || images.svg) {
      isSlice = true;
      sliceUrl = String(images.png_xxxhd ?? images.svg ?? "");
      const extension = images.png_xxxhd ? "png" : "svg";
      const localName = name.replace(/[\\/ ]/g, "_");
      let localPath = `./assets/slices/${localName}.${extension}`;
      let suffix = idx + 1;
      while (imageUrlMapping[localPath] && imageUrlMapping[localPath] !== sliceUrl) {
        localPath = `./assets/slices/${localName}_${suffix++}.${extension}`;
      }
      imageUrlMapping[localPath] = sliceUrl;
      annot.slice_url = sliceUrl;
    }

    if (isArtboard && !isSlice) {
      Object.assign(annot.css, artboardStyle(L, scale));
    }

    if (ltype === "textLayer") {
      const normalized = normalizeSketchTextLayer(L, textOptions).value;
      const textStyle = normalized?.style ?? {};
      textContent = normalized?.text ?? "";
      if (normalized) {
        annot.text = textContent;
        annot.text_source = normalized.source;
      }
      const textColor = colorCss(textStyle.color, isArtboard ? 100 : opacity);
      if (textColor) annot.css.color = textColor;
      const fontSize = px(textStyle.fontSize, scale);
      if (fontSize) annot.css["font-size"] = `${fontSize}px`;
      if (normalized?.fontName) annot.css["font-family"] = normalized.fontName;
      if (textStyle.fontWeight !== undefined) annot.css["font-weight"] = String(textStyle.fontWeight);
      if (textStyle.italic) annot.css["font-style"] = "italic";
      if (textStyle.alignment && textStyle.alignment !== "left") annot.css["text-align"] = textStyle.alignment;
      const letterSpacing = px(textStyle.letterSpacing, scale);
      if (letterSpacing) annot.css["letter-spacing"] = `${letterSpacing}px`;
      let lineHeight = px(textStyle.lineHeight, scale);
      if (!lineHeight && h > 0 && fontSize > 0) {
        const lineCount = textContent.split(/\r\n|\r|\n/).filter(Boolean).length;
        if (lineCount > 1) lineHeight = Math.round((h / lineCount) * 10) / 10;
      }
      annot.css["line-height"] = lineHeight ? `${lineHeight}px` : "1";
    } else if (!isSlice) {
      const fill = isRecord(L.fill) ? L.fill : {};
      const fillColor = colorCss(isRecord(fill.color) ? fill.color : null, opacity);
      if (fillColor) {
        annot.css["background-color"] = fillColor;
      }
    }

    if (renderHtml) {
      // Only rendered CSS is parent-relative; MCP annotations stay canvas-relative.
      const css = { ...annot.css };
      if (openParent !== undefined) {
        const parent = layerAnnotations[openParent].css;
        const borderWidth = parseFloat(parent.border) || 0;
        css.left = `${px(left - parseFloat(parent.left) - borderWidth, 1)}px`;
        css.top = `${px(top - parseFloat(parent.top) - borderWidth, 1)}px`;
      }
      const props = Object.entries(css)
        .filter(([, value]) => !/[{};<>\\]|url\s*\(/i.test(value))
        .map(([key, value]) => key === "font-family"
          ? `font-family:"${value.replace(/"/g, "")}","PingFang SC","Microsoft YaHei","Hiragino Sans GB",sans-serif`
          : `${key}:${value}`);
      if (br) props.push("overflow:hidden");
      if (ltype === "textLayer") props.push("z-index:10;white-space:pre-wrap;overflow:hidden;word-break:break-all");
      else if (isSlice && !isArtboard) props.push("z-index:5");
      cssRules.push(`.${cls}{${props.join(";")}}`);

      const safeName = safeAttr(name);
      const cssData = Object.entries(annot.css)
        .map(([k, v]) => `${k}: ${v}`)
        .join("; ");
      const safeCss = safeAttr(cssData);

      const nextParent = isArtboard ? layers[idx + 1]?.__parentIndex : undefined;
      if (nextParent === idx) {
        htmlParts.push(`<div class="${cls}" title="${safeName}" data-css="${safeCss}">`);
        openParent = idx;
      } else if (isSlice && !textContent) {
        htmlParts.push(
          `<img class="${cls}" title="${safeName}" data-css="${safeCss}" src="${safeAttr(sliceUrl)}" referrerpolicy="no-referrer" />`,
        );
      } else {
        htmlParts.push(
          `<div class="${cls}" title="${safeName}" data-css="${safeCss}">${safeContent(textContent)}</div>`,
        );
      }
      while (openParent !== undefined && openParent !== nextParent) {
        htmlParts.push("</div>");
        openParent = layers[openParent].__parentIndex;
      }
    }

    layerAnnotations.push(annot);
  }

  const html = renderHtml
    ? `<!DOCTYPE html><html><head><meta charset="UTF-8">` +
      `<meta name="referrer" content="no-referrer">` +
      `<meta name="viewport" content="width=device-width,initial-scale=1.0">` +
      `<title>Design</title><style>` +
      `*{margin:0;padding:0;box-sizing:border-box}img{display:block}` +
      `.design{position:relative;width:${boardW}px;height:${boardH}px;overflow:hidden;margin:0 auto}\n` +
      cssRules.join("\n") +
      `</style></head><body><div class="design">\n` +
      htmlParts.join("\n") +
      `\n</div></body></html>`
    : "";

  return { html, imageUrlMapping, layerAnnotations, warnings };
}

export function extractSketchLayerAnalysis(
  sketchData: UnknownRecord,
  designScale = 2.0,
): SketchToHtmlResult {
  return analyzeSketch(sketchData, designScale, "", false);
}

export function extractSketchLayerAnnotations(
  sketchData: UnknownRecord,
  designScale = 2.0,
): LayerAnnotation[] {
  return extractSketchLayerAnalysis(sketchData, designScale).layerAnnotations;
}

export function convertSketchToHtml(
  sketchData: UnknownRecord,
  designScale = 2.0,
  designImgUrl = "",
): SketchToHtmlResult {
  return analyzeSketch(sketchData, designScale, designImgUrl);
}

export function convertSketchToHtmlMinified(
  sketchData: UnknownRecord,
  designScale = 2.0,
  designImgUrl = "",
): SketchToHtmlResult {
  const result = convertSketchToHtml(sketchData, designScale, designImgUrl);
  return { ...result, html: minifyHtml(result.html) };
}

export function inferDesignScale(deviceString: string): number {
  if (deviceString.includes("@3x")) return 3.0;
  if (deviceString.includes("@1x")) return 1.0;
  return 2.0;
}
