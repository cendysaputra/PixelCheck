import { describe, expect, it } from "vitest";
import { FigmaClient, type FetchLike, figmaReason, parseRetryAfter } from "../../src/figma/client.js";

interface Reply {
  status: number;
  body?: unknown;
  headers?: Record<string, string>;
}

function fakeFetch(replies: Reply[]) {
  const calls: Array<{ url: string; headers?: Record<string, string> }> = [];
  const fn: FetchLike = async (url, init) => {
    calls.push({ url, headers: init?.headers });
    const r = replies.shift() ?? { status: 500 };
    return {
      ok: r.status >= 200 && r.status < 300,
      status: r.status,
      headers: { get: (n: string) => r.headers?.[n.toLowerCase()] ?? null },
      json: async () => r.body,
      text: async () => (typeof r.body === "string" ? r.body : JSON.stringify(r.body ?? "")),
      arrayBuffer: async () => new TextEncoder().encode(String(r.body ?? "")).buffer as ArrayBuffer,
    };
  };
  return { fn, calls };
}

const noSleep = async () => {};

describe("FigmaClient", () => {
  it("requires a token", () => {
    expect(() => new FigmaClient({ token: "" })).toThrow(/No Figma token/);
  });

  it("refuses a token with characters no token has, before sending it", () => {
    for (const token of ["figd_abc\u2026", "\u201Cfigd_abc\u201D", "figd abc", "figd_abc\u00A0"]) {
      expect(() => new FigmaClient({ token })).toThrow(/characters a token cannot have/);
    }
    expect(() => new FigmaClient({ token: "figd_A-b_9" })).not.toThrow();
  });

  it("requests nodes with the token header", async () => {
    const { fn, calls } = fakeFetch([{ status: 200, body: { nodes: {} } }]);
    const client = new FigmaClient({ token: "t0k", fetch: fn, sleep: noSleep });
    await client.getNodes("KEY", ["1:2", "3:4"], 2);
    expect(calls[0]?.url).toBe("https://api.figma.com/v1/files/KEY/nodes?ids=1%3A2%2C3%3A4&depth=2");
    expect(calls[0]?.headers?.["X-Figma-Token"]).toBe("t0k");
  });

  it("returns image urls and raises Figma render errors", async () => {
    const ok = fakeFetch([{ status: 200, body: { err: null, images: { "1:2": "https://s3/x.png" } } }]);
    const client = new FigmaClient({ token: "t", fetch: ok.fn, sleep: noSleep });
    expect(await client.getImageUrls("KEY", ["1:2"], { scale: 2 })).toEqual({ "1:2": "https://s3/x.png" });
    expect(ok.calls[0]?.url).toContain("scale=2");
    // Same size as the frame, so the pixel diff lines up even with drop shadows
    expect(ok.calls[0]?.url).toContain("use_absolute_bounds=true");

    const bad = fakeFetch([{ status: 200, body: { err: "boom", images: {} } }]);
    const client2 = new FigmaClient({ token: "t", fetch: bad.fn, sleep: noSleep });
    await expect(client2.getImageUrls("KEY", ["1:2"])).rejects.toThrow(/could not render the image: boom/);
  });

  it("retries 429 using Retry-After and 5xx with backoff", async () => {
    const waits: number[] = [];
    const { fn, calls } = fakeFetch([
      { status: 429, headers: { "retry-after": "3" } },
      { status: 502 },
      { status: 200, body: { nodes: {} } },
    ]);
    const client = new FigmaClient({ token: "t", fetch: fn, retryDelayMs: 100, sleep: async (ms) => void waits.push(ms) });
    await client.getNodes("KEY", ["1:2"]);
    expect(calls).toHaveLength(3);
    expect(waits).toEqual([3000, 200]);
  });

  it("understands Retry-After given as an HTTP date", async () => {
    const now = Date.parse("2026-12-18T06:00:00Z");
    const waits: number[] = [];
    const { fn } = fakeFetch([
      { status: 429, headers: { "retry-after": "Fri, 18 Dec 2026 06:00:04 GMT" } },
      { status: 200, body: { nodes: {} } },
    ]);
    const client = new FigmaClient({ token: "t", fetch: fn, now: () => now, sleep: async (ms) => void waits.push(ms) });
    await client.getNodes("KEY", ["1:2"]);
    expect(waits).toEqual([4000]);

    const far = fakeFetch([{ status: 429, headers: { "retry-after": "Fri, 18 Dec 2026 07:00:00 GMT" } }]);
    await expect(new FigmaClient({ token: "t", fetch: far.fn, now: () => now, sleep: noSleep }).getNodes("K", ["1:1"])).rejects.toThrow(
      /wait 60 minutes/,
    );
  });

  it("parses both forms of Retry-After and ignores nonsense", () => {
    const now = Date.parse("2026-12-18T06:00:00Z");
    expect(parseRetryAfter("2", now)).toBe(2000);
    expect(parseRetryAfter("Fri, 18 Dec 2026 06:00:10 GMT", now)).toBe(10_000);
    expect(parseRetryAfter("Fri, 18 Dec 2026 05:00:00 GMT", now)).toBe(0);
    expect(parseRetryAfter("soon", now)).toBeUndefined();
    expect(parseRetryAfter(null, now)).toBeUndefined();
  });

  it("gives up after the retry budget", async () => {
    const { fn } = fakeFetch([{ status: 500 }, { status: 500 }]);
    const client = new FigmaClient({ token: "t", fetch: fn, retries: 1, sleep: noSleep });
    await expect(client.getNodes("KEY", ["1:2"])).rejects.toThrow(/Figma API error 500/);
  });

  it("maps 403 and 404 to helpful errors without retrying", async () => {
    const forbidden = fakeFetch([{ status: 403 }]);
    await expect(new FigmaClient({ token: "t", fetch: forbidden.fn }).getNodes("K", ["1:1"])).rejects.toMatchObject({
      status: 403,
      hint: expect.stringContaining("FIGMA_TOKEN"),
    });
    const missing = fakeFetch([{ status: 404 }]);
    await expect(new FigmaClient({ token: "t", fetch: missing.fn }).getNodes("K", ["1:1"])).rejects.toThrow(/not found/);
    expect(missing.calls).toHaveLength(1);
  });

  it("passes on Figma's own reason for a refusal", async () => {
    const scope = fakeFetch([{ status: 403, body: { status: 403, err: "Invalid scope" } }]);
    await expect(new FigmaClient({ token: "t", fetch: scope.fn }).getNodes("K", ["1:1"])).rejects.toThrow("Figma refused the token (403). Figma says: Invalid scope.");
    expect(figmaReason('{"status":400,"err":"Invalid parameter: ids"}')).toBe("Invalid parameter: ids");
    expect(figmaReason("<html><body>Bad gateway</body></html>")).toBe("");
    expect(figmaReason("  plain\ntext ")).toBe("plain text");
    expect(figmaReason("")).toBe("");
  });

  it("explains an expired or revoked token (401) without retrying", async () => {
    const expired = fakeFetch([{ status: 401, body: { status: 401, err: "Token expired" } }]);
    await expect(new FigmaClient({ token: "t", fetch: expired.fn }).getNodes("K", ["1:1"])).rejects.toMatchObject({
      status: 401,
      message: expect.stringContaining("did not accept the token"),
      hint: expect.stringContaining("expired"),
    });
    expect(expired.calls).toHaveLength(1);
  });

  it("reads the token's account from /v1/me", async () => {
    const { fn, calls } = fakeFetch([{ status: 200, body: { handle: "cendi" } }]);
    expect(await new FigmaClient({ token: "t", fetch: fn }).getMe()).toEqual({ handle: "cendi" });
    expect(calls[0]?.url).toBe("https://api.figma.com/v1/me");
  });

  it("downloads images without the token header", async () => {
    const { fn, calls } = fakeFetch([{ status: 200, body: "PNGDATA" }]);
    const buf = await new FigmaClient({ token: "t", fetch: fn }).download("https://s3/x.png");
    expect(buf.toString()).toBe("PNGDATA");
    expect(calls[0]?.headers?.["X-Figma-Token"]).toBeUndefined();
  });

  it("escapes the file key in the request path", async () => {
    const { fn, calls } = fakeFetch([{ status: 200, body: { nodes: {} } }]);
    await new FigmaClient({ token: "t", fetch: fn }).getNodes("a/b?c", ["1:2"]);
    expect(calls[0]?.url).toContain("/v1/files/a%2Fb%3Fc/nodes?");
  });

  it("turns a response that is not JSON into a FigmaError", async () => {
    const fn: FetchLike = async () => ({
      ok: true,
      status: 200,
      headers: { get: () => null },
      json: async () => JSON.parse("<html>proxy login</html>"),
      text: async () => "",
      arrayBuffer: async () => new ArrayBuffer(0),
    });
    await expect(new FigmaClient({ token: "t", fetch: fn }).getNodes("K", ["1:1"])).rejects.toMatchObject({
      name: "FigmaError",
      message: expect.stringContaining("not valid JSON"),
    });
  });

  it("gives up on a request that never answers", async () => {
    let calls = 0;
    const fn: FetchLike = (_url, init) =>
      new Promise((_resolve, reject) => {
        calls++;
        init?.signal?.addEventListener("abort", () => reject(init.signal?.reason));
      });
    const client = new FigmaClient({ token: "t", fetch: fn, sleep: noSleep, retries: 1, timeoutMs: 20 });
    await expect(client.getNodes("K", ["1:1"])).rejects.toThrow(/did not answer in time/);
    expect(calls).toBe(2);
  });
});
