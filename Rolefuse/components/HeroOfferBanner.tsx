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
  theme?:
    | "lightEditorial"
    | "warmStreak"
    | "cobaltMesh"
    | "emeraldOcean"
    | "slateTeal"
    | "sunsetCoral"
    | "midnightTeal"
    | "forestMint";
  highlights?: string[];
}

export type BannerVariant =
  | "dashboard"
  | "products"
  | "resources"
  | "linkedin"
  | "coverLetter"
  | "resumes"
  | "aiCoach"
  | "atsResume"
  | "atsOptimizer"
  | "atsChecker"
  | "resumeBuilder"
  | "howAtsWorks"
  | "keywords"
  | "formatting"
  | "fonts"
  | "chatgptResume"
  | "tailor"
  | "convert"
  | "builders"
  | "blog";

const SLIDE_THEMES: Record<NonNullable<BannerSlide["theme"]>, string> = {
  lightEditorial:
    "bg-white text-slate-900 border border-slate-200",
  warmStreak:
    "bg-[#1A130D] text-white bg-[linear-gradient(125deg,_#D97706_0%,_#7C2D12_24%,_#0F172A_48%,_#115E59_74%,_#0D9488_100%)]",
  cobaltMesh:
    "bg-[#0B2942] text-white bg-[radial-gradient(ellipse_at_left,_rgba(14,165,233,0.8)_0%,_transparent_52%),radial-gradient(ellipse_at_right,_rgba(45,212,191,0.75)_0%,_transparent_55%),linear-gradient(135deg,_#0F172A_0%,_#0369A1_50%,_#0D9488_100%)]",
  emeraldOcean:
    "bg-[#064E3B] text-white bg-[radial-gradient(ellipse_at_top_left,_rgba(20,184,166,0.85)_0%,_transparent_55%),radial-gradient(ellipse_at_bottom_right,_rgba(56,189,248,0.75)_0%,_transparent_55%),linear-gradient(135deg,_#042F2E_0%,_#0F766E_55%,_#0284C7_100%)]",
  slateTeal:
    "bg-[#0F172A] text-white bg-[linear-gradient(125deg,_#0F172A_0%,_#1E293B_42%,_#0F766E_82%,_#14B8A6_100%)]",
  sunsetCoral:
    "bg-[#431407] text-white bg-[linear-gradient(130deg,_#7C2D12_0%,_#EA580C_40%,_#D97706_75%,_#0D9488_100%)]",
  midnightTeal:
    "bg-[#091E3A] text-white bg-[radial-gradient(ellipse_at_top_right,_rgba(20,184,166,0.55)_0%,_transparent_55%),linear-gradient(135deg,_#091E3A_0%,_#1E3A5F_55%,_#0F766E_100%)]",
  forestMint:
    "bg-[#052E16] text-white bg-[linear-gradient(130deg,_#052E16_0%,_#065F46_50%,_#0D9488_100%)]",
};

