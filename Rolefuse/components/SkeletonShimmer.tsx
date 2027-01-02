"use client";

import React, { CSSProperties, ReactNode } from "react";
import { motion } from "motion/react";

/**
 * RoleFuse - Shimmer Loaders
 * - History, Pricing, AI Coach, and Cover Letter use clean stacked rectangle shimmers.
 * - All remaining pages use a centered RoleFuse logo shimmer with no loading text.
 */

const SHIMMER_GRADIENT =
  "linear-gradient(90deg, rgba(241, 245, 249, 0.9) 0%, rgba(226, 232, 240, 0.85) 35%, rgba(248, 250, 252, 1) 50%, rgba(226, 232, 240, 0.85) 65%, rgba(241, 245, 249, 0.9) 100%)";

const LOGO_SHIMMER_SWEEP =
  "linear-gradient(110deg, rgba(15, 23, 42, 0.55) 20%, rgba(15, 23, 42, 0.22) 50%, rgba(15, 23, 42, 0.55) 80%)";

const shimmerAnimate = { backgroundPosition: ["200% 0", "-200% 0"] };

export const Bone = ({
  width = "100%",
  height = 16,
  borderRadius = 8,
  duration = 1.6,
  className = "",
  style,
}: {
  width?: number | string;
  height?: number | string;
  borderRadius?: number | string;
  duration?: number;
  className?: string;
  style?: CSSProperties;
}) => (
  <motion.div
    animate={shimmerAnimate}
    transition={{ duration, ease: "linear", repeat: Infinity }}
    className={className}
    style={{
      width,
      height,
      borderRadius,
      background: SHIMMER_GRADIENT,
      backgroundSize: "200% 100%",
      flexShrink: 0,
      ...style,
    }}
  />
);

export const Shimmer = ({
  duration = 1.6,
  borderRadius = "12px",
  style,
  className = "",
  children,
}: {
  duration?: number;
  borderRadius?: string;
  style?: CSSProperties;
  className?: string;
  children: ReactNode;
}) => (
  <motion.div
    animate={shimmerAnimate}
    transition={{ duration, ease: "linear", repeat: Infinity }}
    className={className}
    style={{
      borderRadius,
      background: SHIMMER_GRADIENT,
      backgroundSize: "200% 100%",
      overflow: "hidden",
      ...style,
    }}
  >
    <div style={{ visibility: "hidden" }}>{children}</div>
  </motion.div>
);

function ShimmerRowCard() {
  return (
    <Bone
      width="100%"
      height={112}
      borderRadius={16}
      className="border border-slate-200/70"
    />
  );
}

export function ShimmerPageLoader({
  fullScreen = false,
  count = 4,
}: {
  label?: string;
  fullScreen?: boolean;
  count?: number;
}) {
  return (
    <div
      role="status"
      aria-live="polite"
      aria-label="Loading"
      className={`${
        fullScreen ? "min-h-screen" : "min-h-[68vh]"
      } w-full flex items-center justify-center px-4 sm:px-6 py-10 select-none`}
    >
      <div className="w-full max-w-3xl mx-auto space-y-4">
        {Array.from({ length: count }).map((_, idx) => (
          <ShimmerRowCard key={idx} />
        ))}
      </div>
    </div>
  );
}

export function ShimmerSectionLoader({ count = 3 }: { count?: number }) {
  return (
    <div
      role="status"
      aria-live="polite"
      aria-label="Loading"
      className="w-full max-w-3xl mx-auto space-y-4 py-4 select-none"
    >
      {Array.from({ length: Math.max(1, Math.min(count, 4)) }).map((_, idx) => (
        <ShimmerRowCard key={idx} />
      ))}
    </div>
  );
}

