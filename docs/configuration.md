# Configuration

PixelCheck looks for `pixelcheck.config.json` (or `.pixelcheckrc.json`) in the folder you run it from. Use `--config path/to/file.json` for another file. Paths in the file (`outDir`, each check's `design`) are relative to the file itself.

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
| `cacheMinutes` | `60` | Keep Figma responses in `.pixelcheck-cache` this long; `0` turns it off |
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

Each check needs `figma` or `design`. With both, `design` wins, which is handy for running offline.

## Issue kinds

Use these names in `disabledRules`: `color`, `background`, `font-family`, `font-size`, `font-weight`, `line-height`, `letter-spacing`, `text-content`, `text-transform`, `position`, `size`, `spacing`, `padding`, `radius`, `border`, `missing`, `visual`.

## Command line overrides

Flags win over the file: `--out`, `--format`, `--fail-on`, `--no-visual`, `--no-cache`, and `--viewport` (applied to every check). `--url` replaces the file's checks with one check built from `--url`, `--figma` or `--design`, `--root` and `--name`.
