"use client";

import React from "react";
import { formatCountdownParts } from "@/lib/offer";
import { useOffer } from "@/components/useOffer";

interface OfferCountdownProps {
  variant?: "dark" | "light";
  compact?: boolean;
  className?: string;
}

export default function OfferCountdown({
  variant = "dark",
  compact = false,
  className = "",
}: OfferCountdownProps) {
  const { mounted, status, msLeft } = useOffer();

  if (!mounted || status !== "active") {
    return null;
  }

  const { days, hours, minutes, seconds } = formatCountdownParts(msLeft);

  if (compact) {
    return (
      <span className={`font-mono text-xs font-semibold tabular-nums ${className}`}>
        {days}d {hours}h {minutes}m {seconds}s
      </span>
    );
  }

  const units = [
    { label: "Days", value: days },
    { label: "Hours", value: hours },
    { label: "Mins", value: minutes },
    { label: "Secs", value: seconds },
  ];

  const boxClass =
    variant === "dark"
      ? "bg-teal-950/60 border border-white/20 text-white"
      : "bg-teal-50 border border-teal-200 text-teal-900";

  const labelClass =
    variant === "dark" ? "text-teal-100/80" : "text-teal-700";

  return (
    <div
      className={`inline-flex items-center gap-1.5 sm:gap-2 ${className}`}
      aria-label={`Offer ends in ${days} days ${hours} hours ${minutes} minutes ${seconds} seconds`}
    >
      {units.map((u, idx) => (
        <React.Fragment key={u.label}>
          {idx > 0 && (
            <span
              className={`font-bold text-xs ${
                variant === "dark" ? "text-teal-200/80" : "text-teal-600"
              }`}
            >
              :
            </span>
          )}
          <div
            className={`min-w-[44px] px-2 py-1 rounded-lg text-center ${boxClass}`}
          >
            <div className="font-mono text-sm font-bold leading-tight tabular-nums">
              {u.value}
            </div>
            <div className={`text-[9px] uppercase tracking-wider font-medium ${labelClass}`}>
              {u.label}
            </div>
          </div>
        </React.Fragment>
      ))}
    </div>
  );
}
