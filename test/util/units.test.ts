import { describe, expect, it } from "vitest";
import {
  formatPx,
  parseFontWeight,
  parsePx,
  primaryFontFamily,
  resolveLetterSpacing,
  resolveLineHeight,
  canonicalFontFamily,
  sameFontFamily,
} from "../../src/util/units.js";

describe("parsePx", () => {
  it("parses px and bare numbers", () => {
    expect(parsePx("16px")).toBe(16);
    expect(parsePx("12.5")).toBe(12.5);
    expect(parsePx("-4px")).toBe(-4);
  });

  it("returns null for keywords and other units", () => {
    expect(parsePx("normal")).toBeNull();
    expect(parsePx("auto")).toBeNull();
    expect(parsePx("1em")).toBeNull();
    expect(parsePx(undefined)).toBeNull();
  });
});

describe("resolveLineHeight", () => {
  it("handles normal, px, unitless and percent", () => {
    expect(resolveLineHeight("normal", 16)).toBeNull();
    expect(resolveLineHeight("24px", 16)).toBe(24);
    expect(resolveLineHeight("1.5", 16)).toBe(24);
    expect(resolveLineHeight("150%", 16)).toBe(24);
  });
});

describe("resolveLetterSpacing", () => {
  it("handles normal, px and em", () => {
    expect(resolveLetterSpacing("normal", 16)).toBe(0);
    expect(resolveLetterSpacing("0.5px", 16)).toBe(0.5);
    expect(resolveLetterSpacing("0.05em", 20)).toBeCloseTo(1);
  });
});

describe("parseFontWeight", () => {
  it("maps keywords and numbers", () => {
    expect(parseFontWeight("normal")).toBe(400);
    expect(parseFontWeight("bold")).toBe(700);
    expect(parseFontWeight("600")).toBe(600);
    expect(parseFontWeight(300)).toBe(300);
    expect(parseFontWeight("bolder")).toBe(400);
  });
});

describe("font family helpers", () => {
  it("takes the first family and strips quotes", () => {
    expect(primaryFontFamily('"Open Sans", Arial, sans-serif')).toBe("Open Sans");
  });

  it("keeps commas and escaped quotes inside a quoted family", () => {
    expect(primaryFontFamily('"Acme, Inc Sans", serif')).toBe("Acme, Inc Sans");
    expect(primaryFontFamily("'Ed\\'s Grotesk', sans-serif")).toBe("Ed's Grotesk");
    expect(primaryFontFamily("Open   Sans, Arial")).toBe("Open Sans");
    expect(primaryFontFamily("  Inter  ")).toBe("Inter");
    expect(primaryFontFamily('"Unclosed')).toBe("Unclosed");
  });

  it("compares names loosely", () => {
    expect(sameFontFamily("Inter", "inter, sans-serif")).toBe(true);
    expect(sameFontFamily("Open Sans", "OpenSans")).toBe(true);
    expect(sameFontFamily("Inter", "Roboto")).toBe(false);
  });

  it("sees through Next.js font hashes and variable font names", () => {
    expect(sameFontFamily("Inter", "'__Inter_d65c78', '__Inter_Fallback_d65c78'")).toBe(true);
    expect(sameFontFamily("Plus Jakarta Sans", "__Plus_Jakarta_Sans_8b3f2a, sans-serif")).toBe(true);
    expect(sameFontFamily("Inter", '"Inter Variable", sans-serif')).toBe(true);
    expect(sameFontFamily("Roboto Flex", "Roboto Flex VF")).toBe(true);
    expect(sameFontFamily("Inter", "__Roboto_d65c78")).toBe(false);
    expect(canonicalFontFamily("__Inter_Fallback_d65c78")).toBe("Inter");
  });
});

describe("formatPx", () => {
  it("formats numbers and auto", () => {
    expect(formatPx(16)).toBe("16px");
    expect(formatPx(1.23456)).toBe("1.23px");
    expect(formatPx(null)).toBe("auto");
  });
});

describe("numbers in exponent form", () => {
  it("reads lengths the browser writes with an exponent", () => {
    expect(parsePx("1e-06px")).toBeCloseTo(0.000001, 9);
    expect(parsePx("1.5E+2px")).toBe(150);
    expect(parsePx("+4px")).toBe(4);
    expect(parsePx("2.px")).toBe(2);
    expect(resolveLineHeight("1.5e0", 16)).toBe(24);
  });

  it("still refuses text that is not a length", () => {
    expect(parsePx("e5px")).toBeNull();
    expect(parsePx("1e")).toBeNull();
    expect(parsePx("12em")).toBeNull();
  });
});
