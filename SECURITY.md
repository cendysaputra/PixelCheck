# Security

## Supported versions

Only the latest commit on `main` gets fixes. PixelCheck has no published release yet.

## Reporting a vulnerability

Please do not open a public issue for a security problem. Use **Security > Report a vulnerability** on this repository. If that button is missing, open an issue without technical details and ask for a private contact.

Include the PixelCheck version (`pixelcheck doctor` prints it), your Node.js version and operating system, the command you ran, and what happened.

## In scope

- A Figma token, `headers`, `auth` or a URL secret ending up in the log, a report, the cache, or a request to a site other than the one under test.
- A config, a page or a Figma file that makes PixelCheck read or write files outside the report and cache folders.
- Report output (HTML, Markdown, JUnit, CSV, GitHub annotations) that a page or design can use to inject markup, links or commands.

## Out of scope

- What the page under test does in the browser: PixelCheck opens it like any visitor would.
- Problems in Playwright, Chromium or Node.js themselves; report those to their projects.
