import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { ConfigError } from "../../src/errors.js";
import { expandEnv, findConfigFile, loadConfigFile } from "../../src/config/load.js";

function tempDir() {
  return mkdtempSync(join(tmpdir(), "pixelcheck-"));
}

describe("findConfigFile", () => {
  it("finds pixelcheck.config.json and returns null when absent", () => {
    const dir = tempDir();
    expect(findConfigFile(dir)).toBeNull();
    writeFileSync(join(dir, "pixelcheck.config.json"), "{}");
    expect(findConfigFile(dir)).toBe(join(dir, "pixelcheck.config.json"));
  });
});

describe("expandEnv", () => {
  it("replaces variables and throws for missing ones", () => {
    expect(expandEnv("https://${HOST}/a", { HOST: "staging.test" })).toBe("https://staging.test/a");
    expect(() => expandEnv("${NOPE}", {})).toThrow(/NOPE is not set/);
  });

  it("uses a fallback when the variable is unset or empty", () => {
    expect(expandEnv("${SITE_URL:-http://localhost:3000}/a", {})).toBe("http://localhost:3000/a");
    expect(expandEnv("${SITE_URL:-http://localhost:3000}", { SITE_URL: "" })).toBe("http://localhost:3000");
    expect(expandEnv("${SITE_URL:-http://localhost:3000}", { SITE_URL: "https://staging.test" })).toBe("https://staging.test");
    expect(expandEnv("${EMPTY:-}", {})).toBe("");
  });
});

