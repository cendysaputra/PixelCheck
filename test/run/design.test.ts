import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, describe, expect, it, vi } from "vitest";
import { ConfigError } from "../../src/errors.js";
import { normalizeFrame } from "../../src/figma/normalize.js";
import { type DesignSnapshot, saveSnapshot } from "../../src/figma/snapshot.js";
import { loadDesign } from "../../src/run/design.js";
import { landingFrame } from "../helpers/fixtures.js";

const dir = mkdtempSync(join(tmpdir(), "pixelcheck-design-"));
afterAll(() => rmSync(dir, { recursive: true, force: true }));

const snapshot: DesignSnapshot = {
  version: 1,
  source: null,
  frame: { name: "Landing", width: 1280, height: 720 },
  nodes: normalizeFrame(landingFrame()),
};

describe("loadDesign", () => {
  it("reads a snapshot and drops ignored layers", async () => {
    const path = join(dir, "landing.json");
    saveSnapshot(path, snapshot);
    const design = await loadDesign(
      { name: "landing", url: "http://x", design: path, ignoreLayers: ["Decoration*"] },
      { withImage: false },
    );
    expect(design.frame.width).toBe(1280);
    expect(design.nodes.some((n) => n.name.startsWith("Decoration"))).toBe(false);
    expect(design.nodes.some((n) => n.name === "Hero Title")).toBe(true);
  });

  it("marks the check's dynamic text layers", async () => {
    const path = join(dir, "dynamic.json");
    saveSnapshot(path, snapshot);
    const design = await loadDesign({ name: "landing", url: "http://x", design: path, dynamicText: ["Hero T*"] }, { withImage: false });
    expect(design.nodes.find((n) => n.name === "Hero Title")?.dynamicText).toBe(true);
    expect(design.nodes.find((n) => n.name === "Hero Copy")?.dynamicText).toBeUndefined();
  });

  it("lists ignoreLayers and dynamicText entries that look like a typo of a layer name", async () => {
    const path = join(dir, "unused.json");
    saveSnapshot(path, snapshot);
    const design = await loadDesign(
      { name: "landing", url: "http://x", design: path, ignoreLayers: ["Nav", "Decoraton/*"], dynamicText: ["Hero Titel", "Price"] },
      { withImage: false },
    );
    // "Price" names no layer and looks like none, so it is left alone: shared lists name layers only some frames have
    expect(design.unusedPatterns).toEqual([{ pattern: "Decoraton/*", suggestion: "Decoration/*" }, { pattern: "Hero Titel", suggestion: "Hero Title" }]);
    const clean = await loadDesign({ name: "landing", url: "http://x", design: path, ignoreLayers: ["Decoration*"] }, { withImage: false });
    expect(clean.unusedPatterns).toBeUndefined();
  });

  it("fetches from Figma with the token", async () => {
    const fetch = vi.fn(async () => snapshot);
    const link = "https://www.figma.com/design/AbC123/Site?node-id=1-2";
    await loadDesign({ name: "landing", url: "http://x", figma: link }, { token: "t", withImage: true, fetch });
    expect(fetch).toHaveBeenCalledWith(link, expect.objectContaining({ token: "t", withImage: true }));
  });

  it("explains a missing token or design source", async () => {
    const noToken = loadDesign({ name: "a", url: "http://x", figma: "https://www.figma.com/design/K/x?node-id=1-2" }, { withImage: false });
    await expect(noToken).rejects.toThrow(ConfigError);
    await expect(noToken).rejects.toThrow(/no token/);
    await expect(loadDesign({ name: "b", url: "http://x" }, { withImage: false })).rejects.toThrow(/figma link or a design snapshot/);
  });
});
