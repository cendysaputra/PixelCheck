# Changelog

## 0.1.0 (unreleased)

First version.

Added on 1 January 2027:

- `variants` runs one check at several sizes (desktop and mobile) against their own frames, each as its own check.
- `--baseline <report.json>` marks issues that are new since an earlier run; `--fail-on-new` fails only on those. The HTML, Markdown and GitHub reports show them first.
- `accept` in a check turns known, agreed differences into info with a reason, so they stop failing the run.
- `failOn` per check, `retries` for pages that fail to load now and then, and `timezone`, `block` (analytics and chat scripts) and `cookies` (a consent cookie) per check.
- `hidePresets` hides WordPress, cookie banner and chat widget elements in one word; the WordPress admin bar leaves no gap when removed.
- `pixelcheck report` joins the JSON reports of split runs into one set of reports; `pixelcheck cache` shows or clears the Figma cache.
- `report.schema.json` describes the JSON report.
- HTML report: a close-up of each issue, a Swipe view, search, how layers were paired, and the areas where the pixels differ most.
- New checks: text alignment, small caps, letter case in copy (as a warning), and fonts that failed to load.
- Layers can be paired by Figma node id (`data-figma="12:34"`); Figma frames load in parallel.
- `browser` per check (or `--browser`): check pages in Firefox and WebKit (Safari's engine) as well as Chromium; a variant can repeat a check in Safari.
- `pixelcheck compare --watch <folder>` checks again after each change and says what the change fixed or broke.
- New checks: text the page cuts off, text that runs into other text, a page that scrolls sideways, stretched and blurry images, icons (size and place), gradient fills, the gap between lines of a wrapping or grid layout, per-corner radius, per-side borders, shadow spread and strength.
- Issues name the Figma colour or text style they expect and carry the CSS that fixes them; the HTML report has Copy CSS, links each layer to Figma, and opens an issue when its box on the screenshot is clicked.
- Notes for selectors, `data-figma` tags, `ignoreLayers` and `dynamicText` entries that match nothing or look like a typo, for failed clicks and for images still loading.
- `doctor` starts the browser (and checks Firefox or WebKit when the config uses them); the library exports baselines, merged reports and the new checks; issues.csv has the Figma style and whether an issue is new.
- CSS fixes everywhere: each issue that one property decides (colours, type, radius, padding, gaps, borders, shadows) carries the declaration with the design's value, shown in every report format; the HTML report gathers them per element, and `--format css` writes them to `fixes.css`.
- A phone check of a page without a mobile viewport tag is an error with the tag to add; `--dry-run` says how each check runs; `hidePresets` has `woocommerce` and `popups`; the report contents and the Markdown report sum up each check.

Fixes from the review on 1 January 2027:

- Centred and right-aligned text is compared where the words are, not by the left edge of a wide Figma text box.
- Padding counts the page's border (CSS padding starts inside it) and, with "strokes included in layout", the Figma stroke.
- See-through colours are judged over what is behind them; a see-through fill over another fill is flattened.
- Mixed text styles (one bold word) no longer give false font and colour issues.
- Figma text outlines are not read as borders; per-side stroke weights are read.
- Percent corner radius, the gap of a stack laid out on the other axis, and the spacing between neighbours are measured correctly.
- Selectors in the report name one element, and the page's own coordinates start at the top-left of the document.
- Position messages read "further right" and "further left".
- Fixed-height Figma text boxes are compared where the text sits; horizontal spacing next to a wide text box is measured from the text.
- A browser crash, a crashed tab or a page that never settles fails that check only; the rest of the run goes on in a new browser.
- Lazy sections that load on the way down are captured; `loading="lazy"` images load at once.
- Dynamic text is left out of the pixel diff; a large HTML report links its screenshots instead of inlining them.
- Figma links without `https://` are accepted; a Figma Make link says why it cannot be used.
- Carousel slides hidden by their container's overflow are not read as on the page; `snapshot --all` fetches a few frames at a time and each shared file once.
- Logs and reports also hide the signature and credentials of signed S3, Google Cloud Storage and Azure URLs, and OAuth tokens in a URL's query or fragment.
- Every kind of dash (non-breaking hyphen, figure dash, horizontal bar) and the minus sign match a plain hyphen in copy.
- Colours written as `color()` in a98-rgb, prophoto-rgb, rec2020, xyz, xyz-d65 and xyz-d50 are read, not skipped.
- On right-to-left pages, text-align start and end are read as right and left; `-webkit-center` and `-moz-center` (from `<center>` and `<th>`) are read as centre.
- A Figma Community link says the file has to be duplicated to your drafts first, instead of failing with "not found".
- Lengths the browser writes with an exponent ("1e-06px") are read, in sizes, spacing, radii and shadows.
- `--viewport` also takes "1440 x 900", "390 × 844", "1440x900px" and "768*1024".
- Report folders keep the letters of non-Latin check names (Japanese, Arabic, Cyrillic), are cut to 60 characters, and avoid names Windows reserves (con, nul, com1).
- `--env-file` reads quoted values that run over several lines, back-quoted values, and `\r`, `\t` and `\\` in double quotes.
- Copy typed with an acute accent as apostrophe ("don´t"), the modifier apostrophe (ʼ) or primes (5′ 10″) matches the same copy with plain quotes.
- Quoted font family names with a comma or an escaped quote are read whole.
- Shortened copy in issue messages never splits an emoji, a flag or an accented letter; the JUnit report drops half-characters that XML does not allow.

Fixes from the review on 21 December 2026:

- Ctrl+C stops after the running checks and still writes the report (Playwright's own SIGINT handler is off).
- A chain of nested layers that each drift a little more no longer folds every position issue away; an error is never folded into a warning.
- `headers` and `auth` are only sent to the origin of the page under test, not to CDNs, fonts or analytics.
- Tokens used as a URL user name and secret query values (`token`, `key`, `sig`, Vercel bypass, …) are shown as `***`.
- Misspelt `tolerances` names and `visual` options, and top-level values of the wrong type, are config errors instead of being ignored.
- `extends` no longer needs the variables of base checks that the file replaces.
- A check that fails only on the pixel diff scores below 100.
- Bare words on the command line are refused (`compare http://…` suggests `--url`); `snapshot --only/--config` need `--all`.
- Private network addresses and `.local` names get `http://` with `--url`.
- JUnit `tests` and `failures` count the testcases written.
- Screenshots from an earlier run are removed when the report is written again.
- A cache entry that disappears mid-read is fetched again instead of stopping the run.
- Node.js 22.12 or newer is required (Node.js 20 reached end of life); vitest 5.

- `pixelcheck compare` checks live pages against Figma frames: text colour, background, border, font family, size, weight, line height, letter spacing, case, position, size, padding, gap, spacing between neighbours, corner radius, text content and missing layers, each with warning and error tolerances.
- Pixel diff between the Figma render and the page, with a heatmap and a 50/50 overlay.
- Reports: self-contained HTML with issues drawn on the screenshot, JSON, Markdown for PR comments, JUnit for CI test views, and a terminal summary.
- `pixelcheck snapshot` saves a frame to a file so checks run in CI without a Figma token.
- `pixelcheck init` writes a starter config; `pixelcheck.schema.json` gives editor hints.
- Layers pair by `data-figma` tags or config selectors, then by text, then by overlap.
- `root` compares one section of a page with a frame.
- Figma responses are cached on disk; requests retry on rate limits and time out after 60 seconds.
- Colours written as `oklch()`, `oklab()`, `lab()`, `lch()` or `color()` (as Tailwind v4 does) are compared like any other colour.
- Links and other inline text inside a sentence count as part of that sentence.
- A password in a page URL (`https://user:pass@staging…`) is shown as `***` in logs and reports.
- Text from the page cannot break Markdown table rows, JUnit XML or the terminal output.
- When a page or its design cannot be loaded, that check is reported as "could not run" (in every report format, as a test error in JUnit) and the other checks still run; the exit code is 3 and the reports are written.
- `concurrency` (or `-j`) checks several pages at the same time in one browser.
- `defaults` holds check options shared by every check; lists are joined and headers merged.
- Staging sites: `headers` (and `--header`), basic `auth`, and `storageState` for pages behind a login form; per-check `timeout` for slow servers.
- The Figma token can be read with `--token-stdin`; `--token` prints a warning, since the process list and shell history show it. Spaces and newlines around the token are dropped.
- Cached Figma responses are kept apart per token, and old cache files are cleaned up.
- Figma: a 401 explains an expired or revoked token, and `Retry-After` given as a date is honoured.
- Unknown options in the config file or a check are errors that suggest the option you meant; Figma links are checked before anything runs; `--only` suggests the closest check name.
- In `report.md`, page text cannot @mention people, link issues, or become links, images or formatting.
- The HTML report links to each check from the top, and reports note when a Figma render is bigger than its frame.
- `pixelcheck init` adds the cache and report folders to an existing `.gitignore`.
- PNG files next to the report are written only for the JSON report, which links to them.
- `FORCE_COLOR` turns the coloured terminal summary on or off.
- Library API: `compare()`, `runAll()`, `runCheck()` and every building block.
- `npm run demo` shows a report without a Figma account.

### Comparing

- Font style (italic), text decoration (underline, strike-through) and drop shadows are compared; images that fail to load are reported.
- Text from Next.js `next/font` (hashed family names) and variable fonts named `… Variable` or `… VF` counts as the same family as the design's.
- Layers at 0% opacity and layers cut off by a frame that clips its content are skipped; invisible characters (soft hyphens, zero-width spaces) no longer make text differ.
- Screen-reader-only text, off-canvas menus and the shapes inside inline SVGs are left out; placeholders of empty fields, the chosen option of a select box and text inside open shadow roots are read.
- Gradients and background images are noted instead of being reported as a missing background; each corner radius is read.
- `dynamicText` pairs text whose words change (dates, prices) by position and compares only its style.
- Elements in `ignore` are greyed out in the pixel diff, so a slider or a video does not count as changed pixels.
- When a parent box moves, its children that moved with it are folded into one issue on the parent.
- Per check: `tolerances`, `disabledRules`, `colorScheme`, `locale`, `mobile`, `remove` and `click`. Top level: `severity` fixes the level of an issue kind.
- Notes say when the page looks like a login form, threw JavaScript errors, or shows no text at all, and when `line-height: normal` makes a line height uncertain.
- Pages are scrolled to load lazy content up to 40,000px, waits for images end after 5 seconds, and videos are paused on their first frame.
- Figma renders use the frame's own bounds, and checks of the same frame share one download.

### Command line and config

- `pixelcheck doctor` checks Node, Chromium, the Figma token and the config file, and says what to fix.
- `compare --dry-run` lists the checks without running them; `--only` and `--skip` take `*` patterns; `--max-issues` and `--show-info` control the terminal list.
- `snapshot --all` refreshes every snapshot in the config, keeps unchanged files as they are and takes `--only` and `--skip`.
- `init --url --figma` fills in the first check; `--url` accepts `localhost:3000`, a bare domain or an HTML file.
- `--env-file` reads variables from a `.env` file; `${NAME:-fallback}` gives a variable a default; `extends` starts a config from a shared one; `PIXELCHECK_CACHE_DIR` moves the Figma cache.
- Ctrl+C stops after the checks in progress and still writes the reports (exit code 130); each check's time is shown.
- An unknown command suggests the right one, and `--verbose` logs how layers were paired.
- `compare --open` opens the HTML report when the run ends; `doctor` takes `--env-file` and `-c`.
- The Figma cache folder holds its own `.gitignore`, and reports an earlier run wrote in formats no longer asked for are removed.

### Reports

- New `csv` format: `issues.csv` with one row per issue, safe to open in a spreadsheet.
- Inside GitHub Actions, issues and notes are printed as annotations (`--no-annotations` turns them off).
- HTML: issues can be filtered by kind, reached with the keyboard, and their selector copied (also where the browser has no clipboard API); printing includes every issue.
- The terminal says how many info notes it left out, and `snapshot --all` ends with a count of updated and unchanged files.
- Markdown: long tables fold away, the report is cut to fit a GitHub comment, and notes are escaped like the rest of the page text.
- JUnit: failures show the design and page values and the element; notes go in each suite's output.
- `report.json` has a `reportVersion` and the time each check took; a stopped run says how many checks were planned.

### Fixed

- A Figma token pasted with curly quotes, an ellipsis or a non-breaking space is refused with a clear message instead of failing as a network error; Figma's own reason for a refusal is shown.
- A frame Figma cannot render no longer stops the check; only the pixel diff is skipped. Renders cached by earlier versions are not reused.
- A config file or `.env` file saved with a byte order mark (Windows Notepad) is read correctly.
- A viewport with an extra zero and empty selectors are config errors instead of failed checks; `--skip` that leaves nothing to run says so.
- A page with a flagged layer never scores 100.
- `PIXELCHECK_CHROMIUM` from `--env-file` is used.
- `report.md` lists page, design and totals on separate lines and escapes notes; the JUnit matching-layer count ignores the page-wide pixel diff.

