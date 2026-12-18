import { describe, expect, it } from "vitest";
import { resolveToken } from "../../src/cli/token.js";

describe("resolveToken", () => {
  it("prefers --token over FIGMA_TOKEN", async () => {
    expect(await resolveToken({ token: "flag" }, { env: { FIGMA_TOKEN: "env" } })).toBe("flag");
    expect(await resolveToken({}, { env: { FIGMA_TOKEN: "env" } })).toBe("env");
  });

  it("drops surrounding spaces and newlines, which a request header cannot carry", async () => {
    expect(await resolveToken({}, { env: { FIGMA_TOKEN: "figd_abc\n" } })).toBe("figd_abc");
    expect(await resolveToken({ token: "  figd_abc \r\n" }, { env: {} })).toBe("figd_abc");
  });

  it("treats an empty or blank token as missing", async () => {
    expect(await resolveToken({}, { env: {} })).toBeUndefined();
    expect(await resolveToken({}, { env: { FIGMA_TOKEN: "  \n" } })).toBeUndefined();
  });

  it("reads the token from standard input with --token-stdin", async () => {
    const io = { env: { FIGMA_TOKEN: "env" }, readStdin: async () => "figd_piped\n" };
    expect(await resolveToken({ "token-stdin": true }, io)).toBe("figd_piped");
  });

  it("rejects --token-stdin with --token, or with empty input", async () => {
    const io = { env: {}, readStdin: async () => "" };
    await expect(resolveToken({ "token-stdin": true, token: "x" }, io)).rejects.toThrow(/not both/);
    await expect(resolveToken({ "token-stdin": true }, io)).rejects.toThrow(/read nothing/);
  });
});
