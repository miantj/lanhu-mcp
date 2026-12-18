import type { UnknownRecord } from "../shared/types.js";
import {
  getSketchLayerFrame,
  getSketchLayerType,
  getSketchSharedStyle,
  isIconCandidateLayerType,
  isRecord,
  isSketchLayerVisible,
  type SketchSharedStyle,
  type SketchStructure,
} from "./sketch-structure.js";
import { sketchColorToCss } from "./sketch-text.js";

export type CssUnit = "px" | "rpx";

export interface SliceEntry {
  imageUrl?: string;
  svgUrl?: string;
}

export interface UnexportedIconInfo {
  isIcon: boolean;
  color?: string;
  sharedStyle?: SketchSharedStyle;
}

function enabled(items: unknown): UnknownRecord[] {
  return Array.isArray(items) ? items.filter(isRecord).filter(item => item.isEnabled !== false) : [];
}

function color(item: UnknownRecord, opacity = 100): string | undefined {
  return isRecord(item.color) ? sketchColorToCss(item.color, opacity) : undefined;
}

function itemOpacity(item: UnknownRecord): number {
  const op = item.opacity;
  if (typeof op !== "number" || !Number.isFinite(op)) return 100;
  return Math.max(0, Math.min(100, op <= 1 ? op * 100 : op));
}

export function formatLength(value: unknown, scale: number, unit: CssUnit = "px"): string {
  const n = Number(value);
  return `${Number.isFinite(n) ? Math.round(n / scale * 10) / 10 : 0}${unit}`;
}

function parseRadiusCandidate(candidate: unknown): number[] | undefined {
  if (typeof candidate === "number" && Number.isFinite(candidate) && candidate > 0) {
    return [candidate];
  }
  if (Array.isArray(candidate) && candidate.length > 0 && candidate.length <= 4) {
    const nums = candidate.map((v) => Number(v));
    if (nums.every(Number.isFinite) && nums.some((n) => n > 0)) {
      return nums;
    }
  }
  if (isRecord(candidate)) {
    const keys = ["topLeft", "topRight", "bottomRight", "bottomLeft"] as const;
    if (keys.some((k) => k in candidate)) {
      const nums = keys.map((k) => Number(candidate[k] ?? 0));
      if (nums.every(Number.isFinite) && nums.some((n) => n > 0)) {
        return nums;
      }
    }
  }
  return undefined;
}

export function extractArtboardRadiusValues(layer: UnknownRecord): number[] | undefined {
  const direct = parseRadiusCandidate(layer.radius) ?? parseRadiusCandidate(layer.cornerRadius);
  if (direct) return direct;
  if (Array.isArray(layer.paths)) {
    for (const p of layer.paths) {
      if (!isRecord(p)) continue;
      const fromPath = parseRadiusCandidate(p.radius);
      if (fromPath) return fromPath;
    }
  }
  return undefined;
}

export function extractArtboardRadius(
  layer: UnknownRecord,
  scale: number,
  unit: CssUnit = "px",
): string | undefined {
  const radii = extractArtboardRadiusValues(layer);
  if (!radii) return undefined;
  const values = radii.map((r) => formatLength(r, scale, unit));
  return new Set(values).size === 1 ? values[0] : values.join(" ");
}

export function linearGradient(gradient: unknown, fillOpacity = 100): string | undefined {
  if (!isRecord(gradient) || !isRecord(gradient.from) || !isRecord(gradient.to)) return;
  if (gradient.type != null && !["0", "linear"].includes(String(gradient.type))) return;
  const dx = Number(gradient.to.x) - Number(gradient.from.x);
  const dy = Number(gradient.to.y) - Number(gradient.from.y);
  if (!Number.isFinite(dx + dy) || (!dx && !dy)) return;
  const angle = (Math.round(Math.atan2(dx, -dy) * 180 / Math.PI) + 360) % 360;
  const stops: string[] = [];
  for (const stop of enabled(gradient.stops ?? gradient.colorStops)) {
    const css = color(stop, fillOpacity);
    const position = Number(stop.position);
    if (!css || !Number.isFinite(position)) return;
    stops.push(`${css} ${Math.round(position * 10000) / 100}%`);
  }
  if (stops.length >= 2) return `linear-gradient(${angle}deg, ${stops.join(", ")})`;
}

