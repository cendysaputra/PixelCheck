import type { Browser } from "playwright";
import { describe, expect, it } from "vitest";
import { capturePage } from "../../src/capture/page.js";

describe("capturePage errors", () => {
  it("turns whatever the browser throws into this page's capture error", async () => {
    const browser = { newContext: () => Promise.reject(new Error("Target crashed\n    at CDPSession")) } as unknown as Browser;
    await expect(capturePage("https://qa:secret@staging.test/", { viewport: { width: 800, height: 600 }, browser })).rejects.toMatchObject({
      name: "CaptureError",
      message: "Capturing https://qa:***@staging.test/ failed: Target crashed",
      hint: expect.stringContaining("running out of memory"),
    });
  });

  it("gives up on a page that never settles and closes its tab", async () => {
    let fail: (err: Error) => void = () => {};
    const context = {
      newPage: () => new Promise((_resolve, reject) => (fail = reject)),
      close: async () => fail(new Error("Target page, context or browser has been closed")),
    };
    const browser = { newContext: async () => context } as unknown as Browser;
    await expect(capturePage("https://staging.test/", { viewport: { width: 800, height: 600 }, browser, captureLimitMs: 50 })).rejects.toMatchObject({
      name: "CaptureError",
      message: "https://staging.test/ did not finish loading and settling within 1s.",
    });
  });
});

