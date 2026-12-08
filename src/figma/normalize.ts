import type { DesignNode, DesignNodeType, RGBA, TextStyle } from "../types.js";
import { fromFigmaColor } from "../util/color.js";
import { matchesAny } from "../util/glob.js";
import type { FigmaNode, FigmaPaint, FigmaTypeStyle } from "./api-types.js";

export interface NormalizeOptions {
  /** Layer name globs to drop, with their children. */
  ignoreLayers?: string[];
}

const FRAME_TYPES = new Set(["FRAME", "COMPONENT", "COMPONENT_SET", "SECTION"]);
const SHAPE_TYPES = new Set(["RECTANGLE", "ELLIPSE", "POLYGON", "STAR", "LINE", "REGULAR_POLYGON"]);
const VECTOR_TYPES = new Set(["VECTOR", "BOOLEAN_OPERATION"]);

/** The top-most visible paint of a list (Figma lists paints bottom to top). */
function topPaint(paints: FigmaPaint[] | undefined): FigmaPaint | undefined {
  if (!paints) return undefined;
  for (let i = paints.length - 1; i >= 0; i--) {
    const p = paints[i];
    if (p && p.visible !== false) return p;
  }
  return undefined;
}

export function solidColor(paints: FigmaPaint[] | undefined): RGBA | undefined {
  const p = topPaint(paints);
  if (!p || p.type !== "SOLID" || !p.color) return undefined;
  return fromFigmaColor(p.color, p.opacity ?? 1);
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
  };
}

function radiusOf(node: FigmaNode): number | undefined {
  if (node.cornerRadius !== undefined) return node.cornerRadius;
  if (node.rectangleCornerRadii) return Math.max(...node.rectangleCornerRadii);
  return undefined;
}

/**
 * Flatten a Figma frame into DesignNodes with boxes relative to the frame's
 * top-left corner. Hidden layers, masks and ignored layers are dropped along
 * with their children.
 */
export function normalizeFrame(frame: FigmaNode, options: NormalizeOptions = {}): DesignNode[] {
  const origin = frame.absoluteBoundingBox ?? { x: 0, y: 0, width: 0, height: 0 };
  const out: DesignNode[] = [];

  const visit = (node: FigmaNode, parentId: string | null, depth: number, parentOpacity: number) => {
    if (node.visible === false || node.isMask) return;
    if (depth > 0 && matchesAny(node.name, options.ignoreLayers)) return;
    const bb = node.absoluteBoundingBox;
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
      if (type === "text") {
        design.text = node.characters ?? "";
        if (node.style) design.textStyle = toTextStyle(node.style);
        const color = solidColor(node.fills);
        if (color) design.color = color;
      } else {
        const bg = solidColor(node.fills);
        if (bg) design.background = bg;
      }
      const radius = radiusOf(node);
      if (radius !== undefined && radius > 0) design.borderRadius = radius;
      const stroke = solidColor(node.strokes);
      if (stroke && (node.strokeWeight ?? 0) > 0) {
        design.borderColor = stroke;
        design.borderWidth = node.strokeWeight;
      }
      if (node.layoutMode === "HORIZONTAL" || node.layoutMode === "VERTICAL") {
        design.layoutMode = node.layoutMode === "HORIZONTAL" ? "horizontal" : "vertical";
        design.itemSpacing = node.itemSpacing ?? 0;
        design.padding = {
          top: node.paddingTop ?? 0,
          right: node.paddingRight ?? 0,
          bottom: node.paddingBottom ?? 0,
          left: node.paddingLeft ?? 0,
        };
      }
      out.push(design);
    }
    for (const child of node.children ?? []) visit(child, bb ? node.id : parentId, depth + 1, opacity);
  };

  visit(frame, null, 0, 1);
  return out;
}
