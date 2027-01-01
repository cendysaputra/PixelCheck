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

  function pushGap(a: Match, b: Match, axis: "x" | "y") {
    if (a.element.id === b.element.id) return;
    const want = gapBetween(a.design.box, b.design.box, axis);
    const got = gapBetween(pageBox(a), pageBox(b), axis);
    const delta = got - want;
    const severity = classify(delta, tolerances.spacing);
    if (!severity) return;
    const where = axis === "y" ? "below" : "after";
    issues.push(
      issueFor(
        b,
        "spacing",
        severity,
        `Space ${where} "${a.design.name}" is ${formatPx(got)}, design says ${formatPx(want)}.`,
        { expected: want, actual: got, delta, box: pageBox(b) },
      ),
    );
  }
}
