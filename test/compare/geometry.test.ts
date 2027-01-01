import { describe, expect, it } from "vitest";
import { DEFAULT_TOLERANCES } from "../../src/config/defaults.js";
import { positionRule, sizeRule } from "../../src/compare/rules/geometry.js";
import type { DesignNode, Match, PageElement } from "../../src/types.js";
import { designNode, element } from "../helpers/page.js";

const ctx = { tolerances: DEFAULT_TOLERANCES };
const box = (x: number, y: number, width: number, height: number) => ({ x, y, width, height });

function pair(d: Partial<DesignNode>, e: Partial<PageElement>): Match {
  return { design: designNode(d), element: element(e), score: 1, method: "geometry" };
}

describe("positionRule", () => {
  it("is silent within tolerance", () => {
    expect(positionRule(pair({ box: box(10, 10, 50, 50) }, { box: box(12, 9, 50, 50) }), ctx)).toEqual([]);
  });

  it("describes the direction of the offset", () => {
    const [issue] = positionRule(pair({ box: box(10, 10, 50, 50) }, { box: box(14, 0, 50, 50) }), ctx);
    expect(issue).toMatchObject({ kind: "position", severity: "error", delta: 10, expected: "10, 10", actual: "14, 0" });
    expect(issue?.message).toBe("Sits 4px further right and 10px higher than in the design.");
  });

  it("uses the text box for text layers", () => {
    const m = pair(
      { type: "text", text: "a", box: box(100, 10, 50, 20) },
      { text: "a", box: box(0, 10, 500, 20), textBox: box(100, 10, 48, 20) },
    );
    expect(positionRule(m, ctx)).toEqual([]);
  });

  it("compares centred text by its centre and right-aligned text by its right edge", () => {
    const text = (textAlign: "center" | "right", textBox: ReturnType<typeof box>) =>
      pair(
        { type: "text", text: "Buy", box: box(100, 10, 300, 20), textStyle: { fontFamily: "Inter", fontSize: 16, fontWeight: 400, lineHeight: 20, letterSpacing: 0, textAlign } },
        { text: "Buy", box: textBox, textBox },
      );
    // The words sit in the middle of a 300px wide Figma box
    expect(positionRule(text("center", box(226, 10, 48, 20)), ctx)).toEqual([]);
    expect(positionRule(text("right", box(352, 10, 48, 20)), ctx)).toEqual([]);
    const [off] = positionRule(text("center", box(246, 10, 48, 20)), ctx);
    expect(off?.message).toBe("Sits 20px further right than in the design.");
  });
});

describe("fixed-height text boxes", () => {
  const fixed = (sits: "top" | "center" | "bottom", page: ReturnType<typeof box>) =>
    pair({ type: "text", text: "Buy now", box: box(0, 0, 120, 48), fixedTextHeight: sits }, { text: "Buy now", box: page, textBox: page });

  it("compares the text where it sits in the box", () => {
    // One 24px line in the middle of a 48px box sits at y 12
    expect(positionRule(fixed("center", box(0, 12, 120, 24)), ctx)).toEqual([]);
    expect(positionRule(fixed("bottom", box(0, 24, 120, 24)), ctx)).toEqual([]);
    expect(positionRule(fixed("top", box(0, 0, 120, 24)), ctx)).toEqual([]);
  });

  it("only reports text taller than the box", () => {
    expect(sizeRule(fixed("top", box(0, 0, 120, 24)), ctx)).toEqual([]);
    expect(sizeRule(fixed("top", box(0, 0, 120, 72)), ctx)).toHaveLength(1);
  });
});

describe("sizeRule", () => {
  it("flags width and height separately for boxes", () => {
    const issues = sizeRule(pair({ box: box(0, 0, 180, 52) }, { box: box(0, 0, 170, 48) }), ctx);
    expect(issues.map((i) => `${i.message}`)).toEqual(["Width is 170px, design says 180px.", "Height is 48px, design says 52px."]);
    expect(issues.map((i) => i.severity)).toEqual(["error", "warning"]);
  });

  it("only checks height for text and hints at wrapping", () => {
    const m = pair(
      { type: "text", text: "a", box: box(0, 0, 300, 28) },
      { text: "a", box: box(0, 0, 300, 56), textBox: box(0, 0, 250, 56) },
    );
    const issues = sizeRule(m, ctx);
    expect(issues).toHaveLength(1);
    expect(issues[0]?.message).toContain("wraps differently");
  });
});
