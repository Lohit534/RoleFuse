"use client";

import React, { useState, useEffect, useRef } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useResumeStore } from "@/store/useResumeStore";
import Navbar from "@/components/Navbar";
import {
  ArrowRight,
  Zap,
  Target,
  Shield,
  CheckCircle2,
  Sparkles,
  Download,
  Volume2,
  VolumeX,
  Plus,
  Minus,
  ChevronDown,
  ChevronUp,
  Briefcase,
  FileText,
  TrendingUp,
  Globe2,
} from "lucide-react";
import {
  GoogleLogo,
  MicrosoftLogo,
  AmazonLogo,
  MetaLogo,
  AppleLogo,
  NetflixLogo,
  SpotifyLogo,
  UberLogo,
  AirbnbLogo,
  StripeLogo,
  DeloitteLogo,
  SalesforceLogo,
} from "@/components/icons/CompanyLogos";
import ScrollFadeIn from "@/components/ScrollFadeIn";
import ScoreClimbShowcase from "@/components/ScoreClimbShowcase";
import { supabase } from "@/lib/supabase/client";
import { SAMPLE_RESUME_TEXT, SAMPLE_JD_TEXT } from "@/lib/sample-data";
import Footer from "@/components/Footer";
import { DashboardSkeleton } from "@/components/SkeletonShimmer";

/* ── Crisp Cross-Platform Country Flag SVGs ────────────────────── */
function CountryFlagSvg({ code }: { code: string }) {
  const cls = "w-5 h-3.5 rounded-[2px] border border-slate-200/80 shrink-0 overflow-hidden inline-block";
  switch (code) {
    case "IN":
      return (
        <svg className={cls} viewBox="0 0 30 20" aria-hidden="true">
          <rect width="30" height="6.67" y="0" fill="#FF9933" />
          <rect width="30" height="6.67" y="6.67" fill="#FFFFFF" />
          <rect width="30" height="6.67" y="13.33" fill="#138808" />
          <circle cx="15" cy="10" r="2.2" fill="none" stroke="#000080" strokeWidth="0.9" />
        </svg>
      );
    case "US":
      return (
        <svg className={cls} viewBox="0 0 30 20" aria-hidden="true">
          <rect width="30" height="20" fill="#B22234" />
          <path d="M0 3.1h30M0 6.2h30M0 9.3h30M0 12.4h30M0 15.5h30M0 18.6h30" stroke="#fff" strokeWidth="1.5" />
          <rect width="13" height="10.8" fill="#3C3B6E" />
        </svg>
      );
    case "GB":
      return (
        <svg className={cls} viewBox="0 0 30 20" aria-hidden="true">
          <rect width="30" height="20" fill="#012169" />
          <path d="M0 0L30 20M30 0L0 20" stroke="#fff" strokeWidth="3.5" />
          <path d="M0 0L30 20M30 0L0 20" stroke="#C8102E" strokeWidth="1.6" />
          <path d="M15 0V20M0 10H30" stroke="#fff" strokeWidth="5" />
          <path d="M15 0V20M0 10H30" stroke="#C8102E" strokeWidth="3" />
        </svg>
      );
    case "DE":
      return (
        <svg className={cls} viewBox="0 0 30 20" aria-hidden="true">
          <rect width="30" height="6.67" y="0" fill="#000000" />
          <rect width="30" height="6.67" y="6.67" fill="#DD0000" />
          <rect width="30" height="6.67" y="13.33" fill="#FFCE00" />
        </svg>
      );
    case "CA":
      return (
        <svg className={cls} viewBox="0 0 30 20" aria-hidden="true">
          <rect width="7.5" height="20" x="0" fill="#FF0000" />
          <rect width="15" height="20" x="7.5" fill="#FFFFFF" />
          <rect width="7.5" height="20" x="22.5" fill="#FF0000" />
          <path d="M15 5l1.3 3.2 2.9-.7-1.2 2.6 2 1.2-2.6.8.4 2.1-2.8-1-2.8 1 .4-2.1-2.6-.8 2-1.2-1.2-2.6 2.9.7z" fill="#FF0000" />
        </svg>
      );
    case "AU":
      return (
        <svg className={cls} viewBox="0 0 30 20" aria-hidden="true">
          <rect width="30" height="20" fill="#00008B" />
          <rect width="13" height="9" fill="#012169" />
          <path d="M6.5 0V9M0 4.5H13" stroke="#fff" strokeWidth="2.2" />
          <path d="M6.5 0V9M0 4.5H13" stroke="#C8102E" strokeWidth="1.2" />
          <circle cx="22" cy="6" r="1.2" fill="#fff" />
          <circle cx="25" cy="11" r="1" fill="#fff" />
          <circle cx="20" cy="14" r="1.2" fill="#fff" />
        </svg>
      );
    case "SG":
      return (
        <svg className={cls} viewBox="0 0 30 20" aria-hidden="true">
          <rect width="30" height="10" y="0" fill="#EF3340" />
          <rect width="30" height="10" y="10" fill="#FFFFFF" />
          <circle cx="7" cy="5" r="3" fill="#FFFFFF" />
          <circle cx="8.2" cy="5" r="2.6" fill="#EF3340" />
        </svg>
      );
    case "AE":
      return (
        <svg className={cls} viewBox="0 0 30 20" aria-hidden="true">
          <rect width="7.5" height="20" x="0" fill="#FF0000" />
          <rect width="22.5" height="6.67" x="7.5" y="0" fill="#00732F" />
          <rect width="22.5" height="6.67" x="7.5" y="6.67" fill="#FFFFFF" />
          <rect width="22.5" height="6.67" x="7.5" y="13.33" fill="#000000" />
        </svg>
      );
    case "JP":
      return (
        <svg className={cls} viewBox="0 0 30 20" aria-hidden="true">
          <rect width="30" height="20" fill="#FFFFFF" />
          <circle cx="15" cy="10" r="5" fill="#BC002D" />
        </svg>
      );
    case "FR":
      return (
        <svg className={cls} viewBox="0 0 30 20" aria-hidden="true">
          <rect width="10" height="20" x="0" fill="#0055A4" />
          <rect width="10" height="20" x="10" fill="#FFFFFF" />
          <rect width="10" height="20" x="20" fill="#EF4135" />
        </svg>
      );
    case "NL":
      return (
        <svg className={cls} viewBox="0 0 30 20" aria-hidden="true">
          <rect width="30" height="6.67" y="0" fill="#AE1C28" />
          <rect width="30" height="6.67" y="6.67" fill="#FFFFFF" />
          <rect width="30" height="6.67" y="13.33" fill="#21468B" />
        </svg>
      );
    case "SE":
      return (
        <svg className={cls} viewBox="0 0 30 20" aria-hidden="true">
          <rect width="30" height="20" fill="#006AA7" />
          <path d="M10 0V20M0 10H30" stroke="#FECC00" strokeWidth="3.5" />
        </svg>
      );
    case "CH":
      return (
        <svg className={cls} viewBox="0 0 30 20" aria-hidden="true">
          <rect width="30" height="20" fill="#DA291C" />
          <path d="M15 4V16M9 10H21" stroke="#FFFFFF" strokeWidth="3.2" />
        </svg>
      );
    case "BR":
      return (
        <svg className={cls} viewBox="0 0 30 20" aria-hidden="true">
          <rect width="30" height="20" fill="#009C3B" />
          <polygon points="15,2.5 27,10 15,17.5 3,10" fill="#FFDF00" />
          <circle cx="15" cy="10" r="3.8" fill="#002776" />
        </svg>
      );
    default:
      return (
        <svg className={cls} viewBox="0 0 30 20" aria-hidden="true">
          <rect width="30" height="20" fill="#0F766E" />
          <circle cx="15" cy="10" r="5" fill="#99F6E4" />
        </svg>
      );
  }
}

