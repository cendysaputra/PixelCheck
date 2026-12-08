import type { Issue, Rect } from "../../types.js";
import { formatPx } from "../../util/units.js";
import { classify } from "../severity.js";
import { issueFor, type Rule } from "./context.js";

function direction(dx: number, dy: number): string {
  const parts: string[] = [];
  if (Math.round(dx) !== 0) parts.push(`${formatPx(Math.abs(dx))} ${dx > 0 ? "right" : "left"}`);
  if (Math.round(dy) !== 0) parts.push(`${formatPx(Math.abs(dy))} ${dy > 0 ? "lower" : "higher"}`);
  return parts.join(" and ");
}

/** The page box that a layer should be compared with: text layers use the text box. */
function pageBox(match: Parameters<Rule>[0]): Rect {
  return match.design.type === "text" ? (match.element.textBox ?? match.element.box) : match.element.box;
}

/** Element offset from its design position. */
export const positionRule: Rule = (match, { tolerances }) => {
  const want = match.design.box;
  const got = pageBox(match);
  const dx = got.x - want.x;
  const dy = got.y - want.y;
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

/**
 * Width and height. Text layers only compare height, because glyph widths
 * differ slightly between Figma and browsers, while a height change means the
 * text wraps onto a different number of lines.
 */
export const sizeRule: Rule = (match, { tolerances }) => {
  const want = match.design.box;
  const got = pageBox(match);
  const issues: Issue[] = [];
  const dims: Array<"width" | "height"> = match.design.type === "text" ? ["height"] : ["width", "height"];
  for (const dim of dims) {
    const delta = got[dim] - want[dim];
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
