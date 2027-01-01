import { describe, expect, it } from "vitest";
import { applyBaseline, issueKey, readBaseline } from "../../src/report/baseline.js";
import { toJson } from "../../src/report/json.js";
import { buildRunReport } from "../../src/report/totals.js";
import { brokenCheck, SAMPLE_ISSUES, sampleCheck } from "../helpers/report.js";

const earlierRun = buildRunReport([sampleCheck({ issues: SAMPLE_ISSUES.slice(0, 2) }), brokenCheck()], "error", "0.1.0");
const earlier = readBaseline(JSON.parse(toJson(earlierRun)))!;

describe("baseline", () => {
  it("keys issues by kind and layer, not by the values in the message", () => {
    expect(issueKey({ kind: "radius", designNodeId: "1:8" })).toBe("radius|1:8");
    expect(issueKey({ kind: "visual" })).toBe("visual|(page)");
  });

  it("reads checks that ran from an earlier report.json and ignores the rest", () => {
    expect([...earlier.keys()]).toEqual(["landing"]);
    expect([...earlier.get("landing")!]).toEqual(["color|1:7", "radius|1:8"]);
    expect(readBaseline({ nope: true })).toBeNull();
  });

  it("marks new issues and counts the fixed ones", () => {
    const changed = { ...SAMPLE_ISSUES[1]!, message: "Corner radius is 4px, design has 8px." };
    const today = buildRunReport([sampleCheck({ issues: [changed, SAMPLE_ISSUES[2]!] }), sampleCheck({ name: "about" })], "error", "0.1.0");
    const run = applyBaseline(today, earlier, "main/report.json", earlierRun.generatedAt);
    expect(run.checks[0]!.issues.map((i) => i.isNew)).toEqual([false, true]);
    expect(run.checks[0]!.baseline).toEqual({ newIssues: 1, fixed: 1 });
    expect(run.checks[1]!.baseline).toEqual({ newIssues: 3, fixed: 0 });
    expect(run.baseline).toEqual({ file: "main/report.json", generatedAt: earlierRun.generatedAt, newIssues: 4, fixed: 1, newChecks: ["about"] });
    // The input report is left as it was
    expect(today.checks[0]!.issues[0]).not.toHaveProperty("isNew");
  });
});
