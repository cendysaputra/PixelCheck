/** Report styles */
export const REPORT_CSS = `
:root { --bg:#f8fafc; --panel:#fff; --text:#0f172a; --muted:#64748b; --line:#e2e8f0;
  --error:#dc2626; --warning:#d97706; --info:#64748b; --ok:#16a34a; --accent:#2563eb; }
@media (prefers-color-scheme: dark) {
  :root { --bg:#0b1120; --panel:#111827; --text:#e5e7eb; --muted:#94a3b8; --line:#1f2937; }
}
* { box-sizing: border-box; }
body { margin:0; font:14px/1.5 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif; background:var(--bg); color:var(--text); }
header.run { padding:24px 32px; border-bottom:1px solid var(--line); background:var(--panel); }
header.run h1 { margin:0 0 4px; font-size:20px; }
.muted { color:var(--muted); }
main { padding:24px 32px; display:grid; gap:32px; }
.toc ul { margin:0; padding:0; list-style:none; display:flex; flex-wrap:wrap; gap:8px 16px; } .toc a { color:inherit; text-decoration:none; } .toc a:hover { text-decoration:underline; }
section.check { background:var(--panel); border:1px solid var(--line); border-radius:12px; overflow:hidden; }
.check-head { padding:16px 20px; display:flex; gap:16px; align-items:center; flex-wrap:wrap; border-bottom:1px solid var(--line); }
.check-head h2 { margin:0; font-size:17px; }
.score { font-weight:700; font-size:22px; min-width:56px; text-align:center; padding:4px 10px; border-radius:8px; color:#fff; }
.score.good { background:var(--ok); } .score.mid { background:var(--warning); } .score.bad { background:var(--error); }
.pill { display:inline-block; padding:1px 8px; border-radius:999px; font-size:12px; font-weight:600; color:#fff; }
.pill.error { background:var(--error); } .pill.warning { background:var(--warning); } .pill.info { background:var(--info); } .pill.new { background:var(--accent); }
.baseline { margin:0; }
.run-error { padding:12px 20px; background:rgba(220,38,38,.06); } .run-error p { margin:4px 0; }
.kinds { padding:8px 20px; border-bottom:1px solid var(--line); font-size:13px; }
.kinds button { border:0; background:transparent; color:inherit; font:inherit; padding:0; cursor:pointer; text-decoration:underline dotted; }
.kinds button[aria-pressed="true"] { color:var(--accent); font-weight:600; text-decoration:none; }
.notes { margin:0; padding:10px 20px; background:rgba(217,119,6,.08); border-bottom:1px solid var(--line); }
.body { display:grid; grid-template-columns:minmax(0,3fr) minmax(320px,2fr); }
@media (max-width: 1100px) { .body { grid-template-columns:1fr; } }
.viewer { padding:16px; border-right:1px solid var(--line); }
.tabs { display:flex; gap:6px; margin-bottom:10px; flex-wrap:wrap; }
.tabs button, .filters button { border:1px solid var(--line); background:transparent; color:inherit; padding:4px 10px; border-radius:6px; cursor:pointer; font:inherit; }
.tabs button[aria-pressed="true"], .filters button[aria-pressed="true"] { background:var(--accent); border-color:var(--accent); color:#fff; }
.stage { position:relative; max-height:80vh; overflow:auto; border:1px solid var(--line); border-radius:8px; background:repeating-conic-gradient(#cbd5e1 0 25%, transparent 0 50%) 0 0/16px 16px; }
.stage .frame { position:relative; width:100%; }
.stage img { display:block; width:100%; height:auto; }
.stage img[hidden] { display:none; }
.box { position:absolute; border:2px solid var(--warning); background:rgba(217,119,6,.08); cursor:pointer; }
.box.error { border-color:var(--error); background:rgba(220,38,38,.08); }
.box.info { border-color:var(--info); background:transparent; border-style:dashed; }
.box.active { outline:3px solid var(--accent); outline-offset:2px; z-index:2; }
.boxes[hidden] { display:none; }
.swipe { position:relative; } .swipe[hidden] { display:none; }
.swipe img.top { position:absolute; left:0; top:0; clip-path:inset(0 calc(100% - var(--pos, 50%)) 0 0); }
.swipe input { position:sticky; bottom:8px; display:block; width:100%; margin:0; }
.zoom { display:grid; grid-template-columns:1fr 1fr; gap:12px; margin-top:12px; }
.zoom[hidden] { display:none; }
.zoom figure { margin:0; } .zoom figcaption { font-size:12px; color:var(--muted); margin-bottom:4px; }
.zoom canvas { display:block; max-width:100%; border:1px solid var(--line); border-radius:6px; image-rendering:pixelated; background:#fff; }
.issues { padding:16px; max-height:85vh; overflow:auto; }
.filters { display:flex; gap:6px; margin-bottom:10px; flex-wrap:wrap; }
.filters .search { flex:1 1 160px; min-width:0; border:1px solid var(--line); background:transparent; color:inherit; padding:4px 8px; border-radius:6px; font:inherit; }
table { width:100%; border-collapse:collapse; }
th, td { text-align:left; padding:6px 8px; border-bottom:1px solid var(--line); vertical-align:top; }
th { font-size:12px; text-transform:uppercase; letter-spacing:.04em; color:var(--muted); }
tr.issue { cursor:pointer; } tr.issue:hover, tr.issue.active { background:rgba(37,99,235,.08); }
tr.issue:focus-visible { outline:2px solid var(--accent); outline-offset:-2px; }
tr.issue[hidden] { display:none; }
button.copy { border:1px solid var(--line); background:transparent; color:var(--muted); font:11px/1 inherit; padding:2px 6px; border-radius:4px; cursor:pointer; }
code { font:12px/1.4 ui-monospace,SFMono-Regular,Menlo,monospace; }
.swatch { display:inline-block; width:10px; height:10px; border-radius:2px; border:1px solid var(--line); vertical-align:middle; margin-right:4px; }
details { padding:0 20px 16px; } summary { cursor:pointer; padding:10px 0; color:var(--muted); }
.fixes pre { margin:0 0 8px; padding:12px; max-height:24em; overflow:auto; background:var(--bg); border:1px solid var(--line); border-radius:8px; font-size:12px; line-height:1.5; }
footer { padding:16px 32px 32px; color:var(--muted); font-size:12px; }
@media print {
  .tabs, .filters, button.copy { display:none; }
  .stage, .issues { max-height:none; overflow:visible; }
  .body { grid-template-columns:1fr; }
  tr.issue[hidden] { display:table-row; }
  .box[hidden] { display:block; }
}
`;

