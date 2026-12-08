/** Shapes returned by the in-page extraction script, before parsing on the Node side. */

export interface RawBox {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface RawStyles {
  color: string;
  backgroundColor: string;
  fontFamily: string;
  fontSize: string;
  fontWeight: string;
  fontStyle: string;
  lineHeight: string;
  letterSpacing: string;
  textTransform: string;
  textAlign: string;
  borderTopLeftRadius: string;
  borderTopColor: string;
  borderTopWidth: string;
  borderTopStyle: string;
  paddingTop: string;
  paddingRight: string;
  paddingBottom: string;
  paddingLeft: string;
  rowGap: string;
  columnGap: string;
  display: string;
  flexDirection: string;
  opacity: string;
}

export interface RawElement {
  id: string;
  selector: string;
  tag: string;
  box: RawBox;
  /** Box of the element's own text, when it has any. */
  textBox: RawBox | null;
  parentId: string | null;
  depth: number;
  text: string;
  styles: RawStyles;
  figmaHint: string | null;
}

export interface ExtractOptions {
  /** Selector of the element that corresponds to the Figma frame. Defaults to the document. */
  root: string | null;
  /** Elements matching these selectors, and their children, are skipped. */
  ignore: string[];
  /** Hard limit to keep huge pages manageable. */
  maxElements: number;
}

export interface ExtractResult {
  elements: RawElement[];
  /** False when a root selector was given but matched nothing. */
  rootFound: boolean;
  /** Root box in document coordinates. */
  rootBox: RawBox;
  documentWidth: number;
  documentHeight: number;
  truncated: boolean;
}
