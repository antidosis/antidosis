import { type MetadataRoute } from "next";

const SITE_DISALLOW = [
  "/api/",
  "/admin",
  "/dashboard",
  "/contracts/",
  "/connect/",
  "/verify-mobile",
  "/terminal",
  "/relay",
  "/demo/user-experience",
  "/auth/",
];

// Bulk AI/scraper agents — no content licence is granted; the contact reveal
// API additionally hard-blocks these agents server-side.
const AI_AGENTS = [
  "GPTBot",
  "ChatGPT-User",
  "OAI-SearchBot",
  "ClaudeBot",
  "Claude-Web",
  "anthropic-ai",
  "CCBot",
  "PerplexityBot",
  "Perplexity-User",
  "Bytespider",
  "Amazonbot",
  "Google-Extended",
  "Applebot-Extended",
  "Meta-ExternalAgent",
  "cohere-ai",
  "Diffbot",
  "Omgilibot",
  "YouBot",
  "Timpibot",
];

export default function robots(): MetadataRoute.Robots {
  const baseUrl = (process.env.NEXT_PUBLIC_APP_URL || "https://antidosis.com").replace(/\/$/, "");

  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
        disallow: SITE_DISALLOW,
      },
      {
        userAgent: AI_AGENTS,
        disallow: "/",
      },
    ],
    sitemap: `${baseUrl}/sitemap.xml`,
    host: baseUrl,
  };
}
