import { describe, expect, it } from "vitest";
import { mergeConfig } from "../../src/config/merge.js";
import { assertValidConfig, findConfigProblems } from "../../src/config/validate.js";

const check = { name: "home", url: "https://example.test", figma: "https://www.figma.com/design/abc/x?node-id=1-2" };

describe("findConfigProblems", () => {
  it("accepts a minimal valid config", () => {
    expect(findConfigProblems(mergeConfig({ checks: [check] }))).toEqual([]);
  });

  it("flags unknown formats and failOn values", () => {
    const c = mergeConfig({ formats: ["pdf" as never], failOn: "sometimes" as never });
    const p = findConfigProblems(c);
    expect(p.some((x) => x.includes('"pdf"'))).toBe(true);
    expect(p.some((x) => x.startsWith("failOn"))).toBe(true);
  });

  it("flags warn larger than error and negative tolerances", () => {
    const p = findConfigProblems(mergeConfig({ tolerances: { color: { warn: 9 }, radius: { error: -1 } } }));
    expect(p).toContain('Tolerance "color": warn (9) is larger than error (5).');
    expect(p).toContain('Tolerance "radius" must not be negative.');
  });

  it("flags checks without a design source, bad urls and duplicates", () => {
    const p = findConfigProblems(
      mergeConfig({
        checks: [
          { name: "a", url: "ftp://x" },
          { name: "a", url: "https://ok.test", design: "a.json" },
        ],
      }),
    );
    expect(p).toContain('Check "a": url must start with http://, https:// or file:.');
    expect(p).toContain('Check "a" needs either "figma" (frame URL) or "design" (snapshot file).');
    expect(p).toContain('Check "a" is defined twice.');
  });

  it("flags bad viewport and delay", () => {
    const p = findConfigProblems(
      mergeConfig({ checks: [{ ...check, viewport: { width: 0, height: 800 }, delay: -5 }] }),
    );
    expect(p).toHaveLength(2);
  });

  it("accepts a root selector and flags an empty one", () => {
    expect(findConfigProblems(mergeConfig({ checks: [{ ...check, root: "#pricing" }] }))).toEqual([]);
    expect(findConfigProblems(mergeConfig({ checks: [{ ...check, root: " " }] }))).toEqual([
      'Check "home": root must be a CSS selector, not empty.',
    ]);
  });
});

describe("assertValidConfig", () => {
  it("throws with every problem listed", () => {
    expect(() => assertValidConfig(mergeConfig({ checks: [{ name: "", url: "" }] }))).toThrow(/needs a name[\s\S]*needs a url/);
  });
});