export function sketchShadow(shadow: UnknownRecord, scale: number, unit: CssUnit = "px"): string | undefined {
  const css = color(shadow);
  if (shadow.isEnabled === false || !css) return;
  const values = [shadow.x ?? shadow.offsetX, shadow.y ?? shadow.offsetY, shadow.blur ?? shadow.blurRadius, shadow.spread];
  return `${shadow.inset ? "inset " : ""}${values.map(v => formatLength(v, scale, unit)).join(" ")} ${css}`;
}

export function artboardOpacity(layer: UnknownRecord): number {
  const opacity = layer.opacity;
  if (typeof opacity !== "number" || !Number.isFinite(opacity)) return 100;
  return Math.max(0, Math.min(100, opacity <= 1 ? opacity * 100 : opacity));
}

export function extractRootBackground(structure: SketchStructure): string | undefined {
  const root = structure.root;
  if (isRecord(root.style) && root.style.isEnabled !== false) {
    for (const fill of enabled(root.style.fills)) {
      const gradient = linearGradient(fill.gradient);
      if (gradient) return gradient;
      const solid = color(fill);
      if (solid) return solid;
    }
  }
  if (isRecord(root.fill) && isRecord(root.fill.color)) {
    return sketchColorToCss(root.fill.color);
  }
  return undefined;
}

export function isAmbiguousSingleSideBorder(layer: UnknownRecord, masterGo: boolean): boolean {
  if (!masterGo) return false;
  const type = typeof layer.type === "string" ? layer.type : "";
  if (!["artboard", "symbolInstence", "symbolInstance"].includes(type)) return false;
  if (extractArtboardRadiusValues(layer)) return false;
  const frame = getSketchLayerFrame(layer);
  if (frame.width < 200 || frame.height <= 0) return false;
  const style = isRecord(layer.style) ? layer.style : {};
  if (style.isEnabled === false) return false;
  const border = enabled(style.borders)[0];
  if (!border) return false;
  const widthVal = Number(border.width ?? border.thickness ?? 1);
  return border.lineAlignment === "inside" && Number.isFinite(widthVal) && widthVal <= 2;
}

export function artboardStyle(
  layer: UnknownRecord,
  scale: number,
  unit: CssUnit = "px",
): Record<string, string> {
  const style = isRecord(layer.style) ? layer.style : {};
  const css: Record<string, string> = {};
  const radius = extractArtboardRadius(layer, scale, unit);
  if (radius) css["border-radius"] = radius;
  if (layer.clipped === true) css.overflow = "hidden";
  if (style.isEnabled === false) return css;
  if (layer.type !== "textLayer") {
    for (const fill of enabled(style.fills)) {
      const fillOp = itemOpacity(fill);
      const gradient = linearGradient(fill.gradient, fillOp);
      const solid = color(fill, fillOp);
      if (gradient) css["background-image"] ??= gradient;
      else if (solid) css["background-color"] ??= solid;
    }
  }
  const frame = getSketchLayerFrame(layer);
  for (const border of enabled(style.borders)) {
    const stroke = color(border, itemOpacity(border));
    if (stroke) {
      const lineStyle = typeof border.style === "string" && ["dashed", "dotted", "solid"].includes(border.style)
        ? border.style
        : "solid";
      const widthVal = border.width ?? border.thickness ?? 1;
      const borderDecl = `${formatLength(widthVal, scale, unit)} ${lineStyle} ${stroke}`;
      if (frame.width === 0 && frame.height > 0) {
        css["border-left"] = borderDecl;
      } else if (frame.height === 0 && frame.width > 0) {
        css["border-top"] = borderDecl;
      } else {
        css.border = borderDecl;
      }
      break;
    }
  }
  const shadows = enabled(style.shadows).map(s => sketchShadow(s, scale, unit)).filter(Boolean);
  if (shadows.length) css["box-shadow"] = shadows.join(", ");
  for (const blur of enabled(style.blurs)) {
    const radius = Number(blur.radius);
    if (Number.isFinite(radius) && radius > 0) {
      const blurExpr = `blur(${formatLength(radius, scale, unit)})`;
      const blurType = typeof blur.type === "string" ? blur.type.toLowerCase() : "";
      if (blurType.includes("background")) {
        css["backdrop-filter"] ??= blurExpr;
      } else {
        css.filter ??= blurExpr;
      }
    }
  }
  return css;
}

