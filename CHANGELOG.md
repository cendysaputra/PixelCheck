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
- Library API: `compare()`, `runAll()`, `runCheck()` and every building block.
- `npm run demo` shows a report without a Figma account.
