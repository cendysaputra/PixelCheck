import { summarize } from "../../src/compare/summary.js";
import type { Issue } from "../../src/types.js";
import type { CheckReport } from "../../src/report/types.js";

export const SAMPLE_ISSUES: Issue[] = [
  {
    kind: "color",
    severity: "error",
    message: "Text color is #6b7280, design has #4b5563 (ΔE 9.1).",
    designNodeId: "1:7",
    designNodeName: "Hero Copy",
    elementSelector: "p.copy",
    expected: "#4b5563",
    actual: "#6b7280",
    delta: 9.1,
    box: { x: 120, y: 260, width: 560, height: 56 },
  },
  {
    kind: "radius",
    severity: "warning",
    message: "Corner radius is 6px, design has 8px.",
    designNodeId: "1:8",
    designNodeName: "CTA <primary>",
    elementSelector: "a.cta",
    expected: "8px",
    actual: "6px",
    delta: 2,
    box: { x: 120, y: 340, width: 160, height: 48 },
  },
  { kind: "missing", severity: "info", message: "Decoration layer not found on the page.", designNodeName: "Grid" },
];

export function sampleCheck(overrides: Partial<CheckReport> = {}): CheckReport {
  const issues = overrides.issues ?? SAMPLE_ISSUES;
  return {
    name: "landing",
    url: "http://localhost:3000/",
    finalUrl: "http://localhost:3000/",
    title: "Landing",
    design: {
      source: { fileKey: "AbC123", nodeId: "1:2", fileName: "Site", fetchedAt: "2026-12-08T00:00:00.000Z" },
      frame: { name: "Landing", width: 1280, height: 720 },
      link: "https://www.figma.com/design/AbC123/?node-id=1-2",
    },
    viewport: { width: 1280, height: 900 },
    startedAt: "2026-12-08T01:00:00.000Z",
    durationMs: 4200,
    summary: summarize(issues, 10, 9),
    issues,
    matches: [{ designId: "1:7", designName: "Hero Copy", selector: "p.copy", method: "text", score: 0.97 }],
    unmatched: [{ id: "1:12", name: "Grid", type: "vector", box: { x: 0, y: 0, width: 1280, height: 720 } }],
    notes: [],
    ...overrides,
  };
}

/** A check that could not run */
export function brokenCheck(name = "pricing"): CheckReport {
  return sampleCheck({
    name,
    title: "",
    design: { source: null, frame: { name: "", width: 0, height: 0 } },
    issues: [],
    summary: { ...summarize([], 0, 0), score: 0 },
    matches: [],
    unmatched: [],
    error: { message: "https://x.test/pricing answered with HTTP 502.", hint: "Check the URL." },
  });
}
