import type { DesignNode, Match, PageElement } from "../types.js";
import { boxScore, proximity, textBoxOf, textScore } from "./score.js";

export interface MatchOptions {
  /** Minimum text similarity for a text pair. */
  minTextSimilarity?: number;
  /** Minimum IoU for a box pair. */
  minIou?: number;
}

export interface MatchResult {
  matches: Match[];
  /** Design layers with no page counterpart. */
  unmatched: DesignNode[];
}

/** Layers worth comparing as boxes: they carry something visible of their own. */
export function isBoxLayer(node: DesignNode): boolean {
  if (node.type === "text" || node.type === "vector" || node.type === "group") return false;
  return Boolean(node.background || node.borderColor || node.borderRadius || node.padding || node.type === "image");
}

interface Candidate {
  design: DesignNode;
  element: PageElement;
  score: number;
  method: Match["method"];
}

/** Greedy one-to-one assignment, best score first. */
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

/**
 * Pair design layers with page elements in three passes:
 * explicit data-figma hints, then text content, then box overlap.
 * One element may match one text layer and one box layer (a button's
 * frame and its label are often the same <a>).
 */
export function matchDesignToPage(design: DesignNode[], elements: PageElement[], options: MatchOptions = {}): MatchResult {
  const layers = design.filter((n) => n.depth > 0);
  const usedDesign = new Set<string>();
  const usedForText = new Set<string>();
  const usedForBox = new Set<string>();
  const matches: Match[] = [];

  // 1. data-figma hints, matched by layer name.
  const hinted = elements.filter((e) => e.figmaHint);
  const hintCandidates: Candidate[] = [];
  for (const el of hinted) {
    const wanted = el.figmaHint?.trim().toLowerCase();
    for (const node of layers) {
      if (node.name.trim().toLowerCase() !== wanted) continue;
      const box = node.type === "text" ? textBoxOf(el) : el.box;
      hintCandidates.push({ design: node, element: el, score: 0.9 + 0.1 * proximity(node.box, box), method: "hint" });
    }
  }
  for (const c of assign(hintCandidates, usedDesign, new Set())) {
    (c.design.type === "text" ? usedForText : usedForBox).add(c.element.id);
    matches.push(c);
  }

  // 2. Text layers by content.
  const textCandidates: Candidate[] = [];
  for (const node of layers) {
    if (node.type !== "text" || usedDesign.has(node.id)) continue;
    for (const el of elements) {
      const score = textScore(node, el, options.minTextSimilarity);
      if (score > 0) textCandidates.push({ design: node, element: el, score, method: "text" });
    }
  }
  matches.push(...assign(textCandidates, usedDesign, usedForText));

  // 3. Visible boxes by overlap.
  const boxCandidates: Candidate[] = [];
  for (const node of layers) {
    if (!isBoxLayer(node) || usedDesign.has(node.id)) continue;
    for (const el of elements) {
      const score = boxScore(node, el, options.minIou);
      if (score > 0) boxCandidates.push({ design: node, element: el, score, method: "geometry" });
    }
  }
  matches.push(...assign(boxCandidates, usedDesign, usedForBox));

  const unmatched = layers.filter((n) => !usedDesign.has(n.id) && (n.type === "text" || isBoxLayer(n)));
  matches.sort((a, b) => a.design.box.y - b.design.box.y || a.design.box.x - b.design.box.x);
  return { matches, unmatched };
}
