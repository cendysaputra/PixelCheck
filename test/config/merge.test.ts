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

  it("keeps unknown tolerance keys so validation can name the typo", () => {
    const c = mergeConfig({ tolerances: { nope: { warn: 1 } } as never });
    expect(Object.keys(c.tolerances)).toContain("nope");
  });

  it("starts every check from the shared defaults", () => {
    const config = mergeConfig({
      defaults: {
        hide: ["#cookie-banner"],
        headers: { "x-preview-key": "abc", "x-team": "web" },
        auth: { username: "qa", password: "pw" },
        delay: 200,
      },
      checks: [
        { name: "home", url: "https://x.test/", design: "a.json" },
        { name: "pricing", url: "https://x.test/p", design: "b.json", hide: [".chat"], headers: { "x-team": "growth" }, delay: 0 },
      ],
    });
    expect(config.checks[0]).toMatchObject({ hide: ["#cookie-banner"], headers: { "x-preview-key": "abc", "x-team": "web" }, delay: 200 });
    expect(config.checks[1]).toMatchObject({
      hide: ["#cookie-banner", ".chat"],
      headers: { "x-preview-key": "abc", "x-team": "growth" },
      auth: { username: "qa", password: "pw" },
      delay: 0,
    });
  });

  it("applies file defaults to a one-off check from flags", () => {
    const config = mergeConfig({ defaults: { hide: ["#cookie-banner"] } }, { checks: [{ name: "x", url: "https://x.test", design: "a.json" }] });
    expect(config.checks[0]?.hide).toEqual(["#cookie-banner"]);
  });

  it("merges tolerances from defaults and the check field by field", () => {
    const config = mergeConfig({
      defaults: { tolerances: { position: { warn: 4, error: 12 } } },
      checks: [{ name: "a", url: "https://x.test", design: "a.json", tolerances: { position: { error: 20 }, color: { warn: 3 } } }],
    });
    expect(config.checks[0]?.tolerances).toEqual({ position: { warn: 4, error: 20 }, color: { warn: 3 } });
  });
});
