import { createHmac, timingSafeEqual } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { and, eq, gt, inArray, ne, or, sql } from "drizzle-orm";
import { FEATURED_PROJECT_TIERS, isFeaturedProjectTier } from "@/lib/featured-project-pricing";
import { db } from "@/lib/db";
import { featuredProjectBooking } from "@/lib/db/schema";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const LISTING_DURATION_MS = 30 * 24 * 60 * 60 * 1000;
const MAX_TIMESTAMP_SKEW_SECONDS = 5 * 60;

type DodoPaymentEvent = {
  type?: string;
  data?: {
    payment_id?: string;
    checkout_session_id?: string | null;
    metadata?: Record<string, unknown> | null;
    product_cart?: Array<{ product_id?: string; quantity?: number }> | null;
    status?: string | null;
  };
};

function isValidDodoSignature(
  rawBody: string,
  webhookId: string,
  timestamp: string,
  signatureHeader: string,
  secret: string,
): boolean {
  const timestampSeconds = Number(timestamp);
  if (!Number.isFinite(timestampSeconds)) return false;
  if (Math.abs(Date.now() / 1000 - timestampSeconds) > MAX_TIMESTAMP_SKEW_SECONDS) return false;

  const encodedSecret = secret.startsWith("whsec_") ? secret.slice("whsec_".length) : secret;
  const secretBytes = Buffer.from(encodedSecret, "base64");
  if (secretBytes.length === 0) return false;

  const expected = createHmac("sha256", secretBytes)
    .update(`${webhookId}.${timestamp}.${rawBody}`)
    .digest();
  const signatures = signatureHeader
    .split(" ")
    .map((value) => value.trim())
    .filter((value) => value.startsWith("v1,"))
    .map((value) => Buffer.from(value.slice(3), "base64"));

  return signatures.some(
    (provided) => provided.length === expected.length && timingSafeEqual(provided, expected),
  );
}

