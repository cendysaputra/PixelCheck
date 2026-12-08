/**
 * PixelCheck: compare a live web page with its Figma design.
 *
 *   import { compare } from "pixelcheck";
 *   const run = await compare({ checks: [{ name: "home", url: "http://localhost:3000", figma: FRAME_LINK }] },
 *                             { token: process.env.FIGMA_TOKEN });
 *   console.log(run.totals);
 */
import { mergeConfig } from "./config/merge.js";
import type { UserConfig } from "./config/types.js";
import { assertValidConfig } from "./config/validate.js";
import type { RunReport } from "./report/types.js";
import { type RunOptions, runAll } from "./run/run.js";

/** Run checks from a plain config object, filling in defaults. Writes no files. */
export async function compare(config: UserConfig, options: RunOptions = {}): Promise<RunReport> {
  const full = mergeConfig(config);
  assertValidConfig(full);
  return runAll(full, options);
}

export * from "./capture/index.js";
export * from "./compare/index.js";
export * from "./config/index.js";
export * from "./errors.js";
export * from "./figma/index.js";
export * from "./match/index.js";
export * from "./report/index.js";
export * from "./run/index.js";
export type * from "./types.js";
