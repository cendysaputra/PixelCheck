import { describe, expect, it } from "vitest";
import { summarize } from "../../src/compare/summary.js";
import type { Issue } from "../../src/types.js";

const issue = (severity: Issue["severity"], kind: Issue["kind"], designNodeId?: string): Issue => ({
  severity,
  kind,
  message: "",
  designNodeId,
});

describe("summarize", () => {
  it("counts severities and kinds", () => {
    const s = summarize([issue("error", "color", "a"), issue("warning", "color", "a"), issue("info", "border", "b")], 4, 4);
    expect(s).toMatchObject({ errors: 1, warnings: 1, infos: 1, byKind: { color: 2, border: 1 }, layers: 4, matched: 4 });
  });

  it("scores the share of layers without errors or warnings", () => {
    expect(summarize([issue("error", "color", "a"), issue("info", "border", "b")], 4, 4).score).toBe(75);
    expect(summarize([], 0, 0).score).toBe(100);
  });

  it("keeps 100 for pages without a flagged layer", () => {
    expect(summarize([issue("error", "color", "a")], 300, 300).score).toBe(99);
    expect(summarize([issue("info", "border", "a")], 300, 300).score).toBe(100);
  });

  it("is below 100 when only the pixel diff of the whole page fails", () => {
    expect(summarize([issue("error", "visual")], 300, 300).score).toBe(99);
    expect(summarize([issue("info", "visual")], 300, 300).score).toBe(100);
  });
});
