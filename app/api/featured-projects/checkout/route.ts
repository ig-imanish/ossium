import { NextRequest, NextResponse } from "next/server";
import { and, eq, gt, inArray, or, sql } from "drizzle-orm";
import { nanoid } from "nanoid";
import { APP_URL } from "@/lib/constants";
import { FEATURED_PROJECT_TIERS, isFeaturedProjectTier } from "@/lib/featured-project-pricing";
import { db } from "@/lib/db";
import { featuredProjectBooking } from "@/lib/db/schema";
import { getClientIp, rateLimiters } from "@/lib/rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const BOOKING_HOLD_MS = 20 * 60 * 1000;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

type CheckoutBody = {
  tier?: unknown;
  projectName?: unknown;
  category?: unknown;
  projectUrl?: unknown;
  description?: unknown;
  contactName?: unknown;
  contactEmail?: unknown;
};

class BookingError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

async function markCheckoutFailed(bookingId: string): Promise<void> {
  await db
    .update(featuredProjectBooking)
    .set({ status: "checkout_failed", expiresAt: new Date(), updatedAt: new Date() })
    .where(
      and(
        eq(featuredProjectBooking.id, bookingId),
        eq(featuredProjectBooking.status, "checkout_pending"),
      ),
    );
}

function cleanText(value: unknown, maxLength: number): string {
  if (typeof value !== "string") return "";
  return value.replace(/[\u0000-\u001f\u007f]/g, "").trim().slice(0, maxLength);
}

function parsePublicHttpsUrl(raw: string): URL {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new BookingError("Enter a valid project URL.", 400);
  }

  if (
    url.protocol !== "https:" ||
    !url.hostname ||
    url.username ||
    url.password ||
    url.hostname === "localhost" ||
    url.hostname.endsWith(".local") ||
    url.hostname.endsWith(".internal")
  ) {
    throw new BookingError("Use a public HTTPS project URL.", 400);
  }

  return url;
}

function parseGitHubRepository(raw: string): { owner: string; repo: string } {
  const url = parsePublicHttpsUrl(raw);
  if (url.hostname.toLowerCase() !== "github.com") {
    throw new BookingError("Open-source slots require a public GitHub repository URL.", 400);
  }

  const parts = url.pathname.split("/").filter(Boolean);
  if (parts.length !== 2) {
    throw new BookingError("Use a GitHub URL in owner/repository format.", 400);
  }

  const owner = parts[0];
  const repo = parts[1].replace(/\.git$/i, "");
  if (!/^[a-zA-Z0-9-]{1,39}$/.test(owner) || !/^[a-zA-Z0-9_.-]{1,100}$/.test(repo)) {
    throw new BookingError("That GitHub repository URL is not valid.", 400);
  }

  return { owner, repo };
}

