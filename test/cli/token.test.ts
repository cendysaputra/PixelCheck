import { describe, expect, it } from "vitest";
import { resolveToken } from "../../src/cli/token.js";

describe("resolveToken", () => {
  it("prefers --token over FIGMA_TOKEN", () => {
    expect(resolveToken({ token: "flag" }, { env: { FIGMA_TOKEN: "env" } })).toBe("flag");
    expect(resolveToken({}, { env: { FIGMA_TOKEN: "env" } })).toBe("env");
  });

  it("drops surrounding spaces and newlines, which a request header cannot carry", () => {
    expect(resolveToken({}, { env: { FIGMA_TOKEN: "figd_abc\n" } })).toBe("figd_abc");
    expect(resolveToken({ token: "  figd_abc \r\n" }, { env: {} })).toBe("figd_abc");
  });

  it("treats an empty or blank token as missing", () => {
    expect(resolveToken({}, { env: {} })).toBeUndefined();
    expect(resolveToken({}, { env: { FIGMA_TOKEN: "  \n" } })).toBeUndefined();
  });
});
