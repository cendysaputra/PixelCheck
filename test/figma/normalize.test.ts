import { describe, expect, it } from "vitest";
import { normalizeFrame, resolveTextOverrides, solidColor, toTextStyle } from "../../src/figma/normalize.js";
import { landingFrame } from "../helpers/fixtures.js";

describe("normalizeFrame", () => {
  const nodes = normalizeFrame(landingFrame(), { ignoreLayers: ["Decoration/*"] });
  const byName = (name: string) => nodes.find((n) => n.name === name);

  it("keeps the frame itself at the origin", () => {
    expect(nodes[0]).toMatchObject({ name: "Landing", type: "frame", depth: 0, box: { x: 0, y: 0, width: 1280, height: 720 } });
    expect(nodes[0]?.background).toEqual({ r: 249, g: 250, b: 251, a: 1 });
  });

  it("makes boxes relative to the frame", () => {
    expect(byName("Hero Title")?.box).toEqual({ x: 64, y: 152, width: 760, height: 64 });
  });

  it("drops hidden and ignored layers", () => {
    expect(byName("Hidden note")).toBeUndefined();
    expect(byName("Decoration/Grid")).toBeUndefined();
  });

  it("reads text, style and color", () => {
    const title = byName("Hero Title");
    expect(title?.type).toBe("text");
    expect(title?.text).toBe("Ship pages that match the design");
    expect(title?.textStyle).toMatchObject({ fontFamily: "Inter", fontSize: 56, fontWeight: 700, lineHeight: 64, letterSpacing: -1 });
    expect(title?.color).toEqual({ r: 17, g: 24, b: 39, a: 1 });
  });

  it("reads auto layout, radius and stroke", () => {
    const cta = byName("CTA");
    expect(cta).toMatchObject({ layoutMode: "horizontal", itemSpacing: 0, borderRadius: 8 });
    expect(cta?.padding).toEqual({ top: 14, right: 24, bottom: 14, left: 24 });
    expect(byName("Nav")).toMatchObject({ borderWidth: 1, borderColor: { r: 229, g: 231, b: 235, a: 1 } });
  });

  it("detects image fills and corner radii arrays", () => {
    expect(byName("Hero Image")).toMatchObject({ type: "image", borderRadius: 16 });
  });

  it("links children to parents and tracks depth", () => {
    const label = byName("CTA Label");
    expect(label?.parentId).toBe("1:8");
    expect(label?.depth).toBe(2);
    expect(label?.textStyle?.textTransform).toBe("uppercase");
  });

  it("multiplies opacity down the tree", () => {
    expect(byName("Card")?.opacity).toBe(0.5);
    expect(byName("Card Title")?.opacity).toBe(0.5);
    expect(byName("Card Title")?.textStyle?.lineHeight).toBeNull();
  });
});

describe("helpers", () => {
  it("solidColor mixes a see-through top paint with the fills under it", () => {
    const white = { type: "SOLID" as const, color: { r: 1, g: 1, b: 1, a: 1 } };
    const tint = { type: "SOLID" as const, color: { r: 0, g: 0, b: 0, a: 1 }, opacity: 0.1 };
    expect(solidColor([white, tint])).toEqual({ r: 230, g: 230, b: 230, a: 1 });
    // Nothing solid underneath: the tint keeps its own transparency
    expect(solidColor([tint])).toEqual({ r: 0, g: 0, b: 0, a: 0.1 });
    expect(solidColor([{ type: "IMAGE" }, tint])).toEqual({ r: 0, g: 0, b: 0, a: 0.1 });
  });

  it("solidColor uses the top-most visible paint", () => {
    expect(
      solidColor([
        { type: "SOLID", color: { r: 1, g: 0, b: 0, a: 1 } },
        { type: "SOLID", visible: false, color: { r: 0, g: 1, b: 0, a: 1 } },
      ]),
    ).toEqual({ r: 255, g: 0, b: 0, a: 1 });
    expect(solidColor([{ type: "GRADIENT_LINEAR" }])).toBeUndefined();
  });

  it("toTextStyle fills defaults", () => {
    expect(toTextStyle({})).toMatchObject({ fontSize: 16, fontWeight: 400, lineHeight: null, letterSpacing: 0, textTransform: "none" });
  });
});

