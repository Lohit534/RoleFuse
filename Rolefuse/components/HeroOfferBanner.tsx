"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { useOffer } from "@/components/useOffer";
import OfferCountdown from "@/components/OfferCountdown";

export interface BannerSlide {
  id: string;
  eyebrow: string;
  title: string;
  subtitle: string;
  primaryLabel: string;
  primaryHref?: string;
  onPrimaryClick?: () => void;
  secondaryLabel?: string;
  secondaryHref?: string;
  onSecondaryClick?: () => void;
  showOfferCountdown?: boolean;
  theme?: "lightEditorial" | "warmStreak" | "cobaltMesh" | "emeraldOcean";
  highlights?: string[];
}

const SLIDE_THEMES: Record<NonNullable<BannerSlide["theme"]>, string> = {
  lightEditorial:
    "bg-white text-slate-900 border border-slate-200",
  warmStreak:
    "bg-[#1A130D] text-white bg-[linear-gradient(125deg,_#D97706_0%,_#7C2D12_24%,_#0F172A_48%,_#115E59_74%,_#0D9488_100%)]",
  cobaltMesh:
    "bg-[#0B2942] text-white bg-[radial-gradient(ellipse_at_left,_rgba(14,165,233,0.8)_0%,_transparent_52%),radial-gradient(ellipse_at_right,_rgba(45,212,191,0.75)_0%,_transparent_55%),linear-gradient(135deg,_#0F172A_0%,_#0369A1_50%,_#0D9488_100%)]",
  emeraldOcean:
    "bg-[#064E3B] text-white bg-[radial-gradient(ellipse_at_top_left,_rgba(20,184,166,0.85)_0%,_transparent_55%),radial-gradient(ellipse_at_bottom_right,_rgba(56,189,248,0.75)_0%,_transparent_55%),linear-gradient(135deg,_#042F2E_0%,_#0F766E_55%,_#0284C7_100%)]",
};

interface HeroOfferBannerProps {
  slides?: BannerSlide[];
  onOptimizeFocus?: () => void;
  onOpenTemplates?: () => void;
  pricingHref?: string;
}

