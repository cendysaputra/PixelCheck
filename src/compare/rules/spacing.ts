import type { Tolerances } from "../../config/types.js";
import type { Issue, Match } from "../../types.js";
import { gapBetween } from "../../util/geometry.js";
import { formatPx } from "../../util/units.js";
import { classify } from "../severity.js";
import { issueFor, pageBox } from "./context.js";

function overlaps1d(a0: number, a1: number, b0: number, b1: number): boolean {
  return Math.min(a1, b1) - Math.max(a0, b0) > 0;
}

/** Sibling spacing rule */
export function siblingSpacingIssues(matches: Match[], tolerances: Tolerances): Issue[] {
  const byParent = new Map<string, Match[]>();
  for (const m of matches) {
    const key = m.design.parentId ?? "root";
    const list = byParent.get(key);
    if (list) list.push(m);
    else byParent.set(key, [m]);
  }

  const issues: Issue[] = [];
  for (const group of byParent.values()) {
    if (group.length < 2) continue;

    // Each layer's nearest neighbour above it in the same column, and to its left in the same row.
    // Looking only at the next layer in y order skipped columns: in a two-column layout the next
    // layer down is usually in the other column.
    for (const b of group) {
      const db = b.design.box;
      let above: Match | undefined;
      let left: Match | undefined;
      for (const a of group) {
        if (a === b) continue;
        const da = a.design.box;
        if (da.y + da.height <= db.y + 0.5 && overlaps1d(da.x, da.x + da.width, db.x, db.x + db.width)) {
          if (!above || da.y + da.height > above.design.box.y + above.design.box.height) above = a;
        }
        if (da.x + da.width <= db.x + 0.5 && overlaps1d(da.y, da.y + da.height, db.y, db.y + db.height)) {
          if (!left || da.x + da.width > left.design.box.x + left.design.box.width) left = a;
        }
      }
      if (above) pushGap(above, b, "y");
      if (left) pushGap(left, b, "x");
    }
  }
  return issues;

  /**
   * Where the words of a text layer end (side "end") or start ("start") horizontally. A fixed-width Figma
   * text box can be far wider than its words, while the page measures the words, so the box edge on the
   * side the text does not hug is no fair mark: left-aligned text is measured from its left edge, right-
   * aligned text from its right edge, centred text from its centre.
   */
  function anchor(m: Match, side: "start" | "end", which: "design" | "page"): number | undefined {
    const box = which === "design" ? m.design.box : pageBox(m);
    const align = m.design.type === "text" ? (m.design.textStyle?.textAlign ?? "left") : undefined;
    if (!align) return undefined;
    const hugs = side === "end" ? align === "right" : align === "left" || align === "justify";
    if (hugs) return undefined;
    if (align === "center") return box.x + box.width / 2;
    return side === "end" ? box.x : box.x + box.width;
  }

  function wideTextBox(m: Match): boolean {
    return m.design.type === "text" && m.design.box.width - pageBox(m).width > tolerances.spacing.warn;
  }

  function pushGap(a: Match, b: Match, axis: "x" | "y") {
    if (a.element.id === b.element.id) return;
    let want = gapBetween(a.design.box, b.design.box, axis);
    let got = gapBetween(pageBox(a), pageBox(b), axis);
    const byText = axis === "x" && (wideTextBox(a) || wideTextBox(b));
    if (byText) {
      // Compare the distance between where the words are on each side instead of the box edges
      const from = (which: "design" | "page") => anchor(a, "end", which) ?? (which === "design" ? a.design.box.x + a.design.box.width : pageBox(a).x + pageBox(a).width);
      const to = (which: "design" | "page") => anchor(b, "start", which) ?? (which === "design" ? b.design.box.x : pageBox(b).x);
      want = to("design") - from("design");
      got = to("page") - from("page");
    }
    const delta = got - want;
    const severity = classify(delta, tolerances.spacing);
    if (!severity) return;
    const where = axis === "y" ? "below" : "after";
    issues.push(
      issueFor(
        b,
        "spacing",
        severity,
        byText
          ? `Sits ${formatPx(Math.abs(delta))} ${delta > 0 ? "further from" : "closer to"} "${a.design.name}" than in the design (measured where the text is, not the text box).`
          : `Space ${where} "${a.design.name}" is ${formatPx(got)}, design says ${formatPx(want)}.`,
        { expected: want, actual: got, delta, box: pageBox(b) },
      ),
    );
  }
}
