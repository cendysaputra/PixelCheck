import { describe, expect, it } from "vitest";
import { browserLaunchOptions } from "../../src/capture/browser.js";

describe("browserLaunchOptions", () => {
  it("leaves Ctrl+C to PixelCheck so the report is still written", () => {
    expect(browserLaunchOptions({}, {}).handleSIGINT).toBe(false);
  });

  it("is headless by default and can show the browser", () => {
    expect(browserLaunchOptions({}, {}).headless).toBe(true);
    expect(browserLaunchOptions({ headless: false }, {}).headless).toBe(false);
  });

  it("uses the given Chrome, then PIXELCHECK_CHROMIUM", () => {
    expect(browserLaunchOptions({ executablePath: "/a/chrome" }, { PIXELCHECK_CHROMIUM: "/b" }).executablePath).toBe("/a/chrome");
    expect(browserLaunchOptions({}, { PIXELCHECK_CHROMIUM: "/b" }).executablePath).toBe("/b");
    expect(browserLaunchOptions({}, {}).executablePath).toBeUndefined();
  });

  it("keeps a Chrome path away from Firefox and WebKit", () => {
    expect(browserLaunchOptions({ browser: "webkit" }, { PIXELCHECK_CHROMIUM: "/b" }).executablePath).toBeUndefined();
    expect(browserLaunchOptions({ browser: "firefox", executablePath: "/a/chrome" }, {}).executablePath).toBeUndefined();
  });
});
