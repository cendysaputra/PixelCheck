import { describe, expect, it } from "vitest";
import { toConsole } from "../../src/report/console.js";
import { buildRunReport } from "../../src/report/totals.js";
import { brokenCheck, sampleCheck } from "../helpers/report.js";

describe("toConsole", () => {
  const run = buildRunReport([sampleCheck({ notes: ["Capture stopped at 3000 elements."] })], "error", "0.1.0");

  it("lists warnings and errors without colors by default", () => {
    const text = toConsole(run);
    expect(text).toContain("✖ landing score 80 · 1 error · 1 warning · 9/10 layers matched");
    expect(text).toContain("error   Hero Copy Text color is #6b7280");
    expect(text).toContain("warning CTA <primary> Corner radius");
    expect(text).not.toContain("Decoration layer");
    expect(text).toContain("  1 info note not listed (--show-info lists them)");
    expect(text).toContain("! Capture stopped at 3000 elements.");
    expect(text).toContain("1 check, 1 failed, 1 error, 1 warning");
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
    expect(text).toContain("…and 1 more in the report (1 missing)");
  });

  it("shows why a check could not run", () => {
    const text = toConsole(buildRunReport([sampleCheck(), brokenCheck()], "error", "0.1.0"));
    expect(text).toContain("✖ pricing could not run: https://x.test/pricing answered with HTTP 502.");
    expect(text).toContain("  Check the URL.");
    expect(text).toContain("2 checks, 2 failed, 1 could not run,");
  });

  it("shows how long each check and the whole run took", () => {
    const text = toConsole({ ...buildRunReport([sampleCheck({ durationMs: 4200 })], "error", "0.1.0"), durationMs: 65_400 });
    expect(text).toContain("9/10 layers matched · 4.2s");
    expect(text).toContain("1 check, 1 failed, 1 error, 1 warning in 65s");
  });

  it("marks new issues and sums up the comparison with a baseline", () => {
    const base = sampleCheck();
    const run = {
      ...buildRunReport([{ ...base, issues: base.issues.map((i, n) => ({ ...i, isNew: n === 0 })) }], "error", "0.1.0"),
      baseline: { file: "main/report.json", newIssues: 1, fixed: 2, newChecks: [] },
    };
    const text = toConsole(run);
    expect(text).toContain("error   new Hero Copy Text color");
    expect(text).toContain("warning CTA <primary>");
    expect(text).toContain("Compared with main/report.json: 1 new, 2 fixed.");
  });

  it("ends an issue's line with its CSS fix", () => {
    const issues = [{ kind: "font-size" as const, severity: "error" as const, message: "Font size is 16px, design says 18px.", designNodeName: "Title", cssFix: "font-size: 18px;" }];
    const text = toConsole(buildRunReport([sampleCheck({ issues })], "error", "0.1.0"));
    expect(text).toContain("Title Font size is 16px, design says 18px. → font-size: 18px;");
  });
});

