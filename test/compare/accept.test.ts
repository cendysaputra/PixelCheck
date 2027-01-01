import { describe, expect, it } from "vitest";
import { applyAccepted } from "../../src/compare/accept.js";
import { SAMPLE_ISSUES } from "../helpers/report.js";

describe("applyAccepted", () => {
  it("lowers matching issues to info and says why", () => {
    const out = applyAccepted(SAMPLE_ISSUES, [{ layer: "Hero *", kind: "color", reason: "brand refresh pending" }]);
    expect(out[0]).toMatchObject({ severity: "info", accepted: true, message: "Text color is #6b7280, design has #4b5563 (ΔE 9.1). (accepted: brand refresh pending)" });
    expect(out[1]).toBe(SAMPLE_ISSUES[1]);
  });

  it("matches by kind alone or layer alone", () => {
    expect(applyAccepted(SAMPLE_ISSUES, [{ kind: "radius" }])[1]).toMatchObject({ severity: "info", message: expect.stringMatching(/\(accepted\)$/) });
    expect(applyAccepted(SAMPLE_ISSUES, [{ layer: "Grid" }])[2]?.accepted).toBe(true);
    // A layer rule never matches an issue that belongs to no layer (the pixel diff)
    expect(applyAccepted([{ kind: "visual", severity: "warning", message: "x" }], [{ layer: "*" }])[0]?.accepted).toBeUndefined();
  });
});