describe("toTextStyle decoration", () => {
  it("reads Figma small caps", () => {
    expect(toTextStyle({ textCase: "SMALL_CAPS" }).smallCaps).toBe(true);
    expect(toTextStyle({ textCase: "SMALL_CAPS_FORCED" }).smallCaps).toBe(true);
    expect(toTextStyle({ textCase: "UPPER" }).smallCaps).toBe(false);
  });

  it("reads Figma underline and strikethrough", () => {
    expect(toTextStyle({ textDecoration: "UNDERLINE" }).textDecoration).toBe("underline");
    expect(toTextStyle({ textDecoration: "STRIKETHROUGH" }).textDecoration).toBe("line-through");
    expect(toTextStyle({}).textDecoration).toBe("none");
  });
});

describe("normalizeFrame visibility", () => {
  const frame = (children: object[]) =>
    ({
      id: "1:1",
      name: "Frame",
      type: "FRAME",
      absoluteBoundingBox: { x: 0, y: 0, width: 400, height: 300 },
      children,
    }) as never;
  const text = (id: string, extra: object = {}) => ({
    id,
    name: `Text ${id}`,
    type: "TEXT",
    characters: "Hi",
    absoluteBoundingBox: { x: 10, y: 10, width: 50, height: 20 },
    ...extra,
  });

  it("drops layers faded to zero opacity, with their children", () => {
    const nodes = normalizeFrame(frame([text("2:1", { opacity: 0 }), { ...text("2:2"), type: "GROUP", opacity: 0, children: [text("2:3")] }, text("2:4")]));
    expect(nodes.map((n) => n.id)).toEqual(["1:1", "2:4"]);
  });

  it("drops layers that sit entirely outside a clipping frame", () => {
    const nodes = normalizeFrame(
      frame([
        text("2:1", { absoluteBoundingBox: { x: 600, y: 10, width: 50, height: 20 } }),
        text("2:2", { absoluteBoundingBox: { x: 380, y: 10, width: 50, height: 20 } }),
        {
          id: "3:1",
          name: "Card",
          type: "FRAME",
          clipsContent: true,
          absoluteBoundingBox: { x: 0, y: 100, width: 100, height: 100 },
          children: [text("3:2", { absoluteBoundingBox: { x: 150, y: 120, width: 50, height: 20 } })],
        },
        {
          id: "4:1",
          name: "Overflow",
          type: "FRAME",
          clipsContent: false,
          absoluteBoundingBox: { x: 0, y: 200, width: 100, height: 50 },
          children: [text("4:2", { absoluteBoundingBox: { x: 150, y: 210, width: 50, height: 20 } })],
        },
      ]),
    );
    // 2:1 is off the artboard, 3:2 sticks out of a clipping card; 2:2 is half inside, 4:2 overflows a frame that does not clip
    expect(nodes.map((n) => n.id)).toEqual(["1:1", "2:2", "3:1", "4:1", "4:2"]);
  });

  it("keeps the first visible drop shadow of a box", () => {
    const nodes = normalizeFrame(
      frame([
        {
          id: "5:1",
          name: "Card",
          type: "RECTANGLE",
          absoluteBoundingBox: { x: 0, y: 0, width: 100, height: 100 },
          effects: [
            { type: "DROP_SHADOW", visible: false, color: { r: 1, g: 0, b: 0, a: 1 }, offset: { x: 9, y: 9 }, radius: 9 },
            { type: "DROP_SHADOW", color: { r: 0, g: 0, b: 0, a: 0.25 }, offset: { x: 0, y: 4 }, radius: 12, spread: 0 },
          ],
        },
      ]),
    );
    expect(nodes[1]?.shadow).toEqual({ x: 0, y: 4, blur: 12, spread: 0, color: { r: 0, g: 0, b: 0, a: 0.25 } });
  });

  it("does not read a text outline as a border, and reads per-side stroke weights", () => {
    const red = [{ type: "SOLID", color: { r: 1, g: 0, b: 0, a: 1 } }];
    const nodes = normalizeFrame(
      frame([
        text("6:1", { strokes: red, strokeWeight: 1 }),
        {
          id: "6:2",
          name: "Divider",
          type: "FRAME",
          absoluteBoundingBox: { x: 0, y: 50, width: 400, height: 40 },
          strokes: red,
          strokeWeight: 1,
          individualStrokeWeights: { top: 0, right: 0, bottom: 2, left: 0 },
        },
      ]),
    );
    expect(nodes[1]?.borderColor).toBeUndefined();
    expect(nodes[2]).toMatchObject({ borderWidth: 2, borderColor: { r: 255, g: 0, b: 0, a: 1 }, borderSides: { top: 0, right: 0, bottom: 2, left: 0 } });
  });

  it("notes a fixed-height text box and where the text sits in it", () => {
    const style = (extra: object) => ({ fontFamily: "Inter", fontSize: 16, fontWeight: 400, ...extra });
    const nodes = normalizeFrame(
      frame([
        text("9:1", { style: style({ textAutoResize: "HEIGHT" }) }),
        text("9:2", { style: style({ textAlignVertical: "CENTER" }) }),
        text("9:3", { style: style({ textAutoResize: "TRUNCATE", textAlignVertical: "BOTTOM" }) }),
      ]),
    );
    expect(nodes[1]?.fixedTextHeight).toBeUndefined();
    expect(nodes[2]?.fixedTextHeight).toBe("center");
    expect(nodes[3]?.fixedTextHeight).toBe("bottom");
  });

  it("names the shared styles a layer uses", () => {
    const styles = { "S:1": { name: "Gray/600" }, "S:2": { name: "Body/M" }, "S:3": { name: "Border/Light" } };
    const nodes = normalizeFrame(frame([text("12:1", { styles: { fill: "S:1", text: "S:2" } }), { ...text("12:2"), styles: { strokes: "S:3", effect: "S:9" } }]), { styles });
    expect(nodes[1]?.styleNames).toEqual({ fill: "Gray/600", text: "Body/M" });
    // Unknown style ids are left out
    expect(nodes[2]?.styleNames).toEqual({ stroke: "Border/Light" });
    expect(normalizeFrame(frame([text("12:3", { styles: { fill: "S:1" } })]))[1]?.styleNames).toBeUndefined();
  });

  it("keeps the line spacing of a wrapping auto layout", () => {
    const stack = (id: string, wrap: "WRAP" | "NO_WRAP") => ({
      id,
      name: `Tags ${id}`,
      type: "FRAME",
      absoluteBoundingBox: { x: 0, y: 0, width: 300, height: 100 },
      layoutMode: "HORIZONTAL",
      itemSpacing: 8,
      layoutWrap: wrap,
      counterAxisSpacing: 12,
    });
    const nodes = normalizeFrame(frame([stack("13:1", "WRAP"), stack("13:2", "NO_WRAP")]));
    expect(nodes[1]).toMatchObject({ itemSpacing: 8, crossSpacing: 12 });
    expect(nodes[2]?.crossSpacing).toBeUndefined();
  });

  it("reads the column and row gaps of a grid auto layout", () => {
    const grid = {
      id: "14:1",
      name: "Cards",
      type: "FRAME",
      absoluteBoundingBox: { x: 0, y: 0, width: 600, height: 400 },
      layoutMode: "GRID",
      gridColumnGap: 24,
      gridRowGap: 40,
      paddingTop: 8,
    };
    expect(normalizeFrame(frame([grid]))[1]).toMatchObject({ layoutMode: "horizontal", itemSpacing: 24, crossSpacing: 40, padding: { top: 8, right: 0, bottom: 0, left: 0 } });
  });

  it("keeps per-corner radii when the corners differ", () => {
    const nodes = normalizeFrame(
      frame([
        { id: "11:1", name: "Tab", type: "RECTANGLE", absoluteBoundingBox: { x: 0, y: 0, width: 100, height: 40 }, rectangleCornerRadii: [8, 8, 0, 0] },
        { id: "11:2", name: "Card", type: "RECTANGLE", absoluteBoundingBox: { x: 0, y: 0, width: 100, height: 40 }, rectangleCornerRadii: [8, 8, 8, 8] },
      ]),
    );
    expect(nodes[1]).toMatchObject({ borderRadius: 8, cornerRadii: [8, 8, 0, 0] });
    expect(nodes[2]?.cornerRadii).toBeUndefined();
  });

  it("notes a gradient fill", () => {
    const nodes = normalizeFrame(
      frame([
        { id: "10:1", name: "Hero", type: "FRAME", absoluteBoundingBox: { x: 0, y: 0, width: 400, height: 200 }, fills: [{ type: "GRADIENT_LINEAR" }] },
        { id: "10:2", name: "Card", type: "FRAME", absoluteBoundingBox: { x: 0, y: 0, width: 400, height: 200 }, fills: [{ type: "GRADIENT_LINEAR", visible: false }, { type: "SOLID", color: { r: 1, g: 1, b: 1, a: 1 } }] },
      ]),
    );
    expect(nodes[1]).toMatchObject({ gradient: true });
    expect(nodes[1]?.background).toBeUndefined();
    expect(nodes[2]?.gradient).toBeUndefined();
  });

  it("notes text that Figma cuts with an ellipsis", () => {
    const nodes = normalizeFrame(frame([text("8:1", { textTruncation: "ENDING" }), text("8:2", {})]));
    expect(nodes[1]?.truncated).toBe(true);
    expect(nodes[2]?.truncated).toBeUndefined();
  });

  it("counts the stroke in the padding only when strokes are included in layout", () => {
    const red = [{ type: "SOLID", color: { r: 1, g: 0, b: 0, a: 1 } }];
    const box = (id: string, included: boolean) => ({
      id,
      name: `Box ${id}`,
      type: "FRAME",
      absoluteBoundingBox: { x: 0, y: 0, width: 200, height: 80 },
      layoutMode: "VERTICAL",
      paddingTop: 16,
      paddingRight: 16,
      paddingBottom: 16,
      paddingLeft: 16,
      strokes: red,
      strokeWeight: 2,
      strokesIncludedInLayout: included,
    });
    const nodes = normalizeFrame(frame([box("7:1", false), box("7:2", true)]));
    expect(nodes[1]?.padding).toEqual({ top: 16, right: 16, bottom: 16, left: 16 });
    expect(nodes[2]?.padding).toEqual({ top: 18, right: 18, bottom: 18, left: 18 });
  });
});

