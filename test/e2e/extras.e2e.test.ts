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

  it("reads an inline SVG as one element, without its shapes", async () => {
    const { elements } = await capture();
    const icons = elements.filter((e) => e.tag === "svg");
    expect(icons).toHaveLength(1);
    expect(icons[0]?.box).toMatchObject({ width: 48, height: 48 });
    expect(elements.some((e) => e.tag === "rect" || e.tag === "circle" || e.tag === "path")).toBe(false);
  });

  it("leaves out an off-canvas drawer parked beside the page", async () => {
    const { elements } = await capture();
    expect(elements.some((e) => e.tag === "nav")).toBe(false);
    expect(elements.some((e) => e.text === "Menu drawer")).toBe(false);
  });

  it("reads the placeholder of empty fields", async () => {
    const { elements } = await capture();
    expect(elements.find((e) => e.tag === "input")?.text).toBe("Your email");
    expect(elements.find((e) => e.tag === "textarea")?.text).toBe("Your message");
    // Compared in the placeholder's own colour, not the colour typed text would get
    expect(elements.find((e) => e.tag === "input")?.color).toEqual({ r: 156, g: 163, b: 175, a: 1 });
  });

  it("reads the chosen option of a select box", async () => {
    const { elements } = await capture();
    expect(elements.find((e) => e.tag === "select")?.text).toBe("Medium");
    expect(elements.some((e) => e.tag === "option")).toBe(false);
  });
});
