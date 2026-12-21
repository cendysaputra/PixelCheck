import { describe, expect, it } from "vitest";
import { headersFor, scopedCredentials } from "../../src/capture/page.js";

describe("secrets for staging sites stay on the site under test", () => {
  const page = "https://staging.example.com/pricing";
  const headers = { "x-vercel-protection-bypass": "secret" };

  it("adds headers to requests to the same origin", () => {
    expect(headersFor("https://staging.example.com/_next/app.js", page, headers)).toEqual(headers);
  });

  it("does not send headers to other origins", () => {
    expect(headersFor("https://fonts.googleapis.com/css2?family=Inter", page, headers)).toBeUndefined();
    expect(headersFor("https://cdn.example.com/a.png", page, headers)).toBeUndefined();
    expect(headersFor("http://staging.example.com/a.png", page, headers)).toBeUndefined();
  });

  it("ignores URLs it cannot read", () => {
    expect(headersFor("data:image/png;base64,AAAA", page, headers)).toBeUndefined();
  });

  it("limits basic auth to the page's origin", () => {
    expect(scopedCredentials(page, { username: "u", password: "p" })).toEqual({
      username: "u",
      password: "p",
      origin: "https://staging.example.com",
    });
    expect(scopedCredentials(page, undefined)).toBeUndefined();
  });
});
