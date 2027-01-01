import type { DesignNode, DesignNodeType, MixedStyleProperty, RGBA, TextStyle } from "../types.js";
import { fromFigmaColor } from "../util/color.js";
import { intersection } from "../util/geometry.js";
import { matchesAny } from "../util/glob.js";
import type { FigmaBox, FigmaNode, FigmaPaint, FigmaTypeStyle } from "./api-types.js";

export interface NormalizeOptions {
  /** Ignored layer globs */
  ignoreLayers?: string[];
  /** Names of the file's shared styles, by style id, to name them in issues */
  styles?: Record<string, { name?: string }>;
}

const FRAME_TYPES = new Set(["FRAME", "COMPONENT", "COMPONENT_SET", "SECTION"]);
const SHAPE_TYPES = new Set(["RECTANGLE", "ELLIPSE", "POLYGON", "STAR", "LINE", "REGULAR_POLYGON"]);
const VECTOR_TYPES = new Set(["VECTOR", "BOOLEAN_OPERATION"]);

/** Top visible paint */
function topPaint(paints: FigmaPaint[] | undefined): FigmaPaint | undefined {
  if (!paints) return undefined;
  for (let i = paints.length - 1; i >= 0; i--) {
    const p = paints[i];
    if (p && p.visible !== false) return p;
  }
  return undefined;
}

/**
 * The colour a stack of paints shows. A see-through solid on top (a 10% black tint over white) is mixed
 * with the solid fills under it, the way Figma draws them; a gradient or image on top gives no colour.
 */
export function solidColor(paints: FigmaPaint[] | undefined): RGBA | undefined {
  const p = topPaint(paints);
  if (!p || p.type !== "SOLID" || !p.color) return undefined;
  let color = fromFigmaColor(p.color, p.opacity ?? 1);
  if (color.a >= 1 || !paints) return color;
  const below = paints.slice(0, paints.lastIndexOf(p));
  const under = solidColor(below);
  if (!under) return color;
  // Source-over: this paint over the colour of the paints below it
  const a = color.a + under.a * (1 - color.a);
  const mix = (c: number, u: number) => Math.round((c * color.a + u * under.a * (1 - color.a)) / a);
  color = { r: mix(color.r, under.r), g: mix(color.g, under.g), b: mix(color.b, under.b), a: Math.round(a * 1000) / 1000 };
  return color;
}

function mapType(node: FigmaNode): DesignNodeType {
  if (node.type === "TEXT") return "text";
  if (topPaint(node.fills)?.type === "IMAGE") return "image";
  if (node.type === "INSTANCE") return "instance";
  if (node.type === "GROUP") return "group";
  if (FRAME_TYPES.has(node.type)) return "frame";
  if (SHAPE_TYPES.has(node.type)) return "shape";
  if (VECTOR_TYPES.has(node.type)) return "vector";
  return "frame";
}

const TEXT_CASE: Record<string, TextStyle["textTransform"]> = {
  UPPER: "uppercase",
  LOWER: "lowercase",
  TITLE: "capitalize",
};

const TEXT_ALIGN: Record<string, TextStyle["textAlign"]> = {
  LEFT: "left",
  CENTER: "center",
  RIGHT: "right",
  JUSTIFIED: "justify",
};

export function toTextStyle(style: FigmaTypeStyle): TextStyle {
  const fontSize = style.fontSize ?? 16;
  return {
    fontFamily: style.fontFamily ?? "",
    fontSize,
    fontWeight: style.fontWeight ?? 400,
    lineHeight: style.lineHeightUnit === "INTRINSIC_%" || style.lineHeightPx === undefined ? null : style.lineHeightPx,
    letterSpacing: style.letterSpacing ?? 0,
    textAlign: style.textAlignHorizontal ? TEXT_ALIGN[style.textAlignHorizontal] : undefined,
    textTransform: (style.textCase && TEXT_CASE[style.textCase]) || "none",
    italic: style.italic ?? false,
    textDecoration: style.textDecoration === "UNDERLINE" ? "underline" : style.textDecoration === "STRIKETHROUGH" ? "line-through" : "none",
    smallCaps: style.textCase === "SMALL_CAPS" || style.textCase === "SMALL_CAPS_FORCED",
  };
}

