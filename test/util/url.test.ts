import { describe, expect, it } from "vitest";
import { redactUrlCredentials } from "../../src/util/url.js";

describe("redactUrlCredentials", () => {
  it("hides the password in a URL", () => {
    expect(redactUrlCredentials("https://qa:s3cr%40t@staging.example.com/home")).toBe("https://qa:***@staging.example.com/home");
  });

  it("hides passwords inside longer text", () => {
    expect(redactUrlCredentials("page.goto: net::ERR_NAME_NOT_RESOLVED at http://u:p@x.test/ and https://a:b@y.test")).toBe(
      "page.goto: net::ERR_NAME_NOT_RESOLVED at http://u:***@x.test/ and https://a:***@y.test",
    );
  });

  it("leaves URLs without a password alone", () => {
    for (const url of ["http://localhost:3000/", "https://example.com/a@b", "https://user@example.com/", "file:///tmp/a%40b.html", "mailto:a@b.c"]) {
      expect(redactUrlCredentials(url)).toBe(url);
    }
  });

  it("hides a token used as the user name", () => {
    expect(redactUrlCredentials("https://ghp_abcDEF123456@github.com/me/site")).toBe("https://***@github.com/me/site");
    expect(redactUrlCredentials("https://x9f8e7d6c5b4a3f2e1d0c9b8@preview.example.com/")).toBe("https://***@preview.example.com/");
  });

  it("hides secret query values", () => {
    expect(redactUrlCredentials("https://preview.example.com/?x-vercel-protection-bypass=abc123&page=2")).toBe(
      "https://preview.example.com/?x-vercel-protection-bypass=***&page=2",
    );
    expect(redactUrlCredentials("Could not open https://a.test/p?token=t0k3n#top")).toBe("Could not open https://a.test/p?token=***#top");
    expect(redactUrlCredentials("https://a.test/p?page=2&sort=asc")).toBe("https://a.test/p?page=2&sort=asc");
  });

  it("hides the signature and credentials of signed storage URLs", () => {
    expect(
      redactUrlCredentials(
        "https://b.s3.amazonaws.com/hero.png?X-Amz-Algorithm=AWS4-HMAC-SHA256&X-Amz-Credential=AKIA%2F20270101&X-Amz-Security-Token=IQo&X-Amz-Signature=9f8e",
      ),
    ).toBe("https://b.s3.amazonaws.com/hero.png?X-Amz-Algorithm=AWS4-HMAC-SHA256&X-Amz-Credential=***&X-Amz-Security-Token=***&X-Amz-Signature=***");
    expect(redactUrlCredentials("https://storage.googleapis.com/b/a.png?X-Goog-Credential=sa%40p&X-Goog-Signature=ab12")).toBe(
      "https://storage.googleapis.com/b/a.png?X-Goog-Credential=***&X-Goog-Signature=***",
    );
    expect(redactUrlCredentials("https://b.s3.amazonaws.com/a.png?AWSAccessKeyId=AKIA1&Expires=1&Signature=x%2By")).toBe(
      "https://b.s3.amazonaws.com/a.png?AWSAccessKeyId=***&Expires=1&Signature=***",
    );
  });

  it("hides OAuth tokens in the query and in the fragment", () => {
    expect(redactUrlCredentials("https://app.test/cb?code=abc&state=xyz")).toBe("https://app.test/cb?code=***&state=xyz");
    expect(redactUrlCredentials("https://app.test/cb#access_token=eyJ.a.b&token_type=bearer")).toBe("https://app.test/cb#access_token=***&token_type=bearer");
    expect(redactUrlCredentials("https://app.test/cb?refresh_token=r1&client_secret=s2&id_token=i3")).toBe(
      "https://app.test/cb?refresh_token=***&client_secret=***&id_token=***",
    );
  });

  it("leaves a plain page anchor alone", () => {
    expect(redactUrlCredentials("https://a.test/docs#install")).toBe("https://a.test/docs#install");
  });
});
