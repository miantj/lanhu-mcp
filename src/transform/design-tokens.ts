import type { UnknownRecord } from "../shared/types.js";
import {
  extractArtboardRadius,
  extractRootBackground,
  formatLength,
  inspectUnexportedIconSymbol,
  linearGradient,
  sketchShadow,
  type CssUnit,
} from "./sketch-style.js";
import {
  formatSharedStyle,
  getSketchLayerFrame,
  getSketchLayerType,
  getSketchSharedStyle,
  isMasterGoSketch,
  isRecord,
  isSketchLayerVisible,
  resolveSketchStructure,
} from "./sketch-structure.js";
import {
  cssColorToHex,
  normalizeSketchTextLayer,
  sketchColorToCss,
  type NormalizedSketchTextStyle,
} from "./sketch-text.js";

export interface TokenFormatOptions {
  scale?: number;
  unit?: CssUnit;
}

function asNumber(value: unknown, fallback = 0): number {
  if (typeof value === "number" && Number.isFinite(value)) {
    return value;
  }
  if (typeof value === "string" && value.trim()) {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : fallback;
  }
  return fallback;
}

function asString(value: unknown): string {
  return typeof value === "string" ? value : "";
}

function scaleNum(value: number, scale: number): number {
  return Math.round((value / scale) * 10) / 10;
}

function getDimensions(obj: UnknownRecord): { x: number; y: number; w: number; h: number } {
  const frame = getSketchLayerFrame(obj);
  return {
    x: frame.x,
    y: frame.y,
    w: frame.width,
    h: frame.height,
  };
}

function formatColorToken(css: string): string {
  const hex = cssColorToHex(css);
  if (hex && hex !== css.toLowerCase()) {
    return `${css} (${hex})`;
  }
  return css;
}

function simplifyBorder(border: UnknownRecord, scale = 1, unit: CssUnit = "px"): string | undefined {
  if (border.isEnabled === false) {
    return undefined;
  }
  const color = isRecord(border.color) ? border.color : {};
  const colorStr = sketchColorToCss(color) ?? (asString(color.value) || "unknown");
  const positionMap: Record<string, string> = { 内边框: "inside", 外边框: "outside", 中心边框: "center" };
  const rawPos = asString(border.lineAlignment) || asString(border.position);
  const pos = positionMap[rawPos] ?? (rawPos || "center");
  const rawWidth = border.width ?? border.thickness ?? 1;
  return `${formatLength(asNumber(rawWidth, 1), scale, unit)} ${pos} ${colorStr}`;
}

export type LayerDepth = number | "all";

export interface LayerTreeResult {
  tree: string;
  truncated: boolean;
  depth: LayerDepth;
}

