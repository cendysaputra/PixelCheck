import type { RawElement, RawStyles } from "../../src/capture/raw.js";

export const BASE_STYLES: RawStyles = {
  color: "rgb(17, 24, 39)",
  backgroundColor: "rgba(0, 0, 0, 0)",
  fontFamily: '"Inter", sans-serif',
  fontSize: "16px",
  fontWeight: "400",
  fontStyle: "normal",
  lineHeight: "24px",
  letterSpacing: "normal",
  textTransform: "none",
  textAlign: "start",
  borderTopLeftRadius: "0px",
  borderTopColor: "rgb(0, 0, 0)",
  borderTopWidth: "0px",
  borderTopStyle: "none",
  paddingTop: "0px",
  paddingRight: "0px",
  paddingBottom: "0px",
  paddingLeft: "0px",
  rowGap: "normal",
  columnGap: "normal",
  display: "block",
  flexDirection: "row",
  opacity: "1",
};

export function rawElement(overrides: Partial<Omit<RawElement, "styles">> & { styles?: Partial<RawStyles> } = {}): RawElement {
  const { styles, ...rest } = overrides;
  return {
    id: "e0",
    selector: "div",
    tag: "div",
    box: { x: 0, y: 0, width: 100, height: 20 },
    textBox: null,
    parentId: null,
    depth: 0,
    text: "",
    figmaHint: null,
    ...rest,
    styles: { ...BASE_STYLES, ...styles },
  };
}
