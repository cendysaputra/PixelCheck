import type { PageElement, RGBA, Shadow, TextStyle } from "../types.js";
import { isTransparent, parseColor } from "../util/color.js";
import { parseFontWeight, parsePx, primaryFontFamily, resolveLetterSpacing, resolveLineHeight } from "../util/units.js";
import type { RawElement, RawStyles } from "./raw.js";

const TEXT_ALIGN: Record<string, TextStyle["textAlign"]> = {
  left: "left",
  center: "center",
  right: "right",
  justify: "justify",
  // Chromium and WebKit give these for <center>, <th> and align="…"; Firefox the -moz- ones
  "-webkit-left": "left",
  "-webkit-center": "center",
  "-webkit-right": "right",
  "-moz-left": "left",
  "-moz-center": "center",
  "-moz-right": "right",
};

/** Computed text-align as the side the text sits on; start and end follow the writing direction (right to left for Arabic, Hebrew) */
export function textAlignOf(value: string, direction: string | undefined): TextStyle["textAlign"] {
  const rtl = direction === "rtl";
  const v = value.trim().toLowerCase();
  if (v === "end") return rtl ? "left" : "right";
  return TEXT_ALIGN[v] ?? (rtl ? "right" : "left");
}

const TRANSFORMS = new Set(["none", "uppercase", "lowercase", "capitalize"]);

export function parseTextStyle(s: RawStyles): TextStyle {
  const fontSize = parsePx(s.fontSize) ?? 16;
  return {
    fontFamily: primaryFontFamily(s.fontFamily),
    fontSize,
    fontWeight: parseFontWeight(s.fontWeight),
    lineHeight: resolveLineHeight(s.lineHeight, fontSize),
    letterSpacing: resolveLetterSpacing(s.letterSpacing, fontSize),
    textAlign: textAlignOf(s.textAlign, s.direction),
    textTransform: (TRANSFORMS.has(s.textTransform) ? s.textTransform : "none") as TextStyle["textTransform"],
    italic: s.fontStyle === "italic" || s.fontStyle.startsWith("oblique"),
    textDecoration: s.textDecorationLine?.includes("underline") ? "underline" : s.textDecorationLine?.includes("line-through") ? "line-through" : "none",
    smallCaps: s.fontVariantCaps === "small-caps" || s.fontVariantCaps === "all-small-caps",
  };
}

function opaqueColor(value: string): RGBA | undefined {
  const c = parseColor(value);
  return c && !isTransparent(c) ? c : undefined;
}

/**
 * One corner radius; an elliptical corner ("8px 4px") counts by its first value. A percentage (50% for a
 * circle or a pill) is of the box, so it is worked out from the element's smaller side.
 */
