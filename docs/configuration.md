# Configuration

PixelCheck looks for `pixelcheck.config.json` (or `.pixelcheckrc.json`) in the folder you run it from. Use `--config path/to/file.json` for another file. Paths in the file (`outDir`, each check's `design` and `storageState`) are relative to the file itself. An option the file does not know, such as a misspelt `"tolerance"`, is an error that names the option PixelCheck thinks you meant.

Any string may contain `${NAME}`, which is replaced by the environment variable `NAME`. That keeps URLs and secrets out of the file:

```json
{ "name": "home", "url": "${SITE_URL}/", "figma": "${HOME_FRAME}" }
```

Add `"$schema": "./node_modules/pixelcheck/pixelcheck.schema.json"` at the top and VS Code (and most editors) will suggest and check every option below.

## Top level

| Option | Default | Meaning |
| --- | --- | --- |
| `outDir` | `"pixelcheck-report"` | Report folder |
| `formats` | `["html", "json"]` | Any of `html`, `json`, `markdown`, `junit` |
| `failOn` | `"error"` | Exit with code 1 when an issue at or above this level is found: `error`, `warning`, `info` or `never` |
| `tolerances` | see below | When a difference becomes a warning or an error |
| `disabledRules` | `[]` | Issue kinds to skip, e.g. `["letter-spacing", "visual"]` |
| `visual.enabled` | `true` | Run the pixel diff (needs the Figma render) |
| `visual.threshold` | `0.1` | How different two pixels must be to count, 0 to 1 |
| `visual.maxDiffPercent` | `5` | Share of differing pixels that raises a warning; twice that is an error |
| `cacheMinutes` | `60` | Keep Figma responses in `.pixelcheck-cache` this long; `0` turns it off. Files older than this (and at least a day old) are removed on the next run |
| `concurrency` | `1` | How many checks run at the same time, 1 to 16. 2 to 4 speeds up configs with many pages |
| `defaults` | `{}` | Check options every check starts with; see below |
| `checks` | `[]` | The pages to check |

## Tolerances

A difference up to `warn` passes, above `warn` it is a warning, above `error` it is an error. Change only the ones you need; the rest keep their defaults.

| Key | Warn | Error | Unit |
| --- | --- | --- | --- |
| `color` | 2 | 5 | ΔE2000 (about 2 is where people start to notice) |
| `position` | 2 | 8 | px |
| `size` | 2 | 8 | px (text is checked on height only, since text width depends on the font renderer) |
| `fontSize` | 0 | 2 | px |
| `lineHeight` | 1 | 4 | px |
| `letterSpacing` | 0.25 | 1 | px |
| `spacing` | 2 | 6 | px, gaps between neighbours and auto-layout spacing |
| `padding` | 2 | 6 | px, any side |
| `radius` | 1 | 4 | px |

```json
{ "tolerances": { "position": { "warn": 4, "error": 12 } } }
```

Some checks have fixed rules instead of a tolerance: a different font family is always an error, a font weight off by 200 or more is an error (100 is a warning), and a missing text layer is an error while a missing box is a warning.

## Checks

| Option | Meaning |
| --- | --- |
| `name` | Required. Used in reports, image file names and `--only` |
| `url` | Required. `http`, `https` or `file` URL of the page |
| `figma` | Frame link from **Copy link to selection**; must contain `node-id` |
| `design` | Snapshot file from `pixelcheck snapshot`, used instead of `figma` |
| `root` | CSS selector of the element that matches the frame, when the frame is one section of the page |
| `viewport` | `{ "width": 1440, "height": 900 }`; defaults to the frame width and 900px |
| `hide` | CSS selectors hidden before capture: cookie banners, chat widgets, admin bars |
| `ignore` | CSS selectors whose elements are never compared (they still show in screenshots) |
| `ignoreLayers` | Figma layer names to skip; `*` matches anything, e.g. `"Annotations/*"` |
| `selectors` | Figma layer name → CSS selector, for pairs PixelCheck cannot guess |
| `waitFor` | Wait for this selector before capturing, e.g. a slider that builds itself |
| `delay` | Extra milliseconds to wait after load |
| `timeout` | Milliseconds to wait for the page to load and for `waitFor` (default 30000) |
| `headers` | Extra HTTP headers for the page, e.g. `{ "x-vercel-protection-bypass": "${BYPASS}" }` |
| `auth` | HTTP basic auth: `{ "username": "qa", "password": "${STAGING_PASSWORD}" }` |
| `storageState` | A Playwright storage state file with the cookies of a logged-in session; see below |

Each check needs `figma` or `design`. With both, `design` wins, which is handy for running offline.

## Shared options

`defaults` holds check options that every check starts with, so a hide list or a login is written once:

```json
{
  "defaults": {
    "hide": ["#cookie-banner", "#wpadminbar"],
    "auth": { "username": "qa", "password": "${STAGING_PASSWORD}" }
  },
  "checks": [
    { "name": "home", "url": "${SITE_URL}/", "figma": "${HOME_FRAME}" },
    { "name": "pricing", "url": "${SITE_URL}/pricing", "figma": "${PRICING_FRAME}", "hide": [".chat-widget"] }
  ]
}
```

A check's own value wins. The lists `hide`, `ignore` and `ignoreLayers` are joined (pricing above hides all three selectors), and `headers` and `selectors` are merged name by name. Defaults also apply to a one-off `--url` check.

## Staging sites behind a login

Pick the option that matches how the site is locked:

- **A header or token** (Vercel protection bypass, Cloudflare Access service token, a preview key): `headers`, or `--header "Name: value"` on the command line.
- **A browser password prompt** (basic auth, often set in cPanel or the hosting panel): `auth`. This beats `https://user:pass@host` in the URL, which breaks on passwords with `@` or `/`.
- **A login form** (WordPress, a members area): log in once and save the session, then point `storageState` at the file:

  ```sh
  npx playwright codegen --save-storage=auth.json https://staging.example.com/wp-login.php
  ```

  The file holds live session cookies: keep it out of git and make it again when the session expires.

Keep passwords and tokens in environment variables with `${NAME}`. PixelCheck never writes them to the log or the reports.

## Issue kinds

Use these names in `disabledRules`: `color`, `background`, `font-family`, `font-size`, `font-weight`, `line-height`, `letter-spacing`, `text-content`, `text-transform`, `font-style`, `text-decoration`, `position`, `size`, `spacing`, `padding`, `radius`, `border`, `shadow`, `image`, `missing`, `visual`.

## Command line overrides

Flags win over the file: `--out`, `--format`, `--fail-on`, `--no-visual`, `--no-cache`, `--concurrency`, and `--viewport` and `--header` (applied to every check). `--url` replaces the file's checks with one check built from `--url`, `--figma` or `--design`, `--root` and `--name`.
