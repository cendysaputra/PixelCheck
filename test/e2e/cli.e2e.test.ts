import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { afterAll, describe, expect, it } from "vitest";
import { main } from "../../src/cli/main.js";
import { normalizeFrame } from "../../src/figma/normalize.js";
import { saveSnapshot } from "../../src/figma/snapshot.js";
import { hasChromium } from "../helpers/browser.js";
import { memoryIO } from "../helpers/cli.js";
import { FIXTURES, landingFrame } from "../helpers/fixtures.js";

const dir = mkdtempSync(join(tmpdir(), "pixelcheck-e2e-cli-"));
afterAll(() => rmSync(dir, { recursive: true, force: true }));

describe.skipIf(!hasChromium())("pixelcheck compare (Chromium)", () => {
  it("finds the planted mismatches on the demo page", async () => {
    saveSnapshot(join(dir, "landing.json"), {
      version: 1,
      source: { fileKey: "Demo", nodeId: "1:2", fetchedAt: "2026-12-08T00:00:00.000Z" },
      frame: { name: "Landing", width: 1280, height: 720 },
      nodes: normalizeFrame(landingFrame(), { ignoreLayers: ["Decoration/*"] }),
    });
    const url = pathToFileURL(join(FIXTURES, "site", "landing.html")).href;
    const io = memoryIO(dir);
    const code = await main(
      ["compare", "--url", url, "--design", "landing.json", "--name", "demo", "--viewport", "1280x720", "--format", "json,html"],
      io,
    );
    expect(io.err()).not.toContain("unexpected error");
    expect(code).toBe(1);

    const report = JSON.parse(readFileSync(join(dir, "pixelcheck-report", "report.json"), "utf8"));
    const issues: Array<{ kind: string; designNodeName?: string }> = report.checks[0].issues;
    const has = (kind: string, layer: string) => issues.some((i) => i.kind === kind && i.designNodeName === layer);
    expect(has("color", "Hero Copy")).toBe(true);
    expect(has("letter-spacing", "Hero Title")).toBe(true);
    expect(has("radius", "CTA")).toBe(true);
    expect(report.checks[0].images.page).toBe("demo/page.png");
    expect(readFileSync(join(dir, "pixelcheck-report", "report.html"), "utf8")).toContain("Hero Copy");
  });
});
