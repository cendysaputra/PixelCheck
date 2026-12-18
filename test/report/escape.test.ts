import { describe, expect, it } from "vitest";
import { escapeHtml, escapeMarkdownCell, escapeXml, slugify, stripControl } from "../../src/report/escape.js";

describe("escape helpers", () => {
  it("escapes HTML", () => {
    expect(escapeHtml(`<a href="x">Tom & 'Jerry'</a>`)).toBe("&lt;a href=&quot;x&quot;&gt;Tom &amp; &#39;Jerry&#39;&lt;/a&gt;");
    expect(escapeHtml(undefined)).toBe("");
    expect(escapeHtml(12)).toBe("12");
  });

  it("escapes XML and drops control characters", () => {
    expect(escapeXml("it's\u0007 <ok>")).toBe("it&apos;s &lt;ok&gt;");
    expect(escapeXml("a\uFFFEb\uFFFFc")).toBe("abc");
  });

  it("escapes Markdown table cells", () => {
    expect(escapeMarkdownCell("a | b\nc <div>")).toBe("a \\| b c &lt;div>");
    // A lone CR also ends a Markdown line, which would break out of the table row
    expect(escapeMarkdownCell("a\r| x |\r\nb")).toBe("a \\| x \\| b");
  });

  it("keeps page text from mentioning GitHub users or teams", () => {
    expect(escapeMarkdownCell("Ask @octocat or @acme/design")).toBe("Ask @\u200Boctocat or @\u200Bacme/design");
    expect(escapeMarkdownCell("a @ b")).toBe("a @ b");
  });

  it("keeps page text from linking GitHub issues", () => {
    expect(escapeMarkdownCell("Fixed in #12 and GH-7, see acme/site#3.")).toBe(
      "Fixed in #\u200B12 and GH-\u200B7, see acme/site#\u200B3.",
    );
    expect(escapeMarkdownCell("#111111")).toBe("#111111");
    expect(escapeMarkdownCell("#4b5563 and &#39;")).toBe("#4b5563 and &#39;");
    expect(escapeMarkdownCell("Step #1")).toBe("Step #\u200B1");
  });

  it("keeps page text from making links or images", () => {
    expect(escapeMarkdownCell("[Win a prize](evil.test) ![x](p.gif)")).toBe("\\[Win a prize\\](evil.test) !\\[x\\](p.gif)");
  });

  it("keeps bare addresses in page text from becoming links", () => {
    expect(escapeMarkdownCell("Visit https://evil.test or WWW.Shop.test")).toBe("Visit https:\u200B//evil.test or WWW\u200B.Shop.test");
  });

  it("shows emphasis and code marks from page text as typed", () => {
    expect(escapeMarkdownCell("**Sale** _now_ `x` ~~old~~ snake_case")).toBe(
      "\\*\\*Sale\\*\\* \\_now\\_ \\`x\\` \\~\\~old\\~\\~ snake\\_case",
    );
  });

  it("strips terminal control characters", () => {
    expect(stripControl("Hero\u001b[2J\u001b]0;pwned\u0007 Title")).toBe("Hero[2J]0;pwned Title");
    expect(stripControl("a\nb\tc\u009bd")).toBe("a b\tcd");
    expect(stripControl(undefined)).toBe("");
  });

  it("slugifies names", () => {
    expect(slugify("Beranda — Hero (Desktop)")).toBe("beranda-hero-desktop");
    expect(slugify("Café Menu")).toBe("cafe-menu");
    expect(slugify("***")).toBe("check");
  });
});
