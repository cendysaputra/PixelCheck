import type { CheckReport, RunReport } from "./types.js";

/** Paths of image files written next to the report, keyed by check name. */
export type ImageFiles = Record<string, Partial<Record<"design" | "page" | "diff" | "overlay", string>>>;

/** Serialize a run without the raw image buffers; image file paths go in their place. */
export function toJson(run: RunReport, images: ImageFiles = {}): string {
  const checks = run.checks.map(({ images: _drop, ...check }: CheckReport) => ({
    ...check,
    images: images[check.name] ?? {},
  }));
  return JSON.stringify({ ...run, checks }, null, 2) + "\n";
}
