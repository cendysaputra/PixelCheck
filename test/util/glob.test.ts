import { describe, expect, it } from "vitest";
import { globToRegExp, matchesAny } from "../../src/util/glob.js";

describe("glob", () => {
  it("matches * and ? case-insensitively", () => {
    expect(globToRegExp("Icon/*").test("icon/arrow")).toBe(true);
    expect(globToRegExp("btn-?").test("BTN-1")).toBe(true);
    expect(globToRegExp("btn-?").test("btn-10")).toBe(false);
  });

  it("escapes regex characters", () => {
    expect(globToRegExp("a.b (1)").test("a.b (1)")).toBe(true);
    expect(globToRegExp("a.b").test("axb")).toBe(false);
  });

  it("matchesAny handles empty lists", () => {
    expect(matchesAny("x", undefined)).toBe(false);
    expect(matchesAny("Decoration 3", ["Decoration*", "Grid"])).toBe(true);
  });
});
