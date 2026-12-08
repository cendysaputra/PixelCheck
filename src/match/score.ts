import type { DesignNode, PageElement, RGBA, Rect } from "../types.js";
import { colorDistance } from "../util/delta-e.js";
import { centerDistance, iou } from "../util/geometry.js";
import { applyTextTransform, textSimilarity } from "../util/text.js";

/** 1 when boxes share a center, falling towards 0 as they move apart. */
export function proximity(a: Rect, b: Rect, falloffPx = 200): number {
  return Math.exp(-centerDistance(a, b) / falloffPx);
}

/** 1 for identical sizes, lower as width and height diverge. */
export function sizeSimilarity(a: Rect, b: Rect): number {
  const ratio = (x: number, y: number) => (Math.max(x, y) === 0 ? 1 : Math.min(x, y) / Math.max(x, y));
  return (ratio(a.width, b.width) + ratio(a.height, b.height)) / 2;
}

/** 1 for equal colors, 0 at ΔE 20 or more, 0.5 when either color is unknown. */
export function colorSimilarity(a: RGBA | undefined, b: RGBA | undefined): number {
  if (!a || !b) return 0.5;
  return Math.max(0, 1 - colorDistance(a, b) / 20);
}

/** The box of an element that a design text layer should be compared with. */
export function textBoxOf(el: PageElement): Rect {
  return el.textBox ?? el.box;
}

/** How well a page element's text matches a design text layer (0-1), or 0 when the text differs too much. */
export function textScore(design: DesignNode, el: PageElement, minSimilarity = 0.6): number {
  if (!design.text || !el.text) return 0;
  const designText = applyTextTransform(design.text, design.textStyle?.textTransform);
  const sim = textSimilarity(designText, el.text);
  if (sim < minSimilarity) return 0;
  return 0.75 * sim + 0.25 * proximity(design.box, textBoxOf(el));
}

/** How well a page element's box matches a non-text design layer (0-1), or 0 when they barely overlap. */
export function boxScore(design: DesignNode, el: PageElement, minIou = 0.4): number {
  const overlap = iou(design.box, el.box);
  if (overlap < minIou) return 0;
  return 0.6 * overlap + 0.25 * sizeSimilarity(design.box, el.box) + 0.15 * colorSimilarity(design.background, el.background);
}
