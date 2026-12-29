"use client";

import { ArrowUpRight, X } from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import { createPortal } from "react-dom";
import type { FeaturedProjectTier } from "@/lib/featured-project-pricing";

type Props = {
  tier: FeaturedProjectTier;
  source: "open-source" | "closed-source";
  price: string;
  row: string;
};

export default function FeaturedProjectBooking({ tier, source, price, row }: Props) {
  const [isOpen, setIsOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !isSubmitting) setIsOpen(false);
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, isSubmitting]);

  useEffect(() => {
    if (!isOpen) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, [isOpen]);

  async function startCheckout(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isSubmitting) return;
    setIsSubmitting(true);
    setError("");

    const formData = new FormData(event.currentTarget);
    const payload = {
      tier,
      projectName: formData.get("projectName"),
      category: formData.get("category"),
      projectUrl: formData.get("projectUrl"),
      description: formData.get("description"),
      contactName: formData.get("contactName"),
      contactEmail: formData.get("contactEmail"),
    };

    try {
      const response = await fetch("/api/featured-projects/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const result = (await response.json().catch(() => ({}))) as {
        checkoutUrl?: string;
        error?: string;
      };

      if (!response.ok || !result.checkoutUrl) {
        setError(result.error || "Unable to open checkout. Please try again.");
        setIsSubmitting(false);
        return;
      }

      window.location.assign(result.checkoutUrl);
    } catch {
      setError("Unable to reach checkout. Check your connection and try again.");
      setIsSubmitting(false);
    }
  }

  return (
    <>
      <button
        type="button"
        onClick={() => {
          setError("");
          setIsOpen(true);
        }}
        className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#E5E5E5] transition-colors hover:text-white focus:outline-none focus-visible:rounded-sm focus-visible:ring-2 focus-visible:ring-white/40"
      >
        Book this slot
        <ArrowUpRight className="size-3.5" aria-hidden />
      </button>

      {isOpen ? createPortal(
        <div
          className="fixed inset-0 z-[9999] flex items-center justify-center overflow-y-auto bg-black/90 p-4"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget && !isSubmitting) setIsOpen(false);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="featured-project-booking-title"
            className="my-auto max-h-[calc(100dvh-2rem)] w-full max-w-lg overflow-y-auto rounded-xl border border-[#3a3a3a] bg-[#111213] p-5 shadow-2xl sm:p-7"
          >
            <div className="mb-6 flex items-start justify-between gap-4">
              <div>
                <p className="font-mono text-[10px] uppercase tracking-[0.15em] text-neutral-500">
                  {source === "open-source" ? "Open-source project" : "Closed-source project"}
                  {` · ${row}`}
                </p>
                <h2 id="featured-project-booking-title" className="mt-2 text-xl font-semibold tracking-tight text-white">
                  Book a featured slot
                </h2>
                <p className="mt-1.5 text-sm text-neutral-400">
                  {price} one-time for a 30-day landing page placement.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                disabled={isSubmitting}
                aria-label="Close booking form"
                className="rounded-md p-1.5 text-neutral-500 transition-colors hover:bg-white/5 hover:text-white disabled:opacity-40"
              >
                <X className="size-4" aria-hidden />
              </button>
            </div>

            <form onSubmit={startCheckout} className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <label className="block text-xs font-medium text-neutral-300">
                  Project name
                  <input
                    name="projectName"
                    required
                    minLength={2}
                    maxLength={80}
                    autoComplete="organization"
                    className="mt-1.5 h-10 w-full rounded-md border border-[#383838] bg-[#0b0c0d] px-3 text-sm text-white outline-none transition-colors placeholder:text-neutral-600 focus:border-neutral-500"
                    placeholder="Your project"
                  />
                </label>
                <label className="block text-xs font-medium text-neutral-300">
                  Category
                  <input
                    name="category"
                    required
                    minLength={2}
                    maxLength={48}
                    className="mt-1.5 h-10 w-full rounded-md border border-[#383838] bg-[#0b0c0d] px-3 text-sm text-white outline-none transition-colors placeholder:text-neutral-600 focus:border-neutral-500"
                    placeholder="Developer tools"
                  />
                </label>
              </div>

              <label className="block text-xs font-medium text-neutral-300">
                {source === "open-source" ? "Public GitHub repository" : "Project website"}
                <input
                  name="projectUrl"
                  type="url"
                  required
                  maxLength={500}
                  className="mt-1.5 h-10 w-full rounded-md border border-[#383838] bg-[#0b0c0d] px-3 text-sm text-white outline-none transition-colors placeholder:text-neutral-600 focus:border-neutral-500"
                  placeholder={source === "open-source" ? "https://github.com/owner/repository" : "https://your-project.com"}
                />
                {source === "open-source" ? (
                  <span className="mt-1 block text-[11px] font-normal text-neutral-500">
                    We verify that the repository is public and has an open-source license.
                  </span>
                ) : null}
              </label>

              <label className="block text-xs font-medium text-neutral-300">
                Short description
                <textarea
                  name="description"
                  required
                  minLength={20}
                  maxLength={180}
                  rows={3}
                  className="mt-1.5 w-full resize-y rounded-md border border-[#383838] bg-[#0b0c0d] px-3 py-2.5 text-sm leading-relaxed text-white outline-none transition-colors placeholder:text-neutral-600 focus:border-neutral-500"
                  placeholder="What does your project help people do?"
                />
              </label>

              <div className="grid gap-4 sm:grid-cols-2">
                <label className="block text-xs font-medium text-neutral-300">
                  Contact name
                  <input
                    name="contactName"
                    required
                    minLength={2}
                    maxLength={100}
                    autoComplete="name"
                    className="mt-1.5 h-10 w-full rounded-md border border-[#383838] bg-[#0b0c0d] px-3 text-sm text-white outline-none transition-colors placeholder:text-neutral-600 focus:border-neutral-500"
                    placeholder="Your name"
                  />
                </label>
                <label className="block text-xs font-medium text-neutral-300">
                  Contact email
                  <input
                    name="contactEmail"
                    type="email"
                    required
                    maxLength={254}
                    autoComplete="email"
                    className="mt-1.5 h-10 w-full rounded-md border border-[#383838] bg-[#0b0c0d] px-3 text-sm text-white outline-none transition-colors placeholder:text-neutral-600 focus:border-neutral-500"
                    placeholder="you@example.com"
                  />
                </label>
              </div>

              {error ? (
                <p role="alert" className="rounded-md border border-red-900/50 bg-red-950/30 px-3 py-2 text-xs text-red-300">
                  {error}
                </p>
              ) : null}

              <button
                type="submit"
                disabled={isSubmitting}
                className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-md bg-[#E5E5E5] px-4 text-sm font-semibold text-black transition-colors hover:bg-white disabled:cursor-wait disabled:opacity-60"
              >
                {isSubmitting ? "Opening secure checkout…" : `Continue to pay ${price}`}
                {!isSubmitting ? <ArrowUpRight className="size-4" aria-hidden /> : null}
              </button>
            </form>
          </div>
        </div>,
        document.body,
      ) : null}
    </>
  );
}
