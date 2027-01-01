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
});
