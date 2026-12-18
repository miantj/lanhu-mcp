import type { UnknownRecord } from "../shared/types.js";
import {
  getSketchLayerType,
  isRecord,
  isSketchLayerVisible,
  resolveSketchStructure,
} from "./sketch-structure.js";

export interface NormalizedSketchTextStyle {
  color?: UnknownRecord;
  fontSize?: number;
  fontFamily?: string;
  fontPostScriptName?: string;
  fontWeight?: string | number;
  italic?: boolean;
  underline?: boolean;
  strikethrough?: boolean;
  alignment?: string;
  lineHeight?: number;
  letterSpacing?: number;
}

export interface NormalizedSketchTextRun extends NormalizedSketchTextStyle {
  text: string;
}

export type SketchTextSource =
  | "textInfo-array"
  | "textInfo-object"
  | "layer-text"
  | "legacy-layer-name";

export interface NormalizedSketchText {
  text: string;
  runs: NormalizedSketchTextRun[];
  style: NormalizedSketchTextStyle;
  fontName?: string;
  source: SketchTextSource;
}

export interface SketchTextNormalizationResult {
  value?: NormalizedSketchText;
  warnings: string[];
  tokenWarnings: string[];
}

export interface SketchTextNormalizationOptions {
  allowLegacyLayerName?: boolean;
}

function hasOwn(record: UnknownRecord, key: string): boolean {
  return Object.prototype.hasOwnProperty.call(record, key);
}

function asString(value: unknown): string | undefined {
  return typeof value === "string" ? value : undefined;
}

function asNumber(value: unknown): number | undefined {
  const raw = isRecord(value) ? value.value : value;
  if (typeof raw === "number" && Number.isFinite(raw)) return raw;
  if (typeof raw === "string" && raw.trim()) {
    const parsed = Number(raw);
    return Number.isFinite(parsed) ? parsed : undefined;
  }
  return undefined;
}

function asBoolean(value: unknown): boolean | undefined {
  return typeof value === "boolean" ? value : undefined;
}

function normalizeFontWeight(
  value: unknown,
  styleName: string | undefined,
  bold: boolean | undefined,
): string | number | undefined {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim()) return value.trim();

  const normalized = styleName?.toLowerCase() ?? "";
  const numeric = normalized.match(/\b([1-9]00)\b/);
  if (numeric) return Number(numeric[1]);
  if (normalized.includes("black") || normalized.includes("heavy")) return 900;
  if (normalized.includes("extra bold") || normalized.includes("extrabold")) return 800;
  if (normalized.includes("semi bold") || normalized.includes("semibold")) return 600;
  if (normalized.includes("bold")) return 700;
  if (normalized.includes("medium")) return 500;
  if (normalized.includes("regular") || normalized.includes("normal")) return 400;
  return bold === true ? 700 : undefined;
}

function normalizeStyle(source: UnknownRecord, nestedFont?: UnknownRecord): NormalizedSketchTextStyle {
  const font = nestedFont ?? (isRecord(source.font) ? source.font : {});
  const styleName = asString(source.fontStyleName) ?? asString(font.type) ?? asString(font.style);
  const bold = asBoolean(source.bold) ?? asBoolean(font.bold);
  const explicitItalic = asBoolean(source.italic) ?? asBoolean(font.italic);
  const italic = explicitItalic ??
    (styleName ? styleName.toLowerCase().includes("italic") : undefined);
  const rawUnderline = source.underline ?? font.underline;
  const underline = rawUnderline === true || (typeof rawUnderline === "number" && rawUnderline > 0)
    ? true
    : undefined;
  const rawStrike = source.linethrough ?? font.linethrough ?? source.strikethrough ?? font.strikethrough;
  const strikethrough = rawStrike === true || (typeof rawStrike === "number" && rawStrike > 0)
    ? true
    : undefined;
  const color = isRecord(source.color)
    ? source.color
    : isRecord(font.color)
      ? font.color
      : undefined;

  return {
    color,
    fontSize: asNumber(source.size) ?? asNumber(source.fontSize) ?? asNumber(font.size),
    fontFamily: asString(source.fontName) ?? asString(source.fontFamily) ?? asString(font.name),
    fontPostScriptName: asString(source.fontPostScriptName) ??
      asString(source.postScriptName) ??
      asString(font.postScriptName) ??
      asString(font.fontPostScriptName),
    fontWeight: normalizeFontWeight(
      source.fontWeight ?? source.weight ?? font.fontWeight ?? font.weight,
      styleName,
      bold,
    ),
    italic,
    ...(underline ? { underline } : {}),
    ...(strikethrough ? { strikethrough } : {}),
    alignment: asString(source.justification) ??
      asString(source.alignment) ??
      asString(source.align) ??
      asString(font.align),
    lineHeight: asNumber(source.leading) ?? asNumber(source.lineHeight) ?? asNumber(font.lineHeight),
    letterSpacing: asNumber(source.tracking) ??
      asNumber(source.letterSpacing) ??
      asNumber(font.letterSpacing),
  };
}

