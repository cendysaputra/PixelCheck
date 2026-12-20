import { afterEach, describe, expect, it, vi } from "vitest";
import { buildPrepareCss, scrollThroughPage } from "../../src/capture/prepare.js";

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

describe("scrollThroughPage", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("scrolls down in steps and back up, but stops at the limit on endless pages", async () => {
    const stops: number[] = [];
    vi.stubGlobal("document", { documentElement: { scrollHeight: 1_000_000 } });
    vi.stubGlobal("window", { scrollTo: (_x: number, y: number) => stops.push(y) });
    vi.useFakeTimers();
    const done = scrollThroughPage({ stepPx: 10_000, maxPx: 30_000 });
    await vi.runAllTimersAsync();
    await done;
    vi.useRealTimers();
    expect(stops).toEqual([0, 10_000, 20_000, 0]);
  });
});
