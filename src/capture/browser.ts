import type { Browser } from "playwright";
import { CaptureError } from "../errors.js";

export interface LaunchOptions {
  headless?: boolean;
  /** Path to a Chrome/Chromium binary, instead of the one Playwright downloads. */
  executablePath?: string;
}

/** Launch Chromium through Playwright, with a clear hint when the browser is not installed. */
export async function launchBrowser(options: LaunchOptions = {}): Promise<Browser> {
  let playwright: typeof import("playwright");
  try {
    playwright = await import("playwright");
  } catch {
    throw new CaptureError("Playwright is not installed.", "Run: npm install playwright");
  }
  try {
    return await playwright.chromium.launch({
      headless: options.headless ?? true,
      executablePath: options.executablePath || process.env.PIXELCHECK_CHROMIUM || undefined,
    });
  } catch (err) {
    const message = (err as Error).message ?? String(err);
    if (/Executable doesn't exist|browserType.launch/i.test(message)) {
      throw new CaptureError(
        "Chromium for Playwright is not installed.",
        "Run: npx playwright install chromium (or set PIXELCHECK_CHROMIUM to a Chrome binary).",
      );
    }
    throw new CaptureError(`Could not start the browser: ${message.split("\n")[0]}`);
  }
}
