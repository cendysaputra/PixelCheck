import { describe, expect, it } from "vitest";
import { HIDE_PRESET_NAMES, HIDE_PRESETS, withPresets } from "../../src/capture/presets.js";
import { mergeConfig } from "../../src/config/merge.js";
import { findConfigProblems } from "../../src/config/validate.js";

describe("hide presets", () => {
  it("adds the presets' selectors to the check's own lists without repeats", () => {
    const out = withPresets(["wordpress", "chat-widgets"], [".joinchat", "#promo"], []);
    expect(out.remove).toEqual(["#wpadminbar"]);
    expect(out.hide.filter((s) => s === ".joinchat")).toHaveLength(1);
    expect(out.hide).toContain("#promo");
    expect(out.hide).toContain("#tidio-chat");
    expect(withPresets(undefined, ["#a"], ["#b"])).toEqual({ hide: ["#a"], remove: ["#b"] });
  });

  it("only uses ids and classes that belong to the tools", () => {
    for (const name of HIDE_PRESET_NAMES) {
      for (const sel of [...HIDE_PRESETS[name].hide, ...HIDE_PRESETS[name].remove]) expect(sel, sel).toMatch(/^(iframe)?[#.][\w-]+$/);
    }
  });

  it("is checked in the config and the schema knows every preset", async () => {
    const check = { name: "home", url: "https://x.test", design: "d.json" };
    expect(findConfigProblems(mergeConfig({ checks: [{ ...check, hidePresets: ["cookie-banner"] }] }))).toEqual([
      'Check "home": unknown hide preset "cookie-banner" (did you mean "cookie-banners"?). Presets: wordpress, cookie-banners, chat-widgets, woocommerce, popups.',
    ]);
    const { readFileSync } = await import("node:fs");
    const schema = JSON.parse(readFileSync(new URL("../../pixelcheck.schema.json", import.meta.url), "utf8"));
    expect(schema.definitions.check.properties.hidePresets.items.enum).toEqual(HIDE_PRESET_NAMES);
  });
});
