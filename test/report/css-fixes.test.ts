import { describe, expect, it } from "vitest";
import { cssFixSheet, toCssFixes } from "../../src/report/css-fixes.js";
import { buildRunReport } from "../../src/report/totals.js";
import { brokenCheck, sampleCheck } from "../helpers/report.js";
import type { Issue } from "../../src/types.js";

const issue = (selector: string, cssFix: string, extra: Partial<Issue> = {}): Issue => ({
  kind: "color",
  severity: "error",
  message: "",
  elementSelector: selector,
  designNodeName: "Hero Copy",
  cssFix,
  ...extra,
});

describe("cssFixSheet", () => {
  it("writes one rule per element, the last fix of a property winning", () => {
    const sheet = cssFixSheet([
      issue("p.copy", "color: #4B5563;"),
      issue("p.copy", "font-size: 18px;"),
      issue("a.cta", "border-radius: 8px;", { designNodeName: "CTA */ evil" }),
      issue("p.copy", "color: #111827;"),
    ]);
    expect(sheet).toBe("/* Hero Copy */\np.copy {\n  color: #111827;\n  font-size: 18px;\n}\n\n/* CTA * / evil */\na.cta {\n  border-radius: 8px;\n}\n");
  });

  it("leaves out accepted issues and issues without a fix", () => {
    expect(cssFixSheet([issue("p", "color: #000;", { accepted: true }), { kind: "position", severity: "error", message: "" }])).toBe("");
  });
});

describe("toCssFixes", () => {
  it("writes one section per check that has fixes", () => {
    const css = toCssFixes(buildRunReport([sampleCheck({ issues: [issue("h1", "font-size: 56px;")] }), sampleCheck({ name: "empty", issues: [] }), brokenCheck()], "error", "0.1.0"));
    expect(css.startsWith("/* PixelCheck: CSS with the design's values")).toBe(true);
    expect(css).toContain("/* ── landing (http://localhost:3000/) ── */\n\n/* Hero Copy */\nh1 {\n  font-size: 56px;\n}\n");
    expect(css).not.toContain("empty");
  });
});
