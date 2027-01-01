import { describe, expect, it } from "vitest";
import { mergeConfig } from "../../src/config/merge.js";
import { assertValidConfig, findConfigProblems } from "../../src/config/validate.js";

const check = { name: "home", url: "https://example.test", figma: "https://www.figma.com/design/abc/x?node-id=1-2" };

describe("findConfigProblems", () => {
  it("accepts a minimal valid config", () => {
    expect(findConfigProblems(mergeConfig({ checks: [check] }))).toEqual([]);
  });

  it("flags unknown formats and failOn values", () => {
    const c = mergeConfig({ formats: ["pdf" as never], failOn: "sometimes" as never });
    const p = findConfigProblems(c);
    expect(p.some((x) => x.includes('"pdf"'))).toBe(true);
    expect(p.some((x) => x.startsWith("failOn"))).toBe(true);
  });

  it("flags warn larger than error and negative tolerances", () => {
    const p = findConfigProblems(mergeConfig({ tolerances: { color: { warn: 9 }, radius: { error: -1 } } }));
    expect(p).toContain('Tolerance "color": warn (9) is larger than error (5).');
    expect(p).toContain('Tolerance "radius" must not be negative.');
  });

  it("flags values of the wrong type instead of coercing them", () => {
    const p = findConfigProblems(
      mergeConfig({ checks: [check], visual: { enabled: "false" } as never, cacheMinutes: "60" as never, tolerances: { color: { warn: "1" } } as never }),
    );
    expect(p).toContain("visual.enabled must be true or false.");
    expect(p).toContain("cacheMinutes must be a number.");
    expect(p).toContain('Tolerance "color" needs numbers for warn and error.');
  });

  it("flags misspelt tolerance names and visual options", () => {
    const p = findConfigProblems(
      mergeConfig({ checks: [check], tolerances: { fontsize: { warn: 1, error: 2 } } as never, visual: { maxDiff: 1 } as never }),
    );
    expect(p).toContain('tolerances: unknown name "fontsize" (did you mean "fontSize"?).');
    expect(p.some((x) => x.startsWith('visual: unknown option "maxDiff"'))).toBe(true);
  });

  it("flags checks without a design source, bad urls and duplicates", () => {
    const p = findConfigProblems(
      mergeConfig({
        checks: [
          { name: "a", url: "ftp://x" },
          { name: "a", url: "https://ok.test", design: "a.json" },
        ],
      }),
    );
    expect(p).toContain('Check "a": url must start with http://, https:// or file:.');
    expect(p).toContain('Check "a" needs either "figma" (frame URL) or "design" (snapshot file).');
    expect(p).toContain('Check "a" is defined twice.');
  });

  it("flags bad viewport and delay", () => {
    const p = findConfigProblems(
      mergeConfig({ checks: [{ ...check, viewport: { width: 0, height: 800 }, delay: -5 }] }),
    );
    expect(p).toHaveLength(2);
  });

  it("flags a viewport with an extra zero and empty selectors", () => {
    const p = findConfigProblems(
      mergeConfig({ checks: [{ ...check, viewport: { width: 14400, height: 900 }, hide: ["#cookie", " "], click: [""] }] }),
    );
    expect(p).toEqual([
      'Check "home": viewport 14400×900 is larger than 10000 pixels; check for an extra zero.',
      'Check "home": hide has an empty selector.',
      'Check "home": click has an empty selector.',
    ]);
  });

  it("flags empty selectors in selectors and waitFor", () => {
    const p = findConfigProblems(mergeConfig({ checks: [{ ...check, selectors: { "Hero Card": "", CTA: "a.cta" }, waitFor: "" }] }));
    expect(p).toEqual(['Check "home": selectors maps "Hero Card" to an empty selector.', 'Check "home": waitFor must be a CSS selector, not empty.']);
  });

  it("accepts a root selector and flags an empty one", () => {
    expect(findConfigProblems(mergeConfig({ checks: [{ ...check, root: "#pricing" }] }))).toEqual([]);
    expect(findConfigProblems(mergeConfig({ checks: [{ ...check, root: " " }] }))).toEqual([
      'Check "home": root must be a CSS selector, not empty.',
    ]);
  });
});

