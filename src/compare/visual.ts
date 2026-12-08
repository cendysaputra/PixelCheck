import pixelmatch from "pixelmatch";
import { PNG } from "pngjs";
import { blend, cropTo, readPng, writePng } from "./image.js";

export interface VisualOptions {
  /** pixelmatch threshold, 0-1. */
  threshold?: number;
  /** Ignore anti-aliased pixels (text edges render differently in Figma and browsers). */
  ignoreAntialiasing?: boolean;
}

export interface VisualResult {
  width: number;
  height: number;
  diffPixels: number;
  diffPercent: number;
  /** Red-on-gray heatmap of the differing pixels. */
  diff: Buffer;
  /** Design and page mixed 50/50. */
  overlay: Buffer;
  /** Page screenshot cropped to the design size. */
  page: Buffer;
}

/**
 * Compare the Figma render with the page screenshot over the design's area.
 * The page is cropped (or padded) to the frame size, since the page is often taller.
 */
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