function mergeStyles(runs: NormalizedSketchTextRun[]): NormalizedSketchTextStyle {
  const merged: NormalizedSketchTextStyle = {};
  const keys: Array<keyof NormalizedSketchTextStyle> = [
    "color",
    "fontSize",
    "fontFamily",
    "fontPostScriptName",
    "fontWeight",
    "italic",
    "underline",
    "strikethrough",
    "alignment",
    "lineHeight",
    "letterSpacing",
  ];
  for (const run of runs) {
    for (const key of keys) {
      if (merged[key] === undefined && run[key] !== undefined) {
        Object.assign(merged, { [key]: run[key] });
      }
    }
  }
  return merged;
}

function textValue(record: UnknownRecord, key: "text" | "value"): string | undefined {
  return hasOwn(record, key) ? asString(record[key]) : undefined;
}

function warningPrefix(layer: UnknownRecord): string {
  return `Unsupported visible textLayer "${String(layer.name ?? "?")}"`;
}

function missingLegacyStyleFields(style: NormalizedSketchTextStyle): string[] {
  const missing: string[] = [];
  const hasFont = style.fontFamily !== undefined ||
    style.fontPostScriptName !== undefined ||
    style.fontSize !== undefined ||
    style.fontWeight !== undefined;
  if (!hasFont) missing.push("font");
  if (style.color === undefined) missing.push("color");
  return missing;
}

export function normalizeSketchTextLayer(
  layer: UnknownRecord,
  options: SketchTextNormalizationOptions = {},
): SketchTextNormalizationResult {
  const warnings: string[] = [];
  const textInfo = layer.textInfo;

  if (Array.isArray(textInfo)) {
    const runs: NormalizedSketchTextRun[] = [];
    let recognizedText = false;
    for (let index = 0; index < textInfo.length; index++) {
      const item = textInfo[index];
      if (!isRecord(item)) {
        warnings.push(`${warningPrefix(layer)}: textInfo[${index}] must be an object.`);
        continue;
      }
      const text = textValue(item, "text") ?? textValue(item, "value");
      if (text !== undefined) recognizedText = true;
      runs.push({ text: text ?? "", ...normalizeStyle(item) });
    }
    if (recognizedText) {
      const style = mergeStyles(runs);
      return {
        value: {
          text: runs.map((run) => run.text).join(""),
          runs,
          style,
          fontName: style.fontFamily ?? style.fontPostScriptName,
          source: "textInfo-array",
        },
        warnings,
        tokenWarnings: warnings,
      };
    }
  } else if (isRecord(textInfo)) {
    const text = textValue(textInfo, "text") ?? textValue(textInfo, "value");
    if (text !== undefined) {
      const style = normalizeStyle(textInfo);
      const run = { text, ...style };
      return {
        value: {
          text,
          runs: [run],
          style,
          fontName: style.fontPostScriptName ?? style.fontFamily,
          source: "textInfo-object",
        },
        warnings,
        tokenWarnings: warnings,
      };
    }
  }

  const text = isRecord(layer.text) ? layer.text : undefined;
  const modernValue = text ? textValue(text, "value") ?? textValue(text, "text") : undefined;
  if (text && modernValue !== undefined) {
    const textStyle = isRecord(text.style) ? text.style : {};
    const font = isRecord(textStyle.font) ? textStyle.font : {};
    const baseStyle = normalizeStyle({ ...font, color: textStyle.color }, font);

    const rawStyles = Array.isArray(text.styles) ? text.styles.filter(isRecord) : [];
    const parsedRuns: NormalizedSketchTextRun[] = [];
    for (const item of rawStyles) {
      const content = asString(item.content) ?? asString(item.text) ?? asString(item.value);
      if (content === undefined || content.length === 0) continue;
      const itemFont = isRecord(item.font) ? item.font : {};
      const itemStyle = normalizeStyle({ ...itemFont, color: item.color ?? textStyle.color }, itemFont);
      parsedRuns.push({ text: content, ...itemStyle });
    }

    const runs = parsedRuns.length > 0 ? parsedRuns : [{ text: modernValue, ...baseStyle }];
    const style = parsedRuns.length > 0
      ? { ...baseStyle, ...mergeStyles([parsedRuns[0]]) }
      : baseStyle;
    return {
      value: {
        text: modernValue,
        runs,
        style,
        fontName: style.fontFamily ?? style.fontPostScriptName,
        source: "layer-text",
      },
      warnings,
      tokenWarnings: warnings,
    };
  }

  const layerName = asString(layer.name);
  const canUseLegacyName = options.allowLegacyLayerName === true &&
    !hasOwn(layer, "textInfo") &&
    !hasOwn(layer, "text") &&
    layerName !== undefined &&
    layerName.trim().length > 0;
  if (canUseLegacyName) {
    const style = normalizeStyle(layer);
    const missingStyle = missingLegacyStyleFields(style);
    const run = { text: layerName, ...style };
    const heuristicWarning =
      `Legacy info textLayer "${layerName}": Text was recovered heuristically from ` +
      "layer.name and may be truncated or differ from rendered content.";
    const styleWarnings = missingStyle.length > 0
      ? [
          `Legacy info textLayer "${layerName}" has no recognizable ` +
          `${missingStyle.join(" or ")} style fields.`,
        ]
      : [];
    return {
      value: {
        text: layerName,
        runs: [run],
        style,
        fontName: style.fontFamily ?? style.fontPostScriptName,
        source: "legacy-layer-name",
      },
      warnings: [heuristicWarning, ...styleWarnings],
      tokenWarnings: styleWarnings,
    };
  }

  const reason = Array.isArray(textInfo)
    ? "textInfo array contains no string text values"
    : isRecord(textInfo)
      ? "textInfo object contains no string text value"
      : textInfo === undefined
        ? "expected textInfo object/array or text.value"
        : "textInfo must be an object or array, or text.value must be present";
  warnings.push(`${warningPrefix(layer)}: ${reason}.`);
  return { warnings, tokenWarnings: warnings };
}

