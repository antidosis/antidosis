import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

const source = readFileSync(join(__dirname, "page.tsx"), "utf8");

describe("blog post page SEO", () => {
  it("emits Article structured data", () => {
    expect(source).toContain('"@type": "Article"');
    for (const field of [
      "headline",
      "description",
      "datePublished",
      "dateModified",
      "author",
      "publisher",
      "image",
      "mainEntityOfPage",
    ]) {
      expect(source).toContain(field);
    }
  });

  it("emits BreadcrumbList structured data", () => {
    expect(source).toContain('"@type": "BreadcrumbList"');
    expect(source).toContain("itemListElement");
  });

  it("renders JSON-LD script tags", () => {
    const occurrences = source.split('type="application/ld+json"').length - 1;
    expect(occurrences).toBeGreaterThanOrEqual(2);
  });

  it("links every post to the main public surfaces", () => {
    expect(source).toContain("Keep exploring");
    for (const href of ["/exchange", "/how-it-works", "/store", "/scenario"]) {
      expect(source).toContain(`href: "${href}"`);
    }
  });

  it("keeps per-post metadata generation (title, description, canonical, OG article)", () => {
    expect(source).toContain("generateMetadata");
    expect(source).toContain("canonical");
    expect(source).toContain('type: "article"');
    expect(source).toContain("publishedTime");
  });
});