function radiusOf(node: FigmaNode): number | undefined {
  if (node.cornerRadius !== undefined) return node.cornerRadius;
  // An ellipse is drawn round, which a page does with border-radius: 50%
  if (node.type === "ELLIPSE" && node.absoluteBoundingBox) return Math.min(node.absoluteBoundingBox.width, node.absoluteBoundingBox.height) / 2;
  if (node.rectangleCornerRadii) return Math.max(...node.rectangleCornerRadii);
  return undefined;
}

const OVERRIDE_PROPERTIES: Array<[keyof FigmaTypeStyle | "fills", MixedStyleProperty]> = [
  ["fontFamily", "fontFamily"],
  ["fontSize", "fontSize"],
  ["fontWeight", "fontWeight"],
  ["italic", "italic"],
  ["letterSpacing", "letterSpacing"],
  ["lineHeightPx", "lineHeight"],
  ["textDecoration", "textDecoration"],
  ["textCase", "textTransform"],
  ["fills", "color"],
];

/**
 * The style a text layer shows. One override over every character is simply its style; overrides
 * over part of the text (a bold word, a coloured link) make those properties mixed, since the page
 * side compares one style per element.
 */
export function resolveTextOverrides(node: FigmaNode): { style?: FigmaTypeStyle; fills?: FigmaPaint[]; mixed: MixedStyleProperty[] } {
  const table = node.styleOverrideTable ?? {};
  const perChar = node.characterStyleOverrides ?? [];
  const length = (node.characters ?? "").length;
  // Characters past the end of the list use the layer's own style
  const used = new Set<number>();
  for (let i = 0; i < length; i++) used.add(perChar[i] ?? 0);
  const overrides = [...used].filter((id) => id !== 0 && table[String(id)]);
  if (overrides.length === 0) return { style: node.style, fills: node.fills, mixed: [] };
  if (used.size === 1) {
    const only = table[String(overrides[0])]!;
    const { fills, ...typeStyle } = only;
    return { style: { ...node.style, ...typeStyle }, fills: fills ?? node.fills, mixed: [] };
  }
  const mixed = new Set<MixedStyleProperty>();
  for (const id of overrides) {
    const o = table[String(id)] as Record<string, unknown>;
    for (const [key, property] of OVERRIDE_PROPERTIES) if (o[key] !== undefined) mixed.add(property);
  }
  return { style: node.style, fills: node.fills, mixed: [...mixed] };
}

/** Widest stroke side, as the page side reads its widest border */
function strokeWeightOf(node: FigmaNode): number {
  const sides = node.individualStrokeWeights;
  if (sides) return Math.max(sides.top, sides.right, sides.bottom, sides.left);
  return node.strokeWeight ?? 0;
}

/** Names of the shared styles a layer uses; REST names the kinds "fill" or "fills", "stroke" or "strokes" */
function styleNamesOf(node: FigmaNode, styles: NormalizeOptions["styles"]): DesignNode["styleNames"] {
  if (!node.styles || !styles) return undefined;
  const out: NonNullable<DesignNode["styleNames"]> = {};
  for (const [kind, id] of Object.entries(node.styles)) {
    const key = kind.replace(/s$/, "") as keyof typeof out;
    const name = styles[id]?.name?.trim();
    if (name && (key === "fill" || key === "text" || key === "stroke" || key === "effect")) out[key] = name;
  }
  return Object.keys(out).length > 0 ? out : undefined;
}

