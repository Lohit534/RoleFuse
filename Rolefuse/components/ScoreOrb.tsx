"use client";

import React from "react";

interface ScoreOrbProps {
  score: number;
  showPercent?: boolean;
  size?: "sm" | "md" | "lg";
  className?: string;
}

function getScorePalette(score: number) {
  if (score >= 75) {
    return {
      mesh: "radial-gradient(circle at 28% 24%, #ffffff 0%, #ecfdf5 28%, #d1fae5 65%, #a7f3d0 100%)",
      accentSpot: "radial-gradient(circle at 76% 76%, rgba(186, 230, 253, 0.7) 0%, transparent 62%)",
      ring: "border-emerald-200/90",
      text: "text-emerald-800",
      glow: "0 4px 14px -4px rgba(16, 185, 129, 0.22)",
    };
  }
  if (score >= 50) {
    return {
      mesh: "radial-gradient(circle at 28% 24%, #ffffff 0%, #fffbeb 28%, #fef3c7 65%, #fde68a 100%)",
      accentSpot: "radial-gradient(circle at 76% 76%, rgba(254, 215, 170, 0.75) 0%, transparent 62%)",
      ring: "border-amber-200/90",
      text: "text-amber-800",
      glow: "0 4px 14px -4px rgba(245, 158, 11, 0.22)",
    };
  }
  return {
    mesh: "radial-gradient(circle at 28% 24%, #ffffff 0%, #fff1f2 28%, #ffe4e6 65%, #fecdd3 100%)",
    accentSpot: "radial-gradient(circle at 76% 76%, rgba(251, 207, 232, 0.75) 0%, transparent 62%)",
    ring: "border-rose-200/90",
    text: "text-rose-800",
    glow: "0 4px 14px -4px rgba(244, 63, 94, 0.2)",
  };
}

const SIZE_CLASSES: Record<NonNullable<ScoreOrbProps["size"]>, string> = {
  sm: "h-11 w-11 text-xs sm:text-sm",
  md: "h-13 w-13 text-sm sm:text-base",
  lg: "h-16 w-16 text-lg",
};

export default function ScoreOrb({
  score,
  showPercent = false,
  size = "sm",
  className = "",
}: ScoreOrbProps) {
  const palette = getScorePalette(score);

  return (
    <div
      className={`relative rounded-full overflow-hidden border flex items-center justify-center shrink-0 select-none ${palette.ring} ${SIZE_CLASSES[size]} ${className}`}
      style={{
        background: palette.mesh,
        boxShadow: palette.glow,
      }}
    >
      {/* Secondary soft pastel mesh highlight */}
      <div
        className="absolute inset-0 rounded-full pointer-events-none"
        style={{ background: palette.accentSpot }}
      />
      {/* Subtle top-left glass specular sheen */}
      <div
        className="absolute inset-0 rounded-full pointer-events-none"
        style={{
          background:
            "radial-gradient(circle at 30% 22%, rgba(255,255,255,0.8) 0%, rgba(255,255,255,0.18) 44%, transparent 70%)",
        }}
      />
      <span className={`relative z-10 font-black tracking-tight tabular-nums ${palette.text}`}>
        {score}
        {showPercent ? "%" : ""}
      </span>
    </div>
  );
}
