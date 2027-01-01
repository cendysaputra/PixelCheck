import { describe, expect, it } from "vitest";
import { buildRunReport, checkFailed, checkReportFailed } from "../../src/report/totals.js";
import { SAMPLE_ISSUES, sampleCheck } from "../helpers/report.js";

describe("checkFailed", () => {
  it("follows the failOn level", () => {
    expect(checkFailed(SAMPLE_ISSUES, "error")).toBe(true);
    expect(checkFailed(SAMPLE_ISSUES.slice(1), "error")).toBe(false);
    expect(checkFailed(SAMPLE_ISSUES.slice(1), "warning")).toBe(true);
    expect(checkFailed(SAMPLE_ISSUES.slice(2), "warning")).toBe(false);
    expect(checkFailed(SAMPLE_ISSUES, "never")).toBe(false);
  });
});

describe("buildRunReport", () => {
  it("adds up every check", () => {
    const clean = sampleCheck({ name: "about", issues: [] });
    const run = buildRunReport([sampleCheck(), clean], "error", "0.1.0", new Date("2026-12-08T02:00:00Z"));
    expect(run.totals).toEqual({ checks: 2, failed: 1, errors: 1, warnings: 1, infos: 1, notRun: 0 });
    expect(run.generatedAt).toBe("2026-12-08T02:00:00.000Z");
    expect(run.tool).toEqual({ name: "pixelcheck", version: "0.1.0" });
  });

  it("uses a check's own failOn before the run's", () => {
    const run = buildRunReport([sampleCheck({ failOn: "never" }), sampleCheck({ name: "strict", issues: [SAMPLE_ISSUES[1]!], failOn: "warning" })], "error", "0.1.0");
    expect(run.totals.failed).toBe(1);
    expect(checkReportFailed(run.checks[0]!, "error")).toBe(false);
    expect(checkReportFailed(run.checks[1]!, "error")).toBe(true);
  });
});
