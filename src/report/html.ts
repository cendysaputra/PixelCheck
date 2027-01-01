import { cssFixSheet } from "./css-fixes.js";
import { figmaNodeLink } from "../figma/url.js";
import type { ImageFiles } from "./json.js";
import type { Issue } from "../types.js";
import { escapeHtml as h, slugify } from "./escape.js";
import { REPORT_CSS, REPORT_JS } from "./html-assets.js";
import { checkReportFailed } from "./totals.js";
import type { CheckImages, CheckReport, RunReport } from "./types.js";
import { plural } from "./words.js";

const VIEWS: Array<{ key: keyof CheckImages; label: string }> = [
  { key: "page", label: "Page" },
  { key: "design", label: "Design" },
  { key: "overlay", label: "Overlay" },
  { key: "diff", label: "Pixel diff" },
];

function dataUri(png: Buffer): string {
  return `data:image/png;base64,${png.toString("base64")}`;
}

/** PNG header size */
export function pngSize(png: Buffer): { width: number; height: number } {
  if (png.length < 24 || png.toString("ascii", 12, 16) !== "IHDR") return { width: 0, height: 0 };
  return { width: png.readUInt32BE(16), height: png.readUInt32BE(20) };
}

function scoreClass(score: number): string {
  return score >= 90 ? "good" : score >= 70 ? "mid" : "bad";
}

/** Value with swatch */
function value(v: Issue["expected"]): string {
  if (v === undefined || v === "") return "";
  const text = h(v);
  return /^#[0-9a-f]{3,8}$/i.test(String(v)) ? `<span class="swatch" style="background:${text}"></span><code>${text}</code>` : `<code>${text}</code>`;
}

function issueBoxes(check: CheckReport, width: number, height: number): string {
  const pct = (n: number, of: number) => `${((n / of) * 100).toFixed(3)}%`;
  return check.issues
    .map((issue, idx) => {
      const b = issue.box;
      if (!b || isWholeFrame(issue, check) || b.width <= 0 || b.height <= 0) return "";
      return `<div class="box ${issue.severity}" data-issue="${idx}" title="${h(issue.message)}" style="left:${pct(b.x, width)};top:${pct(b.y, height)};width:${pct(b.width, width)};height:${pct(b.height, height)}"></div>`;
    })
    .join("");
}

/** Where each image of a check is read from: a file next to the report, or the image inline */
type ImageSource = (key: "design" | "page" | "diff" | "overlay", png: Buffer) => string;

function viewer(check: CheckReport, source: ImageSource = (_key, png) => dataUri(png)): string {
  const images = check.images;
  if (!images) return `<div class="viewer muted">No screenshots in this report.</div>`;
  const views = VIEWS.filter((v) => images[v.key]);
  const tabs =
    views.map((v, i) => `<button type="button" data-view="${v.key}" aria-pressed="${i === 0}">${v.label}</button>`).join("") +
    // Built in the browser from the two screenshots above, so it adds no image data
    (images.design ? `<button type="button" data-view="swipe" aria-pressed="false" title="Drag to uncover the design over the page">Swipe</button>` : "");
  const imgs = views
    // Decoding off the main thread keeps a report with many full-page screenshots responsive
    .map((v, i) => `<img data-view="${v.key}" alt="${v.label}" decoding="async"${i === 0 ? "" : ' loading="lazy" hidden'} src="${h(source(v.key, images[v.key]!))}">`)
    .join("");
  const size = pngSize(images.page);
  const zoom = images.design ? `<div class="zoom" hidden><figure><figcaption>Design</figcaption><canvas data-of="design"></canvas></figure><figure><figcaption>Page</figcaption><canvas data-of="page"></canvas></figure></div>` : "";
  return `<div class="viewer"><div class="tabs">${tabs}</div><div class="stage"><div class="frame">${imgs}${images.design ? `<div class="swipe" hidden></div>` : ""}${size.width > 0 ? `<div class="boxes">${issueBoxes(check, size.width, size.height)}</div>` : ""}</div></div>${zoom}</div>`;
}

/** The pixel diff's own issue covers the whole frame; a box for it would only frame the screenshot */
function isWholeFrame(issue: Issue, check: CheckReport): boolean {
  const b = issue.box;
  return issue.kind === "visual" && (!b || (b.x === 0 && b.y === 0 && (!check.visual || (b.width >= check.visual.width && b.height >= check.visual.height))));
}

/** The issue's area in screenshot pixels, for the close-up the report draws when a row is opened */
function boxAttr(issue: Issue, check: CheckReport): string {
  const b = issue.box;
  if (!b || isWholeFrame(issue, check) || b.width <= 0 || b.height <= 0) return "";
  return ` data-box="${[b.x, b.y, b.width, b.height].map((n) => Math.round(n)).join(",")}"`;
}

/** The layer's name, linked to the layer in Figma when the report knows the file */
function layerCell(issue: Issue, check: CheckReport): string {
  const name = h(issue.designNodeName ?? "");
  const file = check.design.source?.fileKey;
  if (!name || !file || !issue.designNodeId) return name;
  return `<a href="${h(figmaNodeLink(file, issue.designNodeId))}" target="_blank" rel="noopener" title="Open this layer in Figma">${name}</a>`;
}

