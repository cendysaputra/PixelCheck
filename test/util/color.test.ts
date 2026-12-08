import { describe, expect, it } from "vitest";
import { flatten, fromFigmaColor, isTransparent, parseColor, toHex } from "../../src/util/color.js";

describe("parseColor", () => {
  it("parses 6 and 3 digit hex", () => {
    expect(parseColor("#1f2937")).toEqual({ r: 31, g: 41, b: 55, a: 1 });
    expect(parseColor("#fff")).toEqual({ r: 255, g: 255, b: 255, a: 1 });
  });

  it("parses hex with alpha", () => {
    expect(parseColor("#00000080")?.a).toBeCloseTo(0.502, 2);
    expect(parseColor("#f008")?.a).toBeCloseTo(0.533, 2);
  });

  it("parses rgb and rgba in both syntaxes", () => {
    expect(parseColor("rgb(10, 20, 30)")).toEqual({ r: 10, g: 20, b: 30, a: 1 });
    expect(parseColor("rgba(10, 20, 30, 0.5)")).toEqual({ r: 10, g: 20, b: 30, a: 0.5 });
    expect(parseColor("rgb(10 20 30 / 50%)")).toEqual({ r: 10, g: 20, b: 30, a: 0.5 });
  });

  it("parses hsl", () => {
    expect(parseColor("hsl(0, 100%, 50%)")).toEqual({ r: 255, g: 0, b: 0, a: 1 });
    expect(parseColor("hsla(120, 100%, 25%, 0.4)")).toEqual({ r: 0, g: 128, b: 0, a: 0.4 });
  });

  it("handles names and transparent", () => {
    expect(parseColor("White")).toEqual({ r: 255, g: 255, b: 255, a: 1 });
    expect(parseColor("transparent")?.a).toBe(0);
  });

  it("returns null for junk", () => {
    expect(parseColor("")).toBeNull();
    expect(parseColor("#12")).toBeNull();
    expect(parseColor("var(--brand)")).toBeNull();
    expect(parseColor("rgb(1,2)")).toBeNull();
  });
});

describe("toHex", () => {
  it("formats opaque and translucent colors", () => {
    expect(toHex({ r: 31, g: 41, b: 55, a: 1 })).toBe("#1f2937");
    expect(toHex({ r: 0, g: 0, b: 0, a: 0.5 })).toBe("#00000080");
  });
});

describe("flatten", () => {
  it("composites over white by default", () => {
    expect(flatten({ r: 0, g: 0, b: 0, a: 0.5 })).toEqual({ r: 127.5, g: 127.5, b: 127.5, a: 1 });
  });
});

describe("fromFigmaColor", () => {
  it("scales channels and applies opacity", () => {
    expect(fromFigmaColor({ r: 1, g: 0.5, b: 0, a: 1 }, 0.5)).toEqual({ r: 255, g: 128, b: 0, a: 0.5 });
  });
});

describe("isTransparent", () => {
  it("treats undefined and zero alpha as transparent", () => {
    expect(isTransparent(undefined)).toBe(true);
    expect(isTransparent({ r: 1, g: 1, b: 1, a: 0 })).toBe(true);
    expect(isTransparent({ r: 1, g: 1, b: 1, a: 1 })).toBe(false);
  });
});
