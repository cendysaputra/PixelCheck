import { readFileSync } from "node:fs";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { capturePage } from "../../src/capture/page.js";
import { compareDesign } from "../../src/compare/engine.js";
import { mergeConfig } from "../../src/config/merge.js";
import { sidewaysScroll } from "../../src/run/check.js";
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

  it("pairs a Figma icon with the inline SVG and compares its size", async () => {
    const { elements } = await capture();
    const svg = elements.find((e) => e.tag === "svg")!;
    const frame = { id: "0:1", name: "Extras", type: "frame" as const, box: { x: 0, y: 0, width: 800, height: 600 }, parentId: null, depth: 0, visible: true };
    // The design's icon is 56px where the page draws 48px
    const icon = { id: "1:1", name: "Icon/Logo", type: "instance" as const, box: { ...svg.box, width: 56, height: 56 }, parentId: "0:1", depth: 1, visible: true };
    const { matches, issues } = compareDesign({ design: [frame, icon], elements, config: mergeConfig({}) });
    expect(matches.find((m) => m.design.id === "1:1")?.element.tag).toBe("svg");
    expect(issues.filter((i) => i.designNodeId === "1:1").map((i) => i.kind)).toEqual(["size", "size"]);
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

  it("reads text inside the open shadow root of a web component", async () => {
    const { elements } = await capture();
    const title = elements.find((e) => e.text === "Shadow title");
    expect(title?.tag).toBe("h2");
    expect(title?.color).toEqual({ r: 220, g: 38, b: 38, a: 1 });
    expect(title?.selector).toBe("body > product-card > h2");
  });

  it("marks an image that failed to load", async () => {
    const { elements } = await capture();
    expect(elements.find((e) => e.tag === "img")?.brokenImage).toBe(true);
  });

  it("presents itself as a phone with the mobile option", async () => {
    const result = await capturePage(extras, { viewport: { width: 390, height: 844 }, mobile: true });
    expect(result.viewport.width).toBe(390);
    expect(result.title).toBe("Capture extras fixture");
    expect(result.elements.some((e) => e.text === "Phone with touch")).toBe(true);
    const desktop = await capture();
    expect(desktop.elements.some((e) => e.text === "Desktop with mouse")).toBe(true);
  });

  it("clicks the given selectors before capture and skips ones that are missing", async () => {
    const result = await capturePage(extras, { viewport: { width: 800, height: 600 }, click: ["#no-such-button", "#open-tab"] });
    expect(result.elements.some((e) => e.text === "Tab content")).toBe(true);
    expect(result.failedClicks).toEqual(["#no-such-button"]);
    const untouched = await capture();
    expect(untouched.elements.some((e) => e.text === "Tab content")).toBe(false);
  });

  it("collects JavaScript errors the page throws while loading", async () => {
    const { pageErrors } = await capture();
    expect(pageErrors).toEqual(["fixture error for the capture test"]);
  });

  it("takes removed elements out of the layout, while hidden ones keep their space", async () => {
    const plain = await capture();
    const hidden = await capturePage(extras, { viewport: { width: 800, height: 600 }, hide: [".notice"] });
    const removed = await capturePage(extras, { viewport: { width: 800, height: 600 }, remove: [".notice"] });
    const top = (r: typeof plain) => r.elements.find((e) => e.tag === "h1")?.box.y ?? NaN;
    expect(plain.elements.some((e) => e.text === "Free shipping this week")).toBe(true);
    for (const r of [hidden, removed]) expect(r.elements.some((e) => e.text === "Free shipping this week")).toBe(false);
    expect(top(hidden)).toBe(top(plain));
    expect(top(removed)).toBe(top(plain) - 40);
  });

  it("opens the page in light mode unless colorScheme asks for dark", async () => {
    const color = (r: Awaited<ReturnType<typeof capture>>) => r.elements.find((e) => e.text === "Theme text")?.color;
    expect(color(await capture())).toEqual({ r: 17, g: 17, b: 17, a: 1 });
    const dark = await capturePage(extras, { viewport: { width: 800, height: 600 }, colorScheme: "dark" });
    expect(color(dark)).toEqual({ r: 250, g: 250, b: 250, a: 1 });
  });

  it("gives the page the browser language set with locale", async () => {
    const result = await capturePage(extras, { viewport: { width: 800, height: 600 }, locale: "id-ID" });
    expect(result.elements.some((e) => e.text === "Language id-ID")).toBe(true);
  });

  it("gives back the room the WordPress admin bar keeps when it is removed", async () => {
    const top = (r: Awaited<ReturnType<typeof capture>>) => r.elements.find((e) => e.tag === "h1")?.box.y ?? NaN;
    const plain = await capture();
    const removed = await capturePage(extras, { viewport: { width: 800, height: 600 }, remove: ["#wpadminbar"] });
    expect(plain.elements.some((e) => e.text === "Howdy, admin")).toBe(true);
    expect(removed.elements.some((e) => e.text === "Howdy, admin")).toBe(false);
    expect(top(removed)).toBe(top(plain) - 32);
  });

  it("names web fonts whose files did not load", async () => {
    const { fontErrors } = await capture();
    expect(fontErrors).toEqual(["Brand Display"]);
  });

  it("makes selectors long enough to name one element", async () => {
    const { elements } = await capture();
    const one = elements.find((e) => e.text === "Deep one")?.selector;
    const two = elements.find((e) => e.text === "Deep two")?.selector;
    expect(one).toBeDefined();
    expect(one).not.toBe(two);
    // The five closest levels are the same for both; the path has to reach the sections
    expect(one).toMatch(/section(:nth-of-type\(\d+\))? > div/);
  });

  it("gives the page the time zone set with timezone", async () => {
    const result = await capturePage(extras, { viewport: { width: 800, height: 600 }, timezone: "Asia/Jakarta" });
    expect(result.elements.some((e) => e.text === "Zone Asia/Jakarta")).toBe(true);
  });

  it("reads the border width of each side", async () => {
    const box = (await capture()).elements.find((e) => e.text === "Bordered box");
    expect(box?.borderSides).toEqual({ top: 0, right: 0, bottom: 3, left: 1 });
    expect(box?.padding).toEqual({ top: 10, right: 10, bottom: 10, left: 10 });
  });

  it("notes the picture size of an image that object-fit: fill stretches", async () => {
    const { elements } = await capture();
    const imgs = elements.filter((e) => e.tag === "img" && !e.brokenImage);
    expect(imgs).toHaveLength(2);
    // The one with object-fit: cover is drawn to its shape without stretching
    const stretched = imgs.filter((e) => e.stretchedFrom);
    expect(stretched).toHaveLength(1);
    expect(stretched[0]?.stretchedFrom).toEqual({ width: 40, height: 40 });
    expect(stretched[0]?.box.width).toBe(160);
    // Every loaded image knows its picture size and fit
    expect(imgs.map((e) => e.picture?.fit).sort()).toEqual(["cover", "fill"]);
    expect(imgs.every((e) => e.picture?.width === 40 && e.picture?.height === 40)).toBe(true);
  });

  it("notes text that its box cuts off", async () => {
    const { elements } = await capture();
    expect(elements.find((e) => e.text === "A product name far too long for its card")?.clipped).toBe(true);
    expect(elements.find((e) => e.text === "Short enough to fit")?.clipped).toBeUndefined();
    // Descenders poking out of a tight line height are not text cut off; a hidden line is
    expect(elements.find((e) => e.text === "Tight line, gjpqy")?.clipped).toBeUndefined();
    expect(elements.find((e) => e.text?.startsWith("A paragraph clamped to two lines"))?.clipped).toBe(true);
  });

  it("tells a phone layout without a meta viewport tag by its layout width", async () => {
    const wide = await capturePage(pathToFileURL(join(FIXTURES, "site", "wide.html")).href, { viewport: { width: 390, height: 844 }, mobile: true });
    expect(wide.layoutWidth).toBeGreaterThan(390);
    const fits = await capturePage(pathToFileURL(join(FIXTURES, "site", "phone.html")).href, { viewport: { width: 390, height: 844 }, mobile: true });
    expect(fits.layoutWidth).toBe(390);
  });

  it("measures a page that is wider than the window and finds what sticks out", async () => {
    const wide = await capturePage(pathToFileURL(join(FIXTURES, "site", "wide.html")).href, { viewport: { width: 800, height: 600 } });
    expect(wide.documentWidth).toBe(840);
    const issue = sidewaysScroll(wide.documentWidth, 800, wide.elements);
    expect(issue?.message).toBe("The page is 840px wide in a 800px window, so it scrolls sideways. body > main > div reaches 840px.");
  });

  it("lists config selectors that matched nothing", async () => {
    const result = await capturePage(extras, { viewport: { width: 800, height: 600 }, hide: [".broken", "#no-such-thing"], watchSelectors: [".broken", "#no-such-thing", "div[["] });
    expect(result.unusedSelectors).toEqual(["#no-such-thing", "div[["]);
  });

  it("leaves out carousel slides that the carousel's overflow hides", async () => {
    const { elements } = await capture();
    expect(elements.some((e) => e.text === "Slide showing")).toBe(true);
    expect(elements.some((e) => e.text === "Slide waiting" || e.text === "Slide last")).toBe(false);
    // An absolutely placed element inside a static clipping box is placed, and shown, outside it
    expect(elements.some((e) => e.text === "Escapes a static clip")).toBe(true);
    // What a scrolling box holds further down is still compared: scrolling shows it
    expect(elements.some((e) => e.text === "Scroll box below")).toBe(true);
  });
});

