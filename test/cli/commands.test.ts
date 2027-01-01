import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, describe, expect, it, vi } from "vitest";
import { main } from "../../src/cli/main.js";
import { normalizeFrame } from "../../src/figma/normalize.js";
import { loadSnapshot } from "../../src/figma/snapshot.js";
import { memoryIO } from "../helpers/cli.js";
import { landingFrame } from "../helpers/fixtures.js";

const dir = mkdtempSync(join(tmpdir(), "pixelcheck-cmd-"));
afterAll(() => rmSync(dir, { recursive: true, force: true }));
const link = "https://www.figma.com/design/AbC123/Site?node-id=1-2";

describe("snapshot", () => {
  const fetch = vi.fn(async () => ({
    version: 1,
    source: { fileKey: "AbC123", nodeId: "1:2", fetchedAt: "2026-12-08T00:00:00.000Z" },
    frame: { name: "Landing", width: 1280, height: 720 },
    nodes: normalizeFrame(landingFrame()),
    image: "iVBORw0KGgo=",
  }));

  it("refuses --only and --config without --all, which a single snapshot would ignore", async () => {
    const io = memoryIO(dir, { FIGMA_TOKEN: "figd_test" });
    const code = await main(["snapshot", "--figma", link, "--out", "designs/x.json", "--only", "home"], io, { fetch });
    expect(code).toBe(2);
    expect(io.err()).toContain("--only only works with --all");
  });

  it("saves the frame without ignored layers", async () => {
    const io = memoryIO(dir, { FIGMA_TOKEN: "figd_test" });
    const code = await main(["snapshot", "--figma", link, "--out", "designs/home.json", "--ignore-layer", "Decoration*"], io, { fetch });
    expect(code).toBe(0);
    expect(fetch).toHaveBeenCalledWith(link, expect.objectContaining({ token: "figd_test", withImage: true }));
    const saved = loadSnapshot(join(dir, "designs", "home.json"));
    expect(saved.nodes.some((n) => n.name.startsWith("Decoration"))).toBe(false);
    expect(io.out()).toContain(`Saved "Landing"`);
    expect(io.out()).toContain("with render");
  });

  it("takes the token from standard input", async () => {
    const io = { ...memoryIO(dir), readStdin: async () => "figd_stdin\n" };
    const code = await main(["snapshot", "--figma", link, "--out", "designs/stdin.json", "--token-stdin"], io, { fetch });
    expect(code).toBe(0);
    expect(fetch).toHaveBeenLastCalledWith(link, expect.objectContaining({ token: "figd_stdin" }));
  });

  it("warns that --token is visible in the process list, unless quiet", async () => {
    const io = memoryIO(dir);
    expect(await main(["snapshot", "--figma", link, "--out", "designs/flag.json", "--token", "figd_flag"], io, { fetch })).toBe(0);
    expect(io.err()).toContain("process list");
    expect(io.err()).not.toContain("figd_flag");
    const quiet = memoryIO(dir);
    expect(await main(["snapshot", "--figma", link, "--out", "designs/flag.json", "--token", "figd_flag", "-q"], quiet, { fetch })).toBe(0);
    expect(quiet.err()).toBe("");
  });

  it("refreshes every snapshot in the config with --all", async () => {
    const project = mkdtempSync(join(tmpdir(), "pixelcheck-snap-all-"));
    writeFileSync(
      join(project, "pixelcheck.config.json"),
      JSON.stringify({
        checks: [
          { name: "home", url: "https://x.test/", figma: link, design: "designs/home.json" },
          { name: "about", url: "https://x.test/about", figma: link, design: "designs/about.json" },
          { name: "live", url: "https://x.test/live", figma: link },
        ],
      }),
    );
    const io = memoryIO(project, { FIGMA_TOKEN: "figd_test" });
    expect(await main(["snapshot", "--all", "--only", "about"], io, { fetch })).toBe(0);
    expect(io.out()).toBe(`about: saved "Landing" to ${join("designs", "about.json")}\n`);
    expect(loadSnapshot(join(project, "designs", "about.json")).frame.name).toBe("Landing");
    expect(existsSync(join(project, "designs", "home.json"))).toBe(false);
    const skipped = memoryIO(project, { FIGMA_TOKEN: "figd_test" });
    expect(await main(["snapshot", "--all", "--skip", "home"], skipped, { fetch })).toBe(0);
    expect(existsSync(join(project, "designs", "home.json"))).toBe(false);

    const all = memoryIO(project, { FIGMA_TOKEN: "figd_test" });
    expect(await main(["snapshot", "--all"], all, { fetch })).toBe(0);
    expect(all.out()).toContain("home: saved");
    expect(all.out()).toMatch(/\n\n1 updated, 1 unchanged\.\n$/);
    // Nothing changed in Figma: the files stay byte for byte as they were
    const before = readFileSync(join(project, "designs", "home.json"), "utf8");
    const again = memoryIO(project, { FIGMA_TOKEN: "figd_test" });
    const later = vi.fn(async () => ({ ...(await fetch()), source: { fileKey: "AbC123", nodeId: "1:2", fetchedAt: "2026-12-20T00:00:00.000Z" } }));
    expect(await main(["snapshot", "--all"], again, { fetch: later })).toBe(0);
    expect(again.out()).toContain("home: \"Landing\" has not changed");
    expect(readFileSync(join(project, "designs", "home.json"), "utf8")).toBe(before);
    expect(await main(["snapshot", "--all", "--out", "x.json"], memoryIO(project, { FIGMA_TOKEN: "t" }), { fetch })).toBe(2);
    rmSync(project, { recursive: true, force: true });
  });

  it("refreshes a snapshot file shared by several checks once, and reports in config order", async () => {
    const project = mkdtempSync(join(tmpdir(), "pixelcheck-snap-shared-"));
    writeFileSync(
      join(project, "pixelcheck.config.json"),
      JSON.stringify({
        checks: [
          { name: "hero", url: "https://x.test/", figma: link, design: "designs/landing.json", root: "#hero" },
          { name: "pricing", url: "https://x.test/", figma: link, design: "designs/landing.json", root: "#pricing" },
          { name: "about", url: "https://x.test/about", figma: link, design: "designs/about.json" },
        ],
      }),
    );
    let calls = 0;
    // The first fetch is the slowest, so it finishes last
    const slowFirst = vi.fn(async () => {
      const n = calls++;
      await new Promise((r) => setTimeout(r, n === 0 ? 50 : 0));
      return fetch();
    });
    const io = memoryIO(project, { FIGMA_TOKEN: "figd_test" });
    expect(await main(["snapshot", "--all"], io, { fetch: slowFirst })).toBe(0);
    expect(slowFirst).toHaveBeenCalledTimes(2);
    expect(io.out().split("\n").filter(Boolean)[0]).toBe(`hero, pricing: saved "Landing" to ${join("designs", "landing.json")}`);
    expect(io.out()).toContain("2 updated, 0 unchanged.");
    rmSync(project, { recursive: true, force: true });
  });

  it("reads the token from a .env file with --env-file", async () => {
    writeFileSync(join(dir, ".env.test"), "FIGMA_TOKEN=figd_from_env_file\n");
    const code = await main(["snapshot", "--figma", link, "--out", "designs/env.json", "--env-file", ".env.test"], memoryIO(dir), { fetch });
    expect(code).toBe(0);
    expect(fetch).toHaveBeenLastCalledWith(link, expect.objectContaining({ token: "figd_from_env_file" }));
  });

  it("needs a link, an output file and a token", async () => {
    for (const args of [["snapshot", "--out", "x.json"], ["snapshot", "--figma", link]]) {
      expect(await main(args, memoryIO(dir, { FIGMA_TOKEN: "t" }), { fetch })).toBe(2);
    }
    const io = memoryIO(dir);
    expect(await main(["snapshot", "--figma", link, "--out", "x.json"], io, { fetch })).toBe(2);
    expect(io.err()).toContain("No Figma token");
  });
});

