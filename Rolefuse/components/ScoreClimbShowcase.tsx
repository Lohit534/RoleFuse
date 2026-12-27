"use client";

import React, { useState, useEffect, useCallback, useRef } from "react";
import Link from "next/link";
import {
  CheckCircle2,
  AlertTriangle,
  ArrowRight,
  RotateCw,
  Loader2,
  Target,
  Check,
} from "lucide-react";
import ResumeInput from "@/components/ResumeInput";
import JobDescriptionInput from "@/components/JobDescriptionInput";
import CircleGauge from "@/components/CircleGauge";
import { SAMPLE_RESUME_TEXT, SAMPLE_JD_TEXT } from "@/lib/sample-data";
import { ATSScore, MIN_RESUME_CHARS, MIN_JD_CHARS } from "@/types";
import { validateResumeAndJdInputs } from "@/lib/validation/input-classifier";

const SCAN_STEPS = [
  { pct: 25, label: "Reading resume sections..." },
  { pct: 55, label: "Matching job keywords..." },
  { pct: 82, label: "Evaluating bullets & formatting..." },
  { pct: 96, label: "Generating ATS match report..." },
];

export default function ScoreClimbShowcase() {
  const [resumeText, setResumeText] = useState("");
  const [jobDescription, setJobDescription] = useState("");
  const [resumeError, setResumeError] = useState<string | null>(null);
  const [jdError, setJdError] = useState<string | null>(null);
  const [scanning, setScanning] = useState(false);
  const [scanStepIdx, setScanStepIdx] = useState(0);
  const [scanResult, setScanResult] = useState<ATSScore | null>(null);
  const resultsRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!scanning) {
      setScanStepIdx(0);
      return;
    }
    const t = setInterval(() => {
      setScanStepIdx((prev) => (prev < SCAN_STEPS.length - 1 ? prev + 1 : prev));
    }, 550);
    return () => clearInterval(t);
  }, [scanning]);

  const runScore = useCallback(async (resText: string, jdText: string) => {
    setResumeError(null);
    setJdError(null);

    if (!resText.trim() || resText.trim().length < MIN_RESUME_CHARS) {
      setResumeError(`Please paste or upload your resume (minimum ${MIN_RESUME_CHARS} characters).`);
      return;
    }
    if (!jdText.trim() || jdText.trim().length < MIN_JD_CHARS) {
      setJdError("Please paste a job description or fetch from URL.");
      return;
    }

    const inputCheck = validateResumeAndJdInputs(resText, jdText, {
      requireResume: true,
      requireJd: true,
    });
    if (!inputCheck.valid) {
      if (inputCheck.resumeError) setResumeError(inputCheck.resumeError);
      if (inputCheck.jdError) setJdError(inputCheck.jdError);
      return;
    }

    setScanning(true);
    setScanResult(null);
    try {
      const response = await fetch("/api/score", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          resumeText: resText,
          jobDescription: jdText,
        }),
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || "Failed to calculate ATS score.");
      }
      setScanResult(data);
      setTimeout(() => {
        resultsRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
      }, 100);
    } catch (err: any) {
      setJdError(err.message || "Could not compute ATS score.");
    } finally {
      setScanning(false);
    }
  }, []);

  const handleLoadSample = useCallback(() => {
    setResumeText(SAMPLE_RESUME_TEXT);
    setJobDescription(SAMPLE_JD_TEXT);
    setResumeError(null);
    setJdError(null);
    runScore(SAMPLE_RESUME_TEXT, SAMPLE_JD_TEXT);
  }, [runScore]);

  useEffect(() => {
    const onSampleEvent = () => {
      handleLoadSample();
    };
    window.addEventListener("rolefuse-load-sample", onSampleEvent);
    return () => window.removeEventListener("rolefuse-load-sample", onSampleEvent);
  }, [handleLoadSample]);

  const handleReset = () => {
    setResumeText("");
    setJobDescription("");
    setResumeError(null);
    setJdError(null);
    setScanResult(null);
  };

  const scoreValue = scanResult ? scanResult.overall : 0;
  const getRingColor = (s: number) => {
    if (!scanResult) return "#CBD5E1";
    if (s < 40) return "#E11D48";
    if (s < 60) return "#EA580C";
    if (s < 80) return "#CA8A04";
    return "#059669";
  };
  const ringColor = getRingColor(scoreValue);

  return (
    <div id="ats-scanner" className="w-full" suppressHydrationWarning>
      <div className="relative space-y-5">
        {/* Dashboard Roadmap-Style Step Flow: 1) Upload Resume -> 2) Job Description -> 3) Scan -> Results */}
        <div className="max-w-3xl mx-auto w-full relative">
          {/* Vertical Roadmap Timeline Connector */}
          <div className="hidden sm:block absolute left-4 top-6 bottom-6 w-px bg-slate-200 pointer-events-none" />

          <div className="space-y-5">
            {/* Step 1: Upload Resume */}
            <div className="relative sm:pl-12">
              <div
                className={`hidden sm:flex absolute left-0 top-4 h-8 w-8 rounded-full border-2 items-center justify-center text-xs font-extrabold transition-colors z-10 ${
                  resumeText.trim().length >= MIN_RESUME_CHARS
                    ? "bg-[#087F6E] border-[#087F6E] text-white"
                    : "bg-white border-teal-500 text-[#087F6E]"
                }`}
              >
                {resumeText.trim().length >= MIN_RESUME_CHARS ? (
                  <Check className="h-4 w-4 stroke-[2.5]" />
                ) : (
                  "1"
                )}
              </div>
              <div className="p-4 sm:p-5 rounded-2xl border border-slate-200 bg-white shadow-2xs hover:border-teal-300/80 transition-colors">
                <ResumeInput
                  compact
                  value={resumeText}
                  onChange={(v) => {
                    setResumeText(v);
                    if (resumeError) setResumeError(null);
                  }}
                  disabled={scanning}
                  errorMessage={resumeError}
                />
              </div>
            </div>

            {/* Step 2: Job Description */}
            <div className="relative sm:pl-12">
              <div
                className={`hidden sm:flex absolute left-0 top-4 h-8 w-8 rounded-full border-2 items-center justify-center text-xs font-extrabold transition-colors z-10 ${
                  jobDescription.trim().length >= MIN_JD_CHARS
                    ? "bg-[#087F6E] border-[#087F6E] text-white"
                    : "bg-white border-slate-300 text-slate-600"
                }`}
              >
                {jobDescription.trim().length >= MIN_JD_CHARS ? (
                  <Check className="h-4 w-4 stroke-[2.5]" />
                ) : (
                  "2"
                )}
              </div>
              <div className="p-4 sm:p-5 rounded-2xl border border-slate-200 bg-white shadow-2xs hover:border-teal-300/80 transition-colors">
                <JobDescriptionInput
                  compact
                  value={jobDescription}
                  onChange={(v) => {
                    setJobDescription(v);
                    if (jdError) setJdError(null);
                  }}
                  disabled={scanning}
                  errorMessage={jdError}
                />
              </div>
            </div>

            {/* Step 3: Scan Button */}
            <div className="relative sm:pl-12">
              <div
                className={`hidden sm:flex absolute left-0 top-2 h-8 w-8 rounded-full border-2 items-center justify-center text-xs font-extrabold transition-colors z-10 ${
                  scanResult
                    ? "bg-[#087F6E] border-[#087F6E] text-white"
                    : "bg-white border-slate-300 text-slate-600"
                }`}
              >
                {scanResult ? <Check className="h-4 w-4 stroke-[2.5]" /> : "3"}
              </div>
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
                <p className="text-xs text-slate-500">
                  100% deterministic ATS scoring — free before login.
                </p>
                <button
                  type="button"
                  onClick={() => runScore(resumeText, jobDescription)}
                  disabled={scanning}
                  className="w-full sm:w-auto sm:min-w-[210px] h-11 px-6 bg-[#087F6E] hover:bg-[#065F53] text-white text-sm font-bold rounded-md flex items-center justify-center gap-2 transition-colors cursor-pointer shadow-xs disabled:opacity-70 shrink-0"
                >
                  {scanning ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      <span>Scanning Resume...</span>
                    </>
                  ) : (
                    <span>Check ATS Score</span>
                  )}
                </button>
              </div>
            </div>

            {/* Inline Scanning Progress Bar (clean horizontal line, no spinner) */}
            {scanning && (
              <div className="sm:pl-12">
                <div className="rounded-2xl border border-teal-200 bg-teal-50/30 p-4 sm:p-5 space-y-2.5 animate-in fade-in duration-200">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-bold text-slate-800">
                      {SCAN_STEPS[scanStepIdx].label}
                    </span>
                    <span className="font-mono font-bold text-[#087F6E] tabular-nums">
                      {SCAN_STEPS[scanStepIdx].pct}%
                    </span>
                  </div>
                  <div className="w-full h-2 rounded-full bg-slate-200 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-[#087F6E] transition-all duration-300 ease-out"
                      style={{ width: `${SCAN_STEPS[scanStepIdx].pct}%` }}
                    />
                  </div>
                </div>
              </div>
            )}

            {/* Results Section (below scan button) */}
            {scanResult && !scanning && (
              <div ref={resultsRef} className="sm:pl-12">
                <div className="rounded-2xl bg-[#F8FAFC] border border-slate-200 p-5 sm:p-6 space-y-5 animate-in fade-in zoom-in-95 duration-200">
              <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-center">
                {/* Score Circle (same CircleGauge used after login) */}
                <div className="md:col-span-4 flex flex-col items-center justify-center text-center">
                  <CircleGauge
                    value={scanResult.overall}
                    label="Match Rate"
                    size={120}
                    showPercent
                  />
                </div>

                {/* 4 Horizontal Breakdown Bars */}
                <div className="md:col-span-8 space-y-3">
                  {[
                    { label: "Keyword Match", val: scanResult.keywordMatch },
                    { label: "Semantic Match", val: scanResult.semanticMatch },
                    { label: "Impact Bullets", val: scanResult.impactBullets },
                    { label: "Formatting", val: scanResult.formatting },
                  ].map((m) => (
                    <div key={m.label} className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-semibold text-slate-700">{m.label}</span>
                        <span className="font-bold text-slate-900 tabular-nums">{m.val}%</span>
                      </div>
                      <div className="w-full h-2.5 rounded-full bg-slate-200 overflow-hidden">
                        <div
                          className="h-full rounded-full bg-[#087F6E] transition-all duration-500"
                          style={{ width: `${m.val}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Keywords Summary */}
              {(scanResult.missingKeywords?.length > 0 || scanResult.foundKeywords?.length > 0) && (
                <div className="pt-4 border-t border-slate-200/80 grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                  {scanResult.missingKeywords?.length > 0 && (
                    <div className="space-y-2">
                      <span className="font-bold text-rose-700 inline-flex items-center gap-1.5">
                        <AlertTriangle className="h-3.5 w-3.5 text-rose-600" />
                        Missing Keywords
                      </span>
                      <div className="flex flex-wrap gap-1.5">
                        {scanResult.missingKeywords.slice(0, 10).map((kw) => (
                          <span
                            key={kw}
                            className="text-[11px] font-medium bg-rose-50 border border-rose-200 text-rose-700 px-2 py-0.5 rounded-md"
                          >
                            {kw}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}
                  {scanResult.foundKeywords?.length > 0 && (
                    <div className="space-y-2">
                      <span className="font-bold text-emerald-700 inline-flex items-center gap-1.5">
                        <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                        Matched Keywords
                      </span>
                      <div className="flex flex-wrap gap-1.5">
                        {scanResult.foundKeywords.slice(0, 10).map((kw) => (
                          <span
                            key={kw}
                            className="text-[11px] font-medium bg-emerald-50 border border-emerald-200 text-emerald-700 px-2 py-0.5 rounded-md"
                          >
                            {kw}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}

              <Link href="/auth/signup" className="block pt-1">
                <button
                  type="button"
                  className="w-full h-11 bg-[#087F6E] hover:bg-[#065F53] text-white text-sm font-bold rounded-md flex items-center justify-center gap-2 transition-colors cursor-pointer"
                >
                  <span>Optimize Resume with AI</span>
                </button>
              </Link>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
