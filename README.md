# PixelCheck

Compare a live web page with its Figma design and get a list of what is off: spacing, colours, fonts, sizes, corner radius and missing elements. Made for the daily Figma-to-web handoff at agencies, where "is it pixel perfect yet?" is usually answered by flipping between Figma and DevTools.

```
$ pixelcheck compare --url http://localhost:3000 --figma "https://www.figma.com/design/KEY/Site?node-id=12-34"
✖ localhost-3000 score 80 · 1 errors · 2 warnings · 9/10 layers matched · 3.4% pixels differ
  error   Hero Copy Text color is #6B7280, design has #4B5563 (ΔE 9.1).
  warning Hero Title Letter spacing is 0px, design has -1px.
  warning CTA Corner radius is 6px, design has 8px.

1 check, 1 failed, 1 errors, 2 warnings
Report: pixelcheck-report/report.html
```

The HTML report shows the page screenshot, the Figma render, a 50/50 overlay and a pixel diff, with every issue drawn as a box on the page. Click a row to find it.

Want to see a report before setting anything up? Clone the repo and run `npm install && npx playwright install chromium && npm run demo`; it compares a demo page with three planted mistakes against a saved copy of its Figma frame and writes `demo-report/report.html`. No Figma account needed.

## What it checks

| Check | How |
| --- | --- |
| Text colour, background, border colour | CIEDE2000 ΔE, so "looks the same" means the same |
| Font family, size, weight, line height, letter spacing, case, small caps, italic, underline, alignment | Computed style against the Figma text style |
| Position and size | Against the layer's box in the frame, icons included |
| Padding and gap | Against auto-layout padding and item spacing |
| Spacing between neighbours | Vertical and horizontal gaps between sibling layers |
| Corner radius, border width, drop shadow | Against the layer's radius, stroke and shadow effect |
| Broken and stretched images | A design image whose `<img>` did not load, or that the page draws out of shape |
| Text content | Typos and copy that changed after the design, and text the page cuts off |
| Layout bugs | Text that runs into other text, and a page that scrolls sideways |
| Missing layers | Design layers with nothing on the page |
| Pixel diff | Figma render against the screenshot, as a share of the frame |

Each check has a warning and an error tolerance you can change.

## Install

Node.js 22.12 or newer (Node.js 20 reached end of life in April 2026).

```sh
npm install --save-dev pixelcheck
npx playwright install chromium
```

You also need a Figma personal access token: Figma > Settings > Security > Personal access tokens, with the `file_content:read` scope.

```sh
export FIGMA_TOKEN=figd_...
```

Prefer the variable (or `--token-stdin < token.txt`) over `--token`: a token on the command line is visible to other users in the process list and stays in your shell history, so PixelCheck warns when you use it. Cached Figma responses are kept apart per token, and the token itself is never written to disk, logs or reports.

## Quick start

1. In Figma, select the frame, right click > **Copy link to selection**. The link must contain `node-id`.
2. Run your site locally (or use a staging URL).
3. Compare:

```sh
npx pixelcheck compare --url http://localhost:3000 --figma "<frame link>"
```

The browser opens at the frame's width, so a 1440px frame is checked at 1440px. Use `--viewport 390x844` for a mobile frame on a page that needs a specific height.

For a frame that is only one section of the page (a header, a pricing table), point PixelCheck at the matching element:

```sh
npx pixelcheck compare --url http://localhost:3000/pricing --figma "<frame link>" --root "#pricing"
```

## Config file

For more than one page, run `npx pixelcheck init` and edit `pixelcheck.config.json`:

```json
{
  "$schema": "./node_modules/pixelcheck/pixelcheck.schema.json",
  "failOn": "error",
  "formats": ["html", "json", "markdown"],
  "checks": [
    {
      "name": "home",
      "url": "${SITE_URL}/",
      "figma": "https://www.figma.com/design/KEY/Site?node-id=1-2",
      "hidePresets": ["cookie-banners", "chat-widgets"],
      "ignoreLayers": ["Annotations/*"],
      "variants": [{ "name": "mobile", "viewport": { "width": 390, "height": 844 }, "figma": "https://www.figma.com/design/KEY/Site?node-id=1-40" }]
    },
    {
      "name": "pricing",
      "url": "${SITE_URL}/pricing",
      "figma": "https://www.figma.com/design/KEY/Site?node-id=1-80",
      "root": "#pricing"
    }
  ]
}
```

Then `npx pixelcheck compare` runs every check, or `--only pricing` runs one. `${VAR}` is read from the environment. Every option is described in [docs/configuration.md](docs/configuration.md).

## Commands

| Command | Does |
| --- | --- |
| `pixelcheck compare` | Checks pages against frames, writes the report, exits 1 if a check fails |
| `pixelcheck compare --watch src` | Checks again each time a file under `src` changes, while you build the page |
| `pixelcheck compare --dry-run` | Checks the config and lists what would run, without a browser or Figma |
| `pixelcheck snapshot --figma <link> --out designs/home.json` | Saves a frame (layers and render) so checks run without a token |
| `pixelcheck snapshot --all` | Refreshes the snapshot of every check that has both `figma` and `design` |
| `pixelcheck init [--url <page> --figma <link>]` | Writes a starter `pixelcheck.config.json`, with the first check filled in |
| `pixelcheck report --from a/report.json --from b/report.json` | Writes reports again from report.json files, merging several runs into one |
| `pixelcheck cache [clear]` | Shows or deletes the cached Figma responses |
| `pixelcheck doctor` | Checks Node, the Chromium download, the Figma token and the config file, and says what to fix |

