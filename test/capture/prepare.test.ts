import { describe, expect, it } from "vitest";
import { buildPrepareCss } from "../../src/capture/prepare.js";

describe("buildPrepareCss", () => {
  it("always freezes animations and transitions", () => {
    const css = buildPrepareCss();
    expect(css).toContain("animation-duration: 0s !important");
    expect(css).toContain("transition: none !important");
    expect(css).not.toContain("visibility");
  });

  it("hides the given selectors", () => {
    const css = buildPrepareCss(["#cookie-banner", " .chat-widget ", ""]);
    expect(css).toContain("#cookie-banner {\n  visibility: hidden !important;\n}");
    expect(css).toContain(".chat-widget {\n  visibility: hidden !important;\n}");
    // One rule each
    expect(css).not.toContain(",\n");
  });
});
