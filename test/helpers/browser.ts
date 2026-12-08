import { existsSync } from "node:fs";
import { chromium } from "playwright";

/** True when a Chromium build for Playwright is installed, so browser tests can run. */
export function hasChromium(): boolean {
  if (process.env.PIXELCHECK_CHROMIUM) return existsSync(process.env.PIXELCHECK_CHROMIUM);
  try {
    return existsSync(chromium.executablePath());
  } catch {
    return false;
  }
}
