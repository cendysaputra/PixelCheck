# Configuration

PixelCheck looks for `pixelcheck.config.json` (or `.pixelcheckrc.json`) in the folder you run it from. Use `--config path/to/file.json` for another file. Paths in the file (`outDir`, each check's `design` and `storageState`) are relative to the file itself. An option the file does not know, such as a misspelt `"tolerance"`, is an error that names the option PixelCheck thinks you meant.

Any string may contain `${NAME}`, which is replaced by the environment variable `NAME`, or `${NAME:-fallback}`, which uses the fallback when `NAME` is unset or empty. That keeps URLs and secrets out of the file:

```json
{ "name": "home", "url": "${SITE_URL:-http://localhost:3000}/", "figma": "${HOME_FRAME}" }
```

Variables can also come from a `.env` file with `--env-file .env`; a variable already set in the shell wins over the file.

Add `"$schema": "./node_modules/pixelcheck/pixelcheck.schema.json"` at the top and VS Code (and most editors) will suggest and check every option below.

## Top level

| Option | Default | Meaning |
| --- | --- | --- |
| `outDir` | `"pixelcheck-report"` | Report folder |
| `formats` | `["html", "json"]` | Any of `html`, `json`, `markdown`, `junit`, `csv` |
| `failOn` | `"error"` | Exit with code 1 when an issue at or above this level is found: `error`, `warning`, `info` or `never` |
| `tolerances` | see below | When a difference becomes a warning or an error |
| `disabledRules` | `[]` | Issue kinds to skip, e.g. `["letter-spacing", "visual"]` |
| `severity` | `{}` | Fixed level for an issue kind, e.g. `{ "letter-spacing": "info", "missing": "error" }`; see below |
| `visual.enabled` | `true` | Run the pixel diff (needs the Figma render) |
| `visual.threshold` | `0.1` | How different two pixels must be to count, 0 to 1 |
| `visual.maxDiffPercent` | `5` | Share of differing pixels that raises a warning; twice that is an error |
| `cacheMinutes` | `60` | Keep Figma responses in `.pixelcheck-cache` this long; `0` turns it off. Files older than this (and at least a day old) are removed on the next run |
| `concurrency` | `1` | How many checks run at the same time, 1 to 16. 2 to 4 speeds up configs with many pages |
| `retries` | `0` | Extra tries, up to 5, when a page fails to load (timeout, network error, HTTP 5xx); a 404 is not tried again |
| `extends` | none | Another config file to start from, relative to this one; see below |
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

## Severity

Tolerances decide how big a difference must be before it counts. `severity` overrides the level an issue kind ends up at, whatever its size. Each value is `error`, `warning` or `info`:

```json
{ "severity": { "letter-spacing": "info", "text-content": "error" } }
```

Here letter spacing never fails the run (unless `failOn` is `"info"`, which fails on every issue), and any copy change does. A kind in `disabledRules` is skipped altogether, which `severity` cannot undo.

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
| `hidePresets` | Ready-made lists: `wordpress` (removes the admin bar and the gap it leaves), `cookie-banners` (common consent tools and plugins), `chat-widgets` (chat bubbles and WhatsApp buttons), `woocommerce` (the store notice bar), `popups` (Elementor Pro and Popup Maker pop-ups that open on load) |
| `remove` | CSS selectors taken out of the layout before capture (`display: none`), for bars that push the page down and are not in the design |
| `ignore` | CSS selectors whose elements are never compared (they still show in screenshots) |
| `ignoreLayers` | Figma layer names to skip; `*` matches anything, e.g. `"Annotations/*"` |
| `selectors` | Figma layer name → CSS selector, for pairs PixelCheck cannot guess |
| `waitFor` | Wait for this selector before capturing, e.g. a slider that builds itself |
| `click` | CSS selectors clicked in order before capture, e.g. a tab or an accordion that the frame shows open. A selector that is not found is skipped with a warning |
| `delay` | Extra milliseconds to wait after load |
| `timeout` | Milliseconds to wait for the page to load and for `waitFor` (default 30000) |
| `headers` | Extra HTTP headers for the page, e.g. `{ "x-vercel-protection-bypass": "${BYPASS}" }` |
| `auth` | HTTP basic auth: `{ "username": "qa", "password": "${STAGING_PASSWORD}" }` |
| `storageState` | A Playwright storage state file with the cookies of a logged-in session; see below |
| `colorScheme` | `"light"` (default) or `"dark"`, for checking a dark-mode frame |
| `browser` | `"chromium"` (default, as Chrome and Edge), `"firefox"` or `"webkit"` (as Safari). The last two need `npx playwright install firefox` or `webkit` once. `--browser` sets it for every check |
| `timezone` | Time zone the page sees, such as `"Asia/Jakarta"`, so dates and "today" come out as in the design on any machine |
| `block` | Requests the browser does not make, by URL with `*`, e.g. `["*googletagmanager.com*", "*.hotjar.com/*"]`: analytics, chat and ad scripts |
| `cookies` | Cookies set for the page's site before it loads, e.g. `{ "cookieyes-consent": "consent:yes" }` so a consent banner never shows |
| `mobile` | `true` opens the page as a phone: a mobile browser name, touch, and the page's own `<meta name="viewport">`. Use it with a phone-sized `viewport` for a mobile frame |
| `locale` | Browser language such as `"id-ID"`, for sites that pick their language from the browser |
| `tolerances` | Tolerances for this page only, laid over the top-level ones field by field |
| `disabledRules` | Issue kinds to skip on this page only, added to the top-level list |
| `failOn` | The top-level `failOn` for this check only, e.g. `"never"` for a page that is still being built; `--fail-on` replaces it |
| `accept` | Differences kept on purpose, e.g. `[{ "layer": "Hero Title", "kind": "letter-spacing", "reason": "optical spacing" }]`; see [Accepted differences](#accepted-differences) |
| `variants` | The same page in other sizes or states, each a check of its own; see [Desktop and mobile](#desktop-and-mobile) |
| `dynamicText` | Text layers whose words change (dates, prices, names), by name with `*`; paired by position, words not compared, style still compared |

Each check needs `figma` or `design` (or variants that have them). With both, `design` wins, which is handy for running offline.

`hide` keeps the space an element takes (it becomes invisible), `remove` gives the space back. Use `hide` for things that float over the page, like chat bubbles, and `remove` for bars that push it down, like a WordPress admin bar or a notice strip.

## Accepted differences

Some differences are decisions, not bugs. List them in a check's `accept` so they stop failing the run:

```json
"accept": [
  { "layer": "Hero Title", "kind": "letter-spacing", "reason": "optical spacing on large text" },
  { "layer": "Footer/*", "kind": "color", "reason": "waits for the brand refresh" },
  { "kind": "shadow" },
  { "selector": "*.promo-marquee", "kind": "size", "reason": "the marquee scrolls past the edge on purpose" }
]
```

`layer` is a Figma layer name, `selector` an element's selector as the report shows it (both with `*` for anything), and `kind` an [issue kind](#issue-kinds); give any of them. `selector` also reaches issues about the whole page, such as a page that scrolls sideways because of that element. A matching issue stays in the reports as info with the reason after it, so it is still visible, but it no longer fails the run or lowers the score. `accept` in `defaults` and in a check are joined. To drop a kind everywhere without a trace, use `disabledRules` instead.

## In Safari and Firefox too

A variant can repeat a check in another browser engine:

```json
{
  "name": "home",
  "url": "${SITE_URL}/",
  "figma": "https://www.figma.com/design/KEY/Site?node-id=1-2",
  "variants": [{ "name": "safari", "browser": "webkit" }]
}
```

This runs `home` in Chromium and `home-safari` in WebKit, the engine behind Safari on macOS and every browser on iPhone. The reports name the engine of each check. Firefox has no phone mode, so `mobile` there only sets the phone's user agent and touch.

## Desktop and mobile

A page with a frame per screen size is one check with `variants`. Each variant has a name and the options that differ; it runs as a check of its own named `<check>-<variant>`:

```json
{
  "name": "home",
  "url": "${SITE_URL}/",
  "hide": ["#cookie-banner"],
  "variants": [
    { "name": "desktop", "figma": "${HOME_DESKTOP}", "viewport": { "width": 1440, "height": 900 } },
    { "name": "mobile", "figma": "${HOME_MOBILE}", "viewport": { "width": 390, "height": 844 }, "mobile": true }
  ]
}
```

This runs `home-desktop` and `home-mobile`. A variant's options are laid over the check's the same way a check is laid over `defaults`: its own values win and lists are joined. `--only "home-*"` runs both, `--only home-mobile` one.

## Shared options

`defaults` holds check options that every check starts with, so a hide list or a login is written once:

```json
{
  "defaults": {
    "hidePresets": ["wordpress", "cookie-banners"],
    "hide": ["#cookie-banner"],
    "auth": { "username": "qa", "password": "${STAGING_PASSWORD}" }
  },
  "checks": [
    { "name": "home", "url": "${SITE_URL}/", "figma": "${HOME_FRAME}" },
    { "name": "pricing", "url": "${SITE_URL}/pricing", "figma": "${PRICING_FRAME}", "hide": [".chat-widget"] }
  ]
}
```

A check's own value wins (a check's `click` list replaces the default one, since the order matters). The lists `hide`, `remove`, `hidePresets`, `block`, `ignore`, `ignoreLayers`, `dynamicText` and `disabledRules` are joined (pricing above hides all three selectors), and `headers`, `selectors`, `cookies` and `tolerances` are merged name by name. Defaults also apply to a one-off `--url` check.

## Sharing settings between sites

An agency with many sites can keep the common settings in one file and start each site's config from it:

```json
{
  "extends": "../shared/pixelcheck.base.json",
  "checks": [{ "name": "home", "url": "${SITE_URL}/", "figma": "${HOME_FRAME}" }]
}
```

The file's own options win. `tolerances` and `visual` are merged field by field, `defaults` are combined as above, and `checks` replace the base file's checks when the file lists any. Paths stay relative to the file that wrote them.

## Staging sites behind a login

Pick the option that matches how the site is locked:

- **A header or token** (Vercel protection bypass, Cloudflare Access service token, a preview key): `headers`, or `--header "Name: value"` on the command line.
- **A browser password prompt** (basic auth, often set in cPanel or the hosting panel): `auth`. This beats `https://user:pass@host` in the URL, which breaks on passwords with `@` or `/`.
- **A login form** (WordPress, a members area): log in once and save the session, then point `storageState` at the file:

  ```sh
  npx playwright codegen --save-storage=auth.json https://staging.example.com/wp-login.php
  ```

  The file holds live session cookies: keep it out of git and make it again when the session expires.

Headers and `auth` are only sent to the origin of the page under test (same scheme, host and port), not to CDNs, font services or analytics the page loads. A login that redirects to another host (single sign-on) does not get them either; use `storageState` for that.

Keep passwords and tokens in environment variables with `${NAME}`. PixelCheck does not write `headers`, `auth` or the Figma token to the log or the reports.

## Issue kinds

Use these names in `disabledRules`: `color`, `background`, `font-family`, `font-size`, `font-weight`, `line-height`, `letter-spacing`, `text-content`, `text-transform`, `font-style`, `text-decoration`, `text-align`, `position`, `size`, `spacing`, `padding`, `radius`, `border`, `shadow`, `image`, `missing`, `visual`.

## Command line overrides

Flags win over the file: `--out`, `--format`, `--fail-on`, `--no-visual`, `--no-cache`, `--concurrency`, `--retries`, and `--viewport` and `--header` (applied to every check). `--dry-run` checks the file and lists the checks without running them.

Picking checks: `--only` and `--skip` take a check name and can be given more than once; `*` matches anything, so `--only "blog-*" --skip blog-archive` runs every blog page but one. A name that matches nothing is an error that suggests the closest name.

`--baseline <report.json>` compares the run with an earlier one: new issues are marked and fixed ones counted, and `--fail-on-new` fails only on new issues; see [ci.md](ci.md#only-block-new-differences).

`--open` opens the HTML report in your browser when the run ends (not on CI). `--url` also takes `localhost:3000`, a bare domain such as `staging.example.com` (https is added) or the path of an HTML file.

The terminal lists the first 20 issues of each check; `--max-issues 50` lists more (the reports always have all of them). Info notes are left out of the terminal unless you add `--show-info`.

The Figma cache lives in `.pixelcheck-cache` in the folder you run from; set `PIXELCHECK_CACHE_DIR` to keep it elsewhere. The folder holds its own `.gitignore`, so it is never committed by accident. `pixelcheck cache` shows what it holds and `pixelcheck cache clear` empties it. `--url` replaces the file's checks with one check built from `--url`, `--figma` or `--design`, `--root` and `--name`.
