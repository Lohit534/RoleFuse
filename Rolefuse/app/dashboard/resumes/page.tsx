"use client";

import React, { useState, useEffect } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { supabase } from "@/lib/supabase/client";
import { useResumeStore } from "@/store/useResumeStore";
import Navbar from "@/components/Navbar";
import HeroOfferBanner from "@/components/HeroOfferBanner";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { ResumeRecord, isOwnerEmail } from "@/types";
import { logger } from "@/lib/logger";
import { formatDate, generateUUID } from "@/lib/utils";
import ScrollFadeIn from "@/components/ScrollFadeIn";
import { 
  Loader2, 
  FileText, 
  Trash2, 
  Plus, 
  Edit3,
  Calendar,
  Sparkles,
  ChevronDown,
  ChevronUp,
  User as UserIcon,
  Briefcase,
  BriefcaseBusiness,
  CircleCheck,
  BookOpen,
  FolderGit,
  Wrench,
  Check,
  AlertCircle,
  Award,
  Languages,
  Trophy,
  MoreVertical,
  MoreHorizontal,
  Search,
  UploadCloud,
  Download,
  Eye,
  Copy,
  Pencil,
  LayoutGrid,
  List,
  SearchCode,
  ArrowLeft
} from "lucide-react";
import Link from "next/link";
import { toast } from "react-hot-toast";
import { ResumesSkeleton, ResumesGridSkeleton } from "@/components/SkeletonShimmer";
import { getTemplateById, ATS_TEMPLATES_DATA, AtsTemplateProfile } from "@/lib/ats-templates-data";
import { useUpgradeModalStore } from "@/store/useUpgradeModalStore";
import { Palette, Maximize2, Minimize2 } from "lucide-react";
import { GeminiIcon } from "@/components/icons/GeminiIcon";

// Structured Resume Form Types
interface StructuredResume {
  name: string;
  email: string;
  phone: string;
  location: string;
  linkedin: string;
  github: string;
  website: string;
  summary: string;
  experience: { id: string; company: string; title: string; date: string; bullets: string[] }[];
  education: { id: string; school: string; degree: string; field: string; date: string; gpa: string; description: string }[];
  projects: { id: string; name: string; techStack: string; link: string; date: string; bullets: string[] }[];
  skills: { id: string; category: string; list: string[] }[];
  certifications: string[];
  languages: string[];
  achievements: string[];
}

const renderRichText = (text: string) => {
  if (!text) return "";
  const parts = text.split(/(\*\*.*?\*\*)/g);
  return parts.map((part, idx) => {
    if (part.startsWith("**") && part.endsWith("**")) {
      return <strong key={idx} className="font-bold">{part.slice(2, -2)}</strong>;
    }
    return part;
  });
};


export interface TemplateStyleOption {
  id: string;
  name: string;
  badge: string;
  tagline: string;
  fontFamily: string;
  headerBorder: string;
  headerCase: string;
  nameStyle: string;
  smallCaps: boolean;
}

const TEMPLATE_STYLES: TemplateStyleOption[] = [
  {
    id: "financial-analyst",
    name: "Classic Academic",
    badge: "LaTeX Standard",
    tagline: "LaTeX single-column serif format with horizontal section rules",
    fontFamily: "'Times New Roman', Times, 'Liberation Serif', serif",
    headerBorder: "border-b border-black",
    headerCase: "font-bold uppercase tracking-wide",
    nameStyle: "font-normal tracking-wide",
    smallCaps: true,
  },
  {
    id: "kickresume-black",
    name: "Modern Tech",
    badge: "High-Contrast",
    tagline: "High-contrast clean tech format engineered for modern ATS parsers",
    fontFamily: "'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif",
    headerBorder: "border-b-2 border-slate-900",
    headerCase: "font-extrabold uppercase tracking-tight",
    nameStyle: "font-extrabold tracking-tight",
    smallCaps: false,
  },
  {
    id: "classic-ats",
    name: "Classic Corporate",
    badge: "Fortune 500",
    tagline: "Traditional single-column format preferred by Fortune 500 companies",
    fontFamily: "'Times New Roman', Times, serif",
    headerBorder: "border-b border-slate-700",
    headerCase: "font-bold uppercase tracking-wider",
    nameStyle: "font-bold",
    smallCaps: false,
  },
  {
    id: "resumedone-clean",
    name: "Clean Minimalist",
    badge: "OCR Optimized",
    tagline: "Streamlined modern structure with optimal OCR readability",
    fontFamily: "Arial, Helvetica, sans-serif",
    headerBorder: "border-b border-slate-300",
    headerCase: "font-bold uppercase",
    nameStyle: "font-bold",
    smallCaps: false,
  },
];

function convertTemplateToStructuredResume(tmpl: AtsTemplateProfile): StructuredResume {
  return {
    name: "",
    email: "",
    phone: "",
    location: "",
    linkedin: "",
    github: "",
    website: "",
    summary: "",
    experience: [],
    education: [],
    projects: [],
    skills: [],
    certifications: [],
    languages: [],
    achievements: [],
  };
}

