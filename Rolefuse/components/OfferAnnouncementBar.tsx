"use client";

import React, { useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { X } from "lucide-react";
import { formatCompactCountdown } from "@/lib/offer";
import { useOffer } from "@/components/useOffer";
import WinterEffectsLayer from "@/components/WinterEffectsLayer";
import { supabase } from "@/lib/supabase/client";

export default function OfferAnnouncementBar() {
  const pathname = usePathname();
  const router = useRouter();
  const { mounted, status, msLeft, offer } = useOffer();
  const [dismissed, setDismissed] = useState(false);
  const [isLoggedIn, setIsLoggedIn] = useState(false);

  const isPricingPage = pathname === "/pricing" || pathname === "/dashboard/pricing";
  const storageKey = `rolefuse_offer_dismissed_${offer.id}`;

  useEffect(() => {
    supabase.auth.getSession().then(({ data }: any) => {
      setIsLoggedIn(Boolean(data?.session?.user));
    }).catch(() => {});
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event: any, session: any) => {
      setIsLoggedIn(Boolean(session?.user));
    });
    return () => subscription.unsubscribe();
  }, []);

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

  const handleClaimRedirect = async () => {
    let authed = isLoggedIn;
    if (!authed) {
      try {
        const { data } = await supabase.auth.getSession();
        authed = Boolean(data?.session?.user);
      } catch {}
    }
    router.push(authed ? "/dashboard/pricing" : "/pricing");
  };

  if (!mounted || isPricingPage || (status !== "active" && status !== "upcoming") || dismissed) {
    return null;
  }

  const isActive = status === "active";

  return (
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
              ? "Winter Sale Live: Log in Dec 25 – Jan 1 to claim 1 Month Pro Max Free (authorized users only)"
              : "Winter Sale starts on Dec 25 — 1 Month Pro Max Free for authorized users (Dec 25 – Jan 1)"}
          </span>
          <span className="text-slate-400 hidden sm:inline">|</span>
          <span className="text-slate-600 font-medium text-xs tabular-nums">
            {isActive ? `Ends in ${formatCompactCountdown(msLeft)}` : `Starts in ${formatCompactCountdown(msLeft)}`}
          </span>

          {isActive ? (
            <button
              type="button"
              onClick={handleClaimRedirect}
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
  );
}
