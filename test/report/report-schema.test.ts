import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { ISSUE_KINDS } from "../../src/config/validate.js";
import { applyBaseline, readBaseline } from "../../src/report/baseline.js";
import { toJson } from "../../src/report/json.js";
import { buildRunReport } from "../../src/report/totals.js";
import { brokenCheck, sampleCheck } from "../helpers/report.js";

const schema = JSON.parse(readFileSync(new URL("../../report.schema.json", import.meta.url), "utf8"));

/** Every key the report has is declared, and every required key is there */
function fits(value: Record<string, unknown>, def: { properties: Record<string, unknown>; required?: string[] }, where: string) {
  for (const key of Object.keys(value)) expect(def.properties, `${where}.${key} is not in report.schema.json`).toHaveProperty(key);
  for (const key of def.required ?? []) expect(value, `${where} lacks ${key}`).toHaveProperty(key);
}

describe("report.schema.json", () => {
  const base = buildRunReport([sampleCheck({ failOn: "warning" }), brokenCheck()], "error", "0.1.0");
  const run = applyBaseline({ ...base, durationMs: 100, stopped: { planned: 3 } }, readBaseline(JSON.parse(toJson(base)))!, "old.json");
  const json = JSON.parse(toJson(run, { landing: { page: "landing/page.png" } }));

  it("describes every field report.json has", () => {
    fits(json, schema, "report");
    for (const check of json.checks) {
      fits(check, schema.definitions.check, `checks[${check.name}]`);
      for (const issue of check.issues) fits({ ...issue, accepted: true }, schema.definitions.issue, "issue");
    }
  });

  it("lists every issue kind and the current report version", () => {
    expect([...schema.definitions.issue.properties.kind.enum].sort()).toEqual([...ISSUE_KINDS].sort());
    expect(schema.properties.reportVersion.const).toBe(json.reportVersion);
  });
});
