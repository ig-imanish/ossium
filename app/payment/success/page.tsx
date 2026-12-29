import PaymentSuccessClient from "./PaymentSuccessClient";

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export default async function PaymentSuccessPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  const params = await searchParams;
  const rawBookingId = params.booking_id;
  const bookingId = typeof rawBookingId === "string" ? rawBookingId : null;

  return <PaymentSuccessClient bookingId={bookingId} />;
}