const VARIANT_SLIDES: Record<Exclude<BannerVariant, "dashboard">, BannerSlide[]> = {
  products: [
    {
      id: "prod-optimizer",
      eyebrow: "ATS Optimizer",
      title: "Match your resume to every job posting",
      subtitle: "Compare skills side-by-side against target roles and export clean PDF or DOCX.",
      primaryLabel: "Open Optimizer",
      primaryHref: "/dashboard",
      secondaryLabel: "Try ATS Checker",
      secondaryHref: "/ats-checker",
      theme: "slateTeal",
    },
    {
      id: "prod-builder",
      eyebrow: "Resume Builder",
      title: "Structured single-column templates",
      subtitle: "Clean typography and section order tested across Workday, Greenhouse, and Lever.",
      primaryLabel: "Open Builder",
      primaryHref: "/resume-builder",
      secondaryLabel: "Browse Templates",
      secondaryHref: "/ats-resume",
      theme: "warmStreak",
    },
    {
      id: "prod-linkedin",
      eyebrow: "LinkedIn & Cover Letters",
      title: "Align your profile and outreach",
      subtitle: "Refine headlines, summaries, and role-specific cover letters from one place.",
      primaryLabel: "LinkedIn Optimizer",
      primaryHref: "/dashboard/linkedin-optimizer",
      secondaryLabel: "Cover Letter Studio",
      secondaryHref: "/dashboard/cover-letter",
      theme: "cobaltMesh",
    },
    {
      id: "prod-tracker",
      eyebrow: "Job Tracker",
      title: "Keep every application organized",
      subtitle: "Track saved roles, interview stages, and tailored resume versions together.",
      primaryLabel: "Open Tracker",
      primaryHref: "/dashboard/job-tracker",
      theme: "lightEditorial",
      highlights: ["Application stages", "Role-linked resumes", "Follow-up notes", "Match history"],
    },
  ],
  resources: [
    {
      id: "res-ats",
      eyebrow: "ATS Screening",
      title: "How applicant tracking software reads resumes",
      subtitle: "Understand parsing order, section headings, and keyword scoring before applying.",
      primaryLabel: "Read Guide",
      primaryHref: "/resources/how-ats-works",
      secondaryLabel: "Keyword Guide",
      secondaryHref: "/resources/resume-keywords",
      theme: "midnightTeal",
    },
    {
      id: "res-format",
      eyebrow: "Formatting Rules",
      title: "Avoid layout mistakes that break parsers",
      subtitle: "Why tables, multi-column text boxes, and graphics drop critical experience lines.",
      primaryLabel: "Formatting Guide",
      primaryHref: "/resources/ats-formatting-mistakes",
      secondaryLabel: "Font Guide",
      secondaryHref: "/resources/best-resume-fonts",
      theme: "sunsetCoral",
    },
    {
      id: "res-tailor",
      eyebrow: "Role Tailoring",
      title: "Adjust bullets for each job description",
      subtitle: "Surface the exact technical skills and measurable outcomes hiring managers scan for.",
      primaryLabel: "Tailoring Guide",
      primaryHref: "/resources/tailor-resume",
      theme: "forestMint",
    },
  ],
  linkedin: [
    {
      id: "li-headline",
      eyebrow: "Recruiter Search",
      title: "Write a headline that ranks in boolean searches",
      subtitle: "Place your core role title, stack, and domain keywords where recruiters filter first.",
      primaryLabel: "Open Optimizer",
      primaryHref: "/dashboard",
      theme: "cobaltMesh",
    },
    {
      id: "li-about",
      eyebrow: "Profile Narrative",
      title: "Turn your About section into a clear pitch",
      subtitle: "Connect past impact, technical scope, and target roles in scannable paragraphs.",
      primaryLabel: "Saved Resumes",
      primaryHref: "/dashboard/resumes",
      theme: "slateTeal",
    },
    {
      id: "li-skills",
      eyebrow: "Skill Alignment",
      title: "Close missing skill gaps against your target JD",
      subtitle: "Compare your current profile skills directly with the requirements of open roles.",
      primaryLabel: "Cover Letter Studio",
      primaryHref: "/dashboard/cover-letter",
      theme: "warmStreak",
    },
  ],
  coverLetter: [
    {
      id: "cl-hook",
      eyebrow: "Opening Paragraph",
      title: "Lead with the role and relevant proof",
      subtitle: "Skip generic templates and tie your recent work directly to the team's priorities.",
      primaryLabel: "Open Resume Optimizer",
      primaryHref: "/dashboard",
      theme: "forestMint",
    },
    {
      id: "cl-metrics",
      eyebrow: "Role Alignment",
      title: "Mirror the job description naturally",
      subtitle: "Highlight two or three concrete outcomes backed by the metrics in your resume.",
      primaryLabel: "Track Applications",
      primaryHref: "/dashboard/job-tracker",
      theme: "midnightTeal",
    },
    {
      id: "cl-export",
      eyebrow: "Clean Export",
      title: "Download matching PDF or DOCX files",
      subtitle: "Keep formatting consistent between your tailored resume and cover letter.",
      primaryLabel: "Saved Resumes",
      primaryHref: "/dashboard/resumes",
      theme: "sunsetCoral",
    },
  ],
  resumes: [
    {
      id: "cv-layout",
      eyebrow: "ATS Layout",
      title: "Single-column structure built for parsers",
      subtitle: "Clean headings, standard dates, and zero hidden tables so every line reads accurately.",
      primaryLabel: "Optimize for a Role",
      primaryHref: "/dashboard",
      theme: "slateTeal",
    },
    {
      id: "cv-bullets",
      eyebrow: "Impact Bullets",
      title: "Keep bullet points specific and measurable",
      subtitle: "Lead with strong action verbs and pair each responsibility with a clear result.",
      primaryLabel: "Check ATS Score",
      primaryHref: "/dashboard/ats-checker",
      theme: "warmStreak",
    },
    {
      id: "cv-versions",
      eyebrow: "Version Control",
      title: "Maintain tailored copies per role",
      subtitle: "Duplicate and adapt saved resumes for different job families without losing edits.",
      primaryLabel: "Open Job Tracker",
      primaryHref: "/dashboard/job-tracker",
      theme: "cobaltMesh",
    },
  ],
  aiCoach: [
    {
      id: "ac-star",
      eyebrow: "Behavioral Prep",
      title: "Structure answers with Situation, Task, Action, Result",
      subtitle: "Practice concise 90-second stories grounded in your actual resume projects.",
      primaryLabel: "Review Saved Resumes",
      primaryHref: "/dashboard/resumes",
      theme: "midnightTeal",
    },
    {
      id: "ac-tech",
      eyebrow: "Role Questions",
      title: "Rehearse technical and system trade-offs",
      subtitle: "Prepare follow-up explanations for architecture choices, debugging, and metrics.",
      primaryLabel: "Open Job Tracker",
      primaryHref: "/dashboard/job-tracker",
      theme: "sunsetCoral",
    },
    {
      id: "ac-ready",
      eyebrow: "Interview Readiness",
      title: "Walk into every round with clear talking points",
      subtitle: "Spot weak transitions early and refine your delivery before the live call.",
      primaryLabel: "LinkedIn Optimizer",
      primaryHref: "/dashboard/linkedin-optimizer",
      theme: "forestMint",
    },
  ],
  atsResume: [
    {
      id: "ar-templates",
      eyebrow: "ATS Templates",
      title: "Recruiter-tested single-column resume formats",
      subtitle: "Clean section hierarchy that parses cleanly in Workday, Greenhouse, and Lever.",
      primaryLabel: "Open Resume Builder",
      primaryHref: "/resume-builder",
      theme: "slateTeal",
    },
    {
      id: "ar-fonts",
      eyebrow: "Typography",
      title: "Readable fonts and standard margins",
      subtitle: "Balanced spacing that looks sharp on screen and prints cleanly to PDF.",
      primaryLabel: "Font Guide",
      primaryHref: "/resources/best-resume-fonts",
      theme: "warmStreak",
    },
    {
      id: "ar-score",
      eyebrow: "Score Check",
      title: "Verify your resume against any job description",
      subtitle: "See missing skills and keyword alignment before submitting your application.",
      primaryLabel: "Check ATS Score",
      primaryHref: "/ats-checker",
      theme: "cobaltMesh",
    },
  ],
  atsOptimizer: [
    {
      id: "ao-match",
      eyebrow: "Keyword Alignment",
      title: "Tailor your resume to the target role",
      subtitle: "Identify missing skills and rewrite bullets while keeping your experience accurate.",
      primaryLabel: "Open Dashboard",
      primaryHref: "/dashboard",
      theme: "cobaltMesh",
    },
    {
      id: "ao-export",
      eyebrow: "Ready to Apply",
      title: "Export clean ATS-ready PDF and DOCX",
      subtitle: "Download formatted documents without broken columns or unreadable symbols.",
      primaryLabel: "Browse Templates",
      primaryHref: "/ats-resume",
      theme: "forestMint",
    },
  ],
  atsChecker: [
    {
      id: "ach-scan",
      eyebrow: "ATS Diagnostics",
      title: "Check formatting and keyword coverage first",
      subtitle: "Spot missing requirements, weak section headers, and parser blockers before applying.",
      primaryLabel: "Open Optimizer",
      primaryHref: "/dashboard",
      theme: "midnightTeal",
    },
    {
      id: "ach-fix",
      eyebrow: "Quick Fixes",
      title: "Turn low match scores into interview callbacks",
      subtitle: "Review actionable gaps across technical skills, tools, and role phrasing.",
      primaryLabel: "ATS Formatting Guide",
      primaryHref: "/resources/ats-formatting-mistakes",
      theme: "sunsetCoral",
    },
  ],
  resumeBuilder: [
    {
      id: "rb-build",
      eyebrow: "Clean Builder",
      title: "Build a structured resume from scratch",
      subtitle: "Edit experience, skills, and education sections with live ATS-safe formatting.",
      primaryLabel: "Open Workspace",
      primaryHref: "/dashboard/resumes",
      theme: "warmStreak",
    },
    {
      id: "rb-import",
      eyebrow: "Import & Edit",
      title: "Update an existing PDF or DOCX resume",
      subtitle: "Bring in your current draft, refine bullet points, and save multiple versions.",
      primaryLabel: "Check Templates",
      primaryHref: "/ats-resume",
      theme: "slateTeal",
    },
  ],
  howAtsWorks: [
    {
      id: "haw-1",
      eyebrow: "ATS Parsing",
      title: "How hiring systems rank and filter applications",
      subtitle: "See how recruiters search candidate databases by title, skill, and recency.",
      primaryLabel: "Test Your Resume",
      primaryHref: "/ats-checker",
      theme: "midnightTeal",
    },
    {
      id: "haw-2",
      eyebrow: "Next Step",
      title: "Pair clean structure with exact role keywords",
      subtitle: "Avoid common parsing traps and keep critical skills easy to index.",
      primaryLabel: "Formatting Guide",
      primaryHref: "/resources/ats-formatting-mistakes",
      theme: "forestMint",
    },
  ],
  keywords: [
    {
      id: "kw-1",
      eyebrow: "Keyword Strategy",
      title: "Use exact terms from the job description",
      subtitle: "Include both full names and common acronyms where your experience genuinely matches.",
      primaryLabel: "Match Keywords Now",
      primaryHref: "/dashboard",
      theme: "cobaltMesh",
    },
    {
      id: "kw-2",
      eyebrow: "Context Matters",
      title: "Weave skills into measurable bullet points",
      subtitle: "Recruiters look for where and how you used a tool, not just a list at the bottom.",
      primaryLabel: "Tailor Your Resume",
      primaryHref: "/resources/tailor-resume",
      theme: "warmStreak",
    },
  ],
  formatting: [
    {
      id: "fmt-1",
      eyebrow: "Parser Safety",
      title: "Keep layouts single-column and text-selectable",
      subtitle: "Tables, headers/footers, and icons often scramble contact info and job dates.",
      primaryLabel: "Browse Clean Templates",
      primaryHref: "/ats-resume",
      theme: "sunsetCoral",
    },
    {
      id: "fmt-2",
      eyebrow: "Typography",
      title: "Pick standard fonts that render everywhere",
      subtitle: "Consistent hierarchy helps both automated parsers and 6-second human scans.",
      primaryLabel: "Best Resume Fonts",
      primaryHref: "/resources/best-resume-fonts",
      theme: "slateTeal",
    },
  ],
  fonts: [
    {
      id: "fnt-1",
      eyebrow: "Readability",
      title: "Choose clean sans-serif or classic serif fonts",
      subtitle: "Inter, Calibri, Georgia, and Arial stay legible across PDF viewers and ATS parsers.",
      primaryLabel: "Try ATS Templates",
      primaryHref: "/ats-resume",
      theme: "slateTeal",
    },
    {
      id: "fnt-2",
      eyebrow: "Sizing & Spacing",
      title: "Use 10–11pt body text with clear section breaks",
      subtitle: "Give recruiters breathing room without pushing key experience onto an extra page.",
      primaryLabel: "Formatting Mistakes",
      primaryHref: "/resources/ats-formatting-mistakes",
      theme: "midnightTeal",
    },
  ],
  chatgptResume: [
    {
      id: "cg-1",
      eyebrow: "Prompt Workflow",
      title: "Use targeted prompts instead of generic drafts",
      subtitle: "Feed real project metrics and the target job description to keep bullets grounded.",
      primaryLabel: "Open ATS Optimizer",
      primaryHref: "/dashboard",
      theme: "forestMint",
    },
    {
      id: "cg-2",
      eyebrow: "Verify Before Sending",
      title: "Check every draft against ATS scoring",
      subtitle: "Catch inflated phrasing and missing technical terms before you apply.",
      primaryLabel: "Check ATS Score",
      primaryHref: "/ats-checker",
      theme: "cobaltMesh",
    },
  ],
  tailor: [
    {
      id: "tlr-1",
      eyebrow: "Targeted Applications",
      title: "Align your top 3 bullets to each role",
      subtitle: "Small, accurate adjustments to your summary and skills raise match rates quickly.",
      primaryLabel: "Tailor Resume Now",
      primaryHref: "/dashboard",
      theme: "warmStreak",
    },
    {
      id: "tlr-2",
      eyebrow: "Keyword Coverage",
      title: "Focus on core requirements first",
      subtitle: "Prioritize must-have tools and domain experience listed at the top of the posting.",
      primaryLabel: "Keyword Guide",
      primaryHref: "/resources/resume-keywords",
      theme: "midnightTeal",
    },
  ],
  convert: [
    {
      id: "cvt-1",
      eyebrow: "Format Conversion",
      title: "Turn design-heavy resumes into ATS-safe layouts",
      subtitle: "Replace multi-column graphics with clean, selectable text and standard headings.",
      primaryLabel: "Open Resume Builder",
      primaryHref: "/resume-builder",
      theme: "sunsetCoral",
    },
    {
      id: "cvt-2",
      eyebrow: "Verify Output",
      title: "Test how parsers read your converted file",
      subtitle: "Confirm every job title, date, and skill exports in the right reading order.",
      primaryLabel: "Check ATS Score",
      primaryHref: "/ats-checker",
      theme: "slateTeal",
    },
  ],
  builders: [
    {
      id: "bld-1",
      eyebrow: "Tool Comparison",
      title: "What makes a resume builder worth using",
      subtitle: "Look for clean PDF/DOCX exports, ATS-safe structure, and zero hidden paywalls.",
      primaryLabel: "Try RoleFuse Builder",
      primaryHref: "/resume-builder",
      theme: "cobaltMesh",
    },
    {
      id: "bld-2",
      eyebrow: "Next Step",
      title: "Pair your template with role-specific tailoring",
      subtitle: "Compare your finished draft directly against open job descriptions.",
      primaryLabel: "Open Optimizer",
      primaryHref: "/dashboard",
      theme: "forestMint",
    },
  ],
  blog: [
    {
      id: "blg-1",
      eyebrow: "Career Advice",
      title: "Practical playbooks for modern job searches",
      subtitle: "Tactics on resume structure, keyword matching, and interview preparation.",
      primaryLabel: "How ATS Works",
      primaryHref: "/resources/how-ats-works",
      theme: "midnightTeal",
    },
    {
      id: "blg-2",
      eyebrow: "Tools",
      title: "Put the guides into practice in your workspace",
      subtitle: "Test your resume, track applications, and refine outreach in one place.",
      primaryLabel: "Open Dashboard",
      primaryHref: "/dashboard",
      theme: "warmStreak",
    },
  ],
};

