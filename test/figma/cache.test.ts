import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, utimesSync, writeFileSync } from "node:fs";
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

  it("treats an entry it cannot read as a miss instead of stopping the run", () => {
    const cache = new DiskCache(dir(), 10);
    cache.setBuffer("b", Buffer.from("png"));
    const path = (cache as unknown as { pathFor: (k: string, ext: string) => string }).pathFor("b", "bin");
    rmSync(path);
    mkdirSync(path); // still "fresh", but reading it fails like a file deleted mid-read
    expect(cache.getBuffer("b")).toBeUndefined();
  });

  it("keeps itself out of git with a .gitignore of its own", () => {
    const d = join(dir(), "cache");
    const cache = new DiskCache(d, 10);
    cache.setJson("a", 1);
    expect(readFileSync(join(d, ".gitignore"), "utf8")).toContain("\n*\n");
    writeFileSync(join(d, ".gitignore"), "custom\n");
    cache.setJson("b", 2);
    expect(readFileSync(join(d, ".gitignore"), "utf8")).toBe("custom\n");
    expect(cache.prune()).toBe(0);
    expect(readdirSync(d)).toContain(".gitignore");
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

  it("prunes old entries and stale temp files but nothing else", () => {
    const d = dir();
    const now = Date.now();
    const cache = new DiskCache(d, 60, () => now);
    cache.setJson("one", 1);
    cache.setJson("two", 2);
    const hex = "0123456789abcdef0123456789abcdef";
    writeFileSync(join(d, `${hex}.bin.123.abc.tmp`), "half");
    writeFileSync(join(d, "notes.txt"), "mine");
    const twoDaysAgo = (now - 2 * 24 * 60 * 60_000) / 1000;
    const files = readdirSync(d).filter((n) => n.endsWith(".json"));
    utimesSync(join(d, files[1]!), twoDaysAgo, twoDaysAgo);
    utimesSync(join(d, `${hex}.bin.123.abc.tmp`), twoDaysAgo, twoDaysAgo);
    utimesSync(join(d, "notes.txt"), twoDaysAgo, twoDaysAgo);
    expect(cache.prune()).toBe(2);
    expect(readdirSync(d).sort()).toEqual([files[0]!, "notes.txt", ".gitignore"].sort());
  });
});
