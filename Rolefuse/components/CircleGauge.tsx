"use client";

import React, { useState, useEffect } from "react";

export function scoreColor(n: number) {
  if (n >= 80) {
    return {
      ring: "#16A34A",
      track: "#DCFCE7",
      bg: "rgba(22,163,74,0.08)",
      text: "#0F172A",
      border: "rgba(22,163,74,0.2)",
    };
  }
  if (n >= 65) {
    return {
      ring: "#0D9488",
      track: "#CCFBF1",
      bg: "rgba(13,148,136,0.08)",
      text: "#0F172A",
      border: "rgba(13,148,136,0.2)",
    };
  }
  if (n >= 45) {
    return {
      ring: "#D97706",
      track: "#FEF3C7",
      bg: "rgba(217,119,6,0.08)",
      text: "#0F172A",
      border: "rgba(217,119,6,0.2)",
    };
  }
  return {
    ring: "#E11D48",
    track: "#FFE4E6",
    bg: "rgba(225,29,72,0.08)",
    text: "#0F172A",
    border: "rgba(225,29,72,0.2)",
  };
}

interface CircleGaugeProps {
  value: number;
  label: string;
  size?: number;
  showPercent?: boolean;
}

export default function CircleGauge({
  value,
  label,
  size = 100,
  showPercent = true,
}: CircleGaugeProps) {
  const [displayValue, setDisplayValue] = useState(0);

  useEffect(() => {
    let start = 0;
    const end = Math.max(0, Math.min(100, Math.round(value || 0)));
    if (end === 0) {
      setDisplayValue(0);
      return;
    }
    const duration = 700;
    const increment = end / (duration / 16);
    const timer = setInterval(() => {
      start += increment;
      if (start >= end) {
        setDisplayValue(end);
        clearInterval(timer);
      } else {
        setDisplayValue(Math.floor(start));
      }
    }, 16);
    return () => clearInterval(timer);
  }, [value]);

  const { ring, track, text } = scoreColor(value);
  const strokeWidth = size < 85 ? 7 : 9;
  const r = (size - strokeWidth * 2) / 2;
  const circ = 2 * Math.PI * r;
  const offset = circ - (displayValue / 100) * circ;

  return (
    <div className="flex flex-col items-center gap-2 select-none">
      <div
        className="relative flex items-center justify-center"
        style={{ width: size, height: size }}
      >
        <svg width={size} height={size} className="-rotate-90 absolute inset-0">
          <circle
            cx={size / 2}
            cy={size / 2}
            r={r}
            fill="none"
            stroke={track}
            strokeWidth={strokeWidth}
          />
          <circle
            cx={size / 2}
            cy={size / 2}
            r={r}
            fill="none"
            stroke={ring}
            strokeWidth={strokeWidth}
            strokeDasharray={circ}
            strokeDashoffset={offset}
            strokeLinecap="butt"
            className="transition-[stroke,stroke-dashoffset] duration-200 ease-out"
          />
        </svg>
        <div className="relative flex items-baseline justify-center tabular-nums leading-none">
          <span
            className={`${size < 85 ? "text-xl" : "text-2xl"} font-extrabold tracking-tight`}
            style={{ color: text }}
          >
            {displayValue}
          </span>
          {showPercent && (
            <span
              className={`${size < 85 ? "text-[11px]" : "text-xs"} font-semibold text-slate-500 ml-0.5`}
            >
              %
            </span>
          )}
        </div>
      </div>
      <span className="text-[10px] text-slate-500 font-bold uppercase tracking-wider">
        {label}
      </span>
    </div>
  );
}