export async function POST(request: NextRequest) {
  const secret = process.env.DODO_PAYMENTS_WEBHOOK_KEY?.trim();
  const webhookId = request.headers.get("webhook-id") || "";
  const timestamp = request.headers.get("webhook-timestamp") || "";
  const signature = request.headers.get("webhook-signature") || "";
  if (!secret || !webhookId || !timestamp || !signature) {
    return NextResponse.json({ error: "Missing webhook signature." }, { status: 401 });
  }

  const rawBody = await request.text();
  if (!isValidDodoSignature(rawBody, webhookId, timestamp, signature, secret)) {
    return NextResponse.json({ error: "Invalid webhook signature." }, { status: 401 });
  }

  let event: DodoPaymentEvent;
  try {
    event = JSON.parse(rawBody) as DodoPaymentEvent;
  } catch {
    return NextResponse.json({ error: "Invalid webhook payload." }, { status: 400 });
  }

  if (
    event.type !== "payment.succeeded" &&
    event.type !== "payment.processing" &&
    event.type !== "payment.failed" &&
    event.type !== "payment.cancelled"
  ) {
    return NextResponse.json({ received: true });
  }

  const bookingId = event.data?.metadata?.booking_id;
  const featuredTier = event.data?.metadata?.featured_tier;
  const paymentId = event.data?.payment_id;
  const checkoutSessionId = event.data?.checkout_session_id;
  if (
    typeof bookingId !== "string" ||
    (event.type === "payment.succeeded" && typeof paymentId !== "string")
  ) {
    return NextResponse.json({ received: true });
  }

  try {
    const [booking] = await db
      .select({
        id: featuredProjectBooking.id,
        status: featuredProjectBooking.status,
        tier: featuredProjectBooking.tier,
        dodoCheckoutSessionId: featuredProjectBooking.dodoCheckoutSessionId,
      })
      .from(featuredProjectBooking)
      .where(eq(featuredProjectBooking.id, bookingId))
      .limit(1);

    if (!booking) return NextResponse.json({ received: true });
    if (!isFeaturedProjectTier(booking.tier) || featuredTier !== booking.tier) {
      console.error("[dodo-webhook] Payment tier does not match booking", bookingId);
      return NextResponse.json({ error: "Payment does not match booking." }, { status: 400 });
    }
    const tierConfig = FEATURED_PROJECT_TIERS[booking.tier];
    const productId =
      process.env.DODO_PAYMENTS_ENVIRONMENT === "test_mode"
        ? process.env[tierConfig.testProductIdEnv]?.trim()
        : process.env[tierConfig.productIdEnv]?.trim() || tierConfig.productId;
    const cart = event.data?.product_cart;
    const cartMatches =
      !!productId &&
      Array.isArray(cart) &&
      cart.length === 1 &&
      cart[0]?.product_id === productId &&
      cart[0]?.quantity === 1;
    if ((event.type === "payment.succeeded" && !cartMatches) || (Array.isArray(cart) && !cartMatches)) {
      console.error("[dodo-webhook] Payment product does not match booking", bookingId);
      return NextResponse.json({ error: "Payment product does not match booking." }, { status: 400 });
    }
    if (
      booking.dodoCheckoutSessionId &&
      checkoutSessionId && checkoutSessionId !== booking.dodoCheckoutSessionId
    ) {
      console.error("[dodo-webhook] Checkout session does not match booking", bookingId);
      return NextResponse.json({ error: "Checkout session does not match booking." }, { status: 400 });
    }

    const now = new Date();
    await db.transaction(async (tx) => {
      await tx.execute(
        sql`select pg_advisory_xact_lock(hashtext(${`featured-project:${booking.tier}`})::bigint)`,
      );

      const [currentBooking] = await tx
        .select({ status: featuredProjectBooking.status, slotKey: featuredProjectBooking.slotKey })
        .from(featuredProjectBooking)
        .where(eq(featuredProjectBooking.id, bookingId))
        .limit(1);
      if (!currentBooking) return;

      if (event.type === "payment.failed" || event.type === "payment.cancelled") {
        if (["checkout_pending", "payment_processing"].includes(currentBooking.status)) {
          await tx
            .update(featuredProjectBooking)
            .set({ status: "checkout_failed", updatedAt: now, expiresAt: now })
            .where(
              and(
                eq(featuredProjectBooking.id, bookingId),
                inArray(featuredProjectBooking.status, ["checkout_pending", "payment_processing"]),
              ),
            );
        }
        return;
      }

      if (!["checkout_pending", "payment_processing"].includes(currentBooking.status)) return;

      const reserved = await tx
        .select({ id: featuredProjectBooking.id, slotKey: featuredProjectBooking.slotKey })
        .from(featuredProjectBooking)
        .where(
          and(
            eq(featuredProjectBooking.tier, booking.tier),
            or(
              eq(featuredProjectBooking.status, "payment_processing"),
              and(
                inArray(featuredProjectBooking.status, ["checkout_pending", "active"]),
                gt(featuredProjectBooking.expiresAt, now),
              ),
            ),
            ne(featuredProjectBooking.id, bookingId),
          ),
        );
      const usedSlots = new Set(reserved.map((row) => row.slotKey));
      const slotKey = usedSlots.has(currentBooking.slotKey)
        ? tierConfig.slotKeys.find((key) => !usedSlots.has(key))
        : currentBooking.slotKey;
      if (!slotKey) throw new Error("No available slot remains for the paid booking.");

      if (event.type === "payment.processing") {
        if (currentBooking.status === "checkout_pending") {
          await tx
            .update(featuredProjectBooking)
            .set({ status: "payment_processing", slotKey, updatedAt: now })
            .where(
              and(
                eq(featuredProjectBooking.id, bookingId),
                eq(featuredProjectBooking.status, "checkout_pending"),
              ),
            );
        }
        return;
      }

      await tx
        .update(featuredProjectBooking)
        .set({
          status: "active",
          slotKey,
          dodoPaymentId: paymentId,
          updatedAt: now,
          expiresAt: new Date(now.getTime() + LISTING_DURATION_MS),
        })
        .where(
          and(
            eq(featuredProjectBooking.id, bookingId),
            inArray(featuredProjectBooking.status, ["checkout_pending", "payment_processing"]),
          ),
        );
    });

    return NextResponse.json({ received: true });
  } catch (error) {
    console.error("[dodo-webhook] Failed to activate featured project", error instanceof Error ? error.message : "unknown error");
    return NextResponse.json({ error: "Unable to process payment event." }, { status: 500 });
  }
}
