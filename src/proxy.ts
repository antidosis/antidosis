import { type NextRequest, NextResponse } from "next/server";

import { auditLog, getClientInfo } from "@/lib/audit";
import { isIpBlocked } from "@/lib/ip-blocks";
import { updateSession } from "@/lib/supabase/middleware";

// Routes that require email verification
const PROTECTED_ROUTES = [
  "/needs/new",
  "/dashboard",
  "/contracts",
  "/admin",
  "/verify-mobile",
  "/relay",
];

// API routes that require email verification
const PROTECTED_API_PREFIXES = [
  "/api/v1/acceptances",
  "/api/v1/messages",
  "/api/v1/upload",
  "/api/v1/contracts",
  "/api/v1/reviews",
  "/api/v1/profiles/me",
  "/api/v1/billing",
  "/api/v1/pro/",
  "/api/v1/credentials",
  "/api/v1/admin",
  "/api/v1/terminal",
];

// API routes that bypass auth entirely (webhooks authenticate themselves)
const PUBLIC_API_ROUTES = ["/api/v1/billing/webhook", "/api/v1/billing/play-store/webhook"];

export async function proxy(request: NextRequest) {
  // IP blocks come before everything else — a blocked address gets nothing,
  // not even the www redirect. The proxy runs on the Node.js runtime, so the
  // check queries Prisma directly (briefly cached, fail-open on DB errors —
  // see src/lib/ip-blocks.ts).
  const clientIp = getClientInfo(request).ip;
  if (await isIpBlocked(clientIp)) {
    if (request.nextUrl.pathname.startsWith("/api/")) {
      return NextResponse.json({ error: "Access denied" }, { status: 403 });
    }
    return new NextResponse(
      '<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Access denied</title></head><body style="font-family:system-ui,sans-serif;display:flex;min-height:100vh;align-items:center;justify-content:center;margin:0"><p>Access denied.</p></body></html>',
      { status: 403, headers: { "content-type": "text/html; charset=utf-8" } }
    );
  }

  // Redirect www to non-www
  const host = request.headers.get("host") || "";
  if (host.startsWith("www.")) {
    const newUrl = new URL(request.url);
    newUrl.host = host.replace("www.", "");
    return NextResponse.redirect(newUrl, 308);
  }

  const { response, user } = await updateSession(request);

  const pathname = request.nextUrl.pathname;

  // Direct invitations must be discoverable before the recipient has an account.
  // Only the read-only preview is public; claiming still requires authentication.
  const isDirectInvitePage = pathname.startsWith("/contracts/join/");
  const isPublicInvitePreview =
    request.method === "GET" && pathname.startsWith("/api/v1/contracts/invite/");

  // Check if this is a protected route
  const isProtectedPage =
    !isDirectInvitePage && PROTECTED_ROUTES.some((route) => pathname.startsWith(route));
  const isProtectedApi = PROTECTED_API_PREFIXES.some((prefix) => pathname.startsWith(prefix));
  const isPublicApi =
    isPublicInvitePreview || PUBLIC_API_ROUTES.some((route) => pathname === route);

  if (isPublicApi) {
    return response;
  }

  if (!isProtectedPage && !isProtectedApi) {
    return response;
  }

  // Not logged in
  if (!user) {
    const { ip, userAgent } = getClientInfo(request);
    // Fire-and-forget: don't block the response on audit logging
    auditLog({
      event: "AUTH_FAILURE",
      ip,
      userAgent,
      path: pathname,
      severity: "warning",
      metadata: { reason: "unauthenticated" },
    }).catch(() => {});

    if (isProtectedApi) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const next = encodeURIComponent(pathname + request.nextUrl.search);
    return NextResponse.redirect(new URL(`/login?next=${next}`, request.url));
  }

  // Check email verification
  if (!user.email_confirmed_at) {
    const { ip, userAgent } = getClientInfo(request);
    // Fire-and-forget: don't block the response on audit logging
    auditLog({
      event: "AUTH_FAILURE",
      userId: user.id,
      email: user.email,
      ip,
      userAgent,
      path: pathname,
      severity: "warning",
      metadata: { reason: "email_not_verified" },
    }).catch(() => {});

    if (isProtectedApi) {
      return NextResponse.json(
        { error: "Email verification required", code: "EMAIL_NOT_VERIFIED" },
        { status: 403 }
      );
    }
    const next = encodeURIComponent(pathname + request.nextUrl.search);
    return NextResponse.redirect(new URL(`/verify-email?next=${next}`, request.url));
  }

  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\.(?:svg|png|jpg|jpeg|gif|webp)$).*)"],
};