export function collectSymbolSlices(rawLayers: unknown[]): Map<string, SliceEntry> {
  const byKey = new Map<string, SliceEntry>();
  const walk = (layer: unknown): void => {
    if (!isRecord(layer) || !isSketchLayerVisible(layer)) return;
    const type = getSketchLayerType(layer);
    const name = typeof layer.name === "string" ? layer.name.trim() : "";
    const image = isRecord(layer.image) ? layer.image : undefined;
    if (
      (type === "symbolInstence" || type === "symbolInstance") &&
      name &&
      image &&
      (typeof image.imageUrl === "string" || typeof image.svgUrl === "string")
    ) {
      const frame = getSketchLayerFrame(layer);
      const key = `${name}::${Math.round(frame.width)}x${Math.round(frame.height)}`;
      if (!byKey.has(key)) {
        byKey.set(key, {
          imageUrl: typeof image.imageUrl === "string" ? image.imageUrl : undefined,
          svgUrl: typeof image.svgUrl === "string" ? image.svgUrl : undefined,
        });
      }
    }
    if (Array.isArray(layer.layers)) {
      for (const child of layer.layers) walk(child);
    }
  };
  for (const layer of rawLayers) walk(layer);
  return byKey;
}

export function resolveLayerSlice(
  layer: UnknownRecord,
  type: string,
  width: number,
  height: number,
  masterGo: boolean,
  symbolSlices?: Map<string, SliceEntry>,
): SliceEntry {
  const image = isRecord(layer.image) ? layer.image : undefined;
  let imageUrl = typeof image?.imageUrl === "string" ? image.imageUrl : undefined;
  let svgUrl = typeof image?.svgUrl === "string" ? image.svgUrl : undefined;

  if (
    masterGo &&
    !imageUrl &&
    !svgUrl &&
    symbolSlices &&
    (type === "symbolInstence" || type === "symbolInstance") &&
    typeof layer.name === "string"
  ) {
    const inherited = symbolSlices.get(`${layer.name.trim()}::${Math.round(width)}x${Math.round(height)}`);
    if (inherited) {
      imageUrl = inherited.imageUrl;
      svgUrl = inherited.svgUrl;
    }
  }
  return { imageUrl, svgUrl };
}

export function inspectUnexportedIconSymbol(layer: UnknownRecord): UnexportedIconInfo {
  const type = getSketchLayerType(layer);
  if (!isIconCandidateLayerType(type)) return { isIcon: false };
  const frame = getSketchLayerFrame(layer);
  const isSymbol = type === "symbolInstence" || type === "symbolInstance";
  const maxDim = isSymbol ? 96 : 64;
  if (frame.width <= 0 || frame.height <= 0 || frame.width > maxDim || frame.height > maxDim) {
    return { isIcon: false };
  }
  if (!isSymbol) {
    const ratio = Math.max(frame.width, frame.height) / Math.min(frame.width, frame.height);
    if (ratio > 1.5) return { isIcon: false };
    if (extractArtboardRadiusValues(layer)) return { isIcon: false };
  }
  const style = isRecord(layer.style) ? layer.style : {};
  const hasOwnFill = Array.isArray(style.fills) && style.fills.some((f) => isRecord(f) && f.isEnabled !== false);
  const hasOwnBorder = Array.isArray(style.borders) && style.borders.some((b) => isRecord(b) && b.isEnabled !== false);
  if (hasOwnFill || hasOwnBorder) return { isIcon: false };

  const children = Array.isArray(layer.layers) ? layer.layers.filter(isRecord).filter(isSketchLayerVisible) : [];
  if (children.length === 0) return { isIcon: false };

  let hasShape = false;
  let iconColor: string | undefined;
  let iconSharedStyle: SketchSharedStyle | undefined;
  const check = (node: UnknownRecord): boolean => {
    const t = getSketchLayerType(node);
    if (t === "textLayer" || t === "bitmapLayer") return false;
    if (!isSymbol && t !== "shapeLayer" && t !== "groupLayer") return false;
    if (t === "shapeLayer") {
      hasShape = true;
      if (!iconColor && isRecord(node.style)) {
        const fill = enabled(node.style.fills)[0];
        if (fill) iconColor = color(fill);
        if (!iconColor) {
          const border = enabled(node.style.borders)[0];
          if (border) iconColor = color(border);
        }
      }
      iconSharedStyle ??= getSketchSharedStyle(node);
    }
    if (Array.isArray(node.layers)) {
      for (const c of node.layers) {
        if (isRecord(c) && isSketchLayerVisible(c) && !check(c)) return false;
      }
    }
    return true;
  };
  for (const c of children) {
    if (!check(c)) return { isIcon: false };
  }
  return hasShape ? { isIcon: true, color: iconColor, sharedStyle: iconSharedStyle } : { isIcon: false };
}
