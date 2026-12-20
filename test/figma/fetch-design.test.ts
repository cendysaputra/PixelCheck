import { mkdtempSync, readdirSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";
import type { FigmaClient } from "../../src/figma/client.js";
import { fetchDesign } from "../../src/figma/fetch-design.js";
import { createLogger } from "../../src/util/logger.js";
import { landingNodes } from "../helpers/fixtures.js";

function fakeClient() {
  return {
    getNodes: vi.fn(async () => landingNodes()),
    getImageUrls: vi.fn(async () => ({ "1:2": "https://s3/frame.png" })),
    download: vi.fn(async () => Buffer.from("PNG")),
  };
}

const URL_ = "https://www.figma.com/design/KEY1234567/Demo?node-id=1-2";
const now = () => new Date("2026-12-08T00:00:00Z");

describe("fetchDesign", () => {
  it("builds a snapshot from the frame", async () => {
    const client = fakeClient();
    const snap = await fetchDesign(URL_, { token: "t", client: client as unknown as FigmaClient, now });
    expect(snap.source).toEqual({
      fileKey: "KEY1234567",
      nodeId: "1:2",
      fileName: "PixelCheck Demo",
      lastModified: "2026-12-01T00:00:00Z",
      fetchedAt: "2026-12-08T00:00:00.000Z",
    });
    expect(snap.frame).toEqual({ name: "Landing", width: 1280, height: 720 });
    expect(snap.nodes.length).toBeGreaterThan(5);
    expect(snap.image).toBeUndefined();
    expect(client.getNodes).toHaveBeenCalledWith("KEY1234567", ["1:2"]);
  });

  it("downloads the frame image when asked", async () => {
    const client = fakeClient();
    const snap = await fetchDesign(URL_, { token: "t", withImage: true, client: client as unknown as FigmaClient });
    expect(Buffer.from(snap.image ?? "", "base64").toString()).toBe("PNG");
  });

  it("uses the cache on the second run", async () => {
    const cacheDir = mkdtempSync(join(tmpdir(), "fd-cache-"));
    const client = fakeClient();
    const opts = { token: "t", withImage: true, client: client as unknown as FigmaClient, cacheDir, cacheMinutes: 5 };
    await fetchDesign(URL_, opts);
    await fetchDesign(URL_, opts);
    expect(client.getNodes).toHaveBeenCalledTimes(1);
    expect(client.download).toHaveBeenCalledTimes(1);
  });

  it("keeps cached responses apart for different tokens", async () => {
    const cacheDir = mkdtempSync(join(tmpdir(), "fd-cache-"));
    const client = fakeClient();
    const base = { client: client as unknown as FigmaClient, cacheDir, cacheMinutes: 5 };
    await fetchDesign(URL_, { ...base, token: "token-a" });
    await fetchDesign(URL_, { ...base, token: "token-b" });
    await fetchDesign(URL_, { ...base, token: "token-a" });
    expect(client.getNodes).toHaveBeenCalledTimes(2);
    for (const file of readdirSync(cacheDir)) {
      expect(readFileSync(join(cacheDir, file), "utf8")).not.toContain("token-a");
    }
  });

  it("explains links without a node and missing nodes", async () => {
    const client = fakeClient();
    await expect(
      fetchDesign("https://www.figma.com/design/KEY1234567/Demo", { token: "t", client: client as unknown as FigmaClient }),
    ).rejects.toThrow(/whole file/);
    await expect(
      fetchDesign("https://www.figma.com/design/KEY1234567/Demo?node-id=9-9", { token: "t", client: client as unknown as FigmaClient }),
    ).rejects.toThrow(/9:9 was not found/);
  });

  it("goes on without the render when Figma has none, and says so", async () => {
    const client = { ...fakeClient(), getImageUrls: vi.fn(async () => ({ "1:2": null })) };
    const lines: string[] = [];
    const logger = createLogger({ level: "info", write: (line) => lines.push(line) });
    const snap = await fetchDesign(URL_, { token: "t", withImage: true, client: client as unknown as FigmaClient, logger });
    expect(snap.image).toBeUndefined();
    expect(snap.nodes.length).toBeGreaterThan(5);
    expect(client.download).not.toHaveBeenCalled();
    expect(lines.some((l) => l.includes('Figma returned no render for "Landing" (1:2); the pixel diff is skipped.'))).toBe(true);
  });

  it("does not reuse renders cached before frames were rendered at their own bounds", async () => {
    const cacheDir = mkdtempSync(join(tmpdir(), "fd-cache-abs-"));
    const client = fakeClient();
    const opts = { token: "t", withImage: true, client: client as unknown as FigmaClient, cacheDir, cacheMinutes: 5 };
    // What an older version wrote: same file, node and version, without the bounds marker
    const { DiskCache } = await import("../../src/figma/cache.js");
    const { tokenScope } = await import("../../src/figma/fetch-design.js");
    const version = (landingNodes() as { version?: string }).version;
    new DiskCache(cacheDir, 5).setBuffer(`image:${tokenScope("t")}:KEY1234567:1:2:${version}`, Buffer.from("OLD"));
    const snap = await fetchDesign(URL_, opts);
    expect(Buffer.from(snap.image ?? "", "base64").toString()).toBe("PNG");
    expect(client.download).toHaveBeenCalledTimes(1);
  });
});
