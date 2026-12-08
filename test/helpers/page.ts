import type { DesignNode, PageElement, TextStyle } from "../../src/types.js";

let counter = 0;

export function textStyle(overrides: Partial<TextStyle> = {}): TextStyle {
  return {
    fontFamily: "Inter",
    fontSize: 16,
    fontWeight: 400,
    lineHeight: 24,
    letterSpacing: 0,
    textAlign: "left",
    textTransform: "none",
    italic: false,
    ...overrides,
  };
}

export function element(overrides: Partial<PageElement> = {}): PageElement {
  counter++;
  return {
    id: `e${counter}`,
    selector: `div:nth-of-type(${counter})`,
    tag: "div",
    box: { x: 0, y: 0, width: 100, height: 20 },
    parentId: null,
    depth: 1,
    ...overrides,
  };
}

export function designNode(overrides: Partial<DesignNode> = {}): DesignNode {
  counter++;
  return {
    id: `d:${counter}`,
    name: `Layer ${counter}`,
    type: "frame",
    box: { x: 0, y: 0, width: 100, height: 20 },
    parentId: null,
    depth: 1,
    visible: true,
    ...overrides,
  };
}
