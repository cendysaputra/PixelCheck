# Running PixelCheck in CI

The usual setup: designers update Figma, someone saves fresh snapshots, and every pull request on the site is checked against them. CI then needs no Figma token and gives the same answer every time, even if someone edits the Figma file in the middle of a sprint.

## 1. Save snapshots

```sh
export FIGMA_TOKEN=figd_...
npx pixelcheck snapshot --figma "<home frame link>"    --out designs/home.json
npx pixelcheck snapshot --figma "<pricing frame link>" --out designs/pricing.json
```

Each file holds the frame's layers and a PNG render (for the pixel diff). Leave the render out with `--no-image` if the files get too big for your taste. Commit the folder.

When the design changes, run the same commands again and commit. The diff in the pull request shows which layers moved.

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

[examples/github-actions.yml](../examples/github-actions.yml) builds the site, serves it on port 3000, runs PixelCheck, appends `report.md` to the job summary and uploads the HTML report as an artifact. Replace the build and serve steps with your own.

For a site that already has preview deployments (Vercel, Netlify, a staging server), skip the build and set `SITE_URL` to the preview address instead.

## Exit codes

| Code | Meaning | Typical reaction |
| --- | --- | --- |
| 0 | Every check passed at `failOn` | Merge |
| 1 | A check failed | Open the report artifact |
| 2 | Bad options or config | Fix the workflow or config |
| 3 | Figma or the browser failed (page down, token wrong, rate limited) | Re-run, or check the server step |

Start with `"failOn": "never"` while the team gets used to the reports, then move to `error`. `warning` is strict; most sites have a few 1px differences nobody will fix.

## Fonts on CI machines

A CI runner has few fonts installed. If your site loads its fonts from the web (Google Fonts, self-hosted files), nothing changes. If it relies on a font installed on designers' machines, the page falls back to another font in CI and PixelCheck reports a font family mismatch on every text layer, which is correct but noisy. Load the font on the page, or install it in the workflow before the compare step.

## Test views

With `junit` in `formats`, each check becomes a test suite and each design layer a test case, so tools that read JUnit XML (GitLab, Jenkins, Azure DevOps, GitHub actions that publish test results) list failures per layer.
