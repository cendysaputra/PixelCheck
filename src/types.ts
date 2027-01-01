/** Shared core types */

export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** Drop shadow, the first visible one */
export interface Shadow {
  x: number;
  y: number;
  blur: number;
  spread: number;
  color: RGBA;
}

/** RGBA colour */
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
  /** Line height px */
  lineHeight: number | null;
  /** Letter spacing px */
  letterSpacing: number;
  textAlign?: "left" | "center" | "right" | "justify";
  textTransform?: "none" | "uppercase" | "lowercase" | "capitalize";
  italic?: boolean;
  /** Underline or strike-through */
  textDecoration?: "none" | "underline" | "line-through";
  /** Small capitals (Figma's Small caps, CSS font-variant-caps) */
  smallCaps?: boolean;
}

export interface Padding {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

export type DesignNodeType = "text" | "frame" | "shape" | "image" | "vector" | "instance" | "group";

/** Normalized Figma layer */
export type MixedStyleProperty = "fontFamily" | "fontSize" | "fontWeight" | "italic" | "letterSpacing" | "lineHeight" | "textDecoration" | "textTransform" | "color";

export interface DesignNode {
  id: string;
  name: string;
  type: DesignNodeType;
  /** Frame-relative box */
  box: Rect;
  parentId: string | null;
  depth: number;
  visible: boolean;
  text?: string;
  textStyle?: TextStyle;
  /** Text colour */
  color?: RGBA;
  /** Background fill */
  background?: RGBA;
  borderRadius?: number;
  borderColor?: RGBA;
  borderWidth?: number;
  padding?: Padding;
  /** Auto-layout gap */
  itemSpacing?: number;
  /** Space between the lines of an auto layout that wraps */
  crossSpacing?: number;
  layoutMode?: "horizontal" | "vertical" | "none";
  opacity?: number;
  /** Text that differs on the page by design (a date, a price): paired by position, words not compared */
  dynamicText?: boolean;
  /** Corner radii top-left, top-right, bottom-right, bottom-left, when the corners differ */
  cornerRadii?: [number, number, number, number];
  /** Stroke weight of each side, when the sides differ (a bottom border only) */
  borderSides?: Padding;
  /** Names of the shared Figma styles the layer uses, e.g. { fill: "Gray/600", text: "Body/M" } */
  styleNames?: Partial<Record<"fill" | "text" | "stroke" | "effect", string>>;
  /** Filled with a gradient in Figma (background is then unset) */
  gradient?: boolean;
  /** Figma cuts this text with an ellipsis too */
  truncated?: boolean;
  /** The text box has a fixed height in Figma; where in it the text sits */
  fixedTextHeight?: "top" | "center" | "bottom";
  /** Text style properties that change within the layer (one bold word, a coloured link); not compared */
  mixedStyle?: MixedStyleProperty[];
  shadow?: Shadow;
}

/** Captured DOM element */
export interface PageElement {
  /** Capture index id */
  id: string;
  selector: string;
  tag: string;
  box: Rect;
  /** Own text box */
  textBox?: Rect;
  parentId: string | null;
  depth: number;
  /** Own trimmed text */
  text?: string;
  textStyle?: TextStyle;
  color?: RGBA;
  background?: RGBA;
  shadow?: Shadow;
  /** An <img> that failed to load */
  brokenImage?: boolean;
  /** Text that its box cuts off on the page */
  clipped?: boolean;
  /** Picture size of an <img> that object-fit: fill stretches to its box */
  stretchedFrom?: { width: number; height: number };
  /** Picture size of a loaded <img>, and its object-fit */
  picture?: { width: number; height: number; fit: string };
  /** Painted by background-image rather than a colour */
  backgroundImage?: "gradient" | "image";
  borderRadius?: number;
  /** Corner radii top-left, top-right, bottom-right, bottom-left, when the corners differ */
  cornerRadii?: [number, number, number, number];
  borderColor?: RGBA;
  borderWidth?: number;
  padding?: Padding;
  /** Border width of each side; CSS padding starts inside the border */
  borderSides?: Padding;
  gap?: number;
  /** Gap between the lines of a wrapping flex box, or between the rows (columns) of a grid */
  crossGap?: number;
  display?: string;
  flexDirection?: string;
  opacity?: number;
  /** data-figma hint */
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
  | "font-style"
  | "text-decoration"
  | "text-align"
  | "shadow"
  | "image"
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
  /** Difference size */
  delta?: number;
  /** Highlight area */
  box?: Rect;
  /** Set when compared with a baseline report: the earlier run did not have this issue */
  isNew?: boolean;
  /** Matched an "accept" entry of the check: lowered to info on purpose */
  accepted?: boolean;
  /** Name of the shared Figma style the expected value comes from */
  designStyle?: string;
  /** CSS declaration that gives the design's value, e.g. "font-size: 18px;" */
  cssFix?: string;
}

export interface Match {
  design: DesignNode;
  element: PageElement;
  /** Match confidence */
  score: number;
  method: "hint" | "selector" | "text" | "geometry";
}
