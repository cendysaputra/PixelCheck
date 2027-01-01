/**
 * Selectors for things that load around a page on most sites and pair with nothing in a design.
 * Fixed overlays are hidden (they keep no room in the page); bars that push the page down are
 * removed. Only ids and classes the tools themselves use, so a preset cannot hide a site's own content.
 */
export const HIDE_PRESETS = {
  /** The WordPress admin bar, which also pushes the page down by its height */
  wordpress: { hide: [], remove: ["#wpadminbar"] },
  /** Consent banners of the common cookie tools and WordPress plugins */
  "cookie-banners": {
    hide: [
      "#CybotCookiebotDialog",
      "#onetrust-consent-sdk",
      "#usercentrics-root",
      "#didomi-host",
      ".cc-window",
      ".cky-consent-container",
      "#cookie-law-info-bar",
      "#cookie-notice",
      ".cmplz-cookiebanner",
      "#moove_gdpr_cookie_info_bar",
      ".iubenda-cs-container",
      "#BorlabsCookieBox",
    ],
    remove: [],
  },
  /** Chat bubbles and floating WhatsApp buttons */
  "chat-widgets": {
    hide: [
      "#tidio-chat",
      "#crisp-chatbox",
      ".intercom-lightweight-app",
      "#intercom-container",
      "#hubspot-messages-iframe-container",
      "iframe#launcher",
      ".joinchat",
      "#qlwapp",
      ".wa__btn_popup",
      ".tawk-min-container",
    ],
    remove: [],
  },
  /** WooCommerce's store notice, a bar fixed to the top or bottom of every page */
  woocommerce: { hide: [".woocommerce-store-notice"], remove: [] },
  /** Pop-ups of Elementor Pro and Popup Maker that open on page load */
  popups: { hide: [".elementor-popup-modal", ".pum-overlay"], remove: [] },
} as const satisfies Record<string, { hide: readonly string[]; remove: readonly string[] }>;

export type HidePreset = keyof typeof HIDE_PRESETS;

export const HIDE_PRESET_NAMES = Object.keys(HIDE_PRESETS) as HidePreset[];

/** The check's own hide and remove lists with its presets' selectors added */
export function withPresets(presets: readonly string[] | undefined, hide: readonly string[] = [], remove: readonly string[] = []): { hide: string[]; remove: string[] } {
  const h = new Set(hide);
  const r = new Set(remove);
  for (const name of presets ?? []) {
    const preset = HIDE_PRESETS[name as HidePreset];
    if (!preset) continue;
    preset.hide.forEach((s) => h.add(s));
    preset.remove.forEach((s) => r.add(s));
  }
  return { hide: [...h], remove: [...r] };
}