export function collectSketchTextWarnings(sketch: UnknownRecord): string[] {
  const structure = resolveSketchStructure(sketch);
  const options = { allowLegacyLayerName: structure.kind === "info" };
  const warnings = new Set<string>();
  const visited = new Set<UnknownRecord>();

  const walk = (layer: UnknownRecord): void => {
    if (visited.has(layer) || !isSketchLayerVisible(layer)) return;
    visited.add(layer);
    if (getSketchLayerType(layer) === "textLayer") {
      for (const warning of normalizeSketchTextLayer(layer, options).warnings) warnings.add(warning);
    }
    const children = Array.isArray(layer.layers) ? layer.layers.filter(isRecord) : [];
    for (const child of children) walk(child);
  };

  for (const layer of structure.layers) walk(layer);
  return [...warnings];
}

const RGBA_PATTERN =
  /^(rgba?)\(\s*([+-]?\d*\.?\d+)\s*,\s*([+-]?\d*\.?\d+)\s*,\s*([+-]?\d*\.?\d+)(?:\s*,\s*([+-]?\d*\.?\d+))?\s*\)$/i;

function clampChannel(value: number): number {
  return Math.max(0, Math.min(255, Math.round(value)));
}

function roundAlpha(alpha: number): number {
  return Math.round(Math.max(0, Math.min(1, alpha)) * 1000) / 1000;
}

export function normalizeCssColor(raw: string, opacity = 100): string {
  const trimmed = raw.trim();
  const match = trimmed.match(RGBA_PATTERN);
  if (!match) return trimmed;
  const fn = match[1].toLowerCase();
  const r = clampChannel(Number(match[2]));
  const g = clampChannel(Number(match[3]));
  const b = clampChannel(Number(match[4]));
  const baseAlpha = match[5] !== undefined ? Number(match[5]) : 1;
  const finalAlpha = roundAlpha(baseAlpha * Math.max(0, Math.min(1, opacity / 100)));
  if (fn === "rgba" || finalAlpha < 1) {
    return `rgba(${r},${g},${b},${finalAlpha})`;
  }
  return `rgb(${r},${g},${b})`;
}

export function cssColorToHex(css: string): string | undefined {
  const trimmed = css.trim();
  if (/^#([0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/i.test(trimmed)) {
    return trimmed.toLowerCase();
  }
  const match = trimmed.match(RGBA_PATTERN);
  if (!match) return undefined;
  const alpha = match[5] !== undefined ? Number(match[5]) : 1;
  if (alpha < 0.999) return undefined;
  const toHex = (n: number): string => clampChannel(n).toString(16).padStart(2, "0");
  return `#${toHex(Number(match[2]))}${toHex(Number(match[3]))}${toHex(Number(match[4]))}`;
}

export function sketchColorToCss(color: UnknownRecord | undefined, opacity = 100): string | undefined {
  if (!color) return undefined;
  if (typeof color.value === "string" && color.value.trim()) {
    return normalizeCssColor(color.value, opacity);
  }
  const hasChannels = ["red", "r", "green", "g", "blue", "b"].some((key) => key in color);
  if (!hasChannels) return undefined;
  const rawR = asNumber(color.red ?? color.r) ?? 0;
  const rawG = asNumber(color.green ?? color.g) ?? 0;
  const rawB = asNumber(color.blue ?? color.b) ?? 0;
  const isPercentage = color.type === "percentage" ||
    (rawR <= 1 && rawG <= 1 && rawB <= 1 && (rawR !== Math.trunc(rawR) || rawG !== Math.trunc(rawG) || rawB !== Math.trunc(rawB)));
  const factor = isPercentage ? 255 : 1;
  const r = clampChannel(rawR * factor);
  const g = clampChannel(rawG * factor);
  const b = clampChannel(rawB * factor);
  const rawAlpha = asNumber(color.alpha ?? color.a) ?? 1;
  const alpha = Math.max(0, Math.min(1, rawAlpha > 1 ? rawAlpha / 255 : rawAlpha)) *
    Math.max(0, Math.min(1, opacity / 100));
  const roundedAlpha = roundAlpha(alpha);
  return roundedAlpha < 1
    ? `rgba(${r},${g},${b},${roundedAlpha})`
    : `rgb(${r},${g},${b})`;
}
