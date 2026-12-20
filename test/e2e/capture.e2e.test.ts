import { pathToFileURL } from "node:url";
import { join } from "node:path";
import { PNG } from "pngjs";
import { describe, expect, it } from "vitest";
import { capturePage } from "../../src/capture/page.js";
import { hasChromium } from "../helpers/browser.js";
import { FIXTURES } from "../helpers/fixtures.js";

const landing = pathToFileURL(join(FIXTURES, "site", "landing.html")).href;
const inline = pathToFileURL(join(FIXTURES, "site", "inline.html")).href;

describe.skipIf(!hasChromium())("capturePage (Chromium)", () => {
  it("collects visible elements with styles and a screenshot", async () => {
    const result = await capturePage(landing, { viewport: { width: 1280, height: 720 }, hide: ["#cookie-banner"] });
    expect(result.title).toBe("PixelCheck demo landing");

    const png = PNG.sync.read(result.screenshot);
    expect(png.width).toBe(1280);

    const h1 = result.elements.find((e) => e.tag === "h1");
    expect(h1?.text).toBe("Ship pages that match the design");
    expect(h1?.box).toMatchObject({ x: 64, y: 152, width: 760 });
    expect(h1?.textStyle).toMatchObject({ fontSize: 56, lineHeight: 64, fontWeight: 700, letterSpacing: 0 });
    expect(h1?.figmaHint).toBe("Hero Title");

    const cta = result.elements.find((e) => e.text === "Get started");
    expect(cta?.background).toEqual({ r: 37, g: 99, b: 235, a: 1 });
    expect(cta?.borderRadius).toBe(6);
    expect(cta?.textStyle?.textTransform).toBe("uppercase");
    expect(cta?.padding).toEqual({ top: 14, right: 24, bottom: 14, left: 24 });

    const nav = result.elements.find((e) => e.tag === "nav");
    expect(nav?.gap).toBe(32);
    // Only border-bottom is set; it still counts as the nav's stroke.
    expect(nav?.borderWidth).toBe(1);
    expect(nav?.borderColor).toEqual({ r: 229, g: 231, b: 235, a: 1 });

    expect(result.elements.find((e) => e.text === "We use cookies.")).toBeUndefined();
  });

  it("keeps links inside a sentence and reads oklch colors", async () => {
    const result = await capturePage(inline, { viewport: { width: 1280, height: 720 } });
    const note = result.elements.find((e) => e.tag === "p");
    expect(note?.text).toBe("Read our privacy policy for all details.");
    expect(note?.textBox?.width).toBeGreaterThan(200);
    expect(note?.color).toBeDefined();
    expect(result.elements.find((e) => e.tag === "a")?.text).toBe("privacy policy");
    // No own text, so the wrapper still leaves the text to its child
    const wrap = result.elements.find((e) => e.tag === "div" && e.selector.endsWith("div:nth-of-type(1)"));
    expect(wrap).toBeDefined();
    expect(wrap?.text).toBeUndefined();
    expect(result.elements.find((e) => e.text === "Only child text")?.tag).toBe("span");
    const badge = result.elements.find((e) => e.text === "New");
    expect(badge?.background?.a).toBe(1);
    expect(badge?.background?.b).toBeGreaterThan(200);
  });

  it("measures relative to a root element and skips ignored ones", async () => {
    const result = await capturePage(landing, {
      viewport: { width: 1280, height: 720 },
      root: ".copy",
      ignore: ["nav"],
    });
    expect(result.rootBox).toMatchObject({ x: 64, y: 240, width: 600 });
    expect(result.elements[0]?.box).toMatchObject({ x: 0, y: 0 });
    expect(result.elements.some((e) => e.tag === "nav")).toBe(false);
    // The ignored nav is outside the root, so its box lies above it
    expect(result.ignoredBoxes?.length).toBe(1);
    expect(result.ignoredBoxes?.[0]?.y).toBeLessThan(0);
    expect(PNG.sync.read(result.screenshot).width).toBe(600);
  });

  it("turns config selectors into data-figma hints", async () => {
    const result = await capturePage(landing, {
      viewport: { width: 1280, height: 720 },
      selectors: { "Hero Copy": ".copy", Ghost: ".does-not-exist" },
    });
    expect(result.elements.find((e) => e.tag === "p")?.figmaHint).toBe("Hero Copy");
  });

  it("fails clearly for a missing root", async () => {
    await expect(capturePage(landing, { viewport: { width: 1280, height: 720 }, root: "#nope" })).rejects.toThrow(
      /matched nothing visible/,
    );
  });
});
