import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, describe, expect, it, vi } from "vitest";
import type { CaptureResult } from "../../src/capture/page.js";
import { solidPng, writePng } from "../../src/compare/image.js";
import { main } from "../../src/cli/main.js";
import { normalizeFrame } from "../../src/figma/normalize.js";
import { type DesignSnapshot, saveSnapshot } from "../../src/figma/snapshot.js";
import { memoryIO } from "../helpers/cli.js";
import { landingFrame } from "../helpers/fixtures.js";
import { landingPage } from "../helpers/landing-page.js";

const dir = mkdtempSync(join(tmpdir(), "pixelcheck-main-"));
afterAll(() => rmSync(dir, { recursive: true, force: true }));

const snapshot: DesignSnapshot = {
  version: 1,
  source: { fileKey: "AbC123", nodeId: "1:2", fetchedAt: "2026-12-08T00:00:00.000Z" },
  frame: { name: "Landing", width: 1280, height: 720 },
  nodes: normalizeFrame(landingFrame(), { ignoreLayers: ["Decoration/*"] }),
};
saveSnapshot(join(dir, "landing.json"), snapshot);

const capture = vi.fn(
  async (url: string, _options?: unknown): Promise<CaptureResult> => ({
    url,
    finalUrl: url,
    title: "Landing",
    viewport: { width: 1280, height: 900 },
    screenshot: writePng(solidPng(1280, 900, [255, 255, 255])),
    elements: landingPage(),
    rootBox: { x: 0, y: 0, width: 1280, height: 900 },
    documentWidth: 1280,
    documentHeight: 900,
    truncated: false,
  }),
);

