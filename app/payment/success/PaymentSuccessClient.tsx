"use client";

import Link from "next/link";
import { ArrowRight, Check, Clock3, ExternalLink } from "lucide-react";
import { useEffect, useState } from "react";

type BookingState = "checking" | "active" | "expired" | "checkout_failed" | "unavailable";

export default function PaymentSuccessClient({ bookingId }: { bookingId: string | null }) {
  const [state, setState] = useState<BookingState>(bookingId ? "checking" : "unavailable");
  const [projectName, setProjectName] = useState("");
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    if (!bookingId) return;
    let stopped = false;
    let attempts = 0;
    let timeout: ReturnType<typeof setTimeout> | undefined;

    async function pollStatus() {
      attempts += 1;
      try {
        const response = await fetch(`/api/featured-projects/bookings/${bookingId}`, {
          cache: "no-store",
        });
        if (response.ok) {
          const result = (await response.json()) as { status?: string; projectName?: string };
          if (result.status === "active") {
            if (!stopped) {
              setProjectName(result.projectName || "Your project");
              setState("active");
            }
            return;
          }
          if (result.status === "expired" || result.status === "checkout_failed") {
            if (!stopped) setState(result.status);
            return;
          }
        }
      } catch {
        // Keep checking briefly; Dodo's return can arrive before the webhook.
      }

      if (stopped) return;
      if (attempts >= 15) {
        setState("checking");
        return;
      }
      timeout = setTimeout(pollStatus, 2000);
    }

    void pollStatus();
    return () => {
      stopped = true;
      if (timeout) clearTimeout(timeout);
    };
  }, [bookingId, retry]);

  const isActive = state === "active";
  const isTerminal = state === "expired" || state === "checkout_failed" || state === "unavailable";

  return (
    <main className="flex min-h-[70vh] items-center justify-center bg-[#0E0F10] px-5 py-16 text-[#E5E5E5]">
      <section className="w-full max-w-lg rounded-xl border border-[#3a3a3a] bg-[#111213] p-6 text-center sm:p-9">
        <div className="mx-auto flex size-12 items-center justify-center rounded-full border border-[#404040] bg-[#18191a] text-neutral-200">
          {isActive ? <Check className="size-5" aria-hidden /> : <Clock3 className="size-5" aria-hidden />}
        </div>

        <h1 className="mt-5 text-2xl font-semibold tracking-tight text-white">
          {isActive
            ? "Your project is live"
            : isTerminal
              ? "Checkout needs attention"
              : "Confirming your payment"}
        </h1>

        <p className="mx-auto mt-3 max-w-sm text-sm leading-relaxed text-neutral-400">
          {isActive
            ? `${projectName} is now featured on the Ossium landing page for 30 days.`
            : state === "expired"
              ? "This checkout expired before payment was confirmed. You can return to the landing page and choose an available slot again."
              : state === "checkout_failed"
                ? "We couldn’t create your checkout. No placement was activated. Please return to the landing page and try again."
                : state === "unavailable"
                  ? "We couldn’t find this booking. Return to the landing page to choose a featured slot."
                  : "Dodo has returned you to Ossium. We’re waiting for its signed payment confirmation before activating your listing."}
        </p>

        {!isTerminal && !isActive ? (
          <p className="mt-4 text-xs text-neutral-600">
            This page checks for confirmation automatically. It can take a short moment.
          </p>
        ) : null}

        {state === "checking" ? (
          <button
            type="button"
            onClick={() => setRetry((value) => value + 1)}
            className="mt-6 inline-flex items-center gap-2 rounded-full border border-[#3a3a3a] px-4 py-2 text-xs font-medium text-neutral-300 transition-colors hover:bg-white/5 hover:text-white"
          >
            Check payment status
            <ExternalLink className="size-3" aria-hidden />
          </button>
        ) : null}

        <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
          <Link
            href="/"
            className="inline-flex items-center gap-2 rounded-full bg-[#E5E5E5] px-4 py-2 text-xs font-semibold text-black transition-colors hover:bg-white"
          >
            Back to Ossium
            <ArrowRight className="size-3.5" aria-hidden />
          </Link>
        </div>
      </section>
    </main>
  );
}