async function verifyOpenSourceRepository(owner: string, repo: string) {
  const token = process.env.GITHUB_TOKEN?.split(",")[0]?.trim();
  const response = await fetch(`https://api.github.com/repos/${owner}/${repo}`, {
    headers: {
      Accept: "application/vnd.github+json",
      "User-Agent": "Ossium Featured Projects",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    cache: "no-store",
  });

  if (response.status === 404) {
    throw new BookingError("We couldn’t find that public GitHub repository.", 400);
  }
  if (!response.ok) {
    throw new BookingError("We couldn’t verify the repository right now. Please try again.", 503);
  }

  const data = (await response.json()) as {
    full_name?: string;
    html_url?: string;
    private?: boolean;
    archived?: boolean;
    disabled?: boolean;
    owner?: { avatar_url?: string };
    license?: { spdx_id?: string | null } | null;
  };

  const licenseId = data.license?.spdx_id?.toUpperCase();
  if (data.private || data.disabled || !licenseId || licenseId === "NOASSERTION") {
    throw new BookingError(
      "Open-source slots are for public GitHub repositories with a recognized open-source license.",
      400,
    );
  }
  if (data.archived) {
    throw new BookingError("Archived repositories can’t be featured in an OSS slot.", 400);
  }

  return {
    projectUrl: data.html_url || `https://github.com/${owner}/${repo}`,
    logoUrl: data.owner?.avatar_url || null,
  };
}

function getDodoProductId(tier: string, environment: string | undefined): string {
  const config = FEATURED_PROJECT_TIERS[tier as keyof typeof FEATURED_PROJECT_TIERS];
  if (environment === "test_mode") {
    return process.env[config.testProductIdEnv]?.trim() || "";
  }
  return process.env[config.productIdEnv]?.trim() || config.productId;
}

function getDodoApiBaseUrl(): string {
  const environment = process.env.DODO_PAYMENTS_ENVIRONMENT;
  if (environment === "test_mode") return "https://test.dodopayments.com";
  if (environment === "live_mode") return "https://live.dodopayments.com";
  throw new BookingError("Dodo Payments mode is not configured.", 503);
}

async function verifyDodoProduct(
  apiBaseUrl: string,
  apiKey: string,
  productId: string,
  expectedAmount: number,
): Promise<void> {
  const response = await fetch(`${apiBaseUrl}/products/${encodeURIComponent(productId)}`, {
    headers: { Authorization: `Bearer ${apiKey}` },
    cache: "no-store",
  });
  if (!response.ok) {
    console.error("[featured-project-checkout] Dodo product lookup failed", response.status);
    throw new BookingError("This checkout product is unavailable in the configured Dodo mode.", 503);
  }

  const product = (await response.json()) as {
    is_recurring?: boolean;
    currency?: string;
    price?: number | { type?: string; currency?: string; price?: number };
    price_detail?: { type?: string; currency?: string; price?: number };
  };
  const structuredPrice =
    typeof product.price === "object" && product.price !== null
      ? product.price
      : product.price_detail;
  const amount = structuredPrice?.price ?? (typeof product.price === "number" ? product.price : undefined);
  const currency = (structuredPrice?.currency ?? product.currency)?.toUpperCase();
  const priceType = structuredPrice?.type;

  if (
    product.is_recurring !== false ||
    (priceType && priceType !== "one_time_price") ||
    amount !== expectedAmount ||
    currency !== "USD"
  ) {
    throw new BookingError(
      "This slot’s Dodo product must be a one-time USD product with the displayed price.",
      503,
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const rateCheck = await rateLimiters.strict.check(getClientIp(request));
    if (!rateCheck.success) {
      return NextResponse.json(
        { error: "Too many booking attempts. Please try again shortly." },
        { status: 429 },
      );
    }

    const body = (await request.json().catch(() => null)) as CheckoutBody | null;
    if (!body || typeof body !== "object" || typeof body.tier !== "string" || !isFeaturedProjectTier(body.tier)) {
      return NextResponse.json({ error: "Choose a valid featured slot." }, { status: 400 });
    }

    const tier = body.tier;
    const tierConfig = FEATURED_PROJECT_TIERS[tier];
    const productName = cleanText(body.projectName, 80);
    const category = cleanText(body.category, 48);
    const projectUrlRaw = cleanText(body.projectUrl, 500);
    const description = cleanText(body.description, 180);
    const contactName = cleanText(body.contactName, 100);
    const contactEmail = cleanText(body.contactEmail, 254).toLowerCase();

    if (productName.length < 2 || category.length < 2 || description.length < 20 || contactName.length < 2) {
      return NextResponse.json(
        { error: "Complete each field. The project description must be at least 20 characters." },
        { status: 400 },
      );
    }
    if (!EMAIL_PATTERN.test(contactEmail)) {
      return NextResponse.json({ error: "Enter a valid contact email." }, { status: 400 });
    }

    const dodoApiKey = process.env.DODO_PAYMENTS_API_KEY?.trim();
    const dodoProductId = getDodoProductId(tier, process.env.DODO_PAYMENTS_ENVIRONMENT);
    if (!dodoApiKey || !dodoProductId || !process.env.DODO_PAYMENTS_WEBHOOK_KEY?.trim()) {
      return NextResponse.json(
        { error: "Checkout is not configured for this slot yet. Please contact Ossium." },
        { status: 503 },
      );
    }
    const dodoApiBaseUrl = getDodoApiBaseUrl();
    await verifyDodoProduct(dodoApiBaseUrl, dodoApiKey, dodoProductId, tierConfig.amount);

    let normalizedProjectUrl: string;
    let logoUrl: string | null = null;
    const finalDescription = description;

    if (tierConfig.source === "open-source") {
      const repo = parseGitHubRepository(projectUrlRaw);
      const verifiedRepo = await verifyOpenSourceRepository(repo.owner, repo.repo);
      normalizedProjectUrl = verifiedRepo.projectUrl;
      logoUrl = verifiedRepo.logoUrl;
    } else {
      normalizedProjectUrl = parsePublicHttpsUrl(projectUrlRaw).toString();
    }

    const bookingId = nanoid(18);
    const now = new Date();
    const holdExpiresAt = new Date(now.getTime() + BOOKING_HOLD_MS);

    const booking = await db.transaction(async (tx) => {
      await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${`featured-project:${tier}`})::bigint)`);

      const reserved = await tx
        .select({ slotKey: featuredProjectBooking.slotKey })
        .from(featuredProjectBooking)
        .where(
          and(
            eq(featuredProjectBooking.tier, tier),
            or(
              eq(featuredProjectBooking.status, "payment_processing"),
              and(
                inArray(featuredProjectBooking.status, ["checkout_pending", "active"]),
                gt(featuredProjectBooking.expiresAt, now),
              ),
            ),
          ),
        );
      const usedSlots = new Set(reserved.map((row) => row.slotKey));
      const slotKey = tierConfig.slotKeys.find((key) => !usedSlots.has(key));
      if (!slotKey) throw new BookingError("All slots in this row are currently booked. Please choose another row.", 409);

      const [created] = await tx
        .insert(featuredProjectBooking)
        .values({
          id: bookingId,
          source: tierConfig.source,
          tier,
          slotKey,
          status: "checkout_pending",
          projectName: productName,
          category,
          projectUrl: normalizedProjectUrl,
          description: finalDescription,
          logoUrl,
          contactName,
          contactEmail,
          amount: tierConfig.amount,
          currency: "USD",
          createdAt: now,
          updatedAt: now,
          expiresAt: holdExpiresAt,
        })
        .returning({ id: featuredProjectBooking.id, slotKey: featuredProjectBooking.slotKey });

      return created;
    });

    try {
      const configuredReturnUrl = process.env.DODO_PAYMENTS_RETURN_URL?.trim() || `${APP_URL}/payment/success`;
      const returnUrl = new URL(configuredReturnUrl);
      returnUrl.searchParams.set("booking_id", booking.id);

      const response = await fetch(`${dodoApiBaseUrl}/checkouts`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${dodoApiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          product_cart: [{ product_id: dodoProductId, quantity: 1 }],
          customer: { email: contactEmail, name: contactName },
          metadata: { booking_id: booking.id, featured_tier: tier },
          return_url: returnUrl.toString(),
          session_expires_in_minutes: 15,
        }),
        cache: "no-store",
      });

      if (!response.ok) {
        await markCheckoutFailed(booking.id);
        console.error("[featured-project-checkout] Dodo rejected session creation", response.status);
        return NextResponse.json(
          { error: "We couldn’t open checkout. Please try again or contact Ossium." },
          { status: 502 },
        );
      }

      const checkout = (await response.json()) as { session_id?: string; checkout_url?: string | null };
      const checkoutUrl = checkout.checkout_url ? new URL(checkout.checkout_url) : null;
      if (
        !checkout.session_id ||
        !checkoutUrl ||
        checkoutUrl.protocol !== "https:" ||
        !checkoutUrl.hostname.endsWith(".dodopayments.com")
      ) {
        await markCheckoutFailed(booking.id);
        console.error("[featured-project-checkout] Dodo returned an invalid checkout response");
        return NextResponse.json(
          { error: "We couldn’t open checkout. Please try again or contact Ossium." },
          { status: 502 },
        );
      }

      await db
        .update(featuredProjectBooking)
        .set({ dodoCheckoutSessionId: checkout.session_id, updatedAt: new Date() })
        .where(eq(featuredProjectBooking.id, booking.id));

      return NextResponse.json({ checkoutUrl: checkoutUrl.toString(), bookingId: booking.id });
    } catch (error) {
      await markCheckoutFailed(booking.id);
      throw error;
    }
  } catch (error) {
    if (error instanceof BookingError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error("[featured-project-checkout] Failed to create checkout", error instanceof Error ? error.message : "unknown error");
    return NextResponse.json({ error: "Unable to start checkout right now. Please try again." }, { status: 500 });
  }
}
