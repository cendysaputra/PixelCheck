import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { describe, expect, it } from "vitest";
import { capturePage } from "../../src/capture/page.js";
import { hasChromium } from "../helpers/browser.js";
import { FIXTURES } from "../helpers/fixtures.js";

const extras = pathToFileURL(join(FIXTURES, "site", "extras.html")).href;

describe.skipIf(!hasChromium())("capturePage extras (Chromium)", () => {
  const capture = () => capturePage(extras, { viewport: { width: 800, height: 600 } });

  it("leaves out text that only screen readers get", async () => {
    const { elements } = await capture();
    expect(elements.find((e) => e.tag === "h1")?.text).toBe("Shop");
    expect(elements.some((e) => e.text === "Skip to content")).toBe(false);
    expect(elements.some((e) => e.text === "Hidden label")).toBe(false);
  });
});