/** Flatten Figma frame */
export function normalizeFrame(frame: FigmaNode, options: NormalizeOptions = {}): DesignNode[] {
  const origin = frame.absoluteBoundingBox ?? { x: 0, y: 0, width: 0, height: 0 };
  const out: DesignNode[] = [];

  const visit = (node: FigmaNode, parentId: string | null, depth: number, parentOpacity: number, clip: FigmaBox | null) => {
    // Invisible layers: hidden, masks, or faded to nothing
    if (node.visible === false || node.isMask || node.opacity === 0) return;
    if (depth > 0 && matchesAny(node.name, options.ignoreLayers)) return;
    const bb = node.absoluteBoundingBox;
    // Entirely outside a frame that clips its content: nothing of it shows
    if (bb && clip && bb.width > 0 && bb.height > 0 && !intersection(bb, clip)) return;
    const opacity = parentOpacity * (node.opacity ?? 1);
    if (bb) {
      const type = mapType(node);
      const design: DesignNode = {
        id: node.id,
        name: node.name,
        type,
        box: { x: bb.x - origin.x, y: bb.y - origin.y, width: bb.width, height: bb.height },
        parentId,
        depth,
        visible: true,
      };
      if (opacity < 1) design.opacity = Math.round(opacity * 1000) / 1000;
      const names = styleNamesOf(node, options.styles);
      if (names) design.styleNames = names;
      if (type === "text") {
        design.text = node.characters ?? "";
        if (node.textTruncation === "ENDING") design.truncated = true;
        const resize = node.style?.textAutoResize;
        if (resize !== "HEIGHT" && resize !== "WIDTH_AND_HEIGHT") {
          const v = node.style?.textAlignVertical;
          design.fixedTextHeight = v === "CENTER" ? "center" : v === "BOTTOM" ? "bottom" : "top";
        }
        const styled = resolveTextOverrides(node);
        if (styled.style) design.textStyle = toTextStyle(styled.style);
        const color = solidColor(styled.fills);
        if (color) design.color = color;
        if (styled.mixed.length > 0) design.mixedStyle = styled.mixed;
      } else {
        const bg = solidColor(node.fills);
        if (bg) design.background = bg;
        else if (topPaint(node.fills)?.type.startsWith("GRADIENT_")) design.gradient = true;
      }
      const shadow = node.effects?.find((e) => e.type === "DROP_SHADOW" && e.visible !== false && e.color);
      if (shadow && type !== "text") {
        design.shadow = {
          x: shadow.offset?.x ?? 0,
          y: shadow.offset?.y ?? 0,
          blur: shadow.radius ?? 0,
          spread: shadow.spread ?? 0,
          color: fromFigmaColor(shadow.color!, 1),
        };
      }
      const radius = radiusOf(node);
      if (radius !== undefined && radius > 0) design.borderRadius = radius;
      const radii = node.cornerRadius === undefined ? node.rectangleCornerRadii : undefined;
      if (radii && radii.length === 4 && new Set(radii).size > 1) design.cornerRadii = [radii[0], radii[1], radii[2], radii[3]];
      // A stroke on text outlines the letters, which CSS does with -webkit-text-stroke, not a border
      const stroke = type === "text" ? undefined : solidColor(node.strokes);
      const strokeWidth = strokeWeightOf(node);
      if (stroke && strokeWidth > 0) {
        design.borderColor = stroke;
        design.borderWidth = strokeWidth;
        const sides = node.individualStrokeWeights;
        if (sides && new Set([sides.top, sides.right, sides.bottom, sides.left]).size > 1) design.borderSides = { ...sides };
      }
      if (node.layoutMode === "HORIZONTAL" || node.layoutMode === "VERTICAL" || node.layoutMode === "GRID") {
        if (node.layoutMode === "GRID") {
          // Laid out like a CSS grid: the gap along a row is the column gap, between rows the row gap
          design.layoutMode = "horizontal";
          if (node.gridColumnGap !== undefined) design.itemSpacing = node.gridColumnGap;
          if (node.gridRowGap !== undefined) design.crossSpacing = node.gridRowGap;
        } else {
          design.layoutMode = node.layoutMode === "HORIZONTAL" ? "horizontal" : "vertical";
          // Skip space-between gap
          if (node.primaryAxisAlignItems !== "SPACE_BETWEEN") design.itemSpacing = node.itemSpacing ?? 0;
          if (node.layoutWrap === "WRAP" && node.counterAxisSpacing !== undefined) design.crossSpacing = node.counterAxisSpacing;
        }
        // Padding here is the space from the frame's edge to its content. Figma draws strokes over the
        // padding unless "strokes included in layout" is on, when the content starts after the stroke.
        const sides = node.strokesIncludedInLayout && stroke ? (node.individualStrokeWeights ?? { top: strokeWidth, right: strokeWidth, bottom: strokeWidth, left: strokeWidth }) : undefined;
        design.padding = {
          top: (node.paddingTop ?? 0) + (sides?.top ?? 0),
          right: (node.paddingRight ?? 0) + (sides?.right ?? 0),
          bottom: (node.paddingBottom ?? 0) + (sides?.bottom ?? 0),
          left: (node.paddingLeft ?? 0) + (sides?.left ?? 0),
        };
      }
      out.push(design);
    }
    const clipsChildren = bb && (depth === 0 || node.clipsContent === true);
    const childClip = clipsChildren ? (clip ? intersection(clip, bb) : bb) : clip;
    for (const child of node.children ?? []) visit(child, bb ? node.id : parentId, depth + 1, opacity, childClip ?? null);
  };

  visit(frame, null, 0, 1, null);
  return out;
}