const VARIANT_HEADERS: Partial<Record<BannerVariant, { title: string; description: string }>> = {
  atsResume: {
    title: "ATS Resume Templates",
    description: "Clean single-column layouts built for Workday, Greenhouse, and Lever.\nDownload formatted PDF and DOCX files ready for recruiter review.",
  },
  atsOptimizer: {
    title: "ATS Resume Optimizer",
    description: "Compare your resume against any job description and close missing skill gaps.\nRefine bullet points while keeping your experience accurate.",
  },
  atsChecker: {
    title: "ATS Resume Checker",
    description: "Scan your resume for parser blockers, missing keywords, and section structure.\nGet an instant match breakdown before submitting your application.",
  },
  resumeBuilder: {
    title: "ATS Resume Builder",
    description: "Create or import a structured resume with clean typography and standard sections.\nSave multiple role-specific versions and export anytime.",
  },
  howAtsWorks: {
    title: "How ATS Software Works",
    description: "Learn how applicant tracking systems parse, index, and rank candidate resumes.\nAvoid common layout traps so recruiters see your full experience.",
  },
  keywords: {
    title: "Resume Keywords Guide",
    description: "Identify the exact technical skills and role terms hiring teams filter for.\nPlace keywords naturally inside measurable experience bullets.",
  },
  formatting: {
    title: "ATS Formatting Mistakes",
    description: "Spot tables, multi-column boxes, and graphics that break automated parsers.\nKeep your resume readable for both software and hiring managers.",
  },
  fonts: {
    title: "Best Resume Fonts",
    description: "Choose clean sans-serif and serif typefaces that render reliably across PDFs.\nUse consistent sizing and spacing for fast 6-second recruiter scans.",
  },
  chatgptResume: {
    title: "ChatGPT Resume Prompts",
    description: "Use structured prompts grounded in your real metrics and target job description.\nVerify every draft against ATS scoring before sending it out.",
  },
  tailor: {
    title: "Tailor Your Resume",
    description: "Align your summary, skills, and top bullets with each role you apply for.\nFocus on core job requirements without rewriting from scratch.",
  },
  convert: {
    title: "Convert Resume to ATS Format",
    description: "Turn design-heavy PDFs into clean, single-column text-selectable documents.\nPreserve your career history in a structure every parser reads.",
  },
  builders: {
    title: "Best Free Resume Builders",
    description: "Compare resume builders on ATS compatibility, export options, and transparency.\nPick tools that give you clean PDF and DOCX files without surprises.",
  },
  blog: {
    title: "RoleFuse Career Blog",
    description: "Practical playbooks on resume structure, keyword matching, and interview prep.\nActionable guides written for engineers, analysts, and corporate roles.",
  },
};

