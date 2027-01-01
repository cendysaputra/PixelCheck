import { afterEach, describe, expect, it, vi } from "vitest";
import { buildPrepareCss, freezeMedia, scrollThroughPage, waitForImages } from "../../src/capture/prepare.js";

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

  it("takes removed selectors out of the layout", () => {
    const css = buildPrepareCss(["#chat"], [".notice-bar", " "]);
    expect(css).toContain("#chat {\n  visibility: hidden !important;\n}");
    expect(css).toContain(".notice-bar {\n  display: none !important;\n}");
    expect(css).not.toContain("margin-top");
  });

  it("gives back the room WordPress keeps for a removed admin bar", () => {
    expect(buildPrepareCss([], ["#wpadminbar"])).toContain("html, * html body {\n  margin-top: 0 !important;\n}");
    expect(buildPrepareCss([], ["body #wpadminbar"])).toContain("margin-top: 0");
    // Only hidden, the bar keeps its space, and so does the page
    expect(buildPrepareCss(["#wpadminbar"], [])).not.toContain("margin-top");
  });
});

describe("scrollThroughPage", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("scrolls down in steps and back up, but stops at the limit on endless pages", async () => {
    const stops: number[] = [];
    vi.stubGlobal("document", { documentElement: { scrollHeight: 1_000_000 }, querySelectorAll: () => [] });
    vi.stubGlobal("window", { scrollTo: (_x: number, y: number) => stops.push(y) });
    vi.useFakeTimers();
    const done = scrollThroughPage({ stepPx: 10_000, maxPx: 30_000 });
    await vi.runAllTimersAsync();
    await done;
    vi.useRealTimers();
    expect(stops).toEqual([0, 10_000, 20_000, 0]);
  });

  it("keeps going when the page grows on the way, and loads native lazy images at once", async () => {
    const stops: number[] = [];
    const root = { scrollHeight: 1500 };
    const lazy = { setAttribute: vi.fn() };
    vi.stubGlobal("document", { documentElement: root, querySelectorAll: () => [lazy] });
    // Reaching the bottom loads another section, as infinite lists and lazy sections do
    vi.stubGlobal("window", { scrollTo: (_x: number, y: number) => (stops.push(y), y >= 1000 && (root.scrollHeight = 2500)) });
    vi.useFakeTimers();
    const done = scrollThroughPage({ stepPx: 1000, maxPx: 40_000 });
    await vi.runAllTimersAsync();
    await done;
    vi.useRealTimers();
    expect(stops).toEqual([0, 1000, 2000, 0]);
    expect(lazy.setAttribute).toHaveBeenCalledWith("loading", "eager");
  });
});

describe("waitForImages", () => {
  afterEach(() => vi.unstubAllGlobals());

  function fakeImage(complete: boolean) {
    const listeners: Record<string, () => void> = {};
    return {
      complete,
      addEventListener: (type: string, fn: () => void) => void (listeners[type] = fn),
      fire(type: string) {
        this.complete = true;
        listeners[type]?.();
      },
    };
  }

  it("returns at once when every image is loaded", async () => {
    vi.stubGlobal("document", { images: [fakeImage(true)] });
    expect(await waitForImages({ timeoutMs: 1000 })).toBe(0);
  });

  it("waits for loading images and counts the ones that never finish", async () => {
    const slow = fakeImage(false);
    const stuck = fakeImage(false);
    vi.stubGlobal("document", { images: [slow, stuck] });
    vi.useFakeTimers();
    const done = waitForImages({ timeoutMs: 1000 });
    slow.fire("load");
    await vi.advanceTimersByTimeAsync(1000);
    vi.useRealTimers();
    expect(await done).toBe(1);
  });
});

describe("freezeMedia", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("pauses videos at their first frame", () => {
    const video = { autoplay: true, currentTime: 12, pause: vi.fn() };
    const unseekable = {
      autoplay: true,
      pause: vi.fn(),
      set currentTime(_v: number) {
        throw new Error("not seekable");
      },
    };
    vi.stubGlobal("document", { querySelectorAll: () => [video, unseekable] });
    expect(freezeMedia()).toBe(2);
    expect(video).toMatchObject({ autoplay: false, currentTime: 0 });
    expect(video.pause).toHaveBeenCalled();
    expect(unseekable.pause).toHaveBeenCalled();
  });
});
