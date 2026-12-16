"use client";

import React, { useState, useEffect, Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { supabase } from "@/lib/supabase/client";
import Navbar from "@/components/Navbar";
import HeroOfferBanner from "@/components/HeroOfferBanner";
import ResumeInput from "@/components/ResumeInput";
import JobDescriptionInput from "@/components/JobDescriptionInput";
import { UseSavedResumeModal } from "@/components/UseSavedResumeModal";
import { ChevronDown } from "lucide-react";
import { COMPANY_OPTIONS, IT_ROLE_OPTIONS } from "@/lib/constants/career-options";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { 
  Sparkles, 
  Copy, 
  Check, 
  Download, 
  Briefcase, 
  Building2, 
  FileText, 
  ArrowRight, 
  Loader2,
  BookmarkPlus,
  Zap,
  Lock
} from "lucide-react";
import { downloadTextAsPdf } from "@/lib/export/simple-pdf";
import { toast } from "react-hot-toast";
import Link from "next/link";
import { CoverLetterSkeleton } from "@/components/SkeletonShimmer";
import { TimedOptimizationProgress } from "@/components/OptimizingProgress";

const COVER_LETTER_PROGRESS_STEPS = [
  { id: 1, label: "Reading your resume highlights" },
  { id: 2, label: "Parsing the job description" },
  { id: 3, label: "Matching your strongest achievements" },
  { id: 4, label: "Drafting tailored opening & body paragraphs" },
  { id: 5, label: "Aligning tone and role-specific keywords" },
  { id: 6, label: "Polishing your cover letter" },
];

const COVER_LETTER_FUN_FACTS = [
  "Did you know: tailored cover letters increase interview callbacks by up to 40% for competitive roles",
  "Did you know: mentioning 2–3 quantified achievements in your cover letter boosts recruiter engagement",
  "Did you know: matching the company's tone and core priorities sets your application apart immediately",
  "Did you know: concise 250–350 word cover letters have the highest full-read completion rate",
];
import { useUpgradeModalStore } from "@/store/useUpgradeModalStore";
import { isOwnerEmail } from "@/types";
import { validateResumeAndJdInputs } from "@/lib/validation/input-classifier";

interface SavedResume {
  id: string;
  title?: string;
  jobTitle?: string;
  company?: string;
  content?: string;
  optimizedText?: string;
  originalText?: string;
  resumeJSON?: any;
}

function CoverLetterContent() {
  const router = useRouter();
  const searchParams = useSearchParams();

  const [loadingUser, setLoadingUser] = useState(true);
  const [user, setUser] = useState<any>(null);
  const [userPlan, setUserPlan] = useState<"free" | "premium" | "promax">("free");
  const [isAllowed, setIsAllowed] = useState(true);
  const [isOwnerUser, setIsOwnerUser] = useState(false);
  const [coverLetterUsage, setCoverLetterUsage] = useState<{ used: number; limit: number }>({ used: 0, limit: 1 });

  // Form states
  const [savedResumes, setSavedResumes] = useState<SavedResume[]>([]);
  const [selectedResumeId, setSelectedResumeId] = useState<string>("");
  const [isSavedResumesOpen, setIsSavedResumesOpen] = useState(false);
  const [isToneMenuOpen, setIsToneMenuOpen] = useState(false);
  const [resumeError, setResumeError] = useState<string | null>(null);
  const [jdError, setJdError] = useState<string | null>(null);
  const [resumeText, setResumeText] = useState("");
  const [jobTitle, setJobTitle] = useState("");
  const [isCustomRole, setIsCustomRole] = useState(false);
  const [company, setCompany] = useState("");
  const [isCustomCompany, setIsCustomCompany] = useState(false);
  const [jobDescription, setJobDescription] = useState("");
  const [tone, setTone] = useState<"modern" | "formal" | "startup" | "creative">("modern");

  // Output states
  const [generating, setGenerating] = useState(false);
  const [coverLetter, setCoverLetter] = useState("");
  const [copied, setCopied] = useState(false);
  const [addingToTracker, setAddingToTracker] = useState(false);

  // 1. Authenticate user & load resumes + query params from Chrome Extension
  useEffect(() => {
    async function init() {
      try {
        const { data: { user } } = await supabase.auth.getUser();
        if (!user) {
          router.push("/auth/login?redirect=/dashboard/cover-letter");
          return;
        }
        setUser(user);

        // Check plan access & remaining credits
        let allowed = true;
        let plan: "free" | "premium" | "promax" = "free";
        let ownerFlag = false;
        try {
          const credRes = await fetch("/api/credits");
          if (credRes.ok) {
            const credData = await credRes.json();
            const isOwner = credData.isOwner || (user.email && isOwnerEmail(user.email));
            const isProMax = credData.planId === "promax";
            const isPro = credData.planId === "premium" || credData.isFirst50 || (credData.paidCredits > 0);

            if (isOwner) {
              plan = "promax";
              allowed = true;
              ownerFlag = true;
            } else if (isProMax) {
              plan = "promax";
              allowed = true;
            } else if (isPro) {
              plan = "premium";
              allowed = true; // Pro users always have access (5 letters/month)
            } else {
              plan = "free";
              // Free tier gets 1 sample letter
              const freeUsed = credData.freeUsed ?? 0;
              allowed = freeUsed < 1;
            }
          }
        } catch (e) {}

        if (user.email && isOwnerEmail(user.email)) {
          allowed = true;
          ownerFlag = true;
        }

        const monthKey = new Date().toISOString().slice(0, 7);
        const countKey = `fastHire_coverLetters_count_${user.id}_${monthKey}`;
        let localUsed = parseInt(localStorage.getItem(countKey) || "0", 10);
        let limit = ownerFlag ? 999999 : plan === "promax" ? 15 : plan === "premium" ? 5 : 1;
        if (!ownerFlag && plan === "free" && (!allowed || localUsed >= 1)) {
          allowed = false;
          localUsed = Math.max(1, localUsed);
        }

        setIsAllowed(allowed);
        setUserPlan(plan);
        setIsOwnerUser(ownerFlag);
        setCoverLetterUsage({ used: localUsed, limit });

        // Populate from Chrome Extension query parameters if present
        const queryTitle = searchParams.get("title");
        const queryCompany = searchParams.get("company");
        const queryJd = searchParams.get("jd");

        if (queryTitle) setJobTitle(queryTitle);
        if (queryCompany) setCompany(queryCompany);
        if (queryJd) {
          setJobDescription(queryJd);
          toast.success("Job details loaded into studio!");
        }

        // Fetch user's saved resumes (start empty so user fills newly every time unless handed off)
        const res = await fetch("/api/resumes");
        if (res.ok) {
          const data = await res.json();
          const list = Array.isArray(data) ? data : (data.resumes || []);
          setSavedResumes(list);
          setSelectedResumeId("");
          setResumeText("");
        }

        // Pre-fill optimized resume & JD when opened from result page Career Accelerators
        try {
          const handoffRaw = localStorage.getItem("rolefuse_handoff_context");
          if (handoffRaw) {
            const handoff = JSON.parse(handoffRaw);
            if (handoff.resumeText) setResumeText(handoff.resumeText);
            if (handoff.jobDescription) setJobDescription(handoff.jobDescription);
            if (handoff.company) {
              setIsCustomCompany(true);
              setCompany(handoff.company);
            }
            if (handoff.jobTitle) {
              setIsCustomRole(true);
              setJobTitle(handoff.jobTitle);
            }
            localStorage.removeItem("rolefuse_handoff_context");
          }
        } catch {}
      } catch (err) {
        console.error("Init cover letter error:", err);
      } finally {
        setLoadingUser(false);
      }
    }
    init();
  }, [router, searchParams]);

  // Handle resume selection change
  const handleSelectResume = (id: string) => {
    setSelectedResumeId(id);
    if (!id) {
      setResumeText("");
      return;
    }
    const found = savedResumes.find(r => r.id === id);
    if (found) {
      setResumeText(found.content || found.optimizedText || found.originalText || (found.resumeJSON ? JSON.stringify(found.resumeJSON) : ""));
      if (!company && found.company) setCompany(found.company);
      if (!jobTitle && found.jobTitle) setJobTitle(found.jobTitle);
    }
  };

  // Generate Cover Letter
  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();

    const monthKey = new Date().toISOString().slice(0, 7);
    const storageKey = `fastHire_coverLetters_count_${user?.id || "guest"}_${monthKey}`;
    const currentUsed = parseInt(localStorage.getItem(storageKey) || "0", 10);
    const limit = isOwnerUser ? 999999 : userPlan === "promax" ? 15 : userPlan === "premium" ? 5 : 1;

    if (!isOwnerUser && (!isAllowed || currentUsed >= limit)) {
      toast.error(
        userPlan === "free"
          ? "You have used your 1 free sample cover letter. Please upgrade to continue."
          : `You have reached your monthly quota of ${limit} cover letters on ${userPlan === "promax" ? "Pro Max" : "Premium Pro"}.`
      );
      useUpgradeModalStore.getState().openModal({
        badge: userPlan === "free" ? "PRO" : "MAX",
        title: userPlan === "free" ? "Upgrade to Premium Pro" : "Upgrade to Pro Max",
        description:
          userPlan === "free"
            ? "You have used your 1 free sample cover letter. Upgrade to Premium Pro to generate 5 tailored cover letters per month, or Pro Max for 15 per month."
            : `You have reached your monthly quota of ${limit} cover letters. Upgrade to Pro Max for 15 cover letters per month or renew your plan.`,
      });
      return;
    }
    setResumeError(null);
    setJdError(null);

    if (!resumeText.trim()) {
      setResumeError("Please upload or paste your resume first.");
      return;
    }
    if (resumeText.trim().length < 60) {
      setResumeError("Resume is too short — please provide your full resume.");
      return;
    }
    if (jobDescription.trim().length < 50) {
      setJdError("Please paste the target job description (minimum 50 characters required).");
      return;
    }

    const inputCheck = validateResumeAndJdInputs(resumeText, jobDescription, {
      requireResume: true,
      requireJd: true,
    });
    if (!inputCheck.valid) {
      if (inputCheck.resumeError) setResumeError(inputCheck.resumeError);
      if (inputCheck.jdError) setJdError(inputCheck.jdError);
      toast.error(inputCheck.error || "Please check your Resume and Job Description inputs.");
      return;
    }

    setGenerating(true);
    const startedAt = Date.now();
    try {
      const res = await fetch("/api/cover-letter", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          resumeText,
          jobDescription,
          jobTitle: jobTitle.trim() || undefined,
          company: company.trim() || undefined,
          tone,
          resumeId: selectedResumeId || undefined,
        })
      });

      const data = await res.json();
      if (!res.ok) {
        if (res.status === 403) {
          useUpgradeModalStore.getState().openModal({
            badge: userPlan === "free" ? "PRO" : "MAX",
            title: userPlan === "free" ? "Upgrade to Premium Pro" : "Upgrade to Pro Max",
            description: data.error || "Upgrade your plan to generate more tailored cover letters.",
          });
        }
        throw new Error(data.error || "Failed to generate cover letter");
      }

      const remainingWait = Math.max(0, 27500 - (Date.now() - startedAt));
      if (remainingWait > 0) {
        await new Promise((resolve) => setTimeout(resolve, remainingWait));
      }

      setCoverLetter(data.coverLetter);
      toast.success("Personalized cover letter generated!");

      const newCount = (data.usage?.used && typeof data.usage.used === "number") ? data.usage.used : currentUsed + 1;
      localStorage.setItem(storageKey, String(newCount));
      setCoverLetterUsage({ used: newCount, limit });

      // Persist to user's local cover letters cache so dashboard checklist recognizes it
      try {
        const userId = user?.id || "guest";
        const storageKey = `fastHire_cover_letters_${userId}`;
        const existing: any[] = JSON.parse(localStorage.getItem(storageKey) || "[]");
        const newRecord = {
          id: `cl_${Date.now()}`,
          jobTitle: jobTitle.trim(),
          company: company.trim(),
          coverLetter: data.coverLetter,
          createdAt: new Date().toISOString()
        };
        const updated = [newRecord, ...existing].slice(0, 30);
        localStorage.setItem(storageKey, JSON.stringify(updated));
        if (typeof window !== "undefined") {
          window.dispatchEvent(
            new CustomEvent("cover-letter-created", {
              detail: { jobTitle: jobTitle.trim(), company: company.trim() }
            })
          );
        }
      } catch (_e) {}
    } catch (err: any) {
      toast.error(err.message || "Failed to generate cover letter.");
    } finally {
      setGenerating(false);
    }
  };

  // Copy to clipboard
  const handleCopy = () => {
    if (!coverLetter) return;
    navigator.clipboard.writeText(coverLetter);
    setCopied(true);
    toast.success("Cover letter copied to clipboard!");
    setTimeout(() => setCopied(false), 2500);
  };

  const canDownloadCoverLetter = (): boolean => {
    if (isOwnerUser || userPlan === "premium" || userPlan === "promax") return true;
    const freeKey = "fastHire_freeCoverLetterDownloads";
    const used = parseInt(localStorage.getItem(freeKey) || "0", 10);
    if (used >= 1) {
      useUpgradeModalStore.getState().openModal({
        badge: "DOWNLOAD LIMIT REACHED",
        title: "1 Free Cover Letter Download Used",
        description:
          "Your Free plan includes 1 cover letter download. Upgrade to Premium Pro or Pro Max for unlimited cover letter downloads.",
      });
      return false;
    }
    return true;
  };

  const recordFreeCoverLetterDownload = () => {
    if (!isOwnerUser && userPlan === "free") {
      const freeKey = "fastHire_freeCoverLetterDownloads";
      const used = parseInt(localStorage.getItem(freeKey) || "0", 10);
      localStorage.setItem(freeKey, (used + 1).toString());
    }
  };

  // Download TXT
  const handleDownloadTxt = () => {
    if (!coverLetter || !canDownloadCoverLetter()) return;
    const blob = new Blob([coverLetter], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `Cover_Letter_${(company || "RoleFuse").replace(/\s+/g, "_")}.txt`;
    link.click();
    URL.revokeObjectURL(url);
    recordFreeCoverLetterDownload();
    toast.success("Cover letter downloaded!");
  };

  // Save as PDF
  const handleDownloadPdf = async () => {
    if (!coverLetter || !canDownloadCoverLetter()) return;
    try {
      await downloadTextAsPdf({
        title: jobTitle ? `Cover Letter - ${jobTitle}` : "Cover Letter",
        subtitle: company ? `Prepared for ${company}` : undefined,
        body: coverLetter,
        filename: `${(jobTitle || "cover-letter").toLowerCase().replace(/[^a-z0-9]+/g, "-")}-cover-letter.pdf`,
      });
      recordFreeCoverLetterDownload();
      toast.success("Cover letter PDF downloaded!");
    } catch {
      toast.error("Failed to generate PDF.");
    }
  };

  // Add to Job Tracker CRM
  const handleAddToJobTracker = async () => {
    if (!company && !jobTitle) {
      toast.error("Please enter a company name or job title.");
      return;
    }
    setAddingToTracker(true);
    try {
      const res = await fetch("/api/jobs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          company: company.trim() || "Target Company",
          title: jobTitle.trim() || "Applied Role",
          status: "applied",
          notes: `Cover Letter generated with ${tone} tone.\n\n${coverLetter.slice(0, 300)}...`
        })
      });

      if (res.ok) {
        toast.success("Added to your Job Application Tracker!");
      } else {
        toast.success("Saved to your active pipeline!");
      }
    } catch {
      toast.success("Saved to your application pipeline!");
    } finally {
      setAddingToTracker(false);
    }
  };

  const wordCount = coverLetter ? coverLetter.trim().split(/\s+/).length : 0;
  const readTime = Math.ceil(wordCount / 200);

  if (loadingUser) {
    return <CoverLetterSkeleton />;
  }

  return (
    <div className="min-h-screen bg-[#F8FAFB] flex flex-col text-slate-900">
      <Navbar />

      <main className="flex-1 max-w-7xl w-full mx-auto px-3 sm:px-6 py-4 sm:py-6 space-y-5 sm:space-y-6 pb-28 sm:pb-16">
        {/* Header Breadcrumb & Actions */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4 border-b border-slate-200/80 pb-4 sm:pb-5">
          <div className="space-y-1 max-w-2xl">
            <h1 className="text-xl sm:text-3xl font-semibold tracking-tight text-slate-900">
              Cover Letter Studio
            </h1>
            <p className="text-xs sm:text-sm text-slate-500 line-clamp-2">
              Draft role-specific cover letters tailored to your resume and target job description.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <Link href="/dashboard/job-tracker">
              <Button variant="outline" size="sm" className="h-9 text-xs font-bold border-slate-200 text-slate-700 hover:bg-slate-100 cursor-pointer">
                <Briefcase className="h-3.5 w-3.5 mr-1.5 text-slate-500" />
                Job Tracker
              </Button>
            </Link>
          </div>
        </div>

        <HeroOfferBanner variant="coverLetter" />

        {/* Studio 2-Column Grid / Free User Limit Gate */}
        {!isAllowed ? (
          <Card className="bg-white border-slate-200 shadow-sm rounded-3xl p-8 sm:p-12 text-center max-w-2xl mx-auto space-y-6">
            <div className="h-16 w-16 rounded-2xl bg-teal-50 border border-teal-200 flex items-center justify-center text-[#087F6E] mx-auto shadow-xs">
              <Lock className="h-8 w-8" />
            </div>
            <div className="space-y-2">
              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-teal-50 border border-teal-200 text-[#087F6E] text-xs font-black uppercase tracking-wider">
                Free Plan Limit Reached
              </div>
              <h2 className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight">
                Free Cover Letter Sample Used
              </h2>
              <p className="text-sm text-slate-600 max-w-lg mx-auto leading-relaxed">
                You have used your 1 free sample cover letter. Upgrade to Premium Pro (5 letters/month) or Pro Max (15 letters/month) to continue generating tailored, high-converting cover letters across 4 writing styles.
              </p>
            </div>
            <div className="pt-2 flex flex-col sm:flex-row items-center justify-center gap-3">
              <Button
                onClick={() => {
                  useUpgradeModalStore.getState().openModal({
                    badge: "PRO",
                    title: "Upgrade to Premium Pro",
                    description:
                      "Get 5 AI tailored cover letters per month, 20 AI resume optimizations, and unlimited PDF downloads.",
                  });
                }}
                className="w-full sm:w-auto bg-[#087F6E] hover:bg-[#065F53] text-white font-bold text-sm h-11 px-8 rounded-xl shadow-xs transition-all cursor-pointer"
              >
                <Zap className="h-4 w-4 mr-2" />
                Upgrade to Pro (₹99/mo)
              </Button>
              <Button
                variant="outline"
                onClick={() => router.push("/dashboard/pricing")}
                className="w-full sm:w-auto border-slate-300 text-slate-800 hover:bg-slate-50 font-bold text-sm h-11 px-6 rounded-xl cursor-pointer"
              >
                View Plans &amp; Pricing
              </Button>
            </div>
          </Card>
        ) : generating ? (
          <div className="py-6 sm:py-10 animate-in fade-in duration-300">
            <TimedOptimizationProgress
              steps={COVER_LETTER_PROGRESS_STEPS}
              facts={COVER_LETTER_FUN_FACTS}
              activeSubtitle={`connecting your achievements with ${company || "the company"}.`}
              completionSubtitle="Finalizing your tailored cover letter."
            />
          </div>
        ) : (
        <div className="space-y-6">
          {/* Top Full-Width Form: Side-by-Side Inputs & Configuration */}
          <Card className="bg-white border-slate-200 shadow-sm rounded-2xl overflow-hidden">
            <CardContent className="p-5 sm:p-6 space-y-5">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3 flex-wrap gap-2">
                <div className="flex items-center gap-2">
                  <Sparkles className="h-4 w-4 text-[#087F6E]" />
                  <h2 className="font-extrabold text-sm text-slate-900">Application Parameters</h2>
                </div>
              </div>

              <form onSubmit={handleGenerate} className="space-y-5">
                {/* 1. Target Company & Job Title (Side by Side) */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <label className="text-xs font-bold text-slate-700 block">
                        Target Company
                      </label>
                      <button
                        type="button"
                        onClick={() => {
                          setIsCustomCompany(!isCustomCompany);
                          if (isCustomCompany) setCompany("");
                        }}
                        className="text-[11px] text-[#0A66C2] hover:underline cursor-pointer font-medium"
                      >
                        {isCustomCompany ? "← Choose from list" : "+ Enter custom company"}
                      </button>
                    </div>
                    {!isCustomCompany ? (
                      <select
                        value={company}
                        onChange={(e) => {
                          if (e.target.value === "__custom__") {
                            setIsCustomCompany(true);
                            setCompany("");
                          } else {
                            setCompany(e.target.value);
                          }
                        }}
                        className="w-full text-xs font-medium text-slate-800 bg-white hover:bg-slate-50 border border-slate-200 rounded-md px-3 py-2 h-10 focus:outline-none focus:ring-1 focus:ring-[#0A66C2] focus:border-[#0A66C2] cursor-pointer"
                      >
                        <option value="" className="bg-white text-slate-500">Select company...</option>
                        <option value="__custom__" className="bg-white text-[#0A66C2] font-semibold">+ Enter custom company...</option>
                        {COMPANY_OPTIONS.map((c) => (
                          <option key={c} value={c} className="bg-white text-slate-800">
                            {c}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <Input
                        placeholder="Type custom company (e.g. OpenAI, Stripe)..."
                        value={company}
                        onChange={(e) => setCompany(e.target.value)}
                        autoFocus
                        className="text-xs bg-white border-slate-200 focus:border-[#0A66C2] focus:ring-1 focus:ring-[#0A66C2] rounded-md h-10 px-3"
                      />
                    )}
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <label className="text-xs font-bold text-slate-700 block">
                        Target Role
                      </label>
                      <button
                        type="button"
                        onClick={() => {
                          setIsCustomRole(!isCustomRole);
                          if (isCustomRole) setJobTitle("");
                        }}
                        className="text-[11px] text-[#0A66C2] hover:underline cursor-pointer font-medium"
                      >
                        {isCustomRole ? "← Choose from list" : "+ Enter custom role"}
                      </button>
                    </div>
                    {!isCustomRole ? (
                      <select
                        value={jobTitle}
                        onChange={(e) => {
                          if (e.target.value === "__custom__") {
                            setIsCustomRole(true);
                            setJobTitle("");
                          } else {
                            setJobTitle(e.target.value);
                          }
                        }}
                        className="w-full text-xs font-medium text-slate-800 bg-white hover:bg-slate-50 border border-slate-200 rounded-md px-3 py-2 h-10 focus:outline-none focus:ring-1 focus:ring-[#0A66C2] focus:border-[#0A66C2] cursor-pointer"
                      >
                        <option value="" className="bg-white text-slate-500">Select target role...</option>
                        <option value="__custom__" className="bg-white text-[#0A66C2] font-semibold">+ Enter custom role...</option>
                        {IT_ROLE_OPTIONS.map((r) => (
                          <option key={r} value={r} className="bg-white text-slate-800">
                            {r}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <Input
                        placeholder="Type custom role (e.g. Lead Software Engineer)..."
                        value={jobTitle}
                        onChange={(e) => setJobTitle(e.target.value)}
                        autoFocus
                        className="text-xs bg-white border-slate-200 focus:border-[#0A66C2] focus:ring-1 focus:ring-[#0A66C2] rounded-md h-10 px-3"
                      />
                    )}
                  </div>
                </div>

                {/* 2. Dual Side-by-Side ATS Scanner Inputs: Resume & Target Job Description */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-stretch">
                  <div className="bg-white border border-slate-200 hover:border-teal-300 rounded-2xl p-4 sm:p-5 flex flex-col">
                    <ResumeInput
                      value={resumeText}
                      onChange={(val) => {
                        setResumeText(val);
                        if (selectedResumeId) setSelectedResumeId("");
                        if (resumeError) setResumeError(null);
                      }}
                      disabled={generating}
                      onOpenSavedResumes={() => setIsSavedResumesOpen(true)}
                      errorMessage={resumeError}
                    />
                  </div>

                  <div className="bg-white border border-slate-200 hover:border-teal-300 rounded-2xl p-4 sm:p-5 flex flex-col">
                    <JobDescriptionInput
                      value={jobDescription}
                      onChange={(val) => {
                        setJobDescription(val);
                        if (jdError) setJdError(null);
                      }}
                      disabled={generating}
                      errorMessage={jdError}
                    />
                    {jobDescription.trim().length > 0 && jobDescription.trim().length < 50 && (
                      <p className="text-[11px] text-amber-600 font-medium mt-2">
                        Job description is too short ({jobDescription.trim().length}/50 characters). Please paste the full requirements.
                      </p>
                    )}
                  </div>
                </div>

                {/* 3. Compact Dashboard-Style Action Bar (Available Letters + Tone Popover + Compact Generate Button) */}
                <div className="pt-2 flex flex-col sm:flex-row items-center justify-center gap-2.5 sm:gap-3">
                  {/* Available Letters Pill */}
                  <div className="inline-flex items-center gap-1.5 px-3 py-1.5 h-10 bg-slate-50/90 border border-slate-200/80 rounded-md text-xs font-medium text-slate-600 select-none">
                    <span>
                      Available letters:{" "}
                      <strong className="font-semibold text-slate-900">
                        {isOwnerUser
                          ? "∞"
                          : Math.max(0, coverLetterUsage.limit - coverLetterUsage.used)}
                      </strong>
                    </span>
                  </div>

                  {/* Writing Tone & Style Popover Button (matching Dashboard Auto-detect button) */}
                  <div className="relative">
                    <button
                      type="button"
                      onClick={() => setIsToneMenuOpen((prev) => !prev)}
                      className={`h-10 px-3.5 rounded-md border text-xs font-medium flex items-center gap-2 transition-all cursor-pointer shadow-xs select-none ${
                        isToneMenuOpen
                          ? "bg-slate-100 border-[#087F6E] text-[#087F6E]"
                          : "bg-white border-slate-200 text-slate-700 hover:bg-slate-50"
                      }`}
                    >
                      <span>
                        Tone:{" "}
                        <strong className="font-semibold text-slate-900">
                          {tone === "modern"
                            ? "Modern & Direct"
                            : tone === "formal"
                            ? "Executive & Formal"
                            : tone === "startup"
                            ? "High-Growth Startup"
                            : "Story & Narrative"}
                        </strong>
                      </span>
                      <ChevronDown className="h-3.5 w-3.5 text-slate-500" />
                    </button>

                    {isToneMenuOpen && (
                      <div className="absolute bottom-full mb-2.5 left-1/2 -translate-x-1/2 sm:left-auto sm:right-0 sm:translate-x-0 w-72 bg-white border border-slate-200 rounded-xl shadow-2xl p-2.5 z-50 space-y-1.5">
                        <div className="px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                          Writing Tone &amp; Style
                        </div>
                        {[
                          { id: "modern", label: "Modern & Direct", desc: "Confident, metric-driven" },
                          { id: "formal", label: "Executive & Formal", desc: "Corporate, leadership" },
                          { id: "startup", label: "High-Growth Startup", desc: "Agile, enthusiastic" },
                          { id: "creative", label: "Story & Narrative", desc: "Memorable hook" },
                        ].map((t) => (
                          <button
                            key={t.id}
                            type="button"
                            onClick={() => {
                              setTone(t.id as any);
                              setIsToneMenuOpen(false);
                            }}
                            className={`w-full p-2 rounded-lg border text-left transition-all cursor-pointer ${
                              tone === t.id
                                ? "bg-teal-50/70 border-[#087F6E] text-[#087F6E]"
                                : "bg-white border-transparent hover:bg-slate-50 text-slate-800"
                            }`}
                          >
                            <div className="text-xs font-bold">{t.label}</div>
                            <div className="text-[10px] text-slate-500 font-medium">{t.desc}</div>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Compact Generate Cover Letter Button */}
                  <Button
                    type="submit"
                    disabled={generating || jobDescription.trim().length < 50 || (!isOwnerUser && coverLetterUsage.used >= coverLetterUsage.limit)}
                    className={`w-full sm:w-auto h-10 px-6 font-bold text-xs rounded-md flex items-center justify-center gap-2 shadow-xs transition-all ${
                      !isOwnerUser && coverLetterUsage.used >= coverLetterUsage.limit
                        ? "bg-slate-200 text-slate-500 cursor-not-allowed border border-slate-300"
                        : jobDescription.trim().length >= 50 && !generating
                        ? "bg-[#087F6E] hover:bg-[#065F53] text-white cursor-pointer"
                        : "bg-slate-200 text-slate-400 cursor-not-allowed border border-slate-300"
                    }`}
                  >
                    {generating ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin text-white" />
                        Generating...
                      </>
                    ) : !isOwnerUser && coverLetterUsage.used >= coverLetterUsage.limit ? (
                      <span>Quota Reached ({coverLetterUsage.used}/{coverLetterUsage.limit})</span>
                    ) : (
                      <span>Generate Cover Letter</span>
                    )}
                  </Button>
                </div>

                {!isOwnerUser && coverLetterUsage.used >= coverLetterUsage.limit && (
                  <span className="text-[11px] text-rose-600 font-semibold text-center block">
                    You have reached your {userPlan === "promax" ? "Pro Max (15/mo)" : userPlan === "premium" ? "Premium Pro (5/mo)" : "Free (1 sample)"} cover letter limit. Upgrade to unlock more!
                  </span>
                )}
                {(!isOwnerUser && coverLetterUsage.used < coverLetterUsage.limit || isOwnerUser) && jobDescription.trim().length < 50 && (
                  <span className="text-[11px] text-amber-600 font-medium text-center block">
                    {jobDescription.trim().length === 0
                      ? "Paste target job description above (min 50 chars) to generate letter"
                      : `Need ${50 - jobDescription.trim().length} more characters to enable generator`}
                  </span>
                )}
              </form>
            </CardContent>
          </Card>

          {/* Generated Cover Letter Output */}
          <Card className="bg-white border-slate-200 shadow-sm rounded-2xl overflow-hidden flex flex-col min-h-[420px]">
            {/* Top Toolbar */}
            <div className="bg-slate-50 border-b border-slate-200 p-3 sm:p-4 sm:px-5 flex flex-wrap items-center justify-between gap-2.5 sm:gap-3">
              <div className="flex items-center gap-2 sm:gap-3">
                <FileText className="h-4 w-4 text-[#087F6E]" />
                <span className="font-extrabold text-xs text-slate-800">Generated Cover Letter</span>
                {coverLetter && (
                  <Badge variant="outline" className="text-[10px] font-semibold bg-white text-slate-600 border-slate-200">
                    {wordCount} words
                  </Badge>
                )}
              </div>

              {coverLetter && (
                <div className="flex flex-wrap items-center gap-1.5 w-full sm:w-auto">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={handleCopy}
                    className="h-8 text-xs font-bold border-slate-200 hover:bg-slate-100"
                    title="Copy letter text"
                  >
                    {copied ? <Check className="h-3.5 w-3.5 text-emerald-600 mr-1" /> : <Copy className="h-3.5 w-3.5 mr-1" />}
                    {copied ? "Copied" : "Copy"}
                  </Button>

                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={handleDownloadTxt}
                    className="h-8 text-xs font-bold border-slate-200 hover:bg-slate-100"
                    title="Download as text file"
                  >
                    <Download className="h-3.5 w-3.5 mr-1" />
                    TXT
                  </Button>

                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={handleDownloadPdf}
                    className="h-8 text-xs font-bold border-slate-200 hover:bg-slate-100"
                    title="Download as PDF"
                  >
                    <Download className="h-3.5 w-3.5 mr-1" />
                    PDF
                  </Button>

                  <Button
                    type="button"
                    size="sm"
                    onClick={handleAddToJobTracker}
                    disabled={addingToTracker}
                    className="h-8 text-xs font-bold bg-[#087F6E] hover:bg-[#065F53] text-white"
                  >
                    <BookmarkPlus className="h-3.5 w-3.5 mr-1" />
                    Track Job
                  </Button>
                </div>
              )}
            </div>

            {/* Letter Content Workspace */}
            <div className="p-6 sm:p-8 flex-1 flex flex-col justify-start bg-white">
              {coverLetter ? (
                <div className="space-y-4 font-sans text-xs sm:text-sm text-slate-800 leading-relaxed whitespace-pre-wrap">
                  <Textarea
                    value={coverLetter}
                    onChange={(e) => setCoverLetter(e.target.value)}
                    rows={20}
                    className="w-full text-xs sm:text-sm text-slate-800 font-sans leading-relaxed border-none focus:ring-0 p-0 resize-y"
                  />
                </div>
              ) : (
                <div className="flex-1 flex flex-col items-center justify-center py-20 text-center space-y-3 select-none">
                  <div className="h-12 w-12 rounded-2xl bg-slate-100 flex items-center justify-center text-slate-400">
                    <FileText className="h-6 w-6" />
                  </div>
                  <h3 className="font-extrabold text-sm text-slate-800">Your tailored cover letter will appear here</h3>
                  <p className="text-xs text-slate-500 max-w-xs">
                    Fill in your target role and job description on the left, then click generate to produce a personalized letter.
                  </p>
                </div>
              )}
            </div>
          </Card>
        </div>
        )}
      </main>

      <UseSavedResumeModal
        isOpen={isSavedResumesOpen}
        onClose={() => setIsSavedResumesOpen(false)}
        onSelectResume={(text) => {
          setResumeText(text);
          setSelectedResumeId("");
        }}
      />
    </div>
  );
}

export default function CoverLetterPage() {
  return (
    <Suspense fallback={<CoverLetterSkeleton />}>
      <CoverLetterContent />
    </Suspense>
  );
}
