import { describe, expect, it } from "vitest";
import { parseBoxShadow, parseElement, parseElements, parseTextStyle, textAlignOf } from "../../src/capture/parse.js";
import { BASE_STYLES, rawElement } from "../helpers/raw.js";

describe("parseTextStyle", () => {
  it("reads computed font values", () => {
    expect(
      parseTextStyle({ ...BASE_STYLES, fontSize: "18px", fontWeight: "600", lineHeight: "normal", letterSpacing: "-1px" }),
    ).toEqual({
      fontFamily: "Inter",
      fontSize: 18,
      fontWeight: 600,
      lineHeight: null,
      letterSpacing: -1,
      textAlign: "left",
      textTransform: "none",
      italic: false,
      textDecoration: "none",
      smallCaps: false,
    });
  });

  it("maps alignment, transform and italic", () => {
    const s = parseTextStyle({ ...BASE_STYLES, textAlign: "center", textTransform: "uppercase", fontStyle: "italic" });
    expect(s).toMatchObject({ textAlign: "center", textTransform: "uppercase", italic: true });
  });

  it("reads small caps from font-variant-caps", () => {
    expect(parseTextStyle({ ...BASE_STYLES, fontVariantCaps: "small-caps" }).smallCaps).toBe(true);
    expect(parseTextStyle({ ...BASE_STYLES, fontVariantCaps: "all-small-caps" }).smallCaps).toBe(true);
    expect(parseTextStyle({ ...BASE_STYLES, fontVariantCaps: "normal" }).smallCaps).toBe(false);
  });
});

describe("corner radius in percent", () => {
  it("works out a percentage from the element's smaller side", () => {
    const round = parseElement(rawElement({ box: { x: 0, y: 0, width: 48, height: 48 }, styles: { borderTopLeftRadius: "50%" } }));
    expect(round.borderRadius).toBe(24);
    const pill = parseElement(rawElement({ box: { x: 0, y: 0, width: 160, height: 40 }, styles: { borderTopLeftRadius: "50%" } }));
    expect(pill.borderRadius).toBe(20);
  });
});

describe("parseElement", () => {
  it("adds text style and color only for elements with text", () => {
    const withText = parseElement(rawElement({ text: "Hi", textBox: { x: 1, y: 2, width: 3, height: 4 } }));
    expect(withText.textStyle?.fontSize).toBe(16);
    expect(withText.color).toEqual({ r: 17, g: 24, b: 39, a: 1 });
    expect(withText.textBox).toEqual({ x: 1, y: 2, width: 3, height: 4 });
    const empty = parseElement(rawElement());
    expect(empty.textStyle).toBeUndefined();
    expect(empty.color).toBeUndefined();
  });

  it("skips transparent backgrounds and keeps real ones", () => {
    expect(parseElement(rawElement()).background).toBeUndefined();
    expect(parseElement(rawElement({ styles: { backgroundColor: "rgb(37, 99, 235)" } })).background).toEqual({
      r: 37,
      g: 99,
      b: 235,
      a: 1,
    });
  });

  it("reads radius, border and padding", () => {
    const el = parseElement(
      rawElement({
        styles: {
          borderTopLeftRadius: "8px",
          borderWidth: "1px",
          borderStyle: "solid",
          borderColor: "rgb(229, 231, 235)",
          paddingTop: "14px",
          paddingLeft: "24px",
        },
      }),
    );
    expect(el.borderRadius).toBe(8);
    expect(el.borderWidth).toBe(1);
    expect(el.padding).toEqual({ top: 14, right: 0, bottom: 0, left: 24 });
  });

  it("keeps whether text is cut off", () => {
    expect(parseElement({ ...rawElement(), clipped: true }).clipped).toBe(true);
    expect(parseElement(rawElement()).clipped).toBeUndefined();
  });

  it("keeps the picture size of a stretched image", () => {
    expect(parseElement({ ...rawElement(), stretchedFrom: { width: 40, height: 20 } }).stretchedFrom).toEqual({ width: 40, height: 20 });
    expect(parseElement({ ...rawElement(), stretchedFrom: { width: 0, height: 20 } }).stretchedFrom).toBeUndefined();
  });

  it("reads the border width of each side", () => {
    expect(parseElement(rawElement({ styles: { borderSides: "0 0 2 0" } })).borderSides).toEqual({ top: 0, right: 0, bottom: 2, left: 0 });
    expect(parseElement(rawElement({ styles: { borderSides: "0 0 0 0" } })).borderSides).toBeUndefined();
    expect(parseElement(rawElement()).borderSides).toBeUndefined();
  });

  it("keeps each corner's radius when the corners differ", () => {
    const el = parseElement(rawElement({ styles: { borderTopLeftRadius: "12px", borderTopRightRadius: "12px", borderBottomRightRadius: "0px", borderBottomLeftRadius: "0px" } }));
    expect(el.borderRadius).toBe(12);
    expect(el.cornerRadii).toEqual([12, 12, 0, 0]);
    expect(parseElement(rawElement({ styles: { borderTopLeftRadius: "8px", borderTopRightRadius: "8px", borderBottomRightRadius: "8px", borderBottomLeftRadius: "8px" } })).cornerRadii).toBeUndefined();
  });

  it("ignores borders with style none", () => {
    expect(parseElement(rawElement({ styles: { borderWidth: "2px" } })).borderWidth).toBeUndefined();
  });

  it("reads the gap between lines on the cross axis", () => {
    expect(parseElement(rawElement({ styles: { display: "flex", flexWrap: "wrap", columnGap: "24px", rowGap: "32px" } as never })).crossGap).toBe(32);
    expect(parseElement(rawElement({ styles: { display: "flex", columnGap: "24px", rowGap: "normal" } })).crossGap).toBeUndefined();
  });

  it("reads flex gap on the main axis", () => {
    const row = parseElement(rawElement({ styles: { display: "flex", columnGap: "32px", rowGap: "8px" } }));
    expect(row.gap).toBe(32);
    const col = parseElement(rawElement({ styles: { display: "flex", flexDirection: "column", columnGap: "32px", rowGap: "8px" } }));
    expect(col.gap).toBe(8);
    expect(parseElement(rawElement({ styles: { columnGap: "32px" } })).gap).toBeUndefined();
  });

  it("keeps opacity and the data-figma hint", () => {
    const el = parseElement(rawElement({ figmaHint: "Hero Title", styles: { opacity: "0.5" } }));
    expect(el.opacity).toBe(0.5);
    expect(el.figmaHint).toBe("Hero Title");
  });

  it("parses lists", () => {
    expect(parseElements([rawElement({ id: "a" }), rawElement({ id: "b" })]).map((e) => e.id)).toEqual(["a", "b"]);
  });

  it("notes a background painted by a gradient or an image", () => {
    expect(parseElement(rawElement({ styles: { backgroundImage: "linear-gradient(90deg, rgb(37, 99, 235), rgb(59, 130, 246))" } })).backgroundImage).toBe("gradient");
    expect(parseElement(rawElement({ styles: { backgroundImage: 'url("hero.jpg")' } })).backgroundImage).toBe("image");
    expect(parseElement(rawElement({ styles: { backgroundImage: "none" } })).backgroundImage).toBeUndefined();
    expect(parseElement(rawElement()).backgroundImage).toBeUndefined();
  });

  it("takes the largest corner radius, as the design side does", () => {
    expect(parseElement(rawElement({ styles: { borderTopLeftRadius: "0px", borderTopRightRadius: "12px", borderBottomRightRadius: "12px" } })).borderRadius).toBe(12);
    expect(parseElement(rawElement({ styles: { borderTopLeftRadius: "8px 4px" } })).borderRadius).toBe(8);
    expect(parseElement(rawElement()).borderRadius).toBeUndefined();
  });

  it("reads underline and strike-through", () => {
    expect(parseTextStyle({ ...BASE_STYLES, textDecorationLine: "underline" }).textDecoration).toBe("underline");
    expect(parseTextStyle({ ...BASE_STYLES, textDecorationLine: "line-through" }).textDecoration).toBe("line-through");
    expect(parseTextStyle(BASE_STYLES).textDecoration).toBe("none");
  });
});

