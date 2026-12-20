import { describe, expect, it } from "vitest";
import { blend, cropTo, readPng, solidPng, writePng } from "../../src/compare/image.js";
import { visualDiff, visualIssue } from "../../src/compare/visual.js";

describe("image helpers", () => {
  it("crops and pads with white", () => {
    const src = solidPng(4, 4, [0, 0, 0]);
    const cropped = cropTo(src, 2, 6);
    expect(cropped.width).toBe(2);
    expect(Array.from(cropped.data.subarray(0, 4))).toEqual([0, 0, 0, 255]);
    const lastRow = (5 * 2) * 4;
    expect(Array.from(cropped.data.subarray(lastRow, lastRow + 4))).toEqual([255, 255, 255, 255]);
  });

  it("shows transparent pixels on white in the overlay", () => {
    const clear = solidPng(1, 1, [0, 0, 0]);
    clear.data[3] = 0;
    const mixed = blend(clear, solidPng(1, 1, [255, 255, 255]));
    expect([...mixed.data]).toEqual([255, 255, 255, 255]);
  });

  it("blends two images", () => {
    const mixed = blend(solidPng(1, 1, [0, 0, 0]), solidPng(1, 1, [200, 100, 50]));
    expect(Array.from(mixed.data)).toEqual([100, 50, 25, 255]);
    expect(() => blend(solidPng(1, 1, [0, 0, 0]), solidPng(2, 1, [0, 0, 0]))).toThrow();
  });
});

describe("visualDiff", () => {
  it("reports no difference for identical images", () => {
    const img = writePng(solidPng(20, 10, [37, 99, 235]));
    const r = visualDiff(img, img);
    expect(r).toMatchObject({ width: 20, height: 10, diffPixels: 0, diffPercent: 0 });
  });

  it("measures a changed block and crops a taller page", () => {
    const design = solidPng(10, 10, [255, 255, 255]);
    const page = solidPng(10, 30, [255, 255, 255]);
    for (let y = 0; y < 5; y++) {
      for (let x = 0; x < 5; x++) {
        const i = (y * 10 + x) * 4;
        page.data[i] = 0;
        page.data[i + 1] = 0;
        page.data[i + 2] = 0;
      }
    }
    const r = visualDiff(writePng(design), writePng(page));
    expect(r.height).toBe(10);
    expect(r.diffPixels).toBe(25);
    expect(r.diffPercent).toBe(25);
    expect(readPng(r.diff).width).toBe(10);
    expect(readPng(r.page).height).toBe(10);
  });
});

describe("visualDiff masks", () => {
  it("leaves masked areas out of the diff and of the share", () => {
    const design = solidPng(10, 10, [255, 255, 255]);
    const page = solidPng(10, 10, [255, 255, 255]);
    // The page differs only in its left half, which is masked
    for (let y = 0; y < 10; y++) for (let x = 0; x < 5; x++) page.data.set([0, 0, 0, 255], (y * 10 + x) * 4);
    expect(visualDiff(writePng(design), writePng(page)).diffPercent).toBe(50);
    const masked = visualDiff(writePng(design), writePng(page), { masks: [{ x: 0, y: 0, width: 5, height: 10 }, { x: 2, y: 0, width: 3, height: 10 }] });
    expect(masked.diffPixels).toBe(0);
    expect(masked.diffPercent).toBe(0);
  });
});

describe("visualIssue", () => {
  const base = { width: 100, height: 50 };
  it("stays quiet within the limit", () => {
    expect(visualIssue({ ...base, diffPercent: 5 }, 5)).toBeNull();
  });
  it("warns above the limit and errors above twice the limit", () => {
    expect(visualIssue({ ...base, diffPercent: 7 }, 5)?.severity).toBe("warning");
    const err = visualIssue({ ...base, diffPercent: 12.5 }, 5);
    expect(err).toMatchObject({ kind: "visual", severity: "error", actual: "12.5%" });
    expect(err?.box).toEqual({ x: 0, y: 0, width: 100, height: 50 });
  });
});
