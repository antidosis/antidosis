/** @type {import('next').NextConfig} */
const nextConfig = {
  env: {
    // Baked into the client bundle at build time; /api/version reports the
    // same value at runtime so long-lived sessions can detect a new deploy.
    NEXT_PUBLIC_APP_VERSION: process.env.VERCEL_GIT_COMMIT_SHA || "dev",
  },
  async redirects() {
    return [
      // The .com.au ccTLD consolidates onto the canonical .com — a permanent
      // redirect passes link equity and avoids duplicate-content splitting.
      {
        source: "/:path*",
        has: [{ type: "host", value: "antidosis.com.au" }],
        destination: "https://antidosis.com/:path*",
        permanent: true,
      },
      {
        source: "/:path*",
        has: [{ type: "host", value: "www.antidosis.com.au" }],
        destination: "https://antidosis.com/:path*",
        permanent: true,
      },
      // The Relay's route matches its name; old /terminal links redirect.
      { source: "/terminal", destination: "/relay", permanent: true },
      // The exchange console absorbed the plain needs index; detail/new pages keep their routes
      { source: "/needs", destination: "/exchange", permanent: false },
    ];
  },
  async rewrites() {
    return [
      // The 3D mesh scenario is a prebuilt static app in public/scenario
      { source: "/scenario", destination: "/scenario/index.html" },
    ];
  },
  poweredByHeader: false,
  eslint: {
    ignoreDuringBuilds: true,
  },
  images: {
    formats: ["image/avif", "image/webp"],
    remotePatterns: [
      {
        protocol: "https",
        hostname: "*.supabase.co",
        port: "",
        pathname: "/storage/v1/object/public/**",
      },
    ],
  },
  experimental: {
    optimizePackageImports: ["lucide-react"],
  },
  async headers() {
    return [
      {
        source:
          "/((?!_next/static|_next/image|favicon|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|css|js|json)$).*)",
        headers: [
          {
            key: "X-Frame-Options",
            value: "DENY",
          },
          {
            key: "X-Content-Type-Options",
            value: "nosniff",
          },
          {
            key: "Referrer-Policy",
            value: "strict-origin-when-cross-origin",
          },
          {
            key: "X-DNS-Prefetch-Control",
            value: "on",
          },
          {
            key: "Strict-Transport-Security",
            value: "max-age=63072000; includeSubDomains; preload",
          },
          {
            key: "Permissions-Policy",
            value: "camera=(), microphone=(self), geolocation=(self)",
          },
          // Dev mode needs 'unsafe-eval' (Next.js webpack source maps, HMR), and
          // without it every client chunk fails and pages render unhydrated.
          // The production CSP stays strict; only dev is exempt.
          ...(process.env.NODE_ENV === "production"
            ? [
                {
                  key: "Content-Security-Policy",
                  value: [
                    "default-src 'self'",
                    "script-src 'self' 'unsafe-inline' https://static.cloudflareinsights.com",
                    "style-src 'self' 'unsafe-inline'",
                    "img-src 'self' blob: data: https://*.supabase.co",
                    "media-src 'self' https://*.supabase.co",
                    "font-src 'self'",
                    "connect-src 'self' https://*.supabase.co wss://*.supabase.co https://api.stripe.com https://accelerate.prisma-data.net",
                    "frame-src 'self' https://checkout.stripe.com",
                    "form-action 'self'",
                    "base-uri 'self'",
                    "frame-ancestors 'none'",
                    "manifest-src 'self'",
                    "upgrade-insecure-requests",
                  ].join("; "),
                },
              ]
            : []),
        ],
      },
    ];
  },
};

export default nextConfig;