describe.skipIf(!hasChromium())("capturePage over HTTP (Chromium)", () => {
  let server: Server;
  let base = "";
  beforeAll(async () => {
    const site = join(FIXTURES, "site");
    server = createServer((req, res) => {
      const name = (req.url ?? "/").split("?")[0]!.replace(/^\/+/, "") || "extras.html";
      try {
        const body = readFileSync(join(site, name.replace(/\.\./g, "")));
        res.writeHead(200, { "content-type": name.endsWith(".js") ? "text/javascript" : "text/html" });
        // Shows the cookies the browser sent, for the cookies test
        res.end(name === "extras.html" ? body.toString().replace("</body>", `<p id="sent">Cookies ${req.headers.cookie ?? "none"}</p></body>`) : body);
      } catch {
        res.writeHead(404).end();
      }
    });
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  });
  afterAll(() => new Promise<void>((resolve) => server.close(() => resolve())));

  it("does not load requests that match block, but always loads the page", async () => {
    const plain = await capturePage(`${base}/extras.html`, { viewport: { width: 800, height: 600 } });
    expect(plain.elements.some((e) => e.text === "Tracker ran")).toBe(true);
    const blocked = await capturePage(`${base}/extras.html`, { viewport: { width: 800, height: 600 }, block: ["*tracker.js", "*extras.html"] });
    expect(blocked.elements.some((e) => e.text === "Tracker ran")).toBe(false);
    expect(blocked.title).toBe("Capture extras fixture");
  });

  it("sends the cookies set with cookies to the page's site", async () => {
    const result = await capturePage(`${base}/extras.html`, { viewport: { width: 800, height: 600 }, cookies: { cookieyes_consent: "accepted" } });
    expect(result.elements.some((e) => e.text === "Cookies cookieyes_consent=accepted")).toBe(true);
  });
});