/* ── Global Companies & Countries ────────────────────────────── */
const GLOBAL_COMPANIES = [
  { name: "Google", Logo: GoogleLogo, tag: "Tech Giant" },
  { name: "Microsoft", Logo: MicrosoftLogo, tag: "Cloud & AI" },
  { name: "Amazon", Logo: AmazonLogo, tag: "E-Commerce" },
  { name: "Meta", Logo: MetaLogo, tag: "Social & VR" },
  { name: "Apple", Logo: AppleLogo, tag: "Hardware & iOS" },
  { name: "Netflix", Logo: NetflixLogo, tag: "Streaming" },
  { name: "Stripe", Logo: StripeLogo, tag: "Fintech" },
  { name: "Spotify", Logo: SpotifyLogo, tag: "Audio & Media" },
  { name: "Uber", Logo: UberLogo, tag: "Mobility" },
  { name: "Airbnb", Logo: AirbnbLogo, tag: "Travel" },
  { name: "Salesforce", Logo: SalesforceLogo, tag: "Enterprise Cloud" },
  { name: "Deloitte", Logo: DeloitteLogo, tag: "Strategy & Tech" },
];

/* ── Landing FAQ ─────────────────────────────────────────── */
const LANDING_FAQS = [
  {
    q: "Is RoleFuse completely free?",
    a: "Yes! You get 2 free AI resume optimizations every month with no credit card required. You can upgrade to Premium Pro or Pro Max for more optimizations and features.",
  },
  {
    q: "How does RoleFuse improve my resume?",
    a: "Our AI analyzes your resume against the job description, identifies missing keywords, rewrites bullet points for impact, and scores your ATS compatibility — all in under 30 seconds.",
  },
  {
    q: "Will my resume actually pass ATS systems?",
    a: "Our AI is trained specifically on ATS parsing patterns. Users see an average ATS score lift of 57+ points after optimization. Results depend on how well your experience matches the target role.",
  },
  {
    q: "Is my resume data safe and private?",
    a: "Absolutely. Your resume is only used for the optimization request and is never sold, shared, or used to train third-party AI models. We take privacy very seriously.",
  },
  {
    q: "What file formats can I download?",
    a: "You can download your optimized resume as a professionally formatted PDF and DOCX (Word) file. Both are ATS-compatible and recruiter-ready.",
  },
  {
    q: "Can I use RoleFuse for different job roles?",
    a: "Yes! You can optimize your resume for as many different job roles or companies as you want. Just paste a new job description each time to get role-specific optimization.",
  },
  {
    q: "How is RoleFuse different from ChatGPT?",
    a: "RoleFuse is purpose-built for ATS optimization. It doesn't just rewrite — it scores your resume, identifies specific missing keywords, generates PDF/DOCX exports, tracks your history, and produces cover letters tailored to each JD.",
  },
  {
    q: "Do I need to install anything?",
    a: "No downloads required. RoleFuse works entirely in your browser. Just sign up and start optimizing your resume in seconds.",
  },
];