/** Report interactions */
export const REPORT_JS = `
document.querySelectorAll("section.check").forEach(function (sec) {
  var imgs = sec.querySelectorAll(".stage img");
  var boxes = sec.querySelector(".boxes");
  sec.querySelectorAll(".tabs button").forEach(function (btn) {
    btn.addEventListener("click", function () {
      sec.querySelectorAll(".tabs button").forEach(function (b) { b.setAttribute("aria-pressed", String(b === btn)); });
      var view = btn.dataset.view;
      imgs.forEach(function (img) { img.hidden = img.dataset.view !== view; });
      if (boxes) boxes.hidden = view === "diff" || view === "swipe";
      var swipe = sec.querySelector(".swipe");
      if (swipe) {
        if (view === "swipe" && !swipe.firstChild) buildSwipe(swipe);
        swipe.hidden = view !== "swipe";
      }
    });
  });
  // The page under the design, with a slider that uncovers the design from the left
  function buildSwipe(swipe) {
    var page = sec.querySelector('.stage img[data-view="page"]');
    var design = sec.querySelector('.stage img[data-view="design"]');
    if (!page || !design) return;
    var under = document.createElement("img");
    under.src = page.src;
    under.alt = "Page";
    var over = document.createElement("img");
    over.src = design.src;
    over.alt = "Design";
    over.className = "top";
    var slider = document.createElement("input");
    slider.type = "range";
    slider.min = "0";
    slider.max = "100";
    slider.value = "50";
    slider.setAttribute("aria-label", "Share of the design shown over the page");
    slider.addEventListener("input", function () { swipe.style.setProperty("--pos", slider.value + "%"); });
    swipe.appendChild(under);
    swipe.appendChild(over);
    swipe.appendChild(slider);
  }
  var rows = sec.querySelectorAll("tr.issue");
  var zoom = sec.querySelector(".zoom");
  // Close-up of the issue: the same area of the design and of the page, side by side, drawn from the
  // screenshots already in the report, so it costs nothing until a row is opened
  function showZoom(row) {
    if (!zoom) return;
    var box = (row.dataset.box || "").split(",").map(Number);
    if (box.length !== 4) { zoom.hidden = true; return; }
    var pad = 24, x = Math.max(0, box[0] - pad), y = Math.max(0, box[1] - pad);
    zoom.querySelectorAll("canvas").forEach(function (canvas) {
      var img = sec.querySelector('.stage img[data-view="' + canvas.dataset.of + '"]');
      if (!img || !img.naturalWidth) return;
      var w = Math.min(box[2] + pad * 2, img.naturalWidth - x), h = Math.min(box[3] + pad * 2, img.naturalHeight - y);
      if (w <= 0 || h <= 0) return;
      var scale = Math.min(3, Math.max(1, 360 / w));
      canvas.width = Math.round(w * scale);
      canvas.height = Math.round(h * scale);
      var ctx = canvas.getContext("2d");
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(img, x, y, w, h, 0, 0, canvas.width, canvas.height);
    });
    zoom.hidden = false;
  }
  var severity = "all", kind = "", query = "";
  var search = sec.querySelector(".filters .search");
  if (search) search.addEventListener("input", function () { query = search.value.trim().toLowerCase(); applyFilters(); });
  function applyFilters() {
    var shown = {};
    rows.forEach(function (r) {
      var bySeverity = severity === "all" || (severity === "new" ? r.dataset.new === "true" : r.dataset.severity === severity);
      r.hidden = !bySeverity || (kind !== "" && r.dataset.kind !== kind) || (query !== "" && r.textContent.toLowerCase().indexOf(query) === -1);
      if (!r.hidden) shown[r.dataset.issue] = true;
    });
    sec.querySelectorAll(".box").forEach(function (b) { b.hidden = !shown[b.dataset.issue]; });
  }
  sec.querySelectorAll(".filters button").forEach(function (btn) {
    btn.addEventListener("click", function () {
      sec.querySelectorAll(".filters button").forEach(function (b) { b.setAttribute("aria-pressed", String(b === btn)); });
      severity = btn.dataset.filter;
      applyFilters();
    });
  });
  sec.querySelectorAll(".kinds button").forEach(function (btn) {
    btn.addEventListener("click", function () {
      kind = kind === btn.dataset.kind ? "" : btn.dataset.kind;
      sec.querySelectorAll(".kinds button").forEach(function (b) { b.setAttribute("aria-pressed", String(b.dataset.kind === kind)); });
      applyFilters();
    });
  });
  function copied(btn, ok) {
    var label = btn.dataset.label || (btn.dataset.label = btn.textContent);
    btn.textContent = ok ? "Copied" : "Press Ctrl+C";
    setTimeout(function () { btn.textContent = label; }, 1200);
  }
  // Older browsers, and some that open the report from disk, have no clipboard API: copy through a
  // selected text field instead, and as a last resort leave the text selected for Ctrl+C
  function copyByHand(btn) {
    var field = document.createElement("textarea");
    field.value = btn.dataset.copy;
    field.setAttribute("readonly", "");
    field.style.position = "fixed";
    field.style.opacity = "0";
    document.body.appendChild(field);
    field.select();
    var ok = false;
    try { ok = document.execCommand("copy"); } catch (err) { ok = false; }
    document.body.removeChild(field);
    if (!ok) {
      var code = btn.parentNode.querySelector("code");
      if (code) window.getSelection().selectAllChildren(code);
    }
    copied(btn, ok);
  }
  sec.querySelectorAll("button.copy").forEach(function (btn) {
    btn.addEventListener("click", function (e) {
      e.stopPropagation();
      if (!navigator.clipboard || !window.isSecureContext) return copyByHand(btn);
      navigator.clipboard.writeText(btn.dataset.copy).then(function () { copied(btn, true); }, function () { copyByHand(btn); });
    });
  });
  rows.forEach(function (row) {
    row.addEventListener("keydown", function (e) {
      if (e.target !== row) return;
      if (e.key === "Enter" || e.key === " ") { e.preventDefault(); row.click(); return; }
      // Arrow keys (or j and k) step through the issues that the filters leave visible
      var step = e.key === "ArrowDown" || e.key === "j" ? 1 : e.key === "ArrowUp" || e.key === "k" ? -1 : 0;
      if (!step) return;
      e.preventDefault();
      var visible = Array.prototype.filter.call(rows, function (r) { return !r.hidden; });
      var next = visible[visible.indexOf(row) + step];
      if (next) { next.focus(); next.click(); }
    });
    row.addEventListener("click", function () {
      showZoom(row);
      rows.forEach(function (r) { r.classList.toggle("active", r === row); });
      sec.querySelectorAll(".box").forEach(function (b) { b.classList.toggle("active", b.dataset.issue === row.dataset.issue); });
      var box = sec.querySelector('.box[data-issue="' + row.dataset.issue + '"]');
      if (box && !fromBox) box.scrollIntoView({ block: "center", behavior: "smooth" });
    });
  });
  // Clicking a marked area on the screenshot opens its issue in the list
  var fromBox = false;
  sec.querySelectorAll(".box").forEach(function (b) {
    b.addEventListener("click", function () {
      var row = sec.querySelector('tr.issue[data-issue="' + b.dataset.issue + '"]');
      if (!row) return;
      fromBox = true;
      row.click();
      fromBox = false;
      row.scrollIntoView({ block: "nearest", behavior: "smooth" });
    });
  });
});
`;
