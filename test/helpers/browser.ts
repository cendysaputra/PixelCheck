import { existsSync } from "node:fs";
import { chromium } from "playwright";

/**
 * True when a Chromium build for Playwright is installed, so browser tests can run.
 * With PIXELCHECK_REQUIRE_BROWSER=1 (set in CI) a missing browser is an error, not a skip.
 */
export function hasChromium(): boolean {
  let found = false;
  if (process.env.PIXELCHECK_CHROMIUM) {
    found = existsSync(process.env.PIXELCHECK_CHROMIUM);
  } else {
    try {
      found = existsSync(chromium.executablePath());
    } catch {
      found = false;
    }
  }
  if (!found && process.env.PIXELCHECK_REQUIRE_BROWSER === "1") {
    throw new Error("PIXELCHECK_REQUIRE_BROWSER is set but Chromium is not installed.");
  }
  return found;
}

/**
 * True when Playwright's build of this engine is installed. With PIXELCHECK_REQUIRE_ENGINES=1 (set in
 * CI) a missing one is an error, not a skip.
 */
export async function hasEngine(name: "firefox" | "webkit"): Promise<boolean> {
  const playwright = await import("playwright");
  let found = false;
  try {
    found = existsSync(playwright[name].executablePath());
  } catch {
    found = false;
  }
  if (!found && process.env.PIXELCHECK_REQUIRE_ENGINES === "1") {
    throw new Error(`PIXELCHECK_REQUIRE_ENGINES is set but ${name} is not installed.`);
  }
  return found;
}
