import { describe, expect, it } from "vitest";
import { compareDesign } from "../../src/compare/engine.js";
import { mergeConfig } from "../../src/config/merge.js";
import { normalizeFrame } from "../../src/figma/normalize.js";
import type { PageElement } from "../../src/types.js";
import { landingFrame } from "../helpers/fixtures.js";
import { element, textStyle } from "../helpers/page.js";

const box = (x: number, y: number, width: number, height: number) => ({ x, y, width, height });
const white = { r: 255, g: 255, b: 255, a: 1 };
const ink = { r: 17, g: 24, b: 39, a: 1 };

/** What the demo landing page renders, with its three planted mismatches. */
function landingPage(): PageElement[] {
  return [
    element({ tag: "nav", box: box(0, 0, 1280, 72), background: white, padding: { top: 20, right: 32, bottom: 20, left: 32 }, gap: 32 }),
    element({ text: "PixelCheck", box: box(32, 20, 132, 32), textBox: box(32, 20, 132, 32), color: ink, textStyle: textStyle({ fontSize: 24, fontWeight: 700, lineHeight: 32 }) }),
    element({ tag: "a", text: "Features", box: box(1176, 26, 72, 20), color: { r: 55, g: 65, b: 81, a: 1 }, textStyle: textStyle({ fontSize: 15, fontWeight: 500, lineHeight: 20 }) }),
    element({
      tag: "h1",
      text: "Ship pages that match the design",
      box: box(64, 152, 760, 64),
      color: ink,
      textStyle: textStyle({ fontSize: 56, fontWeight: 700, lineHeight: 64, letterSpacing: 0 }),
    }),
    element({
      tag: "p",
      text: "Compare the live page with Figma and catch spacing, color and font drift before the client does.",
      box: box(64, 240, 600, 56),
      color: { r: 107, g: 114, b: 128, a: 1 },
      textStyle: textStyle({ fontSize: 18, lineHeight: 28 }),
    }),
    element({
      tag: "a",
      text: "Get started",
      box: box(64, 328, 180, 52),
      textBox: box(88, 342, 132, 24),
      background: { r: 37, g: 99, b: 235, a: 1 },
      color: white,
      borderRadius: 6,
      padding: { top: 14, right: 24, bottom: 14, left: 24 },
      gap: 0,
      textStyle: textStyle({ fontWeight: 600, textTransform: "uppercase", textAlign: "center" }),
    }),
    element({ box: box(900, 152, 316, 316), borderRadius: 16 }),
  ];
}

describe("compareDesign", () => {
  const design = normalizeFrame(landingFrame(), { ignoreLayers: ["Decoration/*"] });
  const result = compareDesign({ design, elements: landingPage(), config: mergeConfig() });
  const found = (kind: string, layer: string) => result.issues.find((i) => i.kind === kind && i.designNodeName === layer);

  it("finds the planted mismatches", () => {
    expect(found("letter-spacing", "Hero Title")).toMatchObject({ severity: "warning", expected: -1, actual: 0 });
    expect(found("color", "Hero Copy")).toMatchObject({ severity: "error", expected: "#4B5563", actual: "#6B7280" });
    expect(found("radius", "CTA")).toMatchObject({ severity: "warning", expected: 8, actual: 6 });
  });

  it("reports the card that is missing from the page", () => {
    expect(found("missing", "Card Title")).toMatchObject({ severity: "error" });
  });

  it("does not flag things that match", () => {
    expect(result.issues.filter((i) => i.designNodeName === "Logo")).toEqual([]);
    expect(result.issues.filter((i) => i.designNodeName === "CTA Label")).toEqual([]);
  });

  it("sorts errors first and builds a summary", () => {
    const ranks = result.issues.map((i) => ({ error: 3, warning: 2, info: 1 })[i.severity]);
    expect([...ranks].sort((a, b) => b - a)).toEqual(ranks);
    expect(result.summary.layers).toBe(result.matches.length + result.unmatched.length);
    expect(result.summary.score).toBeGreaterThan(0);
    expect(result.summary.score).toBeLessThan(100);
  });

  it("drops disabled rules", () => {
    const quiet = compareDesign({ design, elements: landingPage(), config: mergeConfig({ disabledRules: ["color", "missing"] }) });
    expect(quiet.issues.some((i) => i.kind === "color" || i.kind === "missing")).toBe(false);
  });
});
