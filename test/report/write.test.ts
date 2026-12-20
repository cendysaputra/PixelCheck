import { mkdtempSync, readFileSync, existsSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { solidPng, writePng } from "../../src/compare/image.js";
import { buildRunReport } from "../../src/report/totals.js";
import { REPORT_FORMATS, writeReports } from "../../src/report/write.js";
import { sampleCheck } from "../helpers/report.js";

let dir = "";
afterEach(() => {
  if (dir) rmSync(dir, { recursive: true, force: true });
});

describe("writeReports", () => {
  it("writes every format and the images", () => {
    dir = mkdtempSync(join(tmpdir(), "pixelcheck-report-"));
    const page = writePng(solidPng(4, 4, [255, 255, 255]));
    const checks = [sampleCheck({ name: "Home page", images: { page } }), sampleCheck({ name: "home page!", images: { page } })];
    const written = writeReports(buildRunReport(checks, "error", "0.1.0"), dir, REPORT_FORMATS);
    for (const f of ["report.html", "report.json", "report.md", "junit.xml", "issues.csv", "home-page/page.png", "home-page-2/page.png"]) {
      expect(existsSync(join(dir, f)), f).toBe(true);
    }
    expect(written).toHaveLength(7);
    const json = JSON.parse(readFileSync(join(dir, "report.json"), "utf8"));
    expect(json.checks[1].images).toEqual({ page: "home-page-2/page.png" });
  });

  it("writes only the formats asked for", () => {
    dir = mkdtempSync(join(tmpdir(), "pixelcheck-report-"));
    writeReports(buildRunReport([sampleCheck()], "error", "0.1.0"), dir, ["json"]);
    expect(existsSync(join(dir, "report.json"))).toBe(true);
    expect(existsSync(join(dir, "report.html"))).toBe(false);
  });

  it("writes image files only for the JSON report, which links to them", () => {
    dir = mkdtempSync(join(tmpdir(), "pixelcheck-report-"));
    const page = writePng(solidPng(4, 4, [255, 255, 255]));
    const written = writeReports(buildRunReport([sampleCheck({ images: { page } })], "error", "0.1.0"), dir, ["html", "markdown"]);
    expect(written.map((p) => p.slice(dir.length + 1)).sort()).toEqual(["report.html", "report.md"]);
    expect(existsSync(join(dir, "landing"))).toBe(false);
  });
});