describe("init", () => {
  it("writes a starter config and refuses to overwrite it", async () => {
    const io = memoryIO(dir);
    expect(await main(["init"], io)).toBe(0);
    const config = JSON.parse(readFileSync(join(dir, "pixelcheck.config.json"), "utf8"));
    expect(config.checks[0].figma).toContain("node-id=");
    expect(await main(["init"], memoryIO(dir))).toBe(2);
    writeFileSync(join(dir, "pixelcheck.config.json"), "{}");
    expect(await main(["init", "--force"], memoryIO(dir))).toBe(0);
    expect(readFileSync(join(dir, "pixelcheck.config.json"), "utf8")).toContain('"checks"');
  });

  it("fills in the first check from --url and --figma", async () => {
    const project = mkdtempSync(join(tmpdir(), "pixelcheck-init-"));
    const io = memoryIO(project);
    expect(await main(["init", "--url", "http://localhost:3000/pricing", "--figma", link], io)).toBe(0);
    const config = JSON.parse(readFileSync(join(project, "pixelcheck.config.json"), "utf8"));
    expect(config.checks[0]).toMatchObject({ name: "localhost-3000-pricing", url: "http://localhost:3000/pricing", figma: link });
    expect(io.out()).toContain("Next: set FIGMA_TOKEN, then run pixelcheck compare.");
    const bad = memoryIO(project);
    expect(await main(["init", "--force", "--figma", "https://www.figma.com/design/AbC123/Site"], bad)).toBe(2);
    expect(bad.err()).toContain("Copy link to selection");
    rmSync(project, { recursive: true, force: true });
  });

  it("adds the cache and report folders to an existing .gitignore once", async () => {
    const project = mkdtempSync(join(tmpdir(), "pixelcheck-init-"));
    writeFileSync(join(project, ".gitignore"), "node_modules\n/pixelcheck-report");
    const io = memoryIO(project);
    expect(await main(["init"], io)).toBe(0);
    expect(readFileSync(join(project, ".gitignore"), "utf8")).toBe("node_modules\n/pixelcheck-report\n.pixelcheck-cache/\n");
    expect(io.out()).toContain("Added .pixelcheck-cache/ to .gitignore.");
    expect(await main(["init", "--force"], memoryIO(project))).toBe(0);
    expect(readFileSync(join(project, ".gitignore"), "utf8")).toBe("node_modules\n/pixelcheck-report\n.pixelcheck-cache/\n");
    rmSync(project, { recursive: true, force: true });
  });

  it("shows help for each command", async () => {
    for (const cmd of ["compare", "snapshot", "init", "doctor"]) {
      const io = memoryIO(dir);
      expect(await main([cmd, "--help"], io)).toBe(0);
      expect(io.out()).toContain(`pixelcheck ${cmd}`);
    }
  });
});
