import { mkdtempSync, readFileSync, existsSync, rmSync, writeFileSync } from "node:fs";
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
    for (const f of ["report.html", "report.json", "report.md", "junit.xml", "issues.csv", "fixes.css", "home-page/page.png", "home-page-2/page.png"]) {
      expect(existsSync(join(dir, f)), f).toBe(true);
    }
    expect(written).toHaveLength(8);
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

  it("links the screenshots from the HTML report instead of carrying them inline when they are large", () => {
    dir = mkdtempSync(join(tmpdir(), "pixelcheck-report-"));
    const page = writePng(solidPng(4, 4, [255, 255, 255]));
    const run = buildRunReport([sampleCheck({ images: { page } })], "error", "0.1.0");
    writeReports(run, dir, ["html"], { inlineImageLimit: 10 });
    const html = readFileSync(join(dir, "report.html"), "utf8");
    expect(existsSync(join(dir, "landing", "page.png"))).toBe(true);
    expect(html).toContain('src="landing/page.png"');
    expect(html).not.toContain("data:image/png;base64");
    expect(html).toContain("The screenshots are in the folders next to this file");
    // Small ones stay inline, so the file can be shared on its own
    writeReports(run, dir, ["html"]);
    expect(readFileSync(join(dir, "report.html"), "utf8")).toContain("data:image/png;base64");
  });

  it("removes screenshots of an earlier run that are no longer written", () => {
    dir = mkdtempSync(join(tmpdir(), "pixelcheck-report-"));
    const page = writePng(solidPng(4, 4, [255, 255, 255]));
    writeReports(buildRunReport([sampleCheck({ name: "Old name", images: { page } })], "error", "0.1.0"), dir, ["json"]);
    expect(existsSync(join(dir, "old-name", "page.png"))).toBe(true);
    writeFileSync(join(dir, "notes.png"), "mine");
    writeReports(buildRunReport([sampleCheck({ name: "New name", images: { page } })], "error", "0.1.0"), dir, ["json"]);
    expect(existsSync(join(dir, "old-name"))).toBe(false);
    expect(existsSync(join(dir, "new-name", "page.png"))).toBe(true);
    expect(existsSync(join(dir, "notes.png"))).toBe(true);
  });

  it("removes its own reports from an earlier run in formats no longer written, and nothing else", () => {
    dir = mkdtempSync(join(tmpdir(), "pixelcheck-report-"));
    const run = buildRunReport([sampleCheck()], "error", "0.1.0");
    writeReports(run, dir, REPORT_FORMATS);
    writeFileSync(join(dir, "report.md"), "# Our own notes\n");
    writeReports(run, dir, ["html"]);
    expect(existsSync(join(dir, "report.html"))).toBe(true);
    for (const f of ["report.json", "junit.xml", "issues.csv"]) expect(existsSync(join(dir, f)), f).toBe(false);
    // Not written by PixelCheck: kept
    expect(readFileSync(join(dir, "report.md"), "utf8")).toBe("# Our own notes\n");
  });
});
