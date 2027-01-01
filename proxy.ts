import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { rateLimit } from "@/lib/redis";
import { isCrossSiteWrite } from "@/lib/security";
import {
  isMarkdownNegotiablePath,
  prefersMarkdown,
} from "@/lib/markdown-negotiation";

function getClientIp(request: NextRequest): string {
  const cloudflareIp = request.headers.get('cf-connecting-ip');
  if (cloudflareIp) return cloudflareIp;
  const forwarded = request.headers.get("x-forwarded-for");
  const realIp = request.headers.get("x-real-ip");

  if (forwarded) {
    return forwarded.split(",")[0].trim();
  }

  if (realIp) {
    return realIp;
  }

  return "unknown";
}

function applyRateLimitHeaders(
  response: NextResponse,
  limit: number,
  remaining: number,
  reset: number,
) {
  response.headers.set("X-RateLimit-Limit", String(limit));
  response.headers.set("X-RateLimit-Remaining", String(remaining));
  response.headers.set("X-RateLimit-Reset", String(reset));
  return response;
}

// The session cookie can ride along on requests another site makes, so writes
// must come from our own pages. Browsers set these headers themselves and a page
// can't forge them; clients that send neither (curl, webhooks) aren't browsers.
function isCrossSiteWrite(request: NextRequest): boolean {
  if (["GET", "HEAD", "OPTIONS"].includes(request.method)) return false;

  const site = request.headers.get("sec-fetch-site");
  if (site) return site !== "same-origin" && site !== "none";

  const origin = request.headers.get("origin");
  if (!origin) return false;
  return !URL.canParse(origin) || new URL(origin).host !== request.headers.get("host");
}

export async function proxy(request: NextRequest) {
  const ip = getClientIp(request);
  const path = request.nextUrl.pathname;

  // Skip rate limiting for auth, static pipeline, webhooks, and agent discovery surfaces
  if (
    path === "/api/rate-limit" ||
    path === "/api/health" ||
    path === "/openapi.json" ||
    path === "/auth.md" ||
    path.startsWith("/agent/") ||
    path.startsWith("/_next/") ||
    path.startsWith("/api/auth/") ||
    path.startsWith("/api/cron/") ||
    path.startsWith("/api/webhook/") ||
    path.startsWith("/.well-known/")
  ) {
    return NextResponse.next();
  }

  if (isCrossSiteWrite(request)) {
    return NextResponse.json({ error: "Cross-site request blocked" }, { status: 403 });
  }

  // The session cookie alone does not prove that our own page sent a write
  if (isCrossSiteWrite(request.method, request.headers)) {
    return NextResponse.json(
      { error: "Cross-site request refused" },
      { status: 403 },
    );
  }

  // Determine rate limit based on path
  let limit = 600;
  const windowSeconds = 60;

  // Stricter limits for heavy API endpoints
  if (
    path.includes("/search") ||
    path.includes("/contributors") ||
    path.includes("/githubIssues") ||
    path.includes("/githubTrending") ||
    path.includes("/oss-issues")
  ) {
    limit = 300;
  }

  // Redis-backed sliding window (INCR + EXPIRE/TTL)
  const key = `ratelimit:${ip}`;
  const result = await rateLimit(key, limit, windowSeconds);

  if (!result.allowed) {
    return NextResponse.json(
      {
        error: "Too many requests",
        message: "Rate limit exceeded. Please try again later.",
        retryAfter: windowSeconds,
      },
      {
        status: 429,
        headers: {
          "Retry-After": String(windowSeconds),
          "X-RateLimit-Limit": String(limit),
          "X-RateLimit-Remaining": "0",
          "X-RateLimit-Reset": String(result.reset),
        },
      },
    );
  }

  // ---------------------------------------------------------------------------
  // Markdown for Agents — content negotiation (Accept: text/markdown)
  // HTML remains the default for browsers.
  // @see https://developers.cloudflare.com/fundamentals/reference/markdown-for-agents/
  // ---------------------------------------------------------------------------
  if (
    request.method === "GET" ||
    request.method === "HEAD"
  ) {
    const accept = request.headers.get("accept");
    if (
      prefersMarkdown(accept) &&
      isMarkdownNegotiablePath(path)
    ) {
      const rewriteUrl = request.nextUrl.clone();
      rewriteUrl.pathname = "/.well-known/markdown";
      rewriteUrl.searchParams.set("path", path);

      const requestHeaders = new Headers(request.headers);
      requestHeaders.set("x-markdown-path", path);

      const response = NextResponse.rewrite(rewriteUrl, {
        request: { headers: requestHeaders },
      });
      response.headers.set("Vary", "Accept");
      return applyRateLimitHeaders(
        response,
        limit,
        result.remaining,
        result.reset,
      );
    }
  }

  const response = NextResponse.next();
  // Help caches distinguish HTML vs future negotiated variants
  if (isMarkdownNegotiablePath(path)) {
    const vary = response.headers.get("Vary");
    if (!vary) {
      response.headers.set("Vary", "Accept");
    } else if (!/\bAccept\b/i.test(vary)) {
      response.headers.set("Vary", `${vary}, Accept`);
    }
  }

  return applyRateLimitHeaders(
    response,
    limit,
    result.remaining,
    result.reset,
  );
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
};
