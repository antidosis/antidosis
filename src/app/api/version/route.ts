import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

/**
 * Reports the running deploy's version. Clients bake the same value in at
 * build time and poll this to notice a new deploy (see UpdateNudge).
 */
export function GET() {
  return NextResponse.json(
    { version: process.env.VERCEL_GIT_COMMIT_SHA || "dev" },
    { headers: { "Cache-Control": "no-store" } }
  );
}
