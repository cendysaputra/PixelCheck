import { describe, expect, it } from "vitest";
import { toGithubAnnotations } from "../../src/report/github.js";
import { buildRunReport } from "../../src/report/totals.js";
import { brokenCheck, SAMPLE_ISSUES, sampleCheck } from "../helpers/report.js";

describe("toGithubAnnotations", () => {
  it("turns failing issues into errors and warnings into warnings, skipping info", () => {
    const out = toGithubAnnotations(buildRunReport([sampleCheck()], "error", "0.1.0"));
    expect(out.split("\n").filter(Boolean)).toEqual([
      "::error title=PixelCheck landing%3A Hero Copy::Text color is #6b7280, design has #4b5563 (ΔE 9.1).",
      "::warning title=PixelCheck landing%3A CTA <primary>::Corner radius is 6px, design has 8px.",
    ]);
  });

  it("reports checks that could not run and escapes newlines and percent signs", () => {
    const issue = { ...SAMPLE_ISSUES[0]!, message: "100% off\nsecond line", designNodeName: "A, B" };
    const out = toGithubAnnotations(buildRunReport([brokenCheck(), sampleCheck({ issues: [issue] })], "error", "0.1.0"));
    expect(out).toContain("::error title=PixelCheck pricing%3A could not run::https://x.test/pricing answered with HTTP 502.");
    expect(out).toContain("::error title=PixelCheck landing%3A A%2C B::100%25 off%0Asecond line");
  });

  it("stops at the limit with a notice and prints nothing for a clean run", () => {
    const many = Array.from({ length: 5 }, () => SAMPLE_ISSUES[0]!);
    const out = toGithubAnnotations(buildRunReport([sampleCheck({ issues: many })], "error", "0.1.0"), { max: 2 });
    expect(out.split("\n").filter(Boolean)).toHaveLength(3);
    expect(out).toContain("::notice title=PixelCheck::3 more issues are in the report.");
    expect(toGithubAnnotations(buildRunReport([sampleCheck({ issues: [] })], "error", "0.1.0"))).toBe("");
  });

  it("prints notes as notices after the issues", () => {
    const out = toGithubAnnotations(buildRunReport([sampleCheck({ notes: ["The page threw 1 JavaScript error while loading."] })], "error", "0.1.0"));
    const lines = out.split("\n").filter(Boolean);
    expect(lines).toHaveLength(3);
    expect(lines[2]).toBe("::notice title=PixelCheck landing::The page threw 1 JavaScript error while loading.");
  });

  it("puts new issues first and, with --fail-on-new, makes only them errors", () => {
    const issues = SAMPLE_ISSUES.slice(0, 2).map((i) => ({ ...i, severity: "error" as const, isNew: i.kind === "radius" }));
    const run = buildRunReport([sampleCheck({ issues })], "error", "0.1.0");
    expect(toGithubAnnotations(run).split("\n")[0]).toBe("::error title=PixelCheck landing (new)%3A CTA <primary>::Corner radius is 6px, design has 8px.");
    const lines = toGithubAnnotations(run, { failOnlyNew: true }).split("\n").filter(Boolean);
    expect(lines.map((l) => l.slice(0, l.indexOf(" ")))).toEqual(["::error", "::warning"]);
  });

  it("adds the CSS fix on a second line", () => {
    const issues = [{ kind: "font-size" as const, severity: "error" as const, message: "Font size is 16px, design says 18px.", designNodeName: "Title", cssFix: "font-size: 18px;" }];
    const out = toGithubAnnotations(buildRunReport([sampleCheck({ issues })], "error", "0.1.0"));
    expect(out).toContain("::Font size is 16px, design says 18px.%0AFix: font-size: 18px;");
  });
});

