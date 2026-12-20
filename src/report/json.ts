import type { CheckReport, RunReport } from "./types.js";

/** Image file paths */
export type ImageFiles = Record<string, Partial<Record<"design" | "page" | "diff" | "overlay", string>>>;

/** Version of the report.json layout; goes up when a field is renamed or removed, not when one is added */
export const JSON_REPORT_VERSION = 1;

/** JSON report */
export function toJson(run: RunReport, images: ImageFiles = {}): string {
  const checks = run.checks.map(({ images: _drop, ...check }: CheckReport) => ({
    ...check,
    images: images[check.name] ?? {},
  }));
  return JSON.stringify({ reportVersion: JSON_REPORT_VERSION, ...run, checks }, null, 2) + "\n";
}
