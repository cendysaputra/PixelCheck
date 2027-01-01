export const MAIN_HELP = `pixelcheck: compare a live web page with its Figma design

Usage
  pixelcheck compare [options]     Check pages against Figma frames (default command)
  pixelcheck snapshot [options]    Save a Figma frame to a file, so checks run without a token
  pixelcheck init [options]        Write a starter pixelcheck.config.json
  pixelcheck doctor                Check Node, the browser, the Figma token and the config
  pixelcheck report [options]      Write reports again from report.json files, merging them
  pixelcheck cache [info|clear]    Show or empty the folder of cached Figma responses

Quick start
  export FIGMA_TOKEN=figd_...
  pixelcheck compare --url http://localhost:3000 --figma "https://www.figma.com/design/KEY/Site?node-id=12-34"

Run "pixelcheck <command> --help" for the options of one command.

Environment
  FIGMA_TOKEN           Figma personal access token (scope file_content:read)
  PIXELCHECK_CHROMIUM   Path to a Chrome or Chromium to use instead of Playwright's
  PIXELCHECK_CACHE_DIR  Folder for cached Figma responses (default .pixelcheck-cache)
  FORCE_COLOR, NO_COLOR Turn coloured output on (FORCE_COLOR=1) or off
`;

export const COMPARE_HELP = `pixelcheck compare: check pages against Figma frames

With a config file (pixelcheck.config.json in this folder, or --config):
  pixelcheck compare [--only home --only pricing]

For one page, without a config file:
  pixelcheck compare --url <page> --figma <frame link> [--root "#pricing"] [--viewport 1440x900]

Options
  -c, --config <file>      Config file to use
      --env-file <file>    Read variables (FIGMA_TOKEN, SITE_URL, …) from a .env file
  -u, --url <url>          Page to check (makes a one-off check)
  -f, --figma <link>       Figma frame link, from "Copy link to selection"
  -d, --design <file>      Design snapshot to use instead of --figma
  -n, --name <name>        Name of the one-off check
      --root <selector>    Element that matches the frame, when the frame is one section
      --viewport <WxH>     Browser size; defaults to the frame width × 900
      --header <h>         Extra request header "Name: value" for every page (repeatable)
      --only <name>        Run only this check (repeatable; * matches anything, e.g. "home-*")
      --skip <name>        Leave this check out (repeatable; * works here too)
  -j, --concurrency <n>    Check this many pages at the same time (default 1)
      --retries <n>        Try a page again this many times when it fails to load (default 0)
      --browser <name>     chromium (default), firefox or webkit (Safari) for every check
  -o, --out <dir>          Report folder (default pixelcheck-report)
      --format <list>      html, json, markdown, junit, csv, css (repeatable or comma separated)
      --fail-on <level>    error, warning, info or never (default error)
      --no-visual          Skip the pixel diff
      --no-cache           Always fetch from Figma
      --dry-run            Check the config and list the checks, without running them
      --annotations        Print GitHub Actions annotations (on by default inside GitHub Actions)
      --no-annotations     Do not print them, even inside GitHub Actions
      --token <token>      Figma token; prefer the FIGMA_TOKEN variable
      --token-stdin        Read the Figma token from standard input
      --max-issues <n>     Issues listed per check in the terminal (default 20; the reports have all)
      --show-info          List info notes in the terminal too
      --open               Open the HTML report in the browser when the run ends
      --watch <dir>        Check again each time a file in this folder changes, until Ctrl+C (repeatable)
      --baseline <file>    Compare with report.json from an earlier run: marks new issues, counts fixed ones
      --fail-on-new        With --baseline, fail only on new issues at failOn, not ones the baseline had
  -q, --quiet              Print only the summary line
  -v, --verbose            Print debug details

Exit codes: 0 passed, 1 a check failed, 2 bad options or config, 3 Figma or browser error,
130 stopped with Ctrl+C (the report then holds the checks that finished).
`;

export const SNAPSHOT_HELP = `pixelcheck snapshot: save a Figma frame for offline checks

  pixelcheck snapshot --figma <frame link> --out designs/home.json
  pixelcheck snapshot --all [--only home] [--skip "blog-*"]

The file holds the layers and a PNG render of the frame. Commit it, point a check's
"design" at it, and CI no longer needs a Figma token. Make it again when the design changes.
--all refreshes the snapshot of every check in the config that has both "figma" and "design".

Options
  -f, --figma <link>         Figma frame link (required)
  -o, --out <file>           Where to write the snapshot (required)
      --all                  Refresh every snapshot listed in the config instead
  -c, --config <file>        Config file to use with --all
      --env-file <file>      Read variables such as FIGMA_TOKEN from a .env file
      --only <name>          With --all, refresh only this check (repeatable; * matches anything)
      --skip <name>          With --all, leave this check out (repeatable)
      --no-image             Leave out the PNG render (no pixel diff later)
      --ignore-layer <glob>  Drop layers by name, e.g. "Annotations/*" (repeatable)
      --token <token>        Figma token; prefer the FIGMA_TOKEN variable
      --token-stdin          Read the Figma token from standard input
  -q, --quiet                Print nothing on success
`;

export const INIT_HELP = `pixelcheck init: write a starter pixelcheck.config.json in this folder

  pixelcheck init [--url http://localhost:3000 --figma "<frame link>"]

Options
  -u, --url <url>      Page of the first check (default \${SITE_URL}/)
  -f, --figma <link>   Figma frame link of the first check
      --force          Overwrite an existing config file
`;

export const DOCTOR_HELP = `pixelcheck doctor: check that everything PixelCheck needs is in place

  pixelcheck doctor [--offline] [-c pixelcheck.config.json] [--env-file .env]

Checks the Node version, that Playwright's Chromium is installed, that FIGMA_TOKEN is set and
accepted by Figma (skipped with --offline), and that the config file is valid.
Exits with 3 when something needs fixing.

Options:
      --offline          Do not ask Figma whether the token works
  -c, --config <file>    Config file to check (default: pixelcheck.config.json in this folder)
      --env-file <file>  Read FIGMA_TOKEN and the config's variables from a .env file
`;

export const REPORT_HELP = `pixelcheck report: write reports again from report.json, or merge several runs

  pixelcheck report --from shard-1/report.json --from shard-2/report.json --format html,md --out merged

Reads each report.json with the screenshots next to it, joins their checks into one run and
writes the reports you ask for. Use it to merge the shards of a CI job, or to make report.md
or junit.xml from a report.json you already have. Exits like compare: 1 when a check fails.

Options
      --from <file>      A report.json from an earlier run (required; repeatable)
  -o, --out <dir>        Report folder (default pixelcheck-report)
      --format <list>    html, json, markdown, junit, csv (default html)
      --fail-on <level>  error, warning, info or never (default: the first report's)
  -q, --quiet            Print nothing
`;

export const CACHE_HELP = `pixelcheck cache: show or empty the Figma cache

  pixelcheck cache          How many Figma responses are cached, and their size
  pixelcheck cache clear    Delete them all, so the next run asks Figma again

The cache is .pixelcheck-cache in this folder, or PIXELCHECK_CACHE_DIR. Only the cache's own
files are touched. compare --no-cache skips the cache for one run without deleting it.
`;

