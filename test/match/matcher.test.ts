import { describe, expect, it } from "vitest";
import { normalizeFrame } from "../../src/figma/normalize.js";
import { isBoxLayer, isIconLayer, matchDesignToPage, unknownHints } from "../../src/match/matcher.js";
import { landingFrame } from "../helpers/fixtures.js";
import { designNode, element } from "../helpers/page.js";

const box = (x: number, y: number, width: number, height: number) => ({ x, y, width, height });

describe("isBoxLayer", () => {
  it("only keeps layers with something visible of their own", () => {
    expect(isBoxLayer(designNode({ background: { r: 1, g: 1, b: 1, a: 1 } }))).toBe(true);
    expect(isBoxLayer(designNode({ type: "image" }))).toBe(true);
    expect(isBoxLayer(designNode())).toBe(false);
    expect(isBoxLayer(designNode({ type: "text", background: { r: 1, g: 1, b: 1, a: 1 } }))).toBe(false);
    expect(isBoxLayer(designNode({ type: "group", background: { r: 1, g: 1, b: 1, a: 1 } }))).toBe(false);
  });
});

describe("matchDesignToPage", () => {
  const design = normalizeFrame(landingFrame(), { ignoreLayers: ["Decoration/*"] });
  const page = [
    element({ id: "nav", tag: "nav", box: box(0, 0, 1280, 72), background: { r: 255, g: 255, b: 255, a: 1 } }),
    element({ id: "logo", text: "PixelCheck", box: box(32, 20, 130, 32) }),
    element({ id: "link", tag: "a", text: "Features", box: box(1176, 26, 70, 20) }),
    element({ id: "h1", tag: "h1", text: "Ship pages that match the design", box: box(64, 152, 760, 64), figmaHint: "hero title" }),
    element({ id: "copy", tag: "p", text: "Compare the live page with Figma and catch spacing, colour and font drift before the client does.", box: box(64, 240, 600, 56) }),
    element({ id: "cta", tag: "a", text: "Get started", box: box(64, 328, 180, 52), background: { r: 37, g: 99, b: 235, a: 1 } }),
    element({ id: "img", box: box(900, 152, 316, 316) }),
  ];
  const result = matchDesignToPage(design, page);
  const pairOf = (name: string) => result.matches.find((m) => m.design.name === name);

  it("uses data-figma hints first", () => {
    expect(pairOf("Hero Title")).toMatchObject({ method: "hint" });
    expect(pairOf("Hero Title")?.element.id).toBe("h1");
  });

  it("matches text with small differences", () => {
    expect(pairOf("Hero Copy")?.element.id).toBe("copy");
    expect(pairOf("Logo")?.element.id).toBe("logo");
  });

  it("lets one element serve as both a box layer and a text layer", () => {
    expect(pairOf("CTA")?.element.id).toBe("cta");
    expect(pairOf("CTA Label")?.element.id).toBe("cta");
  });

  it("matches boxes by overlap", () => {
    expect(pairOf("Nav")?.element.id).toBe("nav");
    expect(pairOf("Hero Image")?.element.id).toBe("img");
  });

  it("reports layers it could not find", () => {
    expect(result.unmatched.map((n) => n.name).sort()).toEqual(["Card", "Card Title"]);
  });

  it("never matches the root frame and sorts matches top to bottom", () => {
    expect(pairOf("Landing")).toBeUndefined();
    const ys = result.matches.map((m) => m.design.box.y);
    expect([...ys].sort((a, b) => a - b)).toEqual(ys);
  });

  it("keeps assignments one-to-one for text", () => {
    const d = [
      designNode({ type: "text", text: "Buy", box: box(0, 0, 40, 20) }),
      designNode({ type: "text", text: "Buy", box: box(0, 100, 40, 20) }),
    ];
    const els = [element({ text: "Buy", box: box(0, 102, 40, 20) }), element({ text: "Buy", box: box(0, 1, 40, 20) })];
    const r = matchDesignToPage(d, els);
    expect(r.matches).toHaveLength(2);
    expect(r.matches[0]?.element.box.y).toBe(1);
    expect(r.matches[1]?.element.box.y).toBe(102);
  });

  it("pairs text that changes on the page by position instead of by its words", () => {
    const layers = [
      designNode({ id: "0", type: "frame", depth: 0, box: box(0, 0, 400, 200) }),
      designNode({ id: "1", type: "text", depth: 1, name: "Price", text: "Rp 99.000", box: box(20, 20, 100, 24), dynamicText: true }),
    ];
    const els = [
      element({ id: "a", text: "Rp 149.000", box: box(22, 21, 110, 24) }),
      element({ id: "b", text: "Rp 99.000", box: box(300, 150, 100, 24) }),
    ];
    const { matches, unmatched } = matchDesignToPage(layers, els);
    expect(unmatched).toEqual([]);
    expect(matches[0]).toMatchObject({ element: { id: "a" }, method: "geometry" });
  });

  it("finds the same box matches on a large page, without comparing every pair", () => {
    let seed = 7;
    const rand = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
    const fill = { r: 37, g: 99, b: 235, a: 1 };
    const layers = [designNode({ id: "root", depth: 0, box: box(0, 0, 1440, 9000) })];
    for (let i = 0; i < 300; i++) {
      layers.push(designNode({ id: `l${i}`, background: fill, box: box(rand() * 1300, rand() * 8800, 40 + rand() * 300, 20 + rand() * 200) }));
    }
    const els = layers.slice(1).flatMap((l, i) => [
      element({ id: `e${i}`, background: fill, box: box(l.box.x + rand() * 6, l.box.y + rand() * 6, l.box.width, l.box.height) }),
      element({ id: `n${i}`, box: box(rand() * 1400, rand() * 8900, 30, 30) }),
    ]);
    const started = performance.now();
    const { matches } = matchDesignToPage(layers, els);
    expect(performance.now() - started).toBeLessThan(2000);
    // Every layer finds the element placed on it
    expect(matches.filter((m) => m.element.id === `e${m.design.id.slice(1)}`).length).toBeGreaterThan(290);
  });
});

