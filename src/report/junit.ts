import { atLeast } from "../compare/severity.js";
import type { Issue } from "../types.js";
import { escapeXml as x } from "./escape.js";
import type { RunReport } from "./types.js";

const PAGE = "(page)";

/** JUnit XML report. `tests` and `failures` count the testcase elements written, so CI views add up. */
export function toJunit(run: RunReport): string {
  const suites: string[] = [];
  let tests = 0;
  let failures = 0;
  let errors = 0;

  for (const check of run.checks) {
    if (check.error) {
      const text = check.error.hint ? `${check.error.message}\n${check.error.hint}` : check.error.message;
      suites.push(
        `  <testsuite name="${x(check.name)}" tests="1" failures="0" errors="1" time="0.000" timestamp="${x(check.startedAt)}">`,
        `    <testcase classname="${x(check.name)}" name="page">`,
        `      <error type="not-run" message="${x(check.error.message)}">${x(text)}</error>`,
        "    </testcase>",
        "  </testsuite>",
      );
      tests += 1;
      errors += 1;
      continue;
    }
    const level = check.failOn ?? run.failOn;
    const fails = (i: Issue) => level !== "never" && atLeast(i.severity, level);
    const byLayer = new Map<string, typeof check.issues>();
    for (const issue of check.issues) {
      const key = issue.designNodeName ?? PAGE;
      const list = byLayer.get(key);
      if (list) list.push(issue);
      else byLayer.set(key, [issue]);
    }
    // Page-wide issues (the pixel diff) belong to no layer, so they do not make a layer unclean
    const layersWithIssues = [...byLayer.keys()].filter((k) => k !== PAGE).length;
    const cleanLayers = Math.max(0, check.summary.layers - layersWithIssues);
    const cases: string[] = [];
    let failed = 0;
    for (const [layer, issues] of byLayer) {
      cases.push(`    <testcase classname="${x(check.name)}" name="${x(layer)}">`);
      if (issues.some(fails)) failed += 1;
      for (const i of issues) {
        if (fails(i)) {
          cases.push(`      <failure type="${x(i.kind)}" message="${x(i.message)}">${x(failureBody(i))}</failure>`);
        }
      }
      const rest = issues.filter((i) => !fails(i));
      if (rest.length > 0) {
        cases.push(`      <system-out>${x(rest.map((i) => `${i.severity}: ${i.message}`).join("\n"))}</system-out>`);
      }
      cases.push("    </testcase>");
    }
    let count = byLayer.size;
    if (cleanLayers > 0 || byLayer.size === 0) {
      cases.push(`    <testcase classname="${x(check.name)}" name="${cleanLayers || 1} matching layers"/>`);
      count += 1;
    }
    suites.push(
      `  <testsuite name="${x(check.name)}" tests="${count}" failures="${failed}" time="${(check.durationMs / 1000).toFixed(3)}" timestamp="${x(check.startedAt)}">`,
      ...cases,
    );
    // Notes (fonts that fell back, a login page, JavaScript errors) show in the suite's output
    if (check.notes.length > 0) suites.push(`    <system-out>${x(check.notes.map((n) => `note: ${n}`).join("\n"))}</system-out>`);
    suites.push("  </testsuite>");
    tests += count;
    failures += failed;
  }
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    `<testsuites name="pixelcheck" tests="${tests}" failures="${failures}"${errors ? ` errors="${errors}"` : ""}>`,
    ...suites,
    "</testsuites>",
  ].join("\n") + "\n";
}

/** Body of a failure: what a CI test view shows when the row is opened */
function failureBody(i: Issue): string {
  const lines = [`${i.severity}: ${i.message}`];
  if (i.expected !== undefined) lines.push(`design: ${i.expected}`);
  if (i.actual !== undefined) lines.push(`page:   ${i.actual}`);
  if (i.elementSelector) lines.push(`element: ${i.elementSelector}`);
  if (i.designStyle) lines.push(`figma style: ${i.designStyle}`);
  if (i.cssFix) lines.push(`fix: ${i.cssFix}`);
  return lines.join("\n");
}
