import { describe, expect, it } from "vitest";
import { join, resolve } from "node:path";
import { cacheDirFor, colorEnabled } from "../../src/cli/io.js";

describe("colorEnabled", () => {
  it("colours a normal terminal only", () => {
    expect(colorEnabled({}, true)).toBe(true);
    expect(colorEnabled({}, false)).toBe(false);
    expect(colorEnabled({ TERM: "dumb" }, true)).toBe(false);
    expect(colorEnabled({ NO_COLOR: "1" }, true)).toBe(false);
  });

  it("follows FORCE_COLOR, for CI logs that are not a terminal", () => {
    expect(colorEnabled({ FORCE_COLOR: "1" }, false)).toBe(true);
    expect(colorEnabled({ FORCE_COLOR: "" }, false)).toBe(true);
    expect(colorEnabled({ FORCE_COLOR: "0" }, true)).toBe(false);
    expect(colorEnabled({ FORCE_COLOR: "false" }, true)).toBe(false);
  });
});

describe("cacheDirFor", () => {
  it("uses PIXELCHECK_CACHE_DIR, relative to the working folder, or .pixelcheck-cache", () => {
    const cwd = resolve("/work/site");
    expect(cacheDirFor({ cwd, env: {} })).toBe(join(cwd, ".pixelcheck-cache"));
    expect(cacheDirFor({ cwd, env: { PIXELCHECK_CACHE_DIR: "../shared-cache" } })).toBe(resolve(cwd, "../shared-cache"));
    expect(cacheDirFor({ cwd, env: { PIXELCHECK_CACHE_DIR: "  " } })).toBe(join(cwd, ".pixelcheck-cache"));
  });
});
