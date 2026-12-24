"use client";

import React, { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import {
  CheckCircle2,
  AlertTriangle,
  ArrowRight,
  RotateCw,
  Loader2,
  Target,
} from "lucide-react";
import ResumeInput from "@/components/ResumeInput";
import JobDescriptionInput from "@/components/JobDescriptionInput";
import { SAMPLE_RESUME_TEXT, SAMPLE_JD_TEXT } from "@/lib/sample-data";
import { ATSScore, MIN_RESUME_CHARS, MIN_JD_CHARS } from "@/types";
import { validateResumeAndJdInputs } from "@/lib/validation/input-classifier";

export default function ScoreClimbShowcase() {
  const [resumeText, setResumeText] = useState("");
  const [jobDescription, setJobDescription] = useState("");
  const [resumeError, setResumeError] = useState<string | null>(null);
  const [jdError, setJdError] = useState<string | null>(null);
  const [scanning, setScanning] = useState(false);
  const [scanResult, setScanResult] = useState<ATSScore | null>(null);

  const runScore = useCallback(async (resText: string, jdText: string) => {
    setResumeError(null);
    setJdError(null);

    if (!resText.trim() || resText.trim().length < MIN_RESUME_CHARS) {
      setResumeError(`Please paste or upload your resume (minimum ${MIN_RESUME_CHARS} characters).`);
      return;
    }
    if (!jdText.trim() || jdText.trim().length < MIN_JD_CHARS) {
      setJdError(`Please paste a job description or fetch from URL (minimum ${MIN_JD_CHARS} characters).`);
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
      <div className="relative rounded-2xl bg-white border border-[#DCE7E9] shadow-xs p-4 sm:p-5 overflow-hidden">
        {/* Top Header Row */}
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 pb-3 border-b border-slate-100">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-xs font-mono font-bold uppercase tracking-wider text-slate-800">
              ATS Scanner
            </span>
            <span className="hidden sm:inline text-xs text-slate-300">•</span>
            <span className="text-[11px] font-normal text-slate-500">
              Instant Free ATS Score (No Sign-Up Required)
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleLoadSample}
              disabled={scanning}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium bg-slate-50 hover:bg-slate-100 text-slate-700 border border-slate-200 transition-colors cursor-pointer disabled:opacity-50"
            >
              <Target className="h-3 w-3" />
              <span>Try Sample</span>
            </button>
            {scanResult && (
              <button
                type="button"
                onClick={handleReset}
                disabled={scanning}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium bg-slate-50 hover:bg-slate-100 text-slate-700 border border-slate-200 transition-colors cursor-pointer disabled:opacity-50"
              >
                <RotateCw className="h-3 w-3" />
                <span>Reset</span>
              </button>
            )}
          </div>
        </div>

        {/* Main Compact Grid: Left Score | Right Top Resume + Bottom JD (inputs smaller, not equal height) */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start pt-4">
          {/* LEFT: Compact Match Rate Score */}
          <div className="lg:col-span-6 flex flex-col justify-between p-4 rounded-xl bg-[#F8FAFC] border border-slate-200/80">
            <div className="flex flex-col items-center text-center space-y-2">
              <h3 className="text-sm font-bold text-slate-900">Match Rate</h3>
              <div className="relative flex items-center justify-center">
                <svg width={108} height={108} className="-rotate-90">
                  <circle
                    cx={54}
                    cy={54}
                    r={44}
                    fill="none"
                    stroke="#E2E8F0"
                    strokeWidth={8}
                  />
                  <circle
                    cx={54}
                    cy={54}
                    r={44}
                    fill="none"
                    stroke={ringColor}
                    strokeWidth={8}
                    strokeDasharray={2 * Math.PI * 44}
                    strokeDashoffset={
                      2 * Math.PI * 44 - (scoreValue / 100) * (2 * Math.PI * 44)
                    }
                    strokeLinecap="round"
                    className="transition-[stroke,stroke-dashoffset] duration-500 ease-out"
                  />
                </svg>
                <div className="absolute flex items-baseline justify-center">
                  <span className="text-2xl font-heading font-extrabold tracking-tight text-slate-800">
                    {scanResult ? scanResult.overall : "--"}
                  </span>
                  {scanResult && (
                    <span className="text-xs font-medium text-slate-500 ml-0.5">%</span>
                  )}
                </div>
              </div>
            </div>

            {scanResult ? (
              <div className="mt-4 space-y-3">
                {/* Uniform single-color horizontal progress bars */}
                <div className="space-y-2.5">
                  {[
                    { label: "Keyword Match", val: scanResult.keywordMatch },
                    { label: "Semantic Match", val: scanResult.semanticMatch },
                    { label: "Impact Bullets", val: scanResult.impactBullets },
                    { label: "Formatting", val: scanResult.formatting },
                  ].map((m) => (
                    <div key={m.label} className="space-y-1">
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="font-medium text-slate-700">{m.label}</span>
                        <span className="font-semibold text-slate-800">{m.val}%</span>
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

                {/* Minimal Keywords Summary */}
                {(scanResult.missingKeywords?.length > 0 || scanResult.foundKeywords?.length > 0) && (
                  <div className="pt-2 border-t border-slate-200/70 space-y-1.5 text-[11px]">
                    {scanResult.missingKeywords?.length > 0 && (
                      <div className="flex flex-wrap items-center gap-1">
                        <span className="font-semibold text-rose-700 inline-flex items-center gap-1 mr-0.5">
                          <AlertTriangle className="h-3 w-3 text-rose-600" />
                          Missing:
                        </span>
                        {scanResult.missingKeywords.slice(0, 5).map((kw) => (
                          <span
                            key={kw}
                            className="text-[10px] font-medium bg-rose-50 border border-rose-200 text-rose-700 px-1.5 py-0.5 rounded"
                          >
                            {kw}
                          </span>
                        ))}
                      </div>
                    )}
                    {scanResult.foundKeywords?.length > 0 && (
                      <div className="flex flex-wrap items-center gap-1">
                        <span className="font-semibold text-emerald-700 inline-flex items-center gap-1 mr-0.5">
                          <CheckCircle2 className="h-3 w-3 text-emerald-600" />
                          Matched:
                        </span>
                        {scanResult.foundKeywords.slice(0, 5).map((kw) => (
                          <span
                            key={kw}
                            className="text-[10px] font-medium bg-emerald-50 border border-emerald-200 text-emerald-700 px-1.5 py-0.5 rounded"
                          >
                            {kw}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                <Link href="/auth/signup" className="block pt-1">
                  <button
                    type="button"
                    className="w-full h-9 bg-[#087F6E] hover:bg-[#065F53] text-white text-xs font-bold rounded-md flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                  >
                    <span>Optimize Resume with AI</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                </Link>
              </div>
            ) : (
              <p className="text-[11px] text-slate-500 text-center leading-relaxed mt-3">
                Add your resume on top and job description below, then click{" "}
                <strong className="text-slate-700">Check ATS Score</strong>.
              </p>
            )}
          </div>

          {/* RIGHT: Smaller Compact Resume (top) & Job Description (bottom) */}
          <div className="lg:col-span-6 flex flex-col gap-2.5">
            <div className="p-2.5 rounded-xl border border-slate-200 bg-slate-50/50">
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

            <div className="p-2.5 rounded-xl border border-slate-200 bg-slate-50/50">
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

            <div className="flex flex-col sm:flex-row items-center justify-between gap-2">
              <p className="text-[11px] text-slate-500">
                100% deterministic ATS scoring — free before login.
              </p>
              <button
                type="button"
                onClick={() => runScore(resumeText, jobDescription)}
                disabled={scanning}
                className="w-full sm:w-auto h-9 px-5 bg-[#087F6E] hover:bg-[#065F53] text-white text-xs font-bold rounded-md flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-60 shrink-0"
              >
                {scanning ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    <span>Scanning...</span>
                  </>
                ) : (
                  <span>Check ATS Score</span>
                )}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
