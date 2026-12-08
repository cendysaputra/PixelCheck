import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { STARTER_CONFIG } from "../src/cli/commands/init.js";
import { DEFAULT_TOLERANCES, defaultConfig } from "../src/config/defaults.js";
import { loadConfigFile } from "../src/config/load.js";
import { mergeConfig } from "../src/config/merge.js";
import { findConfigProblems } from "../src/config/validate.js";

const schema = JSON.parse(readFileSync(new URL("../pixelcheck.schema.json", import.meta.url), "utf8"));

describe("pixelcheck.schema.json", () => {
  it("describes every config option", () => {
    for (const key of Object.keys(defaultConfig())) expect(schema.properties, key).toHaveProperty(key);
    expect(Object.keys(schema.properties.tolerances.properties).sort()).toEqual(Object.keys(DEFAULT_TOLERANCES).sort());
    expect(Object.keys(schema.properties.visual.properties).sort()).toEqual(Object.keys(defaultConfig().visual).sort());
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