interface HeroOfferBannerProps {
  slides?: BannerSlide[];
  variant?: BannerVariant;
  showHeader?: boolean;
  onOptimizeFocus?: () => void;
  onOpenTemplates?: () => void;
  pricingHref?: string;
}

export default function HeroOfferBanner({
  slides: customSlides,
  variant = "dashboard",
  showHeader = false,
  onOptimizeFocus,
  onOpenTemplates,
  pricingHref = "/dashboard/pricing",
}: HeroOfferBannerProps) {
  const { mounted, status, offer } = useOffer();
  const [activeIdx, setActiveIdx] = useState(0);
  const [paused, setPaused] = useState(false);

  const slides = useMemo<BannerSlide[]>(() => {
    const base: BannerSlide[] =
      customSlides ||
      (variant !== "dashboard"
        ? VARIANT_SLIDES[variant]
        : [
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
          ]);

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
    variant,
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

  const headerInfo = showHeader ? VARIANT_HEADERS[variant] : undefined;

  return (
    <div
      className="w-full space-y-4"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
    >
      {headerInfo && (
        <div className="space-y-1 max-w-2xl">
          <h2 className="text-xl sm:text-2xl font-semibold tracking-tight text-slate-900">
            {headerInfo.title}
          </h2>
          <p className="text-xs sm:text-sm text-slate-500 leading-relaxed whitespace-pre-line line-clamp-2">
            {headerInfo.description}
          </p>
        </div>
      )}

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