export function LogoShimmerLoader({
  fullScreen = false,
  compact = false,
}: {
  fullScreen?: boolean;
  compact?: boolean;
}) {
  return (
    <div
      role="status"
      aria-live="polite"
      aria-label="Loading"
      className={`${
        compact
          ? "py-16 w-full"
          : fullScreen
            ? "fixed inset-0 z-50 bg-[#F8FAFB]"
            : "min-h-[68vh] w-full"
      } flex items-center justify-center select-none`}
    >
      <motion.div
        animate={{ opacity: [0.65, 1, 0.65], scale: [0.97, 1.03, 0.97], backgroundPosition: ["200% 0", "-200% 0"] }}
        transition={{
          opacity: { duration: 1.6, ease: "easeInOut", repeat: Infinity },
          scale: { duration: 1.6, ease: "easeInOut", repeat: Infinity },
          backgroundPosition: { duration: 1.5, ease: "linear", repeat: Infinity },
        }}
        className="h-10 w-10"
        style={{
          background: LOGO_SHIMMER_SWEEP,
          backgroundSize: "200% 100%",
          WebkitMaskImage: "url(/logo.svg)",
          maskImage: "url(/logo.svg)",
          WebkitMaskRepeat: "no-repeat",
          maskRepeat: "no-repeat",
          WebkitMaskPosition: "center",
          maskPosition: "center",
          WebkitMaskSize: "contain",
          maskSize: "contain",
        }}
      />
    </div>
  );
}

export function NavbarSkeleton() {
  return null;
}

/* ── Rectangle Shimmer Pages (History, Pricing, AI Coach, Cover Letter) ── */
export function HistoryListSkeleton({ count = 3 }: { count?: number }) {
  return <ShimmerSectionLoader count={count} />;
}

export function HistorySkeleton() {
  return <ShimmerPageLoader />;
}

export function PricingSkeleton() {
  return (
    <div
      className="w-full max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-14"
      role="status"
      aria-live="polite"
      aria-label="Loading pricing plans"
    >
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6 items-stretch">
        {[0, 1, 2].map((i) => (
          <div
            key={i}
            className="h-[460px] sm:h-[520px] rounded-2xl border border-slate-200 bg-white p-6 flex flex-col gap-5"
          >
            <Bone width="45%" height={20} borderRadius={6} />
            <Bone width="85%" height={14} borderRadius={6} />
            <div className="pt-2 flex items-baseline gap-2">
              <Bone width="38%" height={36} borderRadius={8} />
              <Bone width="24%" height={14} borderRadius={6} />
            </div>
            <Bone width="100%" height={42} borderRadius={10} />
            <div className="pt-2 flex flex-col gap-3 flex-1">
              <Bone width="92%" height={14} borderRadius={6} />
              <Bone width="80%" height={14} borderRadius={6} />
              <Bone width="88%" height={14} borderRadius={6} />
              <Bone width="74%" height={14} borderRadius={6} />
              <Bone width="84%" height={14} borderRadius={6} />
              <Bone width="68%" height={14} borderRadius={6} />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function MockInterviewSkeleton() {
  return <ShimmerPageLoader />;
}

export function CoverLetterSkeleton() {
  return <ShimmerPageLoader />;
}

/* ── Logo Shimmer Pages (All Remaining) ── */
export function DashboardSkeleton() {
  return <LogoShimmerLoader />;
}

export function ResumesGridSkeleton({ count: _count = 3 }: { count?: number }) {
  return <LogoShimmerLoader compact />;
}

export function ResumesSkeleton() {
  return <LogoShimmerLoader />;
}

export function JobTrackerSkeleton() {
  return <LogoShimmerLoader />;
}

export function BillingSkeleton() {
  return <LogoShimmerLoader />;
}

export function AdminUsersSkeleton({ count: _count = 3 }: { count?: number }) {
  return <LogoShimmerLoader compact />;
}

export function AdminTicketsSkeleton({ count: _count = 3 }: { count?: number }) {
  return <LogoShimmerLoader compact />;
}

export function AdminSkeleton() {
  return <LogoShimmerLoader />;
}

export function AuthSkeleton() {
  return <LogoShimmerLoader fullScreen />;
}

export function LinkedInOptimizerSkeleton() {
  return <LogoShimmerLoader />;
}

export function ProductsSkeleton() {
  return <LogoShimmerLoader />;
}

export function AtsResumeSkeleton() {
  return <LogoShimmerLoader />;
}

export function ResourcesSkeleton() {
  return <LogoShimmerLoader />;
}

export function LandingSkeleton() {
  return <LogoShimmerLoader fullScreen />;
}

export function PageMotionLoader(_props: {
  title?: string;
  subtitle?: string;
}) {
  return <LogoShimmerLoader />;
}

export default function SkeletonShimmer(_props: {
  shimmerDuration?: number;
  loadDelay?: number;
}) {
  return <LogoShimmerLoader />;
}
