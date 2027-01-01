import { describe, expect, it } from "vitest";
import { positionRule } from "../src/compare/rules/geometry.js";
import { DEFAULT_TOLERANCES } from "../src/config/defaults.js";
import { mergeConfig } from "../src/config/merge.js";
import { findConfigProblems } from "../src/config/validate.js";
import { FigmaError } from "../src/errors.js";
import { FigmaClient, type FetchLike } from "../src/figma/client.js";
import { normalizeFrame } from "../src/figma/normalize.js";
import { matchDesignToPage } from "../src/match/matcher.js";
import { applyTextTransform } from "../src/util/text.js";
import { designNode, element } from "./helpers/page.js";

const box = (x: number, y: number, width: number, height: number) => ({ x, y, width, height });

describe("applyTextTransform capitalize", () => {
  it("does not capitalize after apostrophes or inside accented words", () => {
    expect(applyTextTransform("don't stop", "capitalize")).toBe("Don't Stop");
    expect(applyTextTransform("naïve élan", "capitalize")).toBe("Naïve Élan");
    expect(applyTextTransform("e-mail us", "capitalize")).toBe("E-Mail Us");
  });
});

describe("FigmaClient network failures", () => {
  it("retries a failed fetch and then reports a FigmaError", async () => {
    let calls = 0;
    const fn: FetchLike = async () => {
      calls++;
      throw new TypeError("fetch failed");
    };
    const client = new FigmaClient({ token: "t", fetch: fn, retries: 2, sleep: async () => {} });
    const err = await client.getNodes("KEY", ["1:2"]).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(FigmaError);
    expect((err as FigmaError).message).toMatch(/Could not reach Figma/);
    expect(calls).toBe(3);
  });

  it("does not sleep through a very long Retry-After", async () => {
    const waits: number[] = [];
    const fn: FetchLike = async () => ({
      ok: false,
      status: 429,
      headers: { get: () => "7200" },
      json: async () => ({}),
      text: async () => "",
      arrayBuffer: async () => new ArrayBuffer(0),
    });
    const client = new FigmaClient({ token: "t", fetch: fn, sleep: async (ms) => void waits.push(ms) });
    await expect(client.getNodes("KEY", ["1:2"])).rejects.toThrow(/wait 120 minutes/);
    expect(waits).toEqual([]);
  });
});

describe("normalizeFrame auto layout", () => {
  it("leaves out itemSpacing for space-between layouts", () => {
    const frame = {
      id: "1:1",
      name: "Row",
      type: "FRAME",
      absoluteBoundingBox: box(0, 0, 100, 40),
      layoutMode: "HORIZONTAL" as const,
      primaryAxisAlignItems: "SPACE_BETWEEN" as const,
      itemSpacing: 10,
    };
    expect(normalizeFrame(frame)[0]?.itemSpacing).toBeUndefined();
    expect(normalizeFrame({ ...frame, primaryAxisAlignItems: "MIN" as const })[0]?.itemSpacing).toBe(10);
  });
});

describe("matchDesignToPage", () => {
  it("does not report an empty text layer as missing", () => {
    const design = [
      designNode({ id: "0", depth: 0 }),
      designNode({ id: "1", depth: 1, type: "text", text: "  " }),
      designNode({ id: "2", depth: 1, type: "text", text: "Hello" }),
    ];
    expect(matchDesignToPage(design, []).unmatched.map((n) => n.id)).toEqual(["2"]);
  });
});

describe("positionRule", () => {
  it("names a direction for sub-pixel offsets", () => {
    const match = {
      design: designNode({ box: box(0, 0, 10, 10) }),
      element: element({ box: box(0.3, 0, 10, 10) }),
      score: 1,
      method: "geometry" as const,
    };
    const tolerances = { ...DEFAULT_TOLERANCES, position: { warn: 0, error: 8 } };
    expect(positionRule(match, { tolerances })[0]?.message).toBe("Sits 0.3px further right than in the design.");
  });
});

describe("findConfigProblems", () => {
  it("checks visual.maxDiffPercent", () => {
    expect(findConfigProblems(mergeConfig({ visual: { maxDiffPercent: 150 } })).join()).toMatch(/maxDiffPercent/);
  });
});
