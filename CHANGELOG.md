# Changelog

## 0.1.0 (unreleased)

First version.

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
