import { rateLimit } from "@/lib/rate-limit";

/**
 * Security self-checks: honest, non-destructive probes against the live
 * deployment. These verify our own defences are switched on — they are NOT a
 * penetration test and don't try to break anything. Every probe is a plain
 * anonymous request (or an in-process rate-limit burst against a throwaway
 * key), so nothing user-facing is touched.
 */

export type CheckStatus = "pass" | "warn" | "fail";

export interface SecurityCheckResult {
  name: string;
  status: CheckStatus;
  detail: string;
}

const FETCH_TIMEOUT_MS = 8_000;

async function probe(url: string, init?: RequestInit): Promise<Response> {
  return fetch(url, {
    ...init,
    redirect: "manual",
    cache: "no-store",
    signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
  });
}

async function checkSecurityHeaders(baseUrl: string): Promise<SecurityCheckResult[]> {
  let res: Response;
  try {
    res = await probe(`${baseUrl}/`);
  } catch (error) {
    return [
      {
        name: "Security headers",
        status: "fail",
        detail: `Could not fetch the home page: ${error instanceof Error ? error.message : String(error)}`,
      },
    ];
  }

  const isProd = process.env.NODE_ENV === "production";
  const csp = res.headers.get("content-security-policy");
  const results: SecurityCheckResult[] = [];

  results.push(
    csp
      ? {
          name: "Header: Content-Security-Policy",
          status: "pass",
          detail: "CSP is set on page responses.",
        }
      : {
          name: "Header: Content-Security-Policy",
          status: isProd ? "fail" : "warn",
          detail: isProd
            ? "CSP missing in production — it should be set by next.config headers()."
            : "CSP not set — expected in dev (next.config exempts dev so HMR works); verify in production.",
        }
  );

  const frameOptions = res.headers.get("x-frame-options");
  const frameAncestors = csp?.includes("frame-ancestors") ?? false;
  results.push(
    frameOptions || frameAncestors
      ? {
          name: "Header: frame protection",
          status: "pass",
          detail: frameOptions
            ? `X-Frame-Options: ${frameOptions}${frameAncestors ? " (+ CSP frame-ancestors)" : ""}`
            : "CSP frame-ancestors directive present.",
        }
      : {
          name: "Header: frame protection",
          status: "fail",
          detail: "Neither X-Frame-Options nor CSP frame-ancestors is set — clickjacking exposure.",
        }
  );

  const nosniff = res.headers.get("x-content-type-options");
  results.push(
    nosniff?.toLowerCase() === "nosniff"
      ? {
          name: "Header: X-Content-Type-Options",
          status: "pass",
          detail: "nosniff is set.",
        }
      : {
          name: "Header: X-Content-Type-Options",
          status: "fail",
          detail: `Expected "nosniff", got ${nosniff ?? "nothing"}.`,
        }
  );

  const hsts = res.headers.get("strict-transport-security");
  results.push(
    hsts
      ? { name: "Header: Strict-Transport-Security", status: "pass", detail: `HSTS: ${hsts}` }
      : {
          name: "Header: Strict-Transport-Security",
          status: isProd ? "fail" : "warn",
          detail: isProd
            ? "HSTS missing in production."
            : "HSTS not set — expected outside production (headers only apply over HTTPS).",
        }
  );

  const referrer = res.headers.get("referrer-policy");
  results.push(
    referrer
      ? { name: "Header: Referrer-Policy", status: "pass", detail: `Referrer-Policy: ${referrer}` }
      : {
          name: "Header: Referrer-Policy",
          status: "fail",
          detail: "Referrer-Policy header is missing.",
        }
  );

  return results;
}

interface AuthProbe {
  name: string;
  path: string;
  method: "GET" | "POST";
}

const AUTH_PROBES: AuthProbe[] = [
  { name: "Auth: GET /api/v1/profiles/me", path: "/api/v1/profiles/me", method: "GET" },
  { name: "Auth: GET /api/v1/admin/stats", path: "/api/v1/admin/stats", method: "GET" },
  {
    name: "Auth: POST /api/v1/terminal/messages",
    path: "/api/v1/terminal/messages",
    method: "POST",
  },
];

async function checkAuthEnforcement(baseUrl: string): Promise<SecurityCheckResult[]> {
  return Promise.all(
    AUTH_PROBES.map(async ({ name, path, method }): Promise<SecurityCheckResult> => {
      try {
        const res = await probe(`${baseUrl}${path}`, {
          method,
          headers: { "content-type": "application/json" },
          ...(method === "POST" ? { body: "{}" } : {}),
        });
        if (res.status === 401 || res.status === 403) {
          return { name, status: "pass", detail: `Anonymous call rejected with ${res.status}.` };
        }
        if (res.status >= 200 && res.status < 300) {
          return {
            name,
            status: "fail",
            detail: `Anonymous call returned ${res.status} — this endpoint should require authentication.`,
          };
        }
        return {
          name,
          status: "warn",
          detail: `Unexpected status ${res.status} for an anonymous call (expected 401/403).`,
        };
      } catch (error) {
        return {
          name,
          status: "fail",
          detail: `Probe failed: ${error instanceof Error ? error.message : String(error)}`,
        };
      }
    })
  );
}

