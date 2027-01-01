import { describe, expect, it } from "vitest";
import { blurryImageRule, brokenImageRule, clippedTextRule, missingIssues, stretchedImageRule, textContentRule } from "../../src/compare/rules/content.js";
import type { Match } from "../../src/types.js";
import { designNode, element, textStyle } from "../helpers/page.js";

const ctx = { tolerances: {} as never };

function pair(designText: string, pageText: string, transform: "none" | "uppercase" = "none", pageTransform: "none" | "uppercase" = "none"): Match {
  return {
    design: designNode({ type: "text", text: designText, textStyle: textStyle({ textTransform: transform }) }),
    element: element({ text: pageText, textStyle: textStyle({ textTransform: pageTransform }) }),
    score: 1,
    method: "text",
  };
}

describe("textContentRule", () => {
  it("ignores whitespace, curly quotes and text that only looks different through text-transform", () => {
    expect(textContentRule(pair("Get  started", "Get started"), ctx)).toEqual([]);
    expect(textContentRule(pair("Don’t miss it", "Don't miss it"), ctx)).toEqual([]);
    expect(textContentRule(pair("Get started", "GET STARTED", "uppercase"), ctx)).toEqual([]);
    expect(textContentRule(pair("Get started", "get started", "uppercase", "uppercase"), ctx)).toEqual([]);
    // Different transforms: the text-transform rule reports that, not this one
    expect(textContentRule(pair("Get started", "Get started", "none", "uppercase"), ctx)).toEqual([]);
  });

  it("flags copy whose letter case differs", () => {
    const [issue] = textContentRule(pair("Sign up", "Sign Up"), ctx);
    expect(issue).toMatchObject({ kind: "text-content", severity: "warning", message: 'Letter case differs from the design: "Sign Up" vs "Sign up".' });
  });

  it("flags changed copy", () => {
    const [issue] = textContentRule(pair("Start free trial", "Start your free trial"), ctx);
    expect(issue).toMatchObject({ kind: "text-content", severity: "warning", expected: "Start free trial", actual: "Start your free trial" });
    expect(issue?.delta).toBeGreaterThan(0);
  });

  it("leaves the words of dynamic text alone", () => {
    const m = pair("Rp 99.000", "Rp 149.000");
    expect(textContentRule({ ...m, design: { ...m.design, dynamicText: true } }, ctx)).toEqual([]);
  });
});

describe("missingIssues", () => {
  it("makes missing text an error and missing boxes a warning", () => {
    const issues = missingIssues([
      designNode({ type: "text", name: "Price", text: "$19/mo" }),
      designNode({ type: "frame", name: "Badge" }),
    ]);
    expect(issues.map((i) => i.severity)).toEqual(["error", "warning"]);
    expect(issues[0]?.message).toBe('Text "$19/mo" from layer "Price" was not found on the page.');
    expect(issues[1]?.message).toBe('Layer "Badge" has no matching element on the page.');
  });
});

describe("brokenImageRule", () => {
  it("reports a design image whose <img> did not load", () => {
    const m: Match = { design: designNode({ type: "image", name: "Hero photo" }), element: element({ tag: "img", brokenImage: true }), score: 1, method: "geometry" };
    expect(brokenImageRule(m, ctx)).toEqual([expect.objectContaining({ kind: "image", severity: "error", expected: "Hero photo" })]);
    expect(brokenImageRule({ ...m, element: element({ tag: "img" }) }, ctx)).toEqual([]);
  });
});

describe("stretchedImageRule", () => {
  const img = (width: number, height: number, from?: { width: number; height: number }): Match => ({
    design: designNode({ type: "image", name: "Product" }),
    element: element({ tag: "img", box: { x: 0, y: 0, width, height }, stretchedFrom: from }),
    score: 1,
    method: "geometry",
  });

  it("reports a picture drawn out of shape", () => {
    const [issue] = stretchedImageRule(img(400, 200, { width: 800, height: 800 }), ctx);
    expect(issue).toMatchObject({ kind: "image", severity: "warning", expected: "800×800", actual: "400×200" });
    expect(issue?.message).toBe("Image is stretched wide: shown at 400×200 but the picture is 800×800. Use object-fit: cover or contain, or a picture of the right shape.");
    expect(stretchedImageRule(img(200, 400, { width: 800, height: 800 }), ctx)[0]?.message).toContain("squashed narrow");
  });

  it("is silent for a picture in its own shape, a small rounding, or one drawn with cover or contain", () => {
    expect(stretchedImageRule(img(400, 400, { width: 800, height: 800 }), ctx)).toEqual([]);
    expect(stretchedImageRule(img(401, 400, { width: 800, height: 800 }), ctx)).toEqual([]);
    expect(stretchedImageRule(img(400, 200), ctx)).toEqual([]);
  });
});

describe("clippedTextRule", () => {
  it("reports text the page cuts off, unless Figma cuts it too", () => {
    const m: Match = {
      design: designNode({ type: "text", text: "A long product name that wraps" }),
      element: element({ text: "A long product name that wraps", clipped: true }),
      score: 1,
      method: "text",
    };
    expect(clippedTextRule(m, ctx)).toEqual([expect.objectContaining({ kind: "text-content", severity: "warning", actual: "cut off" })]);
    expect(clippedTextRule({ ...m, design: { ...m.design, truncated: true } }, ctx)).toEqual([]);
    expect(clippedTextRule({ ...m, element: { ...m.element, clipped: undefined } }, ctx)).toEqual([]);
  });
});

describe("blurryImageRule", () => {
  const img = (width: number, height: number, picture: { width: number; height: number; fit: string }): Match => ({
    design: designNode({ type: "image", name: "Hero photo" }),
    element: element({ tag: "img", box: { x: 0, y: 0, width, height }, picture }),
    score: 1,
    method: "geometry",
  });

  it("notes a picture shown much larger than it is", () => {
    const [issue] = blurryImageRule(img(1200, 600, { width: 600, height: 300, fit: "cover" }), ctx);
    expect(issue).toMatchObject({ kind: "image", severity: "info", actual: "600×300", delta: 2 });
    expect(issue?.message).toBe("Image looks blurry: its 600×300 picture is shown 2.0× larger (1200×600). Serve a larger picture, or one per screen size with srcset.");
  });

  it("is silent for pictures shown at or near their size, or fitted inside with contain", () => {
    expect(blurryImageRule(img(1200, 600, { width: 1000, height: 500, fit: "cover" }), ctx)).toEqual([]);
    // contain fits the picture inside the box: a tall picture in a wide box is not enlarged by the width
    expect(blurryImageRule(img(1200, 300, { width: 300, height: 300, fit: "contain" }), ctx)).toEqual([]);
    expect(blurryImageRule(img(24, 24, { width: 8, height: 8, fit: "fill" }), ctx)).toEqual([]);
  });
});
