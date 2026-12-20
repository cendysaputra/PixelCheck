import pixelmatch from "pixelmatch";
import { PNG } from "pngjs";
import { blend, cropTo, readPng, writePng } from "./image.js";

export interface VisualOptions {
  /** Pixelmatch threshold */
  threshold?: number;
  /** Ignore anti-aliasing */
  ignoreAntialiasing?: boolean;
  /** Areas left out of the diff (ignored elements), in page pixels */
  masks?: Array<{ x: number; y: number; width: number; height: number }>;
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
  // Paint masked areas the same grey in both images, so they never count as different
  for (const m of options.masks ?? []) {
    fillRect(design, m);
    fillRect(page, m);
  }
  const diff = new PNG({ width, height });
  const diffPixels = pixelmatch(design.data, page.data, diff.data, width, height, {
    threshold: options.threshold ?? 0.1,
    includeAA: !(options.ignoreAntialiasing ?? true),
    alpha: 0.2,
    diffColor: [229, 62, 62],
  });
  const total = width * height - Math.min(width * height, countMasked(width, height, options.masks ?? []));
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

/** Paint a rectangle grey */
function fillRect(png: PNG, r: { x: number; y: number; width: number; height: number }): void {
  const x0 = Math.max(0, Math.floor(r.x));
  const y0 = Math.max(0, Math.floor(r.y));
  const x1 = Math.min(png.width, Math.ceil(r.x + r.width));
  const y1 = Math.min(png.height, Math.ceil(r.y + r.height));
  for (let y = y0; y < y1; y++) {
    for (let x = x0; x < x1; x++) {
      const i = (y * png.width + x) * 4;
      png.data[i] = png.data[i + 1] = png.data[i + 2] = 200;
      png.data[i + 3] = 255;
    }
  }
}

/** Pixels covered by the masks, overlaps counted once */
function countMasked(width: number, height: number, masks: NonNullable<VisualOptions["masks"]>): number {
  if (masks.length === 0) return 0;
  const seen = new Uint8Array(width * height);
  let n = 0;
  for (const r of masks) {
    for (let y = Math.max(0, Math.floor(r.y)); y < Math.min(height, Math.ceil(r.y + r.height)); y++) {
      for (let x = Math.max(0, Math.floor(r.x)); x < Math.min(width, Math.ceil(r.x + r.width)); x++) {
        if (!seen[y * width + x]) {
          seen[y * width + x] = 1;
          n++;
        }
      }
    }
  }
  return n;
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
