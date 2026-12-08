import { atLeast } from "../compare/severity.js";
import { escapeXml as x } from "./escape.js";
import type { RunReport } from "./types.js";

/**
 * JUnit XML: one test suite per check, one test case per compared layer.
 * Issues at or above failOn become failures; the rest are printed as system-out.
 */
export function toJunit(run: RunReport): string {
  const out = ['<?xml version="1.0" encoding="UTF-8"?>'];
  const failures = run.checks.reduce(
    (n, c) => n + c.issues.filter((i) => run.failOn !== "never" && atLeast(i.severity, run.failOn)).length,
    0,
  );
  out.push(`<testsuites name="pixelcheck" tests="${run.checks.reduce((n, c) => n + Math.max(1, c.summary.layers), 0)}" failures="${failures}">`);

  for (const check of run.checks) {
    const byLayer = new Map<string, typeof check.issues>();
    for (const issue of check.issues) {
      const key = issue.designNodeName ?? "(page)";
      byLayer.set(key, [...(byLayer.get(key) ?? []), issue]);
    }
    const failing = check.issues.filter((i) => run.failOn !== "never" && atLeast(i.severity, run.failOn));
    out.push(
      `  <testsuite name="${x(check.name)}" tests="${Math.max(1, check.summary.layers)}" failures="${failing.length}" time="${(check.durationMs / 1000).toFixed(3)}" timestamp="${x(check.startedAt)}">`,
    );
    const cleanLayers = Math.max(0, check.summary.layers - byLayer.size);
    for (const [layer, issues] of byLayer) {
      out.push(`    <testcase classname="${x(check.name)}" name="${x(layer)}">`);
      for (const i of issues) {
        if (run.failOn !== "never" && atLeast(i.severity, run.failOn)) {
          out.push(`      <failure type="${x(i.kind)}" message="${x(i.message)}">${x(`${i.severity}: ${i.message}`)}</failure>`);
        }
      }
      const rest = issues.filter((i) => run.failOn === "never" || !atLeast(i.severity, run.failOn));
      if (rest.length > 0) {
        out.push(`      <system-out>${x(rest.map((i) => `${i.severity}: ${i.message}`).join("\n"))}</system-out>`);
      }
      out.push("    </testcase>");
    }
    if (cleanLayers > 0 || byLayer.size === 0) {
      out.push(`    <testcase classname="${x(check.name)}" name="${cleanLayers || 1} matching layers"/>`);
    }
    out.push("  </testsuite>");
  }
  out.push("</testsuites>");
  return out.join("\n") + "\n";
}
