# Running PixelCheck in CI

The usual setup: designers update Figma, someone saves fresh snapshots, and every pull request on the site is checked against them. CI then needs no Figma token and gives the same answer every time, even if someone edits the Figma file in the middle of a sprint.

## 1. Save snapshots

```sh
export FIGMA_TOKEN=figd_...
npx pixelcheck snapshot --figma "<home frame link>"    --out designs/home.json
npx pixelcheck snapshot --figma "<pricing frame link>" --out designs/pricing.json
```

Each file holds the frame's layers and a PNG render (for the pixel diff). Leave the render out with `--no-image` if the files get too big for your taste. Commit the folder.

When the design changes, run `npx pixelcheck snapshot --all` (with the frame links kept in each check's `figma` next to its `design`) to refresh them all at once, and commit. The diff in the pull request shows which layers moved.

## 2. Point the checks at them

```json
{
  "failOn": "error",
  "formats": ["html", "markdown", "junit"],
  "checks": [
    { "name": "home", "url": "${SITE_URL}/", "design": "designs/home.json" },
    { "name": "pricing", "url": "${SITE_URL}/pricing", "design": "designs/pricing.json", "root": "#pricing" }
  ]
}
```

## 3. Add the workflow

Before the first run, `npx pixelcheck doctor --offline` in a step of its own tells you whether Chromium is installed and the config is valid, without a token. Drop `--offline` in jobs that have `FIGMA_TOKEN`, to also learn whether Figma accepts it.

[examples/github-actions.yml](../examples/github-actions.yml) builds the site, serves it on port 3000, runs PixelCheck, appends `report.md` to the job summary and uploads the HTML report as an artifact. Replace the build and serve steps with your own.

For a site that already has preview deployments (Vercel, Netlify, a staging server), skip the build and set `SITE_URL` to the preview address instead. If the preview is protected, pass the bypass header from a secret:

```json
{ "defaults": { "headers": { "x-vercel-protection-bypass": "${VERCEL_BYPASS}" } } }
```

```yaml
        env:
          SITE_URL: ${{ steps.preview.outputs.url }}
          VERCEL_BYPASS: ${{ secrets.VERCEL_AUTOMATION_BYPASS_SECRET }}
```

Basic auth (`auth`) and saved login sessions (`storageState`) work the same way; see [configuration.md](configuration.md#staging-sites-behind-a-login).

If CI does need a Figma token (checks that use `figma` links), store it as a secret and pass it as `FIGMA_TOKEN`, never with `--token` in the command, which shows up in logs and the process list.

## Exit codes

| Code | Meaning | Typical reaction |
| --- | --- | --- |
| 0 | Every check passed at `failOn` | Merge |
| 1 | A check failed | Open the report artifact |
| 2 | Bad options or config | Fix the workflow or config |
| 3 | Figma or the browser failed (page down, token wrong, rate limited) | Re-run, or check the server step |

With exit code 3 the reports are still written: the checks that could run have their results, and the ones that could not are marked **could not run** with the reason.

Start with `"failOn": "never"` while the team gets used to the reports, then move to `error`. `warning` is strict; most sites have a few 1px differences nobody will fix.

## Only block new differences

An existing site usually has differences nobody will fix this week, so `"failOn": "error"` fails every run from day one. Keep the report from `main` and compare pull requests with it:

```sh
npx pixelcheck compare --baseline baseline/report.json --fail-on-new
```

Issues are matched by kind and layer, so a radius that went from 12px to 11px off is the same issue, not a new one. The terminal, the reports and the annotations mark new issues and count the fixed ones, and with `--fail-on-new` only new issues at `failOn` fail the run. Produce `baseline/report.json` in a job on `main` (the `json` format must be on) and download it as an artifact in the pull request job. When the file is missing, the run warns and counts every issue as new.

## Splitting a long run

Many pages take a while. Split them over parallel jobs with `--only` patterns, each writing `report.json`, then merge the results in a last job:

```sh
npx pixelcheck compare --only "blog-*" --format json --out shard-blog
npx pixelcheck compare --skip "blog-*" --format json --out shard-rest
# in the last job, after downloading both artifacts
npx pixelcheck report --from shard-blog/report.json --from shard-rest/report.json --format html,md,junit --out pixelcheck-report
```

`report` exits like `compare`, so the last job can be the one that fails. It also turns an existing `report.json` into other formats later.

## Fonts on CI machines

A CI runner has few fonts installed. If your site loads its fonts from the web (Google Fonts, self-hosted files), nothing changes. If it relies on a font installed on designers' machines, the page falls back to another font in CI and PixelCheck reports a font family mismatch on every text layer, which is correct but noisy. Load the font on the page, or install it in the workflow before the compare step.

## Annotations

Inside GitHub Actions, `compare` prints its issues as annotations, so failing layers show on the workflow run and in the pull request's checks without opening the artifact. Issues that fail the run are errors, other warnings stay warnings, notes (a font that fell back, a login page, JavaScript errors on the page) are notices, and at most 50 are printed. Use `--no-annotations` if the job already posts `report.md`.

## Caching Figma responses

Checks that use `figma` links keep Figma's answers in `.pixelcheck-cache`. Set `PIXELCHECK_CACHE_DIR` and cache that folder between runs (for example with `actions/cache`) to save Figma requests and rate limits.

## Posting the report in a pull request

`report.md` is safe to post as a PR comment or job summary: text taken from the page cannot @mention people, link or cross-reference issues, or turn into links and images. Set `FORCE_COLOR=1` in the job to get the coloured terminal summary in the log.

## Test views

With `junit` in `formats`, each check becomes a test suite (its notes in the suite output) and each design layer a test case, so tools that read JUnit XML (GitLab, Jenkins, Azure DevOps, GitHub actions that publish test results) list failures per layer. A check that could not run shows as a test error, apart from the failed comparisons.

## Spreadsheets

With `csv` in `formats`, `issues.csv` has one row per issue with the check, severity, kind, layer, message, design and page values, selector and position. Upload it as an artifact for whoever triages the fixes; it opens in Excel and Google Sheets.
