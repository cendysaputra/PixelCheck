import { existsSync, readFileSync } from "node:fs";
import { dirname, isAbsolute, join, normalize, sep } from "node:path";
import { ConfigError } from "../errors.js";
import type { Severity } from "../types.js";
import { JSON_REPORT_VERSION } from "./json.js";
import { buildRunReport } from "./totals.js";
import type { CheckImages, CheckReport, RunReport } from "./types.js";

const IMAGE_KEYS = ["design", "page", "diff", "overlay"] as const;

/**
 * Read a report.json back, with the screenshots it points at loaded from the files next to it.
 * Image paths may only point inside the report's own folder.
 */
export function readJsonReport(path: string): RunReport {
  let json: Record<string, unknown>;
  try {
    json = JSON.parse(readFileSync(path, "utf8").replace(/^\uFEFF/, "")) as Record<string, unknown>;
  } catch (err) {
    throw new ConfigError(`Cannot read ${path} as JSON: ${(err as Error).message}`);
  }
  if (!json || typeof json !== "object" || !Array.isArray(json.checks) || (json.tool as { name?: unknown } | undefined)?.name !== "pixelcheck") {
    throw new ConfigError(`${path} is not a PixelCheck report.json.`);
  }
  if (typeof json.reportVersion === "number" && json.reportVersion > JSON_REPORT_VERSION) {
    throw new ConfigError(`${path} was written by a newer PixelCheck (report version ${json.reportVersion}).`, "Update pixelcheck to read it.");
  }
  const dir = dirname(path);
  const checks = (json.checks as Array<CheckReport & { images?: Record<string, unknown> }>).map((check) => {
    const files: Record<string, unknown> = check.images ?? {};
    const images: Partial<CheckImages> = {};
    for (const key of IMAGE_KEYS) {
      const rel = files[key];
      if (typeof rel !== "string" || !rel || isAbsolute(rel)) continue;
      const full = normalize(join(dir, rel));
      if (!full.startsWith(normalize(dir) + sep) || !existsSync(full)) continue;
      images[key] = readFileSync(full);
    }
    return { ...check, images: images.page ? (images as CheckImages) : undefined };
  });
  return { ...(json as unknown as RunReport), checks };
}

/** One run from several (shards of a CI job, or runs per site): totals recounted, failOn from the first unless given */
export function mergeReports(runs: RunReport[], failOn?: Severity | "never"): RunReport {
  if (runs.length === 0) throw new ConfigError("No reports to merge.");
  // --fail-on for the merged run replaces the checks' own levels too
  const checks = runs.flatMap((r) => r.checks).map((c) => (failOn && c.failOn ? { ...c, failOn: undefined } : c));
  const level = failOn ?? runs[0]!.failOn;
  const merged = buildRunReport(checks, level, runs[0]!.tool.version);
  const durations = runs.map((r) => r.durationMs).filter((d): d is number => typeof d === "number");
  return durations.length ? { ...merged, durationMs: durations.reduce((a, b) => Math.max(a, b), 0) } : merged;
}
