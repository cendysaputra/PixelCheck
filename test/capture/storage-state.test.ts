import { describe, expect, it } from "vitest";
import type { Browser } from "playwright";
import { capturePage } from "../../src/capture/page.js";

describe("capturePage storage state", () => {
  it("explains a missing storage state file before opening the browser", async () => {
    const browser = { newContext: () => Promise.reject(new Error("should not open")) } as unknown as Browser;
    await expect(
      capturePage("https://staging.test/", { viewport: { width: 800, height: 600 }, storageState: "/no/such/auth.json", browser }),
    ).rejects.toMatchObject({ name: "CaptureError", hint: expect.stringContaining("--save-storage") });
  });
});
