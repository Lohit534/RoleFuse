"use client";

import React from "react";

const FLAKES = [
  { left: "6%", top: "-8px", size: 4, dur: "6.5s", delay: "0s" },
  { left: "14%", top: "-12px", size: 3, dur: "8s", delay: "1.2s" },
  { left: "23%", top: "-6px", size: 5, dur: "7.2s", delay: "2.4s" },
  { left: "34%", top: "-10px", size: 3, dur: "6.8s", delay: "0.7s" },
  { left: "46%", top: "-8px", size: 4, dur: "7.8s", delay: "3.1s" },
  { left: "58%", top: "-12px", size: 3, dur: "6.2s", delay: "1.6s" },
  { left: "69%", top: "-6px", size: 5, dur: "8.4s", delay: "0.4s" },
  { left: "79%", top: "-10px", size: 3, dur: "7.1s", delay: "2.1s" },
  { left: "88%", top: "-8px", size: 4, dur: "6.6s", delay: "1.0s" },
  { left: "95%", top: "-10px", size: 3, dur: "7.5s", delay: "2.9s" },
];

const SPARKLES = [
  { left: "10%", top: "24%", size: 10, dur: "2.6s", delay: "0.2s" },
  { left: "28%", top: "68%", size: 8, dur: "3.1s", delay: "1.1s" },
  { left: "49%", top: "20%", size: 9, dur: "2.4s", delay: "0.6s" },
  { left: "63%", top: "74%", size: 11, dur: "3.4s", delay: "1.8s" },
  { left: "82%", top: "22%", size: 9, dur: "2.9s", delay: "0.9s" },
  { left: "92%", top: "64%", size: 8, dur: "2.5s", delay: "1.5s" },
];

export default function WinterEffectsLayer({
  variant = "dark",
}: {
  variant?: "dark" | "light";
}) {
  const flakeColor =
    variant === "dark" ? "bg-sky-100/80 shadow-[0_0_6px_rgba(186,230,253,0.8)]" : "bg-white/90 shadow-[0_0_5px_rgba(255,255,255,0.9)]";
  const sparkleColor =
    variant === "dark" ? "text-lime-200/85" : "text-teal-700/60";

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 overflow-hidden select-none"
    >
      {/* Subtle drifting snow particles */}
      {FLAKES.map((f, idx) => (
        <span
          key={`flake-${idx}`}
          className={`winter-flake absolute rounded-full ${flakeColor}`}
          style={
            {
              left: f.left,
              top: f.top,
              width: `${f.size}px`,
              height: `${f.size}px`,
              "--dur": f.dur,
              "--delay": f.delay,
            } as React.CSSProperties
          }
        />
      ))}

      {/* Twinkling 4-point winter star sparkles */}
      {SPARKLES.map((s, idx) => (
        <svg
          key={`sparkle-${idx}`}
          viewBox="0 0 24 24"
          fill="currentColor"
          className={`winter-sparkle absolute ${sparkleColor}`}
          style={
            {
              left: s.left,
              top: s.top,
              width: `${s.size}px`,
              height: `${s.size}px`,
              "--dur": s.dur,
              "--delay": s.delay,
            } as React.CSSProperties
          }
        >
          <path d="M12 1L14.5 9.5L23 12L14.5 14.5L12 23L9.5 14.5L1 12L9.5 9.5L12 1Z" />
        </svg>
      ))}
    </div>
  );
}
