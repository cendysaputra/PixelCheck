import { describe, expect, it } from "vitest";
import { normalizeFrame, solidColor, toTextStyle } from "../../src/figma/normalize.js";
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
});
