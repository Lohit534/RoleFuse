import React from "react";

interface LogoProps {
  compact?: boolean;
  className?: string;
}

/**
 * Shared RoleFuse brand logo using the existing /logo.svg asset.
 * Expanded: icon + "RoleFuse" wordmark (height 28px, aligned with nav items).
 * Collapsed: compact square icon mark only.
 */
export default function Logo({ compact = false, className = "" }: LogoProps) {
  return (
    <span className={`inline-flex items-center gap-2 select-none ${className}`}>
      <img
        src="/logo.svg"
        alt="RoleFuse"
        className="h-5 w-5 object-contain shrink-0"
      />
      {!compact && (
        <span className="font-bold text-[18px] leading-none tracking-[-0.02em] text-slate-900">
          RoleFuse
        </span>
      )}
    </span>
  );
}
