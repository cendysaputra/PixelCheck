import type { PixelCheckConfig, Tolerances } from "./types.js";

export const DEFAULT_TOLERANCES: Tolerances = {
  color: { warn: 2, error: 5 },
  position: { warn: 2, error: 8 },
  size: { warn: 2, error: 8 },
  fontSize: { warn: 0, error: 2 },
  lineHeight: { warn: 1, error: 4 },
  letterSpacing: { warn: 0.25, error: 1 },
  spacing: { warn: 2, error: 6 },
  padding: { warn: 2, error: 6 },
  radius: { warn: 1, error: 4 },
};

export const DEFAULT_VIEWPORT_HEIGHT = 900;

export const CONFIG_FILE_NAMES = ["pixelcheck.config.json", ".pixelcheckrc.json"];

export function defaultConfig(): PixelCheckConfig {
  return {
    outDir: "pixelcheck-report",
    formats: ["html", "json"],
    failOn: "error",
    tolerances: structuredClone(DEFAULT_TOLERANCES),
    disabledRules: [],
    severity: {},
    visual: { enabled: true, threshold: 0.1, maxDiffPercent: 5 },
    cacheMinutes: 60,
    concurrency: 1,
    retries: 0,
    checks: [],
  };
}