export function extractLayerTreeResult(
  sketch: UnknownRecord,
  maxDepth: LayerDepth = 4,
  options: TokenFormatOptions = {},
): LayerTreeResult {
  const scale = options.scale && options.scale > 0 ? options.scale : 1;
  const unit: CssUnit = options.unit ?? "px";
  const structure = resolveSketchStructure(sketch);
  const textOptions = { allowLegacyLayerName: structure.kind === "info" };

  const lines: string[] = [];
  let truncated = false;

  const formatStyleBrief = (layer: UnknownRecord, style: UnknownRecord): string => {
    const parts: string[] = [];
    const fills = Array.isArray(style.fills) ? style.fills.filter(isRecord) : [];
    for (const fill of fills) {
      if (fill.isEnabled === false) continue;
      const color = isRecord(fill.color) ? fill.color : {};
      if (Object.keys(color).length > 0) {
        const css = sketchColorToCss(color) ?? "rgba(?)";
        parts.push(`fill:${css}`);
      }
      if (fill.gradient) {
        parts.push(`gradient:${asString(isRecord(fill.gradient) ? fill.gradient.type : undefined) || "linear"}`);
      }
    }
    const radius = extractArtboardRadius(layer, scale, unit);
    if (radius) {
      parts.push(`radius:${radius}`);
    }
    const borders = Array.isArray(style.borders) ? style.borders.filter(isRecord) : [];
    if (borders.some((border) => border.isEnabled !== false)) {
      parts.push(`border:${borders.length}`);
    }
    const shadows = Array.isArray(style.shadows) ? style.shadows.filter(isRecord) : [];
    if (shadows.some((shadow) => shadow.isEnabled !== false)) {
      parts.push(`shadow:${shadows.length}`);
    }
    const tokenText = formatSharedStyle(getSketchSharedStyle(layer));
    if (tokenText) parts.push(`token:${tokenText}`);
    return parts.join(" ");
  };

  const walk = (layer: UnknownRecord, depth = 0): void => {
    if (!isSketchLayerVisible(layer)) {
      return;
    }
    if (maxDepth !== "all" && depth > maxDepth) {
      truncated = true;
      return;
    }
    const dimensions = getDimensions(layer);
    const type = getSketchLayerType(layer);
    const name = asString(layer.name) || "?";
    const sublayers = Array.isArray(layer.layers) ? layer.layers.filter(isRecord) : [];
    const style = isRecord(layer.style) ? layer.style : {};
    const w = scale === 1 ? Math.round(dimensions.w) : scaleNum(dimensions.w, scale);
    const h = scale === 1 ? Math.round(dimensions.h) : scaleNum(dimensions.h, scale);
    const x = scale === 1 ? Math.round(dimensions.x) : scaleNum(dimensions.x, scale);
    const y = scale === 1 ? Math.round(dimensions.y) : scaleNum(dimensions.y, scale);
    const unitSuffix = options.unit ? unit : "";
    let line = `${"  ".repeat(depth)}${type}: ${name} (${w}x${h}${unitSuffix} @${x},${y})`;

    if (type === "textLayer") {
      const rawValue = normalizeSketchTextLayer(layer, textOptions).value?.text ?? "";
      const clipped = rawValue.length > 40 ? `${rawValue.slice(0, 40)}...` : rawValue;
      if (clipped) {
        line += ` "${clipped}"`;
      }
    }

    const styleBrief = formatStyleBrief(layer, style);
    if (styleBrief) {
      line += ` [${styleBrief}]`;
    }
    if (sublayers.length > 0) {
      line += ` (${sublayers.length} children)`;
    }
    lines.push(line);

    for (const child of sublayers) {
      walk(child, depth + 1);
    }
  };

  const rootType = structure.kind === "artboard"
    ? "Artboard"
    : structure.kind === "board"
      ? "Board"
      : "Legacy Sketch";
  const rootW = scale === 1 ? Math.round(structure.width) : scaleNum(structure.width, scale);
  const rootH = scale === 1 ? Math.round(structure.height) : scaleNum(structure.height, scale);
  const rootBg = extractRootBackground(structure);
  const rootBgText = rootBg ? ` [bg:${rootBg}]` : "";
  const rootUnitSuffix = options.unit ? unit : "";
  lines.push(`${rootType}: ${structure.name} (${rootW}x${rootH}${rootUnitSuffix})${rootBgText}`);
  lines.push(`Total layers: ${structure.layers.length}`);
  lines.push("");

  for (const layer of structure.layers) {
    walk(layer);
  }
  if (truncated) {
    lines.push("");
    lines.push(`[Layer tree truncated at depth ${maxDepth}; pass layer_depth: "all" for the complete tree.]`);
  }
  return { tree: lines.join("\n"), truncated, depth: maxDepth };
}

export function extractLayerTree(
  sketch: UnknownRecord,
  maxDepth: LayerDepth = 4,
  options: TokenFormatOptions = {},
): string {
  return extractLayerTreeResult(sketch, maxDepth, options).tree;
}

export interface DesignTokensResult {
  tokens: string;
  warnings: string[];
}