describe("loadConfigFile", () => {
  it("parses JSON, expands env and resolves paths against the file", () => {
    const dir = tempDir();
    const file = join(dir, "pixelcheck.config.json");
    writeFileSync(
      file,
      JSON.stringify({
        outDir: "out",
        checks: [{ name: "home", url: "https://${HOST}/", design: "designs/home.json" }],
      }),
    );
    const c = loadConfigFile(file, { HOST: "site.test" });
    expect(c.outDir).toBe(join(dir, "out"));
    expect(c.checks?.[0]?.url).toBe("https://site.test/");
    expect(c.checks?.[0]?.design).toBe(join(dir, "designs", "home.json"));
  });

  it("reads a config file saved with a byte order mark", () => {
    const dir = tempDir();
    const file = join(dir, "pixelcheck.config.json");
    writeFileSync(file, '\uFEFF{ "failOn": "warning" }');
    expect(loadConfigFile(file, {}).failOn).toBe("warning");
  });

  it("reports invalid JSON and non-object files", () => {
    const dir = tempDir();
    const bad = join(dir, "bad.json");
    writeFileSync(bad, "{ nope");
    expect(() => loadConfigFile(bad)).toThrow(/not valid JSON/);
    const arr = join(dir, "arr.json");
    writeFileSync(arr, "[]");
    expect(() => loadConfigFile(arr)).toThrow(/JSON object/);
    expect(() => loadConfigFile(join(dir, "missing.json"))).toThrow(/Cannot read/);
  });

  it("explains a non-text outDir or design instead of crashing on it", () => {
    const dir = tempDir();
    const out = join(dir, "out.json");
    writeFileSync(out, JSON.stringify({ outDir: 5, checks: [] }));
    expect(() => loadConfigFile(out)).toThrow(ConfigError);
    expect(() => loadConfigFile(out)).toThrow(/"outDir" must be a folder path/);
    const design = join(dir, "design.json");
    writeFileSync(design, JSON.stringify({ checks: [{ name: "home", url: "https://site.test/", design: 5 }] }));
    expect(loadConfigFile(design).checks?.[0]?.design).toBe(5);
  });

  it("resolves a storage state file against the config file", () => {
    const dir = tempDir();
    const path = join(dir, "pixelcheck.config.json");
    writeFileSync(path, JSON.stringify({ checks: [{ name: "a", url: "https://x.test", design: "d.json", storageState: "auth/staging.json" }] }));
    expect(loadConfigFile(path, {}).checks?.[0]?.storageState).toBe(join(dir, "auth", "staging.json"));
  });

  it("resolves a storage state path in defaults too", () => {
    const dir = tempDir();
    const path = join(dir, "pixelcheck.config.json");
    writeFileSync(path, JSON.stringify({ defaults: { storageState: "auth.json" }, checks: [] }));
    expect(loadConfigFile(path, {}).defaults?.storageState).toBe(join(dir, "auth.json"));
  });

  it("rejects unknown options and suggests the one that was meant", () => {
    const dir = tempDir();
    const path = join(dir, "pixelcheck.config.json");
    writeFileSync(path, JSON.stringify({ tolerance: { color: { warn: 1 } }, failon: "warning", banana: 1, checks: [] }));
    expect(() => loadConfigFile(path, {})).toThrow(/unknown options "tolerance" \(did you mean "tolerances"\?\), "failon" \(did you mean "failOn"\?\), "banana"\./);
  });

  it("resolves design files in check variants against the config file", () => {
    const dir = tempDir();
    const file = join(dir, "pixelcheck.config.json");
    writeFileSync(file, JSON.stringify({ checks: [{ name: "home", url: "https://x.test", variants: [{ name: "mobile", design: "designs/home-mobile.json" }] }] }));
    const config = loadConfigFile(file, {});
    expect(config.checks?.[0]?.variants?.[0]?.design).toBe(join(dir, "designs", "home-mobile.json"));
  });

  it("starts from the file named in extends", () => {
    const dir = tempDir();
    mkdirSync(join(dir, "shared"));
    writeFileSync(
      join(dir, "shared", "agency.json"),
      JSON.stringify({
        failOn: "warning",
        tolerances: { color: { warn: 3, error: 6 }, position: { warn: 4 } },
        defaults: { hide: ["#cookie-banner"], storageState: "auth.json" },
        checks: [{ name: "base", url: "https://base.test", design: "base.json" }],
      }),
    );
    const path = join(dir, "pixelcheck.config.json");
    writeFileSync(
      path,
      JSON.stringify({
        extends: "./shared/agency.json",
        tolerances: { position: { error: 12 } },
        defaults: { hide: [".chat"] },
        checks: [{ name: "home", url: "https://site.test", design: "home.json" }],
      }),
    );
    const config = loadConfigFile(path, {});
    expect(config.failOn).toBe("warning");
    expect(config.tolerances).toEqual({ color: { warn: 3, error: 6 }, position: { warn: 4, error: 12 } });
    expect(config.defaults).toEqual({ hide: ["#cookie-banner", ".chat"], storageState: join(dir, "shared", "auth.json") });
    expect(config.checks?.map((c) => c.name)).toEqual(["home"]);
    expect(config.checks?.[0]?.design).toBe(join(dir, "home.json"));
    expect("extends" in config).toBe(false);
  });

  it("keeps the base file's checks when the file has none, and stops on a loop", () => {
    const dir = tempDir();
    writeFileSync(join(dir, "base.json"), JSON.stringify({ checks: [{ name: "base", url: "https://base.test", design: "b.json" }] }));
    writeFileSync(join(dir, "ci.json"), JSON.stringify({ extends: "base.json", formats: ["junit"] }));
    expect(loadConfigFile(join(dir, "ci.json"), {}).checks?.map((c) => c.name)).toEqual(["base"]);
    writeFileSync(join(dir, "a.json"), JSON.stringify({ extends: "b.json" }));
    writeFileSync(join(dir, "b.json"), JSON.stringify({ extends: "a.json" }));
    expect(() => loadConfigFile(join(dir, "a.json"), {})).toThrow(/extend each other in a loop/);
  });

  it("does not need the variables of base checks that the file replaces", () => {
    const dir = tempDir();
    writeFileSync(join(dir, "base.json"), JSON.stringify({ checks: [{ name: "base", url: "${BASE_URL}", design: "b.json" }] }));
    writeFileSync(
      join(dir, "local.json"),
      JSON.stringify({ extends: "base.json", checks: [{ name: "home", url: "http://localhost:3000", design: "h.json" }] }),
    );
    expect(loadConfigFile(join(dir, "local.json"), {}).checks?.map((c) => c.name)).toEqual(["home"]);
  });
});
