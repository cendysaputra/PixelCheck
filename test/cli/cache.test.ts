import { existsSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { main } from "../../src/cli/main.js";
import { DiskCache } from "../../src/figma/cache.js";
import { memoryIO } from "../helpers/cli.js";

const dir = mkdtempSync(join(tmpdir(), "pixelcheck-cache-cmd-"));
afterAll(() => rmSync(dir, { recursive: true, force: true }));

describe("cache", () => {
  it("shows, then clears, the cached Figma responses and nothing else", async () => {
    const cache = new DiskCache(join(dir, ".pixelcheck-cache"), 60);
    cache.setJson("a", { x: 1 });
    cache.setBuffer("b", Buffer.alloc(2048));
    writeFileSync(join(dir, ".pixelcheck-cache", "notes.txt"), "mine");

    const info = memoryIO(dir);
    expect(await main(["cache"], info)).toBe(0);
    expect(info.out()).toMatch(/^\.pixelcheck-cache: 2 cached Figma responses, 2\.\d KB\.\n$/);

    const clear = memoryIO(dir);
    expect(await main(["cache", "clear"], clear)).toBe(0);
    expect(clear.out()).toBe("Removed 2 cached Figma responses from .pixelcheck-cache.\n");
    expect(existsSync(join(dir, ".pixelcheck-cache", "notes.txt"))).toBe(true);
    expect(existsSync(join(dir, ".pixelcheck-cache", ".gitignore"))).toBe(true);

    const empty = memoryIO(dir);
    await main(["cache", "info"], empty);
    expect(empty.out()).toBe("Nothing cached in .pixelcheck-cache.\n");
  });

  it("follows PIXELCHECK_CACHE_DIR and refuses unknown actions", async () => {
    const io = memoryIO(dir, { PIXELCHECK_CACHE_DIR: "elsewhere" });
    await main(["cache"], io);
    expect(io.out()).toBe("Nothing cached in elsewhere.\n");
    expect(await main(["cache", "purge"], memoryIO(dir))).toBe(2);
  });
});
