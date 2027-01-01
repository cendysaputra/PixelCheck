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
  /** Areas where most of the differing pixels are, largest first */
  regions: Array<{ x: number; y: number; width: number; height: number; pixels: number }>;
}

const DIFF_COLOR: [number, number, number] = [229, 62, 62];

/**
 * Where the differing pixels gather: the frame is cut into cells, cells with a fair share of
 * differing pixels are joined with their neighbours, and the biggest groups come back as boxes.
 */
export function diffRegions(
  diff: { data: Uint8Array | Buffer; width: number; height: number },
  options: { cell?: number; minShare?: number; max?: number } = {},
): VisualResult["regions"] {
  const cell = options.cell ?? 32;
  const cols = Math.ceil(diff.width / cell);
  const rows = Math.ceil(diff.height / cell);
  const counts = new Uint32Array(cols * rows);
  for (let y = 0; y < diff.height; y++) {
    for (let x = 0; x < diff.width; x++) {
      const i = (y * diff.width + x) * 4;
      if (diff.data[i] === DIFF_COLOR[0] && diff.data[i + 1] === DIFF_COLOR[1] && diff.data[i + 2] === DIFF_COLOR[2]) counts[Math.floor(y / cell) * cols + Math.floor(x / cell)]!++;
    }
  }
  const hot = (c: number) => counts[c]! >= (options.minShare ?? 0.05) * cell * cell;
  const seen = new Uint8Array(cols * rows);
  const regions: VisualResult["regions"] = [];
  for (let start = 0; start < counts.length; start++) {
    if (seen[start] || !hot(start)) continue;
    let [x0, y0, x1, y1, pixels] = [Infinity, Infinity, -Infinity, -Infinity, 0];
    const stack = [start];
    seen[start] = 1;
    while (stack.length) {
      const c = stack.pop()!;
      const cx = c % cols;
      const cy = Math.floor(c / cols);
      x0 = Math.min(x0, cx);
      y0 = Math.min(y0, cy);
      x1 = Math.max(x1, cx);
      y1 = Math.max(y1, cy);
      pixels += counts[c]!;
      for (const [nx, ny] of [[cx + 1, cy], [cx - 1, cy], [cx, cy + 1], [cx, cy - 1]] as const) {
        if (nx < 0 || ny < 0 || nx >= cols || ny >= rows) continue;
        const n = ny * cols + nx;
        if (!seen[n] && hot(n)) {
          seen[n] = 1;
          stack.push(n);
        }
      }
    }
    const x = x0 * cell;
    const y = y0 * cell;
    regions.push({ x, y, width: Math.min(diff.width, (x1 + 1) * cell) - x, height: Math.min(diff.height, (y1 + 1) * cell) - y, pixels });
  }
  return regions.sort((a, b) => b.pixels - a.pixels).slice(0, options.max ?? 5);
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
    diffColor: DIFF_COLOR,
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
    regions: diffPixels > 0 ? diffRegions(diff) : [],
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
