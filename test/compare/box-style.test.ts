import { describe, expect, it } from "vitest";
import { DEFAULT_TOLERANCES } from "../../src/config/defaults.js";
import { borderRule, gapRule, paddingRule, radiusRule } from "../../src/compare/rules/box-style.js";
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

describe("paddingRule", () => {
  it("names the sides that are off", () => {
    const [issue] = paddingRule(
      pair({ padding: { top: 14, right: 24, bottom: 14, left: 24 } }, { padding: { top: 12, right: 16, bottom: 14, left: 16 } }),
      ctx,
    );
    expect(issue?.message).toBe("Padding right/left is off: 12px 16px 14px 16px vs design 14px 24px 14px 24px.");
    expect(issue?.severity).toBe("error");
  });

  it("is silent within tolerance or without auto layout", () => {
    expect(paddingRule(pair({ padding: { top: 14, right: 24, bottom: 14, left: 24 } }, { padding: { top: 13, right: 23, bottom: 15, left: 24 } }), ctx)).toEqual([]);
    expect(paddingRule(pair({}, { padding: { top: 1, right: 1, bottom: 1, left: 1 } }), ctx)).toEqual([]);
  });
});

describe("gapRule", () => {
  it("compares item spacing with CSS gap", () => {
    expect(gapRule(pair({ itemSpacing: 32 }, { gap: 24 }), ctx)[0]).toMatchObject({ kind: "spacing", severity: "error" });
    expect(gapRule(pair({ itemSpacing: 32 }, { gap: 31 }), ctx)).toEqual([]);
    expect(gapRule(pair({ itemSpacing: 32 }, {}), ctx)).toEqual([]);
  });
});
