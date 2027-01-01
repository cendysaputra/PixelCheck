import type { DesignNode, Match, PageElement } from "../types.js";
import { iou } from "../util/geometry.js";
import { closestMatch, normalizeText } from "../util/text.js";
import { boxScore, designMatchText, proximity, textBoxOf, textScoreNormalized } from "./score.js";

export interface MatchOptions {
  /** Min text similarity */
  minTextSimilarity?: number;
  /** Min box IoU */
  minIou?: number;
}

export interface MatchResult {
  matches: Match[];
  /** Unmatched design layers */
  unmatched: DesignNode[];
}

/** Comparable box layer */
export function isBoxLayer(node: DesignNode): boolean {
  if (node.type === "text" || node.type === "vector" || node.type === "group") return false;
  return Boolean(node.background || node.gradient || node.borderColor || node.borderRadius || node.padding || node.type === "image");
}

/** Largest side of a layer that is taken for an icon */
const ICON_MAX = 64;

/**
 * An icon: a small vector, or a small group, frame or component instance with no fill of its own
 * (the usual shape of an icon component). Icons are paired by position with the page's <svg> and
 * <img> elements, and only their position and size are compared.
 */
export function isIconLayer(node: DesignNode): boolean {
  if (node.type === "text" || node.type === "image" || isBoxLayer(node)) return false;
  const { width, height } = node.box;
  return width >= 6 && height >= 6 && width <= ICON_MAX && height <= ICON_MAX;
}

function isIconElement(el: PageElement): boolean {
  const small = el.box.width <= ICON_MAX * 1.5 && el.box.height <= ICON_MAX * 1.5 && el.box.width > 0 && el.box.height > 0;
  return small && (el.tag === "svg" || el.tag === "img" || (el.backgroundImage === "image" && !el.text));
}

interface Candidate {
  design: DesignNode;
  element: PageElement;
  score: number;
  method: Match["method"];
}

/** Greedy one-to-one assignment */
function assign(candidates: Candidate[], usedDesign: Set<string>, usedElements: Set<string>): Candidate[] {
  candidates.sort((a, b) => b.score - a.score);
  const picked: Candidate[] = [];
  for (const c of candidates) {
    if (usedDesign.has(c.design.id) || usedElements.has(c.element.id)) continue;
    usedDesign.add(c.design.id);
    usedElements.add(c.element.id);
    picked.push(c);
  }
  return picked;
}

/** A data-figma value as a layer id ("12:34", or "12-34" as in a Figma link), or null when it is a name */
function hintId(wanted: string): string | null {
  return /^i?\d+[:-]\d+([;:-]\d+)*$/.test(wanted) ? wanted.replace(/-/g, ":").toUpperCase() : null;
}

/**
 * data-figma values (and selectors map keys) on the page that name no layer of the frame but are close
 * to one: usually a typo or a renamed layer, which otherwise only shows as a layer that did not pair.
 * Tags that look like no layer are left alone, since a site tags elements for other frames too.
 */
export function unknownHints(design: DesignNode[], elements: PageElement[]): Array<{ hint: string; layer: string }> {
  const layerNames = [...new Set(design.filter((n) => n.depth > 0).map((n) => n.name.trim()))];
  const names = new Set(layerNames.map((n) => n.toLowerCase()));
  const ids = new Set(design.map((n) => n.id.toUpperCase()));
  const out = new Map<string, string>();
  for (const el of elements) {
    const raw = el.figmaHint?.trim();
    if (!raw || out.has(raw)) continue;
    const wanted = raw.toLowerCase();
    const id = hintId(wanted);
    if (names.has(wanted) || id) continue;
    const near = closestMatch(raw, layerNames);
    if (near) out.set(raw, near);
  }
  return [...out].map(([hint, layer]) => ({ hint, layer }));
}

