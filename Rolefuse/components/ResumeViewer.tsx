"use client";

import React, { useState, useEffect, useRef, useCallback } from "react";
import { Button } from "@/components/ui/button";
import {
  Loader2,
  Copy,
  Check,
  FileText,
  ShieldCheck,
  Maximize2,
  Minimize2,
  BookmarkPlus,
  BookmarkCheck,
  Eye,
  AlertCircle,
} from "lucide-react";
import { toast } from "react-hot-toast";
import {
  parseResumeIntoBlocks,
  stripMarkdownAsterisks,
  getCleanExportFilename,
  toSectionTitle,
  splitCertText,
  isRoleOrTitle,
} from "@/lib/export/pdf-document";
import { useUpgradeModalStore } from "@/store/useUpgradeModalStore";
import FreeExportModal from "@/components/FreeExportModal";
import { downloadTextAsPdf } from "@/lib/export/simple-pdf";
import { generateUUID } from "@/lib/utils";
import { extractProfileUrls } from "@/lib/resume/normalize";

function getPdfDownloadLimit(plan: string): number {
  if (plan === "promax" || plan === "owner" || plan === "premium") return Infinity;
  return 1;
}

function getMonthKey() {
  return new Date().toISOString().slice(0, 7);
}

function getReadableLinkLabel(url: string, fallback?: string): string {
  if (!url) return fallback || url;
  const lower = url.toLowerCase();
  if (lower.includes("linkedin.com")) return "LinkedIn";
  if (lower.includes("github.com")) return "GitHub";
  return fallback || url;
}

function renderContactIcon(type: "phone" | "email" | "linkedin" | "github" | "globe") {
  let path = "";
  if (type === "phone") {
    path = "M6.62 10.79a15.053 15.053 0 006.59 6.59l2.2-2.2a1 1 0 011.01-.24c1.12.37 2.33.57 3.58.57a1 1 0 011 1v3.5a1 1 0 01-1 1A19.93 19.93 0 012 3a1 1 0 011-1h3.5a1 1 0 011 1c0 1.25.2 2.46.57 3.58a1 1 0 01-.24 1.01l-2.21 2.2z";
  } else if (type === "email") {
    path = "M20 4H4c-1.1 0-2 .9-2 2v12c0 1.1.9 2 2 2h16c1.1 0 2-.9 2-2V6c0-1.1-.9-2-2-2zm0 4l-8 5-8-5V6l8 5 8-5v2z";
  } else if (type === "linkedin") {
    path = "M19 3a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h14m-.5 15.5v-5.3a3.26 3.26 0 0 0-3.26-3.26c-.85 0-1.84.52-2.28 1.3v-1.11h-2.79v8.37h2.79v-4.93c0-.77.62-1.4 1.39-1.4a1.4 1.4 0 0 1 1.4 1.4v4.93h2.75M6.46 10.9v7.6h2.79v-7.6H6.46M7.86 6.5a1.63 1.63 0 1 0 0 3.26 1.63 1.63 0 0 0 0-3.26z";
  } else if (type === "github") {
    path = "M12 2C6.477 2 2 6.484 2 12.017c0 4.425 2.865 8.18 6.839 9.504.5.092.682-.217.682-.483 0-.237-.008-.868-.013-1.703-2.782.605-3.369-1.343-3.369-1.343-.454-1.158-1.11-1.466-1.11-1.466-.908-.62.069-.608.069-.608 1.003.07 1.53 1.032 1.53 1.032.892 1.53 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.113-4.555-4.951 0-1.093.39-1.988 1.029-2.688-.103-.253-.446-1.272.098-2.65 0 0 .84-.27 2.75 1.026A9.564 9.564 0 0112 6.844c.85.004 1.705.115 2.504.337 1.909-1.296 2.747-1.027 2.747-1.027.546 1.379.202 2.398.1 2.651.64.7 1.028 1.595 1.028 2.688 0 3.848-2.339 4.695-4.566 4.943.359.309.678.92.678 1.855 0 1.338-.012 2.419-.012 2.747 0 .268.18.58.688.482A10.019 10.019 0 0022 12.017C22 6.484 17.522 2 12 2z";
  } else {
    path = "M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm-1 17.93c-3.95-.49-7-3.85-7-7.93 0-.62.08-1.21.21-1.79L9 15v1c0 1.1.9 2 2 2v1.93zm6.9-2.54c-.26-.81-1-1.39-1.9-1.39h-1v-3c0-.55-.45-1-1-1H8v-2h2c.55 0 1-.45 1-1V7h2c1.1 0 2-.9 2-2v-.41c2.93 1.19 5 4.06 5 7.41 0 2.08-.8 3.97-2.1 5.39z";
  }
  return (
    <svg
      className="w-3 h-3 inline-block mr-1 text-black shrink-0 align-middle"
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden="true"
    >
      <path d={path} />
    </svg>
  );
}

interface ResumeViewerProps {
  text: string;
  originalText?: string;
  resumeData?: any;
  resumeId: string;
  jobDescription: string;
  userId?: string;
  userPlan?: string;
  jobTitle?: string;
  onSavedToLibrary?: () => void;
}