describe("main", () => {
  it("prints help and the version", async () => {
    const io = memoryIO(dir);
    expect(await main([], io)).toBe(0);
    expect(io.out()).toContain("pixelcheck compare");
    const v = memoryIO(dir);
    expect(await main(["--version"], v)).toBe(0);
    expect(v.out()).toMatch(/^\d+\.\d+\.\d+/);
  });

  it("compares a page, writes the report and fails on errors", async () => {
    const io = memoryIO(dir);
    const code = await main(["compare", "--url", "http://localhost:3000", "--design", "landing.json", "--format", "html,md", "-q"], io, { capture });
    expect(code).toBe(1);
    expect(io.out()).toMatch(/1 checks, 1 failed, \d+ errors/);
    expect(existsSync(join(dir, "pixelcheck-report", "report.html"))).toBe(true);
    expect(readFileSync(join(dir, "pixelcheck-report", "report.md"), "utf8")).toContain("Hero Copy");
  });

  it("points to fixes.css when it was written", async () => {
    const io = memoryIO(dir);
    await main(["compare", "--url", "http://localhost:3000", "--design", "landing.json", "--format", "html,css", "--out", "with-css"], io, { capture });
    expect(io.out()).toMatch(/CSS for \d+ issues?: with-css[\\/]fixes\.css\n/);
  });

  it("passes with failOn never and treats bare flags as compare", async () => {
    const io = memoryIO(dir);
    const code = await main(["--url", "http://localhost:3000", "--design", "landing.json", "--fail-on", "never", "-o", "out2"], io, { capture });
    expect(code).toBe(0);
    expect(io.out()).toContain("✔ localhost-3000");
    expect(io.out()).toContain(`Report: ${join("out2", "report.html")}`);
  });

  it("returns 2 with a hint for bad input", async () => {
    const io = memoryIO(dir);
    expect(await main(["deploy"], io)).toBe(2);
    expect(io.err()).toContain('Unknown command "deploy"');
    const io2 = memoryIO(dir);
    expect(await main(["compare", "--url", "http://x", "--figma", "https://www.figma.com/design/K/x?node-id=1-2", "--no-visual"], io2, { capture })).toBe(2);
    expect(io2.err()).toContain("no token");
    expect(io2.err()).toContain("FIGMA_TOKEN");
  });

  it("lists the environment variables in the main help", async () => {
    const io = memoryIO(dir);
    expect(await main(["--help"], io)).toBe(0);
    for (const name of ["FIGMA_TOKEN", "PIXELCHECK_CHROMIUM", "FORCE_COLOR"]) expect(io.out()).toContain(name);
  });

  it("checks the config and lists the checks with --dry-run", async () => {
    const io = memoryIO(dir);
    const failing = vi.fn(async () => {
      throw new Error("must not capture");
    });
    const code = await main(["compare", "--url", "https://qa:pw@staging.test/", "--design", "landing.json", "--root", "#hero", "--dry-run"], io, { capture: failing });
    expect(code).toBe(0);
    expect(failing).not.toHaveBeenCalled();
    expect(io.out()).toContain("1 check would run:");
    expect(io.out()).toContain("https://qa:***@staging.test/ vs snapshot");
    expect(io.out()).toContain("(root #hero)");
    expect(io.out()).not.toContain("pw@");
    const safari = memoryIO(dir);
    await main(["compare", "--url", "http://localhost:3000", "--design", "landing.json", "--browser", "webkit", "--viewport", "390x844", "--dry-run"], safari);
    expect(safari.out()).toContain("(390×844, WebKit (Safari))");
  });

  it("finishes the running check on Ctrl+C, writes the report and exits with 130", async () => {
    let interrupt: () => void = () => {};
    const io = { ...memoryIO(dir), onInterrupt: (fn: () => void) => ((interrupt = fn), () => {}) };
    const two = join(dir, "two.config.json");
    writeFileSync(
      two,
      JSON.stringify({
        formats: ["json"],
        outDir: "stopped",
        visual: { enabled: false },
        checks: [
          { name: "a", url: "http://localhost/a", design: "landing.json" },
          { name: "b", url: "http://localhost/b", design: "landing.json" },
        ],
      }),
    );
    const slow = vi.fn(async (url: string, options?: unknown) => {
      interrupt();
      return capture(url, options);
    });
    expect(await main(["compare", "--config", two], io, { capture: slow })).toBe(130);
    expect(io.err()).toContain("Stopping after the checks that are running");
    expect(io.out()).toContain("Stopped after 1 of 2 checks.");
    const json = JSON.parse(readFileSync(join(dir, "stopped", "report.json"), "utf8"));
    expect(json.checks).toHaveLength(1);
    expect(json.stopped).toEqual({ planned: 2 });
  });

  it("prints GitHub annotations inside GitHub Actions or with --annotations", async () => {
    const inActions = memoryIO(dir, { GITHUB_ACTIONS: "true" });
    await main(["--url", "http://localhost:3000", "--design", "landing.json", "--out", "gh"], inActions, { capture });
    expect(inActions.out()).toMatch(/^::error title=PixelCheck localhost-3000/m);
    const local = memoryIO(dir);
    await main(["--url", "http://localhost:3000", "--design", "landing.json", "--out", "gh"], local, { capture });
    expect(local.out()).not.toContain("::error");
    const flagged = memoryIO(dir);
    await main(["--url", "http://localhost:3000", "--design", "landing.json", "--out", "gh", "--annotations"], flagged, { capture });
    expect(flagged.out()).toContain("::error");
    const off = memoryIO(dir, { GITHUB_ACTIONS: "true" });
    await main(["--url", "http://localhost:3000", "--design", "landing.json", "--out", "gh", "--no-annotations"], off, { capture });
    expect(off.out()).not.toContain("::error");
  });

  it("lists as many issues as --max-issues says, info ones with --show-info", async () => {
    const one = memoryIO(dir);
    await main(["--url", "http://localhost:3000", "--design", "landing.json", "--out", "cut", "--max-issues", "1"], one, { capture });
    expect(one.out()).toMatch(/…and \d+ more in the report/);
    expect(one.out().match(/^  (error|warning) /gm)).toHaveLength(1);
    const info = memoryIO(dir);
    expect(await main(["--url", "http://localhost:3000", "--design", "landing.json", "--out", "cut", "--show-info"], info, { capture })).toBe(1);
    expect(info.err()).not.toContain("pixelcheck:");
    expect(await main(["--url", "http://localhost:3000", "--design", "landing.json", "--max-issues", "lots"], memoryIO(dir), { capture })).toBe(2);
  });

  it("opens the HTML report with --open, except on CI or without the html format", async () => {
    const opened: string[] = [];
    const openFile = (path: string) => opened.push(path);
    await main(["--url", "http://localhost:3000", "--design", "landing.json", "--out", "open", "--open", "-q"], memoryIO(dir), { capture, openFile });
    expect(opened).toEqual([join(dir, "open", "report.html")]);
    await main(["--url", "http://localhost:3000", "--design", "landing.json", "--out", "open", "--open", "-q"], memoryIO(dir, { CI: "true" }), { capture, openFile });
    const noHtml = memoryIO(dir);
    await main(["--url", "http://localhost:3000", "--design", "landing.json", "--out", "open", "--open", "--format", "json"], noHtml, { capture, openFile });
    expect(opened).toHaveLength(1);
    expect(noHtml.err()).toContain("--open needs the html report");
  });

  it("compares with an earlier report.json given with --baseline", async () => {
    const args = ["--url", "http://localhost:3000", "--design", "landing.json", "--out", "base", "--format", "json"];
    const first = memoryIO(dir);
    await main([...args, "--baseline", "base/report.json"], first, { capture });
    expect(first.err()).toContain("No baseline report at");
    expect(first.out()).toMatch(/Compared with base[\\/]report\.json: [1-9]\d* new, 0 fixed \(new checks: localhost-3000\)\./);

    const second = memoryIO(dir);
    await main([...args, "--baseline", "base/report.json"], second, { capture });
    expect(second.out()).toMatch(/Compared with base[\\/]report\.json: 0 new, 0 fixed\./);
    const report = JSON.parse(readFileSync(join(dir, "base", "report.json"), "utf8"));
    expect(report.baseline).toMatchObject({ newIssues: 0, fixed: 0 });
    expect(report.checks[0].issues.every((i: { isNew: boolean }) => i.isNew === false)).toBe(true);

    // The landing page has errors, all of them in the baseline already
    expect(await main([...args, "--baseline", "base/report.json"], memoryIO(dir), { capture })).toBe(1);
    expect(await main([...args, "--baseline", "base/report.json", "--fail-on-new"], memoryIO(dir), { capture })).toBe(0);
    expect(await main([...args, "--fail-on-new"], memoryIO(dir), { capture })).toBe(2);

    writeFileSync(join(dir, "not-a-report.json"), '{"hello":1}');
    expect(await main([...args, "--baseline", "not-a-report.json"], memoryIO(dir), { capture })).toBe(2);
  });

  it("suggests the command that was meant", async () => {
    const io = memoryIO(dir);
    expect(await main(["comapre"], io)).toBe(2);
    expect(io.err()).toContain('Unknown command "comapre".');
    expect(io.err()).toContain('Did you mean "compare"?');
  });

  it("returns 3 when the page cannot be captured", async () => {
    const { CaptureError } = await import("../../src/errors.js");
    const io = memoryIO(dir);
    const failing = vi.fn(async () => {
      throw new CaptureError("net::ERR_CONNECTION_REFUSED at http://localhost:9", "Is the dev server running?");
    });
    expect(await main(["--url", "http://localhost:9", "--design", "landing.json", "--out", "broken"], io, { capture: failing })).toBe(3);
    expect(io.err()).toContain("ERR_CONNECTION_REFUSED");
    expect(io.out()).toContain("could not run");
    expect(io.out()).toContain("Is the dev server running?");
    // The report is still written, so CI artifacts show what went wrong
    const json = JSON.parse(readFileSync(join(dir, "broken", "report.json"), "utf8"));
    expect(json.totals).toMatchObject({ checks: 1, failed: 1, notRun: 1 });
    expect(json.checks[0].error.message).toContain("ERR_CONNECTION_REFUSED");
  });

  it("checks again when a watched file changes, and stops on Ctrl+C", async () => {
    const io = memoryIO(dir);
    let interrupt = () => {};
    io.onInterrupt = (fn) => {
      interrupt = fn;
      return () => {};
    };
    let changed: (file: string) => void = () => {};
    const watch = vi.fn((_dirs: string[], onChange: (file: string) => void) => {
      changed = onChange;
      return () => {};
    });
    let runs = 0;
    const counting = vi.fn(async (url: string, options?: unknown) => {
      runs++;
      return capture(url, options);
    });
    const done = main(["compare", "--url", "http://localhost:3000", "--design", "landing.json", "--out", "watched", "--watch", "."], io, { capture: counting, watch });
    await vi.waitFor(() => expect(watch).toHaveBeenCalled());
    expect(runs).toBe(1);
    // Changes to the report folder and node_modules do not count
    changed(join(dir, "watched", "report.html"));
    changed(join(dir, "node_modules", "x.js"));
    await new Promise((r) => setTimeout(r, 400));
    expect(runs).toBe(1);
    changed(join(dir, "style.css"));
    changed(join(dir, "style.css"));
    await vi.waitFor(() => expect(runs).toBe(2), { timeout: 2000 });
    interrupt();
    expect(await done).toBe(1);
    expect(io.out()).toContain("Watching . for changes. Press Ctrl+C to stop.");
    expect(io.out()).toMatch(/\n\d\d:\d\d:\d\d style\.css changed; checking again\.\n/);
    // The second run is compared with the first
    expect(io.out().split("style.css changed")[1]).toContain("Compared with the last run: 0 new, 0 fixed.");
    expect(io.out().split("style.css changed")[0]).not.toContain("Compared with");
  });
});

