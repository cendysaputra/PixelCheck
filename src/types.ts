/** Core data types shared by every PixelCheck module. */

export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** A color with channels in 0-255 and alpha in 0-1. */
export interface RGBA {
  r: number;
  g: number;
  b: number;
  a: number;
}

export interface TextStyle {
  fontFamily: string;
  fontSize: number;
  fontWeight: number;
  /** Line height in px, or null when the source says "normal"/auto. */
  lineHeight: number | null;
  /** Letter spacing in px. */
  letterSpacing: number;
  textAlign?: "left" | "center" | "right" | "justify";
  textTransform?: "none" | "uppercase" | "lowercase" | "capitalize";
  italic?: boolean;
}

export interface Padding {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

export type DesignNodeType = "text" | "frame" | "shape" | "image" | "vector" | "instance" | "group";

/** A Figma layer, normalized so it can be compared with a DOM element. */
export interface DesignNode {
  id: string;
  name: string;
  type: DesignNodeType;
  /** Box relative to the top-left corner of the compared frame. */
  box: Rect;
  parentId: string | null;
  depth: number;
  visible: boolean;
  text?: string;
  textStyle?: TextStyle;
  /** Solid text color for text nodes. */
  color?: RGBA;
  /** Solid background fill for non-text nodes. */
  background?: RGBA;
  borderRadius?: number;
  borderColor?: RGBA;
  borderWidth?: number;
  padding?: Padding;
  /** Gap between auto-layout children. */
  itemSpacing?: number;
  layoutMode?: "horizontal" | "vertical" | "none";
  opacity?: number;
}

/** A visible DOM element captured from the live page. */
export interface PageElement {
  /** Stable index-based id assigned during capture. */
  id: string;
  selector: string;
  tag: string;
  box: Rect;
  /** Box of the element's own text; Figma text layers are compared against this. */
  textBox?: Rect;
  parentId: string | null;
  depth: number;
  /** Own text (text nodes directly inside the element), trimmed. */
  text?: string;
  textStyle?: TextStyle;
  color?: RGBA;
  background?: RGBA;
  borderRadius?: number;
  borderColor?: RGBA;
  borderWidth?: number;
  padding?: Padding;
  gap?: number;
  display?: string;
  flexDirection?: string;
  opacity?: number;
  /** Value of the data-figma attribute, if any. */
  figmaHint?: string;
}

export type Severity = "error" | "warning" | "info";

export type IssueKind =
  | "color"
  | "background"
  | "font-family"
  | "font-size"
  | "font-weight"
  | "line-height"
  | "letter-spacing"
  | "text-content"
  | "text-transform"
  | "position"
  | "size"
  | "spacing"
  | "padding"
  | "radius"
  | "border"
  | "missing"
  | "visual";

export interface Issue {
  kind: IssueKind;
  severity: Severity;
  message: string;
  designNodeId?: string;
  designNodeName?: string;
  elementSelector?: string;
  expected?: string | number;
  actual?: string | number;
  /** Size of the difference in the unit of the check (px, ΔE, ...). */
  delta?: number;
  /** Area to highlight in the report, in page coordinates. */
  box?: Rect;
}

export interface Match {
  design: DesignNode;
  element: PageElement;
  /** 0-1 confidence of the pairing. */
  score: number;
  method: "hint" | "selector" | "text" | "geometry";
}
