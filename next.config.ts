import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";
import { reverbConnectSource } from "./src/lib/security/reverb-csp";

// The realtime socket (lib/echo.ts) — its exact origin, from the same env.
const reverbSource = reverbConnectSource({
  // Named one by one: `process.env` as a whole only type-checks where a
  // generated declaration lists these keys, which a clean checkout lacks.
  NEXT_PUBLIC_REVERB_HOST: process.env.NEXT_PUBLIC_REVERB_HOST,
  NEXT_PUBLIC_REVERB_PORT: process.env.NEXT_PUBLIC_REVERB_PORT,
  NEXT_PUBLIC_REVERB_SCHEME: process.env.NEXT_PUBLIC_REVERB_SCHEME,
});

const securityHeaders = [
  { key: "X-DNS-Prefetch-Control", value: "on" },
  { key: "X-Frame-Options", value: "SAMEORIGIN" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
  {
    key: "Content-Security-Policy",
    value: [
      "default-src 'self'",
      "script-src 'self' 'unsafe-eval' 'unsafe-inline'",
      "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
      "font-src 'self' https://fonts.gstatic.com",
      "img-src 'self' data: blob: https: http: https://res.cloudinary.com",
      [
        "connect-src 'self' http://localhost:8000 https://api.mysugu.com https://*.mysugu.com https://pro.sugu.pro https://*.sugu.pro https://api.myferedia.com https://api-zk47m.myferedia.com https://res.cloudinary.com https://*.cloudinary.com",
        reverbSource,
      ]
        .filter(Boolean)
        .join(" "),
      "worker-src 'self'",
      "manifest-src 'self'",
    ].join("; "),
  },
];

const privateNoIndexHeaders = [{ key: "X-Robots-Tag", value: "noindex, nofollow, noarchive" }];

const privateRoutePatterns = [
  "/vendor/:path*",
  "/agency/:path*",
  "/driver/:path*",
  "/login",
  "/forgot-password",
  "/reset-password/:path*",
  "/signup/:path*",
  "/api/:path*",
];

const nextConfig: NextConfig = {
  output: "standalone",
  reactCompiler: true,

  images: {
    unoptimized: true,
    remotePatterns: [
      { protocol: "https", hostname: "api.mysugu.com" },
      { protocol: "https", hostname: "api.myferedia.com" },
      { protocol: "https", hostname: "api-zk47m.myferedia.com" },
      { protocol: "http", hostname: "localhost", port: "8000" },
      { protocol: "https", hostname: "res.cloudinary.com" },
      { protocol: "https", hostname: "cdn.sugu.pro" },
      { protocol: "https", hostname: "cdn.feredia.com" },
    ],
  },

  async headers() {
    return [
      {
        source: "/(.*)",
        headers: securityHeaders,
      },
      {
        source: "/sw.js",
        headers: [{ key: "Cache-Control", value: "no-cache" }],
      },
      ...privateRoutePatterns.map((source) => ({
        source,
        headers: privateNoIndexHeaders,
      })),
      {
        source: "/:path*",
        has: [{ type: "host", value: "pro-zk47m\\.(?:feredia\\.com|sugu\\.pro)" }],
        headers: privateNoIndexHeaders,
      },
    ];
  },

  experimental: {
    typedEnv: true,
  },
};

// Langue de chaque requête : src/i18n/request.ts (cookie NEXT_LOCALE).
const withNextIntl = createNextIntlPlugin("./src/i18n/request.ts");

export default withNextIntl(nextConfig);
