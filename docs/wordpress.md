# WordPress and Elementor

Most of what makes a WordPress page hard to compare is not the layout but what loads around it: cookie banners, chat bubbles, pop-ups, sliders that build themselves, and entrance animations. These settings deal with them.

## A starting config

```json
{
  "defaults": {
    "hidePresets": ["wordpress", "cookie-banners", "chat-widgets", "woocommerce", "popups"],
    "hide": [".elementor-popup-modal"],
    "ignoreLayers": ["Annotations*", "Grid"]
  },
  "checks": [
    {
      "name": "home",
      "url": "${SITE_URL}/",
      "waitFor": ".swiper-initialized",
      "variants": [
        { "name": "desktop", "figma": "${HOME_DESKTOP_FRAME}", "viewport": { "width": 1440, "height": 900 } },
        { "name": "mobile", "figma": "${HOME_MOBILE_FRAME}", "viewport": { "width": 390, "height": 844 }, "mobile": true }
      ]
    }
  ]
}
```

`hidePresets` covers the admin bar, the consent banners of common cookie plugins (CookieYes, Complianz, Cookie Notice, GDPR Cookie Compliance, Borlabs, Cookiebot, OneTrust and others) and chat bubbles and WhatsApp buttons (Join.chat, WP Social Chat, Tidio, Crisp, Tawk.to and others). For anything else, open the page in DevTools and add the selectors your site uses to `hide`. This runs `home-desktop` and `home-mobile` from one check.

## Things that trip up a comparison

**Cookie banners and pop-ups.** They cover the page and pair with nothing. Put their selectors in `hide` and PixelCheck makes them invisible before measuring. Hidden elements keep their space, which does not matter for the usual fixed banner, but a notice bar in the page flow still pushes everything down: switch it off on the staging site, or compare from `root` below it.

**Analytics and chat scripts.** `"block": ["*googletagmanager.com*", "*connect.facebook.net*", "*.hotjar.com/*"]` keeps them from loading at all, which also makes the page settle sooner. A consent cookie in `cookies` keeps a cookie banner away without hiding anything.

**Entrance animations.** Elementor's Motion Effects keep widgets invisible until they scroll into view. PixelCheck freezes CSS animations and scrolls through the page once before capturing, which reveals most of them. If a widget still comes out missing, add a `delay` of a few hundred milliseconds, or turn entrance animations off on the staging site.

**Sliders and carousels.** Wait for the slider to finish building with `waitFor` (for Swiper, `.swiper-initialized`), and make sure the first slide matches the design.

**Lazy images.** Native `loading="lazy"` and most lazy-load plugins load during the scroll, and PixelCheck waits a few seconds for them to finish. A placeholder that never swaps shows as an image box with the wrong background, and an image that fails to load is reported as a broken image.

**The admin bar.** Capture runs logged out, so `#wpadminbar` is usually absent, but a saved login (`storageState`) brings it back. WordPress then moves the whole page down 32px (46px on phones). The `wordpress` preset, or `"remove": ["#wpadminbar"]`, takes the bar out and gives that room back; `hide` would leave the gap.

**Screen-reader text.** Themes print "Skip to content" and similar labels with the `screen-reader-text` class. PixelCheck skips text clipped this way, so it never pairs with a design layer.

**Staging behind a login.** For a site behind WordPress's own login (or a "coming soon" plugin), log in once and save the session, then point `storageState` at the file:

```sh
npx playwright codegen --save-storage=auth.json https://staging.example.com/wp-login.php
```

For basic auth set in the hosting panel, use `auth` instead. Both are described in [configuration.md](configuration.md#staging-sites-behind-a-login).

**Multilingual sites.** With WPML or Polylang set to follow the browser language, add `"locale": "id-ID"` (or the language of the frame) to the check.

**Prices, dates and stock.** WooCommerce prices and post dates change; list those layers in `dynamicText` so only their style is compared.

**Breakpoints.** Elementor's default breakpoints are 767px and 1024px. A 768px tablet frame sits just inside the tablet range, which is what you want. Give each frame its own variant with its own `viewport`.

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
