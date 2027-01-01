import { describe, expect, it } from "vitest";
import { DEFAULT_TOLERANCES } from "../../src/config/defaults.js";
import { borderRule, gapRule, paddingRule, radiusRule, shadowRule } from "../../src/compare/rules/box-style.js";
import type { DesignNode, Match, PageElement } from "../../src/types.js";
import { designNode, element } from "../helpers/page.js";

const ctx = { tolerances: DEFAULT_TOLERANCES };
const gray = { r: 229, g: 231, b: 235, a: 1 };

function pair(d: Partial<DesignNode>, e: Partial<PageElement>): Match {
  return {
    design: designNode({ box: { x: 0, y: 0, width: 180, height: 52 }, ...d }),
    element: element({ box: { x: 0, y: 0, width: 180, height: 52 }, ...e }),
    score: 1,
    method: "geometry",
  };
}

describe("radiusRule", () => {
  it("flags a smaller radius", () => {
    expect(radiusRule(pair({ borderRadius: 8 }, { borderRadius: 6 }), ctx)[0]).toMatchObject({ severity: "warning", delta: -2 });
  });

  it("compares corner by corner when the corners differ", () => {
    // The design rounds the top corners only; the page rounds all four
    const [issue] = radiusRule(pair({ borderRadius: 12, cornerRadii: [12, 12, 0, 0] }, { borderRadius: 12 }), ctx);
    expect(issue?.message).toBe("Corner radius bottom-right, bottom-left is off: 12px 12px 12px 12px vs design 12px 12px 0px 0px.");
    expect(issue?.severity).toBe("error");
    expect(radiusRule(pair({ borderRadius: 12, cornerRadii: [12, 12, 0, 0] }, { borderRadius: 12, cornerRadii: [12, 12, 0, 0] }), ctx)).toEqual([]);
  });

  it("treats a pill radius as equal to half the height", () => {
    expect(radiusRule(pair({ borderRadius: 26 }, { borderRadius: 9999 }), ctx)).toEqual([]);
  });

  it("is silent without radius on both sides", () => {
    expect(radiusRule(pair({}, {}), ctx)).toEqual([]);
  });
});

describe("borderRule", () => {
  it("reports extra and missing borders", () => {
    expect(borderRule(pair({}, { borderWidth: 1, borderColor: gray }), ctx)[0]?.message).toBe(
      "Has a 1px border the design does not have.",
    );
    expect(borderRule(pair({ borderWidth: 2, borderColor: gray }, {}), ctx)[0]?.message).toBe("Border of 2px is missing.");
  });

  it("reports width and color differences", () => {
    const issues = borderRule(
      pair({ borderWidth: 1, borderColor: gray }, { borderWidth: 2, borderColor: { r: 0, g: 0, b: 0, a: 1 } }),
      ctx,
    );
    expect(issues.map((i) => i.severity)).toEqual(["info", "error"]);
  });
});

describe("borderRule per side", () => {
  it("tells a bottom border from a border all round", () => {
    const divider = { borderWidth: 1, borderColor: gray, borderSides: { top: 0, right: 0, bottom: 1, left: 0 } };
    const [issue] = borderRule(pair(divider, { borderWidth: 1, borderColor: gray, borderSides: { top: 1, right: 1, bottom: 1, left: 1 } }), ctx);
    expect(issue).toMatchObject({ kind: "border", severity: "warning" });
    expect(issue?.message).toBe("Border top/right/left is off: 1px 1px 1px 1px vs design 0px 0px 1px 0px (top right bottom left).");
    expect(borderRule(pair(divider, { borderWidth: 1, borderColor: gray, borderSides: { top: 0, right: 0, bottom: 1, left: 0 } }), ctx)).toEqual([]);
    // A page border of the same width all round, against a design with even sides, needs no side by side look
    expect(borderRule(pair({ borderWidth: 1, borderColor: gray }, { borderWidth: 1, borderColor: gray, borderSides: { top: 1, right: 1, bottom: 1, left: 1 } }), ctx)).toEqual([]);
  });
});

describe("paddingRule", () => {
  it("names the sides that are off", () => {
    const [issue] = paddingRule(
      pair({ padding: { top: 14, right: 24, bottom: 14, left: 24 } }, { padding: { top: 12, right: 16, bottom: 14, left: 16 } }),
      ctx,
    );
    expect(issue?.message).toBe("Padding right/left is off: 12px 16px 14px 16px vs design 14px 24px 14px 24px.");
    expect(issue?.severity).toBe("error");
  });

  it("counts the border as part of the page's padding", () => {
    const design = { padding: { top: 16, right: 16, bottom: 16, left: 16 } };
    const border = { top: 4, right: 4, bottom: 4, left: 4 };
    // CSS padding 12 inside a 4px border leaves the content 16px from the edge, as in Figma
    expect(paddingRule(pair(design, { padding: { top: 12, right: 12, bottom: 12, left: 12 }, borderSides: border }), ctx)).toEqual([]);
    const [issue] = paddingRule(pair(design, { padding: { top: 16, right: 16, bottom: 16, left: 16 }, borderSides: border }), ctx);
    expect(issue?.message).toBe("Padding top/right/bottom/left is off: 20px 20px 20px 20px (with the border) vs design 16px 16px 16px 16px.");
    // Inside a 4px border, 12px of CSS padding leaves the 16px the design has
    expect(issue?.cssFix).toBe("padding: 12px 12px 12px 12px;");
  });

  it("is silent within tolerance or without auto layout", () => {
    expect(paddingRule(pair({ padding: { top: 14, right: 24, bottom: 14, left: 24 } }, { padding: { top: 13, right: 23, bottom: 15, left: 24 } }), ctx)).toEqual([]);
    expect(paddingRule(pair({}, { padding: { top: 1, right: 1, bottom: 1, left: 1 } }), ctx)).toEqual([]);
  });
});

