import { describe, expect, it } from "vitest";
import { applyTextTransform, closestMatch, levenshtein, normalizeText, textSimilarity, truncate } from "../../src/util/text.js";

describe("normalizeText", () => {
  it("collapses whitespace, unifies quotes and lowercases", () => {
    expect(normalizeText("  Hello\n World  ")).toBe("hello world");
    expect(normalizeText("It’s “good” — ok")).toBe("it's \"good\" - ok");
  });
});

describe("levenshtein", () => {
  it("computes edit distance", () => {
    expect(levenshtein("kitten", "sitting")).toBe(3);
    expect(levenshtein("", "abc")).toBe(3);
    expect(levenshtein("same", "same")).toBe(0);
  });
});

describe("textSimilarity", () => {
  it("is 1 for equal text after normalization", () => {
    expect(textSimilarity("Get Started", "get   started")).toBe(1);
  });

  it("is high for a typo and low for different text", () => {
    expect(textSimilarity("Contact us", "Contact Us!")).toBeGreaterThan(0.85);
    expect(textSimilarity("Pricing", "About the team")).toBeLessThan(0.3);
  });
});

describe("applyTextTransform", () => {
  it("applies css text-transform values", () => {
    expect(applyTextTransform("Shop now", "uppercase")).toBe("SHOP NOW");
    expect(applyTextTransform("Shop NOW", "lowercase")).toBe("shop now");
    expect(applyTextTransform("shop now", "capitalize")).toBe("Shop Now");
    expect(applyTextTransform("Shop now", undefined)).toBe("Shop now");
  });
});

describe("truncate", () => {
  it("keeps short text and shortens long text", () => {
    expect(truncate("short")).toBe("short");
    expect(truncate("a".repeat(50), 10)).toBe("aaaaaaaaa…");
  });
});

describe("closestMatch", () => {
  it("finds the word a typo was meant to be", () => {
    expect(closestMatch("tolerance", ["tolerances", "failOn"])).toBe("tolerances");
    expect(closestMatch("IGNORELAYER", ["ignore", "ignoreLayers"])).toBe("ignoreLayers");
    expect(closestMatch("banana", ["tolerances", "failOn"])).toBeUndefined();
  });
});

describe("normalizeText invisible characters", () => {
  it("ignores soft hyphens and zero-width characters that do not show on screen", () => {
    expect(normalizeText("Pro\u00ADdukt\u200Bliste")).toBe("produktliste");
    expect(normalizeText("\uFEFFHello\u2060 world")).toBe("hello world");
  });
});

describe("normalizeText dashes", () => {
  it("reads every kind of dash and the minus sign as a hyphen", () => {
    expect(normalizeText("Save \u221220% on e\u2011bikes")).toBe(normalizeText("Save -20% on e-bikes"));
    expect(normalizeText("09:00\u201217:00 \u2015 Mon\u2010Fri")).toBe("09:00-17:00 - mon-fri");
    expect(textSimilarity("Open 9\u201317", "Open 9\u201417")).toBe(1);
  });
});