export default function ResumeViewer({
  text,
  originalText,
  resumeData,
  resumeId,
  jobDescription,
  userId = "",
  userPlan = "free",
  jobTitle = "",
  onSavedToLibrary,
}: ResumeViewerProps) {
  const [copied, setCopied] = useState(false);
  const [pdfLoading, setPdfLoading] = useState(false);
  const [docxLoading, setDocxLoading] = useState(false);
  const [freeExportFormat, setFreeExportFormat] = useState<"pdf" | "docx" | null>(null);
  const [savingLibrary, setSavingLibrary] = useState(false);
  const [isSavedInLibrary, setIsSavedInLibrary] = useState(false);

  // Layout & Template State (default to full page for natural, smooth page scrolling without scroll trapping)
  const [isFullLength, setIsFullLength] = useState(true);
  const [templateStyle, setTemplateStyle] = useState<"academic" | "modern" | "clean">("academic");
  const [viewMode, setViewMode] = useState<"html" | "pdf">("html");
  const [pdfPreviewUrl, setPdfPreviewUrl] = useState<string | null>(null);
  const [pdfPreviewLoading, setPdfPreviewLoading] = useState(false);
  const [pdfPreviewError, setPdfPreviewError] = useState<string | null>(null);
  const [pdfPagesCount, setPdfPagesCount] = useState<number | null>(null);
  const cachedPdfRef = useRef<{ key: string; blob: Blob; url: string; pages: number | null } | null>(null);

  const currentPdfKey = `${text}::${originalText || ""}::${jobTitle || ""}`;

  // Revoke stale PDF object URLs whenever content changes or component unmounts
  useEffect(() => {
    if (cachedPdfRef.current && cachedPdfRef.current.key !== currentPdfKey) {
      URL.revokeObjectURL(cachedPdfRef.current.url);
      cachedPdfRef.current = null;
      setPdfPreviewUrl(null);
      setPdfPagesCount(null);
      setPdfPreviewError(null);
    }
  }, [currentPdfKey]);

  useEffect(() => {
    return () => {
      if (cachedPdfRef.current?.url) {
        URL.revokeObjectURL(cachedPdfRef.current.url);
        cachedPdfRef.current = null;
      }
    };
  }, []);

  const generateOrReusePdfBlob = useCallback(async () => {
    if (cachedPdfRef.current && cachedPdfRef.current.key === currentPdfKey) {
      return cachedPdfRef.current;
    }

    const response = await fetch("/api/export/pdf/generate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text, originalText, jobTitle }),
    });

    if (!response.ok) {
      const errData = await response.json().catch(() => null);
      throw new Error(errData?.error || `PDF generation failed (${response.status})`);
    }

    const blob = await response.blob();
    if (!blob || blob.size < 500 || !blob.type.includes("pdf")) {
      throw new Error("Generated PDF is empty or invalid.");
    }

    const pagesHeader = response.headers.get("X-PDF-Pages");
    const pages = pagesHeader ? parseInt(pagesHeader, 10) : null;
    const url = window.URL.createObjectURL(blob);

    if (cachedPdfRef.current?.url) {
      window.URL.revokeObjectURL(cachedPdfRef.current.url);
    }
    const entry = { key: currentPdfKey, blob, url, pages };
    cachedPdfRef.current = entry;
    setPdfPreviewUrl(url);
    setPdfPagesCount(pages);
    return entry;
  }, [currentPdfKey, text, originalText, jobTitle]);

  const canAccessPdfPreview = userPlan === "promax" || userPlan === "owner";

  const handleTogglePdfPreview = async () => {
    if (!canAccessPdfPreview) {
      useUpgradeModalStore.getState().openModal({
        badge: "PRO MAX",
        title: "PDF Preview is a Pro Max Feature",
        description:
          "Upgrade to Pro Max to inspect the exact generated A4 PDF page-by-page inside the workspace.",
      });
      return;
    }
    if (viewMode === "pdf") {
      setViewMode("html");
      return;
    }
    setViewMode("pdf");
    setPdfPreviewError(null);
    if (cachedPdfRef.current && cachedPdfRef.current.key === currentPdfKey) {
      setPdfPreviewUrl(cachedPdfRef.current.url);
      setPdfPagesCount(cachedPdfRef.current.pages);
      return;
    }
    setPdfPreviewLoading(true);
    try {
      await generateOrReusePdfBlob();
    } catch (err: any) {
      setPdfPreviewError(err?.message || "Could not render PDF preview.");
    } finally {
      setPdfPreviewLoading(false);
    }
  };

  // Parse blocks for rendering (passing originalText to ensure links are preserved)
  const blocks = parseResumeIntoBlocks(text, originalText);

  // Set up original words Set for diff highlighting
  const originalClean = (originalText || "").toLowerCase().replace(/[^a-z0-9\s]/g, " ");
  const originalWordsSet = new Set(originalClean.split(/\s+/).filter(Boolean));

  // Word-by-word diff highlighter helper
  const renderHighlightedText = (lineText: string) => {
    const cleanLineText = stripMarkdownAsterisks(lineText);
    if (!originalText || originalWordsSet.size === 0) {
      return <span>{cleanLineText}</span>;
    }
    const parts = cleanLineText.split(/(\s+)/);
    return parts.map((part, idx) => {
      if (/^\s+$/.test(part)) {
        return <span key={idx}>{part}</span>;
      }
      const clean = part.toLowerCase().replace(/[^a-z0-9]/g, "");
      if (clean && !originalWordsSet.has(clean)) {
        return (
          <span
            key={idx}
            className="bg-[#D1FAE5] text-emerald-900 px-0.5 rounded font-normal dark:bg-emerald-950/40 dark:text-emerald-300"
          >
            {part}
          </span>
        );
      }
      return <span key={idx}>{part}</span>;
    });
  };

  const handleCopy = async () => {
    const cleanText = text.split("\n").map((l) => stripMarkdownAsterisks(l)).join("\n");
    await navigator.clipboard.writeText(cleanText);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  // Explicit Save Option: Saves optimized resume directly into the user's My Resumes library
  const handleSaveToLibrary = async () => {
    if (!userId) {
      toast.error("Please sign in to save resumes to your library.");
      return;
    }

    setSavingLibrary(true);
    try {
      const res = await fetch("/api/resumes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: generateUUID(),
          originalText: originalText || text,
          optimizedText: text,
          jobDescription: "", // Empty JD marks it as a standalone user resume in the library
          jobTitle: jobTitle ? `${jobTitle} (Optimized)` : "Optimized Resume",
          company: "General Application",
          scoreBefore: 70,
          scoreAfter: 90,
          keywordsBefore: 0,
          keywordsAfter: 10,
          impactBefore: 0,
          impactAfter: 10,
          keywordsAdded: [],
        }),
      });

      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error || "Failed to save resume to library.");
      }

      setIsSavedInLibrary(true);
      if (onSavedToLibrary) onSavedToLibrary();
    } catch (err: any) {
      toast.error(err.message || "Failed to save to Resumes library.");
    } finally {
      setSavingLibrary(false);
    }
  };

  const performDownloadPDF = async () => {
    setPdfLoading(true);
    const filename = getCleanExportFilename(text, ".pdf", jobTitle);
    try {
      const entry = await generateOrReusePdfBlob();
      const link = document.createElement("a");
      link.href = entry.url;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    } catch (err: any) {
      // Fallback: render PDF client-side so download still succeeds if server route returns 500
      try {
        await downloadTextAsPdf({
          title: jobTitle || "Optimized Resume",
          body: text,
          filename,
        });
        toast.success("PDF downloaded!");
      } catch (fallbackErr: any) {
        toast.error(err?.message || fallbackErr?.message || "Failed to generate and download PDF.");
      }
    } finally {
      setPdfLoading(false);
    }
  };

  const performDownloadDOCX = async () => {
    setDocxLoading(true);
    try {
      const response = await fetch("/api/export/docx", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ resumeId, text, jobTitle }),
      });

      if (!response.ok) {
        const errData = await response.json().catch(() => null);
        throw new Error(errData?.error || "DOCX download failed");
      }

      const blob = await response.blob();
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = getCleanExportFilename(text, ".docx", jobTitle);
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      window.URL.revokeObjectURL(url);
    } catch (err: any) {
      toast.error(err.message || "Failed to download DOCX.");
    } finally {
      setDocxLoading(false);
    }
  };

  const handleDownloadPDF = async () => {
    if (userPlan === "free") {
      setFreeExportFormat("pdf");
      return;
    }
    await performDownloadPDF();
  };

  const handleDownloadDOCX = async () => {
    if (userPlan === "free") {
      setFreeExportFormat("docx");
      return;
    }
    await performDownloadDOCX();
  };

  // Font family and layout accents per template style
  const getStyleConfig = () => {
    switch (templateStyle) {
      case "modern":
        return {
          fontFamily: "'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif",
          headerBorder: "border-b-2 border-slate-900",
          headerCase: "font-black tracking-tight",
          nameStyle: "font-extrabold tracking-tight",
          sectionSpacing: "mt-4 mb-1.5",
          bodySize: "text-[10.5px] sm:text-[11px]",
          nameSize: "text-[22px] sm:text-[27px]",
          contactSize: "text-[10px] sm:text-[11px]",
          sectionSize: "text-[11px] sm:text-[12.5px]",
        };
      case "clean":
        return {
          fontFamily: "Arial, Helvetica, sans-serif",
          headerBorder: "border-b border-slate-500",
          headerCase: "font-bold tracking-widest uppercase",
          nameStyle: "font-bold tracking-normal",
          sectionSpacing: "mt-4 mb-1.5",
          bodySize: "text-[10.5px] sm:text-[11px]",
          nameSize: "text-[21px] sm:text-[26px]",
          contactSize: "text-[10px] sm:text-[11px]",
          sectionSize: "text-[11px] sm:text-[12.5px]",
        };
      case "academic":
      default:
        return {
          fontFamily: "'Times New Roman', Times, 'Liberation Serif', serif",
          headerBorder: "border-b border-black",
          headerCase: "font-bold uppercase tracking-[0.03em]",
          nameStyle: "font-bold uppercase tracking-wide",
          sectionSpacing: "mt-3.5 mb-1",
          bodySize: "text-[10px] sm:text-[10.5px]",
          nameSize: "text-2xl sm:text-[26px]",
          contactSize: "text-[9.5px] sm:text-[10px]",
          sectionSize: "text-[11.5px] sm:text-[12px]",
        };
    }
  };

  const styleConfig = getStyleConfig();

  return (
    <div className="bg-white border border-slate-200 rounded-xl overflow-visible shadow-sm flex flex-col">
      {/* Top Header Panel: Title & Primary Actions */}
      <div className="bg-gradient-to-r from-slate-50 to-white px-3 sm:px-5 py-3 border-b border-slate-200 flex flex-col sm:flex-row gap-2.5 sm:gap-4 items-start sm:items-center justify-between">
        <div className="flex items-center gap-2">
          <ShieldCheck className="h-4 w-4 text-[#0d6e5a] shrink-0" />
          <h3 className="font-extrabold text-slate-900 text-xs sm:text-sm tracking-tight">
            Optimized Resume Preview
          </h3>
          <span className="hidden sm:inline-flex items-center gap-1 ml-1 px-1.5 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-[9px] font-bold text-emerald-700 uppercase tracking-wider">
            ATS Ready
          </span>
        </div>

        {/* Action Downloads / Saving / Copy */}
        <div className="flex flex-wrap items-center gap-1.5 w-full sm:w-auto">
          {/* Save to Library Button */}
          <Button
            onClick={handleSaveToLibrary}
            disabled={savingLibrary || isSavedInLibrary}
            size="sm"
            className={`flex-1 sm:flex-initial text-xs h-8 rounded-md flex items-center justify-center gap-1.5 px-3 cursor-pointer font-semibold transition-all ${
              isSavedInLibrary
                ? "bg-emerald-50 text-emerald-700 border border-emerald-300 hover:bg-emerald-100"
                : "bg-white text-slate-700 hover:text-slate-900 border border-slate-200 hover:bg-slate-50 shadow-sm"
            }`}
          >
            {savingLibrary ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin text-[#0d6e5a]" />
            ) : isSavedInLibrary ? (
              <BookmarkCheck className="h-3.5 w-3.5 text-emerald-600" />
            ) : (
              <BookmarkPlus className="h-3.5 w-3.5 text-[#0d6e5a]" />
            )}
            <span>{isSavedInLibrary ? "Saved" : "Save"}</span>
          </Button>

          <button
            onClick={handleCopy}
            className="flex-1 sm:flex-initial flex items-center justify-center gap-1.5 text-xs font-semibold px-3 py-1.5 rounded-md transition-all text-slate-600 hover:text-slate-900 border border-slate-200 bg-white h-8 shadow-sm hover:bg-slate-50"
          >
            {copied ? <Check className="h-3.5 w-3.5 text-emerald-500" /> : <Copy className="h-3.5 w-3.5" />}
            <span>{copied ? "Copied!" : "Copy"}</span>
          </button>

          <Button
            onClick={handleDownloadPDF}
            disabled={pdfLoading}
            className="flex-1 sm:flex-initial text-xs h-8 rounded-md flex items-center justify-center gap-1.5 px-3 sm:px-4 cursor-pointer font-semibold shadow-sm transition-all bg-[#0d6e5a] hover:bg-[#0a5a49] text-white"
          >
            {pdfLoading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <FileText className="h-3.5 w-3.5" />}
            <span>PDF</span>
          </Button>

          <Button
            onClick={handleDownloadDOCX}
            disabled={docxLoading}
            variant="outline"
            className="flex-1 sm:flex-initial text-xs h-8 rounded-md flex items-center justify-center gap-1.5 px-3 sm:px-4 cursor-pointer font-semibold transition-all border-slate-200 text-slate-700 hover:bg-slate-50 bg-transparent shadow-sm"
          >
            {docxLoading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <FileText className="h-3.5 w-3.5" />}
            <span>DOCX</span>
          </Button>
        </div>
      </div>

      {/* Secondary Controls Bar: Template Style & Full Length Toggle */}
      <div className="bg-slate-50 px-3 sm:px-5 py-2 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs">
        {/* Template Style Selector */}
        <div className="flex items-center gap-1.5 flex-wrap">
          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mr-1">
            Template
          </span>
          <button
            type="button"
            onClick={() => setTemplateStyle("academic")}
            className={`px-2.5 py-1 rounded-md text-[10.5px] font-semibold transition-all cursor-pointer ${
              templateStyle === "academic"
                ? "bg-[#0d6e5a] text-white shadow-sm"
                : "bg-white text-slate-600 hover:bg-slate-100 border border-slate-200"
            }`}
          >
            Academic
          </button>
          <button
            type="button"
            onClick={() => setTemplateStyle("modern")}
            className={`px-2.5 py-1 rounded-md text-[10.5px] font-semibold transition-all cursor-pointer ${
              templateStyle === "modern"
                ? "bg-[#0d6e5a] text-white shadow-sm"
                : "bg-white text-slate-600 hover:bg-slate-100 border border-slate-200"
            }`}
          >
            Modern
          </button>
          <button
            type="button"
            onClick={() => setTemplateStyle("clean")}
            className={`px-2.5 py-1 rounded-md text-[10.5px] font-semibold transition-all cursor-pointer ${
              templateStyle === "clean"
                ? "bg-[#0d6e5a] text-white shadow-sm"
                : "bg-white text-slate-600 hover:bg-slate-100 border border-slate-200"
            }`}
          >
            Minimal
          </button>
        </div>

        {/* PDF Preview & Full Length Toggle */}
        <div className="flex items-center gap-1.5 ml-auto">
          <button
            type="button"
            onClick={handleTogglePdfPreview}
            className={`flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[10.5px] font-semibold border transition-all cursor-pointer ${
              viewMode === "pdf"
                ? "bg-[#0d6e5a] text-white border-[#0d6e5a] shadow-sm"
                : "bg-white text-slate-600 hover:text-slate-900 border-slate-200 hover:bg-slate-100"
            }`}
          >
            {pdfPreviewLoading ? (
              <Loader2 className="h-3 w-3 animate-spin" />
            ) : (
              <Eye className="h-3 w-3" />
            )}
            <span>{viewMode === "pdf" ? "Text View" : "PDF Preview"}</span>
            {!canAccessPdfPreview && (
              <span className="ml-0.5 px-1 py-0.2 rounded bg-amber-100 text-amber-800 text-[8.5px] font-bold uppercase">
                Pro Max
              </span>
            )}
            {pdfPagesCount && viewMode === "pdf" ? (
              <span className="ml-0.5 text-[9.5px] opacity-85">({pdfPagesCount}p)</span>
            ) : null}
          </button>

          {viewMode === "html" && (
            <button
              type="button"
              onClick={() => setIsFullLength(!isFullLength)}
              className="flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[10.5px] font-semibold bg-white text-slate-600 hover:text-slate-900 border border-slate-200 hover:bg-slate-100 transition-all cursor-pointer"
            >
              {isFullLength ? (
                <>
                  <Minimize2 className="h-3 w-3 text-[#0d6e5a]" />
                  <span>Compact</span>
                </>
              ) : (
                <>
                  <Maximize2 className="h-3 w-3 text-[#0d6e5a]" />
                  <span>Full Page</span>
                </>
              )}
            </button>
          )}
        </div>
      </div>

      {viewMode === "pdf" && (
        <div className="p-3 sm:p-5 bg-slate-100/70">
          {pdfPreviewLoading ? (
            <div className="flex flex-col items-center justify-center py-20 gap-2 text-slate-500 text-xs font-medium">
              <Loader2 className="h-6 w-6 animate-spin text-[#0d6e5a]" />
              <span>Generating &amp; validating A4 PDF preview...</span>
            </div>
          ) : pdfPreviewError ? (
            <div className="flex items-center gap-2 p-4 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-xs font-medium">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{pdfPreviewError}</span>
            </div>
          ) : pdfPreviewUrl ? (
            <div className="space-y-2">
              {pdfPagesCount && pdfPagesCount > 1 && (
                <div className="flex items-center gap-2 px-3 py-2 rounded-lg bg-amber-50 border border-amber-200 text-amber-800 text-[11px] font-medium">
                  <AlertCircle className="h-3.5 w-3.5 shrink-0 text-amber-600" />
                  <span>
                    This resume renders as <strong>{pdfPagesCount} pages</strong> on A4. For a 1-page fresher layout, shorten bullet points without removing factual details.
                  </span>
                </div>
              )}
              <iframe
                src={`${pdfPreviewUrl}#toolbar=1&navpanes=1&view=FitH`}
                title="Generated ATS Resume PDF Preview"
                className="w-full h-[680px] sm:h-[820px] rounded-lg border border-slate-300 bg-white shadow-sm"
              />
            </div>
          ) : null}
        </div>
      )}

      {/* Natural Document Paper Viewport (smooth page scrolling like in history without nested scroll trapping) */}
      {viewMode === "html" && (
      <div
        className={`flex-1 p-2 sm:p-3.5 md:p-5 bg-slate-100/60 select-text transition-all ${
          isFullLength ? "overflow-visible min-h-[640px]" : "overflow-y-auto max-h-[720px] sm:max-h-[840px] overscroll-contain"
        }`}
      >
        {/* Paper-like resume card matching history */}
        <div
          className="w-full max-w-3xl mx-auto bg-white border border-slate-200 text-black rounded-xl p-6 sm:p-10 shadow-sm relative break-words transition-all font-serif select-text min-h-[640px]"
          style={{ fontFamily: styleConfig.fontFamily, lineHeight: "1.35" }}
        >
          {blocks.map((block, idx) => {
            switch (block.type) {
              case "name":
                return (
                  <h1
                    key={idx}
                    className={`${styleConfig.nameSize} text-center text-black mb-0 leading-tight select-text ${styleConfig.nameStyle}`}
                    style={{
                      fontFamily: styleConfig.fontFamily,
                      fontVariant: templateStyle === "academic" ? "small-caps" : undefined,
                      letterSpacing: templateStyle === "academic" ? "0.04em" : undefined,
                    }}
                  >
                    {block.text}
                  </h1>
                );
              case "subtitle":
                return (
                  <div
                    key={idx}
                    className="text-center font-bold text-black text-xs sm:text-[13px] mt-0.5 mb-1.5 tracking-tight select-text"
                    style={{ fontFamily: styleConfig.fontFamily }}
                  >
                    {block.text}
                  </div>
                );
              case "contact": {
                const rawSegments = block.segments.filter((seg) => !isRoleOrTitle(seg.text));
                if (rawSegments.length === 0) return null;

                // Deduplicate contacts so email, phone, etc. never appear twice
                const seenTypes = new Set<string>();
                const cleanSegments = rawSegments.filter((seg) => {
                  const lower = (seg.text || "").toLowerCase() + " " + (seg.url || "").toLowerCase();
                  let iconType = "globe";
                  if (seg.text.includes("@") || lower.includes("@")) iconType = "email";
                  else if (/\+?\d[\d\s\-\(\)]{7,}/.test(seg.text)) iconType = "phone";
                  else if (lower.includes("linkedin")) iconType = "linkedin";
                  else if (lower.includes("github")) iconType = "github";

                  if (seenTypes.has(iconType)) return false;
                  seenTypes.add(iconType);
                  return true;
                });

                // Fallback: If originalText had LinkedIn or GitHub and they were omitted, restore them
                if (originalText) {
                  const extracted = extractProfileUrls(originalText);
                  if (!seenTypes.has("linkedin") && extracted.linkedin) {
                    cleanSegments.push({ text: "LinkedIn", url: extracted.linkedin, isLink: true });
                    seenTypes.add("linkedin");
                  }
                  if (!seenTypes.has("github") && extracted.github) {
                    cleanSegments.push({ text: "GitHub", url: extracted.github, isLink: true });
                    seenTypes.add("github");
                  }
                }

                if (cleanSegments.length === 0) return null;
                return (
                  <div
                    key={idx}
                    className={`flex justify-center items-center flex-wrap gap-x-3.5 sm:gap-x-4 gap-y-1 mt-0.5 mb-2 leading-normal select-text ${styleConfig.contactSize}`}
                    style={{ fontFamily: styleConfig.fontFamily }}
                  >
                    {cleanSegments.map((seg, sIdx) => {
                      const lower = (seg.text || "").toLowerCase() + " " + (seg.url || "").toLowerCase();
                      let iconType: "phone" | "email" | "linkedin" | "github" | "globe" = "globe";
                      if (seg.text.includes("@") || lower.includes("@")) iconType = "email";
                      else if (/\+?\d[\d\s\-\(\)]{7,}/.test(seg.text)) iconType = "phone";
                      else if (lower.includes("linkedin")) iconType = "linkedin";
                      else if (lower.includes("github")) iconType = "github";

                      // For LinkedIn/GitHub always show clean label; for others strip http/mailto prefixes
                      let cleanHandle: string;
                      if (iconType === "linkedin") {
                        cleanHandle = "LinkedIn";
                      } else if (iconType === "github") {
                        cleanHandle = "GitHub";
                      } else {
                        cleanHandle = seg.text
                          .replace(/^https?:\/\/(www\.)?/i, "")
                          .replace(/^(?:portfolio|email|phone|mobile|tel|cell|location|address)\b\s*[:\-]?\s*/i, "")
                          .replace(/\/$/, "")
                          .replace(/^mailto:/, "")
                          .replace(/^tel:/, "")
                          .trim();
                        if (!cleanHandle) cleanHandle = seg.url || "Link";
                      }

                      const isActualUrl = (s?: string) => Boolean(s && (s.includes(".com") || s.includes(".in") || s.includes("/") || s.startsWith("http")));
                      const ensureHttps = (u: string) => u.startsWith("http") ? u : `https://${u}`;
                      let linkHref = seg.url && isActualUrl(seg.url)
                        ? ensureHttps(seg.url)
                        : (isActualUrl(seg.text)
                          ? ensureHttps(seg.text.replace(/^(?:linkedin|github):?\s*/i, ""))
                          : null);

                      if (!linkHref) {
                        if (iconType === "email") linkHref = `mailto:${cleanHandle}`;
                        else if (iconType === "phone") linkHref = `tel:${cleanHandle.replace(/[^+\d]/g, "")}`;
                        else if (iconType === "linkedin") {
                          const rawVal = seg.url || seg.text || "";
                          const cleanRaw = rawVal.replace(/^(?:linkedin|li)\s*[:|–—\-]?\s*/i, "").trim();
                          if (cleanRaw && cleanRaw.toLowerCase() !== "linkedin") {
                            linkHref = cleanRaw.startsWith("http") ? cleanRaw : `https://${cleanRaw.includes("linkedin.com") ? cleanRaw : `www.linkedin.com/in/${cleanRaw.replace(/^\/?in\//i, "")}`}`;
                          }
                        } else if (iconType === "github") {
                          const rawVal = seg.url || seg.text || "";
                          const cleanRaw = rawVal.replace(/^(?:github|gh)\s*[:|–—\-]?\s*@?/i, "").trim();
                          if (cleanRaw && cleanRaw.toLowerCase() !== "github") {
                            linkHref = cleanRaw.startsWith("http") ? cleanRaw : `https://${cleanRaw.includes("github.com") ? cleanRaw : `github.com/${cleanRaw}`}`;
                          }
                        }
                      }

                      const el =
                        linkHref ? (
                          <a
                            href={linkHref}
                            target={linkHref.startsWith("http") ? "_blank" : undefined}
                            rel={linkHref.startsWith("http") ? "noopener noreferrer" : undefined}
                            className="hover:underline text-black cursor-pointer"
                          >
                            {cleanHandle}
                          </a>
                        ) : (
                          <span className="text-black">{cleanHandle}</span>
                        );

                      return (
                        <span key={sIdx} className="inline-flex items-center">
                          {templateStyle === "academic" ? (
                            sIdx > 0 && <span className="mx-1.5 text-black">|</span>
                          ) : (
                            renderContactIcon(iconType)
                          )}
                          {el}
                        </span>
                      );
                    })}
                  </div>
                );
              }
              case "section":
                return (
                  <h2
                    key={idx}
                    className={`${styleConfig.sectionSize} text-black pb-0.5 leading-snug select-text ${styleConfig.sectionSpacing} ${styleConfig.headerBorder} ${styleConfig.headerCase}`}
                  >
                    {toSectionTitle(block.text)}
                  </h2>
                );
              case "summary": {
                const cleanText = block.text.trim();
                return (
                  <p
                    key={idx}
                    className={`${styleConfig.bodySize} mb-1.5 mt-1 text-black leading-relaxed select-text`}
                    style={{ textAlign: "justify", textJustify: "inter-word", hyphens: "none" }}
                  >
                    {renderHighlightedText(cleanText)}
                  </p>
                );
              }
              case "skillLine":
                return (
                  <div key={idx} className={`${styleConfig.bodySize} mb-0.5 leading-snug select-text`}>
                    <span className="font-bold text-black">{block.label}: </span>
                    <span className="text-black" style={{ hyphens: "none" }}>
                      {renderHighlightedText(block.value)}
                    </span>
                  </div>
                );
              case "project":
                return (
                  <div key={idx} className="mb-2">
                    <div className={`flex flex-row flex-wrap justify-between items-baseline gap-x-2 ${styleConfig.bodySize} font-bold text-black mt-1.5 mb-0.5 leading-snug select-text`}>
                      <div className="flex items-baseline gap-1.5 flex-wrap flex-1 min-w-0">
                        <span>{block.name}</span>
                        {block.tech && (
                          <span className="font-normal text-black">&nbsp;|&nbsp;{renderHighlightedText(block.tech)}</span>
                        )}
                        {block.projectUrl && (
                          <a
                            href={block.projectUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-[9px] text-blue-700 underline font-normal break-all"
                          >
                            {getReadableLinkLabel(block.projectUrl, block.name)}
                          </a>
                        )}
                      </div>
                      {(block as any).dates ? (
                        <span className="italic font-normal text-black shrink-0 ml-auto">{(block as any).dates}</span>
                      ) : null}
                    </div>
                    {block.bullets.map((bullet, bIdx) => {
                      const cleanBullet = bullet
                        .replace(/^\s*([•\-\*–—+•\u2022\u25cf\u2043▸►→]|\d+\.)\s*/, "")
                        .trim();
                      return (
                        <div
                          key={bIdx}
                          className={`flex items-start ${styleConfig.bodySize} mb-px pl-3 leading-relaxed select-text`}
                        >
                          <span className="w-3 shrink-0 select-none text-black mt-px">•</span>
                          <span className="flex-1 min-w-0 text-black" style={{ textAlign: "justify", textJustify: "inter-word" }}>
                            {renderHighlightedText(cleanBullet)}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                );

              case "job":
                return (
                  <div key={idx} className="mb-2">
                    <div className={`flex flex-row flex-wrap justify-between items-baseline gap-x-2 ${styleConfig.bodySize} font-bold text-black mt-1.5 leading-snug select-text`}>
                      <span className="flex-1 min-w-0">{renderHighlightedText(block.title)}</span>
                      <span className="italic font-normal text-black shrink-0 ml-auto">{renderHighlightedText(block.dates)}</span>
                    </div>
                    {block.company || (block as any).tech ? (
                      <div className={`flex flex-row flex-wrap justify-between items-baseline gap-x-2 ${styleConfig.bodySize} italic text-black mb-0.5 leading-snug select-text`}>
                        <span className="min-w-0">{renderHighlightedText(block.company || "")}</span>
                        {(block as any).tech ? (
                          <span className="ml-auto not-italic font-normal">{renderHighlightedText((block as any).tech)}</span>
                        ) : null}
                      </div>
                    ) : null}
                    {block.bullets.map((bullet, bIdx) => {
                      const cleanBullet = bullet
                        .replace(/^\s*([•\-\*–—+•\u2022\u25cf\u2043▸►→]|\d+\.)\s*/, "")
                        .trim();
                      return (
                        <div
                          key={bIdx}
                          className={`flex items-start ${styleConfig.bodySize} mb-px pl-3 leading-relaxed select-text`}
                        >
                          <span className="w-3 shrink-0 select-none text-black mt-px">•</span>
                          <span className="flex-1 min-w-0 text-black" style={{ textAlign: "justify", textJustify: "inter-word" }}>
                            {renderHighlightedText(cleanBullet)}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                );
              case "education": {
                let cleanDegree = (block.degree || "").trim();
                let cleanSchool = (block.school || "").trim();
                const displayDates = block.dates ? block.dates.trim() : "";
                const displayGpa = block.gpa ? block.gpa.trim() : "";

                // Strip dates from cleanDegree if attached (prevents duplicate dates e.g. "B.Tech ... | 2022 - 2026")
                const dateInDegree = cleanDegree.match(/\s*\|\s*(\b(?:19|20)\d{2}\b(?:\s*[-–—\s]+\s*(?:(?:19|20)\d{2}|Present|Current))?)\s*$/i);
                if (dateInDegree) {
                  cleanDegree = cleanDegree.replace(dateInDegree[0], "").trim();
                }

                // Strip CGPA/score from cleanSchool if attached (prevents duplicate CGPA e.g. "College ... | CGPA: 7.62")
                const scoreInSchool = cleanSchool.match(/\s*\|\s*((?:CGPA|GPA|Percentage|Score)?\s*:?\s*[\d.]+(?:\s*\/\s*[\d.]+)?%?)\s*$/i);
                if (scoreInSchool) {
                  cleanSchool = cleanSchool.replace(scoreInSchool[0], "").trim();
                }

                // Strip dates from cleanSchool if attached
                const dateInSchool = cleanSchool.match(/\s*\|\s*(\b(?:19|20)\d{2}\b(?:\s*[-–—\s]+\s*(?:(?:19|20)\d{2}|Present|Current))?)\s*$/i);
                if (dateInSchool) {
                  cleanSchool = cleanSchool.replace(dateInSchool[0], "").trim();
                }

                cleanDegree = cleanDegree.replace(/[\s|–—\-,:]+$/, "").trim();
                cleanSchool = cleanSchool.replace(/[\s|–—\-,:]+$/, "").trim();

                return (
                  <div key={idx} className="mb-1.5">
                    <div className={`flex flex-row flex-wrap justify-between items-baseline gap-x-2 ${styleConfig.bodySize} font-bold text-black leading-snug select-text`}>
                      <span className="min-w-0">{renderHighlightedText(cleanDegree)}</span>
                      {displayDates ? (
                        <span className="italic font-normal text-black ml-auto shrink-0">{renderHighlightedText(displayDates)}</span>
                      ) : null}
                    </div>
                    {cleanSchool || displayGpa ? (
                      <div className={`flex flex-row flex-wrap justify-between items-baseline gap-x-2 ${styleConfig.bodySize} italic text-black leading-snug select-text`}>
                        <span className="min-w-0">{renderHighlightedText(cleanSchool)}</span>
                        {displayGpa ? (
                          <span className="ml-auto not-italic font-normal shrink-0">{renderHighlightedText(displayGpa)}</span>
                        ) : null}
                      </div>
                    ) : null}
                  </div>
                );
              }
              case "bullet":
                return (
                  <div key={idx} className={`flex items-start ${styleConfig.bodySize} mb-px pl-3 leading-relaxed select-text`}>
                    <span className="w-3 shrink-0 select-none text-black mt-px">•</span>
                    <span className="flex-1 min-w-0 text-black">{renderHighlightedText(block.text)}</span>
                  </div>
                );
              case "cert": {
                const { title, rest } = splitCertText(block.text);
                return (
                  <div key={idx} className={`flex items-start ${styleConfig.bodySize} mb-px pl-3 leading-relaxed`}>
                    <span className="w-3 shrink-0 select-none text-black mt-px">•</span>
                    <span className="flex-1 min-w-0 text-black" style={{ textAlign: "justify", textJustify: "inter-word" }}>
                      {title ? <span className="font-bold">{title}</span> : null}
                      {renderHighlightedText(rest)}
                    </span>
                  </div>
                );
              }
              case "link":
                return (
                  <a
                    key={idx}
                    href={block.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={`${styleConfig.bodySize} text-blue-600 underline mb-0.5 block leading-normal select-text`}
                  >
                    {block.label}
                  </a>
                );
              case "spacer":
                return <div key={idx} className="h-1.5" />;
              default:
                return null;
            }
          })}
        </div>
      </div>
      )}

      <FreeExportModal
        isOpen={freeExportFormat !== null}
        format={freeExportFormat || "pdf"}
        onClose={() => setFreeExportFormat(null)}
        onDownloadWatermarked={freeExportFormat === "docx" ? performDownloadDOCX : performDownloadPDF}
        onDayPassUnlocked={freeExportFormat === "docx" ? performDownloadDOCX : performDownloadPDF}
      />
    </div>
  );
}
