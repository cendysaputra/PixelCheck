// Try PixelCheck without a Figma account: compare the demo page in test/fixtures
// with a saved copy of its Figma frame. The page has three planted mistakes.
//   npm run demo   → open demo-report/report.html
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { main, processIO } from "../dist/cli/index.js";
import { normalizeFrame, saveSnapshot } from "../dist/index.js";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const fixtures = join(root, "test", "fixtures");
const nodes = JSON.parse(readFileSync(join(fixtures, "figma", "landing-nodes.json"), "utf8"));
const frame = Object.values(nodes.nodes)[0].document;

const design = join(mkdtempSync(join(tmpdir(), "pixelcheck-demo-")), "landing.json");
saveSnapshot(design, {
  version: 1,
  source: null,
  frame: { name: frame.name, width: frame.absoluteBoundingBox.width, height: frame.absoluteBoundingBox.height },
  nodes: normalizeFrame(frame, { ignoreLayers: ["Decoration/*"] }),
});

const page = pathToFileURL(join(fixtures, "site", "landing.html")).href;
process.exitCode = await main(
  ["compare", "--url", page, "--design", design, "--name", "demo", "--viewport", "1280x720", "--out", join(root, "demo-report"), "--format", "html,json,markdown", "--fail-on", "never"],
  processIO(),
);
