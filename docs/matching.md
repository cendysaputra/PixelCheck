# How layers are paired

Before PixelCheck can say "this heading is 2px too low", it has to know which element on the page is that heading. It pairs Figma layers with page elements in four passes. Each layer and each element is used at most once per pass, best pair first.

1. **Tagged elements.** An element with `data-figma="Layer name"`, or one matched by a check's `selectors`, pairs with the layer of that name (case does not matter). When names repeat, as they do inside components, use the layer's id instead: `data-figma="12:34"`, or `12-34` as it appears in a Figma link's `node-id`. This always wins.
2. **Text.** Each text layer pairs with the element whose own text is most alike (at least 60% similar), with nearby elements preferred when the same words appear twice. Text transforms and extra spaces are ignored, so "GET STARTED" in the design matches "Get started" styled with `text-transform: uppercase`.
3. **Boxes.** Layers that draw something of their own (a fill, a stroke, a radius, padding, or an image) pair with the element they overlap most, at least 40% IoU, preferring elements of a similar size and colour.

4. **Icons.** Small vectors, and icon components with no fill of their own (up to 64px), pair by position with the page's small `<svg>` and `<img>` elements. The outer icon pairs, not the paths inside it, and only its position, size and spacing are compared, since its strokes and fills draw the picture. An icon with no partner is not reported missing.

Everything else is left alone: groups, larger decorative vectors, and frames that only hold other layers. A text layer or box with no partner is reported as missing.

Text layers listed in a check's `dynamicText` skip the text pass: their words change on the page (a date, a price, a user name), so they pair with the text element in the same place instead, and only their style is compared.

## What counts as page text

- An element's own text, plus links and other inline elements inside its sentence.
- The placeholder of an empty input or textarea (in the placeholder's colour), and the chosen option of a select.
- Text inside web components with an open shadow root.

Left out: text only screen readers get (WordPress `.screen-reader-text`, Tailwind `sr-only`), elements that sit outside the page such as off-canvas menus, the shapes inside an inline SVG (the SVG itself is one element), and anything matched by `ignore` or hidden with `hide`.

One element may pair with both a text layer and a box layer. A button is often a single `<a>` on the page but a frame plus a label in Figma.

## When pairing goes wrong

The report lists which method paired each layer (`hint`, `text` or `geometry`) and its confidence in `report.json`. If a box paired with the wrong element, or a layer shows as missing although it is there, tag it.

In the markup:

```html
<section class="pricing" data-figma="Pricing">
  <div class="plan plan--pro" data-figma="Plan Pro">…</div>
</section>
```

Or from the config, when you cannot (or would rather not) change the markup:

```json
"selectors": {
  "Plan Pro": ".pricing .plan:nth-child(2)",
  "Footer / Newsletter": "footer form"
}
```

A selector that matches nothing is reported in the log, so typos show up.

## Name Figma layers for pairing

Pairing works best when the design file is tidy. These habits help:

- **Real copy in the design.** Lorem ipsum in Figma and real text on the page cannot pair by text. Fill the design with the final copy, or tag the elements.
- **Unique names for boxes you care about.** "Card", "Card", "Card" makes tags ambiguous; "Card / Starter", "Card / Pro" does not.
- **Annotations in their own group.** Put redlines, notes and grids in a group such as `Annotations` and skip it with `"ignoreLayers": ["Annotations*"]`.
- **Hide what is not built.** Layers hidden in Figma, set to 0% opacity, or lying outside the frame (or outside a parent frame with Clip content on) are skipped, so a parked "old hero" does not show up as missing.
- **One frame per breakpoint.** A 1440px frame and a 390px frame are two checks with two viewports, not one.

## Coordinates

Positions are compared relative to the frame on one side and the page (or the `root` element) on the other. If the page is wider than the frame, for example a 1440px page checked against a 1280px frame without `--viewport`, everything centred drifts sideways and the report notes the width difference. Match the viewport to the frame, or use `root` to compare one container.
