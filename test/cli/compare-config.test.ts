import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { nameFromUrl, resolveCompareConfig } from "../../src/cli/compare-config.js";

const dir = mkdtempSync(join(tmpdir(), "pixelcheck-cli-"));
afterAll(() => rmSync(dir, { recursive: true, force: true }));
const figma = "https://www.figma.com/design/AbC123/Site?node-id=1-2";

describe("nameFromUrl", () => {
  it("names a check after its URL", () => {
    expect(nameFromUrl("http://localhost:3000/pricing/")).toBe("localhost-3000-pricing");
    expect(nameFromUrl("https://example.test")).toBe("example-test");
    expect(nameFromUrl("file:///tmp/site/landing.html")).toBe("landing-html");
    expect(nameFromUrl("not a url")).toBe("page");
  });
});

describe("resolveCompareConfig", () => {
  it("builds a one-off check from flags", () => {
    const { config, file } = resolveCompareConfig(
      { url: "http://localhost:3000", figma, root: "#hero", viewport: "1440x900", format: ["md,html"], "fail-on": "warning", "no-visual": true, out: "out" },
      dir,
      {},
    );
    expect(file).toBeNull();
    expect(config.checks).toEqual([
      { name: "localhost-3000", url: "http://localhost:3000", figma, root: "#hero", viewport: { width: 1440, height: 900 } },
    ]);
    expect(config.formats).toEqual(["markdown", "html"]);
    expect(config.failOn).toBe("warning");
    expect(config.visual.enabled).toBe(false);
    expect(config.outDir).toBe(join(dir, "out"));
  });

  it("reads the config file and lets flags override it", () => {
    const sub = join(dir, "project");
    rmSync(sub, { recursive: true, force: true });
    mkdirSync(sub);
    writeFileSync(
      join(sub, "pixelcheck.config.json"),
      JSON.stringify({ failOn: "error", checks: [{ name: "home", url: "${SITE}/", figma }] }),
    );
    const { config, file } = resolveCompareConfig({ "fail-on": "never", "no-cache": true }, sub, { SITE: "https://staging.test" });
    expect(file).toBe(join(sub, "pixelcheck.config.json"));
    expect(config.checks[0]?.url).toBe("https://staging.test/");
    expect(config.failOn).toBe("never");
    expect(config.cacheMinutes).toBe(0);
    expect(config.outDir).toBe(join(sub, "pixelcheck-report"));
  });

  it("adds --header values to every check", () => {
    const { config } = resolveCompareConfig(
      { url: "http://localhost:3000", figma, header: ["x-preview-key: abc:123", "Authorization:Bearer t"] },
      dir,
      {},
    );
    expect(config.checks[0]?.headers).toEqual({ "x-preview-key": "abc:123", Authorization: "Bearer t" });
    expect(() => resolveCompareConfig({ url: "http://localhost:3000", figma, header: ["no colon"] }, dir, {})).toThrow(/Name: value/);
  });

  it("takes --concurrency and checks it", () => {
    expect(resolveCompareConfig({ url: "http://localhost:3000", figma, concurrency: "3" }, dir, {}).config.concurrency).toBe(3);
    expect(() => resolveCompareConfig({ url: "http://localhost:3000", figma, concurrency: "two" }, dir, {})).toThrow(/not a whole number/);
    expect(() => resolveCompareConfig({ url: "http://localhost:3000", figma, concurrency: "40" }, dir, {})).toThrow(/from 1 to 16/);
  });

  it("explains what is missing", () => {
    expect(() => resolveCompareConfig({}, dir, {})).toThrow(/no --url given/);
    expect(() => resolveCompareConfig({ figma }, dir, {})).toThrow(/need --url too/);
    expect(() => resolveCompareConfig({ url: "http://x", figma, format: ["pdf"] }, dir, {})).toThrow(/Unknown report format "pdf"/);
    expect(() => resolveCompareConfig({ config: "nope.json" }, dir, {})).toThrow(/does not exist/);
    expect(() => resolveCompareConfig({ url: "http://x" }, dir, {})).toThrow(/figma/);
  });
});
