import { describe, expect, it } from "vitest";
import { DEFAULT_TOLERANCES } from "../../src/config/defaults.js";
import { mergeConfig } from "../../src/config/merge.js";

describe("mergeConfig", () => {
  it("returns defaults with no layers", () => {
    const c = mergeConfig();
    expect(c.failOn).toBe("error");
    expect(c.tolerances).toEqual(DEFAULT_TOLERANCES);
    expect(c.checks).toEqual([]);
  });

  it("merges tolerances per field without touching the defaults", () => {
    const c = mergeConfig({ tolerances: { color: { error: 10 } } });
    expect(c.tolerances.color).toEqual({ warn: 2, error: 10 });
    expect(DEFAULT_TOLERANCES.color.error).toBe(5);
  });

  it("lets later layers win", () => {
    const c = mergeConfig({ failOn: "warning", outDir: "a" }, { outDir: "b" }, undefined);
    expect(c.failOn).toBe("warning");
    expect(c.outDir).toBe("b");
  });

  it("merges visual settings and replaces checks", () => {
    const c = mergeConfig(
      { visual: { threshold: 0.2 }, checks: [{ name: "home", url: "https://a.test" }] },
      { visual: { enabled: false } },
    );
    expect(c.visual).toEqual({ enabled: false, threshold: 0.2, maxDiffPercent: 5 });
    expect(c.checks).toHaveLength(1);
  });

  it("ignores unknown tolerance keys", () => {
    const c = mergeConfig({ tolerances: { nope: { warn: 1 } } as never });
    expect(Object.keys(c.tolerances)).not.toContain("nope");
  });
});