`pixelcheck <command> --help` lists the options. Exit codes: 0 passed, 1 a check failed at `failOn`, 2 bad options or config, 3 Figma or the browser failed, 130 stopped with Ctrl+C (the report still holds the checks that finished).

## How layers are paired

PixelCheck pairs each Figma layer with a page element in three passes: elements you tagged, then text that matches, then boxes that overlap. Most text pairs itself. When a box does not, tag the element with the layer name:

```html
<div class="hero-card" data-figma="Hero Card">…</div>
```

or map it in the config without touching the markup:

```json
"selectors": { "Hero Card": ".hero .card:first-child" }
```

More in [docs/matching.md](docs/matching.md), including how to name Figma layers so pairing works first time.

## Reports

| Format | File | For |
| --- | --- | --- |
| `html` | `report.html` | People: one file with images inlined, works offline. Past 40 MB of screenshots it links the PNG files next to it instead, so keep the folder together |
| `json` | `report.json` | Scripts and dashboards; images are saved next to it. Its fields are described in [report.schema.json](report.schema.json) |
| `markdown` | `report.md` | PR comments and CI job summaries |
| `junit` | `junit.xml` | CI test tabs: one test case per layer with issues, plus one for all matching layers |
| `csv` | `issues.csv` | Spreadsheets: one row per issue, opens in Excel and Google Sheets |
| `css` | `fixes.css` | Developers: the design's values as CSS rules, one per element, to hold against the site's stylesheet |

Where one CSS property fixes an issue, the issue carries the declaration with the design's value (`font-size: 18px;`, with a Copy CSS button in the HTML report), and when the layer uses a shared Figma colour or text style, the issue names it, so the fix can use the same token. Layer names in the HTML report open the layer in Figma.

Text taken from the page is made safe for each format: in `report.md` it cannot @mention people, link issues, or turn into links and images when posted as a PR comment.

When a page cannot be loaded (it times out, answers 502, or its snapshot is broken), that check is marked **could not run** with the reason, the other checks still run, the reports are written, and the exit code is 3.

## In CI

Save snapshots once, commit them, and CI needs no Figma token:

```sh
npx pixelcheck snapshot --figma "<frame link>" --out designs/home.json
```

```json
{ "name": "home", "url": "http://localhost:3000/", "design": "designs/home.json" }
```

On a site that already has differences, `--baseline main-report.json --fail-on-new` fails only on new ones.

A ready GitHub Actions workflow is in [examples/github-actions.yml](examples/github-actions.yml) and explained in [docs/ci.md](docs/ci.md).

## As a library

```js
import { compare, writeReports } from "pixelcheck";

const run = await compare(
  { checks: [{ name: "home", url: "http://localhost:3000", figma: process.env.HOME_FRAME }] },
  { token: process.env.FIGMA_TOKEN },
);
writeReports(run, "pixelcheck-report", ["html", "json"]);
console.log(run.totals);
```

To mark what is new since an earlier run, as `--baseline` does: `applyBaseline(run, readBaseline(earlierJson), "main")`. `readJsonReport` and `mergeReports` read and join `report.json` files, as `pixelcheck report` does. See [examples/api.mjs](examples/api.mjs).

## Good to know

When results look wrong, [docs/troubleshooting.md](docs/troubleshooting.md) goes from the symptom to the setting that fixes it.

- Fonts: if the page falls back to another font (a web font that did not load, or one not installed on a CI machine), PixelCheck reports a font family mismatch. That is on purpose.
- The pixel diff is the bluntest check. Text renders differently in Figma and in Chromium, so a few percent of difference is normal; `visual.maxDiffPercent` defaults to 5.
- Layers hidden in Figma, masks and layers matching `ignoreLayers` are skipped. Decorative vectors are not compared as boxes.
- Animations are frozen and the page is scrolled once before capture, so lazy images and sections load.
- Analytics, chat and ad scripts can be kept from loading with `block`; a consent cookie in `cookies` keeps a cookie banner away; `timezone` makes dates come out as in the design on any machine.
- Staging sites behind a header, basic auth or a login form: see [Staging sites behind a login](docs/configuration.md#staging-sites-behind-a-login).
- Many pages? `"concurrency": 3` (or `-j 3`) checks three at a time in one browser.
- Safari and Firefox: `"browser": "webkit"` or `"firefox"` on a check or a variant, or `--browser webkit` for a run. See [In Safari and Firefox too](docs/configuration.md#in-safari-and-firefox-too).
- Inside GitHub Actions the issues also show as annotations on the pull request (`--no-annotations` turns that off).
- Dates, prices and other text that changes: list the layers in `dynamicText` and only their style is compared.
- Web components with an open shadow root, placeholders of empty fields and the chosen option of a select are read like any other text; screen-reader-only text, off-canvas menus and the inside of inline SVGs are skipped.
- WordPress and Elementor tips are in [docs/wordpress.md](docs/wordpress.md). Ada juga panduan singkat dalam Bahasa Indonesia: [docs/panduan-id.md](docs/panduan-id.md).

## License

MIT © Cendy Saputra
