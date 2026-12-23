"use client";

import React from "react";

interface ScoreOrbProps {
  score: number;
  showPercent?: boolean;
  size?: "sm" | "md" | "lg";
  className?: string;
}

export function getScoreRingColors(score: number) {
  if (score >= 80) {
    return { ring: "#16A34A", track: "#DCFCE7", text: "#0F172A", pct: "#64748B" };
  }
  if (score >= 65) {
    return { ring: "#0D9488", track: "#CCFBF1", text: "#0F172A", pct: "#64748B" };
  }
  if (score >= 45) {
    return { ring: "#D97706", track: "#FEF3C7", text: "#0F172A", pct: "#64748B" };
  }
  return { ring: "#E11D48", track: "#FFE4E6", text: "#0F172A", pct: "#64748B" };
}

const SIZE_MAP: Record<
  NonNullable<ScoreOrbProps["size"]>,
  { px: number; stroke: number; numCls: string; pctCls: string }
> = {
  sm: { px: 48, stroke: 4.5, numCls: "text-xs sm:text-sm font-extrabold", pctCls: "text-[9px] font-semibold" },
  md: { px: 60, stroke: 5.5, numCls: "text-base sm:text-lg font-extrabold", pctCls: "text-[10px] font-semibold" },
  lg: { px: 76, stroke: 6.5, numCls: "text-xl font-extrabold", pctCls: "text-xs font-semibold" },
};

export default function ScoreOrb({
  score,
  showPercent = false,
  size = "sm",
  className = "",
}: ScoreOrbProps) {
  const clamped = Math.max(0, Math.min(100, Math.round(score || 0)));
  const { ring, track, text, pct } = getScoreRingColors(clamped);
  const { px, stroke, numCls, pctCls } = SIZE_MAP[size];
  const r = (px - stroke * 2) / 2;
  const circ = 2 * Math.PI * r;
  const offset = circ - (clamped / 100) * circ;

  return (
    <div
      className={`relative inline-flex items-center justify-center shrink-0 select-none ${className}`}
      style={{ width: px, height: px }}
    >
      <svg width={px} height={px} className="-rotate-90 absolute inset-0">
        <circle
          cx={px / 2}
          cy={px / 2}
          r={r}
          fill="none"
          stroke={track}
          strokeWidth={stroke}
        />
        <circle
          cx={px / 2}
          cy={px / 2}
          r={r}
          fill="none"
          stroke={ring}
          strokeWidth={stroke}
          strokeDasharray={circ}
          strokeDashoffset={offset}
          strokeLinecap="butt"
          className="transition-[stroke,stroke-dashoffset] duration-500 ease-out"
        />
      </svg>
      <div className="relative z-10 flex items-baseline justify-center tabular-nums leading-none">
        <span className={numCls} style={{ color: text }}>
          {clamped}
        </span>
        {showPercent && (
          <span className={`${pctCls} ml-0.5`} style={{ color: pct }}>
            %
          </span>
        )}
      </div>
    </div>
  );
}