function ResumesPageContent() {
  const router = useRouter();
  const store = useResumeStore();
  
  // Resumes list state
  const [resumes, setResumes] = useState<ResumeRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [authLoading, setAuthLoading] = useState(true);
  const [userId, setUserId] = useState<string | null>(null);
  const [activePlan, setActivePlan] = useState("free");
 
  // View state: list vs editor split screen
  const [editingResume, setEditingResume] = useState<ResumeRecord | null>(null);
  const [editorData, setEditorData] = useState<StructuredResume | null>(null);
  const [tempTitle, setTempTitle] = useState("");
  const [isTitleEditing, setIsTitleEditing] = useState(false);

  // Centered delete confirmation popup modal (Like in History)
  const [deleteTargetResume, setDeleteTargetResume] = useState<ResumeRecord | null>(null);
  const [actionLoading, setActionLoading] = useState<string | null>(null);
  const [mobileTab, setMobileTab] = useState<"fields" | "preview">("fields");
  const [templateStyle, setTemplateStyle] = useState<string>("financial-analyst");
  const [isFullLengthPreview, setIsFullLengthPreview] = useState(false);
  const searchParams = useSearchParams();
  const templateParam = searchParams?.get("template");

  // Unified My Resumes Library state (synced with AI Apply Base Resume & Chrome extension)
  const [allLibraryResumes, setAllLibraryResumes] = useState<any[]>([]);
  const [baseResumeId, setBaseResumeId] = useState<string>("");
  const [baseResumeFilename, setBaseResumeFilename] = useState<string>("");
  const [libraryTab, setLibraryTab] = useState<"optimized" | "original">("optimized");
  const [librarySort, setLibrarySort] = useState<"newest" | "oldest" | "score" | "updated" | "name">("newest");
  const [libraryView, setLibraryView] = useState<"grid" | "list">("grid");
  const [visibleCount, setVisibleCount] = useState<number>(12);
  const [extensionConnected, setExtensionConnected] = useState<boolean>(false);
  const [isDraggingUpload, setIsDraggingUpload] = useState<boolean>(false);
  const [librarySearch, setLibrarySearch] = useState<string>("");
  const [openLibraryMenuId, setOpenLibraryMenuId] = useState<string | null>(null);
  const [previewResumeItem, setPreviewResumeItem] = useState<any | null>(null);
  const [previewMode, setPreviewMode] = useState<"html" | "pdf">("html");
  const [previewZoom, setPreviewZoom] = useState<number>(100);
  const [uploadingLibraryPdf, setUploadingLibraryPdf] = useState<boolean>(false);
  const libraryFileInputRef = React.useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const closeMenu = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (target?.closest?.("[data-resume-menu-root]")) return;
      setOpenLibraryMenuId(null);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpenLibraryMenuId(null);
        setPreviewResumeItem(null);
      }
    };
    document.addEventListener("mousedown", closeMenu);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", closeMenu);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, []);

  useEffect(() => {
    fetch("/api/apply/profile?limit=100", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.profile?.defaultResumeId) setBaseResumeId(d.profile.defaultResumeId);
        if (d?.profile?.baseResumeFilename) setBaseResumeFilename(d.profile.baseResumeFilename);
        if (Array.isArray(d?.resumes)) setAllLibraryResumes(d.resumes);
        setExtensionConnected(Boolean(d?.extensionConnected));
      })
      .catch(() => {});
  }, []);

  const handleSetBaseResume = async (item: any) => {
    const rawTitle = String(item.jobTitle || "Resume").trim();
    const displayName = /\.(pdf|docx?|txt)$/i.test(rawTitle) ? rawTitle : `${rawTitle}.pdf`;
    setBaseResumeId(item.id);
    setBaseResumeFilename(displayName);
    setOpenLibraryMenuId(null);
    try {
      const [getRes, extractRes] = await Promise.all([
        fetch("/api/apply/profile", { cache: "no-store" }),
        fetch(`/api/apply/profile?resumeId=${encodeURIComponent(item.id)}`, { cache: "no-store" }),
      ]);
      const currentData = getRes.ok ? await getRes.json() : null;
      const extractedData = extractRes.ok ? await extractRes.json() : null;
      const prev = currentData?.profile || {};
      const ext = extractedData?.extracted || {};
      const sources = prev.fieldSources || {};
      const pick = (_key: string, prevVal: any, nextVal: any) =>
        (prevVal && String(prevVal).trim() !== "") ? prevVal : (nextVal || "");

      const mergedProfile = {
        ...prev,
        fullName: pick("fullName", prev.fullName, ext.fullName),
        firstName: pick("firstName", prev.firstName, ext.firstName),
        lastName: pick("lastName", prev.lastName, ext.lastName),
        headline: pick("headline", prev.headline, ext.headline),
        position: pick("position", prev.position, ext.position),
        email: pick("email", prev.email, ext.email),
        phone: pick("phone", prev.phone, ext.phone),
        countryCode: pick("countryCode", prev.countryCode, ext.countryCode),
        location: pick("location", prev.location, ext.location),
        linkedin: pick("linkedin", prev.linkedin, ext.linkedin),
        github: pick("github", prev.github, ext.github),
        portfolio: pick("portfolio", prev.portfolio, ext.portfolio),
        summary: pick("summary", prev.summary, ext.summary),
        skills: prev.skills?.length ? prev.skills : (ext.skills || []),
        experience: prev.experience?.length ? prev.experience : (ext.experience || []),
        education: prev.education?.length ? prev.education : (ext.education || []),
        projects: prev.projects?.length ? prev.projects : (ext.projects || []),
        certifications: prev.certifications?.length ? prev.certifications : (ext.certifications || []),
        defaultResumeId: item.id,
        baseResumeFilename: displayName,
      };
      const saveRes = await fetch("/api/apply/profile", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ profile: mergedProfile }),
      });
      if (!saveRes.ok) throw new Error("Failed to sync Base Resume");
      toast.success(`Set "${displayName}" as Base Resume (synced with AI Apply & extension).`);
    } catch (err: any) {
      toast.error(err?.message || "Could not update Base Resume.");
    }
  };

  const handleUploadLibraryPdf = async (file: File) => {
    if (!file) return;
    if (!/\.(pdf|docx?)$/i.test(file.name)) {
      toast.error("Please upload a PDF or DOCX resume file.");
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      toast.error("File is too large. Maximum supported size is 10 MB.");
      return;
    }
    const isDuplicate = allLibraryResumes.some(
      (r) => String(r.jobTitle || "").trim().toLowerCase() === file.name.trim().toLowerCase()
    );
    if (isDuplicate && !window.confirm(`"${file.name}" already exists in My Resumes. Upload another copy?`)) {
      return;
    }
    setUploadingLibraryPdf(true);
    try {
      const fd = new FormData();
      fd.append("file", file);
      const parseRes = await fetch("/api/parse-pdf", { method: "POST", body: fd });
      const parseData = await parseRes.json();
      if (!parseRes.ok || !parseData?.text) throw new Error(parseData?.error || "Could not read resume text.");
      const newId = `orig_${Date.now()}`;
      const saveRes = await fetch("/api/resumes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: newId,
          jobTitle: file.name,
          company: "Original Upload",
          originalText: parseData.text,
          optimizedText: parseData.text,
          jobDescription: "",
        }),
      });
      const saved = await saveRes.json().catch(() => ({}));
      if (!saveRes.ok) throw new Error(saved?.error || "Failed to save resume.");
      const record = {
        ...(saved?.resume || saved || {
          id: newId,
          jobTitle: file.name,
          company: "Original Upload",
          originalText: parseData.text,
          optimizedText: parseData.text,
          jobDescription: "",
          createdAt: new Date().toISOString(),
        }),
        hasOptimized: false,
        previewText: String(parseData.text || "").slice(0, 600),
      };
      setAllLibraryResumes((prev) => [record, ...prev]);
      setResumes((prev) => [record as ResumeRecord, ...prev]);
      setLibraryTab("original");
      toast.success(`Uploaded "${file.name}" to Original uploads.`);
    } catch (err: any) {
      toast.error(err?.message || "Failed to upload resume.");
    } finally {
      setUploadingLibraryPdf(false);
    }
  };

  const handleRenameLibraryResume = async (item: any) => {
    setOpenLibraryMenuId(null);
    const nextName = window.prompt("Rename resume:", item.jobTitle || "Untitled Resume")?.trim();
    if (!nextName || nextName === item.jobTitle) return;
    try {
      const res = await fetch("/api/resumes", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: item.id, jobTitle: nextName }),
      });
      if (!res.ok) throw new Error("Failed to rename resume.");
      setAllLibraryResumes((prev) => prev.map((r) => (r.id === item.id ? { ...r, jobTitle: nextName } : r)));
      setResumes((prev) => prev.map((r) => (r.id === item.id ? { ...r, jobTitle: nextName } : r)));
      if (item.id === baseResumeId) setBaseResumeFilename(nextName);
      toast.success("Resume renamed.");
    } catch (err: any) {
      toast.error(err?.message || "Could not rename resume.");
    }
  };

  const handleDuplicateLibraryResume = async (item: any) => {
    setOpenLibraryMenuId(null);
    try {
      const newId = `dup_${Date.now()}`;
      const copyTitle = `${item.jobTitle || "Resume"} (Copy)`;
      const res = await fetch("/api/resumes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: newId,
          jobTitle: copyTitle,
          company: item.company || "General Application",
          originalText: item.originalText || item.previewText || "",
          optimizedText: item.optimizedText || item.previewText || "",
          jobDescription: item.jobDescription || "",
          scoreBefore: item.scoreBefore ?? 0,
          scoreAfter: item.scoreAfter ?? 0,
        }),
      });
      const saved = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(saved?.error || "Failed to duplicate resume.");
      const record = {
        ...(saved?.resume || saved || { ...item, id: newId, jobTitle: copyTitle, createdAt: new Date().toISOString() }),
        hasOptimized: Boolean(item.hasOptimized),
        previewText: item.previewText || "",
      };
      setAllLibraryResumes((prev) => [record, ...prev]);
      toast.success(`Duplicated as "${copyTitle}".`);
    } catch (err: any) {
      toast.error(err?.message || "Could not duplicate resume.");
    }
  };

  const handleDownloadLibraryDocx = async (item: any) => {
    setOpenLibraryMenuId(null);
    try {
      const full = await fetchFullResumeItem(item);
      const text = full.optimizedText || full.originalText || full.previewText || "";
      if (!text.trim()) {
        toast.error("No resume text available to export.");
        return;
      }
      const rawTitle = String(full.jobTitle || "Resume").replace(/\.(pdf|docx?)$/i, "").trim();
      const res = await fetch("/api/export/docx", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text, title: rawTitle }),
      });
      if (!res.ok) throw new Error("DOCX export failed");
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${rawTitle}.docx`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (err: any) {
      toast.error(err?.message || "Could not download DOCX.");
    }
  };

  const handleRequestDeleteLibraryResume = (item: any) => {
    setOpenLibraryMenuId(null);
    if (item.id === baseResumeId) {
      if (!window.confirm(`"${item.jobTitle || "This resume"}" is currently your active Base Resume. Deleting it will clear it from AI Apply until you pick a replacement. Continue?`)) {
        return;
      }
    }
    setDeleteTargetResume(item as ResumeRecord);
  };

  const handleDownloadLibraryPdf = async (item: any) => {
    setOpenLibraryMenuId(null);
    try {
      const res = await fetch(`/api/apply/resume-file?resumeId=${encodeURIComponent(item.id)}&download=1`);
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err?.error || `PDF download failed (${res.status})`);
      }
      const filename =
        res.headers.get("X-RoleFuse-Filename") ||
        `${String(item.jobTitle || "Resume").replace(/\.(pdf|docx?)$/i, "").trim()}.pdf`;
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (err: any) {
      toast.error(err?.message || "Could not download PDF.");
    }
  };

  const fetchFullResumeItem = async (item: any) => {
    const localFull = resumes.find((r) => r.id === item.id);
    if (localFull && (localFull.optimizedText || localFull.originalText)) {
      return { ...item, ...localFull };
    }
    try {
      const res = await fetch(`/api/apply/profile?resumeId=${encodeURIComponent(item.id)}&raw=1`, { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        if (data?.resume) return { ...item, ...data.resume };
      }
    } catch {}
    return item;
  };

  const handleViewLibraryPdf = async (item: any) => {
    setOpenLibraryMenuId(null);
    setPreviewMode("html");
    setPreviewZoom(100);
    setPreviewResumeItem(item);
    const full = await fetchFullResumeItem(item);
    setPreviewResumeItem((prev: any) => (prev?.id === item.id ? full : prev));
  };

  const handleEditLibraryResume = async (item: any) => {
    setOpenLibraryMenuId(null);
    const full = await fetchFullResumeItem(item);
    handleOpenEditor({
      ...full,
      originalText: full.originalText || full.previewText || "",
      optimizedText: full.optimizedText || full.previewText || "",
    } as ResumeRecord);
  };

  // Accordion collapsibles state in left column of Editor
  const [collapsibles, setCollapsibles] = useState({
    personal: true,
    summary: true,
    experience: true,
    education: true,
    projects: true,
    skills: true,
    certifications: true,
    languages: true,
    achievements: true
  });

  // Load initial list
  useEffect(() => {
    let active = true;

    async function loadResumes() {
      try {
        let { data, error } = await supabase.auth.getUser();
        let user = data?.user;

        if (!user) {
          const { data: sessionData } = await supabase.auth.getSession();
          user = sessionData?.session?.user;
        }

        if (!user) {
          // Grace period for session hydration
          await new Promise((r) => setTimeout(r, 350));
          const { data: retrySession } = await supabase.auth.getSession();
          user = retrySession?.session?.user;
        }

        if (!user) {
          toast.error("Please sign in to view your resumes.");
          router.push("/auth/login?redirect=/dashboard/resumes");
          return;
        }

        if (active) {
          setUserId(user.id);
          const cachedPlan = localStorage.getItem(`fastHire_plan_${user.id}`) || "free";
          setActivePlan(cachedPlan);
          try {
            const credsRes = await fetch("/api/credits");
            if (credsRes.ok && active) {
              const creds = await credsRes.json();
              const resolvedPlan = creds.isOwner ? "promax" : (creds.planId || "free");
              setActivePlan(resolvedPlan);
              try {
                localStorage.setItem(`fastHire_plan_${user.id}`, resolvedPlan);
              } catch {}
            }
          } catch {}
        }

        // Wait for API fetch below before clearing loading/authLoading so stale cache never flashes

        // Fetch resumes via API endpoint to bypass client RLS issues
        let dbData: any[] = [];
        let dbError: any = null;
        try {
          const res = await fetch("/api/resumes");
          if (res.ok) {
            dbData = await res.json();
          } else {
            const errBody = await res.json().catch(() => ({}));
            dbError = new Error(errBody.error || "Failed to fetch resumes from API");
          }
        } catch (fetchErr: any) {
          dbError = fetchErr;
        }

        if (!active) return;

        if (dbError) {
          logger.error("Failed to query resumes from Supabase", dbError);
          toast.error("Could not load resumes.");
        } else if (dbData) {
          const allArr = Array.isArray(dbData) ? dbData : [];
          // Strictly standalone resumes (manually created or added to resumes library)
          const cleanResumes = allArr.filter(
            (r: any) => !r.jobDescription || r.jobDescription.trim() === ""
          );

          if (cleanResumes.length > 0) {
            setResumes(cleanResumes as ResumeRecord[]);
            if (typeof window !== "undefined") {
              localStorage.setItem(`fastHire_resumes_cache_${user.id}`, JSON.stringify(cleanResumes));
            }
          } else {
            // Check if user has valid offline standalone resumes
            const cachedStr = typeof window !== "undefined" ? localStorage.getItem(`fastHire_resumes_cache_${user.id}`) : null;
            if (cachedStr) {
              try {
                const cachedResumes = JSON.parse(cachedStr);
                const validResumes = Array.isArray(cachedResumes)
                  ? cachedResumes.filter((cr: any) => !cr.jobDescription || cr.jobDescription.trim() === "")
                  : [];
                if (validResumes.length > 0) {
                  setResumes(validResumes);
                  for (const cr of validResumes) {
                    fetch("/api/resumes", {
                      method: "POST",
                      headers: { "Content-Type": "application/json" },
                      body: JSON.stringify(cr),
                    }).catch(() => {});
                  }
                } else {
                  setResumes([]);
                  if (typeof window !== "undefined") {
                    localStorage.removeItem(`fastHire_resumes_cache_${user.id}`);
                  }
                }
              } catch {
                setResumes([]);
              }
            } else {
              setResumes([]);
            }
          }
        }
        setLoading(false);
        setAuthLoading(false);
      } catch (err) {
        logger.error("Unexpected error loading resumes page:", err);
        if (active) {
          setLoading(false);
          setAuthLoading(false);
        }
      }
    }

    loadResumes();

    return () => {
      active = false;
    };
  }, [router]);

  // Collapsible toggle helper
  const toggleCollapsible = (key: keyof typeof collapsibles) => {
    setCollapsibles(prev => ({ ...prev, [key]: !prev[key] }));
  };

  // Convert plain text resume details into structured format for editing
  const parseResumeText = (text: string): StructuredResume => {
    const lines = text.split(/\r?\n/).map(l => l.trim());
    const resume: StructuredResume = {
      name: "",
      email: "",
      phone: "",
      location: "",
      linkedin: "",
      github: "",
      website: "",
      summary: "",
      experience: [],
      education: [],
      projects: [],
      skills: [],
      certifications: [],
      languages: [],
      achievements: []
    };

    if (lines.length > 0 && lines[0]) {
      resume.name = lines[0].replace(/^[#\s\-\*\_]+|[\#\s\-\*\_]+$/g, "").trim();
    }

    // Try finding the contact lines (all lines before the first section header)
    const contactLines: string[] = [];
    for (let i = 1; i < Math.min(lines.length, 8); i++) {
      const l = lines[i];
      if (!l) continue;
      const cleanUpper = l.replace(/^[#\s\-\*\_\u2022]+/, "").replace(/:$/, "").trim().toUpperCase();
      if (/^(?:PROFESSIONAL SUMMARY|SUMMARY|ABOUT|EXPERIENCE|WORK EXPERIENCE|EDUCATION|PROJECTS|SKILLS|TECHNICAL SKILLS|CERTIFICATIONS|LANGUAGES|ACHIEVEMENTS)\b/.test(cleanUpper)) {
        break;
      }
      contactLines.push(l);
    }

    contactLines.forEach(cLine => {
      const cleanContactLine = cLine.replace(/^[#\s\-\*\_]+|[\#\s\-\*\_]+$/g, "").trim();
      const parts = cleanContactLine.split("|").map(p => p.trim());
      parts.forEach(part => {
        const lower = part.toLowerCase();
        if (lower.startsWith("email:")) {
          resume.email = part.substring(6).trim();
        } else if (lower.startsWith("phone:") || lower.startsWith("mobile:") || lower.startsWith("tel:")) {
          resume.phone = part.replace(/^(?:phone|mobile|tel):\s*/i, "").trim();
        } else if (lower.startsWith("linkedin:")) {
          resume.linkedin = part.substring(9).trim();
        } else if (lower.startsWith("github:")) {
          resume.github = part.substring(7).trim();
        } else if (lower.startsWith("portfolio:")) {
          resume.website = part.substring(10).trim();
        } else if (lower.startsWith("website:")) {
          resume.website = part.substring(8).trim();
        } else if (part.includes("@")) {
          resume.email = part;
        } else if (lower.includes("linkedin.com")) {
          resume.linkedin = part;
        } else if (lower.includes("github.com")) {
          resume.github = part;
        } else if (/(?:\+?91[\s-]?)?[6-9]\d{9}|^\+?[\d\-\(\)\s]{9,18}$/.test(part)) {
          resume.phone = part;
        } else if ((part.includes("http") || part.includes(".io") || part.includes(".dev") || part.includes(".com")) && !resume.website && !lower.includes("linkedin") && !lower.includes("github")) {
          resume.website = part;
        } else if (!resume.location && part.length < 50 && !part.includes("http") && !part.includes("@")) {
          resume.location = part;
        }
      });
    });

    // Parse Sections via simple state check
    let currentSection = "";
    let currentExp: any = null;
    let currentEdu: any = null;
    let currentProj: any = null;

    for (let i = 1; i < lines.length; i++) {
      const line = lines[i];
      if (!line || contactLines.includes(line)) continue;

      // Clean the line for matching section headers
      const cleanLine = line.replace(/^[#\s\-\*\_\u2022]+/, "").replace(/:$/, "").trim();
      const upper = cleanLine.toUpperCase();

      if (upper === "PROFESSIONAL SUMMARY" || upper === "SUMMARY" || upper === "ABOUT" || upper === "ABOUT ME") {
        currentSection = "summary";
        resume.summary = "";
        continue;
      } else if (upper === "EXPERIENCE" || upper === "WORK EXPERIENCE" || upper === "PROFESSIONAL EXPERIENCE" || upper === "EMPLOYMENT HISTORY" || upper === "WORK HISTORY") {
        currentSection = "experience";
        continue;
      } else if (upper === "EDUCATION" || upper === "ACADEMIC BACKGROUND" || upper === "ACADEMICS") {
        currentSection = "education";
        continue;
      } else if (upper === "PROJECTS" || upper === "ACADEMIC PROJECTS" || upper === "PERSONAL PROJECTS") {
        currentSection = "projects";
        continue;
      } else if (upper === "SKILLS" || upper === "TECHNICAL SKILLS" || upper === "CORE COMPETENCIES" || upper === "KEY SKILLS") {
        currentSection = "skills";
        continue;
      } else if (upper === "CERTIFICATIONS" || upper === "COURSES" || upper === "CERTIFICATE" || upper === "CREDENTIALS") {
        currentSection = "certifications";
        continue;
      } else if (upper === "LANGUAGES") {
        currentSection = "languages";
        continue;
      } else if (upper === "ACHIEVEMENTS" || upper === "HONORS" || upper === "AWARDS" || upper === "HONORS & AWARDS") {
        currentSection = "achievements";
        continue;
      }

      if (currentSection === "summary") {
        resume.summary = (resume.summary ? resume.summary + "\n" : "") + line;
      } else if (currentSection === "experience") {
        if (line.startsWith("•") || line.startsWith("-") || line.startsWith("*") && !line.endsWith("*")) {
          if (currentExp) {
            const bullet = line.replace(/^[•\-*\u2022\s]+/, "");
            currentExp.bullets.push(bullet);
          }
        } else if ((line.startsWith("*") && line.endsWith("*") || line.startsWith("_") && line.endsWith("_")) && currentExp) {
          currentExp.date = line.replace(/^[\*\_]+|[\*\_]+$/g, "").trim();
        } else {
          const parts = line.split(/\s{3,}| \| /);
          const headerParts = (parts[0] || "").replace(/^\*\*|\*\*$/g, "").split(" - ");
          currentExp = {
            id: Math.random().toString(36).substr(2, 9),
            company: (headerParts[0] || "").replace(/^\*\*|\*\*$/g, "").trim(),
            title: (headerParts[1] || "").replace(/^\*\*|\*\*$/g, "").trim(),
            date: (parts[1] || "").replace(/^[\*\_]+|[\*\_]+$/g, "").trim(),
            bullets: []
          };
          resume.experience.push(currentExp);
        }
      } else if (currentSection === "education") {
        const lowerLine = line.toLowerCase();

        // Match GPA/CGPA line
        if (lowerLine.startsWith("cgpa:") || lowerLine.startsWith("gpa:")) {
          if (currentEdu) {
            currentEdu.gpa = line.replace(/^(cgpa|gpa):\s*/i, "").trim();
          }
          continue;
        }

        // Check if this line is a new education entry
        const DEGREE_KEYWORDS = [
          'b.tech', 'btech', 'b.e.', 'be', 'b.s.', 'bs', 'b.sc', 'bsc', 'bca', 'b.com', 'bcom', 'bachelor',
          'm.tech', 'mtech', 'm.s.', 'ms', 'm.sc', 'msc', 'mca', 'master', 'mba', 'ph.d', 'phd',
          'class xii', 'class x', 'class 12', 'class 10', 'diploma', 'matriculation', 'secondary school',
          'secondary', 'hsc', 'cbse', 'board', 'high school', '10th', '12th', 'degree', 'intermediate', 'ssc',
          'plus two', '+2', 'senior secondary', 'higher secondary'
        ];
        
        const hasDegreeKeyword = DEGREE_KEYWORDS.some(kw => lowerLine.includes(kw)) || lowerLine.startsWith('b.') || lowerLine.startsWith('m.');
        const isSchoolName = (lowerLine.includes('school') || lowerLine.includes('college') || lowerLine.includes('university') || lowerLine.includes('institute') || lowerLine.includes('academy')) && !hasDegreeKeyword;
        const isNewEntry = !isSchoolName && (hasDegreeKeyword || (!currentEdu && resume.education.length === 0) || (currentEdu && currentEdu.school !== "" && hasDegreeKeyword));

        // Parse date and GPA out of the line
        let cleanText = line.replace(/^\*\*|\*\*$/g, "").trim();
        let date = "";
        let gpa = "";
        
        const dateRangeRegex = /\b(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec|20\d{2})\b[\s\-\–]+(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec|20\d{2}|Present)\b/i;
        const singleDateRegex = /\b(20\d{2})\b/;
        const gpaRegex = /(GPA|CGPA|%)\s*:?\s*([\d\.\%]+)/i;
        
        const dateMatch = line.match(dateRangeRegex);
        if (dateMatch) {
          date = dateMatch[0];
          cleanText = cleanText.replace(dateMatch[0], "").trim();
        } else {
          const singleMatch = line.match(singleDateRegex);
          if (singleMatch) {
            date = singleMatch[0];
            cleanText = cleanText.replace(singleMatch[0], "").trim();
          }
        }
        
        const gpaMatch = line.match(gpaRegex);
        if (gpaMatch) {
          gpa = gpaMatch[2] || gpaMatch[0];
          cleanText = cleanText.replace(gpaMatch[0], "").trim();
        }
        
        cleanText = cleanText.replace(/^[\s\|\-\–\—\:]+|[\s\|\-\–\—\:]+$/g, "").trim();

        if (isNewEntry) {
          let degree = cleanText;
          let school = "";
          let field = "";
          if (cleanText.includes(" | ")) {
            const parts = cleanText.split(" | ").map(p => p.trim());
            degree = parts[0];
            school = parts.slice(1).join(", ");
          }
          const inIndex = degree.toLowerCase().indexOf(" in ");
          if (inIndex !== -1) {
            field = degree.substring(inIndex + 4).trim();
            degree = degree.substring(0, inIndex).trim();
          }
          
          currentEdu = {
            id: Math.random().toString(36).substr(2, 9),
            school,
            degree,
            field,
            date,
            gpa: gpa || "",
            description: ""
          };
          resume.education.push(currentEdu);
        } else {
          if (currentEdu) {
            if (!currentEdu.school) {
              currentEdu.school = cleanText;
            } else {
              currentEdu.school = `${currentEdu.school}, ${cleanText}`;
            }
            if (date && !currentEdu.date) currentEdu.date = date;
            if (gpa && !currentEdu.gpa) currentEdu.gpa = gpa;
          } else {
            currentEdu = {
              id: Math.random().toString(36).substr(2, 9),
              school: cleanText,
              degree: "Education Details",
              field: "",
              date: date,
              gpa: gpa || "",
              description: ""
            };
            resume.education.push(currentEdu);
          }
        }
      } else if (currentSection === "projects") {
        if (line.startsWith("•") || line.startsWith("-") || line.startsWith("*") && !line.endsWith("*")) {
          if (currentProj) {
            const bullet = line.replace(/^[•\-*\u2022\s]+/, "");
            currentProj.bullets.push(bullet);
          }
        } else {
          const parts = line.split(/\s{3,}| \| /);
          
          // Project name and optionally tech stack/link
          const namePart = (parts[0] || "").replace(/^\*\*|\*\*$/g, "").trim();
          let name = namePart;
          let link = "";
          
          // Try to extract link inside parentheses from project name or whole line
          const linkMatch = line.match(/\((https?:\/\/[^\s\)]+|github\.com[^\s\)]+|www\.[^\s\)]+)\)/);
          if (linkMatch) {
            link = linkMatch[1];
            name = name.replace(/\s*\(.*?\)/, "").trim();
          }

          let tech = "";
          if (parts[1]) {
            tech = parts[1].replace(/^[\*\_]+|[\*\_]+$/g, "").trim();
            // clean up parenthesized link from tech stack if it leaked
            tech = tech.replace(/\s*\(.*?\)/, "").trim();
          }

          currentProj = {
            id: Math.random().toString(36).substr(2, 9),
            name,
            techStack: tech,
            link,
            date: (parts[2] || "").replace(/^[\*\_]+|[\*\_]+$/g, "").trim(),
            bullets: []
          };
          resume.projects.push(currentProj);
        }
      } else if (currentSection === "skills") {
        const colonIndex = line.indexOf(":");
        if (colonIndex !== -1) {
          const category = line.substring(0, colonIndex).replace(/^\*\*|\*\*$/g, "").trim();
          const list = line.substring(colonIndex + 1).split(",").map(s => s.trim()).filter(Boolean);
          resume.skills.push({
            id: Math.random().toString(36).substr(2, 9),
            category,
            list
          });
        } else {
          const list = line.split(",").map(s => s.trim()).filter(Boolean);
          if (list.length > 0) {
            resume.skills.push({
              id: Math.random().toString(36).substr(2, 9),
              category: "General",
              list
            });
          }
        }
      } else if (currentSection === "certifications") {
        const cleanLine = line.replace(/^[•\-*\u2022\s]+/, "").trim();
        if (cleanLine) {
          resume.certifications = [...resume.certifications, cleanLine];
        }
      } else if (currentSection === "languages") {
        const cleanLine = line.replace(/^[•\-*\u2022\s]+/, "").trim();
        if (cleanLine) {
          const langs = cleanLine.split(",").map(l => l.trim()).filter(Boolean);
          resume.languages = [...resume.languages, ...langs];
        }
      } else if (currentSection === "achievements") {
        const cleanLine = line.replace(/^[•\-*\u2022\s]+/, "").trim();
        if (cleanLine) {
          resume.achievements = [...resume.achievements, cleanLine];
        }
      }
    }

    return resume;
  };

  // Compile structured format back to flat text string
  const compileStructuredResume = (data: StructuredResume): string => {
    let text = `${data.name || "Jane Smith"}\n`;
    const contactParts = [data.email, data.phone, data.location, data.linkedin, data.github, data.website].filter(Boolean);
    text += `${contactParts.join(" | ")}\n\n`;
    
    if (data.summary) {
      text += `PROFESSIONAL SUMMARY\n${data.summary}\n\n`;
    }

    if (data.skills.length > 0) {
      text += `SKILLS\n`;
      data.skills.forEach(group => {
        text += `${group.category}: ${group.list.join(", ")}\n`;
      });
      text += `\n`;
    }

    if (data.projects.length > 0) {
      text += `PROJECTS\n`;
      data.projects.forEach(proj => {
        let leftPart = `${proj.name}`;
        if (proj.techStack) {
          leftPart += `   | ${proj.techStack}`;
        }
        if (proj.link) {
          leftPart += ` (${proj.link})`;
        }
        text += `${leftPart}\n`;
        proj.bullets.forEach(bullet => {
          if (bullet.trim()) {
            text += `• ${bullet.trim()}\n`;
          }
        });
      });
      text += `\n`;
    }

    if (data.experience.length > 0) {
      text += `EXPERIENCE\n`;
      data.experience.forEach(exp => {
        if (exp.title) {
          text += `${exp.title}   ${exp.date}\n`;
          if (exp.company) text += `${exp.company}\n`;
        } else {
          text += `${exp.company}   ${exp.date}\n`;
        }
        exp.bullets.forEach(bullet => {
          if (bullet.trim()) {
            text += `• ${bullet.trim()}\n`;
          }
        });
      });
      text += `\n`;
    }

    if (data.education.length > 0) {
      text += `EDUCATION\n`;
      data.education.forEach(edu => {
        const degreeText = edu.degree || "Degree";
        const title = `${degreeText}${edu.field ? ' in ' : ''}${edu.field || ''}`.trim();
        
        text += `${title}   ${edu.date || ''}\n`.trim() + "\n";
        text += `${edu.school || 'Unknown School'}\n`;
        
        if (edu.gpa) {
          text += `CGPA: ${edu.gpa}\n`;
        }
        if (edu.description) {
          text += `${edu.description}\n`;
        }
      });
      text += `\n`;
    }

    if ((data.certifications && data.certifications.length > 0) || (data.achievements && data.achievements.length > 0)) {
      text += `CERTIFICATIONS & ACHIEVEMENTS\n`;
      (data.certifications || []).forEach(cert => {
        text += `• ${cert}\n`;
      });
      (data.achievements || []).forEach(ach => {
        text += `• ${ach}\n`;
      });
      text += `\n`;
    }

    if (data.languages && data.languages.length > 0) {
      text += `LANGUAGES\n`;
      text += `${data.languages.join(", ")}\n\n`;
    }
    
    return text.trim();
  };




  const handleTemplateStyleChange = (styleId: string) => {
    setTemplateStyle(styleId);
    if (editingResume && typeof window !== "undefined") {
      localStorage.setItem(`fastHire_resume_template_${editingResume.id}`, styleId);
    }
  };

  // Launch optimization against job description in main dashboard
  const handleOptimizeAgainstJob = (record: ResumeRecord | StructuredResume | null) => {
    if (!record) return;
    let text = "";
    let title = "";
    let company = "";

    if ("optimizedText" in record || "originalText" in record || "content" in record) {
      const r = record as ResumeRecord;
      text = r.optimizedText || r.originalText || (r as any).content || "";
      title = r.jobTitle || "";
      company = r.company || "";
    } else {
      text = compileStructuredResume(record as StructuredResume);
      title = tempTitle || editingResume?.jobTitle || "";
      company = editingResume?.company || "";
    }

    if (!text.trim()) {
      toast.error("Resume content is empty. Please add details first.");
      return;
    }

    if (typeof window !== "undefined") {
      localStorage.setItem("fastHire_dashboard_prefill_resume", text);
      if (title) localStorage.setItem("fastHire_dashboard_prefill_title", title);
      if (company) localStorage.setItem("fastHire_dashboard_prefill_company", company);
    }

    toast.success("Loaded resume into Optimize Dashboard!");
    router.push("/dashboard?prefill=true");
  };

  // Open Resume Editor
  const handleOpenEditor = (record: ResumeRecord, forceTemplateId?: string) => {
    setEditingResume(record);
    setTempTitle(record.jobTitle || "Untitled Resume");
    const savedTmpl = forceTemplateId || (typeof window !== "undefined" ? localStorage.getItem(`fastHire_resume_template_${record.id}`) : null) || "financial-analyst";
    setTemplateStyle(savedTmpl);
    
    // Check if text content is present
    const rawText = (record.optimizedText && record.optimizedText.trim()) 
      ? record.optimizedText 
      : (record.originalText && record.originalText.trim()) 
        ? record.originalText 
        : "";
    
    const parsed = rawText 
      ? parseResumeText(rawText) 
      : {
          name: "",
          email: "",
          phone: "",
          location: "",
          linkedin: "",
          github: "",
          website: "",
          summary: "",
          experience: [],
          education: [],
          projects: [],
          skills: [],
          certifications: [],
          languages: [],
          achievements: []
        };
    setEditorData(parsed);
  };

  // Create New Resume Card Trigger (with optional connected template)
  const handleCreateNewResume = async (selectedTemplateId?: string | React.MouseEvent) => {
    if (!userId) return;

    const actualTemplateId = typeof selectedTemplateId === "string" ? selectedTemplateId : undefined;

    // Enforce resumes built from scratch limit (Free: 2, Pro: 20, Pro Max: 40)
    try {
      const { data: { user } } = await supabase.auth.getUser();
      const isOwner = user?.email ? isOwnerEmail(user.email) : false;
      if (!isOwner) {
        const maxResumes = activePlan === "free" ? 2 : activePlan === "premium" ? 20 : 40;
        if (resumes.length >= maxResumes) {
          toast.error(`Resume limit reached. Your plan allows building up to ${maxResumes} resumes from scratch.`);
          return;
        }
      }
    } catch (e) {
      // silent — failed to check resumes limit
    }

    setActionLoading("create");

    const tmplId = actualTemplateId || "financial-analyst";
    let defaultText = "";
    let initialTitle = "Untitled Resume";
    let initialParsed: StructuredResume | null = null;

    if (actualTemplateId) {
      try {
        const tmpl = getTemplateById(actualTemplateId);
        if (tmpl) {
          initialTitle = tmpl.name;
          initialParsed = convertTemplateToStructuredResume(tmpl);
          defaultText = compileStructuredResume(initialParsed);
        }
      } catch (e) {}
    }

    try {
      const res = await fetch("/api/resumes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: generateUUID(),
          originalText: defaultText,
          optimizedText: defaultText,
          jobDescription: "",
          jobTitle: initialTitle || "Untitled Resume",
          company: "General Application",
          scoreBefore: 45,
          scoreAfter: 45,
          keywordsBefore: 0,
          keywordsAfter: 0,
          impactBefore: 0,
          impactAfter: 0,
          keywordsAdded: []
        })
      });

      if (!res.ok) {
        const errBody = await res.json().catch(() => ({}));
        throw new Error(errBody.error || "Failed to create resume on the server.");
      }

      const data = await res.json();
      if (data) {
        const newRecord = data as ResumeRecord;
        setResumes(prev => {
          const next = [newRecord, ...prev];
          if (typeof window !== "undefined") {
            localStorage.setItem(`fastHire_resumes_cache_${userId}`, JSON.stringify(next));
          }
          return next;
        });
        if (initialParsed) {
          setEditorData(initialParsed);
          setTemplateStyle(tmplId);
          if (typeof window !== "undefined") {
            localStorage.setItem(`fastHire_resume_template_${newRecord.id}`, tmplId);
          }
        }
        handleOpenEditor(newRecord, tmplId);
      }
    } catch (err: any) {
      toast.error(err.message || "Failed to create new resume.");
    } finally {
      setActionLoading(null);
    }
  };

  // Delete Resume Card
  const executeDeleteResume = async (recordId: string) => {
    setActionLoading(`delete-${recordId}`);
    try {
      const res = await fetch(`/api/resumes?id=${recordId}`, {
        method: "DELETE"
      });
      if (!res.ok) {
        const errBody = await res.json().catch(() => ({}));
        throw new Error(errBody.error || "Failed to delete resume card on the server.");
      }
      setResumes(prev => {
        const next = prev.filter(r => r.id !== recordId);
        if (typeof window !== "undefined") {
          localStorage.setItem(`fastHire_resumes_cache_${userId}`, JSON.stringify(next));
        }
        return next;
      });
      setAllLibraryResumes(prev => prev.filter(r => r.id !== recordId));
    } catch (err: any) {
      toast.error(err.message || "Failed to delete resume record.");
    } finally {
      setActionLoading(null);
    }
  };



  // Sync state changes back to database
  const saveEditorData = async (updatedData: StructuredResume, updateRecordFields: Partial<ResumeRecord> = {}) => {
    if (!editingResume || !userId) return;
    
    const compiledText = compileStructuredResume(updatedData);
    const updatedRecord: ResumeRecord = {
      ...editingResume,
      optimizedText: compiledText,
      originalText: compiledText,
      ...updateRecordFields
    };

    setEditingResume(updatedRecord);
    setResumes(prev => {
      const next = prev.map(r => r.id === editingResume.id ? updatedRecord : r);
      if (typeof window !== "undefined") {
        localStorage.setItem(`fastHire_resumes_cache_${userId}`, JSON.stringify(next));
      }
      return next;
    });

    try {
      await fetch("/api/resumes", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: editingResume.id,
          optimizedText: compiledText,
          originalText: compiledText,
          jobTitle: updatedRecord.jobTitle,
          ...updateRecordFields
        })
      });
    } catch (err) {
      // silent — failed to sync resume updates
    }
  };

  // Field change triggers
  const handlePersonalInfoChange = (field: keyof StructuredResume, value: string) => {
    if (!editorData) return;
    const updated = { ...editorData, [field]: value };
    setEditorData(updated);

    // Auto-update resume title with candidate name if untitled or empty
    const extraUpdates: Partial<ResumeRecord> = {};
    if (field === "name" && value.trim()) {
      if (!editingResume?.jobTitle || editingResume.jobTitle === "Untitled Resume") {
        const newTitle = `${value.trim()}'s Resume`;
        extraUpdates.jobTitle = newTitle;
        setTempTitle(newTitle);
      }
    }
    saveEditorData(updated, extraUpdates);
  };

  const handleSummaryChange = (value: string) => {
    if (!editorData) return;
    const updated = { ...editorData, summary: value };
    setEditorData(updated);
    saveEditorData(updated);
  };

  // Auto-Improve Professional Summary
  const handleImproveSummary = async () => {
    if (!editorData) return;

    // Check if free user is attempting to use the Pro feature
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (user) {
        const credRes = await fetch("/api/credits");
        let isFree = activePlan === "free";
        if (credRes.ok) {
          const creds = await credRes.json();
          const resolved = creds.isOwner ? "promax" : (creds.planId || "free");
          isFree = resolved === "free";
        }

        if (isFree) {
          useUpgradeModalStore.getState().openModal({
            badge: "PREMIUM PRO",
            title: "AI Resume Builder is a Pro Feature",
            description: "Upgrade to Premium Pro or Pro Max to unlock AI summary writing and bullet improvements.",
          });
          return;
        }
      }
    } catch (e) {
      // silent — failed to check user plan
    }

    setActionLoading("improve-summary");

    try {
      const targetRole = editorData.experience[0]?.title || editorData.name || "Professional";
      const response = await fetch("/api/improve-bullet", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ 
          bullet: editorData.summary || `Detail-oriented ${targetRole} seeking to leverage strong technical capabilities.`,
          isSummary: true,
          jobTitle: targetRole,
          jobDescription: "General Professional Alignment" 
        })
      });

      if (response.ok) {
        const data = await response.json();
        const updated = { ...editorData, summary: data.improvedBullet || editorData.summary };
        setEditorData(updated);
        saveEditorData(updated);
      } else {
        throw new Error("AI engine failed.");
      }
    } catch (err) {
      toast.error("Could not optimize summary at this time.");
    } finally {
      setActionLoading(null);
    }
  };

  // Experience changes handlers
  const handleExpChange = (id: string, field: string, value: string) => {
    if (!editorData) return;
    const updatedExp = editorData.experience.map(exp => 
      exp.id === id ? { ...exp, [field]: value } : exp
    );
    const updated = { ...editorData, experience: updatedExp };
    setEditorData(updated);
    saveEditorData(updated);
  };

  const handleExpBulletChange = (expId: string, idx: number, value: string) => {
    if (!editorData) return;
    const updatedExp = editorData.experience.map(exp => {
      if (exp.id === expId) {
        const newBullets = [...exp.bullets];
        newBullets[idx] = value;
        return { ...exp, bullets: newBullets };
      }
      return exp;
    });
    const updated = { ...editorData, experience: updatedExp };
    setEditorData(updated);
    saveEditorData(updated);
  };

  const addExpBullet = (expId: string) => {
    if (!editorData) return;
    const updatedExp = editorData.experience.map(exp => {
      if (exp.id === expId) {
        return { ...exp, bullets: [...exp.bullets, ""] };
      }
      return exp;
    });
    const updated = { ...editorData, experience: updatedExp };
    setEditorData(updated);
    saveEditorData(updated);
  };

  const removeExpBullet = (expId: string, idx: number) => {
    if (!editorData) return;
    const updatedExp = editorData.experience.map(exp => {
      if (exp.id === expId) {
        return { ...exp, bullets: exp.bullets.filter((_, i) => i !== idx) };
      }
      return exp;
    });
    const updated = { ...editorData, experience: updatedExp };
    setEditorData(updated);
    saveEditorData(updated);
  };

  const addExperienceItem = () => {
    if (!editorData) return;
    const newExp = {
      id: Math.random().toString(36).substr(2, 9),
      company: "",
      title: "",
      date: "",
      bullets: [""]
    };
    const updated = { ...editorData, experience: [...editorData.experience, newExp] };
    setEditorData(updated);
    saveEditorData(updated);
  };

  const removeExperienceItem = (id: string) => {
    if (!editorData) return;
    const updated = { ...editorData, experience: editorData.experience.filter(exp => exp.id !== id) };
    setEditorData(updated);
    saveEditorData(updated);
  };

  // Education changes handlers
  const handleEduChange = (id: string, field: string, value: string) => {
    if (!editorData) return;
    const updatedEdu = editorData.education.map(edu => 
      edu.id === id ? { ...edu, [field]: value } : edu
    );
    const updated = { ...editorData, education: updatedEdu };
    setEditorData(updated);
    saveEditorData(updated);
  };

  const addEducationItem = () => {
    if (!editorData) return;
    const newEdu = {
      id: Math.random().toString(36).substr(2, 9),
      school: "",
      degree: "",
      field: "",
      date: "",
      gpa: "",
      description: ""
    };
    const updated = { ...editorData, education: [...editorData.education, newEdu] };
    setEditorData(updated);
    saveEditorData(updated);
  };

  const removeEducationItem = (id: string) => {
    if (!editorData) return;
    const updated = { ...editorData, education: editorData.education.filter(edu => edu.id !== id) };
    setEditorData(updated);
    saveEditorData(updated);
  };

  // Projects change handlers
  const handleProjChange = (id: string, field: string, value: string) => {
    if (!editorData) return;
    const updatedProj = editorData.projects.map(proj => 
      proj.id === id ? { ...proj, [field]: value } : proj
    );
    const updated = { ...editorData, projects: updatedProj };
    setEditorData(updated);
    saveEditorData(updated);
  };

  const addProjectItem = () => {
    if (!editorData) return;
    const newProj = {
      id: Math.random().toString(36).substr(2, 9),
      name: "",
      techStack: "",
      link: "",
      date: "",
      bullets: [""]
    };
    const updated = { ...editorData, projects: [...editorData.projects, newProj] };
    setEditorData(updated);
    saveEditorData(updated);
  };

  const removeProjectItem = (id: string) => {
    if (!editorData) return;
    const updated = { ...editorData, projects: editorData.projects.filter(proj => proj.id !== id) };
    setEditorData(updated);
    saveEditorData(updated);
  };

  const handleProjBulletChange = (projId: string, idx: number, value: string) => {
    if (!editorData) return;
    const updatedProj = editorData.projects.map(proj => {
      if (proj.id === projId) {
        const newBullets = [...proj.bullets];
        newBullets[idx] = value;
        return { ...proj, bullets: newBullets };
      }
      return proj;
    });
    const updated = { ...editorData, projects: updatedProj };
    setEditorData(updated);
    saveEditorData(updated);
  };

  const addProjBullet = (projId: string) => {
    if (!editorData) return;
    const updatedProj = editorData.projects.map(proj => {
      if (proj.id === projId) {
        return { ...proj, bullets: [...proj.bullets, ""] };
      }
      return proj;
    });
    const updated = { ...editorData, projects: updatedProj };
    setEditorData(updated);
    saveEditorData(updated);
  };

  const removeProjBullet = (projId: string, idx: number) => {
    if (!editorData) return;
    const updatedProj = editorData.projects.map(proj => {
      if (proj.id === projId) {
        return { ...proj, bullets: proj.bullets.filter((_, i) => i !== idx) };
      }
      return proj;
    });
    const updated = { ...editorData, projects: updatedProj };
    setEditorData(updated);
    saveEditorData(updated);
  };

  // Skills handlers
  const handleSkillGroupChange = (id: string, field: string, value: string) => {
    if (!editorData) return;
    const updatedSkills = editorData.skills.map(group => {
      if (group.id === id) {
        if (field === "list") {
          return { ...group, list: value.split(",").map(s => s.trim()) };
        }
        return { ...group, [field]: value };
      }
      return group;
    });
    const updated = { ...editorData, skills: updatedSkills };
    setEditorData(updated);
    saveEditorData(updated);
  };

  const addSkillGroup = () => {
    if (!editorData) return;
    const newGroup = {
      id: Math.random().toString(36).substr(2, 9),
      category: "Skill Group",
      list: []
    };
    const updated = { ...editorData, skills: [...editorData.skills, newGroup] };
    setEditorData(updated);
    saveEditorData(updated);
  };

  const removeSkillGroup = (id: string) => {
    if (!editorData) return;
    const updated = { ...editorData, skills: editorData.skills.filter(g => g.id !== id) };
    setEditorData(updated);
    saveEditorData(updated);
  };

  // Certifications
  const handleCertificationItemChange = (idx: number, value: string) => {
    if (!editorData) return;
    const newList = [...editorData.certifications];
    newList[idx] = value;
    const updated = { ...editorData, certifications: newList };
    setEditorData(updated);
    saveEditorData(updated);
  };

  const addCertificationItem = () => {
    if (!editorData) return;
    const updated = { ...editorData, certifications: [...editorData.certifications, ""] };
    setEditorData(updated);
    saveEditorData(updated);
  };

  const removeCertificationItem = (idx: number) => {
    if (!editorData) return;
    const updated = { ...editorData, certifications: editorData.certifications.filter((_, i) => i !== idx) };
    setEditorData(updated);
    saveEditorData(updated);
  };

  // Languages
  const handleLanguageItemChange = (idx: number, value: string) => {
    if (!editorData) return;
    const newList = [...editorData.languages];
    newList[idx] = value;
    const updated = { ...editorData, languages: newList };
    setEditorData(updated);
    saveEditorData(updated);
  };

  const addLanguageItem = () => {
    if (!editorData) return;
    const updated = { ...editorData, languages: [...editorData.languages, ""] };
    setEditorData(updated);
    saveEditorData(updated);
  };

  const removeLanguageItem = (idx: number) => {
    if (!editorData) return;
    const updated = { ...editorData, languages: editorData.languages.filter((_, i) => i !== idx) };
    setEditorData(updated);
    saveEditorData(updated);
  };

  // Achievements
  const handleAchievementItemChange = (idx: number, value: string) => {
    if (!editorData) return;
    const newList = [...editorData.achievements];
    newList[idx] = value;
    const updated = { ...editorData, achievements: newList };
    setEditorData(updated);
    saveEditorData(updated);
  };

  const addAchievementItem = () => {
    if (!editorData) return;
    const updated = { ...editorData, achievements: [...editorData.achievements, ""] };
    setEditorData(updated);
    saveEditorData(updated);
  };

  const removeAchievementItem = (idx: number) => {
    if (!editorData) return;
    const updated = { ...editorData, achievements: editorData.achievements.filter((_, i) => i !== idx) };
    setEditorData(updated);
    saveEditorData(updated);
  };

  // Calculate circular progress indicator based on completed sections
  const calculateCompleteness = (data: StructuredResume): number => {
    let score = 0;
    if (data.name) score += 15;
    if (data.email && data.phone) score += 15;
    if (data.summary) score += 20;
    if (data.experience.length > 0 && data.experience[0].company) score += 25;
    if (data.education.length > 0 && data.education[0].school) score += 15;
    if (data.skills.length > 0 && data.skills[0]) score += 10;
    return score;
  };

  // Save Title Changes
  const handleSaveTitle = () => {
    if (editingResume && tempTitle.trim()) {
      saveEditorData(editorData!, { jobTitle: tempTitle.trim() });
    }
    setIsTitleEditing(false);
  };

  if (authLoading) {
    return <ResumesSkeleton />;
  }

  // Max Quota limit calculation based on tier
  const maxLimit = activePlan === "free" ? 2 : activePlan === "premium" ? 20 : activePlan === "promax" ? 40 : 40;

  return (
    <div className="no-glow flex flex-col min-h-screen bg-transparent text-[#111827] font-sans select-text">
      
      {/* Dynamic View: LIST VIEW OR EDITOR VIEW */}
      {!editingResume ? (
        
        /* MY RESUMES LIST PAGE (Image 1) */
        <>
          <Navbar />

          <main className="flex-1 w-full flex flex-col gap-6">
            <ScrollFadeIn className="flex flex-col gap-6 w-full">
              {/* Header Details */}
              <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
                <div className="max-w-2xl">
                  <h1 className="text-2xl sm:text-3xl font-semibold text-slate-800 tracking-[-0.02em] flex items-center gap-2 select-none">
                    My Resumes
                  </h1>
                  <p className="text-sm text-slate-500 font-normal mt-1 tabular-nums line-clamp-2">
                    Manage your original resumes, AI-optimized versions, or create and edit resumes in one place. ({allLibraryResumes.length})
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <input
                    ref={libraryFileInputRef}
                    type="file"
                    accept=".pdf,.doc,.docx"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) handleUploadLibraryPdf(f);
                      e.target.value = "";
                    }}
                  />
                  <Button
                    type="button"
                    variant="outline"
                    disabled={uploadingLibraryPdf}
                    onClick={() => libraryFileInputRef.current?.click()}
                    className="h-9 text-xs font-semibold rounded-md px-4 border-slate-300 flex items-center gap-1.5 cursor-pointer"
                  >
                    {uploadingLibraryPdf ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <UploadCloud className="h-4 w-4 text-[#087F6E]" strokeWidth={1.75} />}
                    Upload PDF
                  </Button>
                  <Button
                    onClick={() => handleCreateNewResume()}
                    disabled={actionLoading === "create" || resumes.length >= maxLimit}
                    className="bg-gradient-to-r from-teal-700 via-teal-600 to-teal-500 hover:from-teal-800 hover:to-teal-600 text-white font-semibold h-9 text-xs rounded-md px-4 flex items-center gap-1.5 transition-all cursor-pointer"
                  >
                    {actionLoading === "create" ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Plus className="h-4 w-4" strokeWidth={1.75} />
                    )}
                    New Resume
                  </Button>
                </div>
              </div>

              <HeroOfferBanner variant="resumes" />

              {/* Unified My Resumes Library (exact same logic & UI/UX as AI Apply My Resumes) */}
              {!loading && (() => {
                const optimizedList = allLibraryResumes.filter((r: any) => Boolean(r.hasOptimized));
                const originalList = allLibraryResumes.filter((r: any) => !r.hasOptimized);
                const sourceList = libraryTab === "optimized" ? optimizedList : originalList;
                const sortedList = sourceList
                  .filter((r: any) => {
                    if (!librarySearch.trim()) return true;
                    const q = librarySearch.toLowerCase();
                    return (
                      String(r.jobTitle || "").toLowerCase().includes(q) ||
                      String(r.company || "").toLowerCase().includes(q)
                    );
                  })
                  .sort((a: any, b: any) => {
                    if (librarySort === "score") return (b.scoreAfter || 0) - (a.scoreAfter || 0);
                    if (librarySort === "oldest") return new Date(a.createdAt || 0).getTime() - new Date(b.createdAt || 0).getTime();
                    if (librarySort === "updated") return new Date(b.updatedAt || b.createdAt || 0).getTime() - new Date(a.updatedAt || a.createdAt || 0).getTime();
                    if (librarySort === "name") return String(a.jobTitle || "").localeCompare(String(b.jobTitle || ""));
                    return new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime();
                  });
                const activeList = sortedList.slice(0, visibleCount);
                const hasMore = sortedList.length > visibleCount;
                const baseItem = allLibraryResumes.find((r: any) => r.id === baseResumeId) || originalList[0] || optimizedList[0];

                return (
                  <div className="space-y-4">
                    {/* Base Resume Rectangle Box */}
                    {baseItem && (() => {
                      const baseFileLabel = baseResumeFilename || baseItem.jobTitle || "Resume.pdf";
                      const isBaseDocx = /\.docx?$/i.test(String(baseFileLabel));
                      const baseMenuOpen = openLibraryMenuId === "__base__";
                      return (
                      <div className="relative bg-white border !border-slate-200 rounded-md px-4 py-3 flex items-center justify-between gap-3 overflow-visible">
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="h-11 w-9 rounded-sm bg-white border border-slate-200 flex items-center justify-center relative shrink-0">
                            <FileText className="h-5 w-5 text-slate-500" strokeWidth={1.75} />
                            <span
                              className={`absolute -bottom-1 -left-1 px-1 rounded-sm text-white font-bold leading-tight ${
                                isBaseDocx ? "bg-sky-700 text-[7px]" : "bg-red-600 text-[8px]"
                              }`}
                            >
                              {isBaseDocx ? "DOCX" : "PDF"}
                            </span>
                          </div>
                          <div className="min-w-0">
                            <div className="text-[10px] font-bold uppercase tracking-wider text-[#087F6E]">Base Resume</div>
                            <div className="text-sm font-bold text-slate-900 truncate">
                              {baseFileLabel}
                            </div>
                            <div className="text-[11px] text-slate-500">
                              Used by RoleFuse AI Apply for job applications
                              {baseItem.createdAt ? ` · Uploaded ${formatDate(baseItem.createdAt)}` : ""}
                              {" · "}
                              <span className={extensionConnected ? "text-emerald-700 font-semibold" : "text-amber-700 font-medium"}>
                                Extension {extensionConnected ? "Connected" : "Coming soon"}
                              </span>
                            </div>
                          </div>
                        </div>
                        <div className="relative shrink-0" data-resume-menu-root>
                          <button
                            type="button"
                            aria-label="Base resume actions"
                            onClick={(e) => {
                              e.stopPropagation();
                              setOpenLibraryMenuId(baseMenuOpen ? null : "__base__");
                            }}
                            className="h-8 w-8 rounded-md hover:bg-slate-100 text-slate-600 hover:text-slate-900 flex items-center justify-center transition-colors cursor-pointer"
                          >
                            <MoreVertical className="h-4 w-4" strokeWidth={1.75} />
                          </button>

                          {baseMenuOpen && (
                            <div
                              role="menu"
                              className="absolute right-0 top-10 z-50 w-44 bg-white border border-slate-200 rounded-md shadow-lg py-1 text-xs font-medium text-slate-800"
                              onClick={(e) => e.stopPropagation()}
                            >
                              <button
                                type="button"
                                role="menuitem"
                                onClick={() => {
                                  setOpenLibraryMenuId(null);
                                  handleViewLibraryPdf(baseItem);
                                }}
                                className="w-full text-left px-3 py-2 hover:bg-slate-100 cursor-pointer flex items-center gap-2"
                              >
                                <Eye className="h-3.5 w-3.5 text-slate-500 shrink-0" strokeWidth={1.75} />
                                <span>Preview</span>
                              </button>
                              <Link
                                href="/dashboard"
                                role="menuitem"
                                onClick={() => setOpenLibraryMenuId(null)}
                                className="w-full text-left px-3 py-2 hover:bg-slate-100 cursor-pointer flex items-center gap-2"
                              >
                                <BriefcaseBusiness className="h-3.5 w-3.5 text-[#087F6E] shrink-0" strokeWidth={1.75} />
                                <span>Optimize for Job</span>
                              </Link>
                              <button
                                type="button"
                                role="menuitem"
                                onClick={() => {
                                  setOpenLibraryMenuId(null);
                                  handleOpenEditor(baseItem as ResumeRecord);
                                }}
                                className="w-full text-left px-3 py-2 hover:bg-slate-100 cursor-pointer flex items-center gap-2"
                              >
                                <Edit3 className="h-3.5 w-3.5 text-slate-500 shrink-0" strokeWidth={1.75} />
                                <span>Edit</span>
                              </button>
                            </div>
                          )}
                        </div>
                      </div>
                      );
                    })()}

                    {/* 2 Tabs: Optimized resumes & Original uploads (matches screenshot) */}
                    <div className="flex flex-wrap items-center gap-6 border-b border-slate-200">
                      <button
                        type="button"
                        onClick={() => setLibraryTab("optimized")}
                        className={`pb-2.5 text-sm font-semibold border-b-2 transition-colors cursor-pointer ${
                          libraryTab === "optimized"
                            ? "border-[#087F6E] text-[#087F6E]"
                            : "border-transparent text-slate-500 hover:text-slate-800"
                        }`}
                      >
                        Optimized resumes
                        <span className="ml-1.5 px-1.5 py-0.5 text-[11px] rounded-full bg-slate-100 text-slate-600">
                          {optimizedList.length}
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setLibraryTab("original")}
                        className={`pb-2.5 text-sm font-semibold border-b-2 transition-colors cursor-pointer ${
                          libraryTab === "original"
                            ? "border-[#087F6E] text-[#087F6E]"
                            : "border-transparent text-slate-500 hover:text-slate-800"
                        }`}
                      >
                        Original uploads
                        <span className="ml-1.5 px-1.5 py-0.5 text-[11px] rounded-full bg-slate-100 text-slate-600">
                          {originalList.length}
                        </span>
                      </button>
                    </div>

                    {/* Search Bar + Sort Dropdown */}
                    <div className="flex flex-col sm:flex-row items-stretch sm:items-center sm:justify-between gap-2.5">
                      <div className="relative w-full sm:w-80 md:w-96">
                        <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                        <input
                          type="text"
                          value={librarySearch}
                          onChange={(e) => setLibrarySearch(e.target.value)}
                          placeholder={
                            libraryTab === "original"
                              ? "Search by file name"
                              : "Search by job title, company or resume"
                          }
                          className="w-full h-10 pl-9 pr-3 rounded-lg border border-slate-200 bg-white text-sm"
                        />
                      </div>
                      <div className="flex items-center gap-2.5 shrink-0">
                        <select
                          value={librarySort}
                          onChange={(e) => setLibrarySort(e.target.value as any)}
                          className="h-10 px-3 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-700 cursor-pointer shrink-0"
                          aria-label="Sort resumes"
                        >
                          <option value="newest">Newest first</option>
                          <option value="oldest">Oldest first</option>
                          <option value="score">Highest ATS match</option>
                          <option value="updated">Recently updated</option>
                          <option value="name">Name A–Z</option>
                        </select>
                        <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => setLibraryView("grid")}
                            className={`h-8 w-8 rounded-md flex items-center justify-center cursor-pointer ${libraryView === "grid" ? "bg-teal-50 text-[#087F6E]" : "text-slate-500"}`}
                            aria-label="Grid view"
                          >
                            <LayoutGrid className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setLibraryView("list")}
                            className={`h-8 w-8 rounded-md flex items-center justify-center cursor-pointer ${libraryView === "list" ? "bg-teal-50 text-[#087F6E]" : "text-slate-500"}`}
                            aria-label="List view"
                          >
                            <List className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>

                    {/* 4-boxes (Grid) = Resume preview cards | 3-lines (List) = Horizontal PDF rows */}
                    {libraryView === "grid" ? (
                      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 overflow-visible">
                        {activeList.map((item: any) => {
                          const isBase = item.id === baseResumeId;
                          const menuOpen = openLibraryMenuId === item.id;
                          const previewText = String(item.previewText || item.optimizedText || item.originalText || "").slice(0, 500);
                          return (
                            <div
                              key={item.id}
                              className="relative flex flex-col justify-between bg-white border !border-slate-200 rounded-xl p-4 overflow-visible"
                            >
                              <div
                                className="rounded-lg bg-slate-50 border border-slate-100 h-36 p-3 mb-3 overflow-hidden cursor-pointer flex items-start justify-center"
                                onClick={() => handleViewLibraryPdf(item)}
                              >
                                <div className="w-[72%] bg-white border border-slate-200 rounded-xs p-2 text-[5.5px] leading-[1.35] text-slate-600 whitespace-pre-wrap overflow-hidden h-full">
                                  {previewText || "Optimized Resume Preview"}
                                </div>
                              </div>

                              <div className="flex items-start justify-between gap-2">
                                <div
                                  className="min-w-0 flex-1 cursor-pointer"
                                  onClick={() => handleViewLibraryPdf(item)}
                                >
                                  <h3
                                    className="text-sm font-semibold text-slate-900 line-clamp-2 leading-snug"
                                    title={item.jobTitle || "Optimized Resume"}
                                  >
                                    {item.jobTitle || "Optimized Resume"}
                                  </h3>
                                  <p
                                    className="text-xs text-slate-500 truncate mt-0.5"
                                    title={item.company || "Tailored for job"}
                                  >
                                    {item.company || "Tailored for job"}
                                  </p>
                                </div>

                                <div className="relative shrink-0" data-resume-menu-root>
                                  <button
                                    type="button"
                                    aria-label="Resume actions"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setOpenLibraryMenuId(menuOpen ? null : item.id);
                                    }}
                                    className="h-7 w-7 rounded-md hover:bg-slate-100 flex items-center justify-center text-slate-500 hover:text-slate-800 transition-colors cursor-pointer"
                                  >
                                    <MoreHorizontal className="h-4 w-4" strokeWidth={1.75} />
                                  </button>

                                  {menuOpen && (
                                    <div
                                      role="menu"
                                      className="absolute right-0 top-10 z-50 w-44 bg-white border border-slate-200 rounded-md shadow-xl py-1 text-xs font-medium text-slate-800"
                                      onClick={(e) => e.stopPropagation()}
                                    >
                                      <button type="button" onClick={() => handleViewLibraryPdf(item)} className="w-full text-left px-3 py-2 hover:bg-slate-100 cursor-pointer">View</button>
                                      <button type="button" onClick={() => handleEditLibraryResume(item)} className="w-full text-left px-3 py-2 hover:bg-slate-100 cursor-pointer">Edit</button>
                                      <button type="button" onClick={() => handleSetBaseResume(item)} className="w-full text-left px-3 py-2 hover:bg-slate-100 cursor-pointer">Set as Base Resume</button>
                                      <button type="button" onClick={() => handleDownloadLibraryPdf(item)} className="w-full text-left px-3 py-2 hover:bg-slate-100 cursor-pointer">Download PDF</button>
                                      <button type="button" onClick={() => handleRequestDeleteLibraryResume(item)} className="w-full text-left px-3 py-2 text-red-600 hover:bg-red-50 cursor-pointer">Delete</button>
                                    </div>
                                  )}
                                </div>
                              </div>

                              <div className="flex items-center justify-between gap-2 pt-3 mt-3 border-t border-slate-100 text-xs">
                                <div className="flex items-center gap-2.5 min-w-0">
                                  {libraryTab === "original" ? (
                                    <span className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 shrink-0">
                                      <FileText className="h-3.5 w-3.5 shrink-0" strokeWidth={1.75} />
                                      Original
                                    </span>
                                  ) : (
                                    <span className="inline-flex items-center gap-1 text-xs font-medium text-[#087F6E] shrink-0">
                                      <CircleCheck className="h-3.5 w-3.5 shrink-0" strokeWidth={1.75} />
                                      Optimized
                                    </span>
                                  )}
                                  {isBase && (
                                    <span className="text-xs font-medium text-[#087F6E] shrink-0">Base Resume</span>
                                  )}
                                  <span className="text-[11px] text-slate-400 truncate tabular-nums">
                                    {item.createdAt ? new Date(item.createdAt).toLocaleDateString() : ""}
                                  </span>
                                </div>
                                {typeof item.scoreAfter === "number" && item.scoreAfter > 0 && (
                                  <span className="text-xs font-semibold text-[#087F6E] tabular-nums shrink-0">
                                    {item.scoreAfter}%
                                  </span>
                                )}
                              </div>
                            </div>
                          );
                        })}
                        {activeList.length === 0 && (
                          <div className="col-span-full py-8 text-center text-xs text-slate-500 bg-white rounded-md border border-slate-200">
                            No optimized resumes match your search yet.
                          </div>
                        )}
                      </div>
                    ) : (
                    /* Exact horizontal PDF rows matching screenshot (clean neutral border, no teal outline on first PDF) */
                    <div className="flex flex-col gap-2.5 overflow-visible">
                      {activeList.map((item: any) => {
                        const isBase = item.id === baseResumeId;
                        const menuOpen = openLibraryMenuId === item.id;
                        return (
                          <div
                            key={item.id}
                            className="relative bg-white rounded-md px-4 py-3 border !border-slate-200 transition-all flex items-center justify-between gap-3 overflow-visible"
                          >
                            <div
                              className="flex items-center gap-3 min-w-0 flex-1 cursor-pointer"
                              onClick={() => handleViewLibraryPdf(item)}
                            >
                              <div className="h-10 w-8 rounded-sm bg-slate-100 border border-slate-200 flex items-center justify-center relative shrink-0">
                                <FileText className="h-4 w-4 text-slate-500" strokeWidth={1.75} />
                                {(() => {
                                  const isItemDocx = /\.docx?$/i.test(String(item.jobTitle || item.filename || ""));
                                  return (
                                    <span
                                      className={`absolute -bottom-1 -left-1 px-1 py-0.2 rounded-sm text-white font-bold leading-tight ${
                                        isItemDocx ? "bg-sky-700 text-[6.5px]" : "bg-red-600 text-[7.5px]"
                                      }`}
                                    >
                                      {isItemDocx ? "DOCX" : "PDF"}
                                    </span>
                                  );
                                })()}
                              </div>
                              <div className="min-w-0 flex-1">
                                <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5">
                                  <span
                                    className="text-sm font-semibold text-slate-900 truncate"
                                    title={item.jobTitle || "Untitled Resume"}
                                  >
                                    {item.jobTitle || "Untitled Resume"}
                                  </span>
                                  {libraryTab === "original" ? (
                                    <span className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 shrink-0">
                                      <FileText className="h-3.5 w-3.5 shrink-0" strokeWidth={1.75} />
                                      Original
                                    </span>
                                  ) : (
                                    <span className="inline-flex items-center gap-1 text-xs font-medium text-[#087F6E] shrink-0">
                                      <CircleCheck className="h-3.5 w-3.5 shrink-0" strokeWidth={1.75} />
                                      Optimized
                                    </span>
                                  )}
                                  {isBase && (
                                    <span className="text-xs font-medium text-[#087F6E] shrink-0">
                                      Base Resume
                                    </span>
                                  )}
                                </div>
                                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 mt-0.5">
                                  {item.createdAt && (
                                    <span className="text-[11px] tabular-nums">{new Date(item.createdAt).toLocaleDateString()}</span>
                                  )}
                                  {item.company && item.company !== "Uploaded Resume" && (
                                    <span className="truncate">&bull; {item.company}</span>
                                  )}
                                  {typeof item.scoreAfter === "number" && item.scoreAfter > 0 && (
                                    <span className="font-semibold text-[#087F6E] tabular-nums">&bull; {item.scoreAfter}%</span>
                                  )}
                                </div>
                              </div>
                            </div>

                            <div className="relative shrink-0" data-resume-menu-root>
                              <button
                                type="button"
                                aria-label="Resume actions"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setOpenLibraryMenuId(menuOpen ? null : item.id);
                                }}
                                className="h-7 w-7 rounded-md hover:bg-slate-100 flex items-center justify-center text-slate-500 hover:text-slate-800 transition-colors cursor-pointer"
                              >
                                <MoreHorizontal className="h-4 w-4" strokeWidth={1.75} />
                              </button>

                              {menuOpen && (
                                <div
                                  role="menu"
                                  className="absolute right-0 top-10 z-50 w-44 bg-white border border-slate-200 rounded-md shadow-xl py-1 text-xs font-medium text-slate-800"
                                  onClick={(e) => e.stopPropagation()}
                                >
                                  <button type="button" onClick={() => handleViewLibraryPdf(item)} className="w-full text-left px-3 py-2 hover:bg-slate-100 cursor-pointer">View</button>
                                  <button type="button" onClick={() => handleEditLibraryResume(item)} className="w-full text-left px-3 py-2 hover:bg-slate-100 cursor-pointer">Edit</button>
                                  <button type="button" onClick={() => handleSetBaseResume(item)} className="w-full text-left px-3 py-2 hover:bg-slate-100 cursor-pointer">Set as Base Resume</button>
                                  <button type="button" onClick={() => handleDownloadLibraryPdf(item)} className="w-full text-left px-3 py-2 hover:bg-slate-100 cursor-pointer">Download PDF</button>
                                  <button type="button" onClick={() => handleRequestDeleteLibraryResume(item)} className="w-full text-left px-3 py-2 text-red-600 hover:bg-red-50 cursor-pointer">Delete</button>
                                </div>
                              )}
                            </div>
                          </div>
                        );
                      })}
                      {activeList.length === 0 && (
                        <div className="py-8 text-center text-xs text-slate-500 bg-white rounded-md border border-slate-200">
                          No {libraryTab === "optimized" ? "optimized resumes" : "original uploads"} match your search yet.
                        </div>
                      )}
                    </div>
                    )}

                    {/* Load More Pagination */}
                    {hasMore && (
                      <div className="flex justify-center pt-1">
                        <Button
                          type="button"
                          variant="outline"
                          onClick={() => setVisibleCount((prev) => prev + 12)}
                          className="h-9 px-5 text-xs font-semibold cursor-pointer"
                        >
                          Load more ({sortedList.length - visibleCount} remaining)
                        </Button>
                      </div>
                    )}

                    {/* Drag-and-Drop PDF/DOCX Upload Area (Original uploads tab) */}
                    {libraryTab === "original" && (
                      <button
                        type="button"
                        disabled={uploadingLibraryPdf}
                        onClick={() => libraryFileInputRef.current?.click()}
                        onDragOver={(e) => {
                          e.preventDefault();
                          setIsDraggingUpload(true);
                        }}
                        onDragLeave={() => setIsDraggingUpload(false)}
                        onDrop={(e) => {
                          e.preventDefault();
                          setIsDraggingUpload(false);
                          const f = e.dataTransfer.files?.[0];
                          if (f) handleUploadLibraryPdf(f);
                        }}
                        className={`w-full border-2 border-dashed border-[#087F6E] rounded-xl p-6 text-center transition-colors cursor-pointer space-y-1 ${
                          isDraggingUpload ? "bg-teal-50/70" : "bg-white"
                        }`}
                      >
                        <UploadCloud className="h-5 w-5 text-[#087F6E] mx-auto" />
                        <div className="text-xs font-bold text-slate-800">
                          {uploadingLibraryPdf ? "Uploading & extracting resume..." : <>Drop a PDF or DOCX here, or <span className="text-[#087F6E]">browse</span></>}
                        </div>
                        <div className="text-[11px] text-slate-500">
                          Supports PDF &amp; DOCX up to 10 MB. Text-based PDFs work best so AI can read them accurately.
                        </div>
                      </button>
                    )}
                  </div>
                );
              })()}

              {/* Show skeleton while loading, or ATS template empty state only when user has zero resumes */}
              {loading ? (
                <ResumesGridSkeleton />
              ) : allLibraryResumes.length === 0 && resumes.length === 0 ? (
                
                /* Empty state listing with visual ATS template cards */
                <div className="space-y-8">
                  <div className="flex flex-col items-center justify-center border border-dashed border-slate-300 hover:border-teal-400 rounded-2xl p-8 sm:p-10 text-center bg-white transition-colors">
                    <div className="h-12 w-12 rounded-2xl bg-teal-50 border border-teal-200 flex items-center justify-center text-teal-600 mb-3">
                      <FileText className="h-6 w-6" />
                    </div>
                    <h3 className="font-semibold text-slate-800 text-lg">Build Your First ATS Resume</h3>
                    <p className="text-xs sm:text-sm text-slate-500 max-w-md mt-1 leading-relaxed font-normal">
                      Start from scratch or select a pre-engineered ATS template verified against Workday, Taleo, and Greenhouse parsers.
                    </p>
                    <div className="mt-5">
                      <Button 
                        onClick={() => handleCreateNewResume()}
                        className="bg-gradient-to-r from-teal-700 via-teal-600 to-teal-500 hover:from-teal-800 hover:to-teal-600 text-white font-semibold text-xs rounded-xl px-6 h-10 cursor-pointer"
                      >
                        Create Blank Resume
                      </Button>
                    </div>
                  </div>

                  {/* Pre-Approved Template Choices with Realistic Mockups */}
                  <div className="space-y-4">
                    <div className="flex items-center justify-between">
                      <div>
                        <h4 className="font-heading font-extrabold text-lg text-slate-900">
                          Or Start with a Verified ATS Template
                        </h4>
                        <p className="text-xs text-slate-500">
                          Pre-formatted document structures designed for 98%+ parser compliance.
                        </p>
                      </div>
                      <Link href="/ats-resume#templates">
                        <span className="text-xs font-bold text-[#087F6E] hover:underline cursor-pointer">
                          View All Formats
                        </span>
                      </Link>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
                      {[
                        {
                          id: "financial-analyst",
                          name: "Financial Data Analyst",
                          tagline: "Executive quantitative single-column ATS layout",
                          atsScore: "99%",
                          image: "/templates/financial-analyst.png",
                        },
                        {
                          id: "kickresume-black",
                          name: "Modern Black ATS",
                          tagline: "High-contrast clean tech format engineered for ATS parsers",
                          atsScore: "98%",
                          image: "/templates/kickresume-black.png",
                        },
                        {
                          id: "classic-ats",
                          name: "Classic Corporate ATS",
                          tagline: "Traditional single-column format preferred by Fortune 500",
                          atsScore: "98%",
                          image: "/templates/classic-ats.webp",
                        },
                        {
                          id: "resumedone-clean",
                          name: "Clean Minimalist ATS",
                          tagline: "Streamlined modern structure with optimal OCR readability",
                          atsScore: "97%",
                          image: "/templates/resumedone-clean.png",
                        },
                      ].map((tmpl) => (
                        <div
                          key={tmpl.id}
                          className="bg-white border border-slate-200 hover:border-[#087F6E] rounded-2xl p-4 flex flex-col justify-between space-y-3 shadow-xs hover:shadow-md transition-all group"
                        >
                          <div className="space-y-3">
                            <div className="relative rounded-xl overflow-hidden border border-slate-200 bg-slate-50 aspect-[3/4] w-full group-hover:border-[#087F6E]/40 transition-colors">
                              <img
                                src={tmpl.image}
                                alt={tmpl.name}
                                className="w-full h-full object-cover object-top hover:scale-[1.02] transition-transform duration-300 select-none"
                              />
                              <div className="absolute top-2.5 right-2.5 z-10">
                                <span className="text-[10px] font-bold text-[#087F6E] bg-white/95 backdrop-blur-xs px-2.5 py-1 rounded-full border border-teal-200 shadow-xs select-none">
                                  {tmpl.atsScore} ATS
                                </span>
                              </div>
                            </div>

                            <div className="space-y-0.5 px-0.5">
                              <h3 className="font-bold text-sm text-slate-900 group-hover:text-[#087F6E] transition-colors">{tmpl.name}</h3>
                              <p className="text-[11px] text-slate-500 leading-snug">{tmpl.tagline}</p>
                            </div>
                          </div>

                          <div className="pt-2 border-t border-slate-100">
                            <Button
                              onClick={() => handleCreateNewResume(tmpl.id)}
                              className="w-full h-10 bg-[#087F6E] hover:bg-[#065F53] text-white text-xs font-bold rounded-xl shadow-xs transition-all cursor-pointer"
                            >
                              Use This Template
                            </Button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>

              ) : null}
            </ScrollFadeIn>
          </main>
        </>

      ) : (

        /* RESUME BUILDER SPLIT-SCREEN EDITOR PAGE (Image 2) */
        <div className="flex flex-col h-screen overflow-hidden bg-[#f8fafc]">
          
          {/* Header Row */}
          <header className="border-b border-slate-200 bg-white px-3 sm:px-6 py-2.5 sm:py-3 flex items-center justify-between z-10 shrink-0">
            <div className="flex items-center gap-2 sm:gap-3 min-w-0">
              <button
                type="button"
                onClick={() => setEditingResume(null)}
                className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-md border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer shrink-0"
                aria-label="Back to My Resumes"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                <span>My Resumes</span>
              </button>
              <div className="flex items-center gap-1.5 min-w-0">
                {isTitleEditing ? (
                  <div className="flex items-center gap-1.5">
                    <Input
                      value={tempTitle}
                      onChange={(e) => setTempTitle(e.target.value)}
                      onBlur={handleSaveTitle}
                      onKeyDown={(e) => e.key === "Enter" && handleSaveTitle()}
                      autoFocus
                      className="h-7 w-32 sm:w-48 text-xs border-slate-200 bg-white text-slate-900 rounded px-2 focus:border-[#0d6e5a]"
                    />
                    <Button onClick={handleSaveTitle} size="sm" className="h-7 bg-[#0d6e5a] hover:bg-[#094d3f] text-white text-[10px] rounded px-2">Save</Button>
                  </div>
                ) : (
                  <div className="flex items-center gap-1.5 min-w-0 select-text">
                    <span className="font-extrabold text-xs sm:text-sm text-slate-900 truncate max-w-[120px] xs:max-w-[180px] sm:max-w-xs">{editingResume.jobTitle || "Untitled Resume"}</span>
                    <button 
                      onClick={() => setIsTitleEditing(true)}
                      className="text-slate-400 hover:text-slate-600 shrink-0"
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                )}
              </div>
            </div>

            <div className="flex items-center gap-2.5 shrink-0 flex-wrap">
              <div className="flex items-center gap-1 text-[10px] sm:text-[11px] text-emerald-700 font-bold bg-emerald-50 border border-emerald-200 px-2.5 sm:px-3 py-1 rounded-md">
                <Check className="h-3 w-3 sm:h-3.5 sm:w-3.5" />
                <span>Auto-saved</span>
              </div>
            </div>
          </header>

          {/* Mobile Tab Switcher (Visible only on mobile/tablet < lg) */}
          <div className="lg:hidden flex items-center justify-center px-3 py-2 bg-white border-b border-slate-200 shrink-0 shadow-sm">
            <div className="grid grid-cols-2 bg-slate-100 p-1 rounded-xl w-full max-w-sm border border-slate-200 gap-1">
              <button
                type="button"
                onClick={() => setMobileTab("fields")}
                className={`py-1.5 px-3 rounded-lg text-xs font-bold transition-all flex items-center justify-center gap-1.5 ${
                  mobileTab === "fields"
                    ? "bg-white text-[#0d6e5a] shadow-sm font-black border border-slate-200/80"
                    : "text-slate-500 hover:text-slate-900"
                }`}
              >
                <Edit3 className="h-3.5 w-3.5" />
                Edit Form Fields
              </button>
              <button
                type="button"
                onClick={() => setMobileTab("preview")}
                className={`py-1.5 px-3 rounded-lg text-xs font-bold transition-all flex items-center justify-center gap-1.5 ${
                  mobileTab === "preview"
                    ? "bg-white text-[#0d6e5a] shadow-sm font-black border border-slate-200/80"
                    : "text-slate-500 hover:text-slate-900"
                }`}
              >
                <FileText className="h-3.5 w-3.5" />
                Live Preview
              </button>
            </div>
          </div>

          {/* Split Columns Layout */}
          <div className="flex-1 flex overflow-hidden w-full items-stretch">
            
            {/* Left Column: Editor fields scrollable inputs */}
            <div className={`w-full lg:w-1/2 overflow-y-auto border-r border-slate-200 px-3 py-4 sm:px-6 sm:py-6 space-y-4 bg-[#f8fafc] ${mobileTab === "fields" ? "block" : "hidden lg:block"}`}>
              
              {editorData && (
                <>
                  {/* Accordion 1: Personal info */}
                  <div className="border border-slate-200 bg-white rounded-xl overflow-hidden shadow-sm">
                    <button
                      onClick={() => toggleCollapsible("personal")}
                      className="w-full flex items-center justify-between p-4 bg-slate-50 border-b border-slate-200 text-xs font-bold text-slate-800 uppercase tracking-wider"
                    >
                      <span className="flex items-center gap-2">
                        <UserIcon className="h-4 w-4 text-[#0d6e5a]" />
                        Personal Info
                      </span>
                      {collapsibles.personal ? <ChevronUp className="h-4 w-4 text-slate-500" /> : <ChevronDown className="h-4 w-4 text-slate-500" />}
                    </button>

                    {collapsibles.personal && (
                      <div className="p-3.5 sm:p-4 grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4 text-xs font-semibold select-none">
                        <div className="space-y-1">
                          <label className="text-[10px] text-slate-500 uppercase tracking-wide">Full Name</label>
                          <Input
                            placeholder="Your Full Name"
                            value={editorData.name}
                            onChange={(e) => handlePersonalInfoChange("name", e.target.value)}
                            autoComplete="off"
                            autoCorrect="off"
                            autoCapitalize="off"
                            spellCheck={false}
                            data-lpignore="true"
                            className="h-9 border-slate-200 bg-white text-slate-900 focus:border-[#0d6e5a]"
                          />
                        </div>
                        <div className="space-y-1">
                          <label className="text-[10px] text-slate-500 uppercase tracking-wide">Email</label>
                          <Input
                            placeholder="name@example.com"
                            value={editorData.email}
                            onChange={(e) => handlePersonalInfoChange("email", e.target.value)}
                            autoComplete="off"
                            autoCorrect="off"
                            autoCapitalize="off"
                            spellCheck={false}
                            data-lpignore="true"
                            className="h-9 border-slate-200 bg-white text-slate-900 focus:border-[#0d6e5a]"
                          />
                        </div>
                        <div className="space-y-1">
                          <label className="text-[10px] text-slate-500 uppercase tracking-wide">Phone Number</label>
                          <Input
                            placeholder="+1 (555) 000-0000"
                            value={editorData.phone}
                            onChange={(e) => handlePersonalInfoChange("phone", e.target.value)}
                            autoComplete="off"
                            autoCorrect="off"
                            autoCapitalize="off"
                            spellCheck={false}
                            data-lpignore="true"
                            className="h-9 border-slate-200 bg-white text-slate-900 focus:border-[#0d6e5a]"
                          />
                        </div>
                        <div className="space-y-1">
                          <label className="text-[10px] text-slate-500 uppercase tracking-wide">Location</label>
                          <Input
                            placeholder="City, State / Country"
                            value={editorData.location}
                            onChange={(e) => handlePersonalInfoChange("location", e.target.value)}
                            autoComplete="off"
                            autoCorrect="off"
                            autoCapitalize="off"
                            spellCheck={false}
                            data-lpignore="true"
                            className="h-9 border-slate-200 bg-white text-slate-900 focus:border-[#0d6e5a]"
                          />
                        </div>
                        <div className="space-y-1">
                          <label className="text-[10px] text-slate-500 uppercase tracking-wide">LinkedIn Profile</label>
                          <Input
                            placeholder="linkedin.com/in/yourprofile"
                            value={editorData.linkedin}
                            onChange={(e) => handlePersonalInfoChange("linkedin", e.target.value)}
                            autoComplete="off"
                            autoCorrect="off"
                            autoCapitalize="off"
                            spellCheck={false}
                            data-lpignore="true"
                            className="h-9 border-slate-200 bg-white text-slate-900 focus:border-[#0d6e5a]"
                          />
                        </div>
                        <div className="space-y-1">
                          <label className="text-[10px] text-slate-500 uppercase tracking-wide">GitHub Profile</label>
                          <Input
                            placeholder="github.com/yourusername"
                            value={editorData.github || ""}
                            onChange={(e) => handlePersonalInfoChange("github", e.target.value)}
                            autoComplete="off"
                            autoCorrect="off"
                            autoCapitalize="off"
                            spellCheck={false}
                            data-lpignore="true"
                            className="h-9 border-slate-200 bg-white text-slate-900 focus:border-[#0d6e5a]"
                          />
                        </div>
                        <div className="space-y-1">
                          <label className="text-[10px] text-slate-500 uppercase tracking-wide">Portfolio / Website</label>
                          <Input
                            placeholder="yourportfolio.com"
                            value={editorData.website}
                            onChange={(e) => handlePersonalInfoChange("website", e.target.value)}
                            autoComplete="off"
                            autoCorrect="off"
                            autoCapitalize="off"
                            spellCheck={false}
                            data-lpignore="true"
                            className="h-9 border-slate-200 bg-white text-slate-900 focus:border-[#0d6e5a]"
                          />
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Accordion 2: Professional Summary */}
                  <div className="border border-slate-200 bg-white rounded-xl overflow-hidden shadow-sm">
                    <button
                      onClick={() => toggleCollapsible("summary")}
                      className="w-full flex items-center justify-between p-4 bg-slate-50 border-b border-slate-200 text-xs font-bold text-slate-800 uppercase tracking-wider"
                    >
                      <span className="flex items-center gap-2">
                        <FileText className="h-4 w-4 text-[#0d6e5a]" />
                        Professional Summary
                      </span>
                      {collapsibles.summary ? <ChevronUp className="h-4 w-4 text-slate-500" /> : <ChevronDown className="h-4 w-4 text-slate-500" />}
                    </button>

                    {collapsibles.summary && (
                      <div className="p-4 space-y-3 select-none">
                        <div className="flex justify-between items-center">
                          <label className="text-[10px] text-slate-500 font-bold uppercase tracking-wide">Summary Text</label>
                          <Button
                            type="button"
                            onClick={handleImproveSummary}
                            disabled={actionLoading === "improve-summary"}
                            className="bg-[#0d6e5a] hover:bg-[#094d3f] text-white h-7 text-[10px] font-bold px-3 gap-1 rounded-full shadow-sm transition-colors"
                          >
                            {actionLoading === "improve-summary" ? (
                              <Loader2 className="h-3 w-3 animate-spin text-white" />
                            ) : (
                              <Sparkles className="h-3 w-3" />
                            )}
                            Improve
                          </Button>
                        </div>
                        <textarea
                          placeholder="Write a concise overview of your skills and career targets..."
                          value={editorData.summary}
                          onChange={(e) => handleSummaryChange(e.target.value)}
                          rows={4}
                          autoComplete="off"
                          spellCheck={false}
                          className="w-full p-2.5 border border-slate-200 bg-white text-slate-900 rounded-lg focus:border-[#0d6e5a] outline-none focus:ring-1 focus:ring-[#0d6e5a] font-sans text-xs resize-none"
                        />
                      </div>
                    )}
                  </div>

                  {/* Accordion 3: Technical Skills Details */}
                  <div className="border border-slate-200 bg-white rounded-xl overflow-hidden shadow-sm">
                    <button
                      onClick={() => toggleCollapsible("skills")}
                      className="w-full flex items-center justify-between p-4 bg-slate-50 border-b border-slate-200 text-xs font-bold text-slate-800 uppercase tracking-wider"
                    >
                      <span className="flex items-center gap-2">
                        <Wrench className="h-4 w-4 text-[#0d6e5a]" />
                        Technical Skills
                      </span>
                      {collapsibles.skills ? <ChevronUp className="h-4 w-4 text-slate-500" /> : <ChevronDown className="h-4 w-4 text-slate-500" />}
                    </button>

                    {collapsibles.skills && (
                      <div className="p-4 space-y-4 select-none">
                        {editorData.skills.map((group) => (
                          <div key={group.id} className="border border-slate-200 bg-slate-50/50 rounded-lg p-3 space-y-3 relative">
                            <button
                              onClick={() => removeSkillGroup(group.id)}
                              className="absolute top-2 right-2 text-slate-400 hover:text-red-500"
                              title="Delete Group"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                              <div className="space-y-1">
                                <label className="text-[9px] text-slate-500 font-bold uppercase tracking-wider">Category</label>
                                <Input
                                  placeholder="e.g. Languages"
                                  value={group.category}
                                  onChange={(e) => handleSkillGroupChange(group.id, "category", e.target.value)}
                                  className="h-8 border-slate-200 bg-white text-slate-900 focus:border-[#0d6e5a] text-xs"
                                />
                              </div>
                              <div className="space-y-1">
                                <label className="text-[9px] text-slate-500 font-bold uppercase tracking-wider">Skills (Comma-separated)</label>
                                <Input
                                  placeholder="e.g. React, Node.js"
                                  value={group.list.join(", ")}
                                  onChange={(e) => handleSkillGroupChange(group.id, "list", e.target.value)}
                                  className="h-8 border-slate-200 bg-white text-slate-900 focus:border-[#0d6e5a] text-xs"
                                />
                              </div>
                            </div>
                          </div>
                        ))}

                        <Button
                          onClick={addSkillGroup}
                          className="w-full bg-white border border-slate-200 text-slate-700 hover:text-[#0d6e5a] hover:border-[#0d6e5a] h-8 text-[11px] font-bold rounded-lg transition-colors"
                        >
                          + Add Skill Group
                        </Button>
                      </div>
                    )}
                  </div>

                  {/* Accordion 4: Experience / Internship Cards */}
                  <div className="border border-slate-200 bg-white rounded-xl overflow-hidden shadow-sm">
                    <button
                      onClick={() => toggleCollapsible("experience")}
                      className="w-full flex items-center justify-between p-4 bg-slate-50 border-b border-slate-200 text-xs font-bold text-slate-800 uppercase tracking-wider"
                    >
                      <span className="flex items-center gap-2">
                        <Briefcase className="h-4 w-4 text-[#0d6e5a]" />
                        Experience / Internship
                      </span>
                      {collapsibles.experience ? <ChevronUp className="h-4 w-4 text-slate-500" /> : <ChevronDown className="h-4 w-4 text-slate-500" />}
                    </button>

                    {collapsibles.experience && (
                      <div className="p-4 space-y-4 select-none">
                        {editorData.experience.map((exp) => (
                          <div key={exp.id} className="border border-slate-200 bg-slate-50/50 rounded-lg p-3 space-y-3 relative">
                            <button
                              onClick={() => removeExperienceItem(exp.id)}
                              className="absolute top-2 right-2 text-slate-400 hover:text-red-500"
                              title="Delete Item"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                              <div className="space-y-1">
                                <label className="text-[9px] text-slate-500 font-bold uppercase tracking-wider">Company</label>
                                <Input
                                  value={exp.company}
                                  onChange={(e) => handleExpChange(exp.id, "company", e.target.value)}
                                  className="h-8 border-slate-200 bg-white text-slate-900 focus:border-[#0d6e5a] text-xs"
                                />
                              </div>
                              <div className="space-y-1">
                                <label className="text-[9px] text-slate-500 font-bold uppercase tracking-wider">Title</label>
                                <Input
                                  value={exp.title}
                                  onChange={(e) => handleExpChange(exp.id, "title", e.target.value)}
                                  className="h-8 border-slate-200 bg-white text-slate-900 focus:border-[#0d6e5a] text-xs"
                                />
                              </div>
                            </div>

                            <div className="space-y-1 text-xs">
                              <label className="text-[9px] text-slate-500 font-bold uppercase tracking-wider">Dates Active</label>
                              <Input
                                value={exp.date}
                                onChange={(e) => handleExpChange(exp.id, "date", e.target.value)}
                                className="h-8 border-slate-200 bg-white text-slate-900 focus:border-[#0d6e5a] text-xs"
                              />
                            </div>

                            {/* Bullet points mapping */}
                            <div className="space-y-2">
                              <label className="text-[9px] text-slate-500 font-bold uppercase tracking-wider block">Description Bullets</label>
                              {exp.bullets.map((bullet, idx) => (
                                <div key={idx} className="flex gap-2 items-start">
                                  <span className="text-slate-400 text-xs select-none mt-2">•</span>
                                  <textarea
                                    value={bullet}
                                    onChange={(e) => handleExpBulletChange(exp.id, idx, e.target.value)}
                                    className="w-full min-h-[38px] py-2 px-3 rounded-lg border border-slate-200 bg-white text-slate-900 focus:border-[#0d6e5a] text-xs resize-none overflow-hidden"
                                    placeholder="Add detail bullet..."
                                    rows={1}
                                    onInput={(e) => {
                                      const target = e.target as HTMLTextAreaElement;
                                      target.style.height = "auto";
                                      target.style.height = `${target.scrollHeight}px`;
                                    }}
                                  />
                                  <button
                                    onClick={() => removeExpBullet(exp.id, idx)}
                                    className="text-slate-400 hover:text-red-500 p-1 mt-1"
                                  >
                                    <Trash2 className="h-3 w-3" />
                                  </button>
                                </div>
                              ))}
                              <Button
                                type="button"
                                onClick={() => addExpBullet(exp.id)}
                                className="bg-white border border-slate-200 text-slate-600 hover:text-slate-900 h-7 text-[10px] rounded-lg px-3"
                              >
                                + Add Bullet
                              </Button>
                            </div>
                          </div>
                        ))}

                        <Button
                          onClick={addExperienceItem}
                          className="w-full bg-white border border-slate-200 text-slate-700 hover:text-[#0d6e5a] hover:border-[#0d6e5a] h-8 text-[11px] font-bold rounded-lg transition-colors"
                        >
                          + Add Experience
                        </Button>
                      </div>
                    )}
                  </div>

                  {/* Accordion 5: Projects Info */}
                  <div className="border border-slate-200 bg-white rounded-xl overflow-hidden shadow-sm">
                    <button
                      onClick={() => toggleCollapsible("projects")}
                      className="w-full flex items-center justify-between p-4 bg-slate-50 border-b border-slate-200 text-xs font-bold text-slate-800 uppercase tracking-wider"
                    >
                      <span className="flex items-center gap-2">
                        <FolderGit className="h-4 w-4 text-[#0d6e5a]" />
                        Projects
                      </span>
                      {collapsibles.projects ? <ChevronUp className="h-4 w-4 text-slate-500" /> : <ChevronDown className="h-4 w-4 text-slate-500" />}
                    </button>

                    {collapsibles.projects && (
                      <div className="p-4 space-y-4 select-none">
                        {editorData.projects.map((proj) => (
                          <div key={proj.id} className="border border-slate-200 bg-slate-50/50 rounded-lg p-3 space-y-3 relative">
                            <button
                              onClick={() => removeProjectItem(proj.id)}
                              className="absolute top-2 right-2 text-slate-400 hover:text-red-500"
                              title="Delete Item"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                              <div className="space-y-1">
                                <label className="text-[9px] text-slate-500 font-bold uppercase tracking-wider">Project Name</label>
                                <Input
                                  value={proj.name}
                                  onChange={(e) => handleProjChange(proj.id, "name", e.target.value)}
                                  className="h-8 border-slate-200 bg-white text-slate-900 focus:border-[#0d6e5a] text-xs"
                                />
                              </div>
                              <div className="space-y-1">
                                <label className="text-[9px] text-slate-500 font-bold uppercase tracking-wider">Tech Stack</label>
                                <Input
                                  value={proj.techStack}
                                  onChange={(e) => handleProjChange(proj.id, "techStack", e.target.value)}
                                  className="h-8 border-slate-200 bg-white text-slate-900 focus:border-[#0d6e5a] text-xs"
                                  placeholder="e.g. React, Node.js, PostgreSQL"
                                />
                              </div>
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                              <div className="space-y-1">
                                <label className="text-[9px] text-slate-500 font-bold uppercase tracking-wider">Link (Optional)</label>
                                <Input
                                  value={proj.link}
                                  onChange={(e) => handleProjChange(proj.id, "link", e.target.value)}
                                  className="h-8 border-slate-200 bg-white text-slate-900 focus:border-[#0d6e5a] text-xs"
                                  placeholder="e.g. github.com/username/project"
                                />
                              </div>
                              <div className="space-y-1">
                                <label className="text-[9px] text-slate-500 font-bold uppercase tracking-wider">Date/Duration</label>
                                <Input
                                  value={proj.date}
                                  onChange={(e) => handleProjChange(proj.id, "date", e.target.value)}
                                  className="h-8 border-slate-200 bg-white text-slate-900 focus:border-[#0d6e5a] text-xs"
                                  placeholder="e.g. Jan 2024"
                                />
                              </div>
                            </div>

                            {/* Bullets mapping */}
                            <div className="space-y-2">
                              <label className="text-[9px] text-slate-500 font-bold uppercase tracking-wider block">Description Bullets</label>
                              {proj.bullets.map((bullet, idx) => (
                                <div key={idx} className="flex gap-2 items-start">
                                  <span className="text-slate-400 text-xs select-none mt-2">•</span>
                                  <textarea
                                    value={bullet}
                                    onChange={(e) => handleProjBulletChange(proj.id, idx, e.target.value)}
                                    className="w-full min-h-[38px] py-2 px-3 rounded-lg border border-slate-200 bg-white text-slate-900 focus:border-[#0d6e5a] text-xs resize-none overflow-hidden"
                                    placeholder="Add project bullet..."
                                    rows={1}
                                    onInput={(e) => {
                                      const target = e.target as HTMLTextAreaElement;
                                      target.style.height = "auto";
                                      target.style.height = `${target.scrollHeight}px`;
                                    }}
                                  />
                                  <button
                                    onClick={() => removeProjBullet(proj.id, idx)}
                                    className="text-slate-400 hover:text-red-500 p-1 mt-1"
                                  >
                                    <Trash2 className="h-3 w-3" />
                                  </button>
                                </div>
                              ))}
                              <Button
                                type="button"
                                onClick={() => addProjBullet(proj.id)}
                                className="bg-white border border-slate-200 text-slate-600 hover:text-slate-900 h-7 text-[10px] rounded-lg px-3"
                              >
                                + Add Bullet
                              </Button>
                            </div>
                          </div>
                        ))}

                        <Button
                          onClick={addProjectItem}
                          className="w-full bg-white border border-slate-200 text-slate-700 hover:text-[#0d6e5a] hover:border-[#0d6e5a] h-8 text-[11px] font-bold rounded-lg transition-colors"
                        >
                          + Add Project
                        </Button>
                      </div>
                    )}
                  </div>

                  {/* Accordion 6: Education Details */}
                  <div className="border border-slate-200 bg-white rounded-xl overflow-hidden shadow-sm">
                    <button
                      onClick={() => toggleCollapsible("education")}
                      className="w-full flex items-center justify-between p-4 bg-slate-50 border-b border-slate-200 text-xs font-bold text-slate-800 uppercase tracking-wider"
                    >
                      <span className="flex items-center gap-2">
                        <BookOpen className="h-4 w-4 text-[#0d6e5a]" />
                        Education
                      </span>
                      {collapsibles.education ? <ChevronUp className="h-4 w-4 text-slate-500" /> : <ChevronDown className="h-4 w-4 text-slate-500" />}
                    </button>

                    {collapsibles.education && (
                      <div className="p-4 space-y-4 select-none">
                        {editorData.education.map((edu) => (
                          <div key={edu.id} className="border border-slate-200 bg-slate-50/50 rounded-lg p-3 space-y-3 relative">
                            <button
                              onClick={() => removeEducationItem(edu.id)}
                              className="absolute top-2 right-2 text-slate-400 hover:text-red-500"
                              title="Delete Item"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                              <div className="space-y-1">
                                <label className="text-[9px] text-slate-500 font-bold uppercase tracking-wider">Institution</label>
                                <Input
                                  value={edu.school}
                                  onChange={(e) => handleEduChange(edu.id, "school", e.target.value)}
                                  className="h-8 border-slate-200 bg-white text-slate-900 focus:border-[#0d6e5a] text-xs"
                                />
                              </div>
                              <div className="space-y-1">
                                <label className="text-[9px] text-slate-500 font-bold uppercase tracking-wider">Degree</label>
                                <Input
                                  value={edu.degree}
                                  onChange={(e) => handleEduChange(edu.id, "degree", e.target.value)}
                                  className="h-8 border-slate-200 bg-white text-slate-900 focus:border-[#0d6e5a] text-xs"
                                />
                              </div>
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                              <div className="space-y-1">
                                <label className="text-[9px] text-slate-500 font-bold uppercase tracking-wider">Field of Study</label>
                                <Input
                                  value={edu.field}
                                  onChange={(e) => handleEduChange(edu.id, "field", e.target.value)}
                                  className="h-8 border-slate-200 bg-white text-slate-900 focus:border-[#0d6e5a] text-xs"
                                />
                              </div>
                              <div className="space-y-1">
                                <label className="text-[9px] text-slate-500 font-bold uppercase tracking-wider">Dates/Years</label>
                                <Input
                                  value={edu.date}
                                  onChange={(e) => handleEduChange(edu.id, "date", e.target.value)}
                                  className="h-8 border-slate-200 bg-white text-slate-900 focus:border-[#0d6e5a] text-xs"
                                />
                              </div>
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                              <div className="space-y-1">
                                <label className="text-[9px] text-slate-500 font-bold uppercase tracking-wider">CGPA / GPA (Optional)</label>
                                <Input
                                  value={edu.gpa || ""}
                                  onChange={(e) => handleEduChange(edu.id, "gpa", e.target.value)}
                                  className="h-8 border-slate-200 bg-white text-slate-900 focus:border-[#0d6e5a] text-xs"
                                  placeholder="e.g. 9.8/10 or 3.9/4.0"
                                />
                              </div>
                            </div>
                          </div>
                        ))}

                        <Button
                          onClick={addEducationItem}
                          className="w-full bg-white border border-slate-200 text-slate-700 hover:text-[#0d6e5a] hover:border-[#0d6e5a] h-8 text-[11px] font-bold rounded-lg transition-colors"
                        >
                          + Add Education
                        </Button>
                      </div>
                    )}
                  </div>

                  {/* Accordion 7: Certifications / Achievements */}
                  <div className="border border-slate-200 bg-white rounded-xl overflow-hidden shadow-sm">
                    <button
                      onClick={() => toggleCollapsible("certifications")}
                      className="w-full flex items-center justify-between p-4 bg-slate-50 border-b border-slate-200 text-xs font-bold text-slate-800 uppercase tracking-wider"
                    >
                      <span className="flex items-center gap-2">
                        <Award className="h-4 w-4 text-[#0d6e5a]" />
                        Certifications / Achievements
                      </span>
                      {collapsibles.certifications ? <ChevronUp className="h-4 w-4 text-slate-500" /> : <ChevronDown className="h-4 w-4 text-slate-500" />}
                    </button>

                    {collapsibles.certifications && (
                      <div className="p-4 space-y-4 select-none">
                        {/* Certifications Block */}
                        <div className="space-y-3">
                          <label className="text-[9px] text-slate-500 font-bold uppercase tracking-wider block">Certifications Bullets</label>
                          {editorData.certifications.map((cert, idx) => (
                            <div key={idx} className="flex gap-2 items-start">
                              <span className="text-slate-400 text-xs select-none mt-2">•</span>
                              <textarea
                                value={cert}
                                onChange={(e) => handleCertificationItemChange(idx, e.target.value)}
                                className="w-full min-h-[38px] py-2 px-3 rounded-lg border border-slate-200 bg-white text-slate-900 focus:border-[#0d6e5a] text-xs resize-none overflow-hidden"
                                placeholder="e.g. AWS Certified Solutions Architect"
                                rows={1}
                                onInput={(e) => {
                                  const target = e.target as HTMLTextAreaElement;
                                  target.style.height = "auto";
                                  target.style.height = `${target.scrollHeight}px`;
                                }}
                              />
                              <button
                                onClick={() => removeCertificationItem(idx)}
                                className="text-slate-400 hover:text-red-500 p-1 mt-1"
                              >
                                <Trash2 className="h-3 w-3" />
                              </button>
                            </div>
                          ))}
                          <Button
                            type="button"
                            onClick={addCertificationItem}
                            className="bg-white border border-slate-200 text-slate-600 hover:text-slate-900 h-7 text-[10px] rounded-lg px-3"
                          >
                            + Add Certification
                          </Button>
                        </div>

                        {/* Achievements Block */}
                        <div className="space-y-3 pt-3 border-t border-slate-200">
                          <label className="text-[9px] text-slate-500 font-bold uppercase tracking-wider block">Achievements Bullets</label>
                          {editorData.achievements.map((ach, idx) => (
                            <div key={idx} className="flex gap-2 items-start">
                              <span className="text-slate-400 text-xs select-none mt-2">•</span>
                              <textarea
                                value={ach}
                                onChange={(e) => handleAchievementItemChange(idx, e.target.value)}
                                className="w-full min-h-[38px] py-2 px-3 rounded-lg border border-slate-200 bg-white text-slate-900 focus:border-[#0d6e5a] text-xs resize-none overflow-hidden"
                                placeholder="e.g. Solved 300+ DSA problems on LeetCode"
                                rows={1}
                                onInput={(e) => {
                                  const target = e.target as HTMLTextAreaElement;
                                  target.style.height = "auto";
                                  target.style.height = `${target.scrollHeight}px`;
                                }}
                              />
                              <button
                                onClick={() => removeAchievementItem(idx)}
                                className="text-slate-400 hover:text-red-500 p-1 mt-1"
                              >
                                <Trash2 className="h-3 w-3" />
                              </button>
                            </div>
                          ))}
                          <Button
                            type="button"
                            onClick={addAchievementItem}
                            className="bg-white border border-slate-200 text-slate-600 hover:text-slate-900 h-7 text-[10px] rounded-lg px-3"
                          >
                            + Add Achievement
                          </Button>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Accordion 8: Languages */}
                  <div className="border border-slate-200 bg-white rounded-xl overflow-hidden shadow-sm">
                    <button
                      onClick={() => toggleCollapsible("languages")}
                      className="w-full flex items-center justify-between p-4 bg-slate-50 border-b border-slate-200 text-xs font-bold text-slate-800 uppercase tracking-wider"
                    >
                      <span className="flex items-center gap-2">
                        <Languages className="h-4 w-4 text-[#0d6e5a]" />
                        Languages
                      </span>
                      {collapsibles.languages ? <ChevronUp className="h-4 w-4 text-slate-500" /> : <ChevronDown className="h-4 w-4 text-slate-500" />}
                    </button>

                    {collapsibles.languages && (
                      <div className="p-4 space-y-3 select-none">
                        <label className="text-[9px] text-slate-500 font-bold uppercase tracking-wider block">Languages Bullets</label>
                        {editorData.languages.map((lang, idx) => (
                          <div key={idx} className="flex gap-2 items-start">
                            <span className="text-slate-400 text-xs select-none mt-2">•</span>
                            <textarea
                              value={lang}
                              onChange={(e) => handleLanguageItemChange(idx, e.target.value)}
                              className="w-full min-h-[38px] py-2 px-3 rounded-lg border border-slate-200 bg-white text-slate-900 focus:border-[#0d6e5a] text-xs resize-none overflow-hidden"
                              placeholder="e.g. English"
                              rows={1}
                              onInput={(e) => {
                                const target = e.target as HTMLTextAreaElement;
                                target.style.height = "auto";
                                target.style.height = `${target.scrollHeight}px`;
                              }}
                            />
                            <button
                              onClick={() => removeLanguageItem(idx)}
                              className="text-slate-400 hover:text-red-500 p-1 mt-1"
                            >
                              <Trash2 className="h-3 w-3" />
                            </button>
                          </div>
                        ))}
                        <Button
                          type="button"
                          onClick={addLanguageItem}
                          className="bg-white border border-slate-200 text-slate-600 hover:text-slate-900 h-7 text-[10px] rounded-lg px-3"
                        >
                          + Add Language
                        </Button>
                      </div>
                    )}
                  </div>
                </>
              )}

              {/* Bottom promo promotion banner with only Upgrade word linkable in gold */}
              {activePlan !== "team" && activePlan !== "promax" && (
                <div className="p-3.5 border border-amber-200 bg-amber-50 rounded-xl flex items-center justify-center gap-2 text-center text-amber-900 text-[11px] select-none font-medium shadow-sm">
                  <Sparkles className="h-4 w-4 text-amber-600 shrink-0" />
                  <span>
                    <Link
                      href="/dashboard/pricing"
                      className="text-amber-800 font-extrabold hover:text-amber-900 underline underline-offset-2 transition-colors cursor-pointer"
                    >
                      Upgrade
                    </Link>{" "}
                    to Pro Max to unlock unlimited AI optimizations &amp; exports.
                  </span>
                </div>
              )}

            </div>

            {/* Right Column: Live Professional Preview sheet with smooth scrolling */}
            <div className={`w-full lg:w-1/2 bg-slate-100 overflow-y-auto max-h-[calc(100vh-60px)] px-2 py-3 sm:px-6 sm:py-6 md:px-8 md:py-8 flex flex-col items-center ${mobileTab === "preview" ? "flex" : "hidden lg:flex"}`}>
              {/* Preview Toolbar with Full Length Toggle */}
              <div className="w-full max-w-[850px] mb-2.5 flex items-center justify-end gap-2 px-1">
                <button
                  type="button"
                  onClick={() => setIsFullLengthPreview(!isFullLengthPreview)}
                  className="text-xs font-bold text-slate-700 hover:text-slate-900 bg-white border border-slate-200 shadow-2xs px-2.5 py-1 rounded-md flex items-center gap-1.5 transition-all cursor-pointer"
                >
                  {isFullLengthPreview ? (
                    <>
                      <Minimize2 className="h-3.5 w-3.5 text-[#0d6e5a]" />
                      <span>Compact View</span>
                    </>
                  ) : (
                    <>
                      <Maximize2 className="h-3.5 w-3.5 text-[#0d6e5a]" />
                      <span>Full Length View</span>
                    </>
                  )}
                </button>
              </div>

              {editorData && (
                <div 
                  className={`w-full max-w-[850px] bg-white text-black p-5 sm:p-7 shadow-xl sm:shadow-2xl flex flex-col select-text border border-slate-300 rounded-md sm:rounded-none transition-all break-words [overflow-wrap:anywhere] overflow-x-hidden ${
                    isFullLengthPreview ? "min-h-auto" : "min-h-[640px] sm:min-h-[850px] lg:min-h-[1056px]"
                  }`}
                  style={{ fontFamily: "'Times New Roman', Times, 'Liberation Serif', serif" }}
                >
                  
                  {/* Name center header */}
                  <h1
                    className="text-lg sm:text-[21px] font-bold uppercase text-center tracking-wide leading-tight break-words [overflow-wrap:anywhere]"
                    style={{ fontFamily: "'Times New Roman', Times, 'Liberation Serif', serif" }}
                  >
                    {editorData.name || "Jane Smith"}
                  </h1>

                  {/* Contact parts centered */}
                  <div className="text-[10px] sm:text-[10.5px] text-black text-center mt-0.5 mb-2.5 font-normal flex flex-wrap justify-center gap-1.5 leading-normal break-words [overflow-wrap:anywhere]">
                    {[editorData.email, editorData.phone, editorData.location, editorData.linkedin, editorData.website]
                      .filter(Boolean)
                      .map((val, idx, arr) => (
                        <React.Fragment key={idx}>
                          <span className="break-all">{val}</span>
                          {idx < arr.length - 1 && <span className="text-black select-none">|</span>}
                        </React.Fragment>
                      ))
                    }
                  </div>

                  {/* Sections list mapping */}
                  <div className="space-y-2.5 text-[10.5px] sm:text-[11px] leading-[1.32] font-normal">
                    
                    {/* Summary Section */}
                    {editorData.summary && (
                      <div className="space-y-1">
                        <h2 className="text-[11px] font-bold uppercase tracking-[0.03em] border-b border-black pb-0.5" style={{ fontFamily: "'Times New Roman', Times, 'Liberation Serif', serif" }}>
                          Professional Summary
                        </h2>
                        <p className="text-justify leading-relaxed break-words [overflow-wrap:anywhere]">
                          {renderRichText(editorData.summary)}
                        </p>
                      </div>
                    )}

                    {/* Technical Skills Section */}
                    {editorData.skills.length > 0 && (
                      <div className="space-y-1">
                        <h2 className="text-[12.5px] sm:text-[13px] font-bold uppercase tracking-[0.04em] border-b border-black pb-0.5" style={{ fontFamily: "'Times New Roman', Times, 'Liberation Serif', serif" }}>
                          Technical Skills
                        </h2>
                        <div className="space-y-0.5">
                          {editorData.skills.map(group => (
                            <p key={group.id} className="leading-relaxed break-words [overflow-wrap:anywhere]">
                              <span className="font-bold">{group.category}:</span> {group.list.join(", ")}
                            </p>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Experience Section */}
                    {editorData.experience.length > 0 && (
                      <div className="space-y-3">
                        <h2 className="text-[12.5px] sm:text-[13px] font-bold uppercase tracking-[0.04em] border-b border-black pb-0.5" style={{ fontFamily: "'Times New Roman', Times, 'Liberation Serif', serif" }}>
                          Experience / Internship
                        </h2>
                        <div className="space-y-2.5">
                          {editorData.experience.map(exp => (
                            <div key={exp.id} className="space-y-1">
                              <div className="flex justify-between items-baseline font-bold gap-2 flex-wrap">
                                <span className="break-words [overflow-wrap:anywhere]">{renderRichText(exp.company)} {exp.title ? `— ${exp.title}` : ""}</span>
                                <span className="font-normal italic text-xs shrink-0">{exp.date}</span>
                              </div>
                              {exp.bullets.length > 0 && (
                                <ul className="list-disc pl-4 space-y-0.5">
                                  {exp.bullets.filter(Boolean).map((bullet, idx) => (
                                    <li key={idx} className="text-justify leading-relaxed break-words [overflow-wrap:anywhere]">
                                      {renderRichText(bullet)}
                                    </li>
                                  ))}
                                </ul>
                              )}
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Projects Section */}
                    {editorData.projects.length > 0 && (
                      <div className="space-y-3">
                        <h2 className="text-[12.5px] sm:text-[13px] font-bold uppercase tracking-[0.04em] border-b border-black pb-0.5" style={{ fontFamily: "'Times New Roman', Times, 'Liberation Serif', serif" }}>
                          Projects
                        </h2>
                        <div className="space-y-2">
                          {editorData.projects.map(proj => (
                            <div key={proj.id} className="space-y-0.5">
                              <div className="flex justify-between items-baseline font-bold gap-2 flex-wrap">
                                <span className="break-words [overflow-wrap:anywhere]">
                                  {proj.name}
                                  {proj.techStack ? " | " : ""}
                                  {proj.techStack && <span className="font-normal italic">{proj.techStack}</span>}
                                  {proj.link && <span className="font-normal text-xs text-slate-600 ml-1 break-all">({proj.link})</span>}
                                </span>
                                <span className="font-normal italic text-xs shrink-0">{proj.date}</span>
                              </div>
                              {proj.bullets && proj.bullets.length > 0 && (
                                <ul className="list-disc pl-4 space-y-0.5">
                                  {proj.bullets.filter(Boolean).map((bullet, idx) => (
                                    <li key={idx} className="text-justify leading-relaxed break-words [overflow-wrap:anywhere]">
                                      {renderRichText(bullet)}
                                    </li>
                                  ))}
                                </ul>
                              )}
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Education Section */}
                    {editorData.education.length > 0 && (
                      <div className="space-y-2">
                        <h2 className="text-[12.5px] sm:text-[13px] font-bold uppercase tracking-[0.04em] border-b border-black pb-0.5" style={{ fontFamily: "'Times New Roman', Times, 'Liberation Serif', serif" }}>
                          Education
                        </h2>
                        <div className="space-y-1.5">
                          {editorData.education.map(edu => (
                            <div key={edu.id} className="space-y-0.5">
                              <div className="flex justify-between items-baseline gap-2 flex-wrap">
                                <div className="break-words [overflow-wrap:anywhere]">
                                  <span className="font-bold">{edu.school}</span>
                                  {edu.degree && <span className="italic"> — {edu.degree}</span>}
                                  {edu.field && <span> in {edu.field}</span>}
                                </div>
                                <span className="font-normal italic text-xs shrink-0">{edu.date}</span>
                              </div>
                              {edu.gpa && (
                                <div className="flex justify-end text-xs text-slate-800 italic font-bold">
                                  <span>CGPA: {edu.gpa}</span>
                                </div>
                              )}
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Certifications Section */}
                    {editorData.certifications && editorData.certifications.length > 0 && editorData.certifications[0] && (
                      <div className="space-y-1">
                        <h2 className="text-[12.5px] sm:text-[13px] font-bold uppercase tracking-[0.04em] border-b border-black pb-0.5" style={{ fontFamily: "'Times New Roman', Times, 'Liberation Serif', serif" }}>
                          Certifications
                        </h2>
                        <ul className="list-disc pl-4 space-y-0.5">
                          {editorData.certifications.filter(Boolean).map((cert, idx) => (
                            <li key={idx} className="leading-relaxed break-words [overflow-wrap:anywhere]">
                              {renderRichText(cert)}
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}

                    {/* Achievements Section */}
                    {editorData.achievements && editorData.achievements.length > 0 && editorData.achievements[0] && (
                      <div className="space-y-1">
                        <h2 className="text-[12.5px] sm:text-[13px] font-bold uppercase tracking-[0.04em] border-b border-black pb-0.5" style={{ fontFamily: "'Times New Roman', Times, 'Liberation Serif', serif" }}>
                          Achievements
                        </h2>
                        <ul className="list-disc pl-4 space-y-0.5">
                          {editorData.achievements.filter(Boolean).map((ach, idx) => (
                            <li key={idx} className="leading-relaxed break-words [overflow-wrap:anywhere]">
                              {renderRichText(ach)}
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}

                    {/* Languages Section */}
                    {editorData.languages && editorData.languages.length > 0 && editorData.languages[0] && (
                      <div className="space-y-1">
                        <h2 className="text-[11px] font-bold uppercase tracking-wider border-b border-black pb-0.5">
                          Languages
                        </h2>
                        <ul className="list-disc pl-4 space-y-0.5">
                          {editorData.languages.filter(Boolean).map((lang, idx) => (
                            <li key={idx} className="leading-relaxed break-words [overflow-wrap:anywhere]">
                              {renderRichText(lang)}
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}

                  </div>

                </div>
              )}

            </div>

          </div>

        </div>
      )}
      {/* IN-WEBSITE PDF PREVIEW MODAL */}
      {previewResumeItem && (
        <div
          className="fixed inset-0 bg-slate-900/65 backdrop-blur-xs z-50 flex items-center justify-center p-3 sm:p-6"
          onClick={() => setPreviewResumeItem(null)}
        >
          <div
            className="w-full max-w-5xl h-[88vh] bg-white rounded-2xl border border-slate-200 shadow-2xl flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 border-b border-slate-200 bg-slate-50">
              <div className="min-w-0 flex items-center gap-2">
                <FileText className="h-4 w-4 text-[#087F6E] shrink-0" />
                <span className="text-sm font-bold text-slate-900 truncate">
                  {previewResumeItem.jobTitle || "Resume Preview"}
                </span>
              </div>
              <div className="flex items-center gap-2 shrink-0 flex-wrap">
                {/* Preview (all users) vs PDF Preview (Pro Max only) */}
                <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5">
                  <button
                    type="button"
                    onClick={() => setPreviewMode("html")}
                    className={`h-7 px-2.5 rounded-md text-xs font-semibold cursor-pointer ${
                      previewMode === "html" ? "bg-teal-50 text-[#087F6E]" : "text-slate-600 hover:text-slate-900"
                    }`}
                  >
                    Preview
                  </button>
                  <button
                    type="button"
                    onClick={() => setPreviewMode("pdf")}
                    className={`h-7 px-2.5 rounded-md text-xs font-semibold cursor-pointer ${
                      previewMode === "pdf" ? "bg-teal-50 text-[#087F6E]" : "text-slate-600 hover:text-slate-900"
                    }`}
                  >
                    PDF Preview{activePlan !== "promax" ? " · MAX" : ""}
                  </button>
                </div>
                {/* Zoom Controls (− 100% +) */}
                {previewMode === "html" && (
                  <div className="inline-flex items-center rounded-lg border border-slate-200 bg-white h-8 px-1 gap-0.5">
                    <button
                      type="button"
                      onClick={() => setPreviewZoom((z) => Math.max(50, z - 10))}
                      disabled={previewZoom <= 50}
                      className="h-6 w-6 rounded flex items-center justify-center text-sm font-bold text-slate-600 hover:bg-slate-100 disabled:opacity-40 cursor-pointer"
                      aria-label="Zoom out"
                    >
                      &minus;
                    </button>
                    <button
                      type="button"
                      onClick={() => setPreviewZoom(100)}
                      className="h-6 min-w-[44px] px-1.5 rounded text-xs font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer tabular-nums"
                      title="Reset zoom to 100%"
                    >
                      {previewZoom}%
                    </button>
                    <button
                      type="button"
                      onClick={() => setPreviewZoom((z) => Math.min(200, z + 10))}
                      disabled={previewZoom >= 200}
                      className="h-6 w-6 rounded flex items-center justify-center text-sm font-bold text-slate-600 hover:bg-slate-100 disabled:opacity-40 cursor-pointer"
                      aria-label="Zoom in"
                    >
                      +
                    </button>
                  </div>
                )}
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    const target = previewResumeItem;
                    setPreviewResumeItem(null);
                    handleEditLibraryResume(target);
                  }}
                  className="h-8 px-3 text-xs font-semibold cursor-pointer"
                >
                  <Edit3 className="h-3.5 w-3.5 mr-1" />
                  Edit
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => handleDownloadLibraryPdf(previewResumeItem)}
                  className="h-8 px-3 text-xs font-semibold cursor-pointer"
                >
                  <Download className="h-3.5 w-3.5 mr-1" />
                  Download
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => setPreviewResumeItem(null)}
                  className="h-8 px-3 text-xs font-semibold text-slate-600 cursor-pointer"
                >
                  Close
                </Button>
              </div>
            </div>
            {previewMode === "html" ? (
              <div className="flex-1 overflow-auto bg-slate-100 p-4 sm:p-6">
                {(() => {
                  const fullRec = resumes.find((r) => r.id === previewResumeItem.id);
                  const raw = String(
                    fullRec?.optimizedText ||
                    fullRec?.originalText ||
                    previewResumeItem.optimizedText ||
                    previewResumeItem.originalText ||
                    previewResumeItem.previewText ||
                    ""
                  ).trim();
                  const parsed = parseResumeText(raw);
                  const contacts = [
                    parsed.phone,
                    parsed.email,
                    parsed.linkedin,
                    parsed.github,
                    parsed.website,
                  ].filter(Boolean);

                  return (
                    <div
                      className="w-full max-w-[820px] mx-auto bg-white shadow-md border border-slate-200 px-8 sm:px-11 py-8 sm:py-10 text-black text-[12px] leading-[1.45]"
                      style={{
                        fontFamily: "'Times New Roman', Times, 'Liberation Serif', serif",
                        zoom: previewZoom / 100,
                      }}
                    >
                      {/* Centered Name & Contact Header (matches attached ATS PDF) */}
                      <div className="text-center mb-4">
                        <h1 className="text-[24px] font-normal tracking-wide uppercase" style={{ fontVariant: "small-caps" }}>
                          {parsed.name || previewResumeItem.jobTitle || "Resume"}
                        </h1>
                        {parsed.location && (
                          <div className="text-[12px] font-semibold mt-0.5">{parsed.location}</div>
                        )}
                        {contacts.length > 0 && (
                          <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-0.5 text-[11px] mt-1.5 text-black">
                            {contacts.map((c, idx) => (
                              <span key={idx}>{c}</span>
                            ))}
                          </div>
                        )}
                      </div>

                      {/* Summary */}
                      {parsed.summary && (
                        <section className="mb-3.5">
                          <h2 className="text-[13px] font-bold border-b border-black pb-0.5 mb-1.5">Summary</h2>
                          <p className="text-[11.5px] leading-[1.42] text-justify">{parsed.summary}</p>
                        </section>
                      )}

                      {/* Skills */}
                      {parsed.skills.length > 0 && (
                        <section className="mb-3.5">
                          <h2 className="text-[13px] font-bold border-b border-black pb-0.5 mb-1.5">Skills</h2>
                          <div className="space-y-0.5 text-[11.5px]">
                            {parsed.skills.map((s) => (
                              <div key={s.id}>
                                {s.category && <strong>{s.category}: </strong>}
                                <span>{s.list.join(", ")}</span>
                              </div>
                            ))}
                          </div>
                        </section>
                      )}

                      {/* Experience */}
                      {parsed.experience.length > 0 && (
                        <section className="mb-3.5">
                          <h2 className="text-[13px] font-bold border-b border-black pb-0.5 mb-1.5">Experience</h2>
                          <div className="space-y-2.5">
                            {parsed.experience.map((exp) => (
                              <div key={exp.id}>
                                <div className="flex items-baseline justify-between gap-2 text-[11.5px]">
                                  <strong className="font-bold">{exp.title}</strong>
                                  <span className="font-bold shrink-0">{exp.date}</span>
                                </div>
                                {exp.company && (
                                  <div className="italic text-[11px] mb-1">{exp.company}</div>
                                )}
                                {exp.bullets.length > 0 && (
                                  <ul className="list-disc pl-5 space-y-0.5 text-[11.5px]">
                                    {exp.bullets.filter(Boolean).map((b, i) => (
                                      <li key={i}>{b}</li>
                                    ))}
                                  </ul>
                                )}
                              </div>
                            ))}
                          </div>
                        </section>
                      )}

                      {/* Projects */}
                      {parsed.projects.length > 0 && (
                        <section className="mb-3.5">
                          <h2 className="text-[13px] font-bold border-b border-black pb-0.5 mb-1.5">Projects</h2>
                          <div className="space-y-2.5">
                            {parsed.projects.map((proj) => (
                              <div key={proj.id}>
                                <div className="flex items-baseline justify-between gap-2 text-[11.5px]">
                                  <div>
                                    <strong>{proj.name}</strong>
                                    {proj.techStack && <span> &mdash; {proj.techStack}</span>}
                                  </div>
                                  {proj.date && <span className="font-bold shrink-0">{proj.date}</span>}
                                </div>
                                {proj.bullets.length > 0 && (
                                  <ul className="list-disc pl-5 space-y-0.5 text-[11.5px] mt-0.5">
                                    {proj.bullets.filter(Boolean).map((b, i) => (
                                      <li key={i}>{b}</li>
                                    ))}
                                  </ul>
                                )}
                              </div>
                            ))}
                          </div>
                        </section>
                      )}

                      {/* Certifications / Awards */}
                      {parsed.certifications.length > 0 && (
                        <section className="mb-3.5">
                          <h2 className="text-[13px] font-bold border-b border-black pb-0.5 mb-1.5">Awards &amp; Certifications</h2>
                          <ul className="list-disc pl-5 space-y-0.5 text-[11.5px]">
                            {parsed.certifications.map((c, idx) => (
                              <li key={idx}>{c}</li>
                            ))}
                          </ul>
                        </section>
                      )}

                      {/* Education */}
                      {parsed.education.length > 0 && (
                        <section className="mb-3.5">
                          <h2 className="text-[13px] font-bold border-b border-black pb-0.5 mb-1.5">Education</h2>
                          <div className="space-y-1.5 text-[11.5px]">
                            {parsed.education.map((ed) => (
                              <div key={ed.id}>
                                <div className="flex items-baseline justify-between gap-2">
                                  <strong>{ed.degree}{ed.field ? ` in ${ed.field}` : ""}</strong>
                                  {ed.date && <span className="font-bold shrink-0">{ed.date}</span>}
                                </div>
                                <div className="flex items-baseline justify-between gap-2 italic text-[11px]">
                                  <span>{ed.school}</span>
                                  {ed.gpa && <span>GPA: {ed.gpa}</span>}
                                </div>
                              </div>
                            ))}
                          </div>
                        </section>
                      )}

                      {/* Languages */}
                      {parsed.languages.length > 0 && (
                        <section>
                          <h2 className="text-[13px] font-bold border-b border-black pb-0.5 mb-1.5">Languages</h2>
                          <ul className="list-disc pl-5 space-y-0.5 text-[11.5px]">
                            {parsed.languages.map((lang, idx) => (
                              <li key={idx}>{lang}</li>
                            ))}
                          </ul>
                        </section>
                      )}

                      {/* Fallback if raw text had non-standard headings */}
                      {!parsed.summary && parsed.experience.length === 0 && parsed.projects.length === 0 && raw && (
                        <pre className="whitespace-pre-wrap text-[11.5px] leading-[1.45]" style={{ fontFamily: "'Times New Roman', Times, serif" }}>
                          {raw}
                        </pre>
                      )}
                    </div>
                  );
                })()}
              </div>
            ) : activePlan === "promax" ? (
              <iframe
                src={`/api/apply/resume-file?resumeId=${encodeURIComponent(previewResumeItem.id)}`}
                title={previewResumeItem.jobTitle || "Resume PDF Preview"}
                className="flex-1 w-full bg-slate-100 border-0"
              />
            ) : (
              <div className="flex-1 flex flex-col items-center justify-center bg-slate-50 p-8 text-center space-y-3">
                <div className="h-12 w-12 rounded-full bg-amber-50 border border-amber-200 flex items-center justify-center text-amber-600">
                  <FileText className="h-5 w-5" />
                </div>
                <h3 className="text-base font-bold text-slate-900">PDF Preview is a Pro Max feature</h3>
                <p className="text-xs text-slate-600 max-w-sm">
                  Use Live HTML Preview for free, or upgrade to <strong>Pro Max</strong> for embedded A4 PDF preview.
                </p>
                <Link
                  href="/dashboard/pricing"
                  onClick={() => setPreviewResumeItem(null)}
                  className="inline-flex items-center h-9 px-4 rounded-lg bg-[#087F6E] hover:bg-[#065F53] text-white text-xs font-bold"
                >
                  Upgrade to Pro Max
                </Link>
              </div>
            )}
          </div>
        </div>
      )}

      {/* CENTERED DELETE RESUME CONFIRMATION POPUP MODAL (Like in History) */}
      {deleteTargetResume && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="max-w-md w-full bg-white border border-slate-200 p-6 rounded-2xl space-y-4 shadow-2xl animate-in fade-in zoom-in-95 duration-150 select-none">
            <div className="flex items-center gap-3">
              <div className="h-10 w-10 rounded-full bg-red-50 border border-red-200 flex items-center justify-center text-red-500 shrink-0">
                <Trash2 className="h-5 w-5" />
              </div>
              <div>
                <h3 className="font-extrabold text-slate-900 text-sm">Delete Resume Card</h3>
                <p className="text-xs text-slate-500 mt-0.5">Are you sure you want to permanently delete this resume?</p>
              </div>
            </div>

            <div className="bg-slate-50 p-3 rounded-xl border border-slate-200 text-xs text-slate-700">
              <span className="font-bold text-slate-900 block truncate">{deleteTargetResume.jobTitle || "Untitled Resume"}</span>
              <span className="text-[10px] text-slate-500">{deleteTargetResume.company || "General"}</span>
            </div>

            <p className="text-[11px] text-red-600 font-medium">
              This action cannot be undone and will permanently remove this resume from your workspace.
            </p>

            <div className="flex items-center justify-end gap-2.5 pt-2">
              <Button
                type="button"
                variant="ghost"
                onClick={() => setDeleteTargetResume(null)}
                className="text-slate-600 hover:text-slate-900 text-xs font-semibold px-4 h-9 rounded-xl border border-slate-200 hover:bg-slate-50 cursor-pointer"
              >
                Cancel
              </Button>
              <Button
                type="button"
                onClick={() => {
                  executeDeleteResume(deleteTargetResume.id);
                  setDeleteTargetResume(null);
                }}
                className="bg-red-600 hover:bg-red-700 text-white text-xs font-bold px-4 h-9 rounded-xl shadow-sm transition-colors cursor-pointer"
              >
                Delete
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}


export default function ResumesPage() {
  return (
    <Suspense fallback={<ResumesSkeleton />}>
      <ResumesPageContent />
    </Suspense>
  );
}
