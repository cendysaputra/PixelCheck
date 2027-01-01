import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { solidPng, writePng } from "../../src/compare/image.js";
import { mergeReports, readJsonReport } from "../../src/report/read.js";
import { buildRunReport } from "../../src/report/totals.js";
import { writeReports } from "../../src/report/write.js";
import { brokenCheck, sampleCheck } from "../helpers/report.js";

const dir = mkdtempSync(join(tmpdir(), "pixelcheck-read-"));
afterAll(() => rmSync(dir, { recursive: true, force: true }));
const page = writePng(solidPng(4, 4, [255, 255, 255]));

describe("readJsonReport", () => {
  it("reads report.json back with its screenshots", () => {
    writeReports(buildRunReport([sampleCheck({ images: { page, design: page } })], "warning", "0.1.0"), join(dir, "a"), ["json"]);
    const run = readJsonReport(join(dir, "a", "report.json"));
    expect(run.failOn).toBe("warning");
    expect(run.checks[0]!.images?.page.equals(page)).toBe(true);
    expect(run.checks[0]!.images?.design?.equals(page)).toBe(true);
    expect(run.checks[0]!.issues).toHaveLength(3);
  });

  it("never reads images outside the report's folder", () => {
    const sub = join(dir, "evil");
    writeReports(buildRunReport([sampleCheck()], "error", "0.1.0"), sub, ["json"]);
    writeFileSync(join(dir, "secret.png"), page);
    const json = { tool: { name: "pixelcheck", version: "0.1.0" }, reportVersion: 1, failOn: "error", checks: [{ ...sampleCheck(), images: { page: "../secret.png" } }] };
    writeFileSync(join(sub, "report.json"), JSON.stringify(json));
    expect(readJsonReport(join(sub, "report.json")).checks[0]!.images).toBeUndefined();
  });

  it("refuses files that are not a PixelCheck report, or come from a newer version", () => {
    writeFileSync(join(dir, "other.json"), '{"checks":[]}');
    expect(() => readJsonReport(join(dir, "other.json"))).toThrow(/not a PixelCheck report/);
    writeFileSync(join(dir, "newer.json"), '{"tool":{"name":"pixelcheck"},"reportVersion":99,"checks":[]}');
    expect(() => readJsonReport(join(dir, "newer.json"))).toThrow(/newer PixelCheck/);
  });
});

describe("mergeReports", () => {
  it("joins the checks and counts the totals again", () => {
    const a = buildRunReport([sampleCheck()], "error", "0.1.0");
    const b = buildRunReport([brokenCheck()], "warning", "0.1.0");
    const merged = mergeReports([{ ...a, durationMs: 4000 }, { ...b, durationMs: 9000 }]);
    expect(merged.checks.map((c) => c.name)).toEqual(["landing", "pricing"]);
    expect(merged.totals).toMatchObject({ checks: 2, failed: 2, notRun: 1, errors: 1, warnings: 1 });
    expect(merged.failOn).toBe("error");
    expect(merged.durationMs).toBe(9000);
    expect(mergeReports([a], "never").totals.failed).toBe(0);
  });
});
