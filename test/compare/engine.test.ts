import { describe, expect, it } from "vitest";
import { compareDesign, withStyleName } from "../../src/compare/engine.js";
import { mergeConfig } from "../../src/config/merge.js";
import { normalizeFrame } from "../../src/figma/normalize.js";
import { landingFrame } from "../helpers/fixtures.js";
import { landingPage } from "../helpers/landing-page.js";
import { designNode, element } from "../helpers/page.js";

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

describe("severity overrides", () => {
  it("changes how serious an issue kind is", () => {
    const design = normalizeFrame(landingFrame(), { ignoreLayers: ["Decoration/*"] });
    const plain = compareDesign({ design, elements: landingPage(), config: mergeConfig() });
    const relaxed = compareDesign({ design, elements: landingPage(), config: mergeConfig({ severity: { color: "info", missing: "error" } }) });
    expect(plain.issues.some((i) => i.kind === "color" && i.severity === "error")).toBe(true);
    expect(relaxed.issues.filter((i) => i.kind === "color").every((i) => i.severity === "info")).toBe(true);
    expect(relaxed.issues.filter((i) => i.kind === "missing").every((i) => i.severity === "error")).toBe(true);
  });
});

describe("foldInheritedShifts", () => {
  const b = (x: number, y: number, width: number, height: number) => ({ x, y, width, height });
  const fill = { r: 37, g: 99, b: 235, a: 1 };

  it("reports a moved section once instead of every layer inside it", () => {
    const design = [
      designNode({ id: "root", depth: 0, box: b(0, 0, 1000, 1000) }),
      designNode({ id: "sec", parentId: "root", name: "Pricing", background: fill, box: b(0, 200, 1000, 400) }),
      designNode({ id: "t1", parentId: "sec", depth: 2, type: "text", name: "Title", text: "Plans", box: b(40, 240, 200, 40) }),
      designNode({ id: "t2", parentId: "sec", depth: 2, type: "text", name: "Note", text: "Cancel any time", box: b(40, 300, 300, 24) }),
      designNode({ id: "t3", parentId: "sec", depth: 2, type: "text", name: "Price", text: "Rp 99.000", box: b(40, 340, 200, 30) }),
    ];
    // The whole section is 40px lower; the price is 20px further off on top of that
    const elements = [
      element({ id: "e-sec", background: fill, box: b(0, 240, 1000, 400) }),
      element({ id: "e-t1", text: "Plans", box: b(40, 280, 200, 40) }),
      element({ id: "e-t2", text: "Cancel any time", box: b(40, 340, 300, 24) }),
      element({ id: "e-t3", text: "Rp 99.000", box: b(40, 400, 200, 30) }),
    ];
    const { issues } = compareDesign({ design, elements, config: mergeConfig() });
    const positions = issues.filter((i) => i.kind === "position");
    expect(positions.map((i) => i.designNodeName).sort()).toEqual(["Price", "Pricing"]);
    expect(positions.find((i) => i.designNodeName === "Pricing")?.message).toBe("Sits 40px lower than in the design. 2 layers inside moved with it.");
  });

  it("keeps the issues of a nested chain where each layer drifts a little more", () => {
    // Each layer sits 2px lower than its parent (within tolerance), so it ends up 10px off at the bottom.
    // Before, every issue was folded into a parent whose own issue was folded too, and the run passed.
    const design = [designNode({ id: "root", depth: 0, box: b(0, 0, 1000, 1000) })];
    const elements = [];
    let parent = "root";
    for (let i = 1; i <= 5; i++) {
      const id = `L${i}`;
      design.push(designNode({ id, parentId: parent, depth: i, name: id, background: fill, box: b(i * 10, 100 + i * 10, 800 - i * 20, 600 - i * 20) }));
      elements.push(element({ id: `e-${id}`, background: fill, box: b(i * 10, 100 + i * 10 + i * 2, 800 - i * 20, 600 - i * 20) }));
      parent = id;
    }
    const { issues } = compareDesign({ design, elements, config: mergeConfig() });
    const positions = issues.filter((i) => i.kind === "position");
    expect(positions.length).toBeGreaterThan(0);
    expect(positions.find((i) => i.designNodeName === "L5")).toMatchObject({ severity: "error" });
  });
});

describe("icons", () => {
  it("compares only the size and place of an icon, not its strokes or fills", () => {
    const config = mergeConfig({});
    const frame = designNode({ id: "0:1", depth: 0, parentId: null, box: { x: 0, y: 0, width: 800, height: 600 } });
    // A 24px icon whose lines are a 2px stroke, drawn 16px wide on the page
    const icon = designNode({ id: "1:1", name: "Icon/Arrow", type: "vector", box: { x: 100, y: 100, width: 24, height: 24 }, borderWidth: 2, borderColor: { r: 0, g: 0, b: 0, a: 1 } });
    const svg = element({ id: "e1", tag: "svg", box: { x: 104, y: 104, width: 16, height: 16 } });
    const { issues } = compareDesign({ design: [frame, icon], elements: [svg], config });
    expect(issues.map((i) => i.kind).sort()).toEqual(["position", "size", "size"]);
  });
});

describe("withStyleName", () => {
  const issue = { kind: "color" as const, severity: "error" as const, message: "Text color is #6B7280, design uses #4B5563 (ΔE 9.1)." };

  it("names the Figma style the expected value comes from", () => {
    const named = withStyleName(issue, designNode({ styleNames: { fill: "Gray/600", text: "Body/M" } }));
    expect(named.message).toBe('Text color is #6B7280, design uses #4B5563 (ΔE 9.1). Style in Figma: "Gray/600".');
    expect(named.designStyle).toBe("Gray/600");
    expect(withStyleName({ ...issue, kind: "font-size" }, designNode({ styleNames: { text: "Body/M" } })).message).toContain('Text style in Figma: "Body/M".');
    expect(withStyleName({ ...issue, kind: "position" }, designNode({ styleNames: { fill: "Gray/600" } }))).toEqual({ ...issue, kind: "position" });
  });
});
