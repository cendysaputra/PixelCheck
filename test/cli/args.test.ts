import { describe, expect, it } from "vitest";
import { COMPARE_OPTIONS, parseFlags, parseViewport, splitList } from "../../src/cli/args.js";
import { ConfigError } from "../../src/errors.js";

describe("parseFlags", () => {
  it("reads long, short and repeated flags", () => {
    const { values, positionals } = parseFlags(
      ["-u", "http://localhost", "--figma=https://figma.com/x", "--format", "html", "--format", "json", "--no-visual"],
      COMPARE_OPTIONS,
    );
    expect(values.url).toBe("http://localhost");
    expect(values.figma).toBe("https://figma.com/x");
    expect(values.format).toEqual(["html", "json"]);
    expect(values["no-visual"]).toBe(true);
    expect(positionals).toEqual([]);
  });

  it("refuses bare words instead of ignoring them", () => {
    expect(() => parseFlags(["extra"], COMPARE_OPTIONS)).toThrow(/Unexpected argument "extra"/);
    try {
      parseFlags(["http://localhost:3000"], COMPARE_OPTIONS);
    } catch (err) {
      expect((err as { hint?: string }).hint ?? String(err)).toMatch(/--url http:\/\/localhost:3000/);
    }
  });

  it("turns unknown flags into a ConfigError", () => {
    expect(() => parseFlags(["--colour"], COMPARE_OPTIONS)).toThrow(ConfigError);
    expect(() => parseFlags(["--colour"], COMPARE_OPTIONS)).toThrow(/--colour/);
  });
});

describe("parseViewport", () => {
  it("accepts WIDTHxHEIGHT or a width alone", () => {
    expect(parseViewport("1440x900")).toEqual({ width: 1440, height: 900 });
    expect(parseViewport("390×844")).toEqual({ width: 390, height: 844 });
    expect(parseViewport("1280")).toEqual({ width: 1280, height: 900 });
    expect(parseViewport("1440 x 900")).toEqual({ width: 1440, height: 900 });
    expect(parseViewport("390 × 844")).toEqual({ width: 390, height: 844 });
    expect(parseViewport("1440X900px")).toEqual({ width: 1440, height: 900 });
    expect(parseViewport("1440px x 900px")).toEqual({ width: 1440, height: 900 });
    expect(parseViewport("768*1024")).toEqual({ width: 768, height: 1024 });
    expect(() => parseViewport("wide")).toThrow(/WIDTHxHEIGHT/);
  });
});

describe("splitList", () => {
  it("splits comma lists and repeats", () => {
    expect(splitList(["html,json", " md "])).toEqual(["html", "json", "md"]);
    expect(splitList(undefined)).toEqual([]);
  });
});
