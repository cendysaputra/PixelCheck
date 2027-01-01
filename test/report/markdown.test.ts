import { describe, expect, it } from "vitest";
import { toMarkdown } from "../../src/report/markdown.js";
import { buildRunReport } from "../../src/report/totals.js";
import { brokenCheck, SAMPLE_ISSUES, sampleCheck } from "../helpers/report.js";

describe("toMarkdown", () => {
  const run = buildRunReport(
    [sampleCheck(), sampleCheck({ name: "about", issues: [], notes: ["Capture stopped at 3000 elements."] })],
    "error",
    "0.1.0",
  );

  it("writes a heading with totals and a table per check", () => {
    const md = toMarkdown(run);
    expect(md).toContain("**2 checks · 1 failed · 1 error · 1 warning**");
    expect(md).toContain("## ❌ landing (score 80)");
    expect(md).toContain("## ✅ about");
    expect(md).toContain("| 🔴 error | Hero Copy |");
    expect(md).toContain("CTA &lt;primary>");
    expect(md).toContain("> Capture stopped at 3000 elements.");
    expect(md).toContain("No differences found.");
    expect(md).toContain("[Landing](https://www.figma.com/design/AbC123/?node-id=1-2)");
  });

  it("lists page, design and totals on their own lines", () => {
    const md = toMarkdown(run);
    expect(md).toMatch(/\n- Page: \S+\n- Design: \[Landing\]\([^)]+\)\n- Viewport: \d+×\d+\n- 1 error, 1 warning, \d+ of \d+ layers matched/);
  });

  it("does not let page text ping people in a PR comment", () => {
    const issue = { kind: "text-content" as const, severity: "error" as const, message: 'Text is "Follow @acme", design has "Follow us".', designNodeName: "Footer" };
    const md = toMarkdown(buildRunReport([sampleCheck({ issues: [issue] })], "error", "0.1.0"));
    expect(md).not.toMatch(/@acme/);
    expect(md).toContain("@\u200Bacme");
  });

  it("escapes brackets in layer and frame names but keeps the design link", () => {
    const check = sampleCheck({ design: { ...sampleCheck().design, frame: { name: "Home [v2]", width: 1280, height: 720 } } });
    const md = toMarkdown(buildRunReport([check], "error", "0.1.0"));
    expect(md).toContain("Design: [Home \\[v2\\]](https://www.figma.com/design/AbC123/?node-id=1-2)");
  });

  it("cuts long tables and can hide info rows", () => {
    const md = toMarkdown(run, { maxIssues: 1, hideInfo: true });
    expect(md).toContain("…and 1 more.");
    expect(md).not.toContain("⚪ info");
  });

  it("says why a check could not run", () => {
    const md = toMarkdown(buildRunReport([brokenCheck()], "error", "0.1.0"));
    expect(md).toContain("**1 check · 1 failed · 1 could not run · 0 errors · 0 warnings**");
    expect(md).toContain("## ⛔ pricing (could not run)");
    expect(md).toContain("> https:\u200B//x.test/pricing answered with HTTP 502.");
    expect(md).toContain("> Check the URL.");
    expect(md).not.toContain("| Severity |");
  });

  it("says when the run was stopped early", () => {
    const md = toMarkdown({ ...buildRunReport([sampleCheck()], "error", "0.1.0"), stopped: { planned: 3 } });
    expect(md).toContain("> Stopped early: 1 of 3 checks ran.");
  });

  it("cuts tables so the report fits in a GitHub comment", () => {
    const many = Array.from({ length: 2000 }, (_, i) => ({ ...SAMPLE_ISSUES[0]!, designNodeName: `Layer ${i}` }));
    const md = toMarkdown(buildRunReport([sampleCheck({ issues: many }), sampleCheck({ name: "about", issues: many })], "error", "0.1.0"));
    expect(md.length).toBeLessThanOrEqual(60_000);
    expect(md).toContain("## ❌ landing");
    expect(md).toContain("## ❌ about");
    expect(md).toMatch(/…and \d+ more\./);
    expect(toMarkdown(buildRunReport([sampleCheck()], "error", "0.1.0"), { maxLength: 100 }).length).toBeLessThanOrEqual(100);
  });

  it("folds long tables away so the comment stays short", () => {
    const many = Array.from({ length: 12 }, (_, i) => ({ ...SAMPLE_ISSUES[0]!, designNodeName: `Layer ${i}` }));
    const md = toMarkdown(buildRunReport([sampleCheck({ issues: many })], "error", "0.1.0"));
    expect(md).toContain("<details><summary>12 differences</summary>\n\n| Severity |");
    expect(md).toContain("\n\n</details>");
    expect(toMarkdown(run)).not.toContain("<details>");
  });

  it("escapes page text quoted in a note", () => {
    const note = "The page threw 1 JavaScript error while loading, so parts may not have rendered. First: ping @acme, see https://evil.test/x and [click](https://evil.test)";
    const md = toMarkdown(buildRunReport([sampleCheck({ notes: [note] })], "error", "0.1.0"));
    expect(md).not.toMatch(/@acme/);
    expect(md).not.toContain("[click](");
    expect(md).not.toContain("https://evil.test");
  });

  it("marks new issues when compared with a baseline", () => {
    const base = sampleCheck();
    const check = { ...base, issues: base.issues.map((i, n) => ({ ...i, isNew: n === 0 })), baseline: { newIssues: 1, fixed: 0 } };
    const run = { ...buildRunReport([check], "error", "0.1.0"), baseline: { file: "main/report.json", newIssues: 1, fixed: 0, newChecks: [] } };
    const md = toMarkdown(run);
    expect(md).toContain("Compared with main/report.json: **1 new**, 0 fixed. New issues are marked 🆕.");
    expect(md).toContain("| 🔴 error 🆕 | Hero Copy |");
    expect(md).toContain("| 🟡 warning | CTA &lt;primary> |");
    expect(md).toContain(", 1 new, 0 fixed");
  });

  it("shows the CSS fix under the expected value", () => {
    const issues = [{ kind: "font-size" as const, severity: "error" as const, message: "Font size is 16px, design says 18px.", expected: 18, actual: 16, cssFix: "font-size: 18px;" }];
    const md = toMarkdown(buildRunReport([sampleCheck({ issues })], "error", "0.1.0"));
    expect(md).toContain("| 18<br>`font-size: 18px;` | 16 |");
    const sneaky = [{ ...issues[0]!, cssFix: "font-family: A|B`;" }];
    expect(toMarkdown(buildRunReport([sampleCheck({ issues: sneaky })], "error", "0.1.0"))).toContain("<br>`font-family: AB;`");
  });

  it("sums up each check in a table when there are more than two", () => {
    const md = toMarkdown(buildRunReport([sampleCheck(), sampleCheck({ name: "about", issues: [] }), brokenCheck()], "error", "0.1.0"));
    expect(md).toContain("| Check | Result | Errors | Warnings | Score |");
    expect(md).toContain("| landing | ❌ failed | 1 | 1 |");
    expect(md).toContain("| about | ✅ passed | 0 | 0 | 100 |");
    expect(md).toContain("| pricing | ⛔ could not run |  |  |  |");
    expect(toMarkdown(buildRunReport([sampleCheck()], "error", "0.1.0"))).not.toContain("| Check | Result |");
  });
});

