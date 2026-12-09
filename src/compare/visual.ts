import pixelmatch from "pixelmatch";
import { PNG } from "pngjs";
import { blend, cropTo, readPng, writePng } from "./image.js";

export interface VisualOptions {
  /** Pixelmatch threshold */
  threshold?: number;
  /** Ignore anti-aliasing */
  ignoreAntialiasing?: boolean;
}

export interface VisualResult {
  width: number;
  height: number;
  diffPixels: number;
  diffPercent: number;
  /** Diff heatmap */
  diff: Buffer;
  /** Half-half overlay */
  overlay: Buffer;
  /** Cropped page screenshot */
  page: Buffer;
}

/** Pixel diff */
export function visualDiff(designPng: Buffer, pagePng: Buffer, options: VisualOptions = {}): VisualResult {
  const design = readPng(designPng);
  const width = design.width;
  const height = design.height;
  const page = cropTo(readPng(pagePng), width, height);
  const diff = new PNG({ width, height });
  const diffPixels = pixelmatch(design.data, page.data, diff.data, width, height, {
    threshold: options.threshold ?? 0.1,
    includeAA: !(options.ignoreAntialiasing ?? true),
    alpha: 0.2,
    diffColor: [229, 62, 62],
  });
  const total = width * height;
  return {
    width,
    height,
    diffPixels,
    diffPercent: total === 0 ? 0 : Math.round((diffPixels / total) * 10000) / 100,
    diff: writePng(diff),
    overlay: writePng(blend(design, page)),
    page: writePng(page),
  };
}

/** Visual diff issue */
export function visualIssue(result: Pick<VisualResult, "diffPercent" | "width" | "height">, maxDiffPercent: number) {
  const p = result.diffPercent;
  if (p <= maxDiffPercent) return null;
  return {
    kind: "visual" as const,
    severity: p > maxDiffPercent * 2 ? ("error" as const) : ("warning" as const),
    message: `${p}% of the frame differs from the design (limit ${maxDiffPercent}%).`,
    expected: `≤ ${maxDiffPercent}%`,
    actual: `${p}%`,
    delta: p,
    box: { x: 0, y: 0, width: result.width, height: result.height },
  };
}
