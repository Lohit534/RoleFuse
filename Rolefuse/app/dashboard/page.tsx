"use client";

import React, { useState, useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase/client";
import { useResumeStore } from "@/store/useResumeStore";
import Navbar from "@/components/Navbar";
import HeroOfferBanner from "@/components/HeroOfferBanner";
import ResumeInput from "@/components/ResumeInput";
import JobDescriptionInput from "@/components/JobDescriptionInput";
import KeywordBadges from "@/components/KeywordBadges";
import { RequirementGapChecklist } from "@/components/RequirementGapChecklist";
import { extractTechTerms, isTechnicalKeyword } from "@/lib/ats/keywords";
import ResumeViewer from "@/components/ResumeViewer";
import BulletImprover from "@/components/BulletImprover";
import { hasQuantifiedMetric, localScore, MAX_ATS_SCORE } from "@/lib/ats/scorer";
import { hasStrongActionVerb, extractScorableBullets, cleanBulletText } from "@/lib/ats/bullets";
// Removed LoadingOverlay import as user requested native background animation
import BulletEnrichmentModal, {
  WeakBullet,
} from "@/components/BulletEnrichmentModal";
import { enrichResumeWithAnswers } from "@/lib/resume-inspector";
import { DashboardSkeleton } from "@/components/SkeletonShimmer";
import { LinkedInIcon } from "@/components/icons/LinkedInIcon";
import { GeminiIcon } from "@/components/icons/GeminiIcon";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { ATSScore, isOwnerEmail } from "@/types";
import { generateUUID } from "@/lib/utils";
import { SAMPLE_RESUME_TEXT, SAMPLE_JD_TEXT } from "@/lib/sample-data";
import {
  Loader2,
  RefreshCw,
  History,
  ArrowLeft,
  Zap,
  Target,
  FileText,
  TrendingUp,
  ArrowRight,
  Lock,
  GraduationCap,
  Briefcase,
  X,
  ChevronDown,
  ChevronRight,
  Shield,
  FolderOpen,
  Check,
  CheckCircle2,
  AlertCircle,
  AlertTriangle,
  XCircle,
  Calendar,
  FileCheck2,
  Bell,
  BookmarkPlus,
  BookmarkCheck,
  RotateCcw,
  Smile,
  Search,
  MinusCircle,
} from "lucide-react";
import { showSiteMessage } from "@/store/useSiteMessageStore";
import Link from "next/link";
import CircleGauge from "@/components/CircleGauge";
import ScoreOrb from "@/components/ScoreOrb";
import ScrollFadeIn from "@/components/ScrollFadeIn";
import { UseSavedResumeModal } from "@/components/UseSavedResumeModal";
import PlaceholderFiller, {
  ResumePlaceholder,
} from "@/components/PlaceholderFiller";
import OptimizingProgress from "@/components/OptimizingProgress";
import FeedbackToast from "@/components/FeedbackToast";
import { useUpgradeModalStore } from "@/store/useUpgradeModalStore";
import { validateResumeAndJdInputs } from "@/lib/validation/input-classifier";

// Session storage & local storage persistence helpers for active optimization results
const ACTIVE_KEYS = {
  RESULT: "fastHire_activeOptimizationResult",
  BEFORE_SCORE: "fastHire_activeBeforeScore",
  AFTER_SCORE: "fastHire_activeAfterScore",
  RESUME_ID: "fastHire_activeResumeId",
  RESUME_TEXT: "fastHire_activeResumeText",
  JOB_DESCRIPTION: "fastHire_activeJobDescription",
  ROADMAP_CONTENT: "fastHire_activeRoadmapContent",
  COVER_LETTER: "fastHire_activeCoverLetter",
  TRACKER_ADDED: "fastHire_activeTrackerAdded",
  USER_ID: "fastHire_activeUserId",
};

function saveActiveSession(data: {
  result?: any;
  beforeScore?: any;
  afterScore?: any;
  resumeId?: string;
  resumeText?: string;
  jobDescription?: string;
  roadmapContent?: string | null;
  coverLetter?: string | null;
  trackerAdded?: boolean;
  userId?: string;
}) {
  if (typeof window === "undefined") return;
  try {
    if (data.result !== undefined && data.result !== null) {
      const val = JSON.stringify(data.result);
      sessionStorage.setItem(ACTIVE_KEYS.RESULT, val);
      localStorage.setItem(ACTIVE_KEYS.RESULT, val);
    }
    if (data.beforeScore !== undefined) {
      if (data.beforeScore) {
        const val = JSON.stringify(data.beforeScore);
        sessionStorage.setItem(ACTIVE_KEYS.BEFORE_SCORE, val);
        localStorage.setItem(ACTIVE_KEYS.BEFORE_SCORE, val);
      } else {
        sessionStorage.removeItem(ACTIVE_KEYS.BEFORE_SCORE);
        localStorage.removeItem(ACTIVE_KEYS.BEFORE_SCORE);
      }
    }
    if (data.afterScore !== undefined) {
      if (data.afterScore) {
        const val = JSON.stringify(data.afterScore);
        sessionStorage.setItem(ACTIVE_KEYS.AFTER_SCORE, val);
        localStorage.setItem(ACTIVE_KEYS.AFTER_SCORE, val);
      } else {
        sessionStorage.removeItem(ACTIVE_KEYS.AFTER_SCORE);
        localStorage.removeItem(ACTIVE_KEYS.AFTER_SCORE);
      }
    }
    if (data.resumeId !== undefined) {
      sessionStorage.setItem(ACTIVE_KEYS.RESUME_ID, data.resumeId || "");
      localStorage.setItem(ACTIVE_KEYS.RESUME_ID, data.resumeId || "");
    }
    // Input text and URLs are never stored: every time the user fills fresh inputs
    sessionStorage.removeItem(ACTIVE_KEYS.RESUME_TEXT);
    localStorage.removeItem(ACTIVE_KEYS.RESUME_TEXT);
    sessionStorage.removeItem(ACTIVE_KEYS.JOB_DESCRIPTION);
    localStorage.removeItem(ACTIVE_KEYS.JOB_DESCRIPTION);
    if (data.roadmapContent !== undefined) {
      if (data.roadmapContent) {
        sessionStorage.setItem(ACTIVE_KEYS.ROADMAP_CONTENT, data.roadmapContent);
        localStorage.setItem(ACTIVE_KEYS.ROADMAP_CONTENT, data.roadmapContent);
      } else {
        sessionStorage.removeItem(ACTIVE_KEYS.ROADMAP_CONTENT);
        localStorage.removeItem(ACTIVE_KEYS.ROADMAP_CONTENT);
      }
    }
    if (data.coverLetter !== undefined) {
      if (data.coverLetter) {
        sessionStorage.setItem(ACTIVE_KEYS.COVER_LETTER, data.coverLetter);
        localStorage.setItem(ACTIVE_KEYS.COVER_LETTER, data.coverLetter);
      } else {
        sessionStorage.removeItem(ACTIVE_KEYS.COVER_LETTER);
        localStorage.removeItem(ACTIVE_KEYS.COVER_LETTER);
      }
    }
    if (data.trackerAdded !== undefined) {
      const val = data.trackerAdded ? "true" : "false";
      sessionStorage.setItem(ACTIVE_KEYS.TRACKER_ADDED, val);
      localStorage.setItem(ACTIVE_KEYS.TRACKER_ADDED, val);
    }
    if (data.userId) {
      sessionStorage.setItem(ACTIVE_KEYS.USER_ID, data.userId);
      localStorage.setItem(ACTIVE_KEYS.USER_ID, data.userId);
    }
  } catch (e) {
    console.error("Failed to save active session:", e);
  }
}

function clearActiveSession() {
  if (typeof window === "undefined") return;
  Object.values(ACTIVE_KEYS).forEach((key) => {
    sessionStorage.removeItem(key);
    localStorage.removeItem(key);
  });
  localStorage.removeItem("fastHire_dashboard_draft_resume");
  localStorage.removeItem("fastHire_dashboard_draft_jd");
}

function loadActiveSession() {
  if (typeof window === "undefined") return null;
  try {
    const rawResult =
      sessionStorage.getItem(ACTIVE_KEYS.RESULT) ||
      localStorage.getItem(ACTIVE_KEYS.RESULT);
    if (!rawResult) return null;
    const result = JSON.parse(rawResult);
    if (!result || (!result.optimizedText && !result.resume)) return null;

    const rawBefore =
      sessionStorage.getItem(ACTIVE_KEYS.BEFORE_SCORE) ||
      localStorage.getItem(ACTIVE_KEYS.BEFORE_SCORE);
    const rawAfter =
      sessionStorage.getItem(ACTIVE_KEYS.AFTER_SCORE) ||
      localStorage.getItem(ACTIVE_KEYS.AFTER_SCORE);
    const resumeId =
      sessionStorage.getItem(ACTIVE_KEYS.RESUME_ID) ||
      localStorage.getItem(ACTIVE_KEYS.RESUME_ID);
    // Inputs are never prefilled with old data — start completely fresh
    const resumeText = "";
    const jobDescription = "";
    const roadmapContent =
      sessionStorage.getItem(ACTIVE_KEYS.ROADMAP_CONTENT) ||
      localStorage.getItem(ACTIVE_KEYS.ROADMAP_CONTENT);
    const coverLetter =
      sessionStorage.getItem(ACTIVE_KEYS.COVER_LETTER) ||
      localStorage.getItem(ACTIVE_KEYS.COVER_LETTER);
    const trackerAdded =
      sessionStorage.getItem(ACTIVE_KEYS.TRACKER_ADDED) ||
      localStorage.getItem(ACTIVE_KEYS.TRACKER_ADDED);
    const activeUserId =
      sessionStorage.getItem(ACTIVE_KEYS.USER_ID) ||
      localStorage.getItem(ACTIVE_KEYS.USER_ID);

    return {
      result,
      beforeScore: rawBefore ? JSON.parse(rawBefore) : null,
      afterScore: rawAfter ? JSON.parse(rawAfter) : null,
      resumeId: resumeId || null,
      resumeText: resumeText || "",
      jobDescription: jobDescription || "",
      roadmapContent: roadmapContent || null,
      coverLetter: coverLetter || null,
      trackerAdded: trackerAdded === "true",
      userId: activeUserId || null,
    };
  } catch (e) {
    console.error("Failed to load active session:", e);
    clearActiveSession();
    return null;
  }
}

function getScoreRingStyle(score: number) {
  if (score >= 75) {
    return {
      gradient: "from-[#087F6E] via-emerald-400 to-teal-300",
      textColor: "text-[#087F6E]",
    };
  }
  if (score >= 50) {
    return {
      gradient: "from-amber-500 via-amber-400 to-yellow-300",
      textColor: "text-amber-600",
    };
  }
  return {
    gradient: "from-rose-500 via-rose-400 to-orange-400",
    textColor: "text-rose-600",
  };
}

export default function DashboardPage() {
  const router = useRouter();

  const {
    resumeText,
    jobDescription,
    setResumeText,
    setJobDescription,
    reset: resetStore,
  } = useResumeStore();

  const [authLoading, setAuthLoading] = useState(true);
  const [optimizing, setOptimizing] = useState(false);
  const [progress, setProgress] = useState(0);
  const [loadingMessage, setLoadingMessage] = useState("");

  const [beforeScore, setBeforeScore] = useState<ATSScore | null>(null);
  const [afterScore, setAfterScore] = useState<ATSScore | null>(null);
  const [checkingScore, setCheckingScore] = useState(false);
  const [quickAtsScore, setQuickAtsScore] = useState<ATSScore | null>(null);
  const [optimizeResult, setOptimizeResult] = useState<any>(null);
  const [originalResumeSnapshot, setOriginalResumeSnapshot] = useState<string>("");
  const [refreshKey, setRefreshKey] = useState(0);

  const [instructions, setInstructions] = useState("");
  const [lengthOption, setLengthOption] = useState("Auto-detect");

  // Auto-detect Popover & Search State
  const [isAutoDetectOpen, setIsAutoDetectOpen] = useState(false);
  const [tagSearchQuery, setTagSearchQuery] = useState("");
  const autoDetectMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (
        autoDetectMenuRef.current &&
        !autoDetectMenuRef.current.contains(event.target as Node)
      ) {
        setIsAutoDetectOpen(false);
      }
    };
    if (isAutoDetectOpen) {
      document.addEventListener("mousedown", handleClickOutside);
    }
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, [isAutoDetectOpen]);

  const TAG_CATEGORIES = [
    {
      category: "Experience Level",
      tags: [
        { label: "[Fresher]", value: "Fresher", sub: "Under 5 yrs / 1 page" },
        { label: "[Experience]", value: "Experience", sub: "5-10+ yrs experience" },
      ],
    },
    {
      category: "Format & Length",
      tags: [
        { label: "[Auto-detect]", value: "Auto-detect", sub: "Let AI decide" },
        { label: "[Academic CV]", value: "Academic CV", sub: "PhD / research / academia" },
        { label: "[1 Page]", value: "1 Page", sub: "Strict 1-page format" },
        { label: "[2 Pages]", value: "2 Pages", sub: "Comprehensive 2-page format" },
      ],
    },
  ];

  const isTagActive = (val: string) => {
    if (val === "Fresher" || val === "1 Page") {
      return lengthOption === "Fresher" || lengthOption === "1 Page";
    }
    if (val === "Experience" || val === "2 Pages") {
      return lengthOption === "Experience" || lengthOption === "2 Pages";
    }
    return lengthOption === val;
  };

  const getAutoDetectLabel = () => {
    if (lengthOption === "Fresher" || lengthOption === "1 Page") return "Fresher";
    if (lengthOption === "Experience" || lengthOption === "2 Pages") return "Experience";
    if (lengthOption === "Academic CV") return "Academic CV";
    return "Auto-detect";
  };

  // User plan states
  const [user, setUser] = useState<any>(null);
  const [userPlan, setUserPlan] = useState<string>("free");
  const isOwner = userPlan === "owner" || (user?.email && isOwnerEmail(user.email));
  const [userCredits, setUserCredits] = useState<any>(null);
  const [trackerAdded, setTrackerAdded] = useState(false);
  const [isSavedToResumes, setIsSavedToResumes] = useState(false);
  const [savingToResumes, setSavingToResumes] = useState(false);

  const fetchUserCredits = async (userId?: string) => {
    try {
      const creditsRes = await fetch(`/api/credits?t=${Date.now()}`, { cache: "no-store" });
      if (creditsRes.ok) {
        const creditsData = await creditsRes.json();
        setUserCredits(creditsData);
        let plan = "free";
        if (creditsData.isOwner) {
          plan = "owner";
        } else if (creditsData.planId === "promax" && !creditsData.isFirst50) {
          plan = "promax";
        } else if (creditsData.planId === "premium" || creditsData.isFirst50 || creditsData.paidCredits > 0) {
          plan = "premium";
        } else {
          plan = creditsData.planId || "free";
        }
        setUserPlan(plan);
        const uid = userId || user?.id;
        if (uid) localStorage.setItem(`fastHire_plan_${uid}`, plan);
        if (typeof window !== "undefined") {
          window.dispatchEvent(new CustomEvent("credits-updated"));
        }
      }
    } catch (e) {
      // silent
    }
  };

  const handleSaveToResumes = async () => {
    if (!user) {
      showSiteMessage("error", "Please sign in to save resumes to your library.");
      return;
    }
    const textToSave = optimizeResult?.optimizedText || resumeText;
    if (!textToSave) {
      showSiteMessage("error", "No optimized resume text found to save.");
      return;
    }

    setSavingToResumes(true);
    try {
      const res = await fetch("/api/resumes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: generateUUID(),
          originalText: resumeText,
          optimizedText: textToSave,
          jobDescription: "", // Empty JD marks it as user's standalone resume in /dashboard/resumes
          jobTitle: optimizeResult?.jobTitle ? `${optimizeResult.jobTitle} (Optimized)` : "Target Role Resume",
          company: optimizeResult?.company || "General Application",
          scoreBefore: beforeScore?.overall || 50,
          scoreAfter: afterScore?.overall || 85,
          keywordsBefore: beforeScore?.foundKeywords?.length || 0,
          keywordsAfter: afterScore?.foundKeywords?.length || 10,
          impactBefore: beforeScore?.impactBullets || 0,
          impactAfter: afterScore?.impactBullets || 10,
          keywordsAdded: optimizeResult?.keywordsAdded || [],
        }),
      });

      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || "Failed to save to Resumes library.");
      }

      setIsSavedToResumes(true);
      showSiteMessage("success", "Saved to My Resumes! You can now view and edit it in My Resumes.");
    } catch (err: any) {
      showSiteMessage("error", err.message || "Failed to save resume.");
    } finally {
      setSavingToResumes(false);
    }
  };
  const [bulletImprovementsCount, setBulletImprovementsCount] = useState(0);
  const [currentResumeId, setCurrentResumeId] = useState<string | null>(null);
  // Placeholder filler state
  const [showPlaceholderFiller, setShowPlaceholderFiller] = useState(false);
  const [pendingPlaceholders, setPendingPlaceholders] = useState<
    ResumePlaceholder[]
  >([]);

  // Roadmap & Cover letter generator states
  const [selectedRoadmapSkills, setSelectedRoadmapSkills] = useState<string[]>(
    [],
  );
  const [roadmapContent, setRoadmapContent] = useState<string | null>(null);
  const [roadmapLoading, setRoadmapLoading] = useState(false);
  const [roadmapUsageCount, setRoadmapUsageCount] = useState<number>(0);
  const [coverLettersCount, setCoverLettersCount] = useState<number>(0);
  const [coverLetterGenerated, setCoverLetterGenerated] = useState<
    string | null
  >(null);
  const [generatingLetter, setGeneratingLetter] = useState(false);
  const [pdfGenerationStatus, setPdfGenerationStatus] = useState<string>("");
  const [isPrechecking, setIsPrechecking] = useState(false);
  const [activeOptimizationText, setActiveOptimizationText] = useState("");
  const [activeOptimizationInstructions, setActiveOptimizationInstructions] =
    useState("");
  const [showRoadmapAccordion, setShowRoadmapAccordion] = useState(false);
  const [showCoverLetterAccordion, setShowCoverLetterAccordion] =
    useState(false);
  const [resultsSubTab, setResultsSubTab] = useState<"roadmap" | "cover_letter">("roadmap");
  // Removed isAILoading state
  const [isSavedResumesOpen, setIsSavedResumesOpen] = useState(false);
  const resultsRef = useRef<HTMLDivElement>(null);

  // Bullet enrichment modal state
  const [weakBullets, setWeakBullets] = useState<WeakBullet[]>([]);
  const [showBulletModal, setShowBulletModal] = useState(false);
  const [pendingResumeText, setPendingResumeText] = useState("");
  const [showOneTimeFeedback, setShowOneTimeFeedback] = useState(false);
  const [isFeedbackOpen, setIsFeedbackOpen] = useState(false);
  const [validationMessage, setValidationMessage] = useState<string | null>(null);
  const [resumeError, setResumeError] = useState<string | null>(null);
  const [jdError, setJdError] = useState<string | null>(null);
  const [mismatchWarning, setMismatchWarning] = useState<{ score: number; jdRole: string } | null>(null);
  const sampleLoadedRef = useRef(false);

  const [viewMode, setViewMode] = useState<"result" | "editor">("editor");
  const [workspaceTab, setWorkspaceTab] = useState<"workspace" | "quickstarts">("workspace");
  const [quickstartSearch, setQuickstartSearch] = useState("");

  // Executive Overview Cards State (Latest Resume Scan & Job Tracker)
  const [latestScanInfo, setLatestScanInfo] = useState<{
    resumeId?: string;
    optimizedText?: string;
    score: number;
    jobTitle: string;
    company: string;
    searchabilityMatch: boolean;
    formattingMatch: boolean;
    skillsMatch: boolean;
    coverLetterStatus: "matched" | "unmatched" | "not_used";
    recruiterTipsMatch: boolean;
  }>({
    score: 40,
    jobTitle: "Software Engineer",
    company: "Company Name",
    searchabilityMatch: true,
    formattingMatch: true,
    skillsMatch: true,
    coverLetterStatus: "not_used",
    recruiterTipsMatch: true,
  });
  const [homeDownloading, setHomeDownloading] = useState<"pdf" | "docx" | null>(null);

  const handleHomeLatestDownload = async (
    e: React.MouseEvent,
    format: "pdf" | "docx"
  ) => {
    e.preventDefault();
    e.stopPropagation();
    if (!latestScanInfo.resumeId && !latestScanInfo.optimizedText) return;
    setHomeDownloading(format);
    try {
      const endpoint =
        format === "docx" ? "/api/export/docx" : "/api/export/pdf";
      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          resumeId: latestScanInfo.resumeId,
          text: latestScanInfo.optimizedText,
          jobTitle: latestScanInfo.jobTitle,
        }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => null);
        throw new Error(err?.error || `Failed to export ${format.toUpperCase()}`);
      }
      const blob = await res.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${(latestScanInfo.jobTitle || "resume").replace(/\s+/g, "-")}-optimized.${format}`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      window.URL.revokeObjectURL(url);
    } catch (err: any) {
      showSiteMessage("error", err?.message || `Failed to download ${format.toUpperCase()}.`);
    } finally {
      setHomeDownloading(null);
    }
  };

  // Listen for newly generated cover letters to dynamically update checklist
  useEffect(() => {
    const handleCoverLetterCreated = (e: any) => {
      const detail = e?.detail;
      const targetTitle = (latestScanInfo.jobTitle || "").toLowerCase().trim();
      const targetComp = (latestScanInfo.company || "").toLowerCase().trim();
      const genTitle = (detail?.jobTitle || "").toLowerCase().trim();
      const genComp = (detail?.company || "").toLowerCase().trim();

      const isMatch =
        (targetTitle && genTitle && (genTitle.includes(targetTitle) || targetTitle.includes(genTitle))) ||
        (targetComp && genComp && (genComp.includes(targetComp) || targetComp.includes(genComp))) ||
        (!targetTitle && !genTitle);

      setLatestScanInfo((prev) => ({
        ...prev,
        coverLetterStatus: isMatch ? "matched" : "unmatched",
      }));
    };
    window.addEventListener("cover-letter-created", handleCoverLetterCreated);
    return () => window.removeEventListener("cover-letter-created", handleCoverLetterCreated);
  }, [latestScanInfo.jobTitle, latestScanInfo.company]);

  const [jobTrackerStats, setJobTrackerStats] = useState<{
    total: number;
    saved: number;
    applied: number;
    interview: number;
    offer: number;
    nextInterview: string | null;
    latestJob?: string | null;
  }>({
    total: 0,
    saved: 0,
    applied: 0,
    interview: 0,
    offer: 0,
    nextInterview: null,
    latestJob: null,
  });

  useEffect(() => {
    const handleOpenEditor = () => {
      clearActiveSession();
      resetStore();
      setOptimizeResult(null);
      setBeforeScore(null);
      setAfterScore(null);
      setResumeText("");
      setJobDescription("");
      setTrackerAdded(false);
      setViewMode("editor");
      window.scrollTo({ top: 0, behavior: "smooth" });
    };
    window.addEventListener("open-optimize-editor", handleOpenEditor);
    return () => window.removeEventListener("open-optimize-editor", handleOpenEditor);
  }, [resetStore, setResumeText, setJobDescription]);

  useEffect(() => {
    if (sampleLoadedRef.current) return;

    // Check if prefill was requested from Resumes Page "Optimize Against Job" button
    const prefillResume = typeof window !== "undefined" ? localStorage.getItem("fastHire_dashboard_prefill_resume") : null;
    const prefillTitle = typeof window !== "undefined" ? localStorage.getItem("fastHire_dashboard_prefill_title") : null;
    const prefillCompany = typeof window !== "undefined" ? localStorage.getItem("fastHire_dashboard_prefill_company") : null;

    if (prefillResume) {
      sampleLoadedRef.current = true;
      setResumeText(prefillResume);
      localStorage.removeItem("fastHire_dashboard_prefill_resume");
      localStorage.removeItem("fastHire_dashboard_prefill_title");
      localStorage.removeItem("fastHire_dashboard_prefill_company");
      setViewMode("editor");
      showSiteMessage("success", "Resume loaded for optimization!");
      return;
    }

    // Check if sample data was requested from landing page or query
    const isPendingSample =
      typeof window !== "undefined" &&
      localStorage.getItem("fastHire_pendingSample");
    const sampleResume =
      typeof window !== "undefined" &&
      localStorage.getItem("fastHire_sampleResume");
    const sampleJD =
      typeof window !== "undefined" &&
      localStorage.getItem("fastHire_sampleJD");
    const hasSampleQuery =
      typeof window !== "undefined" &&
      new URLSearchParams(window.location.search).get("sample") === "true";

    if (isPendingSample === "true" || hasSampleQuery) {
      sampleLoadedRef.current = true;
      clearActiveSession();
      setResumeText(sampleResume || SAMPLE_RESUME_TEXT);
      setJobDescription(sampleJD || SAMPLE_JD_TEXT);
      // Clean up sample storage once loaded into state
      localStorage.removeItem("fastHire_pendingSample");
      localStorage.removeItem("fastHire_sampleResume");
      localStorage.removeItem("fastHire_sampleJD");
      // Clean up URL so a page refresh clears sample data
      if (
        typeof window !== "undefined" &&
        window.location.search.includes("sample")
      ) {
        window.history.replaceState({}, "", "/dashboard");
      }
    } else {
      const activeSession = loadActiveSession();
      if (activeSession) {
        sampleLoadedRef.current = true;
        setOptimizeResult(activeSession.result);
        if (activeSession.result?.originalText) setOriginalResumeSnapshot(activeSession.result.originalText);
        if (activeSession.beforeScore) setBeforeScore(activeSession.beforeScore);
        if (activeSession.afterScore) setAfterScore(activeSession.afterScore);
        if (activeSession.resumeId) setCurrentResumeId(activeSession.resumeId);
        if (activeSession.roadmapContent) setRoadmapContent(activeSession.roadmapContent);
        if (activeSession.coverLetter) setCoverLetterGenerated(activeSession.coverLetter);
        if (activeSession.trackerAdded) setTrackerAdded(true);
        // Form inputs always stay fresh and empty for the candidate
        setResumeText("");
        setJobDescription("");
      } else {
        setResumeText("");
        setJobDescription("");
      }
      // Ensure any lingering draft keys from past sessions are permanently wiped
      if (typeof window !== "undefined") {
        localStorage.removeItem("fastHire_dashboard_draft_resume");
        localStorage.removeItem("fastHire_dashboard_draft_jd");
        localStorage.removeItem(ACTIVE_KEYS.JOB_DESCRIPTION);
        sessionStorage.removeItem(ACTIVE_KEYS.JOB_DESCRIPTION);
      }
    }
  }, [setResumeText, setJobDescription]);

  useEffect(() => {
    async function checkAuth() {
      try {
        const { data, error } = await supabase.auth.getUser();
        if (error || !data?.user) {
          showSiteMessage("error", "Please sign in to continue.");
          const hasSample =
            typeof window !== "undefined" &&
            (new URLSearchParams(window.location.search).get("sample") ===
              "true" ||
              localStorage.getItem("fastHire_pendingSample") === "true");
          router.push(hasSample ? "/auth/login?sample=true" : "/auth/login");
          return;
        }

        // Email verification guard: block unconfirmed email accounts
        const isEmailProvider =
          data.user.app_metadata?.provider === "email" ||
          data.user.identities?.[0]?.provider === "email";
        if (isEmailProvider && !data.user.email_confirmed_at) {
          showSiteMessage(
            "error",
            "Please verify your email address before accessing your dashboard.",
          );
          await supabase.auth.signOut();
          router.push("/auth/login?error=email-not-confirmed");
          return;
        }

        setUser(data.user);
        if (typeof window !== "undefined") {
          const monthKey = new Date().toISOString().slice(0, 7);
          const rmKey = `fastHire_roadmaps_count_${data.user.id}_${monthKey}`;
          const clKey = `fastHire_coverLetters_count_${data.user.id}_${monthKey}`;
          setRoadmapUsageCount(parseInt(localStorage.getItem(rmKey) || "0", 10));
          setCoverLettersCount(parseInt(localStorage.getItem(clKey) || "0", 10));
        }
        // If restored session belonged to a different user, clear it
        const savedUserId =
          (typeof window !== "undefined" &&
            (sessionStorage.getItem(ACTIVE_KEYS.USER_ID) ||
              localStorage.getItem(ACTIVE_KEYS.USER_ID))) ||
          null;
        if (savedUserId && savedUserId !== data.user.id) {
          clearActiveSession();
          resetStore();
          setOptimizeResult(null);
          setBeforeScore(null);
          setAfterScore(null);
        }
        // Fallback cached plan (real plan & credits load below before clearing authLoading)
        const cachedPlan = localStorage.getItem(
          `fastHire_plan_${data.user.id}`,
        );
        if (cachedPlan) {
          setUserPlan(cachedPlan);
        }

        // Load Job Tracker counts for overview card
        try {
          let validJobs: any[] = [];
          const storedJobsStr = localStorage.getItem(`fastHire_jobs_${data.user.id}`);
          if (storedJobsStr) {
            try {
              const parsed = JSON.parse(storedJobsStr);
              if (Array.isArray(parsed)) {
                validJobs = parsed.filter(
                  (j: any) => j && typeof j === "object" && (String(j.company || "").trim() || String(j.title || "").trim())
                );
              }
            } catch (e) {}
          }

          // If local storage is empty, restore from Supabase account user_metadata
          const cloudJobs = data.user.user_metadata?.tracked_jobs;
          if (Array.isArray(cloudJobs) && cloudJobs.length > 0) {
            const validCloud = cloudJobs.filter(
              (j: any) => j && typeof j === "object" && (String(j.company || "").trim() || String(j.title || "").trim())
            );
            if (validJobs.length === 0) {
              validJobs = validCloud;
              localStorage.setItem(`fastHire_jobs_${data.user.id}`, JSON.stringify(validCloud));
            } else if (validCloud.length > validJobs.length) {
              const idMap = new Map<string, any>();
              for (const j of validCloud) idMap.set(j.id, j);
              for (const j of validJobs) idMap.set(j.id, j);
              validJobs = Array.from(idMap.values());
              localStorage.setItem(`fastHire_jobs_${data.user.id}`, JSON.stringify(validJobs));
            }
          } else if (validJobs.length > 0) {
            supabase.auth.updateUser({ data: { tracked_jobs: validJobs } }).catch(() => {});
          }

          const totalCount = validJobs.length;
          const savedCount = validJobs.filter((j: any) => j.status === "wishlist" || j.status === "saved").length;
          const appliedCount = validJobs.filter((j: any) => j.status === "applied").length;
          const interviewCount = validJobs.filter((j: any) => j.status === "interviewing" || j.status === "interview").length;
          const offerCount = validJobs.filter((j: any) => j.status === "offered" || j.status === "offer").length;
          const upcoming = validJobs.find((j: any) => (j.status === "interviewing" || j.status === "interview") && j.date);
          const latest = validJobs[0];

          setJobTrackerStats({
            total: totalCount,
            saved: savedCount,
            applied: appliedCount,
            interview: interviewCount,
            offer: offerCount,
            nextInterview: upcoming ? upcoming.date : null,
            latestJob: latest ? `${latest.title || "Job"} at ${latest.company || "Company"}` : null,
          });
        } catch (e) {}

        // Load Latest Scan Information for overview card
        try {
          const cachedHistory = localStorage.getItem(`fastHire_history_cache_${data.user.id}`);
          if (cachedHistory) {
            const historyList = JSON.parse(cachedHistory);
            if (Array.isArray(historyList) && historyList.length > 0) {
              const latest = historyList[0];
              const scoreVal = typeof latest.scoreAfter === "number" ? latest.scoreAfter : (typeof latest.scoreBefore === "number" ? latest.scoreBefore : 40);

              // Check cover letter status: not_used vs matched vs unmatched
              let clStatus: "matched" | "unmatched" | "not_used" = "not_used";
              try {
                const targetTitle = (latest.jobTitle || "").toLowerCase().trim();
                const targetComp = (latest.company || "").toLowerCase().trim();
                const directCl = typeof window !== "undefined" && latest.id ? localStorage.getItem(`fastHire_coverLetter_${latest.id}`) : null;

                if (directCl || latest.coverLetter) {
                  clStatus = "matched";
                } else {
                  const clRaw = localStorage.getItem(`fastHire_cover_letters_${data.user.id}`);
                  if (clRaw) {
                    const clList = JSON.parse(clRaw);
                    if (Array.isArray(clList) && clList.length > 0) {
                      const matched = clList.find((cl: any) => {
                        const clTitle = (cl.jobTitle || "").toLowerCase().trim();
                        const clComp = (cl.company || "").toLowerCase().trim();
                        const titleMatch = targetTitle && clTitle && (clTitle.includes(targetTitle) || targetTitle.includes(clTitle));
                        const compMatch = targetComp && clComp && (clComp.includes(targetComp) || targetComp.includes(clComp));
                        return titleMatch || compMatch;
                      });

                      clStatus = matched ? "matched" : "unmatched";
                    }
                  }
                }
              } catch (_e) {}

              // Dynamic checks based on real score and metrics
              const skillsPass = scoreVal >= 70 || (latest.keywordsAfter && latest.keywordsAfter >= 2);
              const searchabilityPass = scoreVal >= 60;
              const formattingPass = scoreVal >= 50;
              const recruiterTipsPass = scoreVal >= 65;

              setLatestScanInfo({
                resumeId: latest.id,
                optimizedText: latest.optimizedText || latest.originalText || "",
                score: scoreVal,
                jobTitle: latest.jobTitle || "Software Engineer",
                company: latest.company || "Target Company",
                searchabilityMatch: searchabilityPass,
                formattingMatch: formattingPass,
                skillsMatch: skillsPass,
                coverLetterStatus: clStatus,
                recruiterTipsMatch: recruiterTipsPass,
              });
            }
          }
        } catch (e) {}

        // Fetch plan/credits details safely before revealing dashboard UI
        await fetchUserCredits(data.user.id);
        setAuthLoading(false);
      } catch (err) {
        // silent — auth check failed, redirecting
        router.push("/auth/login");
      }
    }
    checkAuth();
  }, [router]);

  // Live listener to keep Job Tracker counts on dashboard updated in real-time
  useEffect(() => {
    if (!user?.id) return;
    const syncStats = () => {
      try {
        let validJobs: any[] = [];
        const storedJobsStr = localStorage.getItem(`fastHire_jobs_${user.id}`);
        if (storedJobsStr) {
          try {
            const parsed = JSON.parse(storedJobsStr);
            if (Array.isArray(parsed)) {
              validJobs = parsed.filter(
                (j: any) => j && typeof j === "object" && (String(j.company || "").trim() || String(j.title || "").trim())
              );
            }
          } catch (e) {}
        }
        if (validJobs.length === 0 && Array.isArray(user.user_metadata?.tracked_jobs)) {
          validJobs = user.user_metadata.tracked_jobs.filter(
            (j: any) => j && typeof j === "object" && (String(j.company || "").trim() || String(j.title || "").trim())
          );
        }
        const totalCount = validJobs.length;
        const savedCount = validJobs.filter((j: any) => j.status === "wishlist" || j.status === "saved").length;
        const appliedCount = validJobs.filter((j: any) => j.status === "applied").length;
        const interviewCount = validJobs.filter((j: any) => j.status === "interviewing" || j.status === "interview").length;
        const offerCount = validJobs.filter((j: any) => j.status === "offered" || j.status === "offer").length;
        const upcoming = validJobs.find((j: any) => (j.status === "interviewing" || j.status === "interview") && j.date);
        const latest = validJobs[0];

        setJobTrackerStats({
          total: totalCount,
          saved: savedCount,
          applied: appliedCount,
          interview: interviewCount,
          offer: offerCount,
          nextInterview: upcoming ? upcoming.date : null,
          latestJob: latest ? `${latest.title || "Job"} at ${latest.company || "Company"}` : null,
        });
      } catch (e) {
        setJobTrackerStats({
          total: 0,
          saved: 0,
          applied: 0,
          interview: 0,
          offer: 0,
          nextInterview: null,
          latestJob: null,
        });
      }
    };

    window.addEventListener("focus", syncStats);
    window.addEventListener("storage", syncStats);
    window.addEventListener("fastHire_jobs_updated", syncStats);
    return () => {
      window.removeEventListener("focus", syncStats);
      window.removeEventListener("storage", syncStats);
      window.removeEventListener("fastHire_jobs_updated", syncStats);
    };
  }, [user?.id]);

  // Listen for SIGNED_OUT event so that logging out never leaves user on /dashboard
  useEffect(() => {
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event: any) => {
      if (event === "SIGNED_OUT") {
        const isMobile =
          typeof window !== "undefined" &&
          (window.innerWidth < 768 ||
            /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(
              navigator.userAgent
            ));
        window.location.href = isMobile ? "/auth/login" : "/";
      }
    });

    return () => {
      subscription.unsubscribe();
    };
  }, []);

  const runAIAutoImprove = async (
    targetResumeText = resumeText,
    optimizationInstructions = instructions,
  ) => {
    if (!targetResumeText.trim() || !jobDescription.trim()) {
      setValidationMessage("Please provide both resume text and job description.");
      return;
    }
    setValidationMessage(null);

    setActiveOptimizationText(targetResumeText);
    setActiveOptimizationInstructions(optimizationInstructions);
    setOriginalResumeSnapshot(targetResumeText);
    setOptimizing(true);
    setBeforeScore(null);
    setAfterScore(null);
    setOptimizeResult(null);
    setTrackerAdded(false);
    setBulletImprovementsCount(0);
    clearActiveSession();

    // Clear detail view states
    setRoadmapContent(null);
    setSelectedRoadmapSkills([]);
    setCoverLetterGenerated(null);
    setShowRoadmapAccordion(false);
    setShowCoverLetterAccordion(false);
  };

  const handleOptimizationComplete = (data: any) => {
    const finalData = {
      ...data,
      originalText: data.originalText || originalResumeSnapshot || activeOptimizationText,
    };
    setOptimizeResult(finalData);
    setViewMode("result");

    // Store resumeId so subsequent bullet improvements can patch the history record
    const targetResumeId = data?.resumeId || data?.id;
    if (targetResumeId) {
      setCurrentResumeId(targetResumeId);
    }

    // Scores returned from the pipeline
    if (data.scoreBefore) setBeforeScore(data.scoreBefore);
    if (data.scoreAfter) setAfterScore(data.scoreAfter);

    setShowPlaceholderFiller(false);
    setPendingPlaceholders([]);

    setOptimizing(false);

    // Refresh user credit balance in real time so UI immediately reflects deducted credit
    if (typeof window !== "undefined" && data?.creditsRemaining !== undefined) {
      window.dispatchEvent(
        new CustomEvent("credits-updated", {
          detail: { creditsRemaining: data.creditsRemaining },
        })
      );
    }
    fetchUserCredits();

    // Save active optimization session so page reload / refresh keeps the result view intact
    saveActiveSession({
      result: finalData,
      beforeScore: data.scoreBefore || null,
      afterScore: data.scoreAfter || null,
      resumeId: targetResumeId || undefined,
      resumeText: activeOptimizationText || originalResumeSnapshot || "", // Store the original text for accurate diff highlights
      // Persist jobDescription so bullet-improve re-scoring works after page reload
      jobDescription: jobDescription || data.jobDescription || "",
      trackerAdded: false,
      userId: user?.id,
    });

    // Update Latest Scan overview card immediately
    const scoreVal = data.scoreAfter?.overall || 85;
    const skillsPass = scoreVal >= 70 || (data.scoreAfter?.foundKeywords && data.scoreAfter.foundKeywords.length >= 2);
    const searchabilityPass = scoreVal >= 60;
    const formattingPass = scoreVal >= 50;
    const recruiterTipsPass = scoreVal >= 65;

    let clStatus: "matched" | "unmatched" | "not_used" = coverLetterGenerated ? "matched" : "not_used";
    try {
      if (user?.id) {
        const clRaw = localStorage.getItem(`fastHire_cover_letters_${user.id}`);
        if (clRaw) {
          const list = JSON.parse(clRaw);
          if (Array.isArray(list) && list.length > 0) {
            const scanRole = (finalData.jobTitle || finalData.detectedRole || "").toLowerCase().trim();
            const scanComp = (finalData.company || finalData.detectedCompany || "").toLowerCase().trim();

            const found = list.find((cl: any) => {
              const clTitle = (cl.jobTitle || "").toLowerCase().trim();
              const clComp = (cl.company || "").toLowerCase().trim();
              return (scanRole && clTitle && (clTitle.includes(scanRole) || scanRole.includes(clTitle))) ||
                     (scanComp && clComp && (clComp.includes(scanComp) || scanComp.includes(clComp)));
            });

            clStatus = (found || coverLetterGenerated) ? "matched" : "unmatched";
          }
        }
      }
    } catch (_e) {}

    setLatestScanInfo({
      score: scoreVal,
      jobTitle: finalData.jobTitle || finalData.detectedRole || "Target Role",
      company: finalData.company || finalData.detectedCompany || "Target Company",
      searchabilityMatch: searchabilityPass,
      formattingMatch: formattingPass,
      skillsMatch: skillsPass,
      coverLetterStatus: clStatus,
      recruiterTipsMatch: recruiterTipsPass,
    });

    // Clear input fields and draft states so after optimization inputs are reset cleanly
    setResumeText("");
    setJobDescription("");
    setActiveOptimizationText("");
    setActiveOptimizationInstructions("");
    try {
      localStorage.removeItem(ACTIVE_KEYS.RESUME_TEXT);
      sessionStorage.removeItem(ACTIVE_KEYS.RESUME_TEXT);
      localStorage.removeItem(ACTIVE_KEYS.JOB_DESCRIPTION);
      sessionStorage.removeItem(ACTIVE_KEYS.JOB_DESCRIPTION);
      localStorage.removeItem("fastHire_dashboard_draft_resume");
      localStorage.removeItem("fastHire_dashboard_draft_jd");
    } catch {}

    // Small delay before scrolling to results
    setTimeout(() => {
      if (resultsRef.current) {
        resultsRef.current.scrollIntoView({
          behavior: "smooth",
          block: "start",
        });
      }
    }, 100);
  };

  const handleCheckAtsScore = async () => {
    setValidationMessage(null);
    setResumeError(null);
    setJdError(null);

    if (!resumeText?.trim()) {
      setResumeError("Please upload or paste your resume first.");
      return;
    }
    if (resumeText.trim().length < 60) {
      setResumeError("Resume is too short — please provide your full resume.");
      return;
    }
    if (!jobDescription?.trim()) {
      setJdError("Please paste the target job description or fetch from URL.");
      return;
    }
    if (jobDescription.trim().length < 50) {
      setJdError("Job description is too short (minimum 50 characters required).");
      return;
    }

    const inputCheck = validateResumeAndJdInputs(resumeText, jobDescription, {
      requireResume: true,
      requireJd: true,
    });
    if (!inputCheck.valid) {
      if (inputCheck.resumeError) setResumeError(inputCheck.resumeError);
      if (inputCheck.jdError) setJdError(inputCheck.jdError);
      return;
    }

    setCheckingScore(true);
    try {
      const res = await fetch("/api/score", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ resumeText, jobDescription }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to calculate ATS score.");
      }
      setQuickAtsScore(data);
    } catch (err: any) {
      showSiteMessage("error", err.message || "Failed to check ATS score.");
    } finally {
      setCheckingScore(false);
    }
  };

  const handleOptimize = async () => {
    setValidationMessage(null);
    setResumeError(null);
    setJdError(null);

    // Priority 1: Resume field validation (shown inside the Resume box)
    if (!resumeText?.trim()) {
      setResumeError("Please upload or paste your resume first.");
      return;
    }
    if (resumeText.trim().length < 60) {
      setResumeError("Resume is too short — please provide your full resume.");
      return;
    }

    // Priority 2: Job Description field validation (shown inside the JD box)
    if (!jobDescription?.trim()) {
      setJdError("Please paste the target job description or fetch from URL.");
      return;
    }
    if (jobDescription.trim().length < 50) {
      setJdError("Job description is too short (minimum 50 characters required).");
      return;
    }

    const inputCheck = validateResumeAndJdInputs(resumeText, jobDescription, {
      requireResume: true,
      requireJd: true,
    });
    if (!inputCheck.valid) {
      if (inputCheck.resumeError) setResumeError(inputCheck.resumeError);
      if (inputCheck.jdError) setJdError(inputCheck.jdError);
      return;
    }

    const hasAvailableCredits =
      (userCredits?.paidCredits && userCredits.paidCredits > 0) ||
      (userCredits?.freeRemaining && userCredits.freeRemaining > 0);

    const isOwner = userPlan === "owner" || (user?.email && isOwnerEmail(user.email));

    if (!isOwner && userCredits && !hasAvailableCredits) {
      useUpgradeModalStore.getState().openModal({
        badge: "UPGRADE REQUIRED",
        title: "All Credits Used — Please Upgrade",
        description:
          userPlan === "free"
            ? "You have used your free optimizations (none remaining). Upgrade to Premium Pro (20 optimizations) or Pro Max (90 optimizations) to continue."
            : `You have used all credits in your ${userPlan === "premium" ? "Premium Pro" : "Pro Max"} plan (none remaining). Upgrade or renew now to continue optimizing resumes.`,
      });
      return;
    }

    const extractJdRoleTitle = (jd: string): string => {
      const explicit = jd.match(/(?:job\s*title|role|position|title)\s*[:\-]\s*([^\n\r,;]+)/i);
      if (explicit?.[1]) return explicit[1].trim().slice(0, 60);
      const firstLine = jd
        .split(/\r?\n/)
        .map((l) => l.trim())
        .find((l) => l.length >= 3 && l.length <= 65 && !/^(about|we are|overview|summary|requirements|responsibilities)/i.test(l));
      return firstLine || "this target role";
    };

    const quickCheck = localScore(resumeText, jobDescription);
    const isPoorMatch =
      quickCheck.overall < 48 ||
      (quickCheck.keywordMatch < 35 && quickCheck.semanticMatch < 50);
    if (isPoorMatch) {
      setMismatchWarning({
        score: quickCheck.overall,
        jdRole: extractJdRoleTitle(jobDescription),
      });
      return;
    }

    // Launch the ongoing optimization pipeline directly!
    // Any missing metrics are detected & queried seamlessly in the middle of progress.
    runAIAutoImprove(resumeText, instructions);
  };

  const handleBulletEnrichmentSubmit = (answers: Record<string, string>) => {
    setShowBulletModal(false);

    const enrichmentLines = weakBullets
      .map((b) => {
        const ans = answers[b.id]?.trim();
        if (ans) {
          return `[User Added Metric for "${b.originalBullet}"]: ${ans}`;
        }
        return null;
      })
      .filter(Boolean);

    let enriched = pendingResumeText;
    if (enrichmentLines.length > 0) {
      enriched += `\n\n--- USER SUPPLEMENTAL METRICS (integrate these into the exact bullets) ---\n${enrichmentLines.join("\n")}`;
    }

    runAIAutoImprove(enriched, instructions);
  };

  const handleBulletEnrichmentCancel = () => {
    setShowBulletModal(false);
    runAIAutoImprove(pendingResumeText, instructions);
  };

  const handleReset = () => {
    clearActiveSession();
    resetStore();
    setInstructions("");
    setLengthOption("Auto-detect");
    setBeforeScore(null);
    setAfterScore(null);
    setOptimizeResult(null);
    setOriginalResumeSnapshot("");
    setCurrentResumeId(null);
    setTrackerAdded(false);
    setBulletImprovementsCount(0);
    // silent clear — user can see the cleared workspace
  };

  const handleReScoreBefore = async (
    newText: string,
    currentImprovementsCount?: number,
    wasBulletImproved?: boolean,
  ) => {
    const impCount = currentImprovementsCount ?? bulletImprovementsCount;
    const targetId =
      currentResumeId || optimizeResult?.resumeId || optimizeResult?.id;

    try {
      let newScoreData: any = null;

      // Use jobDescription from state, or fall back to optimizeResult.jobDescription (persisted in result)
      const effectiveJD =
        jobDescription?.trim() ||
        optimizeResult?.jobDescription?.trim() ||
        "";

      try {
        const afterRes = await fetch("/api/score", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            resumeText: newText,
            jobDescription: effectiveJD,
            scoreBefore: beforeScore?.overall,
            bulletImprovementsCount: impCount,
          }),
        });
        if (afterRes.ok) {
          newScoreData = await afterRes.json();
        }
      } catch (scoreErr) {
        console.error("Score refresh error:", scoreErr);
      }

      // Guard: bullet improvement must never lower the score, and must dynamically reward verified bullet improvements
      if (newScoreData) {
        const prevOverall = afterScore?.overall || optimizeResult?.scoreAfter?.overall || 0;
        const prevImpact = afterScore?.impactBullets || optimizeResult?.scoreAfter?.impactBullets || 0;
        const prevKeyword = afterScore?.keywordMatch || optimizeResult?.scoreAfter?.keywordMatch || 0;

        if (wasBulletImproved) {
          // Candidate explicitly applied a verified bullet improvement (with metric + action verb)
          // Compute dynamic increment based on total bullet count (e.g. 18 / total bullets = +2 to +4 pts)
          const bulletCount = Math.max(1, newScoreData.totalBulletsCount || 6);
          const dynamicBoost = Math.max(2, Math.min(4, Math.round(18 / bulletCount)));

          newScoreData.overall = Math.min(MAX_ATS_SCORE, Math.max(newScoreData.overall, prevOverall + dynamicBoost));
          newScoreData.keywordMatch = Math.max(prevKeyword, newScoreData.keywordMatch);
          newScoreData.impactBullets = Math.min(100, Math.max(
            prevImpact + dynamicBoost * 3,
            newScoreData.impactBullets
          ));

          showSiteMessage("success", `Bullet updated! ATS Score increased to ${newScoreData.overall}% (+${dynamicBoost} pts)`);
        } else if (prevOverall > 0 && newScoreData.overall < prevOverall) {
          newScoreData.overall = prevOverall;
          newScoreData.keywordMatch = Math.max(prevKeyword, newScoreData.keywordMatch);
          newScoreData.impactBullets = Math.max(prevImpact, newScoreData.impactBullets);
        }
      }

      const dynamicScore = newScoreData || afterScore;
      setAfterScore(dynamicScore);

      // Immediately reflect improved text & dynamic score in local optimizeResult state
      setOptimizeResult((prev: any) => {
        const updated = prev
          ? {
              ...prev,
              optimizedText: newText,
              scoreAfter: dynamicScore,
              resumeId: targetId || prev.resumeId,
            }
          : prev;
        if (updated) {
          saveActiveSession({
            result: updated,
            afterScore: dynamicScore,
            resumeId: targetId || undefined,
            userId: user?.id,
          });
        }
        return updated;
      });

      // Persist updated scoreAfter and optimizedText to history DB via PATCH
      if (targetId && dynamicScore?.overall) {
        try {
          const { data: sessionData } = await supabase.auth.getSession();
          const accessToken = sessionData?.session?.access_token;
          const headers: Record<string, string> = {
            "Content-Type": "application/json",
          };
          if (accessToken) {
            headers["Authorization"] = `Bearer ${accessToken}`;
          }

          await fetch("/api/history", {
            method: "PATCH",
            headers,
            body: JSON.stringify({
              resumeId: targetId,
              scoreAfter: dynamicScore.overall,
              optimizedText: newText,
            }),
          });
        } catch (patchErr) {
          console.error("Failed to patch history:", patchErr);
        }

        // Also update the local storage history cache so navigating to History immediately reflects the improvement
        if (user?.id) {
          try {
            const cacheKey = `fastHire_history_cache_${user.id}`;
            const cachedStr = localStorage.getItem(cacheKey);
            if (cachedStr) {
              const cached = JSON.parse(cachedStr);
              if (Array.isArray(cached)) {
                const updated = cached.map((r: any) =>
                  r.id === targetId
                    ? {
                        ...r,
                        scoreAfter: dynamicScore.overall,
                        optimizedText: newText,
                      }
                    : r,
                );
                localStorage.setItem(cacheKey, JSON.stringify(updated));
              }
            }
          } catch {}
        }
      }
    } catch (e) {
      console.error("Error updating score and history:", e);
    }
  };

  const handleAddToTracker = async () => {
    if (!user || !optimizeResult) return;
    const currentJobsString =
      localStorage.getItem(`fastHire_jobs_${user.id}`) || "[]";
    let currentJobs: any[] = [];
    try {
      currentJobs = JSON.parse(currentJobsString);
      if (!Array.isArray(currentJobs)) currentJobs = [];
    } catch (e) {
      currentJobs = [];
    }
    if (currentJobs.length === 0 && Array.isArray(user.user_metadata?.tracked_jobs)) {
      currentJobs = user.user_metadata.tracked_jobs;
    }

    const newJob = {
      id: Math.random().toString(36).substr(2, 9),
      company: optimizeResult.company || "General Application",
      title: optimizeResult.jobTitle || "Optimized Resume",
      date: new Date().toISOString().split("T")[0],
      status: "applied" as const,
      notes: "Added automatically from optimization results screen.",
    };

    const updatedJobs = [newJob, ...currentJobs];
    localStorage.setItem(
      `fastHire_jobs_${user.id}`,
      JSON.stringify(updatedJobs),
    );
    window.dispatchEvent(new Event("fastHire_jobs_updated"));
    try {
      await supabase.auth.updateUser({
        data: { tracked_jobs: updatedJobs },
      });
    } catch (e) {}

    setTrackerAdded(true);
    saveActiveSession({
      trackerAdded: true,
      userId: user?.id,
    });
  };

  const availableSkills = React.useMemo(() => {
    return Array.from(new Set([
      ...(optimizeResult?.keywordsAdded || []),
      ...(afterScore?.missingKeywords || []),
      ...extractTechTerms(jobDescription || ""),
      ...extractTechTerms(optimizeResult?.optimizedText || "")
    ]))
      .filter((s) => s && s.length > 1 && isTechnicalKeyword(s))
      .slice(0, 16);
  }, [optimizeResult, afterScore, jobDescription]);

  const currentResumeText = optimizeResult?.optimizedText || resumeText || "";
  const scorableBullets = React.useMemo(() => {
    return extractScorableBullets(currentResumeText);
  }, [currentResumeText]);

  const bulletsNeedingImprovementCount = React.useMemo(() => {
    return scorableBullets.filter((b) => {
      const clean = cleanBulletText(b.rawLine);
      const hasVerb = hasStrongActionVerb(clean);
      const hasMetric = hasQuantifiedMetric(clean);
      return !hasVerb || !hasMetric;
    }).length;
  }, [scorableBullets]);

  const handleOptimizeAnother = () => {
    clearActiveSession();
    resetStore();
    setOptimizeResult(null);
    setBeforeScore(null);
    setAfterScore(null);
    setOriginalResumeSnapshot("");
    setResumeText("");
    setJobDescription("");
    setInstructions("");
    setSelectedRoadmapSkills([]);
    setRoadmapContent(null);
    setCoverLetterGenerated(null);
    setTrackerAdded(false);
    setIsSavedToResumes(false);
    setViewMode("editor");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const toggleRoadmapSkill = (skill: string) => {
    if (selectedRoadmapSkills.includes(skill)) {
      setSelectedRoadmapSkills(
        selectedRoadmapSkills.filter((s) => s !== skill),
      );
    } else {
      if (selectedRoadmapSkills.length >= 3) {
        showSiteMessage(
          "error",
          "You can select up to 3 skills for your comprehensive roadmap.",
        );
        return;
      }
      setSelectedRoadmapSkills([...selectedRoadmapSkills, skill]);
    }
  };

  const handleGenerateRoadmap = async () => {
    const isOwner =
      userPlan === "owner" || (user?.email && isOwnerEmail(user.email));
    if (userPlan === "free" && !isOwner) {
      useUpgradeModalStore.getState().openModal({
        badge: "PRO",
        title: "Unlock AI Skill Learning Roadmaps",
        description:
          "Skills learning roadmaps are a Pro & Pro Max feature. Please upgrade your plan to unlock instant career roadmaps!",
      });
      return;
    }

    if (selectedRoadmapSkills.length === 0) {
      showSiteMessage(
        "error",
        "Please select at least 1 skill (up to 3) to generate your roadmap.",
      );
      return;
    }

    if (!isOwner) {
      const monthKey = new Date().toISOString().slice(0, 7); // "YYYY-MM"
      const limit = userPlan === "premium" ? 5 : 15;
      const storageKey = `fastHire_roadmaps_count_${user?.id || "anon"}_${monthKey}`;
      const currentCount = parseInt(
        localStorage.getItem(storageKey) || "0",
        10,
      );

      if (currentCount >= limit) {
        useUpgradeModalStore.getState().openModal({
          badge: "PRO",
          title: "Roadmap Quota Reached",
          description: `You have reached your monthly limit of ${limit} roadmaps for the ${userPlan === "premium" ? "Premium Pro" : "Pro Max"} plan. Upgrade to unlock more roadmaps and 90 optimizations/month.`,
        });
        return;
      }
      localStorage.setItem(storageKey, (currentCount + 1).toString());
    }

    setRoadmapLoading(true);
    setRoadmapContent(null);
    try {
      const res = await fetch("/api/skill-roadmap", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          skills: selectedRoadmapSkills,
          jobTitle: optimizeResult?.jobTitle,
          company: optimizeResult?.company,
          jobDescription: jobDescription || optimizeResult?.jobDescription,
          resumeText: optimizeResult?.optimizedText || resumeText
        }),
      });
      const data = await res.json();
      if (!res.ok || data.error) {
        throw new Error(data.error || "Failed to generate roadmap.");
      }
      const content: string = data.roadmap;
      setRoadmapContent(content);
      const newRmUsage = data.usage?.used ?? (roadmapUsageCount + 1);
      setRoadmapUsageCount(newRmUsage);
      saveActiveSession({
        roadmapContent: content,
        userId: user?.id,
      });

      const targetId = currentResumeId || optimizeResult?.resumeId || optimizeResult?.id;
      if (targetId) {
        if (typeof window !== "undefined") {
          localStorage.setItem(`fastHire_roadmap_${targetId}`, content);
        }
        try {
          const { data: sessionData } = await supabase.auth.getSession();
          const accessToken = sessionData?.session?.access_token;
          const headers: Record<string, string> = { "Content-Type": "application/json" };
          if (accessToken) headers["Authorization"] = `Bearer ${accessToken}`;

          fetch("/api/history", {
            method: "PATCH",
            headers,
            body: JSON.stringify({ resumeId: targetId, roadmap: content }),
          }).catch(() => {});
        } catch (_e) {}
      }
    } catch (e: any) {
      showSiteMessage("error", e?.message || "Failed to generate learning roadmap.");
    } finally {
      setRoadmapLoading(false);
    }
  };

  const handleGenerateCoverLetter = async () => {
    const isOwner =
      userPlan === "owner" || (user?.email && isOwnerEmail(user.email));
    if (!isOwner) {
      const monthKey = new Date().toISOString().slice(0, 7); // "YYYY-MM"
      const limit = userPlan === "free" ? 1 : userPlan === "premium" ? 5 : 15;
      const storageKey = `fastHire_coverLetters_count_${user?.id || "anon"}_${monthKey}`;
      const currentCount = parseInt(
        localStorage.getItem(storageKey) || "0",
        10,
      );

      if (currentCount >= limit) {
        useUpgradeModalStore.getState().openModal({
          badge: "PRO",
          title: "Cover Letter Limit Reached",
          description: `You have reached your limit of ${limit} cover letters for the ${userPlan === "free" ? "Free" : userPlan === "premium" ? "Premium Pro" : "Pro Max"} plan. Please upgrade to unlock more cover letters and 90 optimizations/month.`,
        });
        return;
      }
      localStorage.setItem(storageKey, (currentCount + 1).toString());
    }

    setGeneratingLetter(true);
    try {
      const targetId = currentResumeId || optimizeResult?.resumeId || optimizeResult?.id;
      const res = await fetch("/api/cover-letter", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          resumeText: optimizeResult?.optimizedText || resumeText,
          jobDescription,
          jobTitle: optimizeResult?.jobTitle,
          company: optimizeResult?.company,
          resumeId: targetId || undefined,
        }),
      });

      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.error || "Failed to generate cover letter.");
      }

      const data = await res.json();
      setCoverLetterGenerated(data.coverLetter);
      const newClUsage = data.usage?.used ?? (coverLettersCount + 1);
      setCoverLettersCount(newClUsage);
      saveActiveSession({
        coverLetter: data.coverLetter,
        userId: user?.id,
      });

      // Update Latest Scan overview checklist tick mark immediately
      setLatestScanInfo((prev) => ({
        ...prev,
        coverLetterStatus: "matched",
      }));

      const activeJobRole = optimizeResult?.jobTitle || latestScanInfo.jobTitle || "Target Role";
      const activeJobComp = optimizeResult?.company || latestScanInfo.company || "Target Company";

      if (user?.id) {
        try {
          const storageKey = `fastHire_cover_letters_${user.id}`;
          const existing = JSON.parse(localStorage.getItem(storageKey) || "[]");
          const newRecord = {
            id: `cl_${Date.now()}`,
            jobTitle: activeJobRole,
            company: activeJobComp,
            coverLetter: data.coverLetter,
            createdAt: new Date().toISOString(),
          };
          localStorage.setItem(storageKey, JSON.stringify([newRecord, ...existing].slice(0, 30)));
        } catch (_e) {}
      }

      if (typeof window !== "undefined") {
        window.dispatchEvent(
          new CustomEvent("cover-letter-created", {
            detail: { jobTitle: activeJobRole, company: activeJobComp },
          })
        );
      }

      if (targetId) {
        if (typeof window !== "undefined") {
          localStorage.setItem(`fastHire_coverLetter_${targetId}`, data.coverLetter);
        }
        try {
          const { data: sessionData } = await supabase.auth.getSession();
          const accessToken = sessionData?.session?.access_token;
          const headers: Record<string, string> = { "Content-Type": "application/json" };
          if (accessToken) headers["Authorization"] = `Bearer ${accessToken}`;

          fetch("/api/history", {
            method: "PATCH",
            headers,
            body: JSON.stringify({ resumeId: targetId, coverLetter: data.coverLetter }),
          }).catch(() => {});
        } catch (_e) {}
      }
    } catch (e: any) {
      showSiteMessage("error", e.message || "Failed to generate cover letter.");
    } finally {
      setGeneratingLetter(false);
    }
  };

  if (authLoading) {
    return <DashboardSkeleton />;
  }

  const hasResults = !optimizing && (optimizeResult || beforeScore);
  const showResults = hasResults && optimizeResult && viewMode === "result";
  const delta =
    afterScore && beforeScore ? afterScore.overall - beforeScore.overall : 0;

  const isScoreLow = (afterScore?.overall ?? 0) < 75;
  const shouldShowBulletImprover = bulletsNeedingImprovementCount > 0;

  return (
    <div className="flex flex-col min-h-screen bg-transparent text-[#111827] font-sans">
      <Navbar refreshKey={refreshKey} />

      <main className="relative flex-1 mx-auto max-w-[1280px] w-full px-0 pt-1 sm:pt-2 pb-4 sm:pb-6">

        {/* ── LOADING OVERLAY ─────────────────────────────────────── */}
        {optimizing && (
          <div className="fixed inset-0 bg-white/98 z-50 flex items-start sm:items-center justify-center p-3 sm:p-4 select-none overflow-y-auto min-h-screen">
            <div className="w-full max-w-[560px] mx-auto py-4 sm:py-6 my-auto">
              <OptimizingProgress
                onComplete={handleOptimizationComplete}
                onError={(err) => {
                  showSiteMessage("error", err);
                  setOptimizing(false);
                }}
                resumeText={activeOptimizationText || resumeText}
                jobDescription={jobDescription}
                instructions={activeOptimizationInstructions || instructions}
                lengthOption={lengthOption}
              />
            </div>
          </div>
        )}

        {/* Results header or editor title block */}
        {showResults ? (
          <div className="mb-6 bg-white border border-slate-200 rounded-2xl p-4 sm:p-6 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 select-none">
            {/* Score improvement headline */}
            <div className="space-y-1.5">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md bg-teal-50 border border-teal-200 text-[11px] font-semibold text-teal-800">
                  <CheckCircle2 className="h-3.5 w-3.5 text-teal-600" />
                  <span>ATS Audit Complete</span>
                </span>
                {optimizeResult?.jobTitle && (
                  <span className="text-xs font-medium text-slate-500 truncate max-w-[260px] sm:max-w-sm">
                    {optimizeResult.jobTitle}
                    {optimizeResult.company ? ` · ${optimizeResult.company}` : ""}
                  </span>
                )}
              </div>
              <div className="flex items-center gap-2.5 flex-wrap">
                <h1 className="text-xl sm:text-2xl font-bold text-[#111827] tracking-tight">
                  Score improved{" "}
                  <span className="text-slate-500">
                    {beforeScore?.overall ?? 0}%
                  </span>{" "}
                  to{" "}
                  <span className="text-[#087F6E]">
                    {afterScore?.overall ?? 0}%
                  </span>
                </h1>
                {delta > 0 && (
                  <span className="text-xs font-semibold px-2.5 py-0.5 rounded-md bg-emerald-50 text-emerald-700 border border-emerald-200">
                    +{delta} pts
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-500 leading-relaxed">
                Tailored to your target role with aligned keywords, structured formatting, and quantified impact bullets.
              </p>
            </div>
            {/* Actions — clean rectangle buttons */}
            <div className="flex flex-wrap items-center gap-2 w-full lg:w-auto shrink-0">
              <Button
                onClick={() => {
                  if (trackerAdded) {
                    router.push("/dashboard/job-tracker");
                  } else {
                    handleAddToTracker();
                  }
                }}
                size="sm"
                className="flex-1 sm:flex-none bg-white hover:bg-slate-50 text-slate-800 border border-slate-200 text-xs font-semibold h-9 rounded-md px-3.5 transition-all cursor-pointer flex items-center justify-center"
              >
                <span>{trackerAdded ? "In Tracker" : "Add to Tracker"}</span>
              </Button>

              <Button
                onClick={handleOptimizeAnother}
                size="sm"
                className="flex-1 sm:flex-none bg-white hover:bg-slate-50 text-slate-800 border border-slate-200 text-xs font-semibold h-9 rounded-md px-3.5 transition-all cursor-pointer flex items-center justify-center"
              >
                <span>Start Over</span>
              </Button>

              <Link href="/dashboard/history" className="flex-1 sm:flex-none">
                <Button
                  size="sm"
                  className="w-full bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold h-9 rounded-md px-3.5 flex items-center justify-center cursor-pointer"
                >
                  History
                </Button>
              </Link>
            </div>
          </div>
        ) : (
          /* Header Title Block */
          <div className="text-center space-y-2.5 sm:space-y-3 mb-6 sm:mb-8 select-none">
            <h1 className="text-2xl sm:text-4xl lg:text-5xl font-black text-[#111827] tracking-tight leading-[1.2] sm:leading-[1.15]">
              Improve Your Resume{" "}
              <span className="bg-gradient-to-r from-[#087F6E] via-[#075E53] to-[#087F6E] bg-clip-text text-transparent">
                for Any Job
              </span>
            </h1>
            <p className="text-xs sm:text-base text-[#526176] max-w-xl mx-auto font-normal leading-relaxed px-2">
              Paste your resume and the job you want. We improve it to match
              &mdash; automatically. Get 2 free resumes per month.
            </p>
            <div>
              <Badge className="bg-[#E5F8F5] border border-[#D4F3EF] text-[#087F6E] hover:bg-[#E5F8F5] px-3 sm:px-3.5 py-1 sm:py-1.5 text-[11px] sm:text-xs rounded-full font-semibold select-none">
                +1 extra resume for each referral
              </Badge>
            </div>
          </div>
        )}

        {/* WORKSPACE CONTENT SECTION */}
        {showResults ? (
          /* RESULTS WORKSPACE ROW */
          <div ref={resultsRef} className="space-y-6">
            {/* Top Row: Left = Resume Preview, Right = Unified Score & Breakdown Card */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-start mb-6">
              {/* Left Column: AI Optimized Preview */}
              <ScrollFadeIn
                direction="left"
                className="lg:col-span-7 space-y-4"
              >
                <ResumeViewer
                  text={optimizeResult.optimizedText}
                  originalText={originalResumeSnapshot || optimizeResult?.originalText || resumeText}
                  resumeData={optimizeResult.resumeData}
                  resumeId={optimizeResult.resumeId}
                  jobDescription={jobDescription}
                  userId={user?.id || ""}
                  userPlan={userPlan}
                  jobTitle={optimizeResult.jobTitle || ""}
                />
              </ScrollFadeIn>

              {/* Right Column: Unified ATS Score, Color Breakdown, Gap Matrix & Keywords */}
              <ScrollFadeIn
                direction="right"
                className="lg:col-span-5"
              >
                <Card className="border-slate-200 bg-white rounded-2xl overflow-hidden">
                  <CardContent className="p-4 sm:p-6 space-y-5">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="text-xs font-bold text-slate-700 uppercase tracking-wider select-none">
                        ATS Match Comparison
                      </h3>
                      <span className="text-[11px] font-medium text-slate-500">
                        4-Factor Rubric
                      </span>
                    </div>

                    <div className="flex items-center justify-around gap-2 sm:gap-4 bg-gradient-to-br from-slate-50 via-white to-teal-50/40 border border-teal-200/60 rounded-xl p-4 sm:p-5 shadow-2xs">
                      <CircleGauge
                        value={beforeScore?.overall || 0}
                        label="Original"
                        size={76}
                      />
                      <div className="flex flex-col items-center gap-1.5 shrink-0 select-none">
                        <div className="h-8 w-8 sm:h-9 sm:w-9 rounded-full bg-white border border-teal-200 shadow-xs flex items-center justify-center">
                          <ArrowRight className="h-3.5 w-3.5 text-[#087F6E]" />
                        </div>
                        <span className="text-[10px] font-extrabold text-[#087F6E] bg-teal-50 border border-teal-200 px-2.5 py-0.5 rounded-full tabular-nums">
                          {delta >= 0 ? `+${delta} pts` : `${delta} pts`}
                        </span>
                      </div>
                      <CircleGauge
                        value={afterScore?.overall || 0}
                        label="Optimized"
                        size={76}
                      />
                    </div>

                    {afterScore && (
                      <div className="space-y-2.5 pt-1">
                        {[
                          {
                            label: "Keyword Match",
                            value: afterScore.keywordMatch,
                            cardCls: "bg-gradient-to-r from-teal-50/70 to-white border-teal-200/70",
                            barCls: "bg-gradient-to-r from-teal-500 to-teal-600 shadow-[0_0_8px_rgba(13,148,136,0.35)]",
                            pillCls: "text-teal-700 bg-teal-50 border-teal-200",
                          },
                          {
                            label: "Role & Semantic Fit",
                            value: afterScore.semanticMatch,
                            cardCls: "bg-gradient-to-r from-sky-50/70 to-white border-sky-200/70",
                            barCls: "bg-gradient-to-r from-sky-500 to-sky-600 shadow-[0_0_8px_rgba(2,132,199,0.35)]",
                            pillCls: "text-sky-700 bg-sky-50 border-sky-200",
                          },
                          {
                            label: "Impact Bullets",
                            value: afterScore.impactBullets,
                            cardCls: "bg-gradient-to-r from-emerald-50/70 to-white border-emerald-200/70",
                            barCls: "bg-gradient-to-r from-emerald-500 to-emerald-600 shadow-[0_0_8px_rgba(5,150,105,0.35)]",
                            pillCls: "text-emerald-700 bg-emerald-50 border-emerald-200",
                          },
                          {
                            label: "ATS Formatting",
                            value: afterScore.formatting,
                            cardCls: "bg-gradient-to-r from-indigo-50/70 to-white border-indigo-200/70",
                            barCls: "bg-gradient-to-r from-indigo-500 to-indigo-600 shadow-[0_0_8px_rgba(79,70,229,0.35)]",
                            pillCls: "text-indigo-700 bg-indigo-50 border-indigo-200",
                          },
                        ].map((metric) => {
                          const pct = Math.min(100, Math.max(0, Math.round(metric.value ?? 0)));
                          return (
                            <div key={metric.label} className={`rounded-xl border p-2.5 sm:p-3 space-y-2 ${metric.cardCls}`}>
                              <div className="flex items-center justify-between text-xs">
                                <span className="font-semibold text-slate-800">{metric.label}</span>
                                <span className={`font-extrabold tabular-nums text-[11px] px-2 py-0.5 rounded-md border ${metric.pillCls}`}>
                                  {pct}%
                                </span>
                              </div>
                              <div className="h-2.5 w-full rounded-full bg-white/90 border border-slate-200/70 overflow-hidden p-[1px]">
                                <div
                                  className={`h-full rounded-full transition-all duration-700 ease-out ${metric.barCls}`}
                                  style={{ width: `${pct}%` }}
                                />
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}

                    {afterScore && (
                      <div className="border-t border-slate-100 pt-5">
                        <RequirementGapChecklist
                          embedded
                          foundKeywords={
                            optimizeResult?.alreadyInResume ||
                            beforeScore?.foundKeywords ||
                            afterScore?.foundKeywords ||
                            []
                          }
                          missingKeywords={afterScore?.missingKeywords || []}
                          addedKeywords={optimizeResult?.keywordsAdded || []}
                        />
                      </div>
                    )}

                    {afterScore && (
                      <div className="border-t border-slate-100 pt-5 select-none">
                        <KeywordBadges
                          added={optimizeResult?.keywordsAdded || []}
                          found={
                            optimizeResult?.alreadyInResume ||
                            beforeScore?.foundKeywords ||
                            afterScore?.foundKeywords ||
                            []
                          }
                        />
                      </div>
                    )}
                  </CardContent>
                </Card>
              </ScrollFadeIn>
            </div>

            {/* Interactive Bullet Point Improver (Hidden if all bullets pass and score is good, shown if low score or needs improvement) */}
            {shouldShowBulletImprover && (
              <div className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 shadow-sm space-y-4">
                <div className="flex items-center gap-3 pb-3 border-b border-slate-100">
                  <div>
                    <h3 className="text-base font-black text-slate-900">
                      Interactive Bullet Point Improver
                    </h3>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Scan and optimize individual bullet points on your resume text. We identify missing action verbs and metrics.
                    </p>
                  </div>
                </div>

                <div className="bg-slate-50 border border-slate-200/80 rounded-xl p-4 sm:p-5">
                  <BulletImprover
                    resumeText={optimizeResult?.optimizedText || resumeText}
                    jobDescription={jobDescription || optimizeResult?.jobDescription || ""}
                    userId={user?.id || ""}
                    userPlan={userPlan}
                    onChange={(newText, wasImproved) => {
                      setOptimizeResult((prev: any) =>
                        prev ? { ...prev, optimizedText: newText } : prev,
                      );
                      let newCount = bulletImprovementsCount;
                      if (wasImproved) {
                        newCount += 1;
                        setBulletImprovementsCount(newCount);
                      }
                      handleReScoreBefore(newText, newCount, wasImproved);
                    }}
                  />
                </div>
              </div>
            )}

            {/* ─── 3 CAREER ACCELERATORS (Side-by-Side Cards) ─── */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-slate-900">
                  Career Accelerators
                </h3>
                <span className="text-xs text-slate-500">
                  Next steps for your application
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {/* 1. Cover Letter Studio */}
                <div className="bg-white border border-slate-200 rounded-2xl p-5 flex flex-col justify-between gap-4">
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-bold text-slate-900">
                        Cover Letter Studio
                      </span>
                      <FileText className="h-4 w-4 text-teal-600 shrink-0" />
                    </div>
                    <p className="text-xs text-slate-500 leading-relaxed">
                      Generate a role-aligned cover letter matched to your tailored resume and target JD.
                    </p>
                  </div>
                  <Button
                    type="button"
                    onClick={() => {
                      try {
                        localStorage.setItem(
                          "rolefuse_handoff_context",
                          JSON.stringify({
                            resumeText: optimizeResult?.optimizedText || resumeText || "",
                            jobDescription: jobDescription || optimizeResult?.jobDescription || "",
                            jobTitle: optimizeResult?.jobTitle || "",
                            company: optimizeResult?.company || "",
                          }),
                        );
                      } catch {}
                      router.push("/dashboard/cover-letter");
                    }}
                    className="w-full h-9 rounded-md bg-white hover:bg-slate-50 text-slate-800 border border-slate-200 text-xs font-semibold cursor-pointer"
                  >
                    Open Cover Letter Studio
                  </Button>
                </div>

                {/* 2. AI Mock Interview Coach */}
                <div className="bg-white border border-slate-200 rounded-2xl p-5 flex flex-col justify-between gap-4">
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-bold text-slate-900">
                        AI Mock Interview Coach
                      </span>
                      {!isOwner && userPlan !== "promax" ? (
                        <span className="text-[10px] font-semibold text-slate-700 bg-slate-100 border border-slate-200 px-2 py-0.5 rounded-md">
                          PRO MAX
                        </span>
                      ) : (
                        <Target className="h-4 w-4 text-teal-600 shrink-0" />
                      )}
                    </div>
                    <p className="text-xs text-slate-500 leading-relaxed">
                      Practice behavioral and technical STAR questions based on this target job description.
                    </p>
                  </div>
                  <Button
                    type="button"
                    onClick={() => {
                      if (!isOwner && userPlan !== "promax") {
                        useUpgradeModalStore.getState().openModal({
                          badge: "MAX",
                          title: "Unlock AI Mock Interview Coach",
                          description:
                            "AI Mock Interview Coach is exclusively available for Pro Max members. Upgrade to Pro Max to simulate role-specific STAR questions.",
                        });
                        return;
                      }
                      try {
                        localStorage.setItem(
                          "rolefuse_handoff_context",
                          JSON.stringify({
                            resumeText: optimizeResult?.optimizedText || resumeText || "",
                            jobDescription: jobDescription || optimizeResult?.jobDescription || "",
                            jobTitle: optimizeResult?.jobTitle || "",
                            company: optimizeResult?.company || "",
                          }),
                        );
                      } catch {}
                      router.push("/dashboard/mock-interview");
                    }}
                    className="w-full h-9 rounded-md bg-white hover:bg-slate-50 text-slate-800 border border-slate-200 text-xs font-semibold cursor-pointer"
                  >
                    Start Interview Practice
                  </Button>
                </div>

                {/* 3. LinkedIn Profile Optimizer */}
                <div className="bg-white border border-slate-200 rounded-2xl p-5 flex flex-col justify-between gap-4">
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-bold text-slate-900">
                        LinkedIn Optimizer
                      </span>
                      {!isOwner && userPlan !== "promax" ? (
                        <span className="text-[10px] font-semibold text-slate-700 bg-slate-100 border border-slate-200 px-2 py-0.5 rounded-md">
                          PRO MAX
                        </span>
                      ) : (
                        <LinkedInIcon className="h-4 w-4 text-teal-600 shrink-0" />
                      )}
                    </div>
                    <p className="text-xs text-slate-500 leading-relaxed">
                      Align your LinkedIn headline, About section, and skills with recruiter search filters.
                    </p>
                  </div>
                  <Button
                    type="button"
                    onClick={() => {
                      if (!isOwner && userPlan !== "promax") {
                        useUpgradeModalStore.getState().openModal({
                          badge: "MAX",
                          title: "Unlock LinkedIn Profile Optimizer",
                          description:
                            "LinkedIn Profile Optimizer is exclusively available for Pro Max members. Upgrade to Pro Max to optimize your headline, bio, and search rankings.",
                        });
                        return;
                      }
                      try {
                        localStorage.setItem(
                          "rolefuse_handoff_context",
                          JSON.stringify({
                            resumeText: optimizeResult?.optimizedText || resumeText || "",
                            jobDescription: jobDescription || optimizeResult?.jobDescription || "",
                            jobTitle: optimizeResult?.jobTitle || "",
                            company: optimizeResult?.company || "",
                          }),
                        );
                      } catch {}
                      router.push("/dashboard/linkedin-optimizer");
                    }}
                    className="w-full h-9 rounded-md bg-white hover:bg-slate-50 text-slate-800 border border-slate-200 text-xs font-semibold cursor-pointer"
                  >
                    Optimize LinkedIn Profile
                  </Button>
                </div>
              </div>
            </div>

            {/* ─── SKILLS LEARNING ROADMAP ─── */}
            <div className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 shadow-sm space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100">
                <div>
                  <h3 className="text-base font-black text-slate-900 flex items-center gap-2">
                    Skills Learning Roadmap
                    {userPlan === "free" && (
                      <span className="text-[10px] font-semibold text-black bg-[#f1f5f9] border border-slate-200/80 px-2 py-0.5 rounded-full tracking-normal inline-flex items-center">
                        PRO
                      </span>
                    )}
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Select up to 3 skills to build a complete 90-day learning curriculum
                  </p>
                </div>
                <span className="text-xs font-mono font-bold text-[#0d6e5a] bg-teal-50 border border-teal-200 px-2.5 py-0.5 rounded-full self-start sm:self-auto">
                  {selectedRoadmapSkills.length}/3 Selected
                </span>
              </div>

              {/* Skill Chips */}
              <div className="space-y-2">
                <span className="text-xs font-bold text-slate-700 uppercase tracking-wider block">
                  Choose up to 3 target skills:
                </span>
                <div className="flex flex-wrap gap-2 max-h-[160px] overflow-y-auto pr-1">
                  {(availableSkills.length > 0
                    ? availableSkills
                    : ["Machine Learning", "Generative AI", "Python", "SQL", "Docker"]
                  ).map((skill, i) => {
                    const isSelected = selectedRoadmapSkills.includes(skill);
                    return (
                      <button
                        key={i}
                        type="button"
                        onClick={() => toggleRoadmapSkill(skill)}
                        className={`text-xs font-semibold px-3 py-1.5 rounded-md transition-all border flex items-center gap-1.5 cursor-pointer ${
                          isSelected
                            ? "bg-[#0d6e5a] border-[#0d6e5a] text-white font-bold shadow-xs"
                            : "bg-white border-slate-200 text-slate-800 hover:text-slate-950 hover:border-slate-300"
                        }`}
                      >
                        {isSelected && <Check className="h-3.5 w-3.5 text-white" />}
                        {skill}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Action Row */}
              <div className="pt-2 flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-t border-slate-100 flex-wrap">
                <div className="space-y-0.5">
                  <span className="text-xs text-slate-500 block">
                    {selectedRoadmapSkills.length === 0
                      ? "Click 1 to 3 skills above to build your roadmap."
                      : `Selected: ${selectedRoadmapSkills.join(", ")}`}
                  </span>
                  <span className="text-[11px] font-semibold text-slate-400 block">
                    {userPlan === "owner"
                      ? "Owner: Unlimited roadmaps"
                      : userPlan === "promax"
                      ? `Pro Max: ${roadmapUsageCount}/15 roadmaps used (${Math.max(0, 15 - roadmapUsageCount)} left this month)`
                      : userPlan === "premium"
                      ? `Premium Pro: ${roadmapUsageCount}/5 roadmaps used (${Math.max(0, 5 - roadmapUsageCount)} left this month)`
                      : "Free Plan: Roadmaps available on Premium Pro (5/mo) & Pro Max (15/mo)"}
                  </span>
                </div>
                <Button
                  onClick={handleGenerateRoadmap}
                  disabled={selectedRoadmapSkills.length === 0 || roadmapLoading || (userPlan !== "owner" && userPlan !== "free" && roadmapUsageCount >= (userPlan === "promax" ? 15 : 5))}
                  className="bg-[#0d6e5a] hover:bg-[#094d3f] text-white font-bold text-xs h-9 px-4 rounded-md shadow-xs disabled:opacity-50 transition-colors cursor-pointer"
                >
                  {roadmapLoading ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin mr-1.5" />
                  ) : (
                    <GeminiIcon className="h-3.5 w-3.5 mr-1.5" />
                  )}
                  {userPlan !== "owner" && userPlan !== "free" && roadmapUsageCount >= (userPlan === "promax" ? 15 : 5)
                    ? `Quota Reached (${roadmapUsageCount}/${userPlan === "promax" ? 15 : 5})`
                    : `Generate Complete Roadmap (${selectedRoadmapSkills.length}/3)`}
                </Button>
              </div>

              {/* Loading state */}
              {roadmapLoading && (
                <div className="flex items-center gap-2.5 text-xs text-slate-600 py-8 justify-center bg-slate-50 border border-slate-200 rounded-xl">
                  <Loader2 className="h-4 w-4 animate-spin text-[#0d6e5a]" />
                  <span>Synthesizing tailored 90-day curriculum for {selectedRoadmapSkills.join(", ")}...</span>
                </div>
              )}

              {/* Generated roadmap output */}
              {roadmapContent && (
                <div className="space-y-3">
                  <div className="bg-slate-50 border border-slate-200 p-5 rounded-xl text-xs text-slate-900 leading-relaxed font-sans shadow-xs select-text">
                    <pre className="whitespace-pre-wrap font-sans text-slate-900 select-text">{roadmapContent}</pre>
                  </div>
                  <Button
                    onClick={() => {
                      navigator.clipboard.writeText(roadmapContent);
                    }}
                    className="bg-white border border-slate-200 text-slate-800 hover:text-slate-950 hover:bg-slate-50 text-xs h-8 rounded-md shadow-xs cursor-pointer font-bold"
                  >
                    Copy Roadmap
                  </Button>
                </div>
              )}
            </div>
          </div>
        ) : (
          /* ── INPUT WORKSPACE ──────────────────────────────────── */
          <div className="space-y-6 select-none">
            {/* Quick-action icon row: horizontally centered 56px rounded-2xl outlined icon tiles */}
            <div className="flex items-start justify-start sm:justify-center gap-4 sm:gap-6 overflow-x-auto pb-1">
              {[
                {
                  label: "ATS Optimizer",
                  icon: GeminiIcon,
                  onClick: () => setWorkspaceTab("workspace"),
                },
                {
                  label: "Saved Resumes",
                  icon: FileText,
                  href: "/dashboard/resumes",
                },
                {
                  label: "Import Resume",
                  icon: BookmarkPlus,
                  onClick: () => {
                    setWorkspaceTab("workspace");
                    setIsSavedResumesOpen(true);
                  },
                },
                {
                  label: "Resume Builder",
                  icon: FileCheck2,
                  href: "/resume-builder",
                },
                {
                  label: "Job Tracker",
                  icon: Briefcase,
                  href: "/dashboard/job-tracker",
                },
                {
                  label: "History",
                  icon: History,
                  href: "/dashboard/history",
                },
              ].map((action) => {
                const Icon = action.icon;
                const inner = (
                  <div className="flex flex-col items-center gap-2 shrink-0 group cursor-pointer">
                    <div className="h-14 w-14 rounded-2xl border border-slate-200 bg-white group-hover:bg-teal-50 group-hover:border-teal-300 flex items-center justify-center text-slate-700 group-hover:text-teal-700 transition-colors duration-150">
                      <Icon className="h-5 w-5" />
                    </div>
                    <span className="text-xs font-medium text-slate-700 group-hover:text-teal-700 whitespace-nowrap">
                      {action.label}
                    </span>
                  </div>
                );
                return action.href ? (
                  <Link
                    key={action.label}
                    href={action.href}
                    className="focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500 rounded-2xl"
                  >
                    {inner}
                  </Link>
                ) : (
                  <button
                    key={action.label}
                    type="button"
                    onClick={action.onClick}
                    className="focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500 rounded-2xl"
                  >
                    {inner}
                  </button>
                );
              })}
            </div>

            {/* Hero Banner Card (240px high, rounded-3xl, teal-900 to teal-500, Zomato-style dots) */}
            <HeroOfferBanner
              onOptimizeFocus={() => setWorkspaceTab("workspace")}
              pricingHref="/dashboard/pricing"
            />

            {/* Underline-style Tabs: Workspace | Quickstarts */}
            <div className="border-b border-slate-200 flex items-center gap-6">
              <button
                type="button"
                onClick={() => setWorkspaceTab("workspace")}
                className={`pb-3 text-sm font-semibold transition-colors cursor-pointer border-b-2 -mb-px focus-visible:outline-none ${
                  workspaceTab === "workspace"
                    ? "border-teal-600 text-teal-700"
                    : "border-transparent text-slate-600 hover:text-teal-700"
                }`}
              >
                Recents &amp; Optimizer
              </button>
              <button
                type="button"
                onClick={() => setWorkspaceTab("quickstarts")}
                className={`pb-3 text-sm font-semibold transition-colors cursor-pointer border-b-2 -mb-px focus-visible:outline-none ${
                  workspaceTab === "quickstarts"
                    ? "border-teal-600 text-teal-700"
                    : "border-transparent text-slate-600 hover:text-teal-700"
                }`}
              >
                Quickstarts
              </button>
            </div>

            {workspaceTab === "quickstarts" ? (
              <div className="space-y-4">
                <input
                  type="search"
                  value={quickstartSearch}
                  onChange={(e) => setQuickstartSearch(e.target.value)}
                  placeholder="Search tools and workflows..."
                  className="w-full max-w-md h-10 bg-white text-slate-900 border border-slate-200 focus:border-teal-500 focus:ring-2 focus:ring-teal-500/20 rounded-xl px-3.5 text-sm focus:outline-none"
                />
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  {[
                    {
                      title: "Optimize Existing Resume",
                      desc: "Paste your resume and target JD to score and inject technical keywords.",
                      href: "/dashboard",
                      onClick: () => setWorkspaceTab("workspace"),
                      tag: "Core Tool",
                    },
                    {
                      title: "Try Sample Resume Scan",
                      desc: "Load a pre-filled sample resume and job description to test the ATS scorer.",
                      onClick: () => {
                        setResumeText(SAMPLE_RESUME_TEXT);
                        setJobDescription(SAMPLE_JD_TEXT);
                        setWorkspaceTab("workspace");
                      },
                      tag: "Sample",
                    },
                    {
                      title: "Saved Resumes",
                      desc: "Manage your saved resume drafts and re-run optimizations anytime.",
                      href: "/dashboard/resumes",
                      tag: "Library",
                    },
                    {
                      title: "ATS Resume Builder",
                      desc: "Create a clean single-column resume from scratch with PDF & DOCX export.",
                      href: "/resume-builder",
                      tag: "Builder",
                    },
                    {
                      title: "Job Application Tracker",
                      desc: "Track Wishlist, Applied, Interviewing, and Offer stages in one board.",
                      href: "/dashboard/job-tracker",
                      tag: "Pipeline",
                    },
                    {
                      title: "Optimization History",
                      desc: "Review previous ATS score lifts and re-download past PDF/DOCX exports.",
                      href: "/dashboard/history",
                      tag: "Logs",
                    },
                  ]
                    .filter(
                      (c) =>
                        !quickstartSearch.trim() ||
                        c.title.toLowerCase().includes(quickstartSearch.toLowerCase()) ||
                        c.desc.toLowerCase().includes(quickstartSearch.toLowerCase())
                    )
                    .map((card) =>
                      card.href && !card.onClick ? (
                        <Link
                          key={card.title}
                          href={card.href}
                          className="rounded-2xl border border-slate-200 hover:border-teal-300 bg-white p-5 transition-all duration-150 flex flex-col justify-between gap-3"
                        >
                          <div className="space-y-1.5">
                            <span className="text-[11px] font-medium text-teal-700 bg-teal-50 border border-teal-200 px-2 py-0.5 rounded-md inline-block">
                              {card.tag}
                            </span>
                            <h3 className="text-sm font-semibold text-slate-900">{card.title}</h3>
                            <p className="text-xs text-slate-500 leading-relaxed">{card.desc}</p>
                          </div>
                          <span className="text-xs font-medium text-teal-600 inline-flex items-center gap-1">
                            Open <ArrowRight className="h-3.5 w-3.5" />
                          </span>
                        </Link>
                      ) : (
                        <button
                          key={card.title}
                          type="button"
                          onClick={card.onClick}
                          className="text-left rounded-2xl border border-slate-200 hover:border-teal-300 bg-white p-5 transition-all duration-150 flex flex-col justify-between gap-3 cursor-pointer"
                        >
                          <div className="space-y-1.5">
                            <span className="text-[11px] font-medium text-teal-700 bg-teal-50 border border-teal-200 px-2 py-0.5 rounded-md inline-block">
                              {card.tag}
                            </span>
                            <h3 className="text-sm font-semibold text-slate-900">{card.title}</h3>
                            <p className="text-xs text-slate-500 leading-relaxed">{card.desc}</p>
                          </div>
                          <span className="text-xs font-medium text-teal-600 inline-flex items-center gap-1">
                            Launch <ArrowRight className="h-3.5 w-3.5" />
                          </span>
                        </button>
                      )
                    )}
                </div>
              </div>
            ) : (
            <div className="space-y-5">
            {/* Split-panel: Resume | Job Description (Equal size and width, side-by-side) */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-5 items-stretch w-full">
              {/* Resume Card */}
              <div className="group flex-1 flex flex-col bg-white border border-slate-200 hover:border-teal-300 rounded-2xl p-4 sm:p-6 transition-colors duration-150">
                <ResumeInput
                  value={resumeText}
                  onChange={(val) => {
                    setResumeText(val);
                    if (resumeError) setResumeError(null);
                  }}
                  disabled={optimizing}
                  onOpenSavedResumes={() => setIsSavedResumesOpen(true)}
                  errorMessage={resumeError}
                />
              </div>

              {/* Job Description Card */}
              <div className="group flex-1 flex flex-col bg-white border border-slate-200 hover:border-teal-300 rounded-2xl p-4 sm:p-6 transition-colors duration-150">
                <JobDescriptionInput
                  value={jobDescription}
                  onChange={(val) => {
                    setJobDescription(val);
                    if (jdError) setJdError(null);
                  }}
                  disabled={optimizing}
                  errorMessage={jdError}
                />
              </div>
            </div>

            {/* Custom optimization instructions card */}
            <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-6 space-y-3">
              <div className="flex items-center gap-2">
                <h4 className="font-semibold text-xs sm:text-sm text-slate-900">
                  Custom Guidance{" "}
                  <span className="text-slate-500 font-normal">(Optional)</span>
                </h4>
              </div>
              <input
                type="text"
                value={instructions}
                onChange={(e) => setInstructions(e.target.value)}
                placeholder="e.g. 'Emphasize engineering scale' or 'Keep it concise' or 'Focus on leadership'"
                className="w-full h-10 bg-white text-slate-900 border border-slate-200 focus:border-teal-500 focus:ring-2 focus:ring-teal-500/20 rounded-xl px-3.5 text-xs font-normal focus:outline-none"
              />
            </div>

            {/* Inline Validation Message */}
            {validationMessage && (
              <div className="w-full max-w-lg mx-auto p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold text-center animate-in fade-in duration-150">
                {validationMessage}
              </div>
            )}

            {/* CTA Button & Available Scans & Auto-detect Popover */}
            <div className="w-full flex flex-col sm:flex-row items-center justify-center gap-2.5 sm:gap-3 pt-2">
              {/* Available Scans (Left Side - Kept exactly as earlier) */}
              <div className="inline-flex items-center gap-1.5 px-3 py-1.5 h-10 bg-slate-50/90 border border-slate-200/80 rounded-md text-xs font-medium text-slate-600 select-none">
                <span>
                  Available scans:{" "}
                  <strong className="font-semibold text-slate-900">
                    {isOwner
                      ? "∞"
                      : userPlan === "free"
                      ? (userCredits?.freeRemaining ?? 2)
                      : (userCredits?.paidCredits ?? userCredits?.freeRemaining ?? 0)}
                  </strong>
                </span>
                {!isOwner && (
                  <button
                    type="button"
                    onClick={() => {
                      useUpgradeModalStore.getState().openModal({
                        badge: userPlan === "free" ? "PRO" : "MAX",
                        title: userPlan === "free" ? "Upgrade to Premium Pro" : "Upgrade to Pro Max",
                        description: "Get more AI resume optimizations, unlimited downloads, and full access to RoleFuse career tools.",
                      });
                    }}
                    className="text-[#087F6E] hover:text-[#065F53] font-semibold no-underline hover:no-underline ml-1 cursor-pointer transition-colors"
                  >
                    Upgrade
                  </button>
                )}
              </div>

              {/* Auto-detect Popover Menu Trigger (Middle - Replicating reference image exactly) */}
              <div className="relative" ref={autoDetectMenuRef}>
                <button
                  type="button"
                  onClick={() => setIsAutoDetectOpen((prev) => !prev)}
                  className={`h-10 px-3.5 rounded-md border text-xs font-medium flex items-center gap-2 transition-all cursor-pointer shadow-xs select-none ${
                    isAutoDetectOpen
                      ? "bg-slate-100 border-[#087F6E] text-[#087F6E]"
                      : "bg-white border-slate-200/90 hover:border-slate-300 hover:bg-slate-50 text-slate-700"
                  }`}
                  title="Select resume length & experience level"
                >
                  <Smile className="w-4 h-4 text-purple-600 shrink-0" />
                  <span className="font-semibold text-slate-900">{getAutoDetectLabel()}</span>
                  <ChevronDown
                    className={`w-3.5 h-3.5 text-slate-400 transition-transform duration-200 ${
                      isAutoDetectOpen ? "rotate-180" : ""
                    }`}
                  />
                </button>

                {/* Popover Floating Card */}
                {isAutoDetectOpen && (
                  <div className="absolute bottom-full mb-2.5 left-1/2 -translate-x-1/2 sm:left-auto sm:right-0 sm:translate-x-0 w-80 sm:w-88 max-w-[calc(100vw-24px)] bg-white border border-slate-200 rounded-xl shadow-2xl p-3.5 z-50 animate-in fade-in zoom-in-95 duration-150">
                    {/* Search Tags Input */}
                    <div className="relative mb-3">
                      <input
                        type="text"
                        placeholder="Search tags"
                        value={tagSearchQuery}
                        onChange={(e) => setTagSearchQuery(e.target.value)}
                        autoFocus
                        className="w-full h-8 pl-3 pr-8 text-xs bg-white text-slate-800 placeholder-slate-400 border border-slate-300 rounded-lg focus:outline-none focus:border-[#087F6E] focus:ring-1 focus:ring-[#087F6E]"
                      />
                      <Search className="w-3.5 h-3.5 text-slate-400 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    </div>

                    {/* Tag Categories Container */}
                    <div className="max-h-60 overflow-y-auto pr-1 space-y-3.5 text-left">
                      {TAG_CATEGORIES.map((cat) => {
                        const q = tagSearchQuery.trim().toLowerCase();
                        const matchingTags = q
                          ? cat.tags.filter(
                              (t) =>
                                t.label.toLowerCase().includes(q) ||
                                t.value.toLowerCase().includes(q) ||
                                t.sub.toLowerCase().includes(q)
                            )
                          : cat.tags;

                        if (matchingTags.length === 0) return null;

                        return (
                          <div key={cat.category} className="space-y-1.5">
                            <span className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider block">
                              {cat.category}
                            </span>
                            <div className="flex flex-wrap gap-1.5">
                              {matchingTags.map((tag) => {
                                const active = isTagActive(tag.value);
                                return (
                                  <button
                                    key={tag.value}
                                    type="button"
                                    onClick={() => {
                                      setLengthOption(tag.value);
                                      setIsAutoDetectOpen(false);
                                      setTagSearchQuery("");
                                    }}
                                    className={`px-2.5 py-1 rounded-md border text-xs transition-all cursor-pointer flex items-center gap-1 select-none ${
                                      active
                                        ? "bg-[#E5F8F5] border-[#087F6E] text-[#087F6E] font-bold shadow-2xs"
                                        : "bg-white border-slate-200 text-slate-700 hover:bg-slate-50 hover:border-slate-300 font-normal"
                                    }`}
                                    title={tag.sub}
                                  >
                                    <span>{tag.label}</span>
                                    {active && <Check className="w-3 h-3 text-[#087F6E]" />}
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        );
                      })}

                      {TAG_CATEGORIES.every(
                        (cat) =>
                          cat.tags.filter(
                            (t) =>
                              t.label.toLowerCase().includes(tagSearchQuery.trim().toLowerCase()) ||
                              t.value.toLowerCase().includes(tagSearchQuery.trim().toLowerCase()) ||
                              t.sub.toLowerCase().includes(tagSearchQuery.trim().toLowerCase())
                          ).length === 0
                      ) && (
                        <div className="py-5 text-center text-xs text-slate-400 font-medium">
                          No tags matching "{tagSearchQuery}"
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>

              {/* Check ATS Score (Zero-LLM deterministic check) */}
              <button
                type="button"
                onClick={handleCheckAtsScore}
                disabled={!resumeText?.trim() || !jobDescription?.trim() || checkingScore || optimizing || isPrechecking}
                title={
                  !resumeText?.trim() || !jobDescription?.trim()
                    ? "Enter both resume and job description to check ATS score"
                    : "Check ATS Score (Instant, Free, Zero-LLM)"
                }
                className={`w-full sm:w-auto h-[40px] px-5 py-2 rounded-md text-xs sm:text-sm font-bold border flex items-center justify-center gap-2 transition-colors duration-200 ${
                  !resumeText?.trim() || !jobDescription?.trim()
                    ? "bg-slate-50 border-slate-200 text-slate-400 cursor-not-allowed opacity-60"
                    : "bg-white border-teal-600 text-[#087F6E] hover:bg-teal-50 cursor-pointer"
                }`}
              >
                {checkingScore ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    <span>Checking Score...</span>
                  </>
                ) : (
                  <span>Check ATS Score</span>
                )}
              </button>

              {/* Optimize My Resume (Rectangle box with crisp multi-color moving border on hover/active) */}
              <div
                className={`relative w-full sm:w-auto rounded-md p-[1.5px] transition-all duration-200 ${
                  !resumeText?.trim() || !jobDescription?.trim()
                    ? "bg-slate-200"
                    : "bg-[#087F6E] hover:ai-moving-border focus-within:ai-moving-border active:ai-moving-border"
                }`}
              >
                <button
                  onClick={handleOptimize}
                  disabled={!resumeText?.trim() || !jobDescription?.trim() || optimizing || isPrechecking}
                  title={
                    !resumeText?.trim() || !jobDescription?.trim()
                      ? "Enter both resume and job description to enable optimization"
                      : "Optimize My Resume"
                  }
                  className={`relative w-full sm:w-auto h-[37px] px-7 sm:px-8 py-2 rounded-[5px] text-xs sm:text-sm font-bold flex items-center justify-center gap-2 transition-colors duration-200 focus-visible:outline-none ${
                    !resumeText?.trim() || !jobDescription?.trim()
                      ? "bg-slate-100 text-slate-400 cursor-not-allowed opacity-60 select-none"
                      : "bg-[#087F6E] hover:bg-[#065F53] active:scale-[0.99] text-white cursor-pointer"
                  }`}
                >
                  {optimizing ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 animate-spin text-white" /> Optimizing Resume...
                    </>
                  ) : isPrechecking ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 animate-spin text-white" /> Analyzing Resume &amp; Missing Metrics...
                    </>
                  ) : (
                    <>
                      <GeminiIcon className={`h-4 w-4 ${resumeText?.trim() && jobDescription?.trim() ? "text-white" : "text-slate-400"}`} />
                      <span>Optimize My Resume</span>
                    </>
                  )}
                </button>
              </div>
            </div>

            {quickAtsScore && (
              <div className="rounded-xl border border-teal-200 bg-white p-5 shadow-xs space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
                  <div className="flex items-center gap-3">
                    <ScoreOrb score={quickAtsScore.overall} showPercent size="md" />
                    <div>
                      <h3 className="text-sm font-bold text-slate-900">
                        Instant ATS Score Breakdown (Zero-LLM Scan)
                      </h3>
                      <p className="text-xs text-slate-500">
                        Deterministic keyword, semantic, impact, and formatting check — 0 credits used.
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setQuickAtsScore(null)}
                    className="text-slate-400 hover:text-slate-600 p-1 rounded-md cursor-pointer"
                    aria-label="Close ATS score breakdown"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  {[
                    { label: "Keyword Match", val: quickAtsScore.keywordMatch },
                    { label: "Semantic Match", val: quickAtsScore.semanticMatch },
                    { label: "Impact Bullets", val: quickAtsScore.impactBullets },
                    { label: "Formatting", val: quickAtsScore.formatting },
                  ].map((item) => (
                    <div key={item.label} className="p-3 rounded-lg bg-slate-50 border border-slate-200/80">
                      <div className="flex items-center justify-between text-xs font-semibold text-slate-600 mb-1.5">
                        <span>{item.label}</span>
                        <span className="text-slate-900 font-bold">{item.val}%</span>
                      </div>
                      <div className="w-full h-1.5 rounded-full bg-slate-200 overflow-hidden">
                        <div
                          className="h-full rounded-full bg-[#087F6E]"
                          style={{ width: `${item.val}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                  <div className="p-3 rounded-lg bg-emerald-50/50 border border-emerald-200/70 space-y-1.5">
                    <div className="font-semibold text-emerald-800">
                      Matched Keywords ({quickAtsScore.foundKeywords?.length || 0})
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {(quickAtsScore.foundKeywords || []).slice(0, 12).map((kw) => (
                        <span
                          key={kw}
                          className="px-2 py-0.5 rounded bg-white border border-emerald-200 text-emerald-700 font-medium"
                        >
                          {kw}
                        </span>
                      ))}
                      {(!quickAtsScore.foundKeywords || quickAtsScore.foundKeywords.length === 0) && (
                        <span className="text-slate-500">No target keywords matched yet.</span>
                      )}
                    </div>
                  </div>

                  <div className="p-3 rounded-lg bg-rose-50/50 border border-rose-200/70 space-y-1.5">
                    <div className="font-semibold text-rose-800">
                      Missing Keywords ({quickAtsScore.missingKeywords?.length || 0})
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {(quickAtsScore.missingKeywords || []).slice(0, 12).map((kw) => (
                        <span
                          key={kw}
                          className="px-2 py-0.5 rounded bg-white border border-rose-200 text-rose-700 font-medium"
                        >
                          {kw}
                        </span>
                      ))}
                      {(!quickAtsScore.missingKeywords || quickAtsScore.missingKeywords.length === 0) && (
                        <span className="text-emerald-700 font-medium">All detected JD keywords covered!</span>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* ─── EXECUTIVE OVERVIEW SECTION (Latest Scan, LinkedIn, Job Tracker) ─── */}
            <div className="pt-4 sm:pt-6">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 lg:gap-5">
                {/* 1. Latest Resume Scan */}
                <Link
                  href="/dashboard/history"
                  className="group relative bg-white border border-[#DCE7E9] hover:border-[#087F6E]/50 rounded-2xl p-4 sm:p-5 shadow-xs hover:shadow-md transition-all flex flex-col justify-between cursor-pointer"
                >
                  <div className="space-y-3.5">
                    {/* Header */}
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <div className="h-6 w-6 rounded-md bg-teal-50 border border-teal-200/60 flex items-center justify-center text-[#087F6E]">
                          <FileCheck2 className="h-3.5 w-3.5" />
                        </div>
                        <h3 className="text-xs sm:text-sm font-bold text-[#111827]">
                          Latest Resume Scan
                        </h3>
                      </div>
                      <ArrowRight className="h-4 w-4 text-slate-400 group-hover:text-[#087F6E] group-hover:translate-x-0.5 transition-all" />
                    </div>

                    {/* Dial & Title */}
                    <div className="flex items-center gap-3 pt-0.5">
                      <ScoreOrb score={latestScanInfo.score} size="sm" />
                      <div className="min-w-0">
                        <p className="text-[11px] text-slate-500 font-medium truncate">
                          {latestScanInfo.jobTitle}
                        </p>
                        <p className="text-xs sm:text-sm font-bold text-[#111827] truncate">
                          {latestScanInfo.company}
                        </p>
                      </div>
                    </div>

                    {/* 5-item diagnostic checklist dynamically calculated from scan */}
                    <div className="grid grid-cols-2 gap-x-2 gap-y-1.5 pt-1 text-[10px] sm:text-[11px] font-medium text-slate-600">
                      <div className="flex items-center gap-1.5">
                        {latestScanInfo.searchabilityMatch ? (
                          <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
                        ) : (
                          <XCircle className="h-3.5 w-3.5 text-rose-500 shrink-0" />
                        )}
                        <span className="truncate">Searchability</span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        {latestScanInfo.formattingMatch ? (
                          <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
                        ) : (
                          <XCircle className="h-3.5 w-3.5 text-rose-500 shrink-0" />
                        )}
                        <span className="truncate">Formatting</span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        {latestScanInfo.skillsMatch ? (
                          <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
                        ) : (
                          <XCircle className="h-3.5 w-3.5 text-rose-500 shrink-0" />
                        )}
                        <span className="truncate">Skills Match</span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        {latestScanInfo.coverLetterStatus === "matched" ? (
                          <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
                        ) : latestScanInfo.coverLetterStatus === "unmatched" ? (
                          <XCircle className="h-3.5 w-3.5 text-rose-500 shrink-0" />
                        ) : (
                          <MinusCircle className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                        )}
                        <span className="truncate">Cover Letter</span>
                      </div>
                      <div className="flex items-center gap-1.5 col-span-2">
                        {latestScanInfo.recruiterTipsMatch ? (
                          <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
                        ) : (
                          <XCircle className="h-3.5 w-3.5 text-rose-500 shrink-0" />
                        )}
                        <span className="truncate">Recruiter Tips</span>
                      </div>
                    </div>

                    {(latestScanInfo.resumeId || latestScanInfo.optimizedText) && (
                      <div className="flex items-center gap-2 pt-2 border-t border-slate-100">
                        <button
                          type="button"
                          onClick={(e) => handleHomeLatestDownload(e, "pdf")}
                          disabled={homeDownloading !== null}
                          className="flex-1 h-7 rounded-md bg-[#087F6E] hover:bg-[#065F53] text-white text-[11px] font-bold flex items-center justify-center gap-1 cursor-pointer disabled:opacity-60"
                        >
                          {homeDownloading === "pdf" ? (
                            <Loader2 className="h-3 w-3 animate-spin" />
                          ) : (
                            <FileText className="h-3 w-3" />
                          )}
                          <span>PDF</span>
                        </button>
                        <button
                          type="button"
                          onClick={(e) => handleHomeLatestDownload(e, "docx")}
                          disabled={homeDownloading !== null}
                          className="flex-1 h-7 rounded-md border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-[11px] font-bold flex items-center justify-center gap-1 cursor-pointer disabled:opacity-60"
                        >
                          {homeDownloading === "docx" ? (
                            <Loader2 className="h-3 w-3 animate-spin" />
                          ) : (
                            <FileText className="h-3 w-3" />
                          )}
                          <span>DOCX</span>
                        </button>
                      </div>
                    )}
                  </div>
                </Link>

                {/* 2. LinkedIn Report */}
                <div className={`relative rounded-2xl p-4 sm:p-5 shadow-xs transition-all flex flex-col justify-between border ${
                  !isOwner && userPlan !== "promax"
                    ? "bg-slate-50/40 border-slate-200/50 opacity-50 cursor-pointer"
                    : "bg-white border-[#DCE7E9] hover:border-[#0077B5]/50 group hover:shadow-md cursor-pointer"
                }`}>
                  <div className="space-y-3">
                    {/* Header with authentic LinkedIn Blue icon & top-right arrow for Pro Max */}
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <div className={`h-6 w-6 rounded flex items-center justify-center ${
                          !isOwner && userPlan !== "promax" ? "bg-slate-100 text-slate-400" : "text-[#0077B5]"
                        }`}>
                          <LinkedInIcon className="h-5 w-5" />
                        </div>
                        <h3 className="text-xs sm:text-sm font-bold text-[#111827]">
                          LinkedIn Report
                        </h3>
                      </div>
                      {!isOwner && userPlan !== "promax" ? (
                        <span className="text-[10px] font-semibold text-black bg-[#f1f5f9] border border-slate-200/80 px-2 py-0.5 rounded-full tracking-normal">
                          MAX
                        </span>
                      ) : (
                        <Link href="/dashboard/linkedin-optimizer">
                          <ArrowRight className="h-4 w-4 text-slate-400 group-hover:text-[#0077B5] group-hover:translate-x-0.5 transition-all cursor-pointer" />
                        </Link>
                      )}
                    </div>

                    {/* Description */}
                    <p className="text-xs text-slate-600 leading-relaxed font-normal">
                      Optimize your LinkedIn profile to match your preferred job listings
                    </p>
                  </div>

                  {/* Action button in authentic style */}
                  <div className="pt-4">
                    <Link
                      href="/dashboard/linkedin-optimizer"
                      onClick={(e: React.MouseEvent) => {
                        if (!isOwner && userPlan !== "promax") {
                          e.preventDefault();
                          useUpgradeModalStore.getState().openModal({
                            badge: "MAX",
                            title: "Unlock LinkedIn Profile Optimizer",
                            description: "LinkedIn Profile Optimizer is exclusively available for Pro Max members. Upgrade to Pro Max to optimize your headline, bio, and recruiter search rankings.",
                          });
                        }
                      }}
                      className="inline-block"
                    >
                      <Button
                        variant="outline"
                        className="h-8 text-xs font-bold text-slate-800 border-slate-300 hover:border-[#0077B5] hover:text-[#0077B5] hover:bg-sky-50/40 rounded-lg shadow-xs transition-colors cursor-pointer"
                      >
                        Optimize LinkedIn
                      </Button>
                    </Link>
                  </div>
                </div>

                {/* 3. Job Tracker */}
                <Link
                  href="/dashboard/job-tracker"
                  className="group relative bg-white border border-[#DCE7E9] hover:border-[#087F6E]/50 rounded-2xl p-4 sm:p-5 shadow-xs hover:shadow-md transition-all flex flex-col justify-between cursor-pointer"
                >
                  <div className="space-y-3">
                    {/* Header */}
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <div className="h-6 w-6 rounded-md bg-teal-50 border border-teal-200/60 flex items-center justify-center text-[#087F6E]">
                          <Briefcase className="h-3.5 w-3.5" />
                        </div>
                        <h3 className="text-xs sm:text-sm font-bold text-[#111827]">
                          Job Tracker
                        </h3>
                      </div>
                      <ArrowRight className="h-4 w-4 text-slate-400 group-hover:text-[#087F6E] group-hover:translate-x-0.5 transition-all" />
                    </div>

                    {/* 4 Metric Boxes */}
                    <div className="grid grid-cols-4 gap-1.5 sm:gap-2 pt-0.5">
                      <div className="bg-slate-50 border border-slate-200/80 rounded-xl p-1.5 sm:p-2 text-center min-w-0">
                        <span className="block text-sm sm:text-base font-black text-[#087F6E]">
                          {jobTrackerStats.total ?? jobTrackerStats.saved}
                        </span>
                        <span className="block text-[9px] sm:text-[10px] text-slate-500 font-semibold mt-0.5 truncate">
                          Tracked
                        </span>
                      </div>
                      <div className="bg-slate-50 border border-slate-200/80 rounded-xl p-1.5 sm:p-2 text-center min-w-0">
                        <span className="block text-sm sm:text-base font-black text-slate-800">
                          {jobTrackerStats.applied}
                        </span>
                        <span className="block text-[9px] sm:text-[10px] text-slate-500 font-semibold mt-0.5 truncate">
                          Applied
                        </span>
                      </div>
                      <div className="bg-slate-50 border border-slate-200/80 rounded-xl p-1.5 sm:p-2 text-center min-w-0">
                        <span className="block text-sm sm:text-base font-black text-slate-800">
                          {jobTrackerStats.interview}
                        </span>
                        <span className="block text-[9px] sm:text-[10px] text-slate-500 font-semibold mt-0.5 truncate">
                          Interview
                        </span>
                      </div>
                      <div className="bg-slate-50 border border-slate-200/80 rounded-xl p-1.5 sm:p-2 text-center min-w-0">
                        <span className="block text-sm sm:text-base font-black text-slate-800">
                          {jobTrackerStats.offer}
                        </span>
                        <span className="block text-[9px] sm:text-[10px] text-slate-500 font-semibold mt-0.5 truncate">
                          Offers
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Sub-footer: Next Interview or Latest Tracked Job */}
                  <div className="pt-3 border-t border-slate-100 mt-3 space-y-1">
                    <p className="text-[10px] sm:text-[11px] font-semibold text-slate-600">
                      {jobTrackerStats.nextInterview ? "Next Interview" : (jobTrackerStats.latestJob ? "Latest Tracked Job" : "Next Interview")}
                    </p>
                    <div className="flex items-center gap-1.5 text-[11px] sm:text-xs text-slate-500 min-w-0">
                      {jobTrackerStats.nextInterview ? (
                        <>
                          <Calendar className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                          <span className="truncate">{jobTrackerStats.nextInterview}</span>
                        </>
                      ) : jobTrackerStats.latestJob ? (
                        <>
                          <Briefcase className="h-3.5 w-3.5 text-[#087F6E] shrink-0" />
                          <span className="truncate font-medium text-slate-700">{jobTrackerStats.latestJob}</span>
                        </>
                      ) : (
                        <>
                          <Calendar className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                          <span>No upcoming interview</span>
                        </>
                      )}
                    </div>
                  </div>
                </Link>
              </div>
            </div>

            {/* Trust badges (Placed below overview boxes) */}
            <div className="flex flex-wrap justify-center items-center gap-x-6 sm:gap-x-8 gap-y-2.5 pt-6 text-[10px] sm:text-xs text-slate-500 font-medium select-none">
              <span className="inline-flex items-center gap-1.5">
                <Lock className="h-3.5 w-3.5 text-slate-900 shrink-0" />
                <span>No data sold</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Zap className="h-3.5 w-3.5 text-slate-900 shrink-0" />
                <span>Results in ~30s</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Shield className="h-3.5 w-3.5 text-slate-900 shrink-0" />
                <span>ATS Tested</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <TrendingUp className="h-3.5 w-3.5 text-slate-900 shrink-0" />
                <span>Score improvement guaranteed</span>
              </span>
            </div>
            </div>
            )}
          </div>
        )}
      </main>

      {/* Loading Overlay */}
      {/* LoadingOverlay removed per user request */}

      {/* Poor Resume-to-JD Mismatch Confirmation Modal */}
      {mismatchWarning && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4">
          <div className="w-full max-w-md bg-white border border-slate-200 rounded-2xl p-4 sm:p-6 shadow-2xl space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-start gap-3">
              <div className="h-10 w-10 rounded-xl bg-amber-50 border border-amber-200 flex items-center justify-center shrink-0">
                <AlertTriangle className="h-5 w-5 text-amber-600" />
              </div>
              <div className="space-y-1">
                <h3 className="text-base font-bold text-slate-900">
                  Resume Doesn&apos;t Match Target Role
                </h3>
                <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                  Your resume does not match the given job description for{" "}
                  <span className="font-semibold text-slate-900">{mismatchWarning.jdRole}</span>{" "}
                  (baseline match: <span className="font-semibold text-amber-700">{mismatchWarning.score}%</span>).
                  Continuing with an unrelated resume may still produce a low ATS score.
                </p>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setMismatchWarning(null)}
                className="w-full sm:w-auto h-10 px-4 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 transition-colors cursor-pointer"
              >
                Update Resume or JD
              </button>
              <button
                type="button"
                onClick={() => {
                  setMismatchWarning(null);
                  runAIAutoImprove(resumeText, instructions);
                }}
                className="w-full sm:w-auto h-10 px-4 rounded-lg bg-[#087F6E] hover:bg-[#065F53] text-xs font-semibold text-white transition-colors cursor-pointer"
              >
                Continue Anyway
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Saved Resumes Modal */}
      <UseSavedResumeModal
        isOpen={isSavedResumesOpen}
        onClose={() => setIsSavedResumesOpen(false)}
        onSelectResume={(text) => setResumeText(text)}
      />

      {/* User Feedback Modal */}
      <FeedbackToast
        isOpen={isFeedbackOpen}
        onClose={() => setIsFeedbackOpen(false)}
        userEmail={user?.email}
      />
    </div>
  );
}
