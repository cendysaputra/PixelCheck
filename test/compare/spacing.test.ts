import { describe, expect, it } from "vitest";
import { DEFAULT_TOLERANCES } from "../../src/config/defaults.js";
import { siblingSpacingIssues } from "../../src/compare/rules/spacing.js";
import type { Match, Rect } from "../../src/types.js";
import { designNode, element } from "../helpers/page.js";

const box = (x: number, y: number, width: number, height: number): Rect => ({ x, y, width, height });

function m(name: string, designBox: Rect, pageBox: Rect, parentId = "p"): Match {
  return {
    design: designNode({ name, box: designBox, parentId }),
    element: element({ box: pageBox }),
    score: 1,
    method: "geometry",
  };
}

describe("siblingSpacingIssues", () => {
  it("is silent when the stack keeps its rhythm", () => {
    const matches = [m("Title", box(0, 0, 300, 40), box(0, 10, 300, 40)), m("Copy", box(0, 64, 300, 40), box(0, 74, 300, 40))];
    expect(siblingSpacingIssues(matches, DEFAULT_TOLERANCES)).toEqual([]);
  });

  it("flags a vertical gap that drifted", () => {
    const matches = [m("Title", box(0, 0, 300, 40), box(0, 0, 300, 40)), m("Copy", box(0, 64, 300, 40), box(0, 56, 300, 40))];
    const [issue] = siblingSpacingIssues(matches, DEFAULT_TOLERANCES);
    expect(issue).toMatchObject({ kind: "spacing", severity: "error", expected: 24, actual: 16, designNodeName: "Copy" });
    expect(issue?.message).toBe('Space below "Title" is 16px, design says 24px.');
  });

  it("flags a horizontal gap in a row", () => {
    const matches = [m("Primary", box(0, 0, 100, 40), box(0, 0, 100, 40)), m("Secondary", box(116, 0, 100, 40), box(112, 0, 100, 40))];
    const [issue] = siblingSpacingIssues(matches, DEFAULT_TOLERANCES);
    expect(issue?.message).toBe('Space after "Primary" is 12px, design says 16px.');
  });

  it("only compares layers that share a parent", () => {
    const matches = [m("A", box(0, 0, 100, 40), box(0, 0, 100, 40), "p1"), m("B", box(0, 64, 100, 40), box(0, 50, 100, 40), "p2")];
    expect(siblingSpacingIssues(matches, DEFAULT_TOLERANCES)).toEqual([]);
  });

  it("skips pairs that are the same element", () => {
    const shared = element({ box: box(0, 0, 100, 100) });
    const matches: Match[] = [
      { design: designNode({ name: "A", box: box(0, 0, 100, 40), parentId: "p" }), element: shared, score: 1, method: "text" },
      { design: designNode({ name: "B", box: box(0, 60, 100, 40), parentId: "p" }), element: shared, score: 1, method: "text" },
    ];
    expect(siblingSpacingIssues(matches, DEFAULT_TOLERANCES)).toEqual([]);
  });

  it("measures each column of a two-column layout on its own", () => {
    // Left and right columns interleave in y order; the gap inside the left column is what drifted
    const matches = [
      m("Left 1", box(0, 0, 300, 40), box(0, 0, 300, 40)),
      m("Right 1", box(400, 10, 300, 40), box(400, 10, 300, 40)),
      m("Left 2", box(0, 64, 300, 40), box(0, 52, 300, 40)),
      m("Right 2", box(400, 74, 300, 40), box(400, 74, 300, 40)),
    ];
    const issues = siblingSpacingIssues(matches, DEFAULT_TOLERANCES).filter((i) => i.message.startsWith("Space below"));
    expect(issues.map((i) => i.message)).toEqual(['Space below "Left 1" is 12px, design says 24px.']);
  });

  it("measures from where the words are when a Figma text box is wider than its text", () => {
    const style = { fontFamily: "Inter", fontSize: 16, fontWeight: 400, lineHeight: 24, letterSpacing: 0, textAlign: "left" as const };
    const label: Match = {
      // A 200px fixed-width text box holding a 60px word
      design: designNode({ name: "Label", type: "text", text: "Email", box: box(0, 0, 200, 24), parentId: "p", textStyle: style }),
      element: element({ text: "Email", box: box(0, 0, 60, 24), textBox: box(0, 0, 60, 24) }),
      score: 1,
      method: "text",
    };
    const icon = (x: number) => m("Icon", box(220, 0, 24, 24), box(x, 0, 24, 24));
    // The icon starts 220px after the label's start on both sides: no issue, though the box gap looks like 20 vs 160
    expect(siblingSpacingIssues([label, icon(220)], DEFAULT_TOLERANCES)).toEqual([]);
    const [issue] = siblingSpacingIssues([label, icon(212)], DEFAULT_TOLERANCES);
    expect(issue?.message).toBe('Sits 8px closer to "Label" than in the design (measured where the text is, not the text box).');
  });
});
