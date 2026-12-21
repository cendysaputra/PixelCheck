import type { Browser } from "playwright";
import { CaptureError } from "../errors.js";

export interface LaunchOptions {
  headless?: boolean;
  /** Custom Chrome path */
  executablePath?: string;
}

/**
 * Options for chromium.launch. Playwright's own SIGINT handler is off: it would close the browser and exit
 * the process at the first Ctrl+C, before PixelCheck can finish the running checks and write the report.
 */
export function browserLaunchOptions(options: LaunchOptions = {}, env: NodeJS.ProcessEnv = process.env) {
  return {
    headless: options.headless ?? true,
    executablePath: options.executablePath || env.PIXELCHECK_CHROMIUM || undefined,
    handleSIGINT: false,
  };
}

/** Launch Chromium */
export async function launchBrowser(options: LaunchOptions = {}): Promise<Browser> {
  let playwright: typeof import("playwright");
  try {
    playwright = await import("playwright");
  } catch {
    throw new CaptureError("Playwright is not installed.", "Run: npm install playwright");
  }
  try {
    return await playwright.chromium.launch(browserLaunchOptions(options));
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
