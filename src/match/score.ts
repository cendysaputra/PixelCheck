import type { DesignNode, PageElement, RGBA, Rect } from "../types.js";
import { colorDistance } from "../util/delta-e.js";
import { centerDistance, iou } from "../util/geometry.js";
import { applyTextTransform, normalizedSimilarity, normalizeText } from "../util/text.js";

/** Center proximity score */
export function proximity(a: Rect, b: Rect, falloffPx = 200): number {
  return Math.exp(-centerDistance(a, b) / falloffPx);
}

/** Size similarity score */
export function sizeSimilarity(a: Rect, b: Rect): number {
  const ratio = (x: number, y: number) => (Math.max(x, y) === 0 ? 1 : Math.min(x, y) / Math.max(x, y));
  return (ratio(a.width, b.width) + ratio(a.height, b.height)) / 2;
}

/** Colour similarity score */
export function colorSimilarity(a: RGBA | undefined, b: RGBA | undefined): number {
  if (!a || !b) return 0.5;
  return Math.max(0, 1 - colorDistance(a, b) / 20);
}

/** Compared text box */
export function textBoxOf(el: PageElement): Rect {
  return el.textBox ?? el.box;
}

/** Design text as rendered, normalized */
export function designMatchText(design: DesignNode): string {
  return design.text ? normalizeText(applyTextTransform(design.text, design.textStyle?.textTransform)) : "";
}

/** Text score from normalized text */
export function textScoreNormalized(
  design: DesignNode,
  designText: string,
  el: PageElement,
  elText: string,
  minSimilarity = 0.6,
): number {
  if (!designText || !elText) return 0;
  const sim = normalizedSimilarity(designText, elText, minSimilarity);
  if (sim === 0) return 0;
  return 0.75 * sim + 0.25 * proximity(design.box, textBoxOf(el));
}

/** Text match score */
export function textScore(design: DesignNode, el: PageElement, minSimilarity = 0.6): number {
  if (!design.text || !el.text) return 0;
  return textScoreNormalized(design, designMatchText(design), el, normalizeText(el.text), minSimilarity);
}

/** Box match score */
export function boxScore(design: DesignNode, el: PageElement, minIou = 0.4): number {
  const overlap = iou(design.box, el.box);
  if (overlap < minIou) return 0;
  return 0.6 * overlap + 0.25 * sizeSimilarity(design.box, el.box) + 0.15 * colorSimilarity(design.background, el.background);
}
