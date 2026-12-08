import { describe, expect, it } from "vitest";
import { atLeast, classify, severityRank } from "../../src/compare/severity.js";

describe("classify", () => {
  const t = { warn: 2, error: 5 };

  it("returns null within the warn limit", () => {
    expect(classify(0, t)).toBeNull();
    expect(classify(2, t)).toBeNull();
    expect(classify(-2, t)).toBeNull();
  });

  it("returns warning and error above the limits", () => {
    expect(classify(3, t)).toBe("warning");
    expect(classify(5, t)).toBe("warning");
    expect(classify(-5.5, t)).toBe("error");
  });

  it("ignores float noise", () => {
    expect(classify(0.1 + 0.2, { warn: 0.3, error: 1 })).toBeNull();
  });

  it("treats any difference as a warning when warn is 0", () => {
    expect(classify(1, { warn: 0, error: 2 })).toBe("warning");
  });
});

describe("severity ordering", () => {
  it("ranks and compares severities", () => {
    expect(severityRank("error")).toBeGreaterThan(severityRank("warning"));
    expect(atLeast("error", "warning")).toBe(true);
    expect(atLeast("info", "warning")).toBe(false);
  });
});
