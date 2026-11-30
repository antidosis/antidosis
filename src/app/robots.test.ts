import { describe, expect, it } from "vitest";

import robots from "./robots";

describe("robots", () => {
  it("allows the public site and points at the sitemap", () => {
    const result = robots();

    expect(result.sitemap).toBe("https://antidosis.com/sitemap.xml");
    expect(result.host).toBe("https://antidosis.com");

    const rules = Array.isArray(result.rules) ? result.rules : [result.rules];
    const wildcard = rules.find((rule) => rule.userAgent === "*");
    expect(wildcard).toBeDefined();
    expect(wildcard?.allow).toBe("/");

    const disallowed = Array.isArray(wildcard?.disallow) ? wildcard.disallow : [wildcard?.disallow];
    for (const path of [
      "/api/",
      "/admin",
      "/dashboard",
      "/contracts/",
      "/relay",
      "/demo/user-experience",
      "/auth/",
    ]) {
      expect(disallowed).toContain(path);
    }
  });

  it("keeps crawlable public surfaces reachable", () => {
    const result = robots();
    const rules = Array.isArray(result.rules) ? result.rules : [result.rules];
    const wildcard = rules.find((rule) => rule.userAgent === "*");
    const disallowed = Array.isArray(wildcard?.disallow) ? wildcard.disallow : [wildcard?.disallow];

    // /relay must not swallow the public /exchange/relay band, and the
    // sitemap-listed pages must stay crawlable.
    expect(disallowed).not.toContain("/exchange");
    expect(disallowed).not.toContain("/exchange/relay");
    expect(disallowed).not.toContain("/store");
    expect(disallowed).not.toContain("/blog");
    expect(disallowed).not.toContain("/");
  });

  it("blocks bulk AI/scraper agents entirely", () => {
    const result = robots();
    const rules = Array.isArray(result.rules) ? result.rules : [result.rules];
    const aiRule = rules.find((rule) => Array.isArray(rule.userAgent));

    expect(aiRule).toBeDefined();
    expect(aiRule?.disallow).toBe("/");
    expect(aiRule?.userAgent).toEqual(
      expect.arrayContaining(["GPTBot", "ClaudeBot", "CCBot", "Google-Extended"])
    );
  });
});
