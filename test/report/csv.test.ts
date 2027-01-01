import { describe, expect, it } from "vitest";
import { csvCell, toCsv } from "../../src/report/csv.js";
import { buildRunReport } from "../../src/report/totals.js";
import { brokenCheck, sampleCheck } from "../helpers/report.js";

describe("toCsv", () => {
  it("writes one row per issue with a header, readable by Excel", () => {
    const csv = toCsv(buildRunReport([sampleCheck(), brokenCheck()], "error", "0.1.0"));
    expect(csv.startsWith("\uFEFFcheck,severity,kind,layer,issue,design,page,element,x,y,width,height,figma style,new,css fix\r\n")).toBe(true);
    const rows = csv.trim().split("\r\n");
    expect(rows).toHaveLength(5);
    expect(rows[1]).toBe('landing,error,color,Hero Copy,"Text color is #6b7280, design has #4b5563 (ΔE 9.1).",#4b5563,#6b7280,p.copy,120,260,560,56,,,');
    expect(rows[4]).toBe("pricing,error,not-run,,https://x.test/pricing answered with HTTP 502.,,,,,,,,,,");
  });

  it("has the Figma style and, with a baseline, whether the issue is new", () => {
    const check = sampleCheck({ issues: [{ kind: "color", severity: "error", message: "Off.", designStyle: "Gray/600", isNew: true, cssFix: "color: #4B5563;" }] });
    const row = toCsv(buildRunReport([check], "error", "0.1.0")).trim().split("\r\n")[1];
    expect(row?.endsWith(",Gray/600,yes,color: #4B5563;")).toBe(true);
  });

  it("quotes cells and defuses text a spreadsheet would run as a formula", () => {
    expect(csvCell('say "hi", ok')).toBe('"say ""hi"", ok"');
    expect(csvCell("line\nbreak")).toBe('"line\nbreak"');
    expect(csvCell("=HYPERLINK(\"http://evil.test\")")).toBe("\"'=HYPERLINK(\"\"http://evil.test\"\")\"");
    expect(csvCell("+62 812")).toBe("'+62 812");
    expect(csvCell(-4)).toBe("-4");
    expect(csvCell(undefined)).toBe("");
  });
});
