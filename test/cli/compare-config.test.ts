import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { afterAll, describe, expect, it } from "vitest";
import { nameFromUrl, normalizeUrlFlag, resolveCompareConfig } from "../../src/cli/compare-config.js";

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

  it("runs every check in the browser --browser names, with safari meaning webkit", () => {
    const { config } = resolveCompareConfig({ url: "http://localhost:3000", figma, browser: "Safari" }, dir, {});
    expect(config.checks[0]?.browser).toBe("webkit");
    expect(() => resolveCompareConfig({ url: "http://localhost:3000", figma, browser: "edge" }, dir, {})).toThrow('--browser "edge" is not chromium, firefox or webkit.');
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

describe("--fail-on and a check's own failOn", () => {
  it("lets the flag replace every check's own level", () => {
    const project = mkdtempSync(join(tmpdir(), "pixelcheck-failon-"));
    writeFileSync(join(project, "pixelcheck.config.json"), JSON.stringify({ checks: [{ name: "wip", url: "https://x.test", design: "d.json", failOn: "never" }] }));
    expect(resolveCompareConfig({}, project, {}).config.checks[0]?.failOn).toBe("never");
    const { config } = resolveCompareConfig({ "fail-on": "warning" }, project, {});
    expect(config.failOn).toBe("warning");
    expect(config.checks[0]?.failOn).toBeUndefined();
  });
});

describe("normalizeUrlFlag", () => {
  const cwd = mkdtempSync(join(tmpdir(), "pixelcheck-url-"));
  writeFileSync(join(cwd, "index.html"), "<h1>Hi</h1>");

  it("adds the scheme people leave out", () => {
    expect(normalizeUrlFlag("localhost:3000", cwd)).toBe("http://localhost:3000");
    expect(normalizeUrlFlag("127.0.0.1:8080/about", cwd)).toBe("http://127.0.0.1:8080/about");
    expect(normalizeUrlFlag("staging.example.com/pricing", cwd)).toBe("https://staging.example.com/pricing");
  });

  it("uses http:// for dev servers on the local network", () => {
    expect(normalizeUrlFlag("192.168.1.10:8080", cwd)).toBe("http://192.168.1.10:8080");
    expect(normalizeUrlFlag("10.0.0.5/about", cwd)).toBe("http://10.0.0.5/about");
    expect(normalizeUrlFlag("172.20.1.2:3000", cwd)).toBe("http://172.20.1.2:3000");
    expect(normalizeUrlFlag("mac-mini.local:3000", cwd)).toBe("http://mac-mini.local:3000");
    expect(normalizeUrlFlag("172.40.1.2", cwd)).toBe("https://172.40.1.2");
  });

  it("turns an HTML file on disk into a file URL", () => {
    expect(normalizeUrlFlag("index.html", cwd)).toBe(pathToFileURL(join(cwd, "index.html")).href);
  });

  it("leaves full URLs and unknown text alone", () => {
    expect(normalizeUrlFlag("https://x.test/", cwd)).toBe("https://x.test/");
    expect(normalizeUrlFlag("file:///tmp/a.html", cwd)).toBe("file:///tmp/a.html");
    expect(normalizeUrlFlag("missing.html", cwd)).toBe("missing.html");
    expect(normalizeUrlFlag("not a url", cwd)).toBe("not a url");
  });
});
