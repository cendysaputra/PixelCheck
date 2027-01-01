import { describe, expect, it } from "vitest";
import { textOverlapIssues } from "../../src/compare/rules/overlap.js";
import type { Match, Rect } from "../../src/types.js";
import { designNode, element } from "../helpers/page.js";

const box = (x: number, y: number, width: number, height: number): Rect => ({ x, y, width, height });

function text(id: string, words: string, designBox: Rect, pageBox: Rect, parentId: string | null = null): Match {
  return {
    design: designNode({ id: `d${id}`, name: words, type: "text", text: words, box: designBox }),
    element: element({ id: `e${id}`, parentId, text: words, box: pageBox, textBox: pageBox }),
    score: 1,
    method: "text",
  };
}

describe("textOverlapIssues", () => {
  it("reports text that runs into other text on the page", () => {
    // The heading wrapped onto a second line and now covers the subtitle
    const title = text("1", "A heading that wraps", box(0, 0, 600, 40), box(0, 0, 300, 80));
    const sub = text("2", "The subtitle", box(0, 56, 600, 24), box(0, 56, 300, 24));
    const issues = textOverlapIssues([title, sub], [title.element, sub.element]);
    expect(issues).toHaveLength(1);
    expect(issues[0]).toMatchObject({ kind: "position", severity: "warning", designNodeName: "The subtitle", actual: "100% covered" });
    expect(issues[0]?.message).toBe('Text runs into "A heading that wraps" on the page; in the design they do not touch.');
  });

  it("leaves alone text apart on both sides, text that overlaps in the design too, and a link inside a sentence", () => {
    const a = text("1", "One", box(0, 0, 100, 20), box(0, 0, 100, 20));
    const b = text("2", "Two", box(0, 40, 100, 20), box(0, 40, 100, 20));
    expect(textOverlapIssues([a, b], [a.element, b.element])).toEqual([]);
    const c = text("3", "Badge", box(0, 0, 50, 20), box(0, 0, 50, 20));
    expect(textOverlapIssues([a, c], [a.element, c.element])).toEqual([]);
    const sentence = text("4", "Read the terms first", box(0, 100, 300, 20), box(0, 100, 300, 20));
    const wrapper = element({ id: "span", parentId: "e4" });
    const link = text("5", "terms", box(200, 200, 50, 20), box(80, 100, 50, 20), "span");
    expect(textOverlapIssues([sentence, link], [sentence.element, wrapper, link.element])).toEqual([]);
  });
});
