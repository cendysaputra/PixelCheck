import { describe, expect, it } from "vitest";
import { toJson } from "../../src/report/json.js";
import { buildRunReport } from "../../src/report/totals.js";
import { sampleCheck } from "../helpers/report.js";

describe("toJson", () => {
  it("leaves image buffers out and lists image files instead", () => {
    const check = sampleCheck({ images: { page: Buffer.from("png") } });
    const run = buildRunReport([check], "error", "0.1.0");
    const parsed = JSON.parse(toJson(run, { landing: { page: "landing/page.png" } }));
    expect(parsed.checks[0].images).toEqual({ page: "landing/page.png" });
    expect(parsed.checks[0].issues).toHaveLength(3);
    expect(parsed.totals.errors).toBe(1);
    expect(JSON.stringify(parsed)).not.toContain('"type":"Buffer"');
  });

  it("starts with the report layout version, for scripts that read it", () => {
    const text = toJson(buildRunReport([sampleCheck()], "error", "0.1.0"));
    expect(JSON.parse(text).reportVersion).toBe(1);
    expect(text.startsWith('{\n  "reportVersion": 1,')).toBe(true);
  });
});