/** Match layers to elements */
export function matchDesignToPage(design: DesignNode[], elements: PageElement[], options: MatchOptions = {}): MatchResult {
  const layers = design.filter((n) => n.depth > 0);
  const usedDesign = new Set<string>();
  const usedForText = new Set<string>();
  const usedForBox = new Set<string>();
  const matches: Match[] = [];

  // Hint pass
  const hinted = elements.filter((e) => e.figmaHint);
  const hintCandidates: Candidate[] = [];
  for (const el of hinted) {
    const wanted = el.figmaHint?.trim().toLowerCase() ?? "";
    // A node id ("12:34", or "12-34" as in a Figma link) names one layer even when names repeat
    const wantedId = hintId(wanted);
    for (const node of layers) {
      if (node.name.trim().toLowerCase() !== wanted && node.id.toUpperCase() !== wantedId) continue;
      const box = node.type === "text" ? textBoxOf(el) : el.box;
      hintCandidates.push({ design: node, element: el, score: 0.9 + 0.1 * proximity(node.box, box), method: "hint" });
    }
  }
  for (const c of assign(hintCandidates, usedDesign, new Set())) {
    (c.design.type === "text" ? usedForText : usedForBox).add(c.element.id);
    matches.push(c);
  }

  // Text pass, normalized once
  const textCandidates: Candidate[] = [];
  const textElements = elements.filter((el) => el.text).map((el) => ({ el, text: normalizeText(el.text ?? "") }));
  for (const node of layers) {
    if (node.type !== "text" || usedDesign.has(node.id) || !node.text || node.dynamicText) continue;
    const designText = designMatchText(node);
    for (const { el, text } of textElements) {
      const score = textScoreNormalized(node, designText, el, text, options.minTextSimilarity);
      if (score > 0) textCandidates.push({ design: node, element: el, score, method: "text" });
    }
  }
  matches.push(...assign(textCandidates, usedDesign, usedForText));

  // Text that changes on the page (dates, prices): pair with a text element in the same place
  const dynamicCandidates: Candidate[] = [];
  for (const node of layers) {
    if (!node.dynamicText || usedDesign.has(node.id)) continue;
    for (const { el } of textElements) {
      const overlap = iou(node.box, textBoxOf(el));
      if (overlap >= 0.3) dynamicCandidates.push({ design: node, element: el, score: 0.5 + 0.5 * overlap, method: "geometry" });
    }
  }
  matches.push(...assign(dynamicCandidates, usedDesign, usedForText));

  // Box pass
  const boxCandidates: Candidate[] = [];
  // Only elements that overlap a layer can reach the IoU threshold, so look them up in a grid
  const grid = new SpatialGrid(elements);
  for (const node of layers) {
    if (!isBoxLayer(node) || usedDesign.has(node.id)) continue;
    for (const el of grid.near(node.box)) {
      const score = boxScore(node, el, options.minIou);
      if (score > 0) boxCandidates.push({ design: node, element: el, score, method: "geometry" });
    }
  }
  matches.push(...assign(boxCandidates, usedDesign, usedForBox));

  // Icon pass: small vectors and icon components with the page's small pictures, by position
  const iconCandidates: Candidate[] = [];
  const icons = elements.filter(isIconElement);
  if (icons.length > 0) {
    const iconGrid = new SpatialGrid(icons);
    const byId = new Map(layers.map((n) => [n.id, n]));
    for (const node of layers) {
      if (!isIconLayer(node) || usedDesign.has(node.id)) continue;
      // The paths inside an icon are part of it, not icons of their own
      const parent = node.parentId ? byId.get(node.parentId) : undefined;
      if (parent && isIconLayer(parent)) continue;
      for (const el of iconGrid.near(node.box)) {
        if (usedForBox.has(el.id)) continue;
        const overlap = iou(node.box, el.box);
        const near = proximity(node.box, el.box, 24);
        if (overlap >= 0.25 && near >= 0.3) iconCandidates.push({ design: node, element: el, score: 0.5 * overlap + 0.5 * near, method: "geometry" });
      }
    }
  }
  matches.push(...assign(iconCandidates, usedDesign, usedForBox));

  // Skip empty text
  const unmatched = layers.filter((n) => !usedDesign.has(n.id) && (n.type === "text" ? Boolean(n.text?.trim()) : isBoxLayer(n)));
  matches.sort((a, b) => a.design.box.y - b.design.box.y || a.design.box.x - b.design.box.x);
  return { matches, unmatched };
}

/** Elements bucketed by 256px cells, to find the ones overlapping a box without checking them all */
class SpatialGrid {
  private static readonly CELL = 256;
  private readonly cells = new Map<string, number[]>();

  constructor(private readonly elements: PageElement[]) {
    elements.forEach((el, i) => {
      for (const key of this.keys(el.box)) {
        const list = this.cells.get(key);
        if (list) list.push(i);
        else this.cells.set(key, [i]);
      }
    });
  }

  private *keys(r: { x: number; y: number; width: number; height: number }): Generator<string> {
    const c = SpatialGrid.CELL;
    const x1 = Math.floor((r.x + Math.max(0, r.width)) / c);
    const y1 = Math.floor((r.y + Math.max(0, r.height)) / c);
    for (let x = Math.floor(r.x / c); x <= x1; x++) for (let y = Math.floor(r.y / c); y <= y1; y++) yield `${x},${y}`;
  }

  /** Elements sharing a cell with the box, each once, in their original order */
  near(box: { x: number; y: number; width: number; height: number }): PageElement[] {
    const found = new Set<number>();
    for (const key of this.keys(box)) for (const i of this.cells.get(key) ?? []) found.add(i);
    return [...found].sort((a, b) => a - b).map((i) => this.elements[i]!);
  }
}