export function extractDesignTokensResult(
  sketch: UnknownRecord,
  options: TokenFormatOptions = {},
): DesignTokensResult {
  const scale = options.scale && options.scale > 0 ? options.scale : 1;
  const unit: CssUnit = options.unit ?? "px";
  const structure = resolveSketchStructure(sketch);
  const masterGo = isMasterGoSketch(sketch);
  const textOptions = { allowLegacyLayerName: structure.kind === "info" };
  const colors = new Map<string, number>();
  const fonts = new Map<string, number>();
  const gradients = new Map<string, number>();
  const shadows = new Map<string, number>();
  const radii = new Map<string, number>();
  const borders = new Map<string, number>();
  const sharedStyles = new Map<string, number>();
  const warnings = new Set<string>();

  const addTo = (map: Map<string, number>, key: string): void => {
    map.set(key, (map.get(key) ?? 0) + 1);
  };

  const collectColor = (colorObj: unknown): void => {
    if (!isRecord(colorObj)) return;
    const value = sketchColorToCss(colorObj);
    if (value && !value.includes("undefined") && !value.includes("NaN")) {
      addTo(colors, formatColorToken(value));
    }
  };

  const collectFont = (style: NormalizedSketchTextStyle): void => {
    const name = style.fontFamily ?? style.fontPostScriptName ?? "";
    const weight = style.fontWeight;
    const size = style.fontSize ?? 0;
    if (!name && !size) return;
    const parts: string[] = [];
    if (name) parts.push(name);
    if (weight !== undefined) parts.push(String(weight));
    if (size) parts.push(formatLength(size, scale, unit));
    addTo(fonts, parts.join(" / "));
  };

  const collectSharedStyle = (layer: UnknownRecord): void => {
    const shared = getSketchSharedStyle(layer);
    if (!shared) return;
    if (shared.fill) addTo(sharedStyles, `fill: ${shared.fill}`);
    if (shared.stroke) addTo(sharedStyles, `stroke: ${shared.stroke}`);
    if (shared.text) addTo(sharedStyles, `text: ${shared.text}`);
  };

  // Include root canvas background color/gradient
  const rootBg = extractRootBackground(structure);
  if (rootBg) {
    if (rootBg.startsWith("linear-gradient")) {
      addTo(gradients, rootBg);
    } else if (!rootBg.includes("undefined") && !rootBg.includes("NaN")) {
      addTo(colors, formatColorToken(rootBg));
    }
  }
  collectSharedStyle(structure.root);

  const walk = (layer: UnknownRecord): void => {
    if (!isSketchLayerVisible(layer)) return;

    const style = isRecord(layer.style) ? layer.style : {};
    const fills = Array.isArray(style.fills) ? style.fills.filter(isRecord) : [];
    const borderList = Array.isArray(style.borders) ? style.borders.filter(isRecord) : [];
    const shadowList = Array.isArray(style.shadows) ? style.shadows.filter(isRecord) : [];
    const type = getSketchLayerType(layer);

    collectSharedStyle(layer);

    const image = isRecord(layer.image) ? layer.image : undefined;
    const images = isRecord(layer.images) ? layer.images : undefined;
    const hasExportedSlice = Boolean(
      (image && (typeof image.imageUrl === "string" || typeof image.svgUrl === "string")) ||
      (images && (typeof images.png_xxxhd === "string" || typeof images.svg === "string")),
    );

    if (masterGo && !hasExportedSlice) {
      const iconCheck = inspectUnexportedIconSymbol(layer);
      if (iconCheck.isIcon) {
        if (iconCheck.color) addTo(colors, formatColorToken(iconCheck.color));
        if (iconCheck.sharedStyle) {
          if (iconCheck.sharedStyle.fill) addTo(sharedStyles, `fill: ${iconCheck.sharedStyle.fill}`);
          if (iconCheck.sharedStyle.stroke) addTo(sharedStyles, `stroke: ${iconCheck.sharedStyle.stroke}`);
        }
        return;
      }
    }

    // Collect fill colors and gradients
    for (const fill of fills) {
      if (fill.isEnabled === false) continue;
      if (fill.gradient) {
        const simplified = linearGradient(fill.gradient);
        if (simplified) addTo(gradients, simplified);
      } else {
        if (isRecord(fill.color)) collectColor(fill.color);
      }
    }

    // Collect border colors
    for (const border of borderList) {
      if (border.isEnabled === false) continue;
      const simplified = simplifyBorder(border, scale, unit);
      if (simplified) addTo(borders, simplified);
    }

    // Collect shadow tokens
    for (const shadow of shadowList) {
      if (shadow.isEnabled === false) continue;
      const simplified = sketchShadow(shadow, scale, unit);
      if (simplified) addTo(shadows, simplified);
    }

    // Collect border radius (supports both layer.radius and MasterGo paths[0].radius)
    const radius = extractArtboardRadius(layer, scale, unit);
    if (radius) {
      addTo(radii, radius);
    }

    if (type === "textLayer") {
      const normalized = normalizeSketchTextLayer(layer, textOptions);
      for (const warning of normalized.tokenWarnings) warnings.add(warning);
      if (normalized.value) {
        for (const run of normalized.value.runs) {
          collectColor(run.color);
          collectFont(run);
        }
      }
    }

    // Exported slice symbols are self-contained assets; skip descending into internal vector fragments.
    if (hasExportedSlice) return;

    const children = Array.isArray(layer.layers) ? layer.layers.filter(isRecord) : [];
    for (const child of children) walk(child);
  };

  for (const layer of structure.layers) walk(layer);

  const sortedEntries = (map: Map<string, number>): [string, number][] =>
    [...map.entries()].sort((a, b) => b[1] - a[1]);

  const formatSection = (title: string, map: Map<string, number>): string => {
    if (map.size === 0) return "";
    const lines = [`${title} (${map.size} unique):`];
    for (const [key, count] of sortedEntries(map)) {
      lines.push(`  ${key} x${count}`);
    }
    return lines.join("\n");
  };

  const sections = [
    formatSection("Colors", colors),
    formatSection("Fonts", fonts),
    formatSection("Gradients", gradients),
    formatSection("Shadows", shadows),
    formatSection("Borders", borders),
    formatSection("Border Radius", radii),
    formatSection("Design System Styles", sharedStyles),
  ].filter(Boolean);

  const header = scale !== 1 || unit !== "px"
    ? `=== Design Tokens (scale: @${scale}x, unit: ${unit}) ===`
    : "=== Design Tokens ===";
  const tokens = sections.length === 0
    ? ""
    : `${header}\n\n${sections.join("\n\n")}`;
  return { tokens, warnings: [...warnings] };
}

export function extractDesignTokens(
  sketch: UnknownRecord,
  options: TokenFormatOptions = {},
): string {
  return extractDesignTokensResult(sketch, options).tokens;
}
