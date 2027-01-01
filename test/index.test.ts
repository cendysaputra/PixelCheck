import { describe, expect, it, vi } from "vitest";
import * as api from "../src/index.js";
import type { CaptureResult } from "../src/capture/page.js";
import { normalizeFrame } from "../src/figma/normalize.js";
import { saveSnapshot } from "../src/figma/snapshot.js";
import { landingFrame } from "./helpers/fixtures.js";
import { landingPage } from "./helpers/landing-page.js";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

describe("public API", () => {
  it("exposes the main building blocks", () => {
    for (const name of ["compare", "runAll", "runCheck", "compareDesign", "capturePage", "fetchDesign", "parseFigmaUrl", "toHtml", "writeReports", "mergeConfig", "PixelCheckError", "applyBaseline", "applyAccepted", "textOverlapIssues", "sidewaysScroll", "isIconLayer", "withStyleName", "readJsonReport", "mergeReports"]) {
      expect(api, name).toHaveProperty(name);
    }
  });

  it("runs checks from a plain object", async () => {
    const path = join(mkdtempSync(join(tmpdir(), "pixelcheck-api-")), "landing.json");
    saveSnapshot(path, { version: 1, source: null, frame: { name: "Landing", width: 1280, height: 720 }, nodes: normalizeFrame(landingFrame()) });
    const capture = vi.fn(
      async (url: string): Promise<CaptureResult> => ({
        url,
        finalUrl: url,
        title: "",
        viewport: { width: 1280, height: 900 },
        screenshot: Buffer.alloc(0),
        elements: landingPage(),
        rootBox: { x: 0, y: 0, width: 1280, height: 900 },
        documentWidth: 1280,
        documentHeight: 900,
        truncated: false,
      }),
    );
    const run = await api.compare({ visual: { enabled: false }, checks: [{ name: "home", url: "http://localhost/", design: path }] }, { capture });
    expect(run.totals.checks).toBe(1);
    expect(run.checks[0]?.issues.length).toBeGreaterThan(0);
  });

  it("rejects an invalid config before doing any work", async () => {
    await expect(api.compare({ failOn: "sometimes" as never, checks: [] })).rejects.toThrow(api.ConfigError);
  });
});
