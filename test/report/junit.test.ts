import { describe, expect, it } from "vitest";
import { toJunit } from "../../src/report/junit.js";
import { buildRunReport } from "../../src/report/totals.js";
import { brokenCheck, sampleCheck } from "../helpers/report.js";

describe("toJunit", () => {
  it("turns issues at failOn into failures", () => {
    const xml = toJunit(buildRunReport([sampleCheck()], "error", "0.1.0"));
    expect(xml).toMatch(/^<\?xml version="1.0"/);
    // 3 layers with issues + 1 case for the 7 matching layers: the counts match the testcase elements
    expect(xml).toContain('<testsuites name="pixelcheck" tests="4" failures="1">');
    expect(xml.match(/<testcase /g)).toHaveLength(4);
    expect(xml).toContain('<testcase classname="landing" name="Hero Copy">');
    expect(xml).toContain('<failure type="color"');
    expect(xml).toContain('name="CTA &lt;primary&gt;"');
    expect(xml).toContain("<system-out>warning: Corner radius is 6px, design has 8px.</system-out>");
    expect(xml).toContain('name="7 matching layers"');
  });

  it("reports a clean check as one passing case", () => {
    const xml = toJunit(buildRunReport([sampleCheck({ issues: [] })], "warning", "0.1.0"));
    expect(xml).not.toContain("<failure");
    expect(xml).toContain('name="10 matching layers"');
  });

  it("never fails with failOn never", () => {
    expect(toJunit(buildRunReport([sampleCheck()], "never", "0.1.0"))).toContain('failures="0"');
  });

  it("reports a check that could not run as a test error", () => {
    const xml = toJunit(buildRunReport([sampleCheck(), brokenCheck()], "error", "0.1.0"));
    expect(xml).toContain('<testsuites name="pixelcheck" tests="5" failures="1" errors="1">');
    expect(xml).toContain('<testsuite name="pricing" tests="1" failures="0" errors="1"');
    expect(xml).toContain('<error type="not-run" message="https://x.test/pricing answered with HTTP 502.">');
    expect(xml).toContain("Check the URL.</error>");
  });

  it("puts the design value, page value and element in the failure body", () => {
    const xml = toJunit(buildRunReport([sampleCheck()], "error", "0.1.0"));
    expect(xml).toContain("error: Text color is #6b7280, design has #4b5563 (ΔE 9.1).\ndesign: #4b5563\npage:   #6b7280\nelement: p.copy</failure>");
  });

  it("does not count the page-wide pixel diff as a layer with issues", () => {
    const visual = { kind: "visual" as const, severity: "warning" as const, message: "7.2% of pixels differ from the Figma render." };
    const xml = toJunit(buildRunReport([sampleCheck({ issues: [...sampleCheck().issues, visual] })], "error", "0.1.0"));
    expect(xml).toContain('<testcase classname="landing" name="(page)">');
    expect(xml).toContain('name="7 matching layers"');
  });

  it("puts the check's notes in the suite output", () => {
    const xml = toJunit(buildRunReport([sampleCheck({ notes: ["Looks like a login page <form>."] })], "error", "0.1.0"));
    expect(xml).toContain("    <system-out>note: Looks like a login page &lt;form&gt;.</system-out>\n  </testsuite>");
  });

  it("follows a check's own failOn", () => {
    const xml = toJunit(buildRunReport([sampleCheck({ failOn: "never" })], "error", "0.1.0"));
    expect(xml).not.toContain("<failure");
  });

  it("adds the Figma style and the CSS fix to a failure", () => {
    const issues = [{ kind: "color" as const, severity: "error" as const, message: "Off.", designNodeName: "Title", expected: "#111827", designStyle: "Gray/900", cssFix: "color: #111827;" }];
    const xml = toJunit(buildRunReport([sampleCheck({ issues })], "error", "0.1.0"));
    expect(xml).toContain("figma style: Gray/900\nfix: color: #111827;</failure>");
  });
});

