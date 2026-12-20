import { atLeast } from "../compare/severity.js";
import type { Issue } from "../types.js";
import { escapeXml as x } from "./escape.js";
import type { RunReport } from "./types.js";

const PAGE = "(page)";

/** JUnit XML report */
export function toJunit(run: RunReport): string {
  const out = ['<?xml version="1.0" encoding="UTF-8"?>'];
  const { failOn } = run;
  const fails = (i: Issue) => failOn !== "never" && atLeast(i.severity, failOn);
  const failures = run.checks.reduce((n, c) => n + c.issues.filter(fails).length, 0);
  const notRun = run.checks.filter((c) => c.error).length;
  out.push(
    `<testsuites name="pixelcheck" tests="${run.checks.reduce((n, c) => n + Math.max(1, c.summary.layers), 0)}" failures="${failures}"${notRun ? ` errors="${notRun}"` : ""}>`,
  );

  for (const check of run.checks) {
    if (check.error) {
      const text = check.error.hint ? `${check.error.message}\n${check.error.hint}` : check.error.message;
      out.push(
        `  <testsuite name="${x(check.name)}" tests="1" failures="0" errors="1" time="0.000" timestamp="${x(check.startedAt)}">`,
        `    <testcase classname="${x(check.name)}" name="page">`,
        `      <error type="not-run" message="${x(check.error.message)}">${x(text)}</error>`,
        "    </testcase>",
        "  </testsuite>",
      );
      continue;
    }
    const byLayer = new Map<string, typeof check.issues>();
    for (const issue of check.issues) {
      const key = issue.designNodeName ?? PAGE;
      const list = byLayer.get(key);
      if (list) list.push(issue);
      else byLayer.set(key, [issue]);
    }
    const failing = check.issues.filter(fails);
    out.push(
      `  <testsuite name="${x(check.name)}" tests="${Math.max(1, check.summary.layers)}" failures="${failing.length}" time="${(check.durationMs / 1000).toFixed(3)}" timestamp="${x(check.startedAt)}">`,
    );
    // Page-wide issues (the pixel diff) belong to no layer, so they do not make a layer unclean
    const layersWithIssues = [...byLayer.keys()].filter((k) => k !== PAGE).length;
    const cleanLayers = Math.max(0, check.summary.layers - layersWithIssues);
    for (const [layer, issues] of byLayer) {
      out.push(`    <testcase classname="${x(check.name)}" name="${x(layer)}">`);
      for (const i of issues) {
        if (fails(i)) {
          out.push(`      <failure type="${x(i.kind)}" message="${x(i.message)}">${x(failureBody(i))}</failure>`);
        }
      }
      const rest = issues.filter((i) => !fails(i));
      if (rest.length > 0) {
        out.push(`      <system-out>${x(rest.map((i) => `${i.severity}: ${i.message}`).join("\n"))}</system-out>`);
      }
      out.push("    </testcase>");
    }
    if (cleanLayers > 0 || byLayer.size === 0) {
      out.push(`    <testcase classname="${x(check.name)}" name="${cleanLayers || 1} matching layers"/>`);
    }
    // Notes (fonts that fell back, a login page, JavaScript errors) show in the suite's output
    if (check.notes.length > 0) out.push(`    <system-out>${x(check.notes.map((n) => `note: ${n}`).join("\n"))}</system-out>`);
    out.push("  </testsuite>");
  }
  out.push("</testsuites>");
  return out.join("\n") + "\n";
}

/** Body of a failure: what a CI test view shows when the row is opened */
function failureBody(i: Issue): string {
  const lines = [`${i.severity}: ${i.message}`];
  if (i.expected !== undefined) lines.push(`design: ${i.expected}`);
  if (i.actual !== undefined) lines.push(`page:   ${i.actual}`);
  if (i.elementSelector) lines.push(`element: ${i.elementSelector}`);
  return lines.join("\n");
}
