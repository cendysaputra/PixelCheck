import type { Tolerances } from "../../config/types.js";
import type { Issue, Match, Rect } from "../../types.js";
import { gapBetween } from "../../util/geometry.js";
import { formatPx } from "../../util/units.js";
import { classify } from "../severity.js";
import { issueFor } from "./context.js";

function pageBox(m: Match): Rect {
  return m.design.type === "text" ? (m.element.textBox ?? m.element.box) : m.element.box;
}

function overlaps1d(a0: number, a1: number, b0: number, b1: number): boolean {
  return Math.min(a1, b1) - Math.max(a0, b0) > 0;
}

/**
 * Compare the space between neighbouring layers that share a parent: the gap
 * between a heading and the paragraph below it, or between two buttons in a row.
 * This catches margins that drifted even when each element looks right on its own.
 */
export function siblingSpacingIssues(matches: Match[], tolerances: Tolerances): Issue[] {
  const byParent = new Map<string, Match[]>();
  for (const m of matches) {
    const key = m.design.parentId ?? "root";
    const list = byParent.get(key) ?? [];
    // One element can stand for a frame and its label; keep one entry per design layer.
    list.push(m);
    byParent.set(key, list);
  }

  const issues: Issue[] = [];
  for (const group of byParent.values()) {
    if (group.length < 2) continue;

    // Vertical neighbours: sorted top to bottom, design boxes not overlapping vertically.
    const vertical = [...group].sort((a, b) => a.design.box.y - b.design.box.y);
    for (let i = 1; i < vertical.length; i++) {
      const a = vertical[i - 1]!;
      const b = vertical[i]!;
      const da = a.design.box;
      const db = b.design.box;
      if (overlaps1d(da.y, da.y + da.height, db.y, db.y + db.height)) continue;
      if (!overlaps1d(da.x, da.x + da.width, db.x, db.x + db.width)) continue;
      pushGap(a, b, "y");
    }

    // Horizontal neighbours: same row, sorted left to right.
    const horizontal = [...group].sort((a, b) => a.design.box.x - b.design.box.x);
    for (let i = 1; i < horizontal.length; i++) {
      const a = horizontal[i - 1]!;
      const b = horizontal[i]!;
      const da = a.design.box;
      const db = b.design.box;
      if (!overlaps1d(da.y, da.y + da.height, db.y, db.y + db.height)) continue;
      if (overlaps1d(da.x, da.x + da.width, db.x, db.x + db.width)) continue;
      pushGap(a, b, "x");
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
