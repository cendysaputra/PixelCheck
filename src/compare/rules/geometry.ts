import type { Issue } from "../../types.js";
import { formatPx } from "../../util/units.js";
import { classify } from "../severity.js";
import { issueFor, pageBox, type Rule } from "./context.js";

function direction(dx: number, dy: number): string {
  const x = `${formatPx(Math.abs(dx))} ${dx > 0 ? "further right" : "further left"}`;
  const y = `${formatPx(Math.abs(dy))} ${dy > 0 ? "lower" : "higher"}`;
  const parts = [Math.round(dx) !== 0 && x, Math.round(dy) !== 0 && y].filter(Boolean);
  // Sub-pixel offset fallback
  if (parts.length === 0) return Math.abs(dx) >= Math.abs(dy) ? x : y;
  return parts.join(" and ");
}

/**
 * Horizontal offset of a pair. A Figma text box is often wider than its words; the page measures the
 * words themselves. So centred text is compared by its centre and right-aligned text by its right edge,
 * where the words sit in both.
 */
function horizontalOffset(match: Parameters<Rule>[0], got: { x: number; width: number }): number {
  const want = match.design.box;
  const align = match.design.type === "text" ? match.design.textStyle?.textAlign : undefined;
  if (align === "center") return got.x + got.width / 2 - (want.x + want.width / 2);
  if (align === "right") return got.x + got.width - (want.x + want.width);
  return got.x - want.x;
}

/**
 * Vertical offset of a pair. A fixed-height Figma text box can be taller than its lines, with the text
 * at its top, middle or bottom; the page measures the lines. So such text is compared where it sits.
 */
function verticalOffset(match: Parameters<Rule>[0], got: { y: number; height: number }): number {
  const want = match.design.box;
  const sits = match.design.type === "text" ? match.design.fixedTextHeight : undefined;
  if (sits === "center") return got.y + got.height / 2 - (want.y + want.height / 2);
  if (sits === "bottom") return got.y + got.height - (want.y + want.height);
  return got.y - want.y;
}

/** Position rule */
export const positionRule: Rule = (match, { tolerances }) => {
  const want = match.design.box;
  const got = pageBox(match);
  const dx = horizontalOffset(match, got);
  const dy = verticalOffset(match, got);
  const delta = Math.max(Math.abs(dx), Math.abs(dy));
  const severity = classify(delta, tolerances.position);
  if (!severity) return [];
  return [
    issueFor(match, "position", severity, `Sits ${direction(dx, dy)} than in the design.`, {
      expected: `${Math.round(want.x)}, ${Math.round(want.y)}`,
      actual: `${Math.round(got.x)}, ${Math.round(got.y)}`,
      delta,
      box: got,
    }),
  ];
};

/** Size rule */
export const sizeRule: Rule = (match, { tolerances }) => {
  const want = match.design.box;
  const got = pageBox(match);
  const issues: Issue[] = [];
  const dims: Array<"width" | "height"> = match.design.type === "text" ? ["height"] : ["width", "height"];
  for (const dim of dims) {
    const delta = got[dim] - want[dim];
    // Lines shorter than a fixed-height Figma text box are fine; only text taller than the box is off
    if (match.design.type === "text" && match.design.fixedTextHeight && delta < 0) continue;
    const severity = classify(delta, tolerances.size);
    if (!severity) continue;
    const hint = match.design.type === "text" && dim === "height" && Math.abs(delta) > want.height / 3 ? " The text probably wraps differently." : "";
    issues.push(
      issueFor(match, "size", severity, `${dim === "width" ? "Width" : "Height"} is ${formatPx(got[dim])}, design says ${formatPx(want[dim])}.${hint}`, {
        expected: want[dim],
        actual: got[dim],
        delta,
        box: got,
      }),
    );
  }
  return issues;
};
