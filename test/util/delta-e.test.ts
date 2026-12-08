import { describe, expect, it } from "vitest";
import { colorDistance, deltaE2000, rgbToLab } from "../../src/util/delta-e.js";

describe("rgbToLab", () => {
  it("maps white and black to the ends of L*", () => {
    const white = rgbToLab({ r: 255, g: 255, b: 255, a: 1 });
    const black = rgbToLab({ r: 0, g: 0, b: 0, a: 1 });
    expect(white.l).toBeCloseTo(100, 1);
    expect(black.l).toBeCloseTo(0, 1);
    expect(Math.abs(white.a)).toBeLessThan(0.01);
  });

  it("matches a known reference for pure red", () => {
    const red = rgbToLab({ r: 255, g: 0, b: 0, a: 1 });
    expect(red.l).toBeCloseTo(53.24, 1);
    expect(red.a).toBeCloseTo(80.09, 0);
    expect(red.b).toBeCloseTo(67.2, 0);
  });
});

describe("deltaE2000", () => {
  // Reference pairs from Sharma, Wu & Dalal (2005).
  const pairs: Array<[[number, number, number], [number, number, number], number]> = [
    [[50, 2.6772, -79.7751], [50, 0, -82.7485], 2.0425],
    [[50, 3.1571, -77.2803], [50, 0, -82.7485], 2.8615],
    [[50, -1.3802, -84.2814], [50, 0, -82.7485], 1.0],
    [[50, 2.5, 0], [50, 0, -2.5], 4.3065],
    [[60.2574, -34.0099, 36.2677], [60.4626, -34.1751, 39.4387], 1.2644],
    [[22.7233, 20.0904, -46.694], [23.0331, 14.973, -42.5619], 2.0373],
  ];

  it.each(pairs)("matches the published value for %j vs %j", (p1, p2, expected) => {
    const v = deltaE2000({ l: p1[0], a: p1[1], b: p1[2] }, { l: p2[0], a: p2[1], b: p2[2] });
    expect(v).toBeCloseTo(expected, 3);
  });

  it("is zero for identical colors", () => {
    expect(deltaE2000({ l: 40, a: 10, b: -5 }, { l: 40, a: 10, b: -5 })).toBe(0);
  });
});

describe("colorDistance", () => {
  it("rates near-identical brand grays as a small difference", () => {
    const d = colorDistance({ r: 31, g: 41, b: 55, a: 1 }, { r: 30, g: 41, b: 59, a: 1 });
    expect(d).toBeGreaterThan(0.5);
    expect(d).toBeLessThan(3);
  });

  it("rates black vs white as a huge difference", () => {
    expect(colorDistance({ r: 0, g: 0, b: 0, a: 1 }, { r: 255, g: 255, b: 255, a: 1 })).toBeGreaterThan(90);
  });
});
