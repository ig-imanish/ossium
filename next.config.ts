import { withSentryConfig } from "@sentry/nextjs/config";
import type { NextConfig } from "next";

const ONE_YEAR_CACHE = "public, max-age=31536000, immutable";

/**
 * Clickjacking / framing protection + baseline security headers.
 * X-Frame-Options: DENY blocks embedding in any iframe (including other origins).
 * CSP frame-ancestors 'none' is the modern equivalent for supporting browsers.
 */
const SECURITY_HEADERS = [
  { key: "X-Frame-Options", value: "DENY" },
  {
    key: "Content-Security-Policy",
    value: "frame-ancestors 'none'",
  },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  {
    key: "Permissions-Policy",
    value: "camera=(), microphone=(), geolocation=()",
  },
];

const nextConfig: NextConfig = {
  images: {
    formats: ["image/avif", "image/webp"],
    remotePatterns: [
      {
        protocol: "https",
        hostname: "**",
      },
      {
        protocol: "http",
        hostname: "**",
      },
    ],
    qualities: [75, 90],
    deviceSizes: [640, 750, 828, 1080, 1200, 1920],
    imageSizes: [16, 32, 48, 64, 96, 128, 256],
  },

  // Tree-shake heavy icon/chart packages — less unused JS on the client
  experimental: {
    optimizePackageImports: ["recharts"],
  },

  // Long-term cache for immutable static assets (hashed Next assets + public media)
  async headers() {
    // RFC 8288 / RFC 9727 — agent discovery Link headers on the homepage
    // https://www.rfc-editor.org/rfc/rfc8288
    // https://www.rfc-editor.org/rfc/rfc9727#section-3
    const homepageAgentLinks = [
      '</.well-known/api-catalog>; rel="api-catalog"',
      '</.well-known/openid-configuration>; rel="http://openid.net/specs/connect/1.0/issuer"',
      '</.well-known/oauth-authorization-server>; rel="oauth-authorization-server"',
      '</.well-known/oauth-protected-resource>; rel="oauth-protected-resource"',
      '</auth.md>; rel="describedby"; type="text/markdown"',
      '</.well-known/mcp/server-card.json>; rel="mcp-server-card"; type="application/json"',
      '</.well-known/mcp.json>; rel="alternate"; type="application/json"',
      '</.well-known/agent-skills/index.json>; rel="describedby"; type="application/json"',
      '</openapi.json>; rel="service-desc"; type="application/vnd.oai.openapi+json"',
      '</api/health>; rel="status"; type="application/json"',
      '</.well-known/agents-index.json>; rel="describedby"; type="application/json"',
      '</.well-known/agent.json>; rel="describedby"; type="application/json"',
      '</llms.txt>; rel="describedby"; type="text/plain"',
      '</llms-full.txt>; rel="describedby"; type="text/plain"',
      '</ai.txt>; rel="describedby"; type="text/plain"',
      '</about>; rel="service-doc"; type="text/html"',
      '</sitemap.xml>; rel="describedby"; type="application/xml"',
    ].join(", ");

    return [
      // Global clickjacking protection (all routes)
      {
        source: "/:path*",
        headers: SECURITY_HEADERS,
      },
      // Dev tunnel only: allow https://dev.ossium.in to call auth APIs
      // cross-origin (exact origin + credentials=true because better-auth sends
      // cookies). Gated to dev so the header never ships to production.
      ...(process.env.NODE_ENV === "development"
        ? [
            {
              source: "/api/auth/:path*",
              headers: [
                {
                  key: "Access-Control-Allow-Origin",
                  value: "https://dev.ossium.in",
                },
                { key: "Access-Control-Allow-Credentials", value: "true" },
                {
                  key: "Access-Control-Allow-Methods",
                  value: "GET, POST, OPTIONS",
                },
                {
                  key: "Access-Control-Allow-Headers",
                  value: "Content-Type, Authorization",
                },
                { key: "Vary", value: "Origin" },
              ],
            },
          ]
        : []),
      {
        source: "/",
        headers: [{ key: "Link", value: homepageAgentLinks }],
      },
      {
        source: "/.well-known/api-catalog",
        headers: [
          {
            key: "Content-Type",
            value:
              'application/linkset+json; profile="https://www.rfc-editor.org/info/rfc9727"',
          },
          {
            key: "Link",
            value:
              '</.well-known/api-catalog>; rel="api-catalog", </openapi.json>; rel="service-desc"; type="application/vnd.oai.openapi+json", </about>; rel="service-doc"; type="text/html", </api/health>; rel="status"; type="application/json"',
          },
          {
            key: "Cache-Control",
            value: "public, max-age=3600, stale-while-revalidate=86400",
          },
          {
            key: "Access-Control-Allow-Origin",
            value: "*",
          },
        ],
      },
      {
        source: "/openapi.json",
        headers: [
          {
            key: "Cache-Control",
            value: "public, max-age=3600, stale-while-revalidate=86400",
          },
          {
            key: "Access-Control-Allow-Origin",
            value: "*",
          },
        ],
      },
      {
        source: "/.well-known/agent-skills/index.json",
        headers: [
          {
            key: "Cache-Control",
            value: "public, max-age=3600, stale-while-revalidate=86400",
          },
          {
            key: "Access-Control-Allow-Origin",
            value: "*",
          },
        ],
      },
      {
        source: "/.well-known/agent-skills/:skill/SKILL.md",
        headers: [
          {
            key: "Content-Type",
            value: "text/markdown; charset=utf-8",
          },
          {
            key: "Cache-Control",
            value: "public, max-age=3600, stale-while-revalidate=86400",
          },
          {
            key: "Access-Control-Allow-Origin",
            value: "*",
          },
        ],
      },
      {
        source: "/_next/static/:path*",
        headers: [{ key: "Cache-Control", value: ONE_YEAR_CACHE }],
      },
      {
        source: "/_next/image",
        headers: [
          {
            key: "Cache-Control",
            value: "public, max-age=31536000, stale-while-revalidate=86400",
          },
        ],
      },
      // Public media & fonts (path-prefix patterns are reliable across Next versions)
      {
        source: "/demo/:path*",
        headers: [{ key: "Cache-Control", value: ONE_YEAR_CACHE }],
      },
      {
        source: "/oss-program/:path*",
        headers: [{ key: "Cache-Control", value: ONE_YEAR_CACHE }],
      },
      {
        source: "/images/:path*",
        headers: [{ key: "Cache-Control", value: ONE_YEAR_CACHE }],
      },
      {
        source: "/og/:path*",
        headers: [{ key: "Cache-Control", value: ONE_YEAR_CACHE }],
      },
      {
        source: "/company/:path*",
        headers: [{ key: "Cache-Control", value: ONE_YEAR_CACHE }],
      },
      {
        source: "/sounds/:path*",
        headers: [{ key: "Cache-Control", value: ONE_YEAR_CACHE }],
      },
      {
        source:
          "/:file(ossium_logo.webp|ossium_logo_64.png|ossium_logo_trans.png|ossium_text_logo.png|background-auth.webp|auth_bg.webp|auth_bg.png|auth_bg_mob.webp|auth_bg_mob.png|favicon.ico|favicon-16x16.png|favicon-32x32.png|apple-touch-icon.png|android-chrome-192x192.png|android-chrome-512x512.png)",
        headers: [{ key: "Cache-Control", value: ONE_YEAR_CACHE }],
      },
      {
        source: "/llms.txt",
        headers: [
          {
            key: "Cache-Control",
            value: "public, max-age=86400, stale-while-revalidate=604800",
          },
        ],
      },
      {
        source: "/llms-full.txt",
        headers: [
          {
            key: "Cache-Control",
            value: "public, max-age=86400, stale-while-revalidate=604800",
          },
          {
            key: "Content-Type",
            value: "text/plain; charset=utf-8",
          },
        ],
      },
    ];
  },

  // Blog moved to its own domain — 301 old /blog URLs to preserve traffic/SEO.
  async redirects() {
    return [
      {
        source: "/blog/feed.xml",
        destination: "https://blog.ossium.in/",
        permanent: true,
      },
      {
        source: "/blog/:slug",
        destination: "https://blog.ossium.in/:slug",
        permanent: true,
      },
      {
        source: "/blog",
        destination: "https://blog.ossium.in/",
        permanent: true,
      },
    ];
  },


};

export default withSentryConfig(nextConfig, {
  org: "ossium",
  project: "ossium",
  authToken: process.env.SENTRY_AUTH_TOKEN || undefined,
  // Only print logs for uploading source maps in CI
  silent: !process.env.CI,
  // Upload a larger set of source maps for prettier stack traces
  widenClientFileUpload: true,
});