function issueTable(check: CheckReport): string {
  if (check.issues.length === 0) return `<div class="issues"><p>No differences found. 🎉</p></div>`;
  const counts = { error: 0, warning: 0, info: 0 };
  for (const i of check.issues) counts[i.severity]++;
  const fresh = check.issues.filter((i) => i.isNew).length;
  const filters = [`<button type="button" data-filter="all" aria-pressed="true">All ${check.issues.length}</button>`]
    .concat((["error", "warning", "info"] as const).filter((s) => counts[s] > 0).map((s) => `<button type="button" data-filter="${s}" aria-pressed="false">${s} ${counts[s]}</button>`))
    .concat(check.baseline && fresh > 0 ? [`<button type="button" data-filter="new" aria-pressed="false">new ${fresh}</button>`] : [])
    .join("");
  const rows = check.issues
    .map(
      (i, idx) => `<tr class="issue" tabindex="0" data-issue="${idx}" data-severity="${i.severity}" data-kind="${h(i.kind)}"${i.isNew ? ' data-new="true"' : ""}${boxAttr(i, check)}>
<td><span class="pill ${i.severity}">${i.severity}</span>${i.isNew ? ' <span class="pill new" title="Not in the baseline report">new</span>' : ""}</td>
<td>${layerCell(i, check)}${i.elementSelector ? `<br><code class="muted">${h(i.elementSelector)}</code> <button type="button" class="copy" data-copy="${h(i.elementSelector)}" title="Copy selector" aria-label="Copy selector">Copy</button>` : ""}</td>
<td>${h(i.message)}</td><td>${value(i.expected)}${i.cssFix ? ` <button type="button" class="copy" data-copy="${h(i.cssFix)}" title="Copy ${h(i.cssFix)}" aria-label="Copy CSS">Copy CSS</button>` : ""}</td><td>${value(i.actual)}</td></tr>`,
    )
    .join("\n");
  const search = check.issues.length > 8 ? `<input type="search" class="search" placeholder="Find layer, selector or text" aria-label="Find issues">` : "";
  return `<div class="issues"><div class="filters">${filters}${search}</div><table><thead><tr><th>Severity</th><th>Layer</th><th>Issue</th><th>Design</th><th>Page</th></tr></thead><tbody>${rows}</tbody></table></div>`;
}

/** Unique, valid anchor ids for the checks, in order */
function anchorIds(checks: CheckReport[]): string[] {
  const used = new Set<string>();
  return checks.map((c) => {
    const base = `check-${slugify(c.name)}`;
    let id = base;
    for (let n = 2; used.has(id); n++) id = `${base}-${n}`;
    used.add(id);
    return id;
  });
}

/** Links to each check, for runs with more than one */
function toc(run: RunReport, ids: string[]): string {
  if (run.checks.length < 2) return "";
  const items = run.checks.map((c, i) => {
    const mark = c.error ? "⛔" : checkReportFailed(c, run.failOn) ? "✖" : "✔";
    // How much each check has, so the worst page is easy to find in a long run
    const counts = c.error
      ? "could not run"
      : [c.summary.errors && plural(c.summary.errors, "error"), c.summary.warnings && plural(c.summary.warnings, "warning")].filter(Boolean).join(", ") || "no issues";
    return `<li><a href="#${ids[i]}">${mark} ${h(c.name)}</a> <span class="muted">${counts}</span></li>`;
  });
  return `<nav class="toc" aria-label="Checks"><ul>${items.join("")}</ul></nav>`;
}

function notRunSection(check: CheckReport, id: string): string {
  const error = check.error!;
  return `<section class="check not-run" id="${id}">
<div class="check-head">
<div class="score bad" title="The check could not run">!</div>
<div><h2>⛔ ${h(check.name)} <span class="muted">could not run</span></h2>
<div class="muted"><a href="${h(check.url)}" target="_blank" rel="noopener">${h(check.url)}</a></div></div>
</div>
<div class="run-error"><p>${h(error.message)}</p>${error.hint ? `<p class="muted">${h(error.hint)}</p>` : ""}</div>
</section>`;
}

/** Issues per kind, most first: shows at a glance whether a page is off in colour, spacing or type */
function kindSummary(check: CheckReport): string {
  const kinds = Object.entries(check.summary.byKind).sort((a, b) => (b[1] ?? 0) - (a[1] ?? 0));
  if (kinds.length < 2) return "";
  return `<div class="kinds muted">${kinds.map(([kind, n]) => `<button type="button" class="kind" data-kind="${h(kind)}" aria-pressed="false" title="Show only ${h(kind)} issues">${h(kind)} ${n}</button>`).join(" · ")}</div>`;
}