function LandingFAQ() {
  const [openIdx, setOpenIdx] = React.useState<number | null>(0);
  return (
    <div className="space-y-3.5">
      {LANDING_FAQS.map((faq, idx) => {
        const isOpen = openIdx === idx;
        return (
          <div
            key={idx}
            className="border border-[#DCE7E9] bg-white rounded-2xl overflow-hidden transition-all duration-200 shadow-xs"
          >
            <button
              onClick={() => setOpenIdx(isOpen ? null : idx)}
              className="w-full flex items-center justify-between p-5 text-left font-semibold text-[15px] sm:text-base text-[#111827] transition-colors cursor-pointer"
            >
              <span>{faq.q}</span>
              {isOpen ? (
                <Minus className="h-4 w-4 text-[#087F6E] shrink-0 ml-3" />
              ) : (
                <Plus className="h-4 w-4 text-[#526176] shrink-0 ml-3" />
              )}
            </button>
            {isOpen && (
              <div className="px-5 pb-5 text-[15px] text-[#526176] font-normal leading-[1.7] border-t border-[#DCE7E9] pt-4 bg-[#F5FAFA]">
                {faq.a}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

/* ── Animated number counter (scroll-triggered) ─────────── */
function AnimatedCounter({
  from,
  to,
  duration = 1600,
  suffix = "",
}: {
  from: number;
  to: number;
  duration?: number;
  suffix?: string;
}) {
  const [count, setCount] = useState(from);
  const [started, setStarted] = useState(false);
  const ref = React.useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting && !started) setStarted(true);
      },
      { threshold: 0.2 }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [started]);

  useEffect(() => {
    if (!started) return;
    setCount(from);
    const startTime = performance.now();
    const tick = (now: number) => {
      const elapsed = now - startTime;
      const progress = Math.min(elapsed / duration, 1);
      const eased = 1 - Math.pow(1 - progress, 3);
      setCount(Math.round(from + (to - from) * eased));
      if (progress < 1) requestAnimationFrame(tick);
    };
    const raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [started, from, to, duration]);

  return (
    <span ref={ref}>
      {count}
      {suffix}
    </span>
  );
}

export default function LandingView() {
  const router = useRouter();
  const [isDemoMuted, setIsDemoMuted] = useState(true);
  const demoVideoRef = useRef<HTMLVideoElement>(null);
  const { setResumeText, setJobDescription } = useResumeStore();
  const [barReady, setBarReady] = useState(false);
  const [user, setUser] = useState<any>(() => {
    if (typeof window !== "undefined") {
      try {
        for (let i = 0; i < localStorage.length; i++) {
          const key = localStorage.key(i);
          if (key && key.startsWith("sb-") && key.endsWith("-auth-token")) {
            const raw = localStorage.getItem(key);
            if (raw) {
              const parsed = JSON.parse(raw);
              if (parsed?.user) return parsed.user;
            }
          }
        }
      } catch {}
    }
    return null;
  });

  const [checkingAuth, setCheckingAuth] = useState<boolean>(() => {
    // If cached session exists or OAuth redirect hash/code exists, mark as checkingAuth immediately to prevent landing page flash
    if (typeof window !== "undefined") {
      const hash = window.location.hash || "";
      const search = window.location.search || "";
      if (
        hash.includes("access_token") ||
        hash.includes("refresh_token") ||
        hash.includes("type=") ||
        search.includes("code=") ||
        search.includes("token_hash=")
      ) {
        return true;
      }
      try {
        for (let i = 0; i < localStorage.length; i++) {
          const key = localStorage.key(i);
          if (key && key.startsWith("sb-") && key.endsWith("-auth-token")) {
            return true;
          }
        }
      } catch {}
      if (typeof document !== "undefined" && document.cookie.split(";").some(c => c.trim().startsWith("sb-") && c.includes("auth-token"))) {
        return true;
      }
    }
    return false;
  });

  useEffect(() => {
    if (user) {
      router.replace("/dashboard");
    }
  }, [user, router]);

  useEffect(() => {
    localStorage.removeItem("fastHire_pendingSample");
    localStorage.removeItem("fastHire_sampleResume");
    localStorage.removeItem("fastHire_sampleJD");
    localStorage.removeItem("fastHire_activeResumeText");
    localStorage.removeItem("fastHire_activeJobDescription");
    sessionStorage.removeItem("fastHire_activeResumeText");
    sessionStorage.removeItem("fastHire_activeJobDescription");
    localStorage.removeItem("fasthire-resume-storage");
    sessionStorage.removeItem("fasthire-resume-storage");

    let isMounted = true;

    async function checkLoggedIn() {
      try {
        const { data } = await supabase.auth.getSession();
        if (isMounted && data?.session?.user) {
          setUser(data.session.user);
          router.replace("/dashboard");
          return;
        }
      } catch (e) {}

      if (isMounted) {
        setCheckingAuth(false);
      }
    }

    checkLoggedIn();

    const t = setTimeout(() => setBarReady(true), 350);
    return () => {
      isMounted = false;
      clearTimeout(t);
    };
  }, [router]);

  if (checkingAuth || user) {
    return <DashboardSkeleton />;
  }

  const handleTrySample = async () => {
    setResumeText(SAMPLE_RESUME_TEXT);
    setJobDescription(SAMPLE_JD_TEXT);
    localStorage.setItem("fastHire_pendingSample", "true");
    localStorage.setItem("fastHire_sampleResume", SAMPLE_RESUME_TEXT);
    localStorage.setItem("fastHire_sampleJD", SAMPLE_JD_TEXT);

    try {
      const { data } = await supabase.auth.getUser();
      if (data?.user) {
        router.push("/dashboard?sample=true");
        return;
      }
    } catch {}

    // Before login, stay on landing page and run the sample ATS scan live
    const scannerEl = document.getElementById("ats-scanner");
    if (scannerEl) {
      scannerEl.scrollIntoView({ behavior: "smooth", block: "center" });
    }
    window.dispatchEvent(new CustomEvent("rolefuse-load-sample"));
  };

  return (
    <div className="flex flex-col min-h-screen bg-transparent text-[#111827] antialiased font-sans selection:bg-[#087F6E]/15 selection:text-[#087F6E]">
      <Navbar />

      {/* ── 1. HERO SECTION (Follows Panel 1 of Reference Image) ──────────────── */}
      <section className="relative overflow-hidden min-h-[calc(100vh-4rem)] flex flex-col justify-center py-6 sm:py-8 lg:py-10 border-b border-[#DCE7E9]">
        {/* Soft Organic Background Waves matching reference image */}
        <div className="absolute inset-0 pointer-events-none overflow-hidden -z-10 select-none">
          <div className="absolute -top-20 -left-20 w-[550px] h-[550px] rounded-full bg-teal-100/40 blur-[80px]" />
          <div className="absolute top-10 right-10 w-[600px] h-[600px] rounded-full bg-emerald-100/35 blur-[90px]" />
        </div>

        <div className="mx-auto max-w-[1536px] 2xl:max-w-[1680px] px-4 sm:px-8 lg:px-12">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 xl:gap-14 items-center">

            {/* LEFT COLUMN: Messaging */}
            <div className="lg:col-span-7 space-y-4 sm:space-y-5 animate-fade-in-up">
              {/* Main Headline */}
              <h1 className="font-heading text-[36px] sm:text-[46px] lg:text-[54px] xl:text-[62px] font-extrabold tracking-[-0.035em] leading-[1.08] text-[#111827]">
                <span className="text-[#087F6E]">RoleFuse</span> — Optimize<br className="hidden sm:inline" /> Your Resume for<br className="hidden sm:inline" /> the Exact ATS.
              </h1>

              {/* Supporting Copy */}
              <p className="text-[15.5px] sm:text-[17px] lg:text-[18px] text-[#526176] max-w-xl lg:max-w-2xl leading-[1.65] font-normal">
                <strong className="font-semibold text-slate-800">RoleFuse free ATS optimization</strong> and instant <strong className="font-semibold text-slate-800">ATS resume scanner</strong>. Test your resume against any job description, identify missing keywords, rewrite bullet points with impact, and generate an ATS-friendly resume guaranteed to pass recruiter screening.
              </p>

              {/* CTAs */}
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 pt-1 w-full max-w-md sm:max-w-none">
                <Link href={user ? "/dashboard" : "/auth/signup"} className="w-full sm:w-auto">
                  <button className="w-full sm:w-auto h-11 sm:h-12 bg-[#087F6E] hover:bg-[#065F53] text-white px-7 text-[15px] font-semibold flex items-center justify-center gap-2 rounded-md transition-all shadow-xs hover:shadow cursor-pointer">
                    {user ? (
                      <span>Go to Dashboard</span>
                    ) : (
                      <span>Get Started Free</span>
                    )}
                  </button>
                </Link>

                <button
                  onClick={handleTrySample}
                  className="w-full sm:w-auto h-11 sm:h-12 border border-[#DCE7E9] bg-white hover:bg-[#F5FAFA] text-[#111827] px-7 text-[15px] font-semibold rounded-md flex items-center justify-center transition-all shadow-xs hover:shadow-sm cursor-pointer"
                >
                  <span>Try Sample Resume</span>
                </button>
              </div>

              {/* Trust Indicators */}
              <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-[14px] text-[#526176] font-medium pt-0.5">
                <span className="flex items-center gap-1.5">
                  <CheckCircle2 className="h-4 w-4 text-[#087F6E]" />
                  <span>Free to start</span>
                </span>
                <span className="flex items-center gap-1.5">
                  <CheckCircle2 className="h-4 w-4 text-[#087F6E]" />
                  <span>No credit card required</span>
                </span>
                <span className="flex items-center gap-1.5">
                  <Shield className="h-4 w-4 text-[#087F6E]" />
                  <span>100% Private resume handling</span>
                </span>
              </div>

              {/* Social Proof Row with AI Generated Job Seeker Photos */}
              <div className="flex items-center gap-3 pt-1">
                <div className="flex -space-x-2.5 overflow-hidden py-0.5">
                  <img
                    src="/avatars/user-1.jpg"
                    alt="Job Seeker"
                    className="inline-block h-8 w-8 rounded-full ring-2 ring-white object-cover shadow-xs"
                  />
                  <img
                    src="/avatars/user-2.jpg"
                    alt="Job Seeker"
                    className="inline-block h-8 w-8 rounded-full ring-2 ring-white object-cover shadow-xs"
                  />
                  <img
                    src="/avatars/user-3.jpg"
                    alt="Job Seeker"
                    className="inline-block h-8 w-8 rounded-full ring-2 ring-white object-cover shadow-xs"
                  />
                  <img
                    src="/avatars/user-4.jpg"
                    alt="Job Seeker"
                    className="inline-block h-8 w-8 rounded-full ring-2 ring-white object-cover shadow-xs"
                  />
                </div>
                <div className="text-sm text-[#526176]">
                  <span className="font-semibold text-[#111827]">200+ active job hunters</span>
                  <span className="mx-1.5">•</span>
                  <span>4.9/5 satisfaction</span>
                </div>
              </div>
            </div>

            {/* RIGHT COLUMN: RoleFuse Demo Video (Muted by default, Speaker On/Off toggle) */}
            <div className="lg:col-span-5 flex flex-col items-center justify-center animate-fade-in-up" style={{ animationDelay: "150ms" }}>
              <div className="relative w-full max-w-[540px] rounded-2xl border border-[#DCE7E9] bg-white p-2 shadow-lg overflow-hidden">
                <div className="relative rounded-xl overflow-hidden bg-slate-950">
                  <video
                    ref={demoVideoRef}
                    src="/RoleFuse_demo_v3.mp4"
                    autoPlay
                    loop
                    playsInline
                    muted={isDemoMuted}
                    className="w-full h-auto block object-cover"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      const nextMuted = !isDemoMuted;
                      setIsDemoMuted(nextMuted);
                      if (demoVideoRef.current) {
                        demoVideoRef.current.muted = nextMuted;
                      }
                    }}
                    aria-label={isDemoMuted ? "Turn speaker on" : "Turn speaker off"}
                    title={isDemoMuted ? "Speaker Off — Click to unmute" : "Speaker On — Click to mute"}
                    className="absolute bottom-3 right-3 h-9 w-9 rounded-full bg-slate-900/80 hover:bg-slate-900 text-white border border-white/20 backdrop-blur-xs flex items-center justify-center shadow-md transition-all cursor-pointer"
                  >
                    {isDemoMuted ? (
                      <VolumeX className="h-4 w-4" />
                    ) : (
                      <Volume2 className="h-4 w-4 text-emerald-400" />
                    )}
                  </button>
                </div>
              </div>
            </div>

          </div>
        </div>
      </section>

      {/* ── 2. SCORE LIFT SECTION (Visual ATS Score Verification) ─────────────── */}
      <section className="pt-8 pb-14 md:pt-10 md:pb-18 border-b border-[#DCE7E9] bg-transparent">
        <div className="mx-auto max-w-[1536px] 2xl:max-w-[1680px] px-4 sm:px-8 lg:px-12 space-y-10">
          <ScrollFadeIn delay={60} direction="up" className="text-center space-y-2.5">
            <span className="text-xs font-mono font-semibold uppercase tracking-widest text-[#087F6E]">
              Real Results
            </span>
            <h2 className="font-heading text-2xl sm:text-[30px] font-bold text-[#111827] tracking-tight">
              Check Your ATS Score
            </h2>
            <p className="text-[#526176] text-sm sm:text-[15px] max-w-xl mx-auto font-normal leading-relaxed">
              Every optimization is scored before and after so you can see exactly how much better your resume performs.
            </p>
          </ScrollFadeIn>

          {/* Dynamic Colorful Animated Score Gauge & Live Text Rewrites */}
          <ScrollFadeIn delay={160} direction="up">
            <ScoreClimbShowcase />
          </ScrollFadeIn>
        </div>
      </section>

      {/* ── 3. FEATURE SECTION (Clean 4 Core Modules + Platform Strengths) ───── */}
      <section id="features" className="py-20 md:py-28 bg-transparent border-b border-[#DCE7E9]">
        <div className="mx-auto max-w-[1536px] 2xl:max-w-[1680px] px-4 sm:px-8 lg:px-12 space-y-16">

          {/* Section Header */}
          <ScrollFadeIn delay={60} direction="up" className="text-center space-y-2.5">
            <span className="text-xs font-mono font-semibold uppercase tracking-widest text-[#087F6E]">
              Core Capabilities
            </span>
            <h2 className="font-heading text-2xl sm:text-[32px] font-bold text-[#111827] tracking-tight">
              A Complete Career-Tech Workspace
            </h2>
            <p className="text-[#526176] text-sm sm:text-[15px] max-w-xl mx-auto leading-relaxed">
              Everything you need to optimize, target, and organize your job search with precision.
            </p>
          </ScrollFadeIn>

          {/* 4 Core Features Grid with Realistic Visual Mockups */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 lg:gap-8">
            {/* Feature 1: Resume Optimizer */}
            <ScrollFadeIn delay={100} direction="up" className="h-full">
              <div className="bg-white border border-[#DCE7E9] rounded-2xl p-7 sm:p-8 space-y-5 shadow-xs hover:border-[#087F6E]/40 hover:shadow-md transition-all duration-200 flex flex-col justify-between h-full">
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <div className="h-11 w-11 rounded-xl bg-teal-50 border border-teal-200/80 flex items-center justify-center text-[#087F6E]">
                      <FileText className="h-5.5 w-5.5" />
                    </div>
                    <span className="text-xs font-semibold text-[#087F6E] bg-teal-50/80 px-3 py-1 rounded-full border border-teal-200/60">
                      Core Tool
                    </span>
                  </div>
                  <div className="space-y-1.5">
                    <h3 className="font-heading font-bold text-[#111827] text-xl">
                      Resume Optimizer
                    </h3>
                    <p className="text-[14px] text-[#526176] leading-[1.6]">
                      ATS-friendly suggestions and resume improvements. Paste your resume against any job description to detect missing keywords, score compatibility, and rewrite bullet points for measurable impact.
                    </p>
                  </div>

                  {/* Visual Interface Mockup */}
                  <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 space-y-2 select-none">
                    <div className="flex justify-between items-center text-[10px] font-mono text-slate-500 font-bold uppercase">
                      <span>Keyword Gap Injector</span>
                      <span className="text-[#087F6E]">+57 Pts Lift</span>
                    </div>
                    <div className="flex flex-wrap gap-1">
                      <span className="bg-white border border-teal-200 text-[#087F6E] text-[10px] font-semibold px-2 py-0.5 rounded-md flex items-center gap-1">
                        <span className="text-teal-600 font-bold">✓</span> Distributed Systems
                      </span>
                      <span className="bg-white border border-teal-200 text-[#087F6E] text-[10px] font-semibold px-2 py-0.5 rounded-md flex items-center gap-1">
                        <span className="text-teal-600 font-bold">✓</span> AWS Architecture
                      </span>
                      <span className="bg-white border border-teal-200 text-[#087F6E] text-[10px] font-semibold px-2 py-0.5 rounded-md flex items-center gap-1">
                        <span className="text-teal-600 font-bold">✓</span> Microservices
                      </span>
                    </div>
                  </div>
                </div>

                <div className="pt-2 flex flex-wrap gap-2 text-xs font-medium text-[#526176]">
                  <span className="bg-[#F5FAFA] border border-[#DCE7E9] px-2.5 py-1 rounded-md">Keyword Density</span>
                  <span className="bg-[#F5FAFA] border border-[#DCE7E9] px-2.5 py-1 rounded-md">Bullet Rewrites</span>
                  <span className="bg-[#F5FAFA] border border-[#DCE7E9] px-2.5 py-1 rounded-md">ATS Scorer</span>
                </div>
              </div>
            </ScrollFadeIn>

            {/* Feature 2: Job Matcher */}
            <ScrollFadeIn delay={180} direction="up" className="h-full">
              <div className="bg-white border border-[#DCE7E9] rounded-2xl p-7 sm:p-8 space-y-5 shadow-xs hover:border-[#087F6E]/40 hover:shadow-md transition-all duration-200 flex flex-col justify-between h-full">
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <div className="h-11 w-11 rounded-xl bg-teal-50 border border-teal-200/80 flex items-center justify-center text-[#087F6E]">
                      <Target className="h-5.5 w-5.5" />
                    </div>
                    <span className="text-xs font-semibold text-[#087F6E] bg-teal-50/80 px-3 py-1 rounded-full border border-teal-200/60">
                      Targeting
                    </span>
                  </div>
                  <div className="space-y-1.5">
                    <h3 className="font-heading font-bold text-[#111827] text-xl">
                      Job Matcher
                    </h3>
                    <p className="text-[14px] text-[#526176] leading-[1.6]">
                      Relevant job opportunities matched to your profile. Inspect alignment percentages, uncover role-specific requirements, and tailor applications specifically for each company before applying.
                    </p>
                  </div>

                  {/* Visual Interface Mockup */}
                  <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 space-y-1.5 select-none">
                    <div className="flex justify-between items-center text-[10px] font-mono text-slate-500 font-bold uppercase">
                      <span>Role Alignment Radar</span>
                      <span className="text-[#087F6E]">94% Fit</span>
                    </div>
                    <div className="space-y-1">
                      <div className="flex justify-between text-[10px] font-semibold text-slate-700">
                        <span>Technical Requirements</span>
                        <span className="text-[#087F6E]">96%</span>
                      </div>
                      <div className="h-1.5 w-full bg-slate-200 rounded-full overflow-hidden">
                        <div className="h-full bg-[#087F6E] w-[96%]" />
                      </div>
                    </div>
                  </div>
                </div>

                <div className="pt-2 flex flex-wrap gap-2 text-xs font-medium text-[#526176]">
                  <span className="bg-[#F5FAFA] border border-[#DCE7E9] px-2.5 py-1 rounded-md">Match Percentage</span>
                  <span className="bg-[#F5FAFA] border border-[#DCE7E9] px-2.5 py-1 rounded-md">Role Requirements</span>
                  <span className="bg-[#F5FAFA] border border-[#DCE7E9] px-2.5 py-1 rounded-md">Direct Alignment</span>
                </div>
              </div>
            </ScrollFadeIn>

            {/* Feature 3: Application Tracker */}
            <ScrollFadeIn delay={100} direction="up" className="h-full">
              <div className="bg-white border border-[#DCE7E9] rounded-2xl p-7 sm:p-8 space-y-5 shadow-xs hover:border-[#087F6E]/40 hover:shadow-md transition-all duration-200 flex flex-col justify-between h-full">
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <div className="h-11 w-11 rounded-xl bg-teal-50 border border-teal-200/80 flex items-center justify-center text-[#087F6E]">
                      <Briefcase className="h-5.5 w-5.5" />
                    </div>
                    <span className="text-xs font-semibold text-[#087F6E] bg-teal-50/80 px-3 py-1 rounded-full border border-teal-200/60">
                      Organization
                    </span>
                  </div>
                  <div className="space-y-1.5">
                    <h3 className="font-heading font-bold text-[#111827] text-xl">
                      Application Tracker
                    </h3>
                    <p className="text-[14px] text-[#526176] leading-[1.6]">
                      Organized job applications in a single pipeline. Track your submissions across Wishlist, Applied, Interviewing, and Offered stages without juggling messy spreadsheets.
                    </p>
                  </div>

                  {/* Visual Interface Mockup */}
                  <div className="bg-slate-50 border border-slate-200 rounded-xl p-2.5 grid grid-cols-3 gap-1.5 select-none">
                    <div className="bg-white border border-slate-200 rounded-lg p-1.5 text-center">
                      <span className="text-[8px] font-bold text-slate-500 uppercase block">Applied</span>
                      <span className="text-xs font-bold text-slate-800">12</span>
                    </div>
                    <div className="bg-white border border-teal-200 rounded-lg p-1.5 text-center">
                      <span className="text-[8px] font-bold text-[#087F6E] uppercase block">Interview</span>
                      <span className="text-xs font-bold text-[#087F6E]">4</span>
                    </div>
                    <div className="bg-white border border-slate-200 rounded-lg p-1.5 text-center">
                      <span className="text-[8px] font-bold text-slate-700 uppercase block">Offer</span>
                      <span className="text-xs font-bold text-slate-900">1</span>
                    </div>
                  </div>
                </div>

                <div className="pt-2 flex flex-wrap gap-2 text-xs font-medium text-[#526176]">
                  <span className="bg-[#F5FAFA] border border-[#DCE7E9] px-2.5 py-1 rounded-md">Stage Pipeline</span>
                  <span className="bg-[#F5FAFA] border border-[#DCE7E9] px-2.5 py-1 rounded-md">Interview Dates</span>
                  <span className="bg-[#F5FAFA] border border-[#DCE7E9] px-2.5 py-1 rounded-md">Notes &amp; Salary</span>
                </div>
              </div>
            </ScrollFadeIn>

            {/* Feature 4: Career Insights */}
            <ScrollFadeIn delay={180} direction="up" className="h-full">
              <div className="bg-white border border-[#DCE7E9] rounded-2xl p-7 sm:p-8 space-y-5 shadow-xs hover:border-[#087F6E]/40 hover:shadow-md transition-all duration-200 flex flex-col justify-between h-full">
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <div className="h-11 w-11 rounded-xl bg-teal-50 border border-teal-200/80 flex items-center justify-center text-[#087F6E]">
                      <TrendingUp className="h-5.5 w-5.5" />
                    </div>
                    <span className="text-xs font-semibold text-[#087F6E] bg-teal-50/80 px-3 py-1 rounded-full border border-teal-200/60">
                      Analytics
                    </span>
                  </div>
                  <div className="space-y-1.5">
                    <h3 className="font-heading font-bold text-[#111827] text-xl">
                      Career Insights
                    </h3>
                    <p className="text-[14px] text-[#526176] leading-[1.6]">
                      Personalized progress and skill development. Monitor your ATS score trajectory over time, review historical optimization logs, and pinpoint skill development areas for future career moves.
                    </p>
                  </div>

                  {/* Visual Interface Mockup */}
                  <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 flex items-center justify-between select-none">
                    <div className="space-y-0.5">
                      <span className="text-[9px] font-mono text-slate-500 font-bold uppercase block">ATS Score Progression</span>
                      <span className="text-xs font-bold text-slate-800">34% → 91% Average Lift</span>
                    </div>
                    <span className="text-[10px] font-bold text-[#087F6E] bg-teal-50 border border-teal-200 px-2 py-0.5 rounded-full">
                      +57 Pts
                    </span>
                  </div>
                </div>

                <div className="pt-2 flex flex-wrap gap-2 text-xs font-medium text-[#526176]">
                  <span className="bg-[#F5FAFA] border border-[#DCE7E9] px-2.5 py-1 rounded-md">Score History</span>
                  <span className="bg-[#F5FAFA] border border-[#DCE7E9] px-2.5 py-1 rounded-md">Skill Gap Roadmap</span>
                  <span className="bg-[#F5FAFA] border border-[#DCE7E9] px-2.5 py-1 rounded-md">Past Scans</span>
                </div>
              </div>
            </ScrollFadeIn>
          </div>

          {/* ── 1. RESUME BUILDER SECTION ── */}
          <div className="pt-12 pb-8 border-t border-[#DCE7E9]">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-14 items-center">
              {/* Content Column */}
              <ScrollFadeIn delay={60} direction="left" className="lg:col-span-6 space-y-6">
                <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-teal-50 border border-teal-200 text-[#087F6E] text-xs font-bold tracking-wide">
                  <FileText className="h-3.5 w-3.5" />
                  <span>AI Resume Builder</span>
                </div>

                <h2 className="font-heading text-3xl sm:text-4xl lg:text-[42px] font-extrabold text-[#111827] tracking-tight leading-[1.15]">
                  Build Your Best Resume <br />
                  <span className="text-[#087F6E]">Recruiter-Approved &amp; ATS-Ready</span>
                </h2>

                <p className="text-base text-[#526176] leading-relaxed font-normal">
                  Create a professional, high-scoring resume in minutes. Choose recruiter-tested layouts, adjust accents, and preview your live ATS document in real time.
                </p>

                <div className="space-y-3.5 text-sm text-[#374151]">
                  <div className="flex items-start gap-3">
                    <CheckCircle2 className="h-5 w-5 text-[#087F6E] shrink-0 mt-0.5" />
                    <span>Single-column linear structure guaranteed to pass Taleo, Workday, and Greenhouse</span>
                  </div>
                  <div className="flex items-start gap-3">
                    <CheckCircle2 className="h-5 w-5 text-[#087F6E] shrink-0 mt-0.5" />
                    <span>Curated typography and color palettes tailored for optimal human and algorithmic reading</span>
                  </div>
                  <div className="flex items-start gap-3">
                    <CheckCircle2 className="h-5 w-5 text-[#087F6E] shrink-0 mt-0.5" />
                    <span>Instant export to clean, high-resolution ATS PDF and editable DOCX formats</span>
                  </div>
                </div>

                <div className="pt-2 w-full sm:w-auto">
                  <Link href="/resume-builder" className="w-full sm:w-auto block sm:inline-block">
                    <button className="w-full sm:w-auto h-12 bg-[#087F6E] hover:bg-[#075E53] text-white px-7 text-sm font-semibold rounded-xl shadow-xs transition-colors cursor-pointer flex items-center justify-center">
                      <span>Build ATS Resume Free</span>
                    </button>
                  </Link>
                </div>
              </ScrollFadeIn>

              {/* Visual Showcase Column */}
              <ScrollFadeIn delay={120} direction="right" className="lg:col-span-6 flex justify-center">
                <div className="relative rounded-3xl overflow-hidden border border-slate-200/90 shadow-xl bg-gradient-to-br from-emerald-50/40 via-white to-teal-50/30 p-4 sm:p-5 w-full max-w-[420px]">
                  <img
                    src="/images/resume-builder-feature.png"
                    alt="RoleFuse Resume Builder Format Preview"
                    className="w-full h-auto object-contain select-none rounded-xl"
                  />
                </div>
              </ScrollFadeIn>
            </div>
          </div>

          {/* ── 2. BEAT THE BOTS SECTION ── */}
          <div className="pt-16 pb-10 border-t border-[#DCE7E9]">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-14 items-center">
              {/* Visual Showcase Column (Left on desktop) */}
              <ScrollFadeIn delay={120} direction="left" className="lg:col-span-6 order-2 lg:order-1 flex justify-center">
                <div className="relative rounded-3xl overflow-hidden border border-slate-200/90 shadow-xl bg-gradient-to-br from-teal-50/40 via-white to-slate-50 p-4 sm:p-5 w-full max-w-[420px]">
                  <img
                    src="/images/beat-the-bots.png"
                    alt="Beat the Bots ATS Resume Inspection Tips"
                    className="w-full h-auto object-contain select-none rounded-xl"
                  />
                </div>
              </ScrollFadeIn>

              {/* Content Column (Right on desktop) */}
              <ScrollFadeIn delay={60} direction="right" className="lg:col-span-6 order-1 lg:order-2 space-y-6">
                <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-teal-50 border border-teal-200 text-[#087F6E] text-xs font-bold tracking-wide">
                  <Shield className="h-3.5 w-3.5" />
                  <span>Beat the Bots</span>
                </div>

                <h2 className="font-heading text-3xl sm:text-4xl lg:text-[42px] font-extrabold text-[#111827] tracking-tight leading-[1.15]">
                  Beat the Bots &amp; <br />
                  <span className="text-[#087F6E]">Land More Job Interviews</span>
                </h2>

                <p className="text-base text-[#526176] leading-relaxed font-normal">
                  Over 75% of resumes are discarded by automated applicant tracking filters before a human recruiter even sees them. RoleFuse identifies formatting traps, missing keywords, and section errors so your resume reaches decision makers.
                </p>

                <div className="space-y-3.5 text-sm text-[#374151]">
                  <div className="flex items-start gap-3">
                    <CheckCircle2 className="h-5 w-5 text-[#087F6E] shrink-0 mt-0.5" />
                    <span>Keyword Density Audit: Discover exactly which critical terms are missing from your target role</span>
                  </div>
                  <div className="flex items-start gap-3">
                    <CheckCircle2 className="h-5 w-5 text-[#087F6E] shrink-0 mt-0.5" />
                    <span>Formatting Error Detection: Eliminate multi-column layouts, tables, and unreadable graphics</span>
                  </div>
                  <div className="flex items-start gap-3">
                    <CheckCircle2 className="h-5 w-5 text-[#087F6E] shrink-0 mt-0.5" />
                    <span>Objective ATS Compatibility Score: Benchmark your resume against top commercial screening engines</span>
                  </div>
                </div>

                <div className="pt-2 w-full sm:w-auto">
                  <Link href="/ats-checker" className="w-full sm:w-auto block sm:inline-block">
                    <button className="w-full sm:w-auto h-12 bg-[#087F6E] hover:bg-[#075E53] text-white px-7 text-sm font-semibold rounded-xl shadow-xs transition-colors cursor-pointer flex items-center justify-center">
                      <span>Scan Your Resume Free</span>
                    </button>
                  </Link>
                </div>
              </ScrollFadeIn>
            </div>
          </div>

          {/* Secondary 4-Card Strength Grid (Retaining Platform Value Propositions) */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5 pt-4">
            {[
              {
                icon: Target,
                title: "ATS-First Design",
                desc: "Every rewrite targets the exact parsing criteria enterprise applicant tracking systems filter for.",
              },
              {
                icon: Zap,
                title: "30-Second Turnaround",
                desc: "No waiting or complex multi-step wizards. Just paste and generate a polished resume immediately.",
              },
              {
                icon: Shield,
                title: "100% Private & Safe",
                desc: "Your data is strictly confidential, encrypted, and never used to train third-party public models.",
              },
              {
                icon: Download,
                title: "PDF & DOCX Ready",
                desc: "Export clean, recruiter-approved documents formatted with standard ATS typography and margins.",
              },
            ].map(({ icon: Icon, title, desc }, i) => (
              <ScrollFadeIn key={title} delay={i * 80} direction="up" className="h-full">
                <div
                  className="bg-white border border-[#DCE7E9] p-6 rounded-2xl space-y-3 shadow-xs hover:border-[#087F6E]/40 hover:shadow-sm transition-all duration-200 h-full flex flex-col justify-between"
                >
                  <div className="space-y-3">
                    <div className="h-9 w-9 rounded-lg bg-teal-50 border border-teal-200/60 flex items-center justify-center text-[#087F6E]">
                      <Icon className="h-4.5 w-4.5" />
                    </div>
                    <div className="space-y-1.5">
                      <h4 className="font-heading font-bold text-[#111827] text-base">{title}</h4>
                      <p className="text-xs sm:text-[13px] text-[#526176] leading-relaxed font-normal">{desc}</p>
                    </div>
                  </div>
                </div>
              </ScrollFadeIn>
            ))}
          </div>

        </div>
      </section>

      {/* ── 4. STATS SECTION ─────────────────────────────────────────────────── */}
      <section className="py-16 md:py-24 border-b border-[#DCE7E9] bg-transparent">
        <div className="mx-auto max-w-[1536px] 2xl:max-w-[1680px] px-4 sm:px-8 lg:px-12">
          <ScrollFadeIn delay={60} direction="up" className="text-center mb-12 space-y-2.5">
            <span className="text-xs font-mono font-semibold uppercase tracking-widest text-[#087F6E]">
              By The Numbers
            </span>
            <h2 className="font-heading text-2xl sm:text-[30px] font-bold text-[#111827] tracking-tight">
              Trusted by Job Seekers Worldwide
            </h2>
            <p className="text-[#526176] text-sm sm:text-[15px] max-w-lg mx-auto leading-relaxed">
              Job seekers have landed interview callbacks using RoleFuse’s precision optimizations.
            </p>
          </ScrollFadeIn>

          <div className="grid grid-cols-2 lg:grid-cols-4 gap-5">
            {[
              { value: 200, suffix: "+", label: "Users Optimized", color: "#087F6E", sub: "Active job hunters" },
              { value: 50, suffix: "+", label: "Countries Represented", color: "#075E53", sub: "Global candidate reach" },
              { value: 94, suffix: "%", label: "Callback Rate", color: "#087F6E", sub: "Reported more interviews" },
              { value: 57, suffix: "+", label: "Avg. Score Lift", color: "#075E53", sub: "ATS points gained" },
            ].map(({ value, suffix, label, color, sub }, i) => (
              <ScrollFadeIn key={label} delay={i * 90} direction="up" className="h-full">
                <div
                  className="bg-white border border-[#DCE7E9] rounded-2xl p-6 text-center shadow-xs hover:border-[#087F6E]/40 transition-all duration-200 h-full flex flex-col justify-center"
                >
                  <div className="space-y-1">
                    <div className="text-2xl sm:text-3xl font-extrabold tracking-tight font-heading" style={{ color }}>
                      <AnimatedCounter from={0} to={value} duration={1800} suffix={suffix} />
                    </div>
                    <div className="text-xs sm:text-sm font-bold text-[#111827] mt-1.5">{label}</div>
                    <div className="text-[11px] text-[#526176] font-medium">{sub}</div>
                  </div>
                </div>
              </ScrollFadeIn>
            ))}
          </div>
        </div>
      </section>

      {/* ── 5. TOP COMPANIES & GLOBAL COUNTRIES MARQUEE ──────────────────────── */}
      <section className="py-20 border-b border-[#DCE7E9] bg-transparent">
        <div className="mx-auto max-w-[1536px] 2xl:max-w-[1680px] px-4 sm:px-8 lg:px-12 space-y-10">
          <ScrollFadeIn delay={60} direction="up" className="text-center space-y-2.5 max-w-3xl lg:max-w-4xl mx-auto">
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-teal-50 border border-teal-200/80 text-[#087F6E] text-xs font-semibold">
              <Globe2 className="h-3.5 w-3.5" />
              <span>Global Hiring Network</span>
            </div>
            <h2 className="font-heading text-xl sm:text-2xl md:text-[28px] font-bold text-[#111827] tracking-tight">
              Shortlisted at Leading Companies in 50+ Countries
            </h2>
            <p className="text-[#526176] text-xs sm:text-sm md:text-[15px] leading-relaxed">
              From Silicon Valley tech giants to high-growth international scale-ups, job seekers rely on RoleFuse to pass ATS filters and secure interview callbacks worldwide.
            </p>
          </ScrollFadeIn>

          {/* Row 1: Top Company Logos Marquee */}
          <ScrollFadeIn delay={140} direction="up" className="space-y-2">
            <div className="flex items-center justify-between px-2 text-xs font-semibold text-slate-500 uppercase tracking-wider">
              <span>Top Hiring Companies</span>
              <span className="text-[#087F6E] font-bold">Fortune 500 &amp; Tech Giants</span>
            </div>

            <div className="relative overflow-hidden py-1">
              <div
                className="absolute left-0 top-0 bottom-0 w-24 z-10 pointer-events-none"
                style={{ background: "linear-gradient(to right, #F8FAFB, transparent)" }}
              />
              <div
                className="absolute right-0 top-0 bottom-0 w-24 z-10 pointer-events-none"
                style={{ background: "linear-gradient(to left, #F8FAFB, transparent)" }}
              />

              <div className="flex animate-marquee gap-4 whitespace-nowrap">
                {GLOBAL_COMPANIES.concat(GLOBAL_COMPANIES).map((company, i) => {
                  const Logo = company.Logo;
                  return (
                    <div
                      key={`company-${i}`}
                      className="inline-flex items-center gap-3 px-5 py-3 rounded-2xl bg-white border border-[#DCE7E9] text-[#111827] hover:border-[#087F6E]/50 hover:shadow-xs transition-all shrink-0 cursor-default"
                    >
                      <div className="h-7 w-7 rounded-lg bg-slate-50 border border-slate-100 flex items-center justify-center p-1 shrink-0">
                        <Logo className="h-5 w-5" />
                      </div>
                      <div className="flex flex-col text-left">
                        <span className="font-bold text-sm text-[#111827] leading-tight">
                          {company.name}
                        </span>
                        <span className="text-[10px] text-[#087F6E] font-medium">
                          {company.tag}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </ScrollFadeIn>
        </div>
      </section>

      {/* ── 6. USER TESTIMONIALS ─────────────────────────────────────────────── */}
      <section className="py-20 md:py-28 border-b border-[#DCE7E9] bg-transparent">
        <div className="mx-auto max-w-[1536px] 2xl:max-w-[1680px] px-4 sm:px-8 lg:px-12">
          <ScrollFadeIn delay={60} direction="up" className="text-center mb-14 space-y-2.5">
            <span className="text-xs font-mono font-semibold uppercase tracking-widest text-[#087F6E]">
              Real Feedback
            </span>
            <h2 className="font-heading text-2xl sm:text-[30px] font-bold text-[#111827] tracking-tight">
              What Job Seekers Are Saying
            </h2>
            <p className="text-[#526176] text-sm sm:text-[15px] max-w-lg mx-auto leading-relaxed">
              Transparent feedback from professionals optimizing their careers with RoleFuse.
            </p>
          </ScrollFadeIn>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {[
              {
                name: "Arjun Sharma",
                role: "Software Engineer",
                country: "India",
                text: "My ATS score went from 42% to 89% in under 30 seconds. Got interview calls from 4 companies within a week. Absolutely game-changing!",
              },
              {
                name: "Priya Menon",
                role: "Data Analyst",
                country: "India",
                text: "RoleFuse rewrote my bullet points to match the target JD perfectly. I used to get zero callbacks. Now I have 3 interviews lined up.",
              },
              {
                name: "Rohan Gupta",
                role: "Full Stack Developer",
                country: "India",
                text: "The keyword matching is remarkably accurate. It identified 17 keywords I was missing and naturally integrated them into my project descriptions.",
              },
              {
                name: "Sarah Chen",
                role: "Product Manager",
                country: "Singapore",
                text: "I was skeptical at first, but the ATS score improvement was immediate and visible. The clean PDF export rendered flawlessly on every system.",
              },
              {
                name: "Rahul Verma",
                role: "DevOps Engineer",
                country: "India",
                text: "The job tracker and tailored cover letter generator keep my search completely organized. No other career tool comes close in execution.",
              },
              {
                name: "Ayesha Khan",
                role: "UI/UX Designer",
                country: "Pakistan",
                text: "Went from months of silent rejections to getting 2 solid offers in 3 weeks after optimizing with RoleFuse. The difference is night and day!",
              },
            ].map(({ name, role, country, text }, i) => (
              <ScrollFadeIn key={i} delay={i * 75} direction="up" className="h-full">
                <div
                  className="bg-white border border-[#DCE7E9] rounded-2xl p-6 sm:p-7 space-y-4 hover:border-[#087F6E]/40 shadow-xs hover:shadow-sm transition-all duration-200 h-full flex flex-col justify-between"
                >
                  <p className="text-[13px] sm:text-[14px] text-[#526176] leading-relaxed font-normal">
                    "{text}"
                  </p>
                  <div className="flex items-center gap-3 pt-3 border-t border-[#DCE7E9]">
                    <div className="h-8.5 w-8.5 rounded-full bg-[#087F6E] flex items-center justify-center text-white font-bold text-xs shrink-0">
                      {name[0]}
                    </div>
                    <div>
                      <div className="text-xs font-bold text-[#111827]">{name}</div>
                      <div className="text-[11px] text-[#526176]">
                        {role} • {country}
                      </div>
                    </div>
                  </div>
                </div>
              </ScrollFadeIn>
            ))}
          </div>
        </div>
      </section>

      {/* ── 7. COUNTRIES MARQUEE ─────────────────────────────────────────────── */}
      <section className="py-16 border-b border-[#DCE7E9] bg-transparent">
        <div className="mx-auto max-w-[1536px] 2xl:max-w-[1680px] px-4 sm:px-8 lg:px-12">
          <ScrollFadeIn delay={60} direction="up" className="text-center mb-10 space-y-2">
            <span className="text-xs font-mono font-semibold uppercase tracking-widest text-[#087F6E]">
              Global Reach
            </span>
            <h2 className="font-heading text-xl sm:text-2xl font-bold text-[#111827] tracking-tight">
              Launched Across the World
            </h2>
            <p className="text-[#526176] text-xs sm:text-sm max-w-md mx-auto leading-relaxed">
              Job seekers from over 30 countries use RoleFuse to land interviews faster.
            </p>
          </ScrollFadeIn>

          <ScrollFadeIn delay={140} direction="up" className="relative overflow-hidden">
            <div
              className="absolute left-0 top-0 bottom-0 w-24 z-10 pointer-events-none"
              style={{ background: "linear-gradient(to right, #F5FAFA, transparent)" }}
            />
            <div
              className="absolute right-0 top-0 bottom-0 w-24 z-10 pointer-events-none"
              style={{ background: "linear-gradient(to left, #F5FAFA, transparent)" }}
            />

            <div className="flex animate-marquee-reverse gap-5 whitespace-nowrap">
              {[
                { code: "IN", name: "India" },
                { code: "US", name: "USA" },
                { code: "GB", name: "UK" },
                { code: "DE", name: "Germany" },
                { code: "CA", name: "Canada" },
                { code: "AU", name: "Australia" },
                { code: "SG", name: "Singapore" },
                { code: "AE", name: "UAE" },
                { code: "JP", name: "Japan" },
                { code: "FR", name: "France" },
                { code: "BR", name: "Brazil" },
                { code: "NL", name: "Netherlands" },
                { code: "SE", name: "Sweden" },
                { code: "CH", name: "Switzerland" },
              ]
                .concat([
                  { code: "IN", name: "India" },
                  { code: "US", name: "USA" },
                  { code: "GB", name: "UK" },
                  { code: "DE", name: "Germany" },
                  { code: "CA", name: "Canada" },
                ])
                .map(({ code, name }, i) => (
                  <div
                    key={i}
                    className="inline-flex items-center gap-2.5 px-5 py-2.5 rounded-full bg-white border border-[#DCE7E9] text-[#111827] font-medium text-xs sm:text-sm hover:border-[#087F6E]/40 transition-all shrink-0 shadow-xs"
                  >
                    <CountryFlagSvg code={code} />
                    <span>{name}</span>
                  </div>
                ))}
            </div>
          </ScrollFadeIn>
        </div>
      </section>

      {/* ── 8. FAQ SECTION ───────────────────────────────────────────────────── */}
      <section id="faq" className="py-20 md:py-28 border-b border-[#DCE7E9] bg-transparent">
        <div className="mx-auto max-w-4xl lg:max-w-5xl 2xl:max-w-6xl px-4 sm:px-8 lg:px-12">
          <ScrollFadeIn delay={60} direction="up" className="text-center mb-12 space-y-2.5">
            <span className="text-xs font-mono font-semibold uppercase tracking-widest text-[#087F6E]">
              FAQ
            </span>
            <h2 className="font-heading text-2xl sm:text-[30px] font-bold text-[#111827] tracking-tight">
              Frequently Asked Questions
            </h2>
            <p className="text-[#526176] text-sm sm:text-[15px] max-w-lg mx-auto leading-relaxed">
              Everything you need to know about RoleFuse and our optimization process.
            </p>
          </ScrollFadeIn>

          <ScrollFadeIn delay={120} direction="up">
            <LandingFAQ />
          </ScrollFadeIn>
        </div>
      </section>

      {/* ── 9. FINAL CTA ─────────────────────────────────────────────────────── */}
      <section className="py-20 md:py-28 bg-transparent">
        <ScrollFadeIn delay={80} direction="up" className="mx-auto max-w-4xl lg:max-w-5xl 2xl:max-w-6xl px-4 sm:px-8 lg:px-12 text-center space-y-5">
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white border border-[#DCE7E9] text-[#075E53] text-xs font-semibold shadow-xs">
            <span className="h-2 w-2 rounded-full bg-[#087F6E] shrink-0" />
            <span>Free Forever Tier • No Credit Card Required</span>
          </div>

          <h2 className="font-heading text-2xl sm:text-[34px] font-extrabold text-[#111827] tracking-tight leading-[1.18]">
            Ready to Land More{" "}
            <span className="text-[#087F6E]">Interviews?</span>
          </h2>

          <p className="text-[#526176] text-sm sm:text-base max-w-lg mx-auto leading-relaxed font-normal">
            2 free resume optimizations every month. Start right now in your browser.
          </p>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-center gap-3 pt-2 w-full max-w-md mx-auto sm:max-w-none">
            <Link href={user ? "/dashboard" : "/auth/signup"} className="w-full sm:w-auto">
              <button className="w-full sm:w-auto h-11 sm:h-11.5 bg-[#087F6E] hover:bg-[#075E53] text-white px-7 text-sm sm:text-[14.5px] font-semibold flex items-center justify-center gap-2 rounded-md shadow-xs transition-colors cursor-pointer">
                {user ? (
                  <span>Go to Dashboard</span>
                ) : (
                  <span>Start For Free</span>
                )}
              </button>
            </Link>
          </div>
        </ScrollFadeIn>
      </section>

      <Footer />
    </div>
  );
}
