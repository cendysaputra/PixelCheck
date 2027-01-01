import { describe, expect, it } from "vitest";
import { cssFixSheet } from "../../src/report/css-fixes.js";
import type { Issue } from "../../src/types.js";

const issue = (selector: string, cssFix: string, extra: Partial<Issue> = {}): Issue => ({
  kind: "color",
  severity: "error",
  message: "",
  elementSelector: selector,
  designNodeName: "Hero Copy",
  cssFix,
  ...extra,
});

describe("cssFixSheet", () => {
  it("writes one rule per element, the last fix of a property winning", () => {
    const sheet = cssFixSheet([
      issue("p.copy", "color: #4B5563;"),
      issue("p.copy", "font-size: 18px;"),
      issue("a.cta", "border-radius: 8px;", { designNodeName: "CTA */ evil" }),
      issue("p.copy", "color: #111827;"),
    ]);
    expect(sheet).toBe("/* Hero Copy */\np.copy {\n  color: #111827;\n  font-size: 18px;\n}\n\n/* CTA * / evil */\na.cta {\n  border-radius: 8px;\n}\n");
  });

  it("leaves out accepted issues and issues without a fix", () => {
    expect(cssFixSheet([issue("p", "color: #000;", { accepted: true }), { kind: "position", severity: "error", message: "" }])).toBe("");
  });
});