describe("data-figma with a node id", () => {
  it("pairs by layer id, in either form, when layer names repeat", () => {
    const cards = [
      designNode({ id: "1:1", name: "Frame", depth: 0 }),
      designNode({ id: "2:10", name: "Card", depth: 1, background: { r: 255, g: 255, b: 255, a: 1 }, box: box(0, 0, 300, 200) }),
      designNode({ id: "2:11", name: "Card", depth: 1, background: { r: 255, g: 255, b: 255, a: 1 }, box: box(320, 0, 300, 200) }),
    ];
    const page = [
      element({ id: "a", box: box(0, 300, 300, 200), figmaHint: "2-11" }),
      element({ id: "b", box: box(320, 300, 300, 200), figmaHint: "2:10" }),
    ];
    const { matches } = matchDesignToPage(cards, page);
    expect(matches.map((m) => [m.design.id, m.element.id, m.method])).toEqual([
      ["2:10", "b", "hint"],
      ["2:11", "a", "hint"],
    ]);
  });
});

describe("icons", () => {
  const frame = designNode({ id: "0:1", depth: 0, parentId: null, box: box(0, 0, 800, 600) });

  it("takes small unfilled layers for icons, not boxes, text or big groups", () => {
    expect(isIconLayer(designNode({ type: "instance", box: box(0, 0, 24, 24) }))).toBe(true);
    expect(isIconLayer(designNode({ type: "vector", box: box(0, 0, 16, 16) }))).toBe(true);
    expect(isIconLayer(designNode({ type: "instance", box: box(0, 0, 24, 24), background: { r: 0, g: 0, b: 0, a: 1 } }))).toBe(false);
    expect(isIconLayer(designNode({ type: "group", box: box(0, 0, 300, 200) }))).toBe(false);
    expect(isIconLayer(designNode({ type: "text", box: box(0, 0, 24, 24) }))).toBe(false);
  });

  it("pairs an icon with the svg in its place, the outer icon before the paths inside it", () => {
    const icon = designNode({ id: "1:1", name: "Icon/Search", type: "instance", box: box(100, 100, 24, 24) });
    const path = designNode({ id: "1:2", name: "Vector", type: "vector", parentId: "1:1", depth: 2, box: box(103, 103, 17, 17) });
    const svg = element({ id: "e1", tag: "svg", box: box(101, 100, 20, 20) });
    const far = element({ id: "e2", tag: "svg", box: box(400, 400, 24, 24) });
    const { matches, unmatched } = matchDesignToPage([frame, icon, path], [svg, far]);
    expect(matches.map((m) => [m.design.name, m.element.id])).toEqual([["Icon/Search", "e1"]]);
    // Icons without a match are not reported missing; a page may draw them in another way
    expect(unmatched).toEqual([]);
  });
});

describe("unknownHints", () => {
  it("lists data-figma values that look like a typo of a layer name", () => {
    const layers = [designNode({ id: "1:2", name: "Hero Title" }), designNode({ id: "1:3", name: "CTA" })];
    const page = [
      element({ figmaHint: "hero title" }),
      element({ figmaHint: "1-3" }),
      element({ figmaHint: "Hero Titel" }),
      element({ figmaHint: "9:9" }),
      element({ figmaHint: "Hero Titel" }),
      // Tags for layers of other frames look like nothing here and are left alone
      element({ figmaHint: "Footer/Newsletter" }),
    ];
    expect(unknownHints(layers, page)).toEqual([{ hint: "Hero Titel", layer: "Hero Title" }]);
  });
});
