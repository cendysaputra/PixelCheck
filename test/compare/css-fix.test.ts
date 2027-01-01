import { describe, expect, it } from "vitest";
import { cssFix } from "../../src/compare/css-fix.js";

describe("cssFix", () => {
  const fix = (kind: string, expected: string | number | undefined, message = "") => cssFix({ kind: kind as never, expected, message });

  it("gives one declaration for properties that decide the value", () => {
    expect(fix("color", "#4B5563")).toBe("color: #4B5563;");
    expect(fix("background", "#F9FAFB")).toBe("background-color: #F9FAFB;");
    expect(fix("font-size", 18)).toBe("font-size: 18px;");
    expect(fix("letter-spacing", -0.5)).toBe("letter-spacing: -0.5px;");
    expect(fix("font-weight", 600)).toBe("font-weight: 600;");
    expect(fix("font-family", "Inter")).toBe("font-family: Inter;");
    expect(fix("font-family", "DM Sans")).toBe('font-family: "DM Sans";');
    expect(fix("text-transform", "uppercase")).toBe("text-transform: uppercase;");
    expect(fix("text-transform", "small-caps")).toBe("font-variant-caps: small-caps;");
    expect(fix("radius", 8)).toBe("border-radius: 8px;");
    expect(fix("radius", "12px 12px 0px 0px")).toBe("border-radius: 12px 12px 0px 0px;");
    expect(fix("padding", "16px 24px 16px 24px")).toBe("padding: 16px 24px 16px 24px;");
  });

  it("gives none where one declaration does not fix it", () => {
    expect(fix("position", "10, 10")).toBeUndefined();
    expect(fix("spacing", 24)).toBeUndefined();
    expect(fix("background", "gradient")).toBeUndefined();
    // Padding measured with the border: CSS padding would be that minus the border
    expect(fix("padding", "16px 16px 16px 16px", "Padding top is off: 20px 20px 20px 20px (with the border) vs design 16px 16px 16px 16px.")).toBeUndefined();
    expect(fix("color", undefined)).toBeUndefined();
  });
});
