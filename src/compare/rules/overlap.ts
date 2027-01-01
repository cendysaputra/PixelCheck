import type { Issue, Match, PageElement } from "../../types.js";
import { area, intersection } from "../../util/geometry.js";
import { truncate } from "../../util/text.js";
import { issueFor, pageBox } from "./context.js";

/** Share of the smaller box that two boxes have in common */
function overlapShare(a: Parameters<typeof area>[0], b: Parameters<typeof area>[0]): number {
  const common = intersection(a, b);
  const smaller = Math.min(area(a), area(b));
  return common && smaller > 0 ? area(common) / smaller : 0;
}

/**
 * Text that runs into other text: two text layers that are apart in the design but whose words cover
 * each other on the page, as when a heading wraps onto the line below at a narrower width.
 */
export function textOverlapIssues(matches: Match[], elements: PageElement[]): Issue[] {
  const texts = matches.filter((m) => m.design.type === "text" && m.element.text);
  if (texts.length < 2) return [];
  const parents = new Map(elements.map((e) => [e.id, e.parentId]));
  const inside = (inner: string, outer: string) => {
    for (let id = parents.get(inner), n = 0; id && n < 100; id = parents.get(id), n++) if (id === outer) return true;
    return false;
  };
  const issues: Issue[] = [];
  for (let i = 0; i < texts.length; i++) {
    for (let j = i + 1; j < texts.length; j++) {
      const a = texts[i]!;
      const b = texts[j]!;
      // The same element paired twice, or one inside the other on the page (a link in a sentence)
      if (a.element.id === b.element.id || inside(a.element.id, b.element.id) || inside(b.element.id, a.element.id)) continue;
      const onPage = overlapShare(pageBox(a), pageBox(b));
      if (onPage < 0.2 || overlapShare(a.design.box, b.design.box) > 0.05) continue;
      // Report on the lower one: it is the one that usually ran into the other
      const [upper, lower] = pageBox(a).y <= pageBox(b).y ? [a, b] : [b, a];
      issues.push(
        issueFor(lower, "position", "warning", `Text runs into "${truncate(upper.element.text ?? upper.design.name, 40)}" on the page; in the design they do not touch.`, {
          expected: "apart",
          actual: `${Math.round(onPage * 100)}% covered`,
          delta: Math.round(onPage * 100),
          box: pageBox(lower),
        }),
      );
    }
  }
  return issues;
}
