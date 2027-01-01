# When the results look wrong

Start with `npx pixelcheck doctor`: it checks Node, Chromium, the Figma token and the config in one go. Then find the symptom below.

## Almost every layer is off by the same amount

- **Sideways:** the browser is not as wide as the frame. Set `viewport` to the frame's width, or compare one section with `root`. The report notes when the widths differ.
- **Down by 32px (46px on phones):** a WordPress admin bar. Add `"hidePresets": ["wordpress"]`; `hide` would leave the gap.
- **Down by the height of a bar or banner:** something in the page flow that the design does not have. Put it in `remove`, not `hide`.

## Every text layer has a different font

A web font did not load, so the page shows a fallback. The report names fonts that failed to load. Check the font's URL and licence (some only load on the live domain), or install the font on the CI machine.

## Layers are reported missing although they are on the page

- The text differs a lot from the design, so it could not pair by text: tag the element with `data-figma="Layer name"`, or map it with `selectors`.
- Names repeat (component instances): tag with the layer id, `data-figma="12:34"`.
- The element is hidden until something happens (a tab, an accordion): use `click`.
- It loads late (a slider, lazy content): use `waitFor` or `delay`.

"How layers were paired" at the bottom of each check in the HTML report shows which element each layer was compared with.

## A page never shows what the design shows

- **A login form:** the report says when the page was redirected to a login. Use `auth`, `headers` or `storageState`.
- **Dark mode or another language:** set `colorScheme` or `locale`.
- **A phone layout:** set `mobile: true` with a phone-sized `viewport`, or use a `mobile` variant. If the report says the page has no mobile viewport tag, add `<meta name="viewport" content="width=device-width, initial-scale=1">` to the page; without it, phones show the desktop layout zoomed out. Firefox has no phone mode, so check phones in `chromium` or `webkit`.
- **Dates, "today" or opening hours:** set `timezone`, so a CI machine in UTC shows what the designer saw.
- **Sections that load on the way down are missing:** they are loaded by scrolling once, up to 40,000px; for content behind a button, use `click`.

## Figma errors

- **403:** the token lacks the `file_content:read` scope, or its account cannot open the file. The error quotes Figma's own reason.
- **401:** the token expired or was revoked; make a new one.
- **429 / rate limit:** keep `cacheMinutes` above 0, or save snapshots with `pixelcheck snapshot` and use `design`.
- **The frame changed in Figma but the report shows the old one:** `pixelcheck cache clear`, or `--no-cache` for one run.
- **No pixel diff:** Figma does not render hidden, empty or very large frames; the layer checks still run.

## The run is flaky

- **A staging server sometimes answers 502 or times out:** `"retries": 2`.
- **Analytics or chat scripts keep the page busy:** `"block": ["*googletagmanager.com*", "*.hotjar.com/*"]`.
- **Different results each run:** animations, videos and carousels are frozen or paused, but content that changes (dates, prices) should go in `dynamicText`, and elements that move (ads, embeds) in `ignore`.

## Position or spacing of text looks wrong but the page is right

PixelCheck compares text where the words are: centred text by its centre, right-aligned text by its right edge, and the space next to a fixed-width text box from where its text sits. If a text layer in Figma is set to the wrong alignment, the comparison follows that setting, so fix the alignment in Figma or the page.

## The differences are real but on purpose

List them in the check's `accept` with a reason. They stay in the report as info and stop failing the run. For a site that already has many, compare with a baseline and use `--fail-on-new`; see [ci.md](ci.md#only-block-new-differences).
