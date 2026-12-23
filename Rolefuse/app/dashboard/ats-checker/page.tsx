"use client";

import React, { useState } from "react";
import Link from "next/link";
import ResumeInput from "@/components/ResumeInput";
import JobDescriptionInput from "@/components/JobDescriptionInput";
import { UseSavedResumeModal } from "@/components/UseSavedResumeModal";
import { ATSScore, MIN_RESUME_CHARS, MIN_JD_CHARS } from "@/types";
import { validateResumeAndJdInputs } from "@/lib/validation/input-classifier";
import { AlertTriangle, ArrowRight, CheckCircle2, Loader2 } from "lucide-react";

export default function DashboardAtsCheckerPage() {
  const [resumeText, setResumeText] = useState("");
  const [jobDescription, setJobDescription] = useState("");
  const [isSavedResumesOpen, setIsSavedResumesOpen] = useState(false);
  const [resumeError, setResumeError] = useState<string | null>(null);
  const [jdError, setJdError] = useState<string | null>(null);
  const [scanning, setScanning] = useState(false);
  const [scanResult, setScanResult] = useState<ATSScore | null>(null);

  const handleRunScan = async () => {
    setResumeError(null);
    setJdError(null);

    if (!resumeText.trim() || resumeText.trim().length < MIN_RESUME_CHARS) {
      setResumeError(`Please upload, select, or paste your resume (minimum ${MIN_RESUME_CHARS} characters).`);
      return;
    }

    if (!jobDescription.trim() || jobDescription.trim().length < MIN_JD_CHARS) {
      setJdError(`Please paste a target job description or fetch from URL (minimum ${MIN_JD_CHARS} characters).`);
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

    setScanning(true);
    try {
      const response = await fetch("/api/score", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          resumeText,
          jobDescription,
        }),
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || "Failed to calculate ATS score.");
      }
      setScanResult(data);
    } catch (err: any) {
      setJdError(err.message || "Could not complete ATS scan.");
    } finally {
      setScanning(false);
    }
  };

  const getRingColors = (score: number) => {
    if (score >= 80) return { ring: "#16A34A", track: "#DCFCE7" };
    if (score >= 65) return { ring: "#0D9488", track: "#CCFBF1" };
    if (score >= 45) return { ring: "#D97706", track: "#FEF3C7" };
    return { ring: "#E11D48", track: "#FFE4E6" };
  };

  return (
    <div className="space-y-6 select-none">
      {/* Header */}
      <div>
        <h2 className="text-xl sm:text-2xl font-semibold text-slate-800 tracking-[-0.02em]">
          ATS Resume Checker
        </h2>
        <p className="text-sm text-slate-500 mt-1">
          Upload your resume and paste a target job description for an accurate, consistent ATS score.
        </p>
      </div>

      {/* Dual Input Workspace */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-5 items-stretch">
        <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-6 flex flex-col">
          <ResumeInput
            value={resumeText}
            onChange={(val) => {
              setResumeText(val);
              if (resumeError) setResumeError(null);
            }}
            disabled={scanning}
            onOpenSavedResumes={() => setIsSavedResumesOpen(true)}
            errorMessage={resumeError}
          />
        </div>
        <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-6 flex flex-col">
          <JobDescriptionInput
            value={jobDescription}
            onChange={(val) => {
              setJobDescription(val);
              if (jdError) setJdError(null);
            }}
            disabled={scanning}
            errorMessage={jdError}
          />
        </div>
      </div>

      {/* Diagnostic Checklist */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 grid grid-cols-1 sm:grid-cols-3 gap-4">
        {[
          {
            title: "Keyword Match Rate",
            desc: "Compares technical skills and domain terms against the target job description.",
          },
          {
            title: "Section Parseability",
            desc: "Verifies single-column hierarchy, dates, and contact link extraction.",
          },
          {
            title: "Formatting Audit",
            desc: "Checks for ATS-safe typography and clean bullet structure.",
          },
        ].map((item) => (
          <div key={item.title} className="flex items-start gap-2.5">
            <CheckCircle2 className="h-4 w-4 text-teal-600 mt-0.5 shrink-0" />
            <div>
              <div className="text-xs font-semibold text-slate-800">{item.title}</div>
              <div className="text-xs text-slate-500 mt-0.5 leading-relaxed">{item.desc}</div>
            </div>
          </div>
        ))}
      </div>

      {/* Run ATS Scan Button (Disabled until both inputs are provided) */}
      <div className="flex flex-col items-center justify-center gap-2 pt-1">
        <button
          type="button"
          onClick={handleRunScan}
          disabled={!resumeText.trim() || !jobDescription.trim() || scanning}
          className={`h-10 px-7 rounded-md text-xs sm:text-sm font-semibold flex items-center justify-center gap-2 transition-colors shadow-xs ${
            !resumeText.trim() || !jobDescription.trim()
              ? "bg-slate-100 text-slate-400 border border-slate-200 cursor-not-allowed opacity-75"
              : "bg-[#087F6E] hover:bg-[#065F53] text-white cursor-pointer disabled:opacity-60"
          }`}
        >
          {scanning ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              <span>Running ATS Scan...</span>
            </>
          ) : (
            <span>Run ATS Scan</span>
          )}
        </button>
      </div>

      {/* Scan Result Panel */}
      {scanResult && (
        <div className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 space-y-5">
          <div className="flex flex-col sm:flex-row items-center gap-5 pb-4 border-b border-slate-100">
            <div className="relative flex items-center justify-center shrink-0">
              <svg width={116} height={116} className="-rotate-90">
                <circle
                  cx={58}
                  cy={58}
                  r={48}
                  fill="none"
                  stroke={getRingColors(scanResult.overall).track}
                  strokeWidth={9}
                />
                <circle
                  cx={58}
                  cy={58}
                  r={48}
                  fill="none"
                  stroke={getRingColors(scanResult.overall).ring}
                  strokeWidth={9}
                  strokeDasharray={2 * Math.PI * 48}
                  strokeDashoffset={
                    2 * Math.PI * 48 - (scanResult.overall / 100) * (2 * Math.PI * 48)
                  }
                  strokeLinecap="butt"
                  className="transition-[stroke,stroke-dashoffset] duration-500 ease-out"
                />
              </svg>
              <div className="absolute flex items-baseline justify-center tabular-nums">
                <span className="text-2xl font-extrabold text-slate-900">{scanResult.overall}</span>
                <span className="text-xs font-semibold text-slate-500 ml-0.5">%</span>
              </div>
            </div>

            <div className="flex-1 w-full space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-base font-bold text-slate-900">Match Rate</h3>
                  <p className="text-xs text-slate-500">
                    Deterministic keyword, semantic, bullet impact, and formatting audit.
                  </p>
                </div>
                <Link
                  href="/dashboard"
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md bg-[#087F6E] hover:bg-[#065F53] text-white text-xs font-semibold transition-colors"
                >
                  <span>Optimize Resume</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {[
                  { label: "Keyword Match", val: scanResult.keywordMatch },
                  { label: "Semantic Match", val: scanResult.semanticMatch },
                  { label: "Impact Bullets", val: scanResult.impactBullets },
                  { label: "Formatting", val: scanResult.formatting },
                ].map((m) => (
                  <div key={m.label} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-slate-700">{m.label}</span>
                      <span className="font-semibold text-slate-900">{m.val}%</span>
                    </div>
                    <div className="w-full h-2 rounded-full bg-slate-200 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-[#087F6E] transition-all duration-300"
                        style={{ width: `${m.val}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
            <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/80 space-y-2">
              <div className="font-semibold text-slate-800 flex items-center gap-1.5">
                <CheckCircle2 className="h-4 w-4 text-[#087F6E]" />
                <span>Matched Keywords ({scanResult.foundKeywords?.length || 0})</span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {(scanResult.foundKeywords || []).slice(0, 15).map((kw) => (
                  <span
                    key={kw}
                    className="px-2 py-0.5 rounded bg-white border border-slate-200 text-slate-700 font-medium"
                  >
                    {kw}
                  </span>
                ))}
                {(!scanResult.foundKeywords || scanResult.foundKeywords.length === 0) && (
                  <span className="text-slate-500">No target keywords matched yet.</span>
                )}
              </div>
            </div>

            <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/80 space-y-2">
              <div className="font-semibold text-slate-800 flex items-center gap-1.5">
                <AlertTriangle className="h-4 w-4 text-slate-600" />
                <span>Missing Keywords ({scanResult.missingKeywords?.length || 0})</span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {(scanResult.missingKeywords || []).slice(0, 15).map((kw) => (
                  <span
                    key={kw}
                    className="px-2 py-0.5 rounded bg-white border border-slate-200 text-slate-700 font-medium"
                  >
                    {kw}
                  </span>
                ))}
                {(!scanResult.missingKeywords || scanResult.missingKeywords.length === 0) && (
                  <span className="text-slate-600 font-medium">All detected job description keywords covered.</span>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      <UseSavedResumeModal
        isOpen={isSavedResumesOpen}
        onClose={() => setIsSavedResumesOpen(false)}
        onSelectResume={(text) => {
          setResumeText(text);
          if (resumeError) setResumeError(null);
        }}
      />
    </div>
  );
}
