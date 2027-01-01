import { describe, expect, it } from "vitest";
import { FigmaError } from "../../src/errors.js";
import { figmaNodeLink, normalizeNodeId, parseFigmaUrl } from "../../src/figma/url.js";

describe("parseFigmaUrl", () => {
  it("parses design URLs with node-id", () => {
    expect(parseFigmaUrl("https://www.figma.com/design/AbC123xyz0/Landing-Page?node-id=12-34&t=x")).toEqual({
      fileKey: "AbC123xyz0",
      nodeId: "12:34",
    });
  });

  it("parses legacy file and proto URLs", () => {
    expect(parseFigmaUrl("https://www.figma.com/file/KEY1234567/Name?node-id=1%3A2").nodeId).toBe("1:2");
    expect(parseFigmaUrl("https://figma.com/proto/KEY1234567/Name?node-id=3-4").fileKey).toBe("KEY1234567");
  });

  it("uses the branch key for branch URLs", () => {
    expect(parseFigmaUrl("https://www.figma.com/design/MAIN123456/branch/BRANCH1234/Name?node-id=5-6").fileKey).toBe(
      "BRANCH1234",
    );
  });

  it("returns null node when the link has no node-id", () => {
    expect(parseFigmaUrl("https://www.figma.com/design/AbC123xyz0/Landing").nodeId).toBeNull();
  });

  it("accepts a bare key with node", () => {
    expect(parseFigmaUrl("AbC123xyz0:12-34")).toEqual({ fileKey: "AbC123xyz0", nodeId: "12:34" });
  });

  it("accepts a link without https://", () => {
    expect(parseFigmaUrl("figma.com/design/AbC123/Site?node-id=1-2")).toEqual({ fileKey: "AbC123", nodeId: "1:2" });
    expect(parseFigmaUrl("www.figma.com/design/AbC123/Site?node-id=1-2")).toEqual({ fileKey: "AbC123", nodeId: "1:2" });
  });

  it("explains that a Community file must be duplicated first", () => {
    expect(() => parseFigmaUrl("https://www.figma.com/community/file/1234567890123456789/landing-kit")).toThrow("is a Figma Community page");
    expect(() => parseFigmaUrl("figma.com/community/file/1234567890123456789")).toThrow("cannot read Community files directly");
  });

  it("explains that a Make file has no frames to read", () => {
    expect(() => parseFigmaUrl("https://www.figma.com/make/AbC123/App")).toThrow("is a Figma Make file");
  });

  it("rejects other hosts and garbage", () => {
    expect(() => parseFigmaUrl("https://example.com/design/abc")).toThrow(/not figma.com/);
    expect(() => parseFigmaUrl("not a url")).toThrow(/not a Figma URL/);
    expect(() => parseFigmaUrl("https://www.figma.com/community")).toThrow(/file key/);
  });

  it("reports a malformed node-id as a Figma error, not a crash", () => {
    // searchParams decodes %25 to %, leaving "%E0" that decodeURIComponent cannot read
    expect(() => parseFigmaUrl("https://www.figma.com/design/AbC123/Name?node-id=%25E0")).toThrow(FigmaError);
    expect(() => parseFigmaUrl("https://www.figma.com/design/AbC123/Name?node-id=%25E0")).toThrow(/not a valid Figma node id/);
  });
});

describe("node id helpers", () => {
  it("normalizes dashes and encoded colons", () => {
    expect(normalizeNodeId("12-34")).toBe("12:34");
    expect(normalizeNodeId("12%3A34")).toBe("12:34");
  });

  it("builds a link back to the node", () => {
    expect(figmaNodeLink("KEY", "12:34")).toBe("https://www.figma.com/design/KEY/?node-id=12-34");
  });
});
