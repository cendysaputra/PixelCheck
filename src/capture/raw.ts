/** Raw extraction shapes */

export interface RawBox {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface RawStyles {
  color: string;
  backgroundColor: string;
  /** background-image, e.g. a gradient or url(); optional for older captures */
  backgroundImage?: string;
  fontFamily: string;
  fontSize: string;
  fontWeight: string;
  fontStyle: string;
  lineHeight: string;
  letterSpacing: string;
  textTransform: string;
  /** text-decoration-line; optional for older captures */
  textDecorationLine?: string;
  fontVariantCaps?: string;
  textAlign: string;
  /** direction ("ltr" or "rtl"), which decides where text-align start and end are; optional for older captures */
  direction?: string;
  borderTopLeftRadius: string;
  /** Other corners; optional for older captures */
  borderTopRightRadius?: string;
  borderBottomRightRadius?: string;
  borderBottomLeftRadius?: string;
  borderColor: string;
  borderWidth: string;
  borderStyle: string;
  /** box-shadow; optional for older captures */
  boxShadow?: string;
  paddingTop: string;
  paddingRight: string;
  paddingBottom: string;
  paddingLeft: string;
  /** Border width of each side, "top right bottom left", 0 where the side has no border; optional for older captures */
  borderSides?: string;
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
  /** Own text box */
  textBox: RawBox | null;
  parentId: string | null;
  depth: number;
  text: string;
  styles: RawStyles;
  figmaHint: string | null;
  /** An <img> that finished loading without a picture */
  brokenImage?: boolean;
  /** Text that its box cuts off (overflow hidden, an ellipsis or a line clamp) */
  clipped?: boolean;
  /** Size of the picture file of an <img> drawn with object-fit: fill, which stretches it to the box */
  stretchedFrom?: { width: number; height: number };
  /** Size of the picture file of a loaded <img> and how it is fitted to its box */
  picture?: { width: number; height: number; fit: string };
}

export interface ExtractOptions {
  /** Frame root selector */
  root: string | null;
  /** Skipped element selectors */
  ignore: string[];
  /** Element count limit */
  maxElements: number;
}

export interface ExtractResult {
  elements: RawElement[];
  /** Root selector matched */
  rootFound: boolean;
  /** Root document box */
  rootBox: RawBox;
  documentWidth: number;
  /** Width the page was laid out at (window.innerWidth); optional for older captures */
  layoutWidth?: number;
  documentHeight: number;
  truncated: boolean;
  /** Boxes of the ignored elements, root-relative, for masking the pixel diff */
  ignoredBoxes?: RawBox[];
}
