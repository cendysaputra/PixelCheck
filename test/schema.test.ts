import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { STARTER_CONFIG } from "../src/cli/commands/init.js";
import { DEFAULT_TOLERANCES, defaultConfig } from "../src/config/defaults.js";
import { loadConfigFile } from "../src/config/load.js";
import { mergeConfig } from "../src/config/merge.js";
import { CHECK_KEYS, findConfigProblems, ISSUE_KINDS } from "../src/config/validate.js";

const schema = JSON.parse(readFileSync(new URL("../pixelcheck.schema.json", import.meta.url), "utf8"));

describe("pixelcheck.schema.json", () => {
  it("describes every config option", () => {
    for (const key of Object.keys(defaultConfig())) expect(schema.properties, key).toHaveProperty(key);
    expect(Object.keys(schema.properties.tolerances.properties).sort()).toEqual(Object.keys(DEFAULT_TOLERANCES).sort());
    expect(Object.keys(schema.properties.visual.properties).sort()).toEqual(Object.keys(defaultConfig().visual).sort());
  });

  it("lists the same check options as the config check", () => {
    expect(Object.keys(schema.definitions.check.properties).sort()).toEqual([...CHECK_KEYS, "variants"].sort());
  });

  it("lets a variant set every check option but variants", () => {
    const variant = schema.definitions.check.properties.variants.items;
    expect(Object.keys(variant.properties).sort()).toEqual([...CHECK_KEYS].sort());
    expect(variant.required).toEqual(["name"]);
  });

  it("offers every issue kind for disabledRules, at the top and in checks", () => {
    for (const list of [schema.properties.disabledRules, schema.definitions.check.properties.disabledRules]) {
      expect([...list.items.enum].sort()).toEqual([...ISSUE_KINDS].sort());
    }
  });

  it("lets defaults hold every check option except what names one page", () => {
    const shared = CHECK_KEYS.filter((k) => !["name", "url", "figma", "design"].includes(k)).sort();
    expect(Object.keys(schema.properties.defaults.properties).sort()).toEqual(shared);
  });

  it("matches the defaults it documents", () => {
    const d = defaultConfig();
    expect(schema.properties.outDir.default).toBe(d.outDir);
    expect(schema.properties.formats.default).toEqual(d.formats);
    expect(schema.properties.failOn.default).toBe(d.failOn);
    expect(schema.properties.cacheMinutes.default).toBe(d.cacheMinutes);
    expect(schema.properties.visual.properties.maxDiffPercent.default).toBe(d.visual.maxDiffPercent);
  });

  it("covers the starter config written by init", () => {
    for (const key of Object.keys(STARTER_CONFIG)) expect(schema.properties, key).toHaveProperty(key);
    for (const key of Object.keys(STARTER_CONFIG.checks[0]!)) expect(schema.definitions.check.properties, key).toHaveProperty(key);
  });

  it("lets a config file carry the $schema key", () => {
    const path = join(mkdtempSync(join(tmpdir(), "pixelcheck-schema-")), "pixelcheck.config.json");
    writeFileSync(path, JSON.stringify({ $schema: "./pixelcheck.schema.json", checks: [{ name: "home", url: "https://example.test", design: "home.json" }] }));
    expect(findConfigProblems(mergeConfig(loadConfigFile(path, {})))).toEqual([]);
  });
});

describe("docs/configuration.md", () => {
  it("lists every issue kind that disabledRules accepts", () => {
    const doc = readFileSync(new URL("../docs/configuration.md", import.meta.url), "utf8");
    for (const kind of ISSUE_KINDS) expect(doc, kind).toContain(`\`${kind}\``);
  });
});

describe("examples/pixelcheck.config.json", () => {
  it("loads, validates and uses only options the schema knows", () => {
    const path = new URL("../examples/pixelcheck.config.json", import.meta.url);
    const raw = JSON.parse(readFileSync(path, "utf8"));
    for (const key of Object.keys(raw)) expect(schema.properties, key).toHaveProperty(key);
    for (const check of raw.checks) {
      for (const key of Object.keys(check)) expect(schema.definitions.check.properties, key).toHaveProperty(key);
    }
    const config = mergeConfig(loadConfigFile(fileURLToPath(path), { SITE_URL: "https://staging.test" }));
    expect(findConfigProblems(config)).toEqual([]);
    expect(config.checks[0]?.url).toBe("https://staging.test/");
    expect(config.checks[0]?.hide).toEqual(["#cookie-banner", ".chat-widget"]);
    expect(config.checks[1]?.ignoreLayers).toEqual(["Annotations*", "Grid"]);
  });
});