describe("resolveTextOverrides", () => {
  const base = { fontFamily: "Inter", fontSize: 16, fontWeight: 400 };
  const node = (perChar: number[], table: Record<string, object>) =>
    ({ id: "1:1", name: "T", type: "TEXT", characters: "Hello world", style: base, characterStyleOverrides: perChar, styleOverrideTable: table }) as never;

  it("marks properties that change inside the text as mixed", () => {
    const r = resolveTextOverrides(node([0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 1], { "1": { fontWeight: 700, fills: [{ type: "SOLID", color: { r: 1, g: 0, b: 0, a: 1 } }] } }));
    expect(r.style).toEqual(base);
    expect(r.mixed.sort()).toEqual(["color", "fontWeight"]);
  });

  it("uses an override that covers every character as the style", () => {
    const r = resolveTextOverrides(node(Array(11).fill(2), { "2": { fontWeight: 600 } }));
    expect(r.style).toEqual({ ...base, fontWeight: 600 });
    expect(r.mixed).toEqual([]);
  });

  it("treats characters past the end of the list as the layer's own style", () => {
    expect(resolveTextOverrides(node([1, 1], { "1": { fontSize: 20 } })).mixed).toEqual(["fontSize"]);
    expect(resolveTextOverrides(node([], {})).mixed).toEqual([]);
  });
});

describe("ellipses", () => {
  it("gets half its smaller side as corner radius, like a page's 50%", () => {
    const nodes = normalizeFrame({
      id: "1:1",
      name: "Frame",
      type: "FRAME",
      absoluteBoundingBox: { x: 0, y: 0, width: 400, height: 300 },
      children: [{ id: "2:1", name: "Avatar", type: "ELLIPSE", fills: [{ type: "SOLID", color: { r: 0, g: 0, b: 1, a: 1 } }], absoluteBoundingBox: { x: 10, y: 10, width: 48, height: 48 } }],
    } as never);
    expect(nodes[1]?.borderRadius).toBe(24);
  });
});

