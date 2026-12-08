"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { X } from "lucide-react";
import { formatCompactCountdown } from "@/lib/offer";
import { useOffer } from "@/components/useOffer";

export default function OfferAnnouncementBar() {
  const { mounted, status, msLeft, offer } = useOffer();
  const [dismissed, setDismissed] = useState(false);

  const storageKey = `rolefuse_offer_dismissed_${offer.id}`;

  useEffect(() => {
    if (!mounted) return;
    try {
      const val = localStorage.getItem(storageKey);
      if (val === "true") {
        setDismissed(true);
      } else {
        setDismissed(false);
      }
    } catch {
      setDismissed(false);
    }
  }, [mounted, storageKey]);

  const handleDismiss = () => {
    setDismissed(true);
    try {
      localStorage.setItem(storageKey, "true");
    } catch {
      // Ignore storage errors in restricted environments
    }
  };

  if (!mounted || status !== "active" || dismissed) {
    return null;
  }

  return (
    <div
      role="region"
      aria-label={offer.title}
      className="w-full bg-teal-700 text-white border-b border-teal-600 px-4 py-2 text-xs sm:text-sm"
    >
      <div className="max-w-7xl mx-auto flex items-center justify-between gap-3">
        <div className="flex-1 flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-center">
          <span className="font-semibold tracking-tight">
            {offer.title}: {offer.discountPercent}% OFF paid plans
          </span>
          <span className="text-teal-200 font-mono text-xs tabular-nums">
            Ends in {formatCompactCountdown(msLeft)}
          </span>
          <Link
            href="/pricing"
            className="underline underline-offset-4 font-medium text-white hover:text-teal-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500 rounded"
          >
            View plans
          </Link>
        </div>

        <button
          type="button"
          onClick={handleDismiss}
          aria-label="Dismiss announcement"
          className="p-1 rounded-md text-teal-100 hover:text-white hover:bg-teal-800 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500 cursor-pointer shrink-0"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}
