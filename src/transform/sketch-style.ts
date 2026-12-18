import type { UnknownRecord } from "../shared/types.js";
import { isRecord } from "./sketch-structure.js";
import { sketchColorToCss } from "./sketch-text.js";

function enabled(items: unknown): UnknownRecord[] {
  return Array.isArray(items) ? items.filter(isRecord).filter(item => item.isEnabled !== false) : [];
}

function color(item: UnknownRecord): string | undefined {
  return isRecord(item.color) ? sketchColorToCss(item.color) : undefined;
}

function length(value: unknown, scale: number): string {
  const n = Number(value);
  return `${Number.isFinite(n) ? Math.round(n / scale * 10) / 10 : 0}px`;
}

export function linearGradient(gradient: unknown): string | undefined {
  if (!isRecord(gradient) || !isRecord(gradient.from) || !isRecord(gradient.to)) return;
  if (gradient.type != null && !["0", "linear"].includes(String(gradient.type))) return;
  const dx = Number(gradient.to.x) - Number(gradient.from.x);
  const dy = Number(gradient.to.y) - Number(gradient.from.y);
  if (!Number.isFinite(dx + dy) || (!dx && !dy)) return;
  const angle = (Math.round(Math.atan2(dx, -dy) * 180 / Math.PI) + 360) % 360;
  const stops: string[] = [];
  for (const stop of enabled(gradient.stops ?? gradient.colorStops)) {
    const css = color(stop);
    const position = Number(stop.position);
    if (!css || !Number.isFinite(position)) return;
    stops.push(`${css} ${Math.round(position * 10000) / 100}%`);
  }
  if (stops.length >= 2) return `linear-gradient(${angle}deg, ${stops.join(", ")})`;
}

export function sketchShadow(shadow: UnknownRecord, scale: number): string | undefined {
  const css = color(shadow);
  if (shadow.isEnabled === false || !css) return;
  const values = [shadow.x ?? shadow.offsetX, shadow.y ?? shadow.offsetY, shadow.blur ?? shadow.blurRadius, shadow.spread];
  return `${shadow.inset ? "inset " : ""}${values.map(v => length(v, scale)).join(" ")} ${css}`;
}

export function artboardOpacity(layer: UnknownRecord): number {
  const opacity = layer.opacity;
  if (typeof opacity !== "number" || !Number.isFinite(opacity)) return 100;
  return Math.max(0, Math.min(100, opacity <= 1 ? opacity * 100 : opacity));
}

export function artboardStyle(layer: UnknownRecord, scale: number): Record<string, string> {
  const style = isRecord(layer.style) ? layer.style : {};
  const css: Record<string, string> = {};
  const radii = Array.isArray(layer.radius) ? layer.radius : [layer.radius ?? layer.cornerRadius];
  if (radii.length <= 4 && radii.some(r => Number(r) > 0)) {
    const values = radii.map(r => length(r, scale));
    css["border-radius"] = new Set(values).size === 1 ? values[0] : values.join(" ");
  }
  if (layer.clipped === true) css.overflow = "hidden";
  if (style.isEnabled === false) return css;
  if (layer.type !== "textLayer") {
    for (const fill of enabled(style.fills)) {
      const gradient = linearGradient(fill.gradient);
      const solid = color(fill);
      if (gradient) css["background-image"] ??= gradient;
      else if (solid) css["background-color"] ??= solid;
    }
  }
  for (const border of enabled(style.borders)) {
    const stroke = color(border);
    if (stroke) {
      css.border = `${length(border.thickness ?? 1, scale)} solid ${stroke}`;
      break;
    }
  }
  const shadows = enabled(style.shadows).map(s => sketchShadow(s, scale)).filter(Boolean);
  if (shadows.length) css["box-shadow"] = shadows.join(", ");
  return css;
}
