import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { describe, expect, it } from "vitest";
import { capturePage } from "../../src/capture/page.js";
import { hasEngine } from "../helpers/browser.js";
import { FIXTURES } from "../helpers/fixtures.js";

const landing = pathToFileURL(join(FIXTURES, "site", "landing.html")).href;

for (const engine of ["firefox", "webkit"] as const) {
  describe.skipIf(!(await hasEngine(engine)))(`capturePage (${engine})`, () => {
    it("reads the page's elements and styles as in Chromium", async () => {
      const result = await capturePage(landing, { viewport: { width: 1280, height: 720 }, engine, hide: ["#cookie-banner"] });
      expect(result.title).toBe("PixelCheck demo landing");
      const h1 = result.elements.find((e) => e.tag === "h1");
      expect(h1?.text).toBe("Ship pages that match the design");
      expect(h1?.textStyle?.fontSize).toBe(56);
      expect(result.screenshot.length).toBeGreaterThan(1000);
    });

    it("opens a page as a phone", async () => {
      const result = await capturePage(landing, { viewport: { width: 390, height: 844 }, engine, mobile: true });
      expect(result.viewport.width).toBe(390);
      expect(result.elements.length).toBeGreaterThan(0);
    });
  });
}
