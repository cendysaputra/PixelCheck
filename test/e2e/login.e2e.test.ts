import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { createServer, type IncomingMessage, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { capturePage } from "../../src/capture/page.js";
import { hasChromium } from "../helpers/browser.js";

const PAGE = `<!doctype html><html><head><title>Staging</title></head><body style="margin:0"><h1 style="margin:0;font:700 32px/40px sans-serif">Welcome back</h1></body></html>`;

/** A staging server with three locked pages: one behind a header, one behind basic auth, one behind a login cookie */
function allowed(req: IncomingMessage): boolean | "challenge" {
  switch (req.url) {
    case "/header":
      return req.headers["x-preview-key"] === "letmein";
    case "/basic":
      return req.headers.authorization === `Basic ${Buffer.from("qa:hunter2").toString("base64")}` ? true : "challenge";
    case "/cookie":
      return /(?:^|;\s*)session=ok(?:;|$)/.test(req.headers.cookie ?? "");
    default:
      return false;
  }
}

describe.skipIf(!hasChromium())("capturePage behind a login (Chromium)", () => {
  let server: Server;
  let base = "";
  const dir = mkdtempSync(join(tmpdir(), "pixelcheck-login-"));

  beforeAll(async () => {
    server = createServer((req, res) => {
      const ok = allowed(req);
      if (ok === true) {
        res.writeHead(200, { "content-type": "text/html" }).end(PAGE);
      } else if (ok === "challenge") {
        res.writeHead(401, { "www-authenticate": 'Basic realm="staging"' }).end("login");
      } else {
        res.writeHead(403).end("forbidden");
      }
    });
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  });

  afterAll(async () => {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    rmSync(dir, { recursive: true, force: true });
  });

  const viewport = { width: 800, height: 600 };
  const heading = (r: Awaited<ReturnType<typeof capturePage>>) => r.elements.find((e) => e.tag === "h1")?.text;

  it("sends extra headers", async () => {
    await expect(capturePage(`${base}/header`, { viewport })).rejects.toThrow(/HTTP 403/);
    const result = await capturePage(`${base}/header`, { viewport, headers: { "x-preview-key": "letmein" } });
    expect(heading(result)).toBe("Welcome back");
  });

  it("answers a basic-auth challenge", async () => {
    const result = await capturePage(`${base}/basic`, { viewport, httpCredentials: { username: "qa", password: "hunter2" } });
    expect(heading(result)).toBe("Welcome back");
  });

  it("uses the cookies of a saved storage state", async () => {
    const state = join(dir, "auth.json");
    writeFileSync(
      state,
      JSON.stringify({
        cookies: [{ name: "session", value: "ok", domain: "127.0.0.1", path: "/", expires: -1, httpOnly: true, secure: false, sameSite: "Lax" }],
        origins: [],
      }),
    );
    const result = await capturePage(`${base}/cookie`, { viewport, storageState: state });
    expect(heading(result)).toBe("Welcome back");
  });
});
