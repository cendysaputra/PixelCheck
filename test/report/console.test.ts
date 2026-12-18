import { describe, expect, it } from "vitest";
import { toConsole } from "../../src/report/console.js";
import { buildRunReport } from "../../src/report/totals.js";
import { sampleCheck } from "../helpers/report.js";

describe("toConsole", () => {
  const run = buildRunReport([sampleCheck({ notes: ["Capture stopped at 3000 elements."] })], "error", "0.1.0");

  it("lists warnings and errors without colors by default", () => {
    const text = toConsole(run);
    expect(text).toContain("✖ landing score 80 · 1 errors · 1 warnings · 9/10 layers matched");
    expect(text).toContain("error   Hero Copy Text color is #6b7280");
    expect(text).toContain("warning CTA <primary> Corner radius");
    expect(text).not.toContain("Decoration layer");
    expect(text).toContain("! Capture stopped at 3000 elements.");
    expect(text).toContain("1 check, 1 failed, 1 errors, 1 warnings");
    expect(text).not.toContain("\u001b[");
  });

  it("keeps control characters from page text and layer names out of the terminal", () => {
    const base = sampleCheck();
    const evil = buildRunReport(
      [sampleCheck({ issues: base.issues.map((i) => ({ ...i, designNodeName: "Hero\u001b[2J", message: `${i.message}\u001b]0;x\u0007` })) })],
      "error",
      "0.1.0",
    );
    const text = toConsole(evil, { minSeverity: "info" });
    expect(text).not.toMatch(/[\u0000-\u0008\u000B-\u001F\u007F-\u009F]/);
    expect(text).toContain("Hero[2J");
  });

  it("can colour output, show info and cut the list", () => {
    const text = toConsole(run, { color: true, minSeverity: "info", maxIssues: 2 });
    expect(text).toContain("\u001b[31m");
    expect(text).toContain("…and 1 more in the report");
  });
});