function cornerRadius(value: string | undefined, box: { width: number; height: number }): number {
  if (!value) return 0;
  const first = value.trim().split(/\s+/)[0] ?? "";
  const pct = /^((?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?)%$/i.exec(first);
  if (pct) return (Number(pct[1]) / 100) * Math.min(box.width, box.height);
  return parsePx(first) ?? 0;
}

/** First outer shadow of a computed box-shadow such as "rgba(0, 0, 0, 0.1) 0px 4px 6px -1px, …" */
export function parseBoxShadow(value: string | undefined): Shadow | undefined {
  if (!value || value === "none") return undefined;
  // Split on commas outside parentheses
  const parts: string[] = [];
  let depth = 0;
  let start = 0;
  for (let i = 0; i < value.length; i++) {
    const c = value[i];
    if (c === "(") depth++;
    else if (c === ")") depth--;
    else if (c === "," && depth === 0) {
      parts.push(value.slice(start, i));
      start = i + 1;
    }
  }
  parts.push(value.slice(start));
  for (const part of parts) {
    if (/\binset\b/.test(part)) continue;
    const colorText = /[a-z-]+\([^)]*\)|#[0-9a-f]{3,8}\b/i.exec(part)?.[0];
    const color = colorText ? parseColor(colorText) : parseColor("black");
    if (!color || isTransparent(color)) continue;
    const lengths = (colorText ? part.replace(colorText, " ") : part).match(/[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?(?:px)?/gi)?.map((n) => parseFloat(n)) ?? [];
    if (lengths.length < 2) continue;
    const [x = 0, y = 0, blur = 0, spread = 0] = lengths;
    return { x, y, blur, spread, color };
  }
  return undefined;
}

/** Parse raw element */
export function parseElement(raw: RawElement): PageElement {
  const s = raw.styles;
  const el: PageElement = {
    id: raw.id,
    selector: raw.selector,
    tag: raw.tag,
    box: raw.box,
    parentId: raw.parentId,
    depth: raw.depth,
    display: s.display,
  };
  if (raw.text) {
    el.text = raw.text;
    el.textStyle = parseTextStyle(s);
    const color = parseColor(s.color);
    if (color) el.color = color;
    if (raw.textBox) el.textBox = raw.textBox;
  }
  const bg = opaqueColor(s.backgroundColor);
  if (bg) el.background = bg;
  const image = s.backgroundImage?.trim();
  if (image && image !== "none") el.backgroundImage = /gradient\(/i.test(image) ? "gradient" : "image";
  // Largest corner, as the design side does with per-corner radii
  const corners = [s.borderTopLeftRadius, s.borderTopRightRadius, s.borderBottomRightRadius, s.borderBottomLeftRadius];
  const each = corners.map((c) => cornerRadius(c, raw.box));
  const radius = Math.max(0, ...each);
  if (radius) el.borderRadius = radius;
  if (radius && new Set(each).size > 1) el.cornerRadii = [each[0]!, each[1]!, each[2]!, each[3]!];
  const borderWidth = parsePx(s.borderWidth) ?? 0;
  if (borderWidth > 0 && s.borderStyle !== "none") {
    const bc = opaqueColor(s.borderColor);
    if (bc) {
      el.borderColor = bc;
      el.borderWidth = borderWidth;
    }
  }
  const shadow = parseBoxShadow(s.boxShadow);
  if (shadow) el.shadow = shadow;
  el.padding = {
    top: parsePx(s.paddingTop) ?? 0,
    right: parsePx(s.paddingRight) ?? 0,
    bottom: parsePx(s.paddingBottom) ?? 0,
    left: parsePx(s.paddingLeft) ?? 0,
  };
  const sides = s.borderSides?.split(" ").map(Number);
  if (sides && sides.length === 4 && sides.every((n) => Number.isFinite(n)) && sides.some((n) => n > 0)) {
    el.borderSides = { top: sides[0]!, right: sides[1]!, bottom: sides[2]!, left: sides[3]! };
  }
  if (s.display.includes("flex") || s.display.includes("grid")) {
    const vertical = s.flexDirection.startsWith("column");
    const gap = parsePx(vertical ? s.rowGap : s.columnGap);
    if (gap !== null) el.gap = gap;
    const cross = parsePx(vertical ? s.columnGap : s.rowGap);
    if (cross !== null) el.crossGap = cross;
    el.flexDirection = s.flexDirection;
  }
  const opacity = parseFloat(s.opacity);
  if (Number.isFinite(opacity) && opacity < 1) el.opacity = opacity;
  if (raw.figmaHint) el.figmaHint = raw.figmaHint;
  if (raw.brokenImage) el.brokenImage = true;
  if (raw.clipped) el.clipped = true;
  if (raw.stretchedFrom && raw.stretchedFrom.width > 0 && raw.stretchedFrom.height > 0) el.stretchedFrom = raw.stretchedFrom;
  if (raw.picture && raw.picture.width > 0 && raw.picture.height > 0) el.picture = raw.picture;
  return el;
}

export function parseElements(raw: RawElement[]): PageElement[] {
  return raw.map(parseElement);
}
