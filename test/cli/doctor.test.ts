import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { main } from "../../src/cli/main.js";
import { memoryIO } from "../helpers/cli.js";

const dir = mkdtempSync(join(tmpdir(), "pixelcheck-doctor-"));
afterAll(() => rmSync(dir, { recursive: true, force: true }));
const browser = join(dir, "chrome");
writeFileSync(browser, "");

describe("doctor", () => {
  it("passes when Node, the browser, the token and the config are fine", async () => {
    writeFileSync(join(dir, "pixelcheck.config.json"), JSON.stringify({ checks: [{ name: "home", url: "https://x.test", design: "d.json" }] }));
    const io = memoryIO(dir, { FIGMA_TOKEN: "figd_ok" });
    const code = await main(["doctor"], io, {
      nodeVersion: "22.12.0",
      chromiumPath: async () => browser, startBrowser: async () => {},
      figmaMe: async () => ({ handle: "cendi" }),
    });
    expect(io.out()).toMatch(/^✔ pixelcheck \d+\.\d+\.\d+\S* on \w+-\w+\n✔ Node 22\.12\.0/);
    expect(io.out()).toContain(`✔ Chromium at ${browser} starts`);
    expect(io.out()).toContain("✔ FIGMA_TOKEN works (Figma account cendi)");
    expect(io.out()).toContain("is valid (1 check)");
    expect(code).toBe(0);
  });

  it("explains what to fix and exits with 3", async () => {
    const empty = mkdtempSync(join(tmpdir(), "pixelcheck-doctor-empty-"));
    writeFileSync(join(empty, "pixelcheck.config.json"), JSON.stringify({ checks: [{ name: "home", url: "ftp://x" }] }));
    const io = memoryIO(empty, { FIGMA_TOKEN: "figd_bad" });
    const code = await main(["doctor"], io, {
      nodeVersion: "18.19.0",
      chromiumPath: async () => join(empty, "missing-chrome"),
      figmaMe: async () => {
        throw new Error("Figma refused the token (403).");
      },
    });
    expect(code).toBe(3);
    expect(io.out()).toContain("✖ Node 18.19.0 is too old");
    expect(io.out()).toContain("npx playwright install chromium");
    expect(io.out()).toContain("✖ FIGMA_TOKEN did not work: Figma refused the token (403).");
    expect(io.out()).toContain("has problems:");
    rmSync(empty, { recursive: true, force: true });
  });

  it("only warns about a missing token or config, and skips the Figma call with --offline", async () => {
    const empty = mkdtempSync(join(tmpdir(), "pixelcheck-doctor-none-"));
    const io = memoryIO(empty);
    expect(await main(["doctor"], io, { nodeVersion: "22.12.0", chromiumPath: async () => browser, startBrowser: async () => {} })).toBe(0);
    expect(io.out()).toContain("! FIGMA_TOKEN is not set");
    expect(io.out()).toContain("! No pixelcheck.config.json here");
    const offline = memoryIO(empty, { FIGMA_TOKEN: "figd_x" });
    const figmaMe = async () => {
      throw new Error("must not call Figma");
    };
    expect(await main(["doctor", "--offline"], offline, { nodeVersion: "22.12.0", chromiumPath: async () => browser, startBrowser: async () => {}, figmaMe })).toBe(0);
    expect(offline.out()).toContain("not tested with --offline");
    rmSync(empty, { recursive: true, force: true });
  });

  it("reads the token from --env-file and checks the config given with -c", async () => {
    const other = mkdtempSync(join(tmpdir(), "pixelcheck-doctor-env-"));
    writeFileSync(join(other, ".env.qa"), "FIGMA_TOKEN=figd_from_file\nSITE_URL=https://qa.test\n");
    writeFileSync(join(other, "qa.json"), JSON.stringify({ checks: [{ name: "home", url: "${SITE_URL}/", design: "d.json" }] }));
    const io = memoryIO(other, {});
    const seen: string[] = [];
    const code = await main(["doctor", "--env-file", ".env.qa", "-c", "qa.json"], io, {
      nodeVersion: "24.1.0",
      chromiumPath: async () => browser, startBrowser: async () => {},
      figmaMe: async (token) => {
        seen.push(token);
        return { handle: "cendi" };
      },
    });
    expect(seen).toEqual(["figd_from_file"]);
    expect(io.out()).toContain("qa.json is valid (1 check)");
    expect(code).toBe(0);
  });

  it("fails when the config given with -c does not exist", async () => {
    const io = memoryIO(dir, {});
    const code = await main(["doctor", "--offline", "-c", "nope.json"], io, { nodeVersion: "22.12.0", chromiumPath: async () => browser, startBrowser: async () => {} });
    expect(io.out()).toContain("nope.json does not exist.");
    expect(code).toBe(3);
  });

  it("says when Chromium is there but does not start", async () => {
    const io = memoryIO(dir, {});
    const code = await main(["doctor", "--offline"], io, {
      nodeVersion: "22.12.0",
      chromiumPath: async () => browser,
      startBrowser: async () => {
        throw new Error("browserType.launch: \n error while loading shared libraries: libnss3.so: cannot open shared object file");
      },
    });
    expect(io.out()).toContain(`✖ Chromium at ${browser} did not start: error while loading shared libraries: libnss3.so: cannot open shared object file`);
    expect(code).toBe(3);
  });

  it("checks that the engines the config uses are installed", async () => {
    const sub = mkdtempSync(join(tmpdir(), "pixelcheck-doctor-engines-"));
    writeFileSync(
      join(sub, "pixelcheck.config.json"),
      JSON.stringify({ checks: [{ name: "home", url: "https://x.test", design: "d.json", variants: [{ name: "safari", browser: "webkit" }] }] }),
    );
    const io = memoryIO(sub, {});
    const code = await main(["doctor", "--offline"], io, {
      nodeVersion: "22.12.0",
      chromiumPath: async () => browser,
      startBrowser: async () => {},
      enginePath: async () => join(sub, "missing-webkit"),
    });
    expect(io.out()).toContain("✖ WebKit is not installed, and home-safari use it. Run: npx playwright install webkit");
    expect(code).toBe(3);
  });
});
