import type { Browser } from "playwright";
import { CaptureError } from "../errors.js";

/** Browser engines Playwright can drive: Chrome and Edge, Firefox, and Safari's WebKit */
export const BROWSER_NAMES = ["chromium", "firefox", "webkit"] as const;
export type BrowserName = (typeof BROWSER_NAMES)[number];

export interface LaunchOptions {
  headless?: boolean;
  /** Custom Chrome path (Chromium only) */
  executablePath?: string;
  /** Engine to start; Chromium by default */
  browser?: BrowserName;
}

/**
 * Options for chromium.launch. Playwright's own SIGINT handler is off: it would close the browser and exit
 * the process at the first Ctrl+C, before PixelCheck can finish the running checks and write the report.
 */
export function browserLaunchOptions(options: LaunchOptions = {}, env: NodeJS.ProcessEnv = process.env) {
  const chromium = (options.browser ?? "chromium") === "chromium";
  return {
    headless: options.headless ?? true,
    // PIXELCHECK_CHROMIUM names a Chrome binary; it means nothing to Firefox or WebKit
    executablePath: chromium ? options.executablePath || env.PIXELCHECK_CHROMIUM || undefined : undefined,
    handleSIGINT: false,
  };
}

/** Launch the browser (Chromium unless options.browser says otherwise) */
export async function launchBrowser(options: LaunchOptions = {}): Promise<Browser> {
  const name = options.browser ?? "chromium";
  const label = name === "chromium" ? "Chromium" : name === "firefox" ? "Firefox" : "WebKit";
  let playwright: typeof import("playwright");
  try {
    playwright = await import("playwright");
  } catch {
    throw new CaptureError("Playwright is not installed.", "Run: npm install playwright");
  }
  try {
    return await playwright[name].launch(browserLaunchOptions(options));
  } catch (err) {
    const message = (err as Error).message ?? String(err);
    if (/Executable doesn't exist|browserType.launch/i.test(message)) {
      throw new CaptureError(
        `${label} for Playwright is not installed.`,
        name === "chromium"
          ? "Run: npx playwright install chromium (or set PIXELCHECK_CHROMIUM to a Chrome binary)."
          : `Run: npx playwright install ${name}${process.platform === "linux" ? ` (and npx playwright install-deps ${name} for its system libraries)` : ""}.`,
      );
    }
    throw new CaptureError(`Could not start the browser: ${message.split("\n")[0]}`);
  }
}
