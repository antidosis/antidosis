import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

import { runSecurityChecks } from "./security-checks";

const mockRateLimit = vi.fn();

vi.mock("@/lib/rate-limit", () => ({
  rateLimit: (...args: unknown[]) => mockRateLimit(...args),
}));

const SECURE_HEADERS: Record<string, string> = {
  "content-security-policy": "default-src 'self'; frame-ancestors 'none'",
  "x-frame-options": "DENY",
  "x-content-type-options": "nosniff",
  "strict-transport-security": "max-age=63072000; includeSubDomains; preload",
  "referrer-policy": "strict-origin-when-cross-origin",
};

function mockFetchRouter(handler: (url: string, init?: RequestInit) => Response) {
  vi.stubGlobal(
    "fetch",
    vi.fn((url: string, init?: RequestInit) => Promise.resolve(handler(url, init)))
  );
}

function healthyHandler(url: string): Response {
  if (url.endsWith("/api/health")) {
    return new Response(
      JSON.stringify({
        status: "ok",
        checks: {
          database: { status: "ok", latencyMs: 12 },
          supabase: { status: "ok", latencyMs: 34 },
        },
      }),
      { status: 200 }
    );
  }
  if (url.includes("/api/")) {
    return new Response(JSON.stringify({ error: "Unauthorized" }), { status: 401 });
  }
  return new Response("<html></html>", { status: 200, headers: SECURE_HEADERS });
}

function find(results: { name: string }[], name: string) {
  const result = results.find((r) => r.name === name);
  if (!result) throw new Error(`check not found: ${name}`);
  return result as { name: string; status: string; detail: string };
}

describe("runSecurityChecks", () => {
  const envBackup = { ...process.env };

  beforeEach(() => {
    vi.clearAllMocks();
    mockRateLimit
      .mockResolvedValueOnce({ allowed: true, remaining: 2, resetAt: 0 })
      .mockResolvedValueOnce({ allowed: true, remaining: 1, resetAt: 0 })
      .mockResolvedValueOnce({ allowed: true, remaining: 0, resetAt: 0 })
      .mockResolvedValueOnce({ allowed: false, remaining: 0, resetAt: 0 })
      .mockResolvedValueOnce({ allowed: false, remaining: 0, resetAt: 0 });
    for (const key of [
      "DATABASE_URL",
      "NEXT_PUBLIC_SUPABASE_URL",
      "NEXT_PUBLIC_SUPABASE_ANON_KEY",
      "SUPABASE_SERVICE_ROLE_KEY",
      "ADMIN_EMAILS",
      "CRON_SECRET",
      "NEXT_PUBLIC_APP_URL",
      "RESEND_API_KEY",
      "UPSTASH_REDIS_REST_URL",
      "UPSTASH_REDIS_REST_TOKEN",
      "TWILIO_ACCOUNT_SID",
      "TWILIO_AUTH_TOKEN",
      "TWILIO_VERIFY_SERVICE_SID",
    ]) {
      process.env[key] = "set";
    }
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    process.env = { ...envBackup };
  });

  it("passes every check against a healthy deployment", async () => {
    mockFetchRouter(healthyHandler);

    const results = await runSecurityChecks("https://antidosis.com");

    expect(results.every((r) => r.status === "pass")).toBe(true);
    expect(find(results, "Header: Content-Security-Policy").status).toBe("pass");
    expect(find(results, "Header: frame protection").status).toBe("pass");
    expect(find(results, "Auth: GET /api/v1/profiles/me").status).toBe("pass");
    expect(find(results, "Auth: GET /api/v1/admin/stats").status).toBe("pass");
    expect(find(results, "Auth: POST /api/v1/terminal/messages").status).toBe("pass");
    expect(find(results, "Rate limiting").status).toBe("pass");
    expect(find(results, "Database + Supabase health").status).toBe("pass");
    expect(find(results, "Environment variables").status).toBe("pass");
  });

  it("strips trailing slashes from the base URL", async () => {
    const urls: string[] = [];
    mockFetchRouter((url) => {
      urls.push(url);
      return healthyHandler(url);
    });

    await runSecurityChecks("https://antidosis.com/");

    expect(urls.every((url) => !url.includes("com//"))).toBe(true);
  });

  it("fails missing security headers", async () => {
    mockFetchRouter((url) =>
      url.includes("/api/") ? healthyHandler(url) : new Response("<html></html>", { status: 200 })
    );

    const results = await runSecurityChecks("https://antidosis.com");

    expect(find(results, "Header: frame protection").status).toBe("fail");
    expect(find(results, "Header: X-Content-Type-Options").status).toBe("fail");
    expect(find(results, "Header: Referrer-Policy").status).toBe("fail");
  });

  it("fails when an auth-required endpoint answers anonymously", async () => {
    mockFetchRouter((url) => {
      if (url.endsWith("/api/v1/admin/stats")) {
        return new Response(JSON.stringify({ totalUsers: 1 }), { status: 200 });
      }
      return healthyHandler(url);
    });

    const results = await runSecurityChecks("https://antidosis.com");

    expect(find(results, "Auth: GET /api/v1/admin/stats").status).toBe("fail");
  });

  it("fails when the rate limiter never denies", async () => {
    mockFetchRouter(healthyHandler);
    mockRateLimit.mockReset();
    mockRateLimit.mockResolvedValue({ allowed: true, remaining: 10, resetAt: 0 });

    const results = await runSecurityChecks("https://antidosis.com");

    expect(find(results, "Rate limiting").status).toBe("fail");
  });

  it("warns when rate limiting runs on the memory fallback", async () => {
    mockFetchRouter(healthyHandler);
    delete process.env.UPSTASH_REDIS_REST_URL;
    delete process.env.UPSTASH_REDIS_REST_TOKEN;

    const results = await runSecurityChecks("https://antidosis.com");

    expect(find(results, "Rate limiting").status).toBe("warn");
  });

  it("fails platform health when /api/health reports an error", async () => {
    mockFetchRouter((url) =>
      url.endsWith("/api/health")
        ? new Response(JSON.stringify({ status: "error" }), { status: 503 })
        : healthyHandler(url)
    );

    const results = await runSecurityChecks("https://antidosis.com");

    expect(find(results, "Database + Supabase health").status).toBe("fail");
  });

  it("reports missing env vars by name only, never values", async () => {
    mockFetchRouter(healthyHandler);
    delete process.env.CRON_SECRET;
    delete process.env.RESEND_API_KEY;

    const results = await runSecurityChecks("https://antidosis.com");
    const env = find(results, "Environment variables");

    expect(env.status).toBe("fail");
    expect(env.detail).toContain("CRON_SECRET");
    expect(env.detail).not.toContain(process.env.DATABASE_URL ?? "postgresql://");
  });

  it("fails the header checks gracefully when the page fetch errors", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(() => Promise.reject(new Error("connection refused")))
    );

    const results = await runSecurityChecks("https://antidosis.com");

    expect(find(results, "Security headers").status).toBe("fail");
    expect(find(results, "Security headers").detail).toContain("connection refused");
  });
});