describe("assertValidConfig", () => {
  it("throws with every problem listed", () => {
    expect(() => assertValidConfig(mergeConfig({ checks: [{ name: "", url: "" }] }))).toThrow(/needs a name[\s\S]*needs a url/);
  });

  it("reports wrong value types instead of crashing", () => {
    const bad = {
      name: "Home",
      url: 42,
      figma: "https://www.figma.com/design/K/x?node-id=1-2",
      root: 7,
      hide: ".banner",
      ignore: [1],
      selectors: ["a"],
      delay: "500",
      viewport: { width: "1280", height: 720 },
    };
    const problems = findConfigProblems(mergeConfig({ checks: [bad as never] }));
    expect(problems).toEqual([
      'Check "Home": url must be text.',
      'Check "Home": root must be text.',
      'Check "Home": hide must be a list of selectors.',
      'Check "Home": ignore must be a list of selectors.',
      'Check "Home": selectors must map layer names to CSS selectors.',
      'Check "Home": delay must be a number of milliseconds.',
      'Check "Home": viewport needs numeric width and height.',
    ]);
  });

  it("checks extra headers", () => {
    const ok = { ...check, headers: { Authorization: "Bearer x", "x-preview": "1" } };
    expect(findConfigProblems(mergeConfig({ checks: [ok] }))).toEqual([]);
    const bad = [
      { ...check, headers: ["x"] },
      { ...check, name: "b", headers: { "bad name": "1" } },
      { ...check, name: "c", headers: { "x-token": "a\nb" } },
      { ...check, name: "d", headers: { "x-num": 5 } },
    ];
    expect(findConfigProblems(mergeConfig({ checks: bad as never }))).toEqual([
      'Check "home": headers must map header names to text values.',
      'Check "b": header name "bad name" is not valid.',
      'Check "c": header x-token must be on one line.',
      'Check "d": headers must map header names to text values.',
    ]);
  });

  it("checks basic auth settings", () => {
    expect(findConfigProblems(mergeConfig({ checks: [{ ...check, auth: { username: "qa", password: "pw" } }] }))).toEqual([]);
    const bad = [{ ...check, auth: { username: "qa" } }];
    expect(findConfigProblems(mergeConfig({ checks: bad as never }))).toEqual(['Check "home": auth needs a text username and password.']);
  });

  it("flags unknown check options, from the check or from defaults", () => {
    const typo = { ...check, ignoreLayer: ["Grid"], banana: true };
    expect(findConfigProblems(mergeConfig({ checks: [typo as never] }))).toEqual([
      'Check "home": unknown option "ignoreLayer" (did you mean "ignoreLayers"?).',
      'Check "home": unknown option "banana".',
    ]);
    expect(findConfigProblems(mergeConfig({ defaults: { hidden: ["x"] } as never, checks: [check] }))).toEqual([
      'Check "home": unknown option "hidden" (did you mean "hide"?).',
    ]);
  });

  it("checks the figma link before anything runs", () => {
    const checks = [
      { ...check, name: "a", figma: "https://www.figma.com/design/abc/x" },
      { ...check, name: "b", figma: "https://example.com/design/abc" },
      { ...check, name: "c", figma: "not a link" },
      { ...check, name: "d", figma: "not a link", design: "d.json" },
    ];
    expect(findConfigProblems(mergeConfig({ checks }))).toEqual([
      'Check "a": the figma link points at the whole file; use Copy link to selection on the frame.',
      'Check "b": "example.com" is not figma.com.',
      'Check "c": "not a link" is not a Figma URL.',
    ]);
  });

  it("checks the page timeout", () => {
    expect(findConfigProblems(mergeConfig({ checks: [{ ...check, timeout: 60_000 }] }))).toEqual([]);
    expect(findConfigProblems(mergeConfig({ checks: [{ ...check, timeout: 30 }] }))).toEqual([
      'Check "home": timeout is in milliseconds and must be at least 1000.',
    ]);
    expect(findConfigProblems(mergeConfig({ checks: [{ ...check, timeout: "1m" } as never] }))).toEqual([
      'Check "home": timeout must be a number of milliseconds.',
    ]);
  });

  it("checks the colour scheme", () => {
    expect(findConfigProblems(mergeConfig({ checks: [{ ...check, colorScheme: "dark" }] }))).toEqual([]);
    expect(findConfigProblems(mergeConfig({ checks: [{ ...check, colorScheme: "night" } as never] }))).toEqual([
      'Check "home": colorScheme must be "light" or "dark".',
    ]);
  });

  it("checks the locale", () => {
    expect(findConfigProblems(mergeConfig({ checks: [{ ...check, locale: "id-ID" }] }))).toEqual([]);
    expect(findConfigProblems(mergeConfig({ checks: [{ ...check, locale: "indonesian please" }] }))).toEqual([
      'Check "home": locale "indonesian please" is not a language tag like "en-US" or "id-ID".',
    ]);
  });

  it("checks a check's own tolerances against the top-level ones", () => {
    expect(findConfigProblems(mergeConfig({ checks: [{ ...check, tolerances: { position: { warn: 6, error: 20 } } }] }))).toEqual([]);
    const bad = [{ ...check, tolerances: { position: { warn: 30 }, colour: { warn: 1 } } }];
    expect(findConfigProblems(mergeConfig({ checks: bad as never }))).toEqual([
      'Check "home": tolerance "position": warn (30) is larger than error (8).',
      'Check "home": unknown tolerance "colour" (did you mean "color"?).',
    ]);
  });

  it("checks the issue kinds in a check's disabledRules", () => {
    expect(findConfigProblems(mergeConfig({ checks: [{ ...check, disabledRules: ["visual", "letter-spacing"] }] }))).toEqual([]);
    expect(findConfigProblems(mergeConfig({ checks: [{ ...check, disabledRules: ["letterspacing"] } as never] }))).toEqual([
      'Check "home": unknown issue kind "letterspacing" in disabledRules (did you mean "letter-spacing"?).',
    ]);
  });

  it("checks the issue kinds in the top-level disabledRules", () => {
    expect(findConfigProblems(mergeConfig({ disabledRules: ["colour" as never], checks: [check] }))).toEqual([
      'unknown issue kind "colour" in disabledRules (did you mean "color"?).',
    ]);
  });

  it("checks severity overrides", () => {
    expect(findConfigProblems(mergeConfig({ severity: { "text-content": "info" }, checks: [check] }))).toEqual([]);
    expect(findConfigProblems(mergeConfig({ severity: { textcontent: "info", color: "fatal" } as never, checks: [check] }))).toEqual([
      'severity: unknown issue kind "textcontent" (did you mean "text-content"?).',
      'severity.color must be "error", "warning" or "info".',
    ]);
  });

  it("explains variants that are not a list of named objects", () => {
    const p = findConfigProblems(mergeConfig({ checks: [{ ...check, variants: [{ viewport: { width: 390, height: 844 } }] as never }] }));
    expect(p[0]).toMatch(/^Check "home": variants must be a list of objects, each with a name/);
    expect(p.some((x) => x.includes("unknown option"))).toBe(false);
  });

  it("names a variant's unknown option after the expanded check", () => {
    const p = findConfigProblems(mergeConfig({ checks: [{ ...check, variants: [{ name: "mobile", moble: true }] as never }] }));
    expect(p).toEqual(['Check "home-mobile": unknown option "moble" (did you mean "mobile"?).']);
  });

  it("checks the accept list", () => {
    const p = findConfigProblems(
      mergeConfig({ checks: [{ ...check, accept: [{ layer: "Hero", kind: "colour" }, {}, { layer: "CTA", note: "x" }] as never }] }),
    );
    expect(p).toEqual([
      'Check "home": accept[0]: unknown issue kind "colour" (did you mean "color"?).',
      'Check "home": accept[1] needs a layer, a selector or a kind; an empty entry would accept every issue.',
      'Check "home": accept[2]: unknown option "note"; use layer, selector, kind and reason.',
    ]);
    expect(findConfigProblems(mergeConfig({ checks: [{ ...check, accept: [{ layer: "Hero*", kind: "letter-spacing", reason: "optical" }] }] }))).toEqual([]);
  });

  it("checks a check's own failOn", () => {
    expect(findConfigProblems(mergeConfig({ checks: [{ ...check, failOn: "never" }] }))).toEqual([]);
    expect(findConfigProblems(mergeConfig({ checks: [{ ...check, failOn: "sometimes" as never }] }))).toEqual([
      'Check "home": failOn must be one of: error, warning, info, never.',
    ]);
  });

  it("checks retries", () => {
    expect(findConfigProblems(mergeConfig({ retries: 2, checks: [check] }))).toEqual([]);
    expect(findConfigProblems(mergeConfig({ retries: 9, checks: [check] }))).toEqual(["retries must be a whole number from 0 to 5."]);
  });

  it("checks the time zone", () => {
    expect(findConfigProblems(mergeConfig({ checks: [{ ...check, timezone: "Asia/Jakarta" }] }))).toEqual([]);
    expect(findConfigProblems(mergeConfig({ checks: [{ ...check, timezone: "Jakarta" }] }))).toEqual([
      'Check "home": timezone "Jakarta" is not a time zone like "Asia/Jakarta" or "UTC".',
    ]);
  });

  it("checks cookies", () => {
    expect(findConfigProblems(mergeConfig({ checks: [{ ...check, cookies: { consent: "yes" } }] }))).toEqual([]);
    expect(findConfigProblems(mergeConfig({ checks: [{ ...check, cookies: { "bad name": "x", ok: "a;b" } }] }))).toEqual([
      'Check "home": cookie name "bad name" is not valid.',
      'Check "home": cookie ok must not contain ; or a line break.',
    ]);
  });

  it("checks the browser engine", () => {
    expect(findConfigProblems(mergeConfig({ checks: [{ ...check, browser: "webkit" }] }))).toEqual([]);
    expect(findConfigProblems(mergeConfig({ checks: [{ ...check, browser: "safari" as never }] }))).toEqual([
      'Check "home": browser "safari" is not one of chromium, firefox or webkit (Safari is "webkit").',
    ]);
  });

  it("refuses a phone check with a desktop-sized viewport", () => {
    expect(findConfigProblems(mergeConfig({ checks: [{ ...check, mobile: true, viewport: { width: 390, height: 844 } }] }))).toEqual([]);
    expect(findConfigProblems(mergeConfig({ checks: [{ ...check, mobile: true, viewport: { width: 1440, height: 900 } }] }))).toEqual([
      'Check "home": mobile opens the page as a phone, but the viewport is 1440px wide; give it a phone or tablet size such as { "width": 390, "height": 844 }.',
    ]);
  });
});