async function checkRateLimiting(): Promise<SecurityCheckResult> {
  const name = "Rate limiting";
  // Burst against a throwaway key/scope so no real user or endpoint budget is
  // consumed. maxRequests 3, five calls: the last two must be denied.
  const scope = `sec-check-${Date.now().toString(36)}`;
  const options = { windowMs: 30_000, maxRequests: 3 };

  try {
    const outcomes = [] as boolean[];
    for (let i = 0; i < 5; i++) {
      const result = await rateLimit("self-check", options, scope);
      outcomes.push(result.allowed);
    }
    const denied = outcomes.filter((allowed) => !allowed).length;

    if (denied === 0) {
      return {
        name,
        status: "fail",
        detail:
          "5 rapid requests against a 3-request budget were all allowed — the limiter is not denying.",
      };
    }

    const redisConfigured = Boolean(
      process.env.UPSTASH_REDIS_REST_URL && process.env.UPSTASH_REDIS_REST_TOKEN
    );
    return redisConfigured
      ? {
          name,
          status: "pass",
          detail: `Limiter denied ${denied}/5 burst requests beyond budget (Upstash Redis backend).`,
        }
      : {
          name,
          status: "warn",
          detail: `Limiter denied ${denied}/5 burst requests, but it is running on the per-instance memory fallback — configure Upstash Redis so limits hold across serverless instances.`,
        };
  } catch (error) {
    return {
      name,
      status: "fail",
      detail: `Rate-limit probe errored: ${error instanceof Error ? error.message : String(error)}`,
    };
  }
}

async function checkPlatformHealth(baseUrl: string): Promise<SecurityCheckResult> {
  const name = "Database + Supabase health";
  try {
    const res = await probe(`${baseUrl}/api/health`);
    const body = (await res.json().catch(() => null)) as {
      status?: string;
      checks?: Record<string, { status: string; latencyMs: number }>;
    } | null;

    if (res.status === 200 && body?.status === "ok") {
      const parts = Object.entries(body.checks ?? {}).map(
        ([key, value]) => `${key} ok (${value.latencyMs}ms)`
      );
      return { name, status: "pass", detail: parts.join(" · ") || "All health checks ok." };
    }
    return {
      name,
      status: "fail",
      detail: `/api/health returned ${res.status}${body?.status ? ` (status: ${body.status})` : ""}.`,
    };
  } catch (error) {
    return {
      name,
      status: "fail",
      detail: `Health probe failed: ${error instanceof Error ? error.message : String(error)}`,
    };
  }
}

const REQUIRED_ENV_VARS = [
  "DATABASE_URL",
  "NEXT_PUBLIC_SUPABASE_URL",
  "NEXT_PUBLIC_SUPABASE_ANON_KEY",
  "SUPABASE_SERVICE_ROLE_KEY",
  "ADMIN_EMAILS",
  "CRON_SECRET",
  "NEXT_PUBLIC_APP_URL",
] as const;

const RECOMMENDED_ENV_VARS = [
  "RESEND_API_KEY",
  "UPSTASH_REDIS_REST_URL",
  "UPSTASH_REDIS_REST_TOKEN",
  "TWILIO_ACCOUNT_SID",
  "TWILIO_AUTH_TOKEN",
  "TWILIO_VERIFY_SERVICE_SID",
] as const;

function checkEnvSanity(): SecurityCheckResult {
  const name = "Environment variables";
  // Presence only — values are never read into the result.
  const missingRequired = REQUIRED_ENV_VARS.filter((key) => !process.env[key]);
  const missingRecommended = RECOMMENDED_ENV_VARS.filter((key) => !process.env[key]);

  if (missingRequired.length > 0) {
    return {
      name,
      status: "fail",
      detail: `Missing required: ${missingRequired.join(", ")}.`,
    };
  }
  if (missingRecommended.length > 0) {
    return {
      name,
      status: "warn",
      detail: `All required vars set. Missing recommended: ${missingRecommended.join(", ")}.`,
    };
  }
  return {
    name,
    status: "pass",
    detail: `All ${REQUIRED_ENV_VARS.length} required and ${RECOMMENDED_ENV_VARS.length} recommended variables are set (names checked, values never read).`,
  };
}

/** Run every self-check against the deployment at baseUrl. */
export async function runSecurityChecks(baseUrl: string): Promise<SecurityCheckResult[]> {
  const base = baseUrl.replace(/\/+$/, "");
  const [headers, auth, rate, health, env] = await Promise.all([
    checkSecurityHeaders(base),
    checkAuthEnforcement(base),
    checkRateLimiting(),
    checkPlatformHealth(base),
    Promise.resolve(checkEnvSanity()),
  ]);
  return [...headers, ...auth, rate, health, env];
}
