# Contributing

Thanks for helping. Bug reports with a page and a frame that compare badly are the most useful thing you can send; a screenshot of the report row helps too.

## Setup

```sh
npm install
npx playwright install chromium   # only for the browser tests and the demo
npm test                          # unit tests; browser tests skip without Chromium
npx vitest run test/e2e           # browser tests
npm run demo                      # report for the demo page in demo-report/
```

Node.js 22.12 or newer. `npm run typecheck` must pass; CI runs both on Linux, macOS and Windows.

## Layout

| Folder | What lives there |
| --- | --- |
| `src/figma` | Figma links, the REST client, turning nodes into design layers, snapshots |
| `src/capture` | Playwright capture and the script that reads the page (it runs in the browser, so it cannot import anything) |
| `src/match` | Pairing design layers with page elements |
| `src/compare` | One file per rule, the engine and the pixel diff |
| `src/report` | HTML, JSON, Markdown, JUnit and terminal output |
| `src/run` | Loads the design, captures, compares, builds the report |
| `src/cli` | Commands and flags |

## Adding a rule

1. Add the issue kind to `IssueKind` in `src/types.ts` and to `disabledRules` in `pixelcheck.schema.json`.
2. Write the rule in `src/compare/rules/` as a function from a match to issues; use `classify()` with a tolerance where the difference is a number.
3. Register it in `PAIR_RULES` and add tests next to the others, including one where the difference is within tolerance.
4. Mention it in `docs/configuration.md`.

## Pull requests

Small commits that each do one thing, a test with every behaviour change, and a description that says what a user sees before and after.
