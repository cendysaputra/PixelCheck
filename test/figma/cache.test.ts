import { mkdtempSync, readdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { DiskCache } from "../../src/figma/cache.js";

const dir = () => mkdtempSync(join(tmpdir(), "pixelcheck-cache-"));

describe("DiskCache", () => {
  it("stores and reads JSON and buffers", () => {
    const cache = new DiskCache(dir(), 10);
    cache.setJson("a", { x: 1 });
    cache.setBuffer("b", Buffer.from("png"));
    expect(cache.getJson("a")).toEqual({ x: 1 });
    expect(cache.getBuffer("b")?.toString()).toBe("png");
    expect(cache.getJson("missing")).toBeUndefined();
  });

  it("expires entries after the TTL", () => {
    let now = Date.now();
    const cache = new DiskCache(dir(), 1, () => now);
    cache.setJson("a", 1);
    expect(cache.getJson("a")).toBe(1);
    now += 2 * 60_000;
    expect(cache.getJson("a")).toBeUndefined();
  });

  it("does nothing when disabled", () => {
    const d = dir();
    const cache = new DiskCache(join(d, "sub"), 0);
    cache.setJson("a", 1);
    expect(cache.enabled).toBe(false);
    expect(cache.getJson("a")).toBeUndefined();
  });

  it("leaves no temp files and never fails the run when the folder is unusable", () => {
    const dir = mkdtempSync(join(tmpdir(), "pc-cache-"));
    const cache = new DiskCache(dir, 10);
    cache.setBuffer("k", Buffer.from("png"));
    expect(cache.getBuffer("k")?.toString()).toBe("png");
    expect(readdirSync(dir).some((f) => f.endsWith(".tmp"))).toBe(false);

    const file = join(dir, "not-a-dir");
    writeFileSync(file, "x");
    const broken = new DiskCache(file, 10);
    expect(() => broken.setJson("k", { a: 1 })).not.toThrow();
    expect(broken.getJson("k")).toBeUndefined();
  });
});
