import { describe, expect, it } from "vitest";
import { parseColor } from "../../src/util/color.js";

function near(input: string, expected: [number, number, number, number?]) {
  const c = parseColor(input);
  expect(c, input).not.toBeNull();
  if (!c) return;
  expect(Math.abs(c.r - expected[0]), `${input} r=${c.r}`).toBeLessThanOrEqual(1);
  expect(Math.abs(c.g - expected[1]), `${input} g=${c.g}`).toBeLessThanOrEqual(1);
  expect(Math.abs(c.b - expected[2]), `${input} b=${c.b}`).toBeLessThanOrEqual(1);
  expect(c.a).toBeCloseTo(expected[3] ?? 1, 3);
}

describe("parseColor modern spaces", () => {
  it("reads oklab and oklch", () => {
    near("oklab(1 0 0)", [255, 255, 255]);
    near("oklab(0 0 0)", [0, 0, 0]);
    near("oklab(0.627955 0.224863 0.125846)", [255, 0, 0]);
    near("oklch(0.627955 0.257683 29.2339)", [255, 0, 0]);
    near("oklch(62.7955% 0.257683 29.2339 / 0.5)", [255, 0, 0, 0.5]);
    near("oklch(0.452014 0.313214 264.052)", [0, 0, 255]);
    near("oklch(1 none none)", [255, 255, 255]);
  });

  it("reads lab and lch (D50)", () => {
    near("lab(100 0 0)", [255, 255, 255]);
    near("lab(54.29% 80.82 69.88)", [255, 0, 0]);
    near("lch(54.29 106.84 40.85)", [255, 0, 0]);
  });

  it("reads color() in srgb, srgb-linear and display-p3", () => {
    near("color(srgb 1 0 0)", [255, 0, 0]);
    near("color(srgb 0.2 0.4 0.6 / 50%)", [51, 102, 153, 0.5]);
    near("color(srgb-linear 1 1 1)", [255, 255, 255]);
    near("color(display-p3 1 1 1)", [255, 255, 255]);
    near("color(display-p3 0.5 0.5 0.5)", [128, 128, 128]);
  });

  it("rejects unknown spaces and broken input", () => {
    expect(parseColor("color(cmyk 1 0 0)")).toBeNull();
    expect(parseColor("oklch(foo bar baz)")).toBeNull();
    expect(parseColor("color(srgb 1 0)")).toBeNull();
  });
});

describe("parseColor color() in the other CSS colour spaces", () => {
  it("reads a98-rgb, prophoto-rgb and rec2020", () => {
    for (const space of ["a98-rgb", "prophoto-rgb", "rec2020"]) near(`color(${space} 1 1 1)`, [255, 255, 255]);
    near("color(a98-rgb 0.5 0.5 0.5)", [129, 129, 129]);
    near("color(prophoto-rgb 0.5 0.5 0.5)", [146, 146, 146]);
    near("color(rec2020 0.5 0.5 0.5)", [139, 139, 139]);
    near("color(rec2020 0 0 0 / 50%)", [0, 0, 0, 0.5]);
  });

  it("reads xyz, xyz-d65 and xyz-d50", () => {
    near("color(xyz 0.9505 1 1.089)", [255, 255, 255]);
    near("color(xyz-d65 0.9505 1 1.089)", [255, 255, 255]);
    near("color(xyz-d50 0.9642 1 0.8251)", [255, 255, 255]);
    near("color(xyz-d65 0 0 0)", [0, 0, 0]);
  });

  it("clips colours outside sRGB", () => {
    near("color(a98-rgb 1 0 0)", [255, 0, 0]);
  });

  it("still refuses a colour space it does not know", () => {
    expect(parseColor("color(--brand 1 0 0)")).toBeNull();
  });
});
