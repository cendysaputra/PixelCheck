import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { parseEnvFile, withEnvFile } from "../../src/config/env-file.js";

describe("parseEnvFile", () => {
  it("reads KEY=value lines, quotes, export and comments", () => {
    const text = [
      "# staging",
      "FIGMA_TOKEN=figd_abc",
      "export SITE_URL = https://staging.test  # comment",
      'GREETING="Halo\\nDunia"',
      "SINGLE='a # not a comment'",
      "EMPTY=",
      "not a line",
    ].join("\n");
    expect(parseEnvFile(text)).toEqual({
      FIGMA_TOKEN: "figd_abc",
      SITE_URL: "https://staging.test",
      GREETING: "Halo\nDunia",
      SINGLE: "a # not a comment",
      EMPTY: "",
    });
  });
});

describe("withEnvFile", () => {
  it("reads the first variable of a file saved with a byte order mark", () => {
    expect(parseEnvFile("\uFEFFFIGMA_TOKEN=figd_abc\r\nSITE_URL=https://x.test\r\n")).toEqual({ FIGMA_TOKEN: "figd_abc", SITE_URL: "https://x.test" });
  });

  it("adds the file's variables without overriding ones already set", () => {
    const path = join(mkdtempSync(join(tmpdir(), "pixelcheck-env-")), ".env");
    writeFileSync(path, "SITE_URL=https://from-file.test\nFIGMA_TOKEN=figd_file\n");
    expect(withEnvFile(path, { FIGMA_TOKEN: "figd_shell" })).toEqual({ SITE_URL: "https://from-file.test", FIGMA_TOKEN: "figd_shell" });
    expect(() => withEnvFile(join(path, "missing"), {})).toThrow(/Cannot read env file/);
  });
});
