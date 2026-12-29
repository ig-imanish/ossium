import { NextRequest, NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { featuredProjectBooking } from "@/lib/db/schema";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Context = { params: Promise<{ id: string }> };

export async function GET(_request: NextRequest, context: Context) {
  const { id } = await context.params;
  if (!/^[A-Za-z0-9_-]{18}$/.test(id)) {
    return NextResponse.json({ error: "Booking not found." }, { status: 404 });
  }

  try {
    const [booking] = await db
      .select({
        status: featuredProjectBooking.status,
        projectName: featuredProjectBooking.projectName,
        expiresAt: featuredProjectBooking.expiresAt,
      })
      .from(featuredProjectBooking)
      .where(eq(featuredProjectBooking.id, id))
      .limit(1);

    if (!booking) return NextResponse.json({ error: "Booking not found." }, { status: 404 });

    const status =
      (booking.status === "active" || booking.status === "checkout_pending") &&
      booking.expiresAt.getTime() <= Date.now()
        ? "expired"
        : booking.status;

    return NextResponse.json({
      status,
      projectName: booking.projectName,
      expiresAt: booking.expiresAt.toISOString(),
    });
  } catch (error) {
    console.error("[featured-project-booking-status] Failed to read booking", error instanceof Error ? error.message : "unknown error");
    return NextResponse.json({ error: "Unable to check payment status." }, { status: 500 });
  }
}