describe("gapRule across lines", () => {
  it("compares the gap between the lines of a wrapping stack", () => {
    const design = { itemSpacing: 24, crossSpacing: 32, layoutMode: "horizontal" as const };
    expect(gapRule(pair(design, { gap: 24, crossGap: 32, flexDirection: "row" }), ctx)).toEqual([]);
    const [issue] = gapRule(pair(design, { gap: 24, crossGap: 16, flexDirection: "row" }), ctx);
    expect(issue?.message).toBe("Gap between lines of items is 16px, design says 32px.");
    expect(issue?.cssFix).toBe("row-gap: 32px;");
    expect(gapRule(pair(design, { gap: 16, crossGap: 32, flexDirection: "row" }), ctx)[0]?.cssFix).toBe("column-gap: 24px;");
    expect(gapRule(pair({ itemSpacing: 24, layoutMode: "vertical" }, { gap: 16, flexDirection: "column" }), ctx)[0]?.cssFix).toBe("row-gap: 24px;");
  });
});

describe("gapRule", () => {
  it("compares item spacing with CSS gap", () => {
    expect(gapRule(pair({ itemSpacing: 32 }, { gap: 24 }), ctx)[0]).toMatchObject({ kind: "spacing", severity: "error" });
    expect(gapRule(pair({ itemSpacing: 32 }, { gap: 31 }), ctx)).toEqual([]);
    expect(gapRule(pair({ itemSpacing: 32 }, {}), ctx)).toEqual([]);
  });

  it("leaves the gap alone when the page lays the items out on the other axis", () => {
    expect(gapRule(pair({ itemSpacing: 32, layoutMode: "vertical" }, { gap: 0, flexDirection: "row" }), ctx)).toEqual([]);
    expect(gapRule(pair({ itemSpacing: 32, layoutMode: "vertical" }, { gap: 24, flexDirection: "column" }), ctx)).toHaveLength(1);
    expect(gapRule(pair({ itemSpacing: 32, layoutMode: "horizontal" }, { gap: 24, flexDirection: "row-reverse" }), ctx)).toHaveLength(1);
  });
});

describe("shadowRule", () => {
  const black = { r: 0, g: 0, b: 0, a: 0.1 };
  const pair = (want?: object, got?: object): Match => ({
    design: designNode({ type: "frame", shadow: want as never }),
    element: element({ shadow: got as never }),
    score: 1,
    method: "geometry",
  });
  const card = { x: 0, y: 4, blur: 12, spread: 0, color: black };

  it("gives the design's shadow and border as CSS", () => {
    expect(shadowRule(pair(card, undefined), { tolerances: DEFAULT_TOLERANCES })[0]?.cssFix).toBe("box-shadow: 0px 4px 12px 0px rgba(0, 0, 0, 0.1);");
    expect(shadowRule(pair(undefined, card), { tolerances: DEFAULT_TOLERANCES })[0]?.cssFix).toBe("box-shadow: none;");
    const gray = { r: 229, g: 231, b: 235, a: 1 };
    const boxPair = (d: object, e: object): Match => ({ design: designNode({ type: "frame", ...d }), element: element(e), score: 1, method: "geometry" });
    expect(borderRule(boxPair({ borderWidth: 1, borderColor: gray }, {}), { tolerances: DEFAULT_TOLERANCES })[0]?.cssFix).toBe("border: 1px solid #E5E7EB;");
    expect(borderRule(boxPair({}, { borderWidth: 1, borderColor: gray }), { tolerances: DEFAULT_TOLERANCES })[0]?.cssFix).toBe("border: none;");
    expect(borderRule(boxPair({ borderWidth: 2, borderColor: gray }, { borderWidth: 2, borderColor: { r: 0, g: 0, b: 0, a: 1 } }), { tolerances: DEFAULT_TOLERANCES })[0]?.cssFix).toBe("border-color: #E5E7EB;");
  });

  it("flags a shadow on one side only", () => {
    expect(shadowRule(pair(card, undefined), { tolerances: DEFAULT_TOLERANCES })[0]).toMatchObject({ kind: "shadow", severity: "warning", actual: "none" });
    expect(shadowRule(pair(undefined, card), { tolerances: DEFAULT_TOLERANCES })[0]).toMatchObject({ kind: "shadow", expected: "none" });
  });

  it("notes a shadow that sits or blurs clearly differently", () => {
    expect(shadowRule(pair(card, { ...card, blur: 14 }), { tolerances: DEFAULT_TOLERANCES })).toEqual([]);
    expect(shadowRule(pair(card, { ...card, y: 12, blur: 24 }), { tolerances: DEFAULT_TOLERANCES })[0]).toMatchObject({ severity: "info", delta: 12 });
    expect(shadowRule(pair(card, { ...card, spread: 8 }), { tolerances: DEFAULT_TOLERANCES })[0]?.message).toBe(
      "Drop shadow is 0px 4px 12px 8px, design says 0px 4px 12px 0px (x, y, blur, spread).",
    );
  });

  it("notes a shadow that is clearly darker or lighter", () => {
    const [issue] = shadowRule(pair(card, { ...card, color: { ...black, a: 0.35 } }), { tolerances: DEFAULT_TOLERANCES });
    expect(issue?.message).toBe("Drop shadow colour is #000000 at 35%, design uses #000000 at 10%.");
    expect(shadowRule(pair(card, { ...card, color: { ...black, a: 0.12 } }), { tolerances: DEFAULT_TOLERANCES })).toEqual([]);
  });
});
