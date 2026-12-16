"use client";

import React, { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { CheckCircle2, X } from "lucide-react";
import { formatCompactCountdown } from "@/lib/offer";
import { useOffer } from "@/components/useOffer";
import WinterEffectsLayer from "@/components/WinterEffectsLayer";

export default function OfferAnnouncementBar() {
  const pathname = usePathname();
  const { mounted, status, msLeft, offer } = useOffer();
  const [dismissed, setDismissed] = useState(false);
  const [claimedOpen, setClaimedOpen] = useState(false);

  const isPricingPage = pathname === "/pricing" || pathname === "/dashboard/pricing";
  const storageKey = `rolefuse_offer_dismissed_${offer.id}`;

  useEffect(() => {
    if (!mounted) return;
    try {
      const val = localStorage.getItem(storageKey);
      setDismissed(val === "true");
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

  if (!mounted || isPricingPage || (status !== "active" && status !== "upcoming") || dismissed) {
    return null;
  }

  const isActive = status === "active";

  return (
    <>
      <div
        role="region"
        aria-label={offer.title}
        className="relative overflow-hidden w-full bg-gradient-to-r from-indigo-100 via-teal-100 to-amber-100 text-slate-900 border-b border-slate-200/80 px-4 py-2 text-xs sm:text-sm"
      >
        <WinterEffectsLayer variant="light" />
        <div className="relative z-10 max-w-7xl mx-auto flex items-center justify-between gap-3">
          <div className="flex-1 flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-center">
            <span className="font-semibold tracking-tight text-slate-900">
              {isActive
                ? "Winter Sale Live: Sign up Dec 25 – Jan 1 for 1 Month Pro Max Free"
                : "Winter Sale starts on Dec 25 — 1 Month Pro Max Free (Dec 25 – Jan 1)"}
            </span>
            <span className="text-slate-400 hidden sm:inline">|</span>
            <span className="text-slate-600 font-medium text-xs tabular-nums">
              {isActive ? `Ends in ${formatCompactCountdown(msLeft)}` : `Starts in ${formatCompactCountdown(msLeft)}`}
            </span>

            {isActive ? (
              <button
                type="button"
                onClick={() => setClaimedOpen(true)}
                className="inline-flex items-center justify-center px-3.5 py-1 rounded-lg bg-slate-950 hover:bg-slate-800 text-white text-xs font-semibold transition-colors shadow-2xs cursor-pointer"
              >
                Claim
              </button>
            ) : (
              <button
                type="button"
                disabled
                title="Claim opens on December 25"
                className="inline-flex items-center justify-center px-3.5 py-1 rounded-lg bg-slate-900/20 text-slate-600 text-xs font-semibold cursor-not-allowed"
              >
                Claim
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={handleDismiss}
            aria-label="Dismiss announcement"
            className="p-1 rounded-md text-slate-500 hover:text-slate-900 hover:bg-black/5 transition-colors cursor-pointer shrink-0"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* In-Website Claim Confirmation Modal */}
      {claimedOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-2xl max-w-md w-full p-6 shadow-2xl space-y-4 text-center animate-in fade-in zoom-in-95 duration-150">
            <div className="h-12 w-12 rounded-2xl bg-teal-50 border border-teal-200 text-[#087F6E] flex items-center justify-center mx-auto">
              <CheckCircle2 className="h-6 w-6" />
            </div>
            <div className="space-y-1.5">
              <h3 className="text-base font-bold text-slate-900">
                Thank you for claiming benefits!
              </h3>
              <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                You will get your 1 Month Pro Max credits within 24 hrs.
              </p>
            </div>
            <div className="flex items-center justify-between pt-2 border-t border-slate-100 text-xs">
              <a
                href="mailto:contact@rolefuse.in"
                className="text-[#087F6E] hover:underline font-medium"
              >
                Contact us
              </a>
              <button
                type="button"
                onClick={() => setClaimedOpen(false)}
                className="px-4 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white font-semibold cursor-pointer transition-colors"
              >
                Got it
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
