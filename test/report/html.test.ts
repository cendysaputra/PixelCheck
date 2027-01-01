import { describe, expect, it } from "vitest";
import { solidPng, writePng } from "../../src/compare/image.js";
import { pngSize, toHtml } from "../../src/report/html.js";
import { buildRunReport } from "../../src/report/totals.js";
import { brokenCheck, SAMPLE_ISSUES, sampleCheck } from "../helpers/report.js";

const page = writePng(solidPng(1280, 720, [255, 255, 255]));
const design = writePng(solidPng(1280, 720, [250, 250, 250]));

describe("toHtml", () => {
  const html = toHtml(
    buildRunReport([sampleCheck({ images: { page, design }, notes: ["Fonts may differ <here>."] })], "error", "0.1.0"),
  );

  it("is a self-contained document", () => {
    expect(html).toMatch(/^<!DOCTYPE html>/);
    expect(html).toContain("data:image/png;base64,");
    expect(html).not.toMatch(/<(script|link)[^>]+(src|href)="http/);
  });

  it("escapes text from the page and the design", () => {
    expect(html).toContain("CTA &lt;primary&gt;");
    expect(html).toContain("Fonts may differ &lt;here&gt;.");
    expect(html).not.toContain("CTA <primary>");
  });

  it("places issue boxes in percent of the screenshot", () => {
    // Hero Copy box: x 120 / 1280, y 260 / 720.
    expect(html).toContain('style="left:9.375%;top:36.111%;width:43.750%;height:7.778%"');
    expect(html).toContain('<button type="button" data-view="design"');
    expect(html).toContain('<span class="swatch" style="background:#4b5563"></span>');
  });

  it("handles a check without screenshots or issues", () => {
    const clean = toHtml(buildRunReport([sampleCheck({ issues: [], unmatched: [] })], "error", "0.1.0"));
    expect(clean).toContain("No screenshots in this report.");
    expect(clean).toContain("No differences found.");
  });
});

describe("pngSize", () => {
  it("reads the header", () => {
    expect(pngSize(page)).toEqual({ width: 1280, height: 720 });
    expect(pngSize(Buffer.from("nope"))).toEqual({ width: 0, height: 0 });
  });

  it("shows why a check could not run", () => {
    const html = toHtml(buildRunReport([brokenCheck(), sampleCheck()], "error", "0.1.0"));
    expect(html).toContain("2 checks · 2 failed · 1 could not run");
    expect(html).toContain('class="check not-run"');
    expect(html).toContain("https://x.test/pricing answered with HTTP 502.");
    expect(html).toContain('<p class="muted">Check the URL.</p>');
  });

  it("links to each check from the top when there are several", () => {
    const html = toHtml(buildRunReport([sampleCheck({ name: "Home page" }), sampleCheck({ name: "home page!", issues: [] }), brokenCheck()], "error", "0.1.0"));
    expect(html).toContain('<li><a href="#check-home-page">✖ Home page</a> <span class="muted">1 error, 1 warning</span></li>');
    expect(html).toContain('<li><a href="#check-home-page-2">✔ home page!</a> <span class="muted">no issues</span></li>');
    expect(html).toContain('<li><a href="#check-pricing">⛔ pricing</a> <span class="muted">could not run</span></li>');
    expect(html).toContain('<section class="check" id="check-home-page-2">');
    expect(toHtml(buildRunReport([sampleCheck()], "error", "0.1.0"))).not.toContain('class="toc"');
  });

  it("says when the run was stopped early", () => {
    const html = toHtml({ ...buildRunReport([sampleCheck()], "error", "0.1.0"), stopped: { planned: 3 } });
    expect(html).toContain("Stopped early: 1 of 3 checks ran.");
  });

  it("lists each check's errors and warnings in the contents", () => {
    const html = toHtml(buildRunReport([sampleCheck(), sampleCheck({ name: "clean", issues: [] }), brokenCheck()], "error", "0.1.0"));
    expect(html).toContain('✖ landing</a> <span class="muted">1 error, 1 warning</span>');
    expect(html).toContain('✔ clean</a> <span class="muted">no issues</span>');
    expect(html).toContain('⛔ pricing</a> <span class="muted">could not run</span>');
  });

  it("names the browser engine when it is not Chromium", () => {
    expect(toHtml(buildRunReport([sampleCheck({ browser: "webkit" })], "error", "0.1.0"))).toContain("1280×900 · WebKit (Safari)</div>");
    expect(toHtml(buildRunReport([sampleCheck()], "error", "0.1.0"))).not.toContain("WebKit");
  });

  it("gathers the CSS fixes of a check per element", () => {
    const issues = [{ kind: "font-size" as const, severity: "error" as const, message: "Off.", elementSelector: "h1", designNodeName: "Title", cssFix: "font-size: 56px;" }];
    const html = toHtml(buildRunReport([sampleCheck({ issues })], "error", "0.1.0"));
    expect(html).toContain("<summary>CSS with the design's values, per element</summary>");
    expect(html).toContain("<pre><code>/* Title */\nh1 {\n  font-size: 56px;\n}\n</code></pre>");
    expect(toHtml(buildRunReport([sampleCheck({ issues: [] })], "error", "0.1.0"))).not.toContain('class="fixes"');
  });

  it("offers the CSS fix of an issue to copy", () => {
    const issues = [{ kind: "font-size" as const, severity: "error" as const, message: "Font size is 16px, design says 18px.", expected: 18, actual: 16, cssFix: "font-size: 18px;" }];
    const html = toHtml(buildRunReport([sampleCheck({ issues })], "error", "0.1.0"));
    expect(html).toContain('data-copy="font-size: 18px;" title="Copy font-size: 18px;" aria-label="Copy CSS">Copy CSS</button>');
  });

  it("links each layer to its place in Figma", () => {
    const html = toHtml(buildRunReport([sampleCheck()], "error", "0.1.0"));
    expect(html).toContain('<a href="https://www.figma.com/design/AbC123/?node-id=1-7" target="_blank" rel="noopener" title="Open this layer in Figma">Hero Copy</a>');
    // A layer name is still escaped inside the link
    expect(html).toContain(">CTA &lt;primary&gt;</a>");
    const offline = toHtml(buildRunReport([sampleCheck({ design: { ...sampleCheck().design, source: null } })], "error", "0.1.0"));
    expect(offline).not.toContain("Open this layer in Figma");
  });

  it("lets issue rows be reached and opened with the keyboard", () => {
    const html = toHtml(buildRunReport([sampleCheck()], "error", "0.1.0"));
    expect(html).toContain('<tr class="issue" tabindex="0" data-issue="0"');
    expect(html).toContain("e.key === \"ArrowDown\" || e.key === \"j\"");
    expect(html).toContain("tr.issue:focus-visible");
  });

  it("sums up the issues per kind, most first", () => {
    const html = toHtml(buildRunReport([sampleCheck()], "error", "0.1.0"));
    expect(html).toMatch(/<div class="kinds muted"><button type="button" class="kind" data-kind="(color|radius|missing)" aria-pressed="false"[^>]*>\1 1<\/button> · /);
  });

  it("decodes screenshots off the main thread and loads hidden views late", () => {
    const page = writePng(solidPng(4, 4, [255, 255, 255]));
    const html = toHtml(buildRunReport([sampleCheck({ images: { page, design: page } })], "error", "0.1.0"));
    expect(html).toContain('<img data-view="page" alt="Page" decoding="async" src="data:image/png;base64,');
    expect(html).toContain('<img data-view="design" alt="Design" decoding="async" loading="lazy" hidden src=');
  });

  it("offers to copy the element's selector", () => {
    const html = toHtml(buildRunReport([sampleCheck()], "error", "0.1.0"));
    expect(html).toContain('<button type="button" class="copy" data-copy="p.copy" title="Copy selector"');
    expect(html).toContain("navigator.clipboard.writeText");
    // Falls back where the clipboard API is missing or refused
    expect(html).toContain('document.execCommand("copy")');
  });

  it("prints every issue, not only the part that fits on screen or the current filter", () => {
    const html = toHtml(buildRunReport([sampleCheck()], "error", "0.1.0"));
    const print = html.slice(html.indexOf("@media print"));
    expect(print).toContain(".stage, .issues { max-height:none; overflow:visible; }");
    expect(print).toContain("tr.issue[hidden] { display:table-row; }");
  });

  it("filters the issues by kind from the per-kind line", () => {
    const html = toHtml(buildRunReport([sampleCheck()], "error", "0.1.0"));
    expect(html).toMatch(/<tr class="issue" tabindex="0" data-issue="0" data-severity="\w+" data-kind="[\w-]+"( data-box="[\d,]+")?>/);
    expect(html).toContain('sec.querySelectorAll(".kinds button")');
    expect(html).toContain("r.dataset.kind !== kind");
  });

  it("marks new issues and offers a filter for them when compared with a baseline", () => {
    const base = sampleCheck();
    const check = { ...base, issues: base.issues.map((i, n) => ({ ...i, isNew: n === 1 })), baseline: { newIssues: 1, fixed: 3 } };
    const run = { ...buildRunReport([check], "error", "0.1.0"), baseline: { file: "main/report.json", newIssues: 1, fixed: 3, newChecks: [] } };
    const html = toHtml(run);
    expect(html).toContain('data-issue="1" data-severity="warning" data-kind="radius" data-new="true" data-box="120,340,160,48">');
    expect(html).toContain('<span class="pill new" title="Not in the baseline report">new</span>');
    expect(html).toContain('<button type="button" data-filter="new" aria-pressed="false">new 1</button>');
    expect(html).toContain("Compared with main/report.json: 1 new, 3 fixed.");
    expect(html).toContain(" · 1 new, 3 fixed</div>");
  });

  it("draws a close-up of the design and the page for the opened issue", () => {
    const html = toHtml(buildRunReport([sampleCheck({ images: { page, design } })], "error", "0.1.0"));
    expect(html).toContain('data-kind="color" data-box="120,260,560,56">');
    expect(html).toContain('<div class="zoom" hidden><figure><figcaption>Design</figcaption><canvas data-of="design"></canvas>');
    expect(html).toContain("ctx.drawImage(img, x, y, w, h, 0, 0, canvas.width, canvas.height)");
    // Without a design render there is nothing to put side by side
    expect(toHtml(buildRunReport([sampleCheck({ images: { page } })], "error", "0.1.0"))).not.toContain('class="zoom"');
  });

  it("offers a swipe view built from the screenshots already in the report", () => {
    const html = toHtml(buildRunReport([sampleCheck({ images: { page, design } })], "error", "0.1.0"));
    expect(html).toContain('<button type="button" data-view="swipe" aria-pressed="false"');
    expect(html).toContain('<div class="swipe" hidden></div>');
    // Each screenshot is in the file once; the swipe view copies the src in the browser
    expect(html.split("data:image/png;base64,").length - 1).toBe(2);
    expect(toHtml(buildRunReport([sampleCheck({ images: { page } })], "error", "0.1.0"))).not.toContain('data-view="swipe"');
  });

  it("offers a search box when a check has many issues", () => {
    const many = Array.from({ length: 9 }, (_, n) => ({ ...SAMPLE_ISSUES[0]!, designNodeName: `Layer ${n}` }));
    expect(toHtml(buildRunReport([sampleCheck({ issues: many })], "error", "0.1.0"))).toContain('<input type="search" class="search"');
    expect(toHtml(buildRunReport([sampleCheck()], "error", "0.1.0"))).not.toContain('class="search"');
  });

  it("lists how each layer was paired, for when a pair looks wrong", () => {
    const html = toHtml(buildRunReport([sampleCheck()], "error", "0.1.0"));
    expect(html).toContain("<summary>How 1 layer was paired with the page</summary>");
    expect(html).toContain('<tr><td>Hero Copy</td><td><code>p.copy</code></td><td>by text <span class="muted">97%</span></td></tr>');
  });

  it("draws the areas where pixels differ, but not a box around the whole frame", () => {
    const whole = { kind: "visual" as const, severity: "warning" as const, message: "12% of the frame differs", box: { x: 0, y: 0, width: 1280, height: 720 } };
    const area = { kind: "visual" as const, severity: "info" as const, message: "Pixels differ most in this area", box: { x: 64, y: 96, width: 128, height: 64 } };
    const check = sampleCheck({ images: { page, design }, issues: [whole, area], visual: { diffPercent: 12, diffPixels: 9, width: 1280, height: 720 } });
    const html = toHtml(buildRunReport([check], "error", "0.1.0"));
    expect(html).not.toContain('data-issue="0" title=');
    expect(html).toContain('<div class="box info" data-issue="1"');
    expect(html).toContain('data-kind="visual" data-box="64,96,128,64">');
  });
});
