import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { main } from "../../src/cli/main.js";
import { solidPng, writePng } from "../../src/compare/image.js";
import { buildRunReport } from "../../src/report/totals.js";
import { writeReports } from "../../src/report/write.js";
import { memoryIO } from "../helpers/cli.js";
import { sampleCheck } from "../helpers/report.js";

const dir = mkdtempSync(join(tmpdir(), "pixelcheck-report-cmd-"));
afterAll(() => rmSync(dir, { recursive: true, force: true }));
const page = writePng(solidPng(4, 4, [255, 255, 255]));
writeReports(buildRunReport([sampleCheck({ name: "home", images: { page } })], "error", "0.1.0"), join(dir, "shard-1"), ["json"]);
writeReports(buildRunReport([sampleCheck({ name: "about", issues: [] })], "error", "0.1.0"), join(dir, "shard-2"), ["json"]);

describe("report", () => {
  it("merges the shards of a run into one set of reports", async () => {
    const io = memoryIO(dir);
    const code = await main(["report", "--from", "shard-1/report.json", "--from", "shard-2/report.json", "--format", "html,md", "--out", "merged"], io);
    expect(code).toBe(1);
    const md = readFileSync(join(dir, "merged", "report.md"), "utf8");
    expect(md).toContain("**2 checks · 1 failed · 1 error · 1 warning**");
    expect(readFileSync(join(dir, "merged", "report.html"), "utf8")).toContain("data:image/png;base64,");
    expect(io.out()).toContain("Wrote merged");
  });

  it("can pass with a looser failOn", async () => {
    expect(await main(["report", "--from", "shard-2/report.json", "--out", "one", "-q"], memoryIO(dir))).toBe(0);
    expect(existsSync(join(dir, "one", "report.html"))).toBe(true);
    expect(await main(["report", "--from", "shard-1/report.json", "--fail-on", "never", "--out", "two", "-q"], memoryIO(dir))).toBe(0);
  });

  it("refuses missing sources, a check in two reports and overwriting a source", async () => {
    expect(await main(["report"], memoryIO(dir))).toBe(2);
    expect(await main(["report", "--from", "shard-1/report.json", "--from", "shard-1/report.json"], memoryIO(dir))).toBe(2);
    expect(await main(["report", "--from", "shard-1/report.json", "--format", "json", "--out", "shard-1"], memoryIO(dir))).toBe(2);
    expect(await main(["report", "--from", "shard-1/report.json", "--fail-on", "sometimes"], memoryIO(dir))).toBe(2);
  });
});
