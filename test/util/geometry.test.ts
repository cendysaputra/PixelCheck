import { describe, expect, it } from "vitest";
import {
  area,
  center,
  centerDistance,
  contains,
  gapBetween,
  intersection,
  iou,
  roundRect,
  scale,
  translate,
  union,
} from "../../src/util/geometry.js";

const box = (x: number, y: number, width: number, height: number) => ({ x, y, width, height });

describe("geometry", () => {
  it("computes area and ignores negative sizes", () => {
    expect(area(box(0, 0, 10, 5))).toBe(50);
    expect(area(box(0, 0, -10, 5))).toBe(0);
  });

  it("intersects overlapping boxes and returns null otherwise", () => {
    expect(intersection(box(0, 0, 10, 10), box(5, 5, 10, 10))).toEqual(box(5, 5, 5, 5));
    expect(intersection(box(0, 0, 10, 10), box(10, 0, 10, 10))).toBeNull();
  });

  it("computes IoU", () => {
    expect(iou(box(0, 0, 10, 10), box(0, 0, 10, 10))).toBe(1);
    expect(iou(box(0, 0, 10, 10), box(5, 0, 10, 10))).toBeCloseTo(50 / 150);
    expect(iou(box(0, 0, 10, 10), box(20, 20, 5, 5))).toBe(0);
  });

  it("finds centers and their distance", () => {
    expect(center(box(0, 0, 10, 20))).toEqual({ x: 5, y: 10 });
    expect(centerDistance(box(0, 0, 10, 10), box(3, 4, 10, 10))).toBe(5);
  });

  it("checks containment with tolerance", () => {
    expect(contains(box(0, 0, 100, 100), box(10, 10, 20, 20))).toBe(true);
    expect(contains(box(0, 0, 100, 100), box(-1, 10, 20, 20))).toBe(false);
    expect(contains(box(0, 0, 100, 100), box(-1, 10, 20, 20), 2)).toBe(true);
  });

  it("translates, scales and rounds", () => {
    expect(translate(box(1, 2, 3, 4), 10, 20)).toEqual(box(11, 22, 3, 4));
    expect(scale(box(1, 2, 3, 4), 2)).toEqual(box(2, 4, 6, 8));
    expect(roundRect(box(1.234, 2.345, 3.456, 4.567))).toEqual(box(1.2, 2.3, 3.5, 4.6));
  });

  it("builds a union box", () => {
    expect(union([box(0, 0, 10, 10), box(20, 5, 5, 20)])).toEqual(box(0, 0, 25, 25));
    expect(union([])).toBeNull();
  });

  it("measures gaps on each axis in either order", () => {
    expect(gapBetween(box(0, 0, 10, 10), box(0, 24, 10, 10), "y")).toBe(14);
    expect(gapBetween(box(0, 24, 10, 10), box(0, 0, 10, 10), "y")).toBe(14);
    expect(gapBetween(box(0, 0, 10, 10), box(16, 0, 10, 10), "x")).toBe(6);
    expect(gapBetween(box(0, 0, 10, 10), box(5, 0, 10, 10), "x")).toBe(-5);
  });
});
