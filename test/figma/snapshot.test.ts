import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { normalizeFrame } from "../../src/figma/normalize.js";
import { type DesignSnapshot, filterIgnoredLayers, loadSnapshot, saveSnapshot } from "../../src/figma/snapshot.js";
import { landingFrame } from "../helpers/fixtures.js";

const nodes = normalizeFrame(landingFrame());
const snapshot: DesignSnapshot = {
  version: 1,
  source: { fileKey: "KEY", nodeId: "1:2", fetchedAt: "2026-12-08T00:00:00Z" },
  frame: { name: "Landing", width: 1280, height: 720 },
  nodes,
};

describe("snapshot files", () => {
  it("round-trips through disk", () => {
    const path = join(mkdtempSync(join(tmpdir(), "snap-")), "nested", "landing.json");
    saveSnapshot(path, snapshot);
    expect(loadSnapshot(path)).toEqual(snapshot);
  });

  it("rejects wrong versions and broken files", () => {
    const dir = mkdtempSync(join(tmpdir(), "snap-"));
    const old = join(dir, "old.json");
    writeFileSync(old, JSON.stringify({ ...snapshot, version: 0 }));
    expect(() => loadSnapshot(old)).toThrow(/version 0/);
    const broken = join(dir, "broken.json");
    writeFileSync(broken, "nope");
    expect(() => loadSnapshot(broken)).toThrow(/Cannot read design snapshot/);
    const empty = join(dir, "empty.json");
    writeFileSync(empty, JSON.stringify({ version: 1 }));
    expect(() => loadSnapshot(empty)).toThrow(/missing frame or nodes/);
  });
});

describe("filterIgnoredLayers", () => {
  it("drops matching layers and their children but never the frame", () => {
    const kept = filterIgnoredLayers(nodes, ["CTA", "Landing"]);
    const names = kept.map((n) => n.name);
    expect(names).toContain("Landing");
    expect(names).not.toContain("CTA");
    expect(names).not.toContain("CTA Label");
    expect(names).toContain("Hero Title");
  });

  it("returns the same list without patterns", () => {
    expect(filterIgnoredLayers(nodes, undefined)).toBe(nodes);
  });
});