export default function HeroOfferBanner({
  slides: customSlides,
  onOptimizeFocus,
  onOpenTemplates,
  pricingHref = "/dashboard/pricing",
}: HeroOfferBannerProps) {
  const { mounted, status, offer } = useOffer();
  const [activeIdx, setActiveIdx] = useState(0);
  const [paused, setPaused] = useState(false);

  const slides = useMemo<BannerSlide[]>(() => {
    const base: BannerSlide[] = customSlides || [
      {
        id: "ats-optimize",
        eyebrow: "ATS Resume Workspace",
        title: "Tailor your resume to pass every ATS filter",
        subtitle:
          "Compare your resume against any job description, surface missing technical keywords, and export clean PDF or DOCX.",
        primaryLabel: "Optimize Resume",
        onPrimaryClick: onOptimizeFocus,
        primaryHref: onOptimizeFocus ? undefined : "/dashboard",
        secondaryLabel: "Browse Templates",
        onSecondaryClick: onOpenTemplates,
        secondaryHref: onOpenTemplates ? undefined : "/ats-resume",
        theme: "lightEditorial",
        highlights: [
          "Exact technical keyword matching",
          "Action-verb bullet rewrites",
          "Single-column ATS PDF & DOCX",
          "Real-time compatibility score",
        ],
      },
      {
        id: "resume-builder",
        eyebrow: "Single-Column ATS Format",
        title: "Build recruiter-ready resumes in minutes",
        subtitle:
          "Structured typography, clickable links, and clean section hierarchy built for Workday, Greenhouse, and Lever.",
        primaryLabel: "Open Resume Builder",
        primaryHref: "/resume-builder",
        secondaryLabel: "View Saved Resumes",
        secondaryHref: "/dashboard/resumes",
        theme: "warmStreak",
      },
      {
        id: "career-tools",
        eyebrow: "Complete Job Search",
        title: "Track applications and craft tailored cover letters",
        subtitle:
          "Keep every application organized across stages and generate role-aligned cover letters in one workspace.",
        primaryLabel: "Open Job Tracker",
        primaryHref: "/dashboard/job-tracker",
        secondaryLabel: "Cover Letter Studio",
        secondaryHref: "/dashboard/cover-letter",
        theme: "cobaltMesh",
      },
    ];

    if (mounted && status === "active") {
      const offerSlide: BannerSlide = {
        id: `offer-${offer.id}`,
        eyebrow: offer.title,
        title: `Save ${offer.discountPercent}% on Premium Pro & Pro Max`,
        subtitle:
          "Limited-time New Year pricing on all paid plans. Upgrade before the timer runs out.",
        primaryLabel: `Claim ${offer.discountPercent}% Off`,
        primaryHref: pricingHref,
        secondaryLabel: "Compare Plans",
        secondaryHref: pricingHref,
        showOfferCountdown: true,
        theme: "emeraldOcean",
      };
      return [offerSlide, ...base];
    }

    return base;
  }, [
    customSlides,
    mounted,
    status,
    offer.id,
    offer.title,
    offer.discountPercent,
    pricingHref,
    onOptimizeFocus,
    onOpenTemplates,
  ]);

  const safeIdx = activeIdx >= slides.length ? 0 : activeIdx;
  const current = slides[safeIdx];

  const goTo = (next: number) => {
    setActiveIdx((next + slides.length) % slides.length);
  };

  const offsetPercent = safeIdx === 0 ? "0%" : `-${safeIdx * 100}%`;

  return (
    <div
      className="w-full"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
    >
      {/* Hero Banner Carousel: horizontal scroll-type sliding track */}
      <div className="relative w-full rounded-2xl overflow-hidden border border-slate-200">
        <div
          className="flex transition-transform duration-500 ease-[cubic-bezier(0.22,0.8,0.24,1)]"
          style={{ transform: `translateX(${offsetPercent})` }}
        >
          {slides.map((slide) => {
            const activeTheme = slide.theme || "cobaltMesh";
            const isLight = activeTheme === "lightEditorial";
            const themeClass = SLIDE_THEMES[activeTheme];

            return (
              <div
                key={slide.id}
                className={`relative flex-none w-full min-h-[232px] px-6 py-8 sm:px-10 flex flex-col items-center justify-center text-center overflow-hidden ${themeClass}`}
              >
                {isLight ? (
                  <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden hidden md:block">
                    <div className="absolute -right-8 -top-10 h-32 w-32 rounded-full bg-gradient-to-br from-amber-300/70 to-orange-400/50 blur-[1px]" />
                    <div className="absolute right-20 top-10 h-36 w-36 rounded-full bg-gradient-to-br from-teal-400/75 via-emerald-300/60 to-cyan-200/70" />
                    <div className="absolute -right-6 bottom-6 h-24 w-24 rounded-full bg-gradient-to-br from-sky-400/70 to-teal-500/60" />
                    <div className="absolute right-12 -bottom-10 h-28 w-28 rounded-full bg-gradient-to-tr from-teal-700/70 to-emerald-400/60" />
                  </div>
                ) : (
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 opacity-[0.07]"
                    style={{
                      backgroundImage:
                        "url(\"data:image/svg+xml,%3Csvg viewBox='0 0 200 200' xmlns='http://www.w3.org/2000/svg'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.85' numOctaves='3' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)'/%3E%3C/svg%3E\")",
                    }}
                  />
                )}

                {isLight && slide.highlights && slide.highlights.length > 0 && (
                  <div className="hidden lg:flex flex-col items-start gap-1.5 absolute left-8 top-1/2 -translate-y-1/2 text-left text-xs text-slate-500 font-medium z-10">
                    {slide.highlights.map((h) => (
                      <span key={h}>{h}</span>
                    ))}
                  </div>
                )}

                <div className="relative z-10 max-w-xl mx-auto flex flex-col items-center gap-3">
                  <span
                    className={`text-[11px] font-semibold uppercase tracking-widest ${
                      isLight ? "text-teal-700" : "text-teal-100"
                    }`}
                  >
                    {slide.eyebrow}
                  </span>

                  <h2
                    className={`text-xl sm:text-2xl font-bold tracking-tight leading-snug ${
                      isLight ? "text-slate-900" : "text-white"
                    }`}
                  >
                    {slide.title}
                  </h2>

                  <p
                    className={`text-xs sm:text-sm max-w-lg leading-relaxed ${
                      isLight ? "text-slate-600" : "text-white/90"
                    }`}
                  >
                    {slide.subtitle}
                  </p>

                  {slide.showOfferCountdown && (
                    <div className="pt-0.5">
                      <OfferCountdown variant="dark" />
                    </div>
                  )}

                  <div className="flex flex-wrap items-center justify-center gap-4 pt-2">
                    {slide.onPrimaryClick ? (
                      <button
                        type="button"
                        onClick={slide.onPrimaryClick}
                        className={`inline-flex items-center gap-1.5 rounded-full px-5 py-2 text-xs sm:text-sm font-semibold transition-all focus-visible:outline-none focus-visible:ring-2 cursor-pointer ${
                          isLight
                            ? "bg-gradient-to-r from-teal-700 via-teal-600 to-teal-500 hover:from-teal-800 hover:to-teal-600 text-white focus-visible:ring-teal-500"
                            : "bg-white text-slate-900 hover:bg-teal-50 focus-visible:ring-white"
                        }`}
                      >
                        <span>{slide.primaryLabel}</span>
                        <ArrowRight className="h-3.5 w-3.5" />
                      </button>
                    ) : slide.primaryHref ? (
                      <Link
                        href={slide.primaryHref}
                        className={`inline-flex items-center gap-1.5 rounded-full px-5 py-2 text-xs sm:text-sm font-semibold transition-all focus-visible:outline-none focus-visible:ring-2 ${
                          isLight
                            ? "bg-gradient-to-r from-teal-700 via-teal-600 to-teal-500 hover:from-teal-800 hover:to-teal-600 text-white focus-visible:ring-teal-500"
                            : "bg-white text-slate-900 hover:bg-teal-50 focus-visible:ring-white"
                        }`}
                      >
                        <span>{slide.primaryLabel}</span>
                        <ArrowRight className="h-3.5 w-3.5" />
                      </Link>
                    ) : null}

                    {slide.secondaryLabel &&
                      (slide.onSecondaryClick ? (
                        <button
                          type="button"
                          onClick={slide.onSecondaryClick}
                          className={`text-xs sm:text-sm font-medium underline underline-offset-4 transition-colors focus-visible:outline-none focus-visible:ring-2 rounded cursor-pointer ${
                            isLight
                              ? "text-slate-700 hover:text-teal-700 focus-visible:ring-teal-500"
                              : "text-white/90 hover:text-white focus-visible:ring-white"
                          }`}
                        >
                          {slide.secondaryLabel}
                        </button>
                      ) : slide.secondaryHref ? (
                        <Link
                          href={slide.secondaryHref}
                          className={`text-xs sm:text-sm font-medium underline underline-offset-4 transition-colors focus-visible:outline-none focus-visible:ring-2 rounded ${
                            isLight
                              ? "text-slate-700 hover:text-teal-700 focus-visible:ring-teal-500"
                              : "text-white/90 hover:text-white focus-visible:ring-white"
                          }`}
                        >
                          {slide.secondaryLabel}
                        </Link>
                      ) : null)}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Zomato-style filling carousel dots */}
      {slides.length > 1 && (
        <div className="mt-3 flex items-center justify-center gap-1.5" role="tablist" aria-label="Banner slides">
          {slides.map((s, idx) => {
            const isActive = idx === safeIdx;
            return (
              <button
                key={s.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                aria-label={`Slide ${idx + 1}: ${s.eyebrow}`}
                onClick={() => goTo(idx)}
                className={`relative h-2 rounded-full overflow-hidden transition-all duration-300 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500 ${
                  isActive ? "w-8 bg-slate-200" : "w-2 bg-slate-300 hover:bg-slate-400"
                }`}
              >
                {isActive && (
                  <span
                    key={`banner-fill-${safeIdx}-${slides.length}`}
                    className={`banner-fill-bar ${paused ? "banner-fill-bar-paused" : ""}`}
                    onAnimationEnd={() => goTo(safeIdx + 1)}
                  />
                )}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