function checkSection(check: CheckReport, run: RunReport, id: string, files?: ImageFiles[string]): string {
  if (check.error) return notRunSection(check, id);
  const s = check.summary;
  const failed = checkReportFailed(check, run.failOn);
  const design = check.design.link
    ? `<a href="${h(check.design.link)}" target="_blank" rel="noopener">${h(check.design.frame.name)}</a>`
    : h(check.design.frame.name);
  const notes = check.notes.length ? `<ul class="notes">${check.notes.map((n) => `<li>${h(n)}</li>`).join("")}</ul>` : "";
  const METHOD: Record<string, string> = { hint: "tagged", selector: "tagged", text: "by text", geometry: "by position" };
  const paired = check.matches.length
    ? `<details><summary>How ${plural(check.matches.length, "layer")} ${check.matches.length === 1 ? "was" : "were"} paired with the page</summary><table><thead><tr><th>Layer</th><th>Element</th><th>How</th></tr></thead><tbody>${check.matches
        .map((m) => `<tr><td>${h(m.designName)}</td><td><code>${h(m.selector)}</code></td><td>${METHOD[m.method] ?? h(m.method)}${m.method === "text" || m.method === "geometry" ? ` <span class="muted">${Math.round(m.score * 100)}%</span>` : ""}</td></tr>`)
        .join("")}</tbody></table></details>`
    : "";
  const unmatched = check.unmatched.length
    ? `<details><summary>${check.unmatched.length} design layers not found on the page</summary><ul>${check.unmatched.map((u) => `<li>${h(u.name)} <span class="muted">(${h(u.type)})</span></li>`).join("")}</ul></details>`
    : "";
  const sheet = cssFixSheet(check.issues);
  const fixes = sheet
    ? `<details class="fixes"><summary>CSS with the design's values, per element</summary><p class="muted">A starting point: check each rule against your stylesheet before you use it.</p><pre><code>${h(sheet)}</code></pre><button type="button" class="copy" data-copy="${h(sheet)}" aria-label="Copy the CSS">Copy CSS</button></details>`
    : "";
  return `<section class="check" id="${id}">
<div class="check-head">
<div class="score ${scoreClass(s.score)}" title="Share of layers without errors or warnings">${s.score}</div>
<div><h2>${failed ? "✖" : "✔"} ${h(check.name)}</h2>
<div class="muted"><a href="${h(check.finalUrl)}" target="_blank" rel="noopener">${h(check.finalUrl)}</a> · design ${design} · ${check.viewport.width}×${check.viewport.height}${check.browser ? ` · ${check.browser === "webkit" ? "WebKit (Safari)" : "Firefox"}` : ""}</div></div>
<div class="muted">${plural(s.errors, "error")} · ${plural(s.warnings, "warning")} · ${s.matched}/${s.layers} layers matched${check.visual ? ` · ${check.visual.diffPercent}% pixels differ` : ""}${check.baseline ? ` · ${check.baseline.newIssues} new, ${check.baseline.fixed} fixed` : ""}</div>
</div>
${notes}
${kindSummary(check)}
<div class="body">${viewer(check, files ? (key, png) => files[key] ?? dataUri(png) : undefined)}${issueTable(check)}</div>
${fixes}
${unmatched}
${paired}
</section>`;
}

export interface HtmlOptions {
  /**
   * Image files already written next to the report (by report.json), per check. When given, the HTML
   * links them instead of carrying every screenshot inline, which keeps a report of many long pages
   * small enough for a browser to open.
   */
  imageFiles?: ImageFiles;
}

/** HTML report: self-contained, unless imageFiles says where the screenshots are */
export function toHtml(run: RunReport, options: HtmlOptions = {}): string {
  const t = run.totals;
  const ids = anchorIds(run.checks);
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>PixelCheck report · ${plural(t.errors, "error")}, ${plural(t.warnings, "warning")}</title>
<style>${REPORT_CSS}</style>
</head>
<body>
<header class="run"><h1>PixelCheck report</h1>
<div class="muted">${plural(t.checks, "check")} · ${t.failed} failed${t.notRun ? ` · ${t.notRun} could not run` : ""} · ${plural(t.errors, "error")} · ${plural(t.warnings, "warning")} · ${h(new Date(run.generatedAt).toUTCString())}</div></header>
<main>
${run.stopped ? `<p class="notes">Stopped early: ${t.checks} of ${run.stopped.planned} checks ran.</p>` : ""}
${run.baseline ? `<p class="baseline muted">Compared with ${h(run.baseline.file)}${run.baseline.generatedAt ? ` from ${h(new Date(run.baseline.generatedAt).toUTCString())}` : ""}: ${run.baseline.newIssues} new, ${run.baseline.fixed} fixed.</p>` : ""}
${toc(run, ids)}
${options.imageFiles ? `<p class="muted">The screenshots are in the folders next to this file; keep them together when you share the report.</p>` : ""}
${run.checks.map((c, i) => checkSection(c, run, ids[i]!, options.imageFiles?.[c.name])).join("\n")}
</main>
<footer>Made with pixelcheck ${h(run.tool.version)}. Fails on: ${h(run.failOn)}.</footer>
<script>${REPORT_JS}</script>
</body>
</html>
`;
}
