import type { CheckReport, RunReport } from "./types.js";

/** Image file paths */
export type ImageFiles = Record<string, Partial<Record<"design" | "page" | "diff" | "overlay", string>>>;

/** JSON report */
export function toJson(run: RunReport, images: ImageFiles = {}): string {
  const checks = run.checks.map(({ images: _drop, ...check }: CheckReport) => ({
    ...check,
    images: images[check.name] ?? {},
  }));
  return JSON.stringify({ ...run, checks }, null, 2) + "\n";
}
