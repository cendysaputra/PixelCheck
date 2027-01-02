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

describe("parseEnvFile quoted values", () => {
  it("reads a double-quoted value over several lines", () => {
    const text = ['CERT="-----BEGIN CERTIFICATE-----', "MIIB", '-----END CERTIFICATE-----"', "AFTER=1"].join("\n");
    expect(parseEnvFile(text)).toEqual({ CERT: "-----BEGIN CERTIFICATE-----\nMIIB\n-----END CERTIFICATE-----", AFTER: "1" });
  });

  it("reads single- and back-quoted values over several lines as written", () => {
    expect(parseEnvFile("COOKIES='[\n  {\"name\": \"consent\"}\n]'\nX=2")).toEqual({ COOKIES: '[\n  {"name": "consent"}\n]', X: "2" });
    expect(parseEnvFile("NOTE=`a\\nb`")).toEqual({ NOTE: "a\\nb" });
  });

  it("understands escapes in double quotes and keeps a comment after the closing quote out", () => {
    expect(parseEnvFile('A="tab\\there \\"q\\" back\\\\slash" # note')).toEqual({ A: 'tab\there "q" back\\slash' });
    expect(parseEnvFile('PATHS="C:\\\\new\\\\temp"')).toEqual({ PATHS: "C:\\new\\temp" });
  });

  it("reads a quote that never closes as an unquoted value, as before", () => {
    expect(parseEnvFile('BROKEN="no end\nNEXT=3')).toEqual({ BROKEN: '"no end', NEXT: "3" });
  });

  it("reads Windows line endings inside a multi-line value as plain new lines", () => {
    expect(parseEnvFile('K="a\r\nb"\r\nL=1\r\n')).toEqual({ K: "a\nb", L: "1" });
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