describe("parseBoxShadow", () => {
  it("reads the first outer shadow of a computed box-shadow", () => {
    expect(parseBoxShadow("rgba(0, 0, 0, 0.1) 0px 4px 6px -1px, rgba(0, 0, 0, 0.06) 0px 2px 4px -1px")).toEqual({
      x: 0,
      y: 4,
      blur: 6,
      spread: -1,
      color: { r: 0, g: 0, b: 0, a: 0.1 },
    });
    expect(parseBoxShadow("rgb(0, 0, 0) 0px 0px 0px 1px inset, rgb(37, 99, 235) 2px 3px 0px 0px")).toMatchObject({ x: 2, y: 3, blur: 0 });
  });

  it("ignores none, inset-only and invisible shadows", () => {
    expect(parseBoxShadow("none")).toBeUndefined();
    expect(parseBoxShadow(undefined)).toBeUndefined();
    expect(parseBoxShadow("rgb(0, 0, 0) 0px 1px 2px 0px inset")).toBeUndefined();
    expect(parseBoxShadow("rgba(0, 0, 0, 0) 0px 4px 6px 0px")).toBeUndefined();
  });
});

describe("text-align and writing direction", () => {
  it("puts start and end on the side the writing direction gives", () => {
    expect(textAlignOf("start", "ltr")).toBe("left");
    expect(textAlignOf("end", "ltr")).toBe("right");
    expect(textAlignOf("start", "rtl")).toBe("right");
    expect(textAlignOf("end", "rtl")).toBe("left");
    expect(textAlignOf("start", undefined)).toBe("left");
  });

  it("keeps left and right as they are on a right-to-left page", () => {
    expect(textAlignOf("left", "rtl")).toBe("left");
    expect(textAlignOf("right", "rtl")).toBe("right");
    expect(textAlignOf("center", "rtl")).toBe("center");
  });

  it("reads the browser-prefixed values of <center> and <th>", () => {
    expect(textAlignOf("-webkit-center", "ltr")).toBe("center");
    expect(textAlignOf("-moz-center", "ltr")).toBe("center");
    expect(textAlignOf("-webkit-right", "ltr")).toBe("right");
    expect(textAlignOf("-webkit-left", "rtl")).toBe("left");
  });

  it("reads an Arabic paragraph as right aligned", () => {
    const el = parseElement(rawElement({ text: "مرحبا", styles: { textAlign: "start", direction: "rtl" } }));
    expect(el.textStyle?.textAlign).toBe("right");
  });
});

describe("shadows and radii with exponent numbers", () => {
  it("reads a shadow whose lengths use an exponent", () => {
    expect(parseBoxShadow("rgba(0, 0, 0, 0.2) 1e-06px 4px 6px 0px")).toMatchObject({ y: 4, blur: 6, spread: 0 });
  });

  it("reads a percent radius with an exponent", () => {
    const el = parseElement(rawElement({ box: { x: 0, y: 0, width: 40, height: 40 }, styles: { borderTopLeftRadius: "5e1%" } }));
    expect(el.borderRadius).toBe(20);
  });
});
