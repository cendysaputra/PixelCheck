import { describe, expect, it } from "vitest";
import { compareDesign } from "../../src/compare/engine.js";
import { mergeConfig } from "../../src/config/merge.js";
import { normalizeFrame } from "../../src/figma/normalize.js";
import { landingFrame } from "../helpers/fixtures.js";
import { landingPage } from "../helpers/landing-page.js";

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
