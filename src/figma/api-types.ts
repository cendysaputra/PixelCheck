/** Figma API types */

export interface FigmaColor {
  r: number;
  g: number;
  b: number;
  a: number;
}

export interface FigmaPaint {
  type: "SOLID" | "GRADIENT_LINEAR" | "GRADIENT_RADIAL" | "GRADIENT_ANGULAR" | "GRADIENT_DIAMOND" | "IMAGE" | "EMOJI" | "VIDEO";
  visible?: boolean;
  opacity?: number;
  color?: FigmaColor;
}

export interface FigmaEffect {
  type: "DROP_SHADOW" | "INNER_SHADOW" | "LAYER_BLUR" | "BACKGROUND_BLUR" | string;
  visible?: boolean;
  color?: FigmaColor;
  offset?: { x: number; y: number };
  radius?: number;
  spread?: number;
}

export interface FigmaTypeStyle {
  fontFamily?: string;
  fontWeight?: number;
  fontSize?: number;
  italic?: boolean;
  textAlignHorizontal?: "LEFT" | "RIGHT" | "CENTER" | "JUSTIFIED";
  letterSpacing?: number;
  lineHeightPx?: number;
  lineHeightUnit?: "PIXELS" | "FONT_SIZE_%" | "INTRINSIC_%";
  textCase?: "ORIGINAL" | "UPPER" | "LOWER" | "TITLE" | "SMALL_CAPS" | "SMALL_CAPS_FORCED";
  textDecoration?: "NONE" | "STRIKETHROUGH" | "UNDERLINE";
  /** Left out when the box has a fixed size */
  textAutoResize?: "NONE" | "HEIGHT" | "WIDTH_AND_HEIGHT" | "TRUNCATE";
  textAlignVertical?: "TOP" | "CENTER" | "BOTTOM";
}

export interface FigmaBox {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface FigmaNode {
  id: string;
  name: string;
  type: string;
  visible?: boolean;
  opacity?: number;
  children?: FigmaNode[];
  absoluteBoundingBox?: FigmaBox | null;
  absoluteRenderBounds?: FigmaBox | null;
  fills?: FigmaPaint[];
  strokes?: FigmaPaint[];
  strokeWeight?: number;
  /** Set when the sides have their own stroke weights, e.g. a bottom border only */
  individualStrokeWeights?: { top: number; right: number; bottom: number; left: number };
  effects?: FigmaEffect[];
  cornerRadius?: number;
  rectangleCornerRadii?: [number, number, number, number];
  characters?: string;
  /** "ENDING" when Figma itself cuts the text with an ellipsis */
  textTruncation?: "DISABLED" | "ENDING";
  style?: FigmaTypeStyle;
  /** Per character: 0 for the layer's own style, else a key of styleOverrideTable */
  characterStyleOverrides?: number[];
  styleOverrideTable?: Record<string, FigmaTypeStyle & { fills?: FigmaPaint[] }>;
  layoutMode?: "NONE" | "HORIZONTAL" | "VERTICAL" | "GRID";
  primaryAxisAlignItems?: "MIN" | "CENTER" | "MAX" | "SPACE_BETWEEN";
  itemSpacing?: number;
  /** Auto layout that wraps onto more lines, and the space between those lines */
  layoutWrap?: "NO_WRAP" | "WRAP";
  counterAxisSpacing?: number;
  /** Grid auto layout: the gaps between its columns and its rows */
  gridColumnGap?: number;
  gridRowGap?: number;
  paddingLeft?: number;
  paddingRight?: number;
  paddingTop?: number;
  paddingBottom?: number;
  /** Auto layout counts the stroke as part of the padding */
  strokesIncludedInLayout?: boolean;
  isMask?: boolean;
  /** Frame hides what sticks out of it */
  clipsContent?: boolean;
  /** Shared styles the layer uses, by kind ("fill", "text", "stroke", "effect"), as style ids */
  styles?: Record<string, string>;
}

export interface FigmaNodesResponse {
  name: string;
  lastModified: string;
  version: string;
  nodes: Record<string, { document: FigmaNode; styles?: Record<string, { name?: string }> } | null>;
}

export interface FigmaImagesResponse {
  err: string | null;
  images: Record<string, string | null>;
}
