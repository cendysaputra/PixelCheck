# WordPress and Elementor

Most of what makes a WordPress page hard to compare is not the layout but what loads around it: cookie banners, chat bubbles, pop-ups, sliders that build themselves, and entrance animations. These settings deal with them.

## A starting config

```json
{
  "checks": [
    {
      "name": "home-desktop",
      "url": "${SITE_URL}/",
      "figma": "${HOME_DESKTOP_FRAME}",
      "viewport": { "width": 1440, "height": 900 },
      "hide": ["#wpadminbar", ".elementor-popup-modal", "#cookie-law-info-bar", ".cmplz-cookiebanner", ".chat-widget"],
      "waitFor": ".swiper-initialized",
      "ignoreLayers": ["Annotations*", "Grid"]
    },
    {
      "name": "home-mobile",
      "url": "${SITE_URL}/",
      "figma": "${HOME_MOBILE_FRAME}",
      "viewport": { "width": 390, "height": 844 },
      "hide": ["#wpadminbar", ".elementor-popup-modal", "#cookie-law-info-bar", ".cmplz-cookiebanner"]
    }
  ]
}
```

The class names in `hide` are examples from common plugins. Open the page in DevTools and copy the selectors your site actually uses.

## Things that trip up a comparison

**Cookie banners and pop-ups.** They cover the page and pair with nothing. Put their selectors in `hide` and PixelCheck makes them invisible before measuring. Hidden elements keep their space, which does not matter for the usual fixed banner, but a notice bar in the page flow still pushes everything down: switch it off on the staging site, or compare from `root` below it.

**Entrance animations.** Elementor's Motion Effects keep widgets invisible until they scroll into view. PixelCheck freezes CSS animations and scrolls through the page once before capturing, which reveals most of them. If a widget still comes out missing, add a `delay` of a few hundred milliseconds, or turn entrance animations off on the staging site.

**Sliders and carousels.** Wait for the slider to finish building with `waitFor` (for Swiper, `.swiper-initialized`), and make sure the first slide matches the design.

**Lazy images.** Native `loading="lazy"` and most lazy-load plugins load during the scroll. A placeholder that never swaps shows as an image box with the wrong background.

**The admin bar.** Capture runs logged out, so `#wpadminbar` is usually absent. Hiding it costs nothing and protects against a staging site that forces it.

**Breakpoints.** Elementor's default breakpoints are 767px and 1024px. A 768px tablet frame sits just inside the tablet range, which is what you want. Make one check per frame, each with its own `viewport`.

## Pointing at one section

A Figma frame often shows one section (a hero, a pricing table) rather than the whole page. Give the section a CSS ID in Elementor (Advanced > CSS ID), then use it as `root`:

```json
{ "name": "pricing", "url": "${SITE_URL}/pricing", "figma": "${PRICING_FRAME}", "root": "#pricing" }
```

## Tagging widgets

Text pairs by itself. For boxes that do not (cards, image frames), tag them with the Figma layer name:

- **Elementor Pro:** Advanced > Attributes, add `data-figma|Card / Pro`.
- **Elementor free or Gutenberg:** give the widget a CSS class or ID, then map it in the config: `"selectors": { "Card / Pro": ".card-pro" }`.
- **Theme templates:** add `data-figma="Card / Pro"` to the markup.

## Fonts

If the theme loads fonts from Google Fonts or from the theme folder, they load during capture too. If the site uses a font that only designers have installed, every text layer will show a font family mismatch: load the font on the site.
