import type { UnknownRecord } from "../shared/types.js";
import {
  artboardOpacity,
  artboardStyle,
  collectSymbolSlices,
  extractRootBackground,
  inspectUnexportedIconSymbol,
  isAmbiguousSingleSideBorder,
  resolveLayerSlice,
  type CssUnit,
} from "./sketch-style.js";
import {
  formatSharedStyle,
  getSketchLayerFrame,
  getSketchLayerType,
  getSketchSharedStyle,
  isContainerLayerType,
  isMasterGoSketch,
  isSketchLayerVisible,
  resolveSketchStructure,
} from "./sketch-structure.js";
import {
  cssColorToHex,
  normalizeSketchTextLayer,
  sketchColorToCss,
} from "./sketch-text.js";

function isRecord(value: unknown): value is UnknownRecord {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function formatValue(value: unknown): string {
  if (typeof value === "number" && Number.isInteger(value)) {
    return String(value);
  }
  return String(value ?? "");
}

function padString(top: unknown, right: unknown, bottom: unknown, left: unknown): string {
  const values = [top ?? 0, right ?? 0, bottom ?? 0, left ?? 0].map(formatValue);
  if (values.every((value) => value === "0")) {
    return "";
  }
  if (values[0] === values[1] && values[1] === values[2] && values[2] === values[3]) {
    return `${values[0]}px`;
  }
  if (values[0] === values[2] && values[1] === values[3]) {
    return `${values[0]}px ${values[1]}px`;
  }
  return `${values[0]}px ${values[1]}px ${values[2]}px ${values[3]}px`;
}

export function extractLayoutSummary(schema: UnknownRecord): string {
  const lines: string[] = [];

  const walk = (node: UnknownRecord, depth = 0): void => {
    const props = isRecord(node.props) ? node.props : {};
    const style = isRecord(props.style) ? props.style : {};
    const className = typeof props.className === "string" ? props.className : "";
    const nodeType = typeof node.type === "string" ? node.type : "div";
    const parts: string[] = [];

    if (style.width != null && style.height != null) {
      parts.push(`w:${formatValue(style.width)} h:${formatValue(style.height)}`);
    } else if (style.width != null) {
      parts.push(`w:${formatValue(style.width)}`);
    } else if (style.height != null) {
      parts.push(`h:${formatValue(style.height)}`);
    }

    if (style.fontSize != null) {
      let fontValue = `font:${formatValue(style.fontSize)}px`;
      if (style.lineHeight != null) {
        fontValue += `/${formatValue(style.lineHeight)}px`;
      }
      parts.push(fontValue);
    }

    if (style.fontWeight != null && !["normal", "400"].includes(String(style.fontWeight))) {
      parts.push(String(style.fontWeight));
    }
    if (style.color) {
      parts.push(String(style.color));
    }
    if (style.letterSpacing != null && Number(style.letterSpacing) !== 0) {
      parts.push(`ls:${formatValue(style.letterSpacing)}`);
    }

    if (style.display === "flex") {
      parts.push(style.flexDirection === "column" ? "flex-col" : "flex-row");
    }
    if (style.justifyContent && style.justifyContent !== "flex-start") {
      parts.push(`justify:${String(style.justifyContent)}`);
    }
    if (style.alignItems && style.alignItems !== "flex-start") {
      parts.push(`align:${String(style.alignItems)}`);
    }
    const gap = style.gap ?? style.rowGap ?? style.columnGap;
    if (gap != null) {
      parts.push(`gap:${formatValue(gap)}`);
    }

    const padding = padString(style.paddingTop, style.paddingRight, style.paddingBottom, style.paddingLeft);
    if (padding) {
      parts.push(`pad:${padding}`);
    }
    const margin = padString(style.marginTop, style.marginRight, style.marginBottom, style.marginLeft);
    if (margin) {
      parts.push(`margin:${margin}`);
    }
    if (style.borderRadius) {
      parts.push(`radius:${formatValue(style.borderRadius)}`);
    }
    if (style.position && !["static", "relative"].includes(String(style.position))) {
      if (style.left != null && style.top != null) {
        parts.push(`${String(style.position)}(${formatValue(style.left)},${formatValue(style.top)})`);
      } else {
        parts.push(String(style.position));
      }
    }

    if (parts.length > 0 && className) {
      let textValue = "";
      if (nodeType === "lanhutext") {
        const data = isRecord(node.data) ? node.data : {};
        const raw = String(data.value ?? props.text ?? "").trim();
        if (raw && !raw.startsWith("this.item.")) {
          textValue = raw.length <= 24 ? ` "${raw}"` : ` "${raw.slice(0, 24)}..."`;
        }
      }
      lines.push(`${"  ".repeat(depth)}[${nodeType}]${textValue} .${className} ${parts.join(" ")}`.trimEnd());
    }

    const children = Array.isArray(node.children) ? node.children.filter(isRecord) : [];
    for (const child of children) {
      walk(child, depth + 1);
    }
  };

  walk(schema);
  return lines.join("\n");
}

function scaleVal(value: number, scale: number): number {
  return Math.round((value / scale) * 10) / 10;
}

function fmtLen(value: number, scale: number, unit: CssUnit): string {
  return `${scaleVal(value, scale)}${unit}`;
}

function compactColor(css: string | undefined): string | undefined {
  if (!css) return undefined;
  return cssColorToHex(css) ?? css;
}

function formatPad(
  top: number,
  right: number,
  bottom: number,
  left: number,
  scale: number,
  unit: CssUnit,
): string {
  const vals = [top, right, bottom, left].map((v) => scaleVal(Math.max(0, v), scale));
  if (vals.every((v) => v < 0.5)) return "";
  const strs = vals.map((v) => (v === 0 ? "0" : `${v}${unit}`));
  if (strs[0] === strs[1] && strs[1] === strs[2] && strs[2] === strs[3]) return strs[0];
  if (strs[0] === strs[2] && strs[1] === strs[3]) return `${strs[0]} ${strs[1]}`;
  if (strs[1] === strs[3]) return `${strs[0]} ${strs[1]} ${strs[2]}`;
  return strs.join(" ");
}

interface BoxChild {
  layer: UnknownRecord;
  x: number;
  y: number;
  w: number;
  h: number;
}

function inferContainerLayout(
  box: { x: number; y: number; w: number; h: number },
  children: BoxChild[],
  scale: number,
  unit: CssUnit,
): { hints: string[]; ordered: BoxChild[]; isAbsolute: boolean } {
  const valid = children.filter((c) => c.w > 0 || c.h > 0);
  if (valid.length === 0) return { hints: [], ordered: children, isAbsolute: false };

  const eps = Math.max(2, scale * 1.5);
  const minX = Math.min(...valid.map((c) => c.x));
  const minY = Math.min(...valid.map((c) => c.y));
  const maxX = Math.max(...valid.map((c) => c.x + c.w));
  const maxY = Math.max(...valid.map((c) => c.y + c.h));

  const inside =
    minX >= box.x - eps &&
    minY >= box.y - eps &&
    maxX <= box.x + box.w + eps &&
    maxY <= box.y + box.h + eps;

  const padTop = inside ? Math.max(0, minY - box.y) : 0;
  const padRight = inside ? Math.max(0, box.x + box.w - maxX) : 0;
  const padBottom = inside ? Math.max(0, box.y + box.h - maxY) : 0;
  const padLeft = inside ? Math.max(0, minX - box.x) : 0;
  const padStr = inside ? formatPad(padTop, padRight, padBottom, padLeft, scale, unit) : "";

  if (valid.length === 1) {
    const hints: string[] = [];
    if (
      inside &&
      Math.abs(padLeft - padRight) <= eps &&
      Math.abs(padTop - padBottom) <= eps &&
      (padLeft >= scale * 0.5 || padTop >= scale * 0.5)
    ) {
      hints.push("flex-center");
    }
    if (padStr) hints.push(`pad:${padStr}`);
    return { hints, ordered: valid, isAbsolute: false };
  }

  const byY = [...valid].sort((a, b) => a.y - b.y || a.x - b.x);
  const byX = [...valid].sort((a, b) => a.x - b.x || a.y - b.y);

  let isCol = true;
  for (let i = 1; i < byY.length; i++) {
    if (byY[i].y < byY[i - 1].y + byY[i - 1].h - eps) {
      isCol = false;
      break;
    }
  }

  let isRow = true;
  for (let i = 1; i < byX.length; i++) {
    if (byX[i].x < byX[i - 1].x + byX[i - 1].w - eps) {
      isRow = false;
      break;
    }
  }

  const hints: string[] = [];
  if (isRow && (!isCol || (maxX - minX >= maxY - minY))) {
    hints.push("flex-row");
    const gaps: number[] = [];
    for (let i = 1; i < byX.length; i++) {
      gaps.push(Math.max(0, byX[i].x - (byX[i - 1].x + byX[i - 1].w)));
    }
    const minGap = Math.min(...gaps);
    const maxGap = Math.max(...gaps);
    const symmetricHPad = Math.abs(padLeft - padRight) <= eps * 1.5;
    const uniformBigGaps =
      gaps.length === 1 || maxGap - minGap <= Math.max(eps * 2, minGap * 0.25);
    const isSpaceBetween =
      inside &&
      symmetricHPad &&
      uniformBigGaps &&
      minGap >= Math.max(16 * scale, Math.max(padLeft, padRight) * 2) &&
      (byX.length >= 3 || minGap >= Math.min(byX[0].w, byX[1].w) * 0.4);
    const isFlexEnd = !isSpaceBetween && inside && padLeft > Math.max(12 * scale, padRight * 3) && padRight <= 4 * scale;
    const isCenter = !isSpaceBetween && !isFlexEnd && inside && padLeft > 4 * scale && symmetricHPad;
    if (isSpaceBetween) {
      hints.push("justify:space-between");
    } else if (isFlexEnd) {
      hints.push("justify:flex-end");
    } else if (isCenter) {
      hints.push("justify:center");
    }

    const centersY = byX.map((c) => c.y + c.h / 2);
    if (Math.max(...centersY) - Math.min(...centersY) <= eps * 1.5) {
      hints.push("items:center");
    } else {
      const bottoms = byX.map((c) => c.y + c.h);
      if (Math.max(...bottoms) - Math.min(...bottoms) <= eps) {
        hints.push("items:flex-end");
      }
    }

    const isFlexStartSlack =
      !isSpaceBetween &&
      !isFlexEnd &&
      !isCenter &&
      inside &&
      padRight > Math.max(20 * scale, padLeft * 2.5);
    const effectivePad = inside
      ? formatPad(
          padTop,
          isCenter || isFlexStartSlack ? 0 : padRight,
          padBottom,
          isFlexEnd || isCenter ? 0 : padLeft,
          scale,
          unit,
        )
      : "";
    if (effectivePad) hints.push(`pad:${effectivePad}`);
    if (!isSpaceBetween && gaps.some((g) => g >= scale * 0.5)) {
      const minG = Math.min(...gaps);
      const maxG = Math.max(...gaps);
      if (maxG - minG <= eps) {
        hints.push(`gap:${fmtLen((minG + maxG) / 2, scale, unit)}`);
      } else {
        hints.push(`gaps:[${gaps.map((g) => fmtLen(g, scale, unit)).join(",")}]`);
      }
    }
    return { hints, ordered: byX, isAbsolute: false };
  }

  if (isCol) {
    hints.push("flex-col");
    const gaps: number[] = [];
    for (let i = 1; i < byY.length; i++) {
      gaps.push(Math.max(0, byY[i].y - (byY[i - 1].y + byY[i - 1].h)));
    }
    const centersX = byY.map((c) => c.x + c.w / 2);
    if (Math.max(...centersX) - Math.min(...centersX) <= eps * 1.5) {
      hints.push("items:center");
    }
    if (padStr) hints.push(`pad:${padStr}`);
    if (gaps.some((g) => g >= scale * 0.5)) {
      const minG = Math.min(...gaps);
      const maxG = Math.max(...gaps);
      if (maxG - minG <= eps) {
        hints.push(`gap:${fmtLen((minG + maxG) / 2, scale, unit)}`);
      } else {
        hints.push(`gaps:[${gaps.map((g) => fmtLen(g, scale, unit)).join(",")}]`);
      }
    }
    return { hints, ordered: byY, isAbsolute: false };
  }

  if (padStr) hints.push(`pad:${padStr}`);
  hints.push("layout:absolute");
  return { hints, ordered: valid, isAbsolute: true };
}

function collectVisibleChildBoxes(rawLayers: unknown[]): BoxChild[] {
  const result: BoxChild[] = [];
  for (const item of rawLayers) {
    if (!isRecord(item) || !isSketchLayerVisible(item)) continue;
    const f = getSketchLayerFrame(item);
    if (f.width === 0 && f.height === 0) {
      // Unwrap frameless wrapper groups so their visible children are not dropped.
      if (Array.isArray(item.layers)) {
        result.push(...collectVisibleChildBoxes(item.layers));
      }
      continue;
    }
    result.push({ layer: item, x: f.x, y: f.y, w: f.width, h: f.height });
  }
  return result;
}

/**
 * Infer a hierarchical Flexbox/Box-Model layout summary directly from Sketch/MasterGo JSON.
 * Ideal for non-DDS designs where raw absolute positions are noisy for frontend implementation.
 */
export function extractStructuredLayoutTree(
  sketchData: UnknownRecord,
  designScale = 2.0,
  unit: CssUnit = "px",
): string {
  const scale = designScale || 2.0;
  const structure = resolveSketchStructure(sketchData);
  const masterGo = isMasterGoSketch(sketchData);
  const textOptions = { allowLegacyLayerName: structure.kind === "info" };
  const symbolSlices = masterGo ? collectSymbolSlices(structure.layers) : new Map();
  const canvasBg = compactColor(extractRootBackground(structure));

  const lines: string[] = [
    `Canvas: ${structure.name} ${scaleVal(structure.width, scale)}x${scaleVal(structure.height, scale)}${unit} (scale:@${scale}x, unit:${unit})${canvasBg ? ` bg:${canvasBg}` : ""}`,
  ];

  const walk = (layer: UnknownRecord, depth: number, showPos: boolean): void => {
    if (!isSketchLayerVisible(layer)) return;
    const frame = getSketchLayerFrame(layer);
    const type = getSketchLayerType(layer);
    const name = typeof layer.name === "string" && layer.name.trim() ? layer.name.trim() : "?";

    if (frame.width === 0 && frame.height === 0) {
      const rawChildren = Array.isArray(layer.layers) ? layer.layers.filter(isRecord) : [];
      for (const child of rawChildren) walk(child, depth, showPos);
      return;
    }

    const { imageUrl, svgUrl } = resolveLayerSlice(
      layer,
      type,
      frame.width,
      frame.height,
      masterGo,
      symbolSlices,
    );
    const isSlice = Boolean(imageUrl || svgUrl);
    const unexportedIcon =
      masterGo && !isSlice ? inspectUnexportedIconSymbol(layer) : { isIcon: false as const };

    const childBoxes =
      !isSlice && !unexportedIcon.isIcon && isContainerLayerType(type) && Array.isArray(layer.layers)
        ? collectVisibleChildBoxes(layer.layers)
        : [];

    const layoutInfo =
      childBoxes.length > 0
        ? inferContainerLayout(
            { x: frame.x, y: frame.y, w: frame.width, h: frame.height },
            childBoxes,
            scale,
            unit,
          )
        : { hints: [], ordered: [], isAbsolute: false };

    const parts: string[] = [];
    parts.push(`${scaleVal(frame.width, scale)}x${scaleVal(frame.height, scale)}${unit}`);
    if (showPos) {
      parts.push(`@${scaleVal(frame.x, scale)},${scaleVal(frame.y, scale)}`);
    }

    let clippedText = "";
    if (type === "textLayer") {
      const normalized = normalizeSketchTextLayer(layer, textOptions).value;
      const text = normalized?.text?.trim() ?? "";
      if (text) {
        clippedText = ` "${text.length > 24 ? `${text.slice(0, 24)}...` : text}"`;
      }
      const st = normalized?.style ?? {};
      const fs = st.fontSize ? fmtLen(st.fontSize, scale, unit) : "";
      const lh = st.lineHeight ? fmtLen(st.lineHeight, scale, unit) : "";
      if (fs) parts.push(lh ? `font:${fs}/${lh}` : `font:${fs}`);
      if (st.fontWeight !== undefined) parts.push(`w${st.fontWeight}`);
      const c = compactColor(sketchColorToCss(st.color));
      if (c) parts.push(c);
      if (st.underline) parts.push("underline");
      if (st.strikethrough) parts.push("line-through");
      if (st.alignment && st.alignment !== "left") parts.push(`align:${st.alignment}`);
      const opacity = structure.kind === "artboard" ? artboardOpacity(layer) : 100;
      if (opacity < 100) parts.push(`opacity:${Math.round(opacity * 10) / 1000}`);
      if (normalized && normalized.runs.length > 1) {
        const highlighted: string[] = [];
        for (const run of normalized.runs) {
          const diffs: string[] = [];
          const rc = compactColor(sketchColorToCss(run.color));
          if (rc && rc !== c) diffs.push(rc);
          if (run.fontWeight !== undefined && run.fontWeight !== st.fontWeight) diffs.push(`w${run.fontWeight}`);
          if (run.fontSize && run.fontSize !== st.fontSize) diffs.push(fmtLen(run.fontSize, scale, unit));
          if (run.underline && !st.underline) diffs.push("underline");
          if (run.strikethrough && !st.strikethrough) diffs.push("line-through");
          if (diffs.length > 0) {
            const snippet = run.text.trim().slice(0, 24);
            if (snippet) highlighted.push(`"${snippet}" ${diffs.join(" ")}`);
          }
        }
        if (highlighted.length > 0) parts.push(`runs:[${highlighted.join("; ")}]`);
      }
    } else if (isSlice) {
      if (svgUrl) parts.push(`svg=${svgUrl}`);
      else if (imageUrl) parts.push(`slice=${imageUrl}`);
    } else if (unexportedIcon.isIcon) {
      parts.push("icon:unexported");
      const c = compactColor(unexportedIcon.color);
      if (c) parts.push(`color:${c}`);
    } else {
      const css = structure.kind === "artboard" ? artboardStyle(layer, scale, unit) : {};
      const legacyFill =
        !css["background-color"] && isRecord(layer.fill) && isRecord(layer.fill.color)
          ? sketchColorToCss(layer.fill.color)
          : undefined;
      const bg = compactColor(css["background-color"] ?? legacyFill) ?? css["background-image"];
      if (bg) parts.push(`bg:${bg}`);
      if (css["border-radius"]) parts.push(`radius:${css["border-radius"]}`);
      const borderDecl = css.border ?? css["border-top"] ?? css["border-left"];
      if (borderDecl) {
        const key = css["border-left"] ? "border-left" : css["border-top"] ? "border-top" : "border";
        const sideHint = css.border && isAmbiguousSingleSideBorder(layer, masterGo)
          ? " (inside,check-side-in-preview)"
          : "";
        parts.push(`${key}:${borderDecl}${sideHint}`);
      }
      if (css["box-shadow"]) parts.push(`shadow:${css["box-shadow"]}`);
      if (css.filter) parts.push(`filter:${css.filter}`);
      if (css["backdrop-filter"]) parts.push(`backdrop:${css["backdrop-filter"]}`);
      const opacity = structure.kind === "artboard" ? artboardOpacity(layer) : 100;
      if (opacity < 100) parts.push(`opacity:${Math.round(opacity * 10) / 1000}`);
    }

    parts.push(...layoutInfo.hints);

    const tokenText = formatSharedStyle(getSketchSharedStyle(layer) ?? unexportedIcon.sharedStyle);
    if (tokenText) parts.push(`token="${tokenText}"`);

    lines.push(`${"  ".repeat(depth)}[${type}]${clippedText} ${name} ${parts.join(" ")}`);

    for (const child of layoutInfo.ordered) {
      walk(child.layer, depth + 1, layoutInfo.isAbsolute);
    }
  };

  const rootChildren = collectVisibleChildBoxes(structure.layers);
  const orderedRoots = masterGo ? rootChildren : [...rootChildren].reverse();
  for (const rootChild of orderedRoots) {
    walk(rootChild.layer, 0, true);
  }

  return lines.join("\n");
}
